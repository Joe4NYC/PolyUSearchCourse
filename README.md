# PolyU SDF 快速搜尋 · Subject Description Form Finder

輸入 PolyU 科目碼(例如 `COMP4133`),即刻搵到對應嘅 **Subject Description Form (SDF)**,慳返自己上 Google 逐次打 query 嘅功夫。

> ⚠️ **非官方** 學生自製工具。本站只會**連去** PolyU 官方公開文件,**並不存放**任何 PDF。一切科目資料以**官方 SDF / Academic Registry 為準**。

## 點解需要呢個工具

PolyU 嘅 SDF 都係公開 PDF,但**散落喺各個學系自己網站**,而且 URL 格式逐個系唔同,亦冇官方對外公開嘅統一搜尋器(官方 [ePublic](https://www38.polyu.edu.hk/ePublic/subject-search.jsf) 同圖書館 Course Programmes Database 都要登入)。學生唯有自己上 Google 搵。本站就係將呢一步自動化。

## 點運作(兩條路徑)

1. **直連加速層** —— 若科目所屬學系已收錄喺 [`js/departments.js`](js/departments.js),會按已知 URL 格式直接砌出官方 PDF 連結,一撳直達。
2. **Google 搜尋後備** —— 永遠同時提供一條 domain 限定嘅精準 Google query
   (`site:polyu.edu.hk "<CODE>" "Subject Description Form" filetype:pdf`),
   覆蓋未收錄學系,或直連失效時用。

純前端、零後端、零 API key、零額度限制。

> 註:刻意**唔用** Google Custom Search JSON API —— 該 API 已不接受新用戶,並將於 2027-01-01 停用。改用純前端 query 交畀 Google 搜尋頁,長遠穩定。

## 本地預覽

```bash
cd PolyUSearchCourse
python3 -m http.server 8000
# 瀏覽器開 http://localhost:8000
```

或直接用瀏覽器打開 `index.html` 亦可(無用 ES modules,`file://` 正常運作)。

## 部署(免費)

純靜態檔案,可直接放上:

- **GitHub Pages** —— push 上 repo,Settings → Pages 揀 branch 即可。
- **Cloudflare Pages** —— 連 repo,build command 留空,output 設為根目錄。

## 維護:新增一個學系直連

`js/departments.js` 係全站**唯一需要人手維護**嘅資料。新增步驟:

1. Google 搜 `site:polyu.edu.hk <某科目碼> "Subject Description Form" filetype:pdf`。
2. 開到官方 PDF,確認 URL 係 `.../<CODE>.pdf` 嘅**確定型格式**(可由科目碼直接砌出)。
3. 係先加一行,`prefix` 全大寫,`template` 用 `{CODE}` 做佔位符。

> ❗ 凡用 hash、年份、level 等令到**無法由 code 砌出** URL 嘅學系(例如 ME、AF、BRE、CBS),**唔好**加入直連 —— 留畀 Google 後備,免得畀死連結學生。新增前請用**兩個或以上真實科目碼**實測一致先好加,亦留意伺服器**分大細階**(細階檔名要加 `lower: true`)。

**目前已核實收錄(8 個學系,每個都用多個真實科目碼實測)：**

| 前綴 | 學系 |
|------|------|
| COMP | 電子計算學系 |
| ABCT | 應用生物及化學科技學系 |
| AMA  | 應用數學系 |
| ELC  | 英語教學中心 |
| EIE  | 電子及資訊工程學系 |
| LGT  | 物流及航運學系 |
| CLC  | 中國語文教學中心 |
| HTM  | 酒店及旅遊業管理學院(SHTM,細階檔名) |

> 其餘大部分學系(AF、MM、ME、BME、AAE、ISE、RS、SN、ENGL、LSGI、APSS、SD、SFT、BSE、CEE、HTI…)都用 Sitecore hash / 年份 / level 路徑,**無法由科目碼砌出**,故統一交畀 **Google 後備**(對所有科目都work)。呢個係 PolyU 寄存方式不一所致,並非工具缺陷。

## 檔案結構

```
PolyUSearchCourse/
├── index.html          # 單頁:搜尋框 + 結果 + 免責聲明
├── css/style.css       # 響應式樣式
├── js/app.js           # 正規化 / 驗證 / query 構造 / 渲染 / 最近搜尋
├── js/departments.js   # 學系前綴 → URL 樣板對照表(要維護嘅資料)
└── README.md
```

## 日後可加

- 內嵌 Google Programmable Search 小工具(結果留喺站內)。
- 若想要即時、精準跳轉到單一 PDF,可轉為自建索引(爬各系科目頁起 `subjects.json`)。
- 深色模式、PWA(加到主畫面)、自訂 domain。

---

## ✨ AI 課程大要

喺 8 個直連學系(COMP / ABCT / AMA / ELC / EIE / LGT / CLC / HTM)嘅結果卡,會多一個 **「✨ AI 課程大要」** 按鈕。撳一下用**中文或英文**摘要該科:① 一句簡介 ② 主要學習內容 ③ **評估方法與 ILO 對應** ④ 學分/先修。其餘學系唔顯示此按鈕(後端定位唔到官方 PDF)。

> ⚠️ AI 生成,僅供參考,一切以官方 SDF 為準。

### 架構

純前端 + 一個細後端(收埋金鑰、call LLM)。**API key 永不入瀏覽器。** LLM 做成可換 provider:

| `LLM_PROVIDER` | 用途 | PDF 處理 |
|---|---|---|
| `mock` | 唔使任何模型,回示例(測流程/前端) | 不適用 |
| `local` | 本地 OpenAI 相容端點(Ollama 等) | 後端先抽 PDF 文字再餵 |
| `claude` | 生產,Anthropic Claude | **原生讀 PDF**,免抽文字 |

**成本控制**:摘要按 `code+lang` 快取(本地檔案 / 生產 KV),第一個學生觸發一次平價 call,之後即時免費;生產加每 IP 限流。

### 本地測試(三選一)

```bash
npm install
cp .env.example .env        # 預設 LLM_PROVIDER=mock,直接可跑
node server/index.mjs       # 後端起喺 http://localhost:8787
# 另一個終端機:
python3 -m http.server 8000 # 前端;開 http://localhost:8000
```

- **mock**(預設):即刻有示例摘要,驗證流程同前端。
- **local**:`.env` 設 `LLM_PROVIDER=local`;先 `ollama pull qwen2.5 && ollama serve`(`OPENAI_BASE_URL`/`OPENAI_MODEL` 可改,支援 LM Studio / llama.cpp 等 OpenAI 相容端點)。
- **claude**:`.env` 設 `LLM_PROVIDER=claude` + `ANTHROPIC_API_KEY`(預設 `claude-haiku-4-5`)。

### 生產部署(Cloudflare Pages)

1. Pages 連 repo;build command 留空,output 設根目錄(`functions/` 會自動成為 `/api/*`)。
2. 綁 KV namespace,variable name = **`SDF_CACHE`**(快取 + 限流)。
3. 環境變數:**`ANTHROPIC_API_KEY`**(必須)、`ANTHROPIC_MODEL`(可選)。
4. 前端同源,`window.SDF_API_BASE` 自動用空字串,call `/api/summary`。

### 新增檔案

```
server/            # 本地 dev 後端(Node,零框架)
  index.mjs        # /api/summary 路由 + .env 載入
  departments.mjs  # 後端版 8 個直連學系對照
  pdf.mjs          # 下載 PDF + 抽文字(pdf-parse)
  llm.mjs          # provider 抽象(mock / local / claude)
  prompt.mjs       # system prompt + 四章節結構
  cache.mjs        # 本地檔案快取
functions/api/
  summary.js       # Cloudflare Pages Function(生產;Claude 原生 PDF + KV)
.env.example       # provider / 端點 / 金鑰設定
```

> 維護:新增直連學系時,`js/departments.js`(前端)同 `server/departments.mjs`(後端)**兩處都要加**。
