# FretDock — 系統規劃書（產品需求文件 / PRD）

> **課程專案**：設計思考與行動 APP 程式設計應用 — Project B 自主專案規劃與系統設計
> **產品名稱**：FretDock（吉他指板與 AI 智慧和聲編曲工作室）
> **文件版本**：v1.0
> **部署形式**：獨立響應式 Web App（GitHub Pages / Vercel）＋ 選配 Chrome Side Panel 側邊欄外掛

---

## 1. 產品概述與核心定位

### 1.1 專案背景與解決問題
吉他手與編曲新手在抓歌、練琴與創作時，常被迫在「樂理和弦表網站」「指板查詢工具」「YouTube 影片」與「DAW 軟體」之間反覆切換。**FretDock** 旨在將「調性順階與代理和弦速查」「雙向互動 SVG 吉他指板」「即時伴奏進行草稿條」「YouTube 練歌循環」與「內建 Gemini AI 編曲教練」整合於單一深色工作室介面，並透過 **Google 登入（Firebase Auth）** 與 **Cloud Firestore** 提供跨裝置個人草稿與收藏同步。

### 1.2 目標使用者畫像（Personas）
| 使用者類型 | 典型需求 | 在 FretDock 中的核心價值 |
| :--- | :--- | :--- |
| **自學吉他手／社團學生** | 查開放與封閉按法、Capo 移調換算、跟 YouTube 降速練歌 | 互動指板＋Capo 自動建議＋YouTube A-B 循環與漸進加速 |
| **進階玩家／編曲創作者** | 擺脫單調三和弦、找代理／借用和弦、練 Drop 2 聲部連接 | 兩段式張力延伸＋代理和弦欄＋AI 風格改編＋標準 MIDI 匯出 |
| **即興與 Solo 練習者** | 搞懂指板音階與和弦內音的對應、找伴奏跟著彈 | 14 種全指板音階探索＋內建鼓機／自動 Bass 伴奏機 |

---

## 2. 系統架構與技術選型

本系統完整涵蓋課程 Project B 必備之四項核心技術：**GitHub Pages**、**Google 登入（Firebase Auth）**、**Cloud Firestore** 與 **內建 Gemini AI**。

### 2.1 系統架構與雲端分工圖
```mermaid
flowchart LR
    subgraph Client["前端應用（React + TypeScript + Tailwind CSS）"]
        Browser["使用者瀏覽器 / 手機 / Chrome Side Panel"]
        Engine["本地樂理與音訊引擎\n(tonal + chords-db + smplr Web Audio)"]
        LocalCache["本地快取 (localStorage)\n支援離線即時操作"]
        Browser --- Engine
        Browser --- LocalCache
    end

    subgraph Hosting["前端靜態託管"]
        GHPages["GitHub Pages\n(GitHub Actions 自動部署)"]
    end

    subgraph Firebase["後端服務（Firebase）"]
        Auth["Firebase Authentication\nGoogle 帳號登入 / 登出"]
        Firestore["Cloud Firestore\n個人草稿 / 最愛和弦 / 練歌紀錄\n(套用 UID 存取規則)"]
        Proxy["後端 API 代理\n(Cloud Functions / Vercel Serverless)"]
    end

    subgraph AI["AI 推論服務"]
        Gemini["Google Gemini API\n(含本地樂理備援引擎)"]
    end

    Browser -->|載入靜態網頁| GHPages
    Browser <-->|身分驗證| Auth
    Browser <-->|雲端同步讀寫| Firestore
    Browser -->|送出和弦進行與風格需求| Proxy
    Proxy -->|安全呼叫 API Key| Gemini
```

