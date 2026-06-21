/*
 * app.js
 * ---------------------------------------------------------------------------
 * 純前端邏輯:輸入正規化 → 驗證 → 砌直連 URL + Google 搜尋 URL → 渲染結果。
 * 冇後端、冇 API key、冇額度。依賴 departments.js 提供的 window.DEPARTMENTS。
 */
(function () {
  'use strict';

  // 寬鬆的科目碼格式:2–4 個字母前綴 + 3–6 個英數(且至少含一個數字)。
  // 涵蓋 COMP4133、ABCT1000、AMA1D01C、ELC1A10、EIE1D04、LGT4209、APSS1L01 等。
  var CODE_PATTERN = /^[A-Z]{2,4}(?=[A-Z0-9]*\d)[A-Z0-9]{3,6}$/;
  var RECENT_KEY = 'polyu-sdf-recent';
  var RECENT_MAX = 8;

  // AI 課程大要後端位置(由 index.html 嘅 window.SDF_API_BASE 設定)
  var API_BASE = window.SDF_API_BASE || '';

  // 章節標題(按語言)
  var LABELS = {
    zh: {
      button: '✨ AI 課程大要',
      loading: 'AI 生成緊摘要…(第一次可能要等幾秒)',
      langZh: '中文',
      langEn: 'English',
      intro: '一句簡介',
      mainContent: '主要學習內容',
      assessmentIlo: '評估方法與 ILO 對應',
      creditsPrereq: '學分 / 先修',
      empty: '(SDF 冇提供)',
    },
    en: {
      button: '✨ AI Course Summary',
      loading: 'Generating summary…',
      langZh: '中文',
      langEn: 'English',
      intro: 'Overview',
      mainContent: 'What you will learn',
      assessmentIlo: 'Assessment ↔ ILOs',
      creditsPrereq: 'Credits / Prerequisite',
      empty: '(not stated in SDF)',
    },
  };

  var els = {};

  document.addEventListener('DOMContentLoaded', function () {
    els.form = document.getElementById('search-form');
    els.input = document.getElementById('code-input');
    els.result = document.getElementById('result');
    els.recentWrap = document.getElementById('recent-wrap');
    els.recentList = document.getElementById('recent-list');
    els.examples = document.getElementById('examples');

    els.form.addEventListener('submit', function (e) {
      e.preventDefault();
      handleSearch(els.input.value);
    });

    // 示例碼 / 最近搜尋:點一下即填入並搜尋(事件委派)
    els.examples.addEventListener('click', onChipClick);
    els.recentList.addEventListener('click', onChipClick);
    els.result.addEventListener('click', onResultClick);

    renderRecent();
    els.input.focus();
  });

  function onChipClick(e) {
    var chip = e.target.closest('[data-code]');
    if (!chip) return;
    els.input.value = chip.getAttribute('data-code');
    handleSearch(chip.getAttribute('data-code'));
  }

  /** 去空白、移除內部空格、轉大寫 → "comp 4133" 變 "COMP4133" */
  function normalizeCode(raw) {
    return (raw || '').toUpperCase().replace(/\s+/g, '').trim();
  }

  /** 取出開頭的字母前綴(department prefix) */
  function getPrefix(code) {
    var m = code.match(/^[A-Z]+/);
    return m ? m[0] : '';
  }

  /** 砌 Google 搜尋 URL(保證路徑,domain 限定 + 提升命中率) */
  function buildGoogleUrl(code) {
    var q = 'site:polyu.edu.hk "' + code + '" "Subject Description Form" filetype:pdf';
    return 'https://www.google.com/search?q=' + encodeURIComponent(q);
  }

  /** 若前綴命中對照表,砌出官方 PDF 直連;否則回傳 null */
  function buildDirectLink(code) {
    var prefix = getPrefix(code);
    var dept = window.DEPARTMENTS[prefix];
    if (!dept) return null;
    // 有啲系(例如 SHTM)伺服器檔名係細階,需按 dept.lower 轉換
    var codeForUrl = dept.lower ? code.toLowerCase() : code;
    return {
      name: dept.name,
      url: dept.template.replace('{CODE}', codeForUrl),
    };
  }

  function handleSearch(rawValue) {
    var code = normalizeCode(rawValue);
    els.input.value = code;

    if (!code) {
      renderResult({ error: '請輸入科目碼(例如 COMP4133)。' });
      return;
    }

    var valid = CODE_PATTERN.test(code);
    var direct = buildDirectLink(code);
    var googleUrl = buildGoogleUrl(code);

    renderResult({
      code: code,
      valid: valid,
      direct: direct,
      googleUrl: googleUrl,
    });

    if (valid) saveRecent(code);
  }

  function renderResult(data) {
    if (data.error) {
      els.result.innerHTML =
        '<div class="result-card"><p class="result-msg warn">' +
        escapeHtml(data.error) +
        '</p></div>';
      els.result.hidden = false;
      return;
    }

    var html = '<div class="result-card">';
    html += '<div class="result-code">' + escapeHtml(data.code) + '</div>';

    if (!data.valid) {
      html +=
        '<p class="result-msg warn">呢個唔似標準科目碼格式,但你仍可照搜。</p>';
    }

    // 直連按鈕(若有)
    if (data.direct) {
      html +=
        '<a class="btn btn-primary" target="_blank" rel="noopener noreferrer" href="' +
        escapeHtml(data.direct.url) +
        '">📄 開啟官方 SDF（PDF）</a>';
      html +=
        '<p class="result-dept">直連:' + escapeHtml(data.direct.name) + '</p>';
      html +=
        '<p class="result-hint">若連結失效(可能改版或非該系科目),請用下面 Google 搜尋。</p>';
    } else {
      html +=
        '<p class="result-hint">此科目所屬學系未在直連名單內,請用 Google 搜尋官方 PDF。</p>';
    }

    // Google 後備按鈕(永遠提供)
    html +=
      '<a class="btn ' +
      (data.direct ? 'btn-secondary' : 'btn-primary') +
      '" target="_blank" rel="noopener noreferrer" href="' +
      escapeHtml(data.googleUrl) +
      '">🔍 用 Google 搜尋官方 SDF</a>';

    // AI 課程大要(只喺有直連 PDF 嘅學系顯示)
    if (data.direct) {
      html +=
        '<button type="button" class="btn btn-ai" data-ai-code="' +
        escapeHtml(data.code) +
        '" data-ai-lang="zh">' +
        LABELS.zh.button +
        '</button>';
      html += '<div class="ai-panel" id="ai-panel" hidden></div>';
    }

    html += '</div>';

    els.result.innerHTML = html;
    els.result.hidden = false;
  }

  /* ----- AI 課程大要 ----- */

  function onResultClick(e) {
    var trigger = e.target.closest('[data-ai-code]');
    if (!trigger) return;
    loadSummary(trigger.getAttribute('data-ai-code'), trigger.getAttribute('data-ai-lang') || 'zh');
  }

  function loadSummary(code, lang) {
    var panel = document.getElementById('ai-panel');
    if (!panel) return;
    var t = LABELS[lang] || LABELS.zh;
    panel.hidden = false;
    panel.innerHTML = '<div class="ai-loading"><span class="spinner"></span>' + escapeHtml(t.loading) + '</div>';

    fetch(API_BASE + '/api/summary?code=' + encodeURIComponent(code) + '&lang=' + lang)
      .then(function (r) {
        return r.json().then(function (body) {
          return { ok: r.ok, body: body };
        });
      })
      .then(function (res) {
        if (res.body && res.body.supported === false) {
          panel.innerHTML = '<p class="ai-msg">' + escapeHtml(res.body.message || '此學系未支援 AI 摘要。') + '</p>';
          return;
        }
        if (!res.ok || (res.body && res.body.error)) {
          panel.innerHTML = '<p class="ai-msg warn">' + escapeHtml((res.body && res.body.error) || '生成摘要失敗。') + '</p>';
          return;
        }
        renderSummary(panel, res.body);
      })
      .catch(function () {
        panel.innerHTML =
          '<p class="ai-msg warn">連線唔到 AI 後端。請確認本地後端已啟動(<code>node server/index.mjs</code>),或稍後再試。</p>';
      });
  }

  function renderSummary(panel, data) {
    var lang = data.lang === 'en' ? 'en' : 'zh';
    var t = LABELS[lang];
    var s = data.sections || {};
    var html = '';

    // 語言切換
    html += '<div class="ai-head">';
    html += langChip(data.code, 'zh', lang === 'zh', t.langZh);
    html += langChip(data.code, 'en', lang === 'en', t.langEn);
    html += '</div>';

    if (data.dept) html += '<p class="ai-dept">' + escapeHtml(data.dept) + '</p>';

    html += section(t.intro, s.intro ? '<p>' + escapeHtml(s.intro) + '</p>' : emptyMsg(t));
    html += section(t.mainContent, bulletList(s.mainContent, t));
    html += section(t.assessmentIlo, bulletList(s.assessmentIlo, t));
    if (s.creditsPrereq) html += section(t.creditsPrereq, '<p>' + escapeHtml(s.creditsPrereq) + '</p>');

    var note = data.disclaimer || 'AI 生成,僅供參考,以官方 SDF 為準。';
    if (data.cached) note += ' · 已快取';
    html += '<p class="ai-disclaimer">⚠️ ' + escapeHtml(note) + '</p>';

    panel.innerHTML = html;
  }

  function langChip(code, lang, active, label) {
    return (
      '<button type="button" class="ai-lang' + (active ? ' active' : '') + '" data-ai-code="' +
      escapeHtml(code) + '" data-ai-lang="' + lang + '">' + escapeHtml(label) + '</button>'
    );
  }

  function section(title, inner) {
    return '<div class="ai-section"><h3>' + escapeHtml(title) + '</h3>' + inner + '</div>';
  }

  function bulletList(arr, t) {
    if (!arr || !arr.length) return emptyMsg(t);
    return '<ul>' + arr.map(function (x) { return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul>';
  }

  function emptyMsg(t) {
    return '<p class="ai-empty">' + escapeHtml(t.empty) + '</p>';
  }

  /* ----- 最近搜尋(localStorage) ----- */

  function getRecent() {
    try {
      var v = JSON.parse(localStorage.getItem(RECENT_KEY));
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecent(code) {
    var list = getRecent().filter(function (c) {
      return c !== code;
    });
    list.unshift(code);
    list = list.slice(0, RECENT_MAX);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch (e) {
      /* localStorage 不可用時靜默略過 */
    }
    renderRecent();
  }

  function renderRecent() {
    var list = getRecent();
    if (!list.length) {
      els.recentWrap.hidden = true;
      return;
    }
    els.recentList.innerHTML = list
      .map(function (code) {
        return (
          '<button type="button" class="chip" data-code="' +
          escapeHtml(code) +
          '">' +
          escapeHtml(code) +
          '</button>'
        );
      })
      .join('');
    els.recentWrap.hidden = false;
  }

  /* ----- 工具 ----- */

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
