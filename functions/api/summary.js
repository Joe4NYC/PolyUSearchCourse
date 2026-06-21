/*
 * functions/api/summary.js  —  Cloudflare Pages Function(生產)
 * ---------------------------------------------------------------------------
 * GET /api/summary?code=COMP4133&lang=zh|en
 * - 用 Anthropic REST 原生讀 PDF(免抽文字)
 * - Workers KV 做快取(TTL 90 日)+ 每 IP 限流
 *
 * 部署前置:
 *   1. Cloudflare Pages 連住呢個 repo(build command 留空,output = 根目錄)
 *   2. 綁定 KV namespace,variable name = SDF_CACHE
 *   3. 環境變數:ANTHROPIC_API_KEY(必須),ANTHROPIC_MODEL(可選,預設 claude-haiku-4-5)
 *
 * 本地測試唔行呢個檔(行 server/index.mjs)。
 */
import { resolvePdf, normalizeCode, isValidCode } from '../../server/departments.mjs';
import { buildClaudeInstruction } from '../../server/prompt.mjs';

const DISCLAIMER = 'AI 生成,僅供參考,一切以官方 Subject Description Form 為準。';
const TTL_SECONDS = 60 * 60 * 24 * 90; // 90 日
const RATE_PER_MIN = 20;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
  });
}

function bufToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function asBullets(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(/\n+|·|•/).map((x) => x.trim()).filter(Boolean);
  return [];
}

function parseModelJson(raw) {
  const s = raw.indexOf('{');
  const e = raw.lastIndexOf('}');
  if (s !== -1 && e > s) {
    try {
      const o = JSON.parse(raw.slice(s, e + 1));
      return {
        intro: typeof o.intro === 'string' ? o.intro.trim() : '',
        mainContent: asBullets(o.mainContent),
        assessmentIlo: asBullets(o.assessmentIlo),
        creditsPrereq: typeof o.creditsPrereq === 'string' ? o.creditsPrereq.trim() : asBullets(o.creditsPrereq).join('; '),
      };
    } catch { /* fallthrough */ }
  }
  return { intro: raw.trim().slice(0, 600), mainContent: [], assessmentIlo: [], creditsPrereq: '' };
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const code = normalizeCode(url.searchParams.get('code'));
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh';

  if (!code || !isValidCode(code)) return json(400, { error: '科目碼格式不正確。' });

  const pdf = resolvePdf(code);
  if (!pdf) return json(200, { supported: false, code, message: '此學系未支援 AI 摘要,請用 Google 搜尋官方 PDF。' });

  const kv = env.SDF_CACHE;
  const model = env.ANTHROPIC_MODEL || 'claude-haiku-4-5';
  const cacheKey = `sum:${code}:${lang}:${model}`;

  if (kv) {
    const hit = await kv.get(cacheKey);
    if (hit) return json(200, { ...JSON.parse(hit), cached: true });

    // 每 IP 限流(soft)
    const ip = request.headers.get('CF-Connecting-IP') || 'anon';
    const rlKey = `rl:${ip}:${Math.floor(Date.now() / 60000)}`;
    const count = parseInt((await kv.get(rlKey)) || '0', 10);
    if (count >= RATE_PER_MIN) return json(429, { error: '太多請求,請稍後再試。' });
    await kv.put(rlKey, String(count + 1), { expirationTtl: 120 });
  }

  if (!env.ANTHROPIC_API_KEY) return json(500, { error: '伺服器未設定 ANTHROPIC_API_KEY。' });

  try {
    const pdfRes = await fetch(pdf.url, { headers: { 'User-Agent': 'Mozilla/5.0 (PolyU-SDF-Search)' } });
    if (!pdfRes.ok) return json(pdfRes.status === 404 ? 404 : 502, { error: '搵唔到此科目嘅官方 PDF。', url: pdf.url });
    const b64 = bufToBase64(await pdfRes.arrayBuffer());

    const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        messages: [{
          role: 'user',
          content: [
            { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 } },
            { type: 'text', text: buildClaudeInstruction(code, lang) },
          ],
        }],
      }),
    });
    if (!aiRes.ok) return json(502, { error: `生成摘要失敗:HTTP ${aiRes.status}`, url: pdf.url });
    const data = await aiRes.json();
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    const sections = parseModelJson(text);

    const result = { supported: true, code, lang, dept: pdf.name, url: pdf.url, sections, provider: 'claude', disclaimer: DISCLAIMER, cached: false };
    if (kv) await kv.put(cacheKey, JSON.stringify(result), { expirationTtl: TTL_SECONDS });
    return json(200, result);
  } catch (err) {
    return json(502, { error: `生成摘要失敗:${err.message}`, url: pdf.url });
  }
}