### 2.2 技術棧清單
| 層級 | 技術／套件 | 職責說明 |
| :--- | :--- | :--- |
| **前端框架** | React 19 + TypeScript + Vite + Tailwind CSS v4 | 高響應度單頁應用（SPA），支援桌面三區佈局與行動版／窄螢幕切換 |
| **靜態部署** | GitHub Pages（GitHub Actions） | 發布前端靜態網頁，提供公開網址供同儕與行動裝置開啟 |
| **樂理運算** | `tonal`（Tonal.js） | 12 調音階計算、順階和弦生成、同音異名校正、指板反查和弦 |
| **和弦指型** | `@tombatossals/chords-db` ＋ 自研演算法 | 常用開放／封閉指型庫，結合演算法即時生成 Drop 2（4 轉位×3 弦組）與 Shell 張力指型 |
| **即時音訊** | `smplr`（Web Audio Soundfont） | 8 種擬真樂器音色、15–30ms 擬真刷弦延遲、合成鼓機與 Bass 伴奏 |
| **身分驗證** | Firebase Authentication（Google Provider） | 使用者登入、登出、登入狀態維持與頭像顯示 |
| **雲端資料庫** | Cloud Firestore | 跨裝置儲存使用者專屬進行草稿、最愛和弦、YouTube 循環與個人偏好設定 |
| **AI 引擎** | Google Gemini API（`gemini-2.5-flash-lite` / `gemini-2.0-flash`）＋ 本地備援 | 結構化 JSON 輸出和弦改編、聲部連接分析、把位優化與 Solo 音階建議 |

---

## 3. 核心功能模組規格

### 模組 A：調性總覽與色彩延伸（Key Explorer）
1. **調性與調式選擇**：支援 12 個根音 × **大調（Major）／自然小調（Natural Minor）／和聲小調（Harmonic Minor）**，並提供一鍵切換「關係大小調」與「平行大小調」。
2. **順階和弦列**：橫向展示 7 個順階級數，依和聲功能以視覺色標區分（主音 Tonic、下屬 Subdominant、屬音 Dominant），可切換「三和弦（Triads）」或「七和弦（7th Chords）」。
3. **兩段式色彩延伸列**：
   - **順階安全延伸**：`maj7`、`add9`、`sus2`、`sus4`、`6`、`m7`、`m9`、`m11` 等。
   - **調外變化張力（Altered / Outside）**：針對屬和弦、大和弦、小和弦提供 `7b9`、`7#9`、`7#11`、`7b13`、`maj7#11`、`6/9`、`m6`、`m(maj7)`，並附白話聽感提示。
4. **即時聯動**：點擊任一和弦卡片即刻刷弦發聲，同步更新吉他指板與右側代理和弦欄；支援鍵盤快捷鍵瀏覽與自由輸入任意和弦符號。

### 模組 B：代理與借用和弦面板（Substitution Drawer）
1. **多維度替代提案**：依當前選取之級數，分類呈現：
   - **同功能代理**（如 `I ↔ iii / vi`、`IV ↔ ii`）
   - **調式互換／借用和弦**（如大調借用 `iv`、`bVI`、`bVII`、`bIII`）
   - **副屬和弦（Secondary Dominants）**（如 `V7/vi`、`V7/ii`）
   - **三全音代理（Tritone Sub）與經過減七（Passing Dim7）**
2. **本調常用調外捷徑**：常駐高頻借用和弦快捷列，方便一鍵試聽並直接加入或取代草稿條中的指定小節。

### 模組 C：雙向互動 SVG 吉他指板（Interactive Fretboard & Scale Explorer）
1. **四種探索模式**：
   - **指型模式（Voicing）**：顯示可彈奏指型，支援依類型篩選（全部／常用／Drop 2／Drop 2 無根音／Shell 變化張力）與弦組篩選（1–4 弦、2–5 弦、3–6 弦）。
   - **全指板組成音（All Notes）**：標示整把指板上所有和弦組成音，並以特殊外框突顯調外張力音。
   - **反向查和弦（Reverse Finder）**：點擊指板各弦格位，即時反推可能的和弦名稱與在當前調性中的級數，可一鍵加入進行條。
   - **全指板音階探索（Scale Explorer）**：支援 12 調 × **14 種音階**（大小調五聲、大小調藍調、七大教會調式、和聲小調、旋律小調、全音音階），支援音名／級數（`R, b3, 4, b5, 5, b7`）切換、藍調特徵音高亮與當前和弦安全音疊加。
