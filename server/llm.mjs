/*
 * server/llm.mjs
 * ---------------------------------------------------------------------------
 * LLM provider 抽象。三個 provider:
 *   mock   — 唔 call 任何模型,回傳示例(測流程 / 前端)
 *   local  — OpenAI 相容端點(Ollama / LM Studio …),餵【抽出嘅 PDF 文字】
 *   claude — Anthropic REST,原生餵 PDF base64(免抽文字)
 * 切換靠環境變數 LLM_PROVIDER。
 */
import { buildSystemPrompt, buildUserText, buildClaudeInstruction } from './prompt.mjs';

const PROVIDER = process.env.LLM_PROVIDER || 'mock';

/* ---------- 共用:將模型輸出整成固定 sections ---------- */

function asBullets(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === 'string') {
    return v.split(/\n+|·|•|^\s*-\s*/m).map((x) => x.trim()).filter(Boolean);
  }
  return [];
}

function coerceSections(obj) {
  return {
    intro: typeof obj.intro === 'string' ? obj.intro.trim() : '',
    mainContent: asBullets(obj.mainContent),
    assessmentIlo: asBullets(obj.assessmentIlo),
    creditsPrereq: typeof obj.creditsPrereq === 'string' ? obj.creditsPrereq.trim() : asBullets(obj.creditsPrereq).join('; '),
  };
}

function parseModelJson(rawText) {
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      return coerceSections(JSON.parse(rawText.slice(start, end + 1)));
    } catch {
      /* 跌落 fallback */
    }
  }
  // Fallback:模型冇出到 JSON,將原文放入 intro,等學生起碼睇到嘢
  return { intro: rawText.trim().slice(0, 600), mainContent: [], assessmentIlo: [], creditsPrereq: '' };
}

/* ---------- mock ---------- */

function summarizeMock({ code, lang }) {
  if (lang === 'en') {
    return {
      intro: `[MOCK] A sample AI summary for ${code} — set LLM_PROVIDER=local or claude for real output.`,
      mainContent: ['Core concepts and terminology', 'Key methods and techniques', 'Practical applications and case studies'],
      assessmentIlo: ['Continuous assessment (assignments/quizzes) → ILOs on understanding & application', 'Examination → ILOs on analysis & problem solving'],
      creditsPrereq: '3 credits. Prerequisite: see official SDF.',
    };
  }
  return {
    intro: `【示例】${code} 嘅 AI 摘要範例 —— 將 LLM_PROVIDER 設為 local 或 claude 即出真實內容。`,
    mainContent: ['核心概念同術語', '主要方法同技巧', '實際應用同案例'],
    assessmentIlo: ['持續評估(作業/測驗)→ 對應「理解與應用」嘅 ILO', '考試 → 對應「分析與解難」嘅 ILO'],
    creditsPrereq: '3 學分。先修科:詳見官方 SDF。',
  };
}

/* ---------- local(OpenAI 相容)---------- */

async function callLocal(messages, useJsonMode) {
  const base = (process.env.OPENAI_BASE_URL || 'http://localhost:11434/v1').replace(/\/$/, '');
  const body = {
    model: process.env.OPENAI_MODEL || 'qwen2.5',
    temperature: 0.2,
    max_tokens: 900,
    messages,
  };
  // Ollama / LM Studio 支援 JSON mode;基本版 mlx_lm.server 可能唔支援
  if (useJsonMode) body.response_format = { type: 'json_object' };
  return fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY || 'local'}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
}

async function summarizeLocal({ code, lang, text }) {
  const messages = [
    { role: 'system', content: buildSystemPrompt(lang) },
    { role: 'user', content: buildUserText(code, text) },
  ];
  const wantJson = process.env.OPENAI_JSON_MODE !== 'false';
  let res = await callLocal(messages, wantJson);
  // 端點若唔識 response_format(部分 MLX server)會報錯 → 自動退回唔用 JSON mode 再試一次。
  // prompt 本身已要求出 JSON,parseModelJson 亦會由文字抽出 {...},所以照樣 work。
  if (!res.ok && wantJson) res = await callLocal(messages, false);
  if (!res.ok) {
    throw new Error(`Local LLM error: HTTP ${res.status} — ${(await res.text()).slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  return parseModelJson(content);
}

/* ---------- claude(Anthropic REST,原生 PDF)---------- */

async function summarizeClaude({ code, lang, pdfBytes }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY 未設定');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5',
      max_tokens: 1200,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: Buffer.from(pdfBytes).toString('base64') } },
            { type: 'text', text: buildClaudeInstruction(code, lang) },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) {
    throw new Error(`Anthropic error: HTTP ${res.status} — ${(await res.text()).slice(0, 200)}`);
  }
  const data = await res.json();
  const text = (data?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  return parseModelJson(text);
}

/**
 * 統一入口。依 PROVIDER 決定行邊條路。
 * @param {{code:string, lang:'zh'|'en', text?:string, pdfBytes?:Buffer}} opts
 * @returns {Promise<{intro:string, mainContent:string[], assessmentIlo:string[], creditsPrereq:string}>}
 */
export async function summarize(opts) {
  switch (PROVIDER) {
    case 'claude':
      return summarizeClaude(opts);
    case 'local':
      return summarizeLocal(opts);
    case 'mock':
    default:
      return summarizeMock(opts);
  }
}

export const ACTIVE_PROVIDER = PROVIDER;
/** claude 行原生 PDF,其餘行抽文字 */
export const NEEDS_TEXT = PROVIDER !== 'claude';
