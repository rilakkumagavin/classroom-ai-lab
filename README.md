# 班務實驗室｜用 AI 打造學生打卡系統

[15 堂建置課](https://rilakkumagavin.github.io/classroom-ai-lab/) · [完整建置包](https://rilakkumagavin.github.io/classroom-ai-lab/classroom-v61.zip) · [黑板體驗](https://rilakkumagavin.github.io/classroom-ai-lab/classroom.html?mode=board)

本教材以班級打卡系統第 61 版為基礎。從空白試算表開始，完成教師後台、學生帳號、教室點名、作業與聯絡簿、能量及小怪獸、黑板工具、QR、統計與學期維護。

## 安裝

1. 先讀 [建置手冊](v61/GUIDE.txt) 第 2 課。用新的試算表開啟綁定 Apps Script 專案，複製 v61/main 內 Code.gs 與五個同名 HTML 檔，設定台北時區，執行 setup，再部署網頁應用程式。
2. 先用部署者帳號、僅限自己及 [虛構名單](v61/roster.txt) 操作。教師預設只有部署者，另可用 TEACHERS 設定共管名單。共管教師可存取所有班級。
3. 免登入 QR 依第 11 課另建專案，使用同一套六個檔案。跨機構學生登入才需第 12 課與 v61/bridge。原校專用部署、金鑰及版本服務均未隨附。請勿上傳私鑰、班級名單、教室連結或指令碼屬性。
4. 網站 classroom.html 為 Kiosk 介面搭配 demo.js 模擬資料，與正式試算表無連線。Google 端授權、登入與雲端寫入需由各校在部署環境驗收。

原系統設計者：青溪國小資訊組 Gavin Huang