2. **吉他手實戰設定**：
   - **固定把位（Position Lock）**：`自由`、`0–4 格`、`5–9 格`、`7–12 格`，便於練習同把位聲部連接（Voice Leading）。
   - **Capo（移調夾）自動換算**：支援 0–7 格並自動推薦好按的開放把位（如 Eb 調推薦 Capo 1 彈 D 或 Capo 3 彈 C），指板顯示相對 Capo 形狀、發聲維持原調音高。
   - **特殊調弦**：支援 `Standard (EADGBE)`、`Drop D`、`降半音 (Eb)`、`DADGAD`。
   - **窄螢幕自適應**：螢幕寬度 `< 540px`（手機或 Chrome Side Panel）自動切換為直向 5 格和弦圖。

### 模組 D：編曲進行草稿條、伴奏機與 MIDI 匯出（Progression Scratchpad）
1. **A/B 雙段編曲結構**：提供 Section A 與 Section B（各最多 16 格），支援單段循環或 A→B 串聯播放、區間選取循環（Loop Selection）與步進錄音（Step Rec）。
2. **細緻編輯與拖拉互動**：支援拖曳加入與邊緣豎線拖曳排序、每格獨立拍數／指型／把位鎖定、全進行一鍵升降調。
3. **即時伴奏與音色引擎**：
   - **12 種刷弦／指彈節奏型**（含流行、指彈、Funk/City Pop、Bossa Nova、Neo-Soul、5 種爵士 Comping）與 **3 種拍號**（`4/4`、`3/4`、`6/8`）、BPM 調整。
   - **內建極簡鼓機**（Pop/Rock、Jazz Swing、Bossa、Lo-fi、Waltz）與 **自動 Bass 伴奏**（Root、Walking Bass）。
   - **8 種高質感 Soundfont 音色**（鋼弦木吉他、尼龍吉他、電鋼琴、爵士空心電吉他、清音電吉他、悶音電吉他、平台鋼琴、溫暖合成墊音）。
4. **預設與匯出**：內建 **10 組精選範例進行**；支援命名草稿存檔、一鍵複製純文字和弦譜，以及 **一鍵匯出標準 MIDI 檔（`.mid`）** 供匯入 DAW 繼續製作。

### 模組 E：內建 Gemini AI 編曲與聲部連接教練（AI Harmony Coach）
1. **兩種核心任務模式**：
   - **風格重配和聲（Style Reharmonize）**：提供 5 種目標風格預設（**City Pop**、**Neo-Soul**、**Jazz 2-5-1**、**J-Pop 王道**、**抒情張力 Emotional**），並支援使用者輸入自然語言補充需求（例如：「副歌想更有微醺感、保留低音下行線條」）。
   - **聲部連接健檢（Voice Leading Checkup）**：保留原進行骨架，檢查和弦銜接並提供共同音、半音導音線（Guide-Tone Line）與吉他低換把距離優化建議。
2. **結構化產出與吉他把位演算**：
   - Gemini AI 回傳嚴格 JSON 結構，包含總評、聲部連接解析、Solo 推薦音階、練習建議，以及逐格和弦的改編理由。
   - 前端自動結合指板演算法，為每個 AI 建議和弦計算換把距離最短的推薦把位與共同音／半音移動標記。
3. **人機協作與安全採用機制（檢查 → 試聽 → 採用／還原）**：
   - 產出結果不會強制覆蓋草稿，使用者可先逐格點擊試聽單一和弦，檢視每個改編原因。
   - 點擊「套用到草稿條」前自動建立原版快照，支援 **A/B 原版對比與一鍵還原**。
   - 若雲端 API 額度受限或離線，自動切換至「本地樂理備援引擎」，確保展示與練習不中斷。

### 模組 F：YouTube 練歌工作區（YouTube Practice Studio）
1. 貼上任意 YouTube 網址或影片 ID 即時載入播放器。
2. **練歌工具**：支援設定 **A-B 循環區間**、**0.5x～1.15x 變速播放**、**漸進加速模式**（每次循環自動微幅提速），以及記錄該段落的 BPM 與和弦筆記。
3. **創作閉環**：支援儲存多組命名循環段落，並可將記錄的和弦筆記「一鍵匯入編曲草稿條」，直接進入工作室套用代理和弦或 AI 改編。

