/*
 * server/index.mjs
 * ---------------------------------------------------------------------------
 * 本地開發後端(零框架,純 node:http)。提供:
 *   GET /api/summary?code=COMP4133&lang=zh|en   → AI 課程大要(JSON)
 *   GET /health
 * 生產環境改用 Cloudflare Pages Function(functions/api/summary.js)。
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ── 載入 .env(唔覆蓋已存在嘅環境變數;無 dotenv 依賴)──
try {
  for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {
  /* 冇 .env 就用預設(mock) */
}

// env 載入後先 import(llm.mjs 讀 process.env)
const { resolvePdf, normalizeCode, isValidCode } = await import('./departments.mjs');
const { fetchPdf, extractText } = await import('./pdf.mjs');
const { summarize, ACTIVE_PROVIDER, NEEDS_TEXT } = await import('./llm.mjs');
const { cacheGet, cacheSet } = await import('./cache.mjs');

const PORT = Number(process.env.PORT || 8787);
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const MODEL = process.env.LLM_PROVIDER === 'claude'
  ? (process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5')
  : (process.env.OPENAI_MODEL || ACTIVE_PROVIDER);

const DISCLAIMER = 'AI 生成,僅供參考,一切以官方 Subject Description Form 為準。';

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': CORS_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

async function handleSummary(url, res) {
  const code = normalizeCode(url.searchParams.get('code'));
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh';

  if (!code || !isValidCode(code)) return send(res, 400, { error: '科目碼格式不正確。' });

  const pdf = resolvePdf(code);
  if (!pdf) return send(res, 200, { supported: false, code, message: '此學系未支援 AI 摘要,請用 Google 搜尋官方 PDF。' });

  const cacheKey = `${code}_${lang}_${ACTIVE_PROVIDER}_${MODEL}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return send(res, 200, { ...cached, cached: true });

  try {
    const { bytes } = await fetchPdf(pdf.url);
    const text = NEEDS_TEXT ? await extractText(bytes) : undefined;
    if (NEEDS_TEXT && (!text || text.length < 80)) {
      return send(res, 502, { error: '無法讀取此 PDF 內容(可能係掃描檔),請直接開官方 PDF。', url: pdf.url });
    }
    const sections = await summarize({ code, lang, text, pdfBytes: bytes });
    const result = {
      supported: true,
      code,
      lang,
      dept: pdf.name,
      url: pdf.url,
      sections,
      provider: ACTIVE_PROVIDER,
      disclaimer: DISCLAIMER,
      cached: false,
    };
    await cacheSet(cacheKey, result);
    return send(res, 200, result);
  } catch (err) {
    const status = err.status === 404 ? 404 : 502;
    const msg = err.status === 404 ? '搵唔到此科目嘅官方 PDF(可能改版)。' : `生成摘要失敗:${err.message}`;
    return send(res, status, { error: msg, url: pdf.url });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (url.pathname === '/health') return send(res, 200, { ok: true, provider: ACTIVE_PROVIDER, model: MODEL });
  if (url.pathname === '/api/summary' && req.method === 'GET') return handleSummary(url, res);
  return send(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`[PolyU SDF] backend on http://localhost:${PORT}  (provider=${ACTIVE_PROVIDER}, model=${MODEL})`);
});
