/*
 * server/pdf.mjs
 * ---------------------------------------------------------------------------
 * 下載官方 SDF PDF,並(本地 / local provider 用)抽取純文字。
 * Claude provider 唔使抽文字 —— 直接攞 bytes 原生餵畀模型。
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// 直接指向 lib 檔,避開 pdf-parse index.js 嗰段 debug 自測程式碼
let pdfParse;
function getPdfParse() {
  if (!pdfParse) pdfParse = require('pdf-parse/lib/pdf-parse.js');
  return pdfParse;
}

/** 下載 PDF,回傳 { bytes: Buffer }。失敗會 throw(帶 HTTP 狀態)。 */
export async function fetchPdf(url) {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Mozilla/5.0 (PolyU-SDF-Search)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const err = new Error(`PDF fetch failed: HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { bytes: buf };
}

/** 由 PDF bytes 抽純文字(去多餘空行)。 */
export async function extractText(bytes) {
  const data = await getPdfParse()(bytes);
  return String(data.text || '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