### 模組 G：Google 帳號登入與 Cloud Firestore 雲端同步
1. **登入與狀態管理**：頂部導覽列提供「Google 登入」按鈕，透過 Firebase Auth 完成驗證後顯示使用者名稱、頭像與同步狀態，並支援安全登出。
2. **離線優先＋雲端自動同步**：未登入時可使用本機 `localStorage` 體驗完整功能；登入後自動將本機與 Cloud Firestore 雙向同步，涵蓋「命名進行草稿」「最愛和弦收藏」「YouTube 練歌循環」與「個人介面偏好」，換裝置重新開啟即可延續進度。

---

## 4. 使用者核心流程設計

### 4.1 編曲與 AI 和聲改編流程
```mermaid
flowchart TD
    Start(["進入 FretDock 工作室"]) --> LoginCheck{"是否登入 Google？"}
    LoginCheck -->|是| SyncCloud["從 Cloud Firestore 載入\n個人草稿 / 收藏 / 練歌紀錄"]
    LoginCheck -->|否| LoadLocal["載入 localStorage 本地狀態\n（支援訪客試用）"]
    SyncCloud --> SelectKey
    LoadLocal --> SelectKey

    SelectKey["選擇調性 / 調式 / Capo / 調弦"] --> Explore["點擊順階和弦或代理和弦\n即時刷弦發聲 ＋ 指板高亮"]
    Explore --> BuildProg["拖拉或點擊加入底部草稿條\n調整拍數、節奏型、鼓機與 Bass"]
    BuildProg --> NeedAI{"需要 AI 編曲靈感\n或聲部健檢？"}
    NeedAI -->|否| SaveOrExport
    NeedAI -->|是| OpenAI["開啟 Gemini AI 編曲教練\n選擇風格與自然語言需求"]
    OpenAI --> ReviewAI["檢視 AI 改編說明、把位建議\n逐格試聽並比較原版"]
    ReviewAI --> Decision{"是否採用結果？"}
    Decision -->|採用| ApplyAI["寫入草稿條（保留原版快照可還原）"]
    Decision -->|修改/重試| OpenAI
    ApplyAI --> SaveOrExport["儲存命名草稿（自動同步雲端）\n或匯出標準 MIDI (.mid) / 複製和弦譜"]
```

---

## 5. 資料模型與 Cloud Firestore 存取規則

### 5.1 Cloud Firestore 集合結構
採用以使用者 `uid` 為根節點的隔離架構，確保資料歸屬明確且查詢高效：

```text
users/{uid}
 ├── profile/info                 # displayName, email, photoURL, updatedAt
 ├── settings/preferences         # lang ('zh'|'en'), tuningId, instrumentId, labelMode, defaultBpm
 ├── drafts/{draftId}             # 命名進行草稿
 │    ├── name: string
 │    ├── rootKey: string         # e.g., "G"
 │    ├── mode: string            # "major" | "minor" | "harmonic_minor"
 │    ├── bpm: number
 │    ├── timeSignature: string   # "4/4" | "3/4" | "6/8"
 │    ├── sectionA: ProgressionSlot[]
 │    ├── sectionB: ProgressionSlot[]
 │    └── updatedAt: Timestamp
 ├── favorites/{favId}            # 最愛和弦收藏
 │    ├── symbol: string          # e.g., "Gmaj9"
 │    ├── label: string
 │    ├── voicingFilter: string
 │    ├── voicingIndex: number
 │    └── createdAt: Timestamp
 └── youtubeLoops/{loopId}        # YouTube 練歌 A-B 循環段落
      ├── videoId: string
      ├── name: string
      ├── startSec: number
      ├── endSec: number
      ├── bpm: number
      ├── chordsText: string
      └── updatedAt: Timestamp
```

### 5.2 Firestore Security Rules（資料安全存取規則）
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // 僅允許已登入之使用者讀寫自己 UID 底下的個人資料
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

## 6. UI/UX 介面與設計規範

> 本章節可直接作為繪製「系統模擬 UI 圖」的設計依據。

