# 交接單：特異點循環作品「線軸」收尾

給 Claude Code。目標：把已接入 v2-3d 的循環作品線軸（Spool）做完收尾、驗證，達到可部署狀態。

## 1. 背景與已定決策

- 循環作品（特異點 `kind:'loop'`）在時間線上用「線軸」表達：時間軸沿軌道走到作品處，化成紅線一圈圈纏住卡帶，一圈一輪，由下往上；圈上的角度＝窗口內的時間，繞回起點即重來。
- 所有循環作品同一套畫法，差異只來自資料。設計過程比較過「時層（疊片）」「迴圈（立環）」，最終選線軸。三種畫法的對照原型：`Anitime/prototypes/loop-pattern.html`。
- 完整的設計規則已寫在 `v2-3d/AGENTS.md` 末尾「Loop singularities: the spool」一節，以它為準。重點：
  - 遠看：循環卡帶腰間有緊密紅色細線圈（圈數＝輪數），普通卡帶不用紅色。
  - 選中：線圈展開包住整盒卡帶，同軌鄰居讓位（不做半透明）。舊圈更細更淡。
  - 起點後移只知順序 → 等距；被跳過的時間是同一螺旋上的虛線段，不是直線弦。
  - 不得捏造精確日期；無日期資料時各輪等長。
  - 劇透（顯示結局）後才出現：✕（重來）、最後一圈沿切線落回軌道（突破）、漸細斷尾（未完）、更早未計輪次。線上不加圓點。
  - 世界線（命運石之門）是另一種 `kind:'worldline'`，不要塞進線軸。

## 2. 已完成

| 範圍 | 檔案 |
|---|---|
| 幾何與資料正規化（純函式，桌面與平面共用） | `src/loop-spool.mjs`（新） |
| 3D 線軸：DOM 磁帶片段在 CSS 3D 中纏繞，真實遮擋；billboard 標籤 | `src/scene3d/Spool3D.jsx`（新） |
| 場景接入：開合動畫、鄰居讓位（`SPOOL` 常數）、逐輪閱讀、hover/點選、鍵盤 ← → / Esc、說明區閱讀器、移除舊的自轉環 | `src/scene3d/Scene3D.jsx`、`src/scene3d/scene3d.css` |
| 平面版線軸（詳情閱讀欄＋手機底部彈窗），逐輪、滑動、劇透 | `src/components/loop-figure.jsx`、`loop-figure.css`（新），`src/WorkDetail.jsx` |
| 手機列表遠看提示（海報腰間紅圈） | `src/vertical/VerticalTimeline.jsx`、`vertical.css` |
| 資料：寒蟬改為 `rounds` 新格式；新增海貓、夏日重現（佔位封面） | `src/catalog.json`、`server/seed.json`、`src/scene3d/release-years.json`、`public/covers/*-placeholder.svg` |
| 測試 | `tests/loop-spool.test.mjs`（新，6 項） |

驗證狀態：`node --test tests/*.mjs` 42 項全過；`vite build` 通過；已用 headless Chromium 截圖檢查桌面 1440×900（寒蟬、海貓、夏日重現、劇透、逐輪、詳情）與手機 390×844（列表提示、底部彈窗）。尚未在使用者的 Mac 上以 `npm run dev` 實機互動檢查。

資料格式（舊 `threads` 仍可讀，正規化見 `normalizeLoop`）：

```
singularity: {
  kind: 'loop', unit: '輪'|'局', window: '1983年6月', place: '雛見澤村',
  precision: 'month'|'day', shift: 'none'|'later',
  rounds: [{ label, also?: [篇章], seq?: 順序, sub?: 副標, out: 'reset'|'break'|'open' }],
  before?: true, outer?: { label: '元世界' }, verified: true|false
}
```

## 3. 待辦

### P0（上線前必做）

> 2026-12-01 進度：1 改為 draft（`Public.jsx` 的靜態 catalog 也只放出 published）；3 在 Chromium 驗過 hover 同步、詳情開合、減少動態效果，Safari 未驗；4 已讓遠看線軸捲動時不重算（0 次 DOM 變動），lift 由容器帶；5 已刪。2 寒蟬（oyashirosama.com BD-BOX 宣傳圖，裁去外框）與夏日重現（官網 KV，縮至 1000px）已換；海貓用官網 umineko.tv 的 BD Note.1 封面（只有 200×284，放大會略糊，找到更大的官方圖再換）。
1. **夏日重現資料核實**：6 輪是佔位；年份 2018 來自萌娘百科角色時間表。核實輪數與每輪起點順序，或在核實前把該作 `status` 改為 draft（catalog 與 seed 都要改）。`verified:false` 目前不會在前台顯示。
2. **換掉佔位封面**：海貓、夏日重現（以及原本的寒蟬）用的是 `*-placeholder.svg`。換成正式圖後跑 `npm run images:prepare`，並更新 width/height。
3. **實機互動檢查**（`npm run dev`，Chrome 與 Safari）：
   - 選中卡帶 hover 時卡帶會上浮 14px（`--hover-lift`），線軸不跟著動，確認是否需要同步。
   - 標題旁的 reactions 元件與「特異點 循環 N 輪」閱讀器並存時的版面。
   - 從循環作品打開詳情（飛行動畫）與關閉返回時，鄰居讓位與線軸收合是否順。
   - 開啟系統「減少動態效果」時，線軸直接到終態、可讀。
4. **效能**：選中時約 6×44 個磁帶元素，視野內每部循環作品另有收合狀態的線圈。滾輪捲動時 `lift` 每幀變化會讓 `Spool3D` 重算。量測捲動流暢度；必要時讓遠看狀態用更少段數、或把幾何 memo 到 (loop, size, grow) 並以容器 translateZ 處理 lift。
5. **清理**：刪除 `v2-3d/dist/spool-preview.tar`（截圖用，30MB）。

### P1
6. **總覽（Overview）與非焦點軌道**：目前遠看紅圈只在時間線模式的焦點軌道出現。決定總覽是否也顯示（建議顯示收合狀態，不可互動）。
7. **CMS 編輯器**：`/admin` 目前無法編輯 `singularity`。至少提供 JSON 欄位或 rounds 的增刪表單，存檔時以 `normalizeLoop` 驗證。
8. **海貓元世界的牽線**：4 局的線仍偏擠，沿圓周再拉開或改落在圓盤的不同象限。
9. **輪數少時的標題**：窗口標題可能貼近最上一圈，依輪數調整位置。

### P2
10. 世界線 `kind:'worldline'`（命運石之門）：同心、不同傾角的環（渾天儀），沿用同一組紅線與閱讀器語彙。
11. 現有說明區「日本 · 昭和」等文案使用中點，與使用者的 UI 規則（不用「·」作分隔）衝突。這是既有文案，修改前先問使用者。

## 4. 注意事項

- 專案不是 git repo，改動前自行備份。
- 另一個 agent 曾同時修改 `Scene3D.jsx` 與 `src/components/work-reactions.jsx`（visitor reactions）。動這兩個檔案前先讀最新內容，不要覆蓋 reactions 的改動。
- 公開頁面一律繁體中文；動畫標題保留原文；不要改寫 catalog 的作品介紹。
- 3D 場景中只對葉節點設 opacity，對 preserve-3d 群組設 opacity 會把 3D 壓平（Spool3D 已遵守）。
- 依 AGENTS.md：完成後跑 `npm run build` 與 `npm run test:sites`，把新的長期決定補進 AGENTS.md。
