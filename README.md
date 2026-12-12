# FretDock — AI 互動吉他指板與和聲編曲工作室（Project B）

> **線上展示網址（GitHub Pages）**：https://saintlin1116.github.io/fretdock-project-b/
> **課程**：設計思考與行動 APP 程式設計應用 — Project B 自主專案

深色錄音室風格的 **AI 互動吉他指板、即時伴奏編曲與 YouTube 練歌工作區**，整合 **Firebase Authentication（Google 登入）**、**Cloud Firestore（跨裝置個人資料同步）** 與 **Firebase Cloud Functions（Gemini AI 編曲教練）**。

---

## 快速體驗指南（同儕互評 3 分鐘導覽）

1. **調性與指板互動**：點選上方任一調性與順階和弦卡片，指板立即亮燈並刷弦發聲；可切換 Drop 2 / Shell 把位、Capo 換算、14 種音階與反查和弦模式。
2. **排進行與 MIDI 匯出**：點選 4 個和弦加入底部草稿條，開啟鼓機與自動 Bass 按 `Space` 循環試聽，並可一鍵匯出標準 `.mid` 檔。
3. **Google 登入與雲端同步**：點擊右上角 **「Google 登入」**，系統會將訪客期間建立的命名草稿、最愛和弦與 YouTube 練歌循環依 `updatedAt` 自動合併至 Cloud Firestore；重新整理或換裝置登入同一帳號皆即時同步。
4. **Gemini AI 編曲教練**：點擊右上角 **「AI 教練」**，選擇風格（City Pop / Neo-Soul / Jazz / J-Pop / 抒情）或聲部導引健檢，經 Firebase Function 驗證身分後呼叫 Gemini 生成改編進行與把位建議（支援逐格試聽、一鍵套用與 A/B 還原；未登入訪客亦可直接體驗本地樂理引擎試用模式）。
5. **YouTube 練歌工作區**：切換至頂部 **「YouTube 練歌」** 分頁，貼上影片網址設定 A-B 循環與降速練習，並將筆記和弦一鍵匯入編曲草稿條。

---

## 課程文件與測試檢核

- 系統開發需求定義書：`docs/系統開發需求定義書.md`
- 系統規劃書（PRD）：`docs/系統規劃書_PRD.md`
- 最終系統規格書：`docs/最終系統規格書.md`
- W14 測試檢核表：`testing/學生操作測試檢核表.csv`、`testing/AI技術檢核表.csv`

---

## 系統架構（Firebase + GitHub Pages）

- **前端靜態託管**：React 19 + TypeScript + Tailwind CSS v4（Vite 建置 `dist/`，由 GitHub Actions 自動部署至 GitHub Pages）
- **帳號驗證**：Firebase Authentication（Google 登入，支援桌面 Popup 與手機瀏覽器 Redirect 自動降級）
- **雲端資料庫**：Cloud Firestore（`asia-east1`，依 `users/{uid}/{drafts,favorites,youtubeLoops,settings}` 隔離並套用 `firestore.rules`）
- **AI 後端函式**：Firebase Cloud Functions v2（`asia-east1`，`aiReharmonize`），驗證 Firebase ID Token、實施每分鐘速率限制，透過 Secret Manager 安全呼叫 Google Gemini API

---

## 本機開發與部署

```bash
cp .env.example .env.local   # 填入公開的 Firebase Web 設定與 Function URL
npm install
npm run dev
```

建置檢查：

```bash
npm run build
npm --prefix functions run build
```