### 6.1 視覺風格與色彩系統
- **風格定位**：現代化商業級深色音樂製作工作室（Dark Studio DAW Aesthetic），低視覺疲勞、高對比資訊層級。
- **基礎背景色**：主畫布 `#0c0e14`、卡片面板 `#12151e`、次級區塊 `#141824`、細邊框 `rgba(255, 255, 255, 0.08)`。
- **主強調色**：琥珀金（Amber `#f59e0b`）用於根音高亮、當前選中狀態與 AI 教練按鈕。
- **和聲功能色標**：
  - 主音（Tonic：`I / iii / vi`）：翡翠綠（Emerald）
  - 下屬（Subdominant：`ii / IV`）：天空藍（Sky）
  - 屬音（Dominant：`V / vii°`）：玫瑰橘／琥珀（Rose / Amber）
  - 調外張力音（Outside Tension）：紫紅／金色虛線外框標記

### 6.2 畫面佈局結構（Desktop 1280×800 / Mobile Responsive）
1. **頂部導覽列（Top Header）**：左側為 `FretDock` 品牌標誌與工作區切換（`和聲工作室` / `YouTube 練歌`）；右側為「AI 編曲教練」入口、最愛收藏、使用指南、中英雙語切換與 **Google 帳號登入／頭像狀態鈕**。
2. **上方調性控制列（Key Explorer Strip）**：12 調根音選擇、三調式切換、三和弦／七和弦切換、橫向 7 張順階和弦功能卡片，以及展開式兩段色彩延伸列。
3. **中段雙欄核心區（Main Workspace）**：
   - **左側主區（約 70%）**：高精細度 SVG 互動吉他指板（含品格記號、指型／組成音／反查／音階模式切換列、Capo 與調弦下拉、把位鎖定按鈕）。
   - **右側側欄（約 30%）**：代理與借用和弦面板（依同功能、調式互換、副屬、三全音分區，附白話情緒標籤與試聽鈕）。
4. **底部固定進行草稿條（Progression Dock）**：A/B 段落切換、橫向可拖曳和弦卡片（顯示和弦名、級數、拍數與把位標籤）、播放／停止、BPM、節奏型、鼓機／Bass 開關、命名存檔、雲端同步提示與 MIDI 匯出鈕。
5. **彈窗層（Modals）**：Gemini AI 編曲教練彈窗（風格選擇、自訂需求輸入、結果分析卡片、逐格試聽與套用／還原按鈕）。

---

## 7. 非功能性需求與驗收檢核

| 面向 | 規格與驗收標準 |
| :--- | :--- |
| **效能與音訊體驗** | 頁面首次載入 < 2 秒；點擊和弦至刷弦發聲延遲 < 50ms；Soundfont 載入失敗時自動降級為 Web Audio 合成音色，確保零靜音錯誤。 |
| **跨裝置響應式** | 支援桌面瀏覽器（1280px+）、平板、手機行動版及 Chrome Side Panel（寬度 < 540px 自動切換直向和弦圖）。 |
| **資料隱私與安全** | Firestore 強制驗證 `request.auth.uid == userId`；Gemini API Key 不暴露於前端原始碼，透過後端 Serverless Proxy 安全轉發。 |
| **AI 容錯機制** | AI 回傳內容經前端 JSON 解析與 `tonal` 合法性驗證；遇網路異常或額度上限時自動切換本地樂理引擎並給予清楚提示。 |
| **雙語支援** | 介面與 AI 回覆完整支援繁體中文（`zh-TW`）與英文（`en`）一鍵即時切換。 |

---

## 8. Project B 四週開發里程碑對應

| 日期 | 課堂主題 | 預計階段成果 | FretDock 專案對應進度 |
| :--- | :--- | :--- | :--- |
| **11/27（W12）** | 自主規劃與流程設計 | 需求定義書、系統規劃書、模擬 UI 圖 | 完成本需求定義書、PRD 與深色工作室 UI 設計 |
| **12/04（W13）** | AI 協作開發與雲端整合 | 可登入、可儲存個人資料的 APP | 完成核心指板／和弦／草稿條 Web App，整合 GitHub Pages、Firebase Auth Google 登入與 Cloud Firestore 同步 |
| **12/11（W14）** | 內建 AI、測試與修正 | 完整流程、測試與修改證據 | 完成 Gemini AI 編曲與聲部連接教練串接、YouTube 練歌整合、跨裝置測試與缺陷修正紀錄 |
| **12/18（W15）** | 成果發表與交流 | 線上作品、3 分鐘操作影片、簡介與互評 | 發布 GitHub Pages 線上展示連結與 Repo，完成操作展示影片與同儕互評 |
