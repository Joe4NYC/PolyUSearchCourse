/*
 * server/cache.mjs
 * ---------------------------------------------------------------------------
 * 本地檔案快取。SDF 一學期內幾乎唔變,所以摘要按 code+lang+provider+model 快取,
 * 第一次觸發先 call LLM,之後即時命中。生產環境改用 Cloudflare Workers KV
 * (見 functions/api/summary.js)。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const CACHE_DIR = join(dirname(fileURLToPath(import.meta.url)), '.cache');

function safeKey(key) {
  return key.replace(/[^a-zA-Z0-9_.-]/g, '_');
}

export async function cacheGet(key) {
  try {
    const raw = await readFile(join(CACHE_DIR, safeKey(key) + '.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function cacheSet(key, value) {
  try {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(join(CACHE_DIR, safeKey(key) + '.json'), JSON.stringify(value), 'utf8');
  } catch {
    /* 快取失敗唔阻塞主流程 */
  }
}
