# V3 既有網站更新（優先閱讀）

完整網站 ZIP。既有 GitHub 專案請覆蓋 `app.js`、`index.html`、`scripts/sync_notion.py`（可一併更新 README 與 tests）；其餘維持原樣。**不要覆蓋已同步的 data/chapters.json**，本包是空陣列初始檔。

Notion 章節資料庫欄位：`音樂連結`（URL，HTTPS YouTube 單部影片）、`音樂名稱`（文字）、`循環播放`（核取方塊）。音樂名稱空白時顯示本篇閱讀配樂。未勾選循環則單次播放。空白或不支援的網址不顯示播放器。舊 JSON 尚無 soundtrack 欄位時，暫時保留第一篇原配樂；成功同步後以 Notion 為準，空白即移除。請先補填第一篇配樂，再執行 Actions → Sync Double Shuffle Notion Chapters → Run workflow。原有工作流程為手動觸發，Cloudflare 隨 GitHub 更新部署；不必重設 Secrets。站外 YouTube 播放不受網站控制。

# 《心機》｜《苦盡甘來未必來》從零架站

本包提供整個新網站所有必要檔案。沒有使用者原創小說的逐字全文，`data/chapters.json` 初始內容為 `[]`。

## 第一步：GitHub

建立新儲存庫（建議名稱 `bittersweet-archive`），選公開，預設分支 `main`。
將本 ZIP 解壓縮後的**內容**（不是 ZIP 本身，也不是多包一層資料夾）上傳到儲存庫。
注意 `.github/workflows/sync-notion.yml` 必須放在正確的隱藏路徑。

## 第二步：Cloudflare Pages

Cloudflare Dashboard → Workers & Pages → 建立 Pages → 連 GitHub 儲存庫。
建議專案名稱 `bittersweet-archive`（依當下是否可使用）。
Framework preset = None；Build command 可留空或使用 `exit 0`；Output directory = `.`；Production branch = `main`。

## 第三步：GitHub Actions Secrets

Settings → Secrets and variables → Actions → New repository secret，新增：

- `NOTION_TOKEN`：既有 Integration Token。
- `NOTION_DATABASE_ID`：共用**章節資料庫** ID（不是作品資料庫）。
- `NOTION_WORK_PAGE_ID`：Notion「作品資料庫」中《苦盡甘來未必來》那筆**作品頁面 ID**（不是章節頁 ID）。
- `NOTION_DATA_SOURCE_ID`：**可選**；當共用資料庫有多個 data source 時才需要。

Notion 整合須有章節資料庫與作品頁的讀取權限。

## 第四步：發佈第一篇

在 Notion 〈最後一名病人〉確認：

- 所屬作品 = 《苦盡甘來未必來》
- 發布狀態 = 已發佈
- 網站公開 = ☑
- 章節順序 = 1
- 網站章節識別碼 = last_patient
- 閱讀分級 = 一般
- 正文已完整寫在 Notion 頁面內容區（不是只寫屬性）。

GitHub Actions → Sync Double Shuffle Notion Chapters → Run workflow。
成功後 `data/chapters.json` 會包含**全文**（公開 GitHub 倉庫中任何人都能看到），Cloudflare 自動部署。
正式網址是 Cloudflare 給你的 `*.pages.dev`，預先不要假定一定可用。
文章網址：`https://你的網域.pages.dev/#/read/last_patient`。

第一篇請在 Notion 填寫音樂名稱「告五人－癒合」、音樂連結 `https://www.youtube.com/watch?v=3O6LTk8Kct0`，勾選循環播放。讀者主動點擊播放後，依 Notion 設定循環；若瀏覽器阻擋自動播放，請再點影片內播放鍵。影片內可暫停／繼續，文章結尾可停止，關閉文章、切換篇章或返回目錄會移除播放器。循環可在播放前切換。站外 YouTube 分頁的播放不受本站控制。

注意：網站目前尚未替你建立 GitHub/Cloudflare 專案，亦未發佈 Notion 正文。

## V4 富文字更新
覆蓋 app.js、styles.css、scripts/sync_notion.py、tests/test_publish.py，保留 data/chapters.json 線上版本。執行原有 Sync Double Shuffle Notion Chapters workflow 重新同步全部公開章節。支援正文富文字與段落格式；頁面整體字體、圖片等不在此次支援範圍。
