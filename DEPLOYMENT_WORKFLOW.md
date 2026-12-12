# FretDock 部署、多分支與發版規範（Deployment & Release Workflow）

> 本文件記錄 FretDock 的 4 分支多環境策略（免費正式版、評審凍結版、新功能 Pro 開發版、付款測試版）與 Chrome Web Store 發版狀態，供日後開發與接手對照。

---

## 一、四分支與多網址環境對照

| 環境用途 | Git 分支 | Vercel 網址 | 存取權限 | 說明與注意事項 |
| :--- | :--- | :--- | :--- | :--- |
| **① 正式免費版**（對外一般用戶） | `main` | `https://fretdock.vercel.app/` | 公開免登入 | 穩定免費版，**不含任何 Pro 功能**。舊網址 `fretcraft-puce.vercel.app` 已設 301 轉址至此。 |
| **② 評審專用 Pro 穩定版**（比賽凍結） | `feat/pro` | `https://fretcraft-git-feat-pro-saintlin1116.vercel.app/` | 公開免登入（已於 Vercel 關閉 Deployment Protection） | 全功能 Pro 體驗版（免付款牆），供比賽評審測試。**原則上凍結不動**，除非確認新功能完全穩定才選擇性合併。 |
| **③ 新功能 Pro 開發版**（實驗／迭代） | `feat/pro-next`（從 `feat/pro` 切出） | `https://fretcraft-git-feat-pro-next-saintlin1116.vercel.app/` | 公開免登入 | 專心開發新 Pro 功能（例如智慧排把位、分軌 MIDI、分享連結、五度圈等），免付費牆干擾，不影響 ① 與 ②。 |
| **④ 付款功能測試版**（後續開發） | `feat/billing`（需要時從 `feat/pro` 或 `feat/pro-next` 切出） | `https://fretcraft-git-feat-billing-saintlin1116.vercel.app/`（推上 GitHub 後由 Vercel 自動建立） | 依需求設定 | 專門測試 Lemon Squeezy 沙盒刷卡、序號授權碼、VIP 白名單與 Pro 鎖頭 UI。測試金鑰於 Vercel 環境變數限定套用至 `feat/billing` 分支。 |

---

## 二、同步與合併規則

1. **新功能一律在 `feat/pro-next` 開發與實測**：
   - 不直接改動已凍結的 `feat/pro`（保護評審網址穩定）。
   - 若某項新功能測試穩定且希望納入比賽展示，再選擇性 `merge` 或 `cherry-pick` 回 `feat/pro`。
2. **免費版共用改善同步到 `main`**：
   - 切至 `main`，以 `git cherry-pick <commit>` 單獨套用該筆變更（確保不混入 Pro 專屬功能），驗證 `npm run build` 後推送至 `origin/main`。
3. **付款功能與新功能分開開發**：
   - 付費牆與金流邏輯留在 `feat/billing`，待準備正式開賣時再與 `feat/pro-next` 合併推出。
4. **比賽結束後**：
   - 可視需要回 Vercel `Settings → Deployment Protection` 重新開啟 Preview 分支的 Vercel Authentication 保護。

---

## 三、Chrome Web Store 發版紀錄

- **2026-12-04 — `v1.1.3` 已過審上線**
  - 內容：FretDock 品牌更名與新版金色撥片 Icon（免費版）。
  - 注意：`v1.1.3` **尚未包含**「限定四弦組（4-3-2-1 / 5-4-3-2 / 6-5-4-3）」、3 種多和弦組合琶音及靠左收合按鈕優化。
- **下一版規劃（`v1.1.4`）**
  - 待免費版 UI 調整穩定後，將 `package.json` 與 `public/manifest.json` 升版至 `1.1.4`，於 `main` 分支建置並打包 `fretdock-v1.1.4.zip` 上傳 Chrome Web Store。

---

## 四、Chrome 外掛未來整合構想（YouTube 分頁自動帶入）

- **目前狀態（`v1.1.3`）**：
  - 為求商店最快過審與零資料收集，`public/manifest.json` 僅申請 `sidePanel` 單一權限，外掛目前無法讀取左側瀏覽器分頁的網址，且商店已上線的 `v1.1.3` 為免費版（尚未納入 YouTube 練歌頁）。
- **未來實作方式（`activeTab` 權限）**：
  - 在 `manifest.json` 補上極輕量的 **`activeTab`** 權限（無需全分頁讀取的 `tabs` 權限）。
  - 僅在使用者**主動點擊外掛圖示**或按下側邊欄的「抓取目前分頁 YouTube 影片」時，才讀取當前這一個分頁的網址並解析 `videoId`，自動帶入 YouTube 練歌（並觸發該首歌的歷史 BPM／對齊點／和弦筆記自動還原）。
- **商店審查與商業切分備忘**：
  - 送審 Chrome Web Store 時，於 Privacy Practices 補填一行 `activeTab` 權限說明：「僅在使用者主動點擊時讀取當前 YouTube 分頁網址以載入練歌工具，不背景監控或收集瀏覽紀錄」，審查難度低。
  - 後續發新版外掛時，需決定 YouTube 練歌與自動抓影片是要作為免費版亮點，或是透過 Pro 授權碼解鎖。
