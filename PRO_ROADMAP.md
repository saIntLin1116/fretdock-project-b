# FretDock Pro — 變現與進階功能規劃（Roadmap）

> 本文件記錄 FretDock（原 FretCraft）升級為 **Freemium（免費版 ＋ Pro 付費版）** 的產品切分、功能實作進度與金流架構。  
> **最後更新**：2026-12-06（核心 Pro 功能已於 `feat/pro` 與 `feat/pro-next` 實作完成並部署至 `https://fretdock-pro.vercel.app`）

---

## 一、免費版（Free）vs. 付費版（Pro）建議切分

### 免費版（Free — 拉新與口碑）
- 12 調大／自然小調順階和弦、標準指板、Capo 換算、指板反查和弦
- 單段（A 段）基礎編曲草稿條 ＋ 長音單刷／萬能流行刷法 ＋ 存 1 份草稿
- 基礎 3 種音色（民謠鋼弦、古典尼龍、電鋼琴）

### 付費版（FretDock Pro — 建議月付 \$4.99 USD 或一次性買斷 \$19–\$29 USD）

#### 1. 核心 Pro 殺手級功能進度
- **🎸 全指板「多音階 × 12 調」完整音位圖（Full-Neck Scale & Solo Explorer）** — *`✅ 已實作基礎版`*
  - 支援 12 調 × 14 種進階音階、音名／級數切換、固定把位連動、高亮當前和弦安全音與試聽音階。
  - *後續升級（待開發）*：**CAGED 五大把位快捷鈕（`Box 1` ～ `Box 5`）**、**跟播動態安全音追蹤**。
- **🥁 內建極簡鼓機 ＋ 自動 Bass 伴奏軌（Backing Track Generator）** — *`✅ 已實作（backingTrack.ts）`*
  - 支援鼓組（Pop/Rock、Jazz Swing、Bossa、Lo-fi、Waltz）與自動 Bass（Root、Jazz Walking Bass），並支援草稿條**靜音跟播（Visual-Only Follow）**與可調延音長度（Sustain）。
- **✨ AI 編曲教練 & 風格改編 ＋ 智慧 Voice Leading（AI Harmony Coach）** — *`✅ 已實作（api/ai-reharmonize.ts + aiReharmonize.ts + voiceLeading.ts）`*
  - 採用 **Google Gemini（`gemini-3.5-flash-lite`）主力 ＋ Microsoft Azure AI Foundry 選配 ＋ FretDock 本地樂理引擎** 三層自動容錯架構（已替換 2026-07-30 退役的 GitHub Models）。
  - 支援 5 種風格改編（City Pop、Neo-Soul、Jazz 2-5-1、日系王道、電影抒情）＋ 自然語言輸入 ＋ **Voice Leading 健檢模式** ＋ Solo 音階建議。
  - **Auto Voice-Leading Voicing Picker 已實作**：套用 AI 進行或點選「順把位」皆會自動計算最小換把距離並鎖定每格 `voicingIndex`，支援 A/B 原版對比還原。
- **🎬 YouTube 練歌模式 ＋ 分頁音訊 BPM 偵測（YouTube Practice）** — *`✅ 階段 A 已實作（YouTubePractice.tsx + bpmDetector.ts）`*
  - 已完成：內嵌 YouTube 播放、多組命名 A-B 循環、0.5x–1.15x 變速、強化節拍器（240% 音量）、Chrome 分頁音訊 BPM 自動偵測（100Hz resampling + comb filter）、手動 Tap Song BPM、和弦一鍵匯入草稿條。
  - *階段 B（待開發）*：串接雲端音訊和弦辨識 API（AudioShake / Klangio / 自架 `madmom` + `BTC`），支援上傳音檔自動輸出時間軸和弦 JSON 同步跟播。
- **📄 匯出可列印和弦圖譜（PDF）＋ 一鍵分享連結** — *`✅ 已實作（shareAndPrint.ts）`*
  - 支援免後端 URL 參數一鍵分享與乾淨可列印一頁和弦圖譜。
- **⭕ 互動五度圈（Circle of Fifths）＋ 抓歌聽力訓練（Ear Trainer）** — *`✅ 已實作（CircleOfFifthsModal.tsx + EarTrainerModal.tsx）`*
  - 視覺化五度圈一鍵轉調與順階和弦／進行盲聽猜級數練習器。

#### 2. 既有進階功能納入 Pro（皆已實作，待上線時依策略切分）
- **🎹 進階 MIDI 匯出（`.mid`）**（*後續可升級分軌 Bass/Guitar MIDI 與多段落 Loop 匯出*）
- **🧩 A/B 雙段結構與 A→B 串播**（*後續可擴充 C / Bridge / Outro 自由段落*）
- **🔊 8 種高質感 Soundfont 音色**（鋼弦、尼龍、電鋼琴、爵士電吉他、清音電吉他、悶音電吉他、平台鋼琴、溫暖墊音）
- **✨ 進階和聲與工作流**：完整 Drop 2（含 Rootless）、調外變化張力、固定把位鎖定、無限命名草稿、最愛和弦與懸停 Studio Tooltips。

---

## 二、金流、免登入授權與親友免費解鎖架構（已定案規格）

### 1. 收款平台與序號授權模式（License Key — 免會員登入系統）
- **收款平台**：**Lemon Squeezy**（或 Gumroad），代收全球稅務（MoR），台灣個人開發者可直接申請，支援信用卡與 Apple Pay。
- **使用者購買與解鎖流程**：
  1. **購買**：點「升級 Pro」→ Lemon Squeezy 結帳頁付款。
  2. **取得序號**：付款成功後取得專屬授權碼（例：`FD-8A9B-4C2D-XXXX`）。
  3. **API 驗證**：透過 Vercel Serverless API（`/api/verify-license`）驗證序號有效性。
  4. **自動記住狀態**：驗證成功後存於 `localStorage`（網頁版與 Chrome/Edge 側邊欄共用同一序號機制）。

### 2. 開發者本人與親友免費使用 Pro 的機制
- **方式 A — 親友 VIP 通關碼**：Vercel 環境變數 `VIP_LICENSE_KEYS` 白名單直接放行。
- **方式 B — 金流 100% 折價券**：Lemon Squeezy 後台建立 `100% OFF` 折扣碼。

### 3. 正式商業上線前待實作項目
- [ ] 前端 Pro 權限 Context（`isPro` 狀態＋`localStorage` 持久化）
- [ ] Pro 功能 🔒 鎖頭提示與「升級 Pro／輸入授權碼」彈窗 UI
- [ ] Vercel Serverless API：`api/verify-license.ts`（串接 Lemon Squeezy License API ＋ `VIP_LICENSE_KEYS` 白名單）
- [ ] 階段 B：雲端音訊和弦自動辨識串接
