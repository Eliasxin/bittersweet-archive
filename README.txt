《心機｜Double Shuffle》—《苦盡甘來未必來》閱讀播放器更新包
適用目標：https://april-showers-bring-may-flowers.pages.dev/
保留原有章節及音樂連結（包含〈最後一名病人〉／告五人〈癒合〉）。

1. 將 music-player.js、music-player.css 上傳至 index.html 所在目錄。
2. 在 index.html 的 </body> 前加入：
<link rel="stylesheet" href="./music-player.css">
<script src="./music-player.js" defer></script>
3. Commit 並測試。

這是增量更新，不是整站備份；無法取得原始碼，尚未實站驗證。不要覆蓋原始 app.js、index.html、styles.css 或 data。
依據已知 readerMusicFrame / readerMusicDock 設計，偵測播放器隱藏、移除及頁面離開。若切換文章時保留相同播放器，須在原本切換與關閉文章函式呼叫 window.BittersweetMusic?.leaveArticle()。文章結尾按鈕需要符合 readerBody、readerContent、articleContent、reader-body 或 reader-content 的容器。暫停與繼續依賴 YouTube iframe 指令；首次播放可能需手動點擊影片。循環設定切換可能重新載入影片。
測試：進入首篇→播放→循環→暫停／繼續→閱讀完畢停止→關閉文章→換篇。
