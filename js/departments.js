/*
 * departments.js
 * ---------------------------------------------------------------------------
 * 「學系前綴 → 官方 SDF PDF URL 樣板」對照表(直連加速層)。
 *
 * 呢個係全站【唯一需要人手維護】嘅資料。命中前綴時,網站會用 {CODE}
 * 代入大寫科目碼砌出官方 PDF 連結,畀學生一撳直達。
 *
 * ⚠️ 收錄準則:只放【檔名 = <CODE>.pdf、可由科目碼直接砌出】嘅確定型學系。
 *    凡用 hash、年份、level 等令到無法由 code 砌出 URL 嘅(例如 ME、AF、
 *    BRE、CBS、EEE 嘅 /-/media/ 連結),【唔好放】—— 留畀 Google 後備處理,
 *    以免畀死連結學生。
 *
 * 如何新增一個學系:
 *   1. 上 Google 搜「site:polyu.edu.hk <某科目碼> "Subject Description Form" filetype:pdf」
 *   2. 開到官方 PDF,睇下 URL 係咪 .../<CODE>.pdf 嘅確定格式
 *   3. 【重要】用【兩個或以上】真實科目碼實測,確認個 folder 對所有 code 一致
 *      (好多系會用年份/level 分資料夾,或檔名含標題,呢啲砌唔到,要剔除)
 *   4. 留意大細階:PolyU 伺服器【分大細階】。預設用大寫 {CODE};若該系
 *      檔名係細階(例如 SHTM),加 `lower: true`。
 *
 * 以下每個樣板都已用多個真實科目碼實際核實(2026-06)。其餘大部分學系
 * (AF、MM、ME、BME、AAE、ISE、RS、SN、ENGL、LSGI、APSS、SD、SFT、
 * BSE、CEE、HTI… )都用 Sitecore hash / 年份 / level 路徑,【無法由 code
 * 砌出】,故不在此表,一律交畀 app.js 的 Google 後備處理。
 */
window.DEPARTMENTS = {
  // 電子計算學系 Department of Computing
  COMP: {
    name: '電子計算學系 / Computing',
    template: 'https://www.polyu.edu.hk/comp/docdrive/ug/subject/{CODE}.pdf',
  },
  // 應用生物及化學科技學系 Applied Biology & Chemical Technology
  ABCT: {
    name: '應用生物及化學科技學系 / ABCT',
    template: 'https://www.polyu.edu.hk/abct/docdrive/syllabus/{CODE}.pdf',
  },
  // 應用數學系 Applied Mathematics(註:CAR 通識科另有路徑,失效時靠 Google)
  AMA: {
    name: '應用數學系 / Applied Mathematics',
    template: 'https://www.polyu.edu.hk/ama/information/undergraduate/{CODE}.pdf',
  },
  // 英語教學中心 English Language Centre
  ELC: {
    name: '英語教學中心 / English Language Centre',
    template: 'https://elc.polyu.edu.hk/subjects/SDF/{CODE}.pdf',
  },
  // 電子及資訊工程學系 Electronic & Information Engineering
  EIE: {
    name: '電子及資訊工程學系 / EIE',
    template: 'https://www.eie.polyu.edu.hk/prog/syllabus/{CODE}.pdf',
  },
  // 物流及航運學系 Logistics & Maritime Studies(科目碼前綴為 LGT)
  LGT: {
    name: '物流及航運學系 / Logistics & Maritime Studies',
    template: 'https://www.lms.polyu.edu.hk/subject-syllabi/ug/{CODE}.pdf',
  },
  // 中國語文教學中心 Chinese Language Centre(科目碼前綴為 CLC)
  CLC: {
    name: '中國語文教學中心 / Chinese Language Centre',
    template: 'https://www.polyu.edu.hk/clc/docdrive/subjects/{CODE}.pdf',
  },
  // 酒店及旅遊業管理學院 School of Hotel & Tourism Management(科目碼前綴為 HTM)
  // 注意:此系檔名為【細階】,需 lower: true
  HTM: {
    name: '酒店及旅遊業管理學院 / SHTM',
    template: 'https://www.polyu.edu.hk/shtm/docdrive/subject_syllabi/{CODE}.pdf',
    lower: true,
  },
};
