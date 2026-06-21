/*
 * server/departments.mjs
 * ---------------------------------------------------------------------------
 * 後端版「學系前綴 → 官方 SDF PDF URL」對照表。
 * 鏡像前端 js/departments.js 嘅 8 個【已核實確定型】學系。
 * 兩處刻意分開:前端係瀏覽器全域,後端係 ESM module。新增直連學系時兩邊都要改。
 */
export const DEPARTMENTS = {
  COMP: { name: '電子計算學系 / Computing', template: 'https://www.polyu.edu.hk/comp/docdrive/ug/subject/{CODE}.pdf' },
  ABCT: { name: '應用生物及化學科技學系 / ABCT', template: 'https://www.polyu.edu.hk/abct/docdrive/syllabus/{CODE}.pdf' },
  AMA: { name: '應用數學系 / Applied Mathematics', template: 'https://www.polyu.edu.hk/ama/information/undergraduate/{CODE}.pdf' },
  ELC: { name: '英語教學中心 / English Language Centre', template: 'https://elc.polyu.edu.hk/subjects/SDF/{CODE}.pdf' },
  EIE: { name: '電子及資訊工程學系 / EIE', template: 'https://www.eie.polyu.edu.hk/prog/syllabus/{CODE}.pdf' },
  LGT: { name: '物流及航運學系 / Logistics & Maritime Studies', template: 'https://www.lms.polyu.edu.hk/subject-syllabi/ug/{CODE}.pdf' },
  CLC: { name: '中國語文教學中心 / Chinese Language Centre', template: 'https://www.polyu.edu.hk/clc/docdrive/subjects/{CODE}.pdf' },
  HTM: { name: '酒店及旅遊業管理學院 / SHTM', template: 'https://www.polyu.edu.hk/shtm/docdrive/subject_syllabi/{CODE}.pdf', lower: true },
};

/** 正規化:去空白、轉大寫 */
export function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/\s+/g, '').trim();
}

/** 寬鬆科目碼格式(同前端一致) */
export function isValidCode(code) {
  return /^[A-Z]{2,4}(?=[A-Z0-9]*\d)[A-Z0-9]{3,6}$/.test(code);
}

/** code → { name, url } 或 null(非直連學系) */
export function resolvePdf(code) {
  const prefix = (code.match(/^[A-Z]+/) || [''])[0];
  const dept = DEPARTMENTS[prefix];
  if (!dept) return null;
  const codeForUrl = dept.lower ? code.toLowerCase() : code;
  return { name: dept.name, url: dept.template.replace('{CODE}', codeForUrl) };
}
