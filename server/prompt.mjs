/*
 * server/prompt.mjs
 * ---------------------------------------------------------------------------
 * 摘要用 prompt。固定四個章節,要求模型【只用提供嘅 SDF 內容】,減少幻覺,
 * 並輸出嚴格 JSON 方便前端渲染。
 */

// 章節 key(前後端一致);label 由前端按語言顯示
export const SECTION_KEYS = ['intro', 'mainContent', 'assessmentIlo', 'creditsPrereq'];

const LANG_NAME = { zh: '繁體中文(香港)', en: 'English' };

export function buildSystemPrompt(lang) {
  const langName = LANG_NAME[lang] || LANG_NAME.zh;
  return [
    'You are a helpful assistant that summarises a PolyU Subject Description Form (SDF) for students choosing courses.',
    `Write ALL output in ${langName}.`,
    'Base every statement ONLY on the provided SDF content. If a detail is not in the SDF, leave that field empty — never invent facts, credits, or assessment weights.',
    'Respond with a SINGLE JSON object and nothing else (no markdown, no code fences). Use exactly these keys:',
    '{',
    '  "intro": string,            // one short sentence: what this subject is about',
    '  "mainContent": string[],    // 3-6 bullet points: the main things students will learn (syllabus highlights)',
    '  "assessmentIlo": string[],  // bullet points describing the Assessment Methods and how they map to / align with the Intended Learning Outcomes (ILOs)',
    '  "creditsPrereq": string     // credits and prerequisites/exclusions if stated, else ""',
    '}',
    'Keep bullets concise. Do not include the subject title line or boilerplate.',
  ].join('\n');
}

export function buildUserText(code, sdfText) {
  // 控制長度,避免本地模型 context 爆(SDF 通常幾頁,8000 字綽綽有餘)
  const clipped = (sdfText || '').slice(0, 16000);
  return [
    `Subject code: ${code}`,
    '',
    'SDF content:',
    '"""',
    clipped,
    '"""',
  ].join('\n');
}

/** Claude 原生 PDF 路徑用嘅指示(PDF 已作為 document block 附上) */
export function buildClaudeInstruction(code, lang) {
  return `${buildSystemPrompt(lang)}\n\nThe attached PDF is the Subject Description Form for ${code}. Summarise it as specified.`;
}
