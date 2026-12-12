# FretDock — 專案進度與交接紀錄（Handoff）

- **專案名稱**：`FretDock`（資料夾 `sidequest-forge/fretcraft/`，原名 FretCraft）
- **最後更新**：2026-12-06
- **目前版本**：`v1.1.3`（Pro 預覽功能全線實作完成並部署）
- **線上站點與分支對應**：
  - `main`：穩定公開正式版（基礎版）
  - `feat/pro`：**Pro + AI 試用站** 👉 `https://fretdock-pro.vercel.app`（已同步 `feat/pro-next` 最新完整功能，commit `df076a9`）
  - `feat/pro-next`：本機日常開發分支（最新 commit `c99225f`）

---

## 1. 最新已完成功能總覽（截至 2026-12-06）

### A. 核心樂理、指板與延伸工具
- **調性與順階和弦**（`KeyExplorer.tsx`、`musicTheory.ts`）：12 調 × 大調 / 自然小調 / 和聲小調、關係調／平行調一鍵切換、桌面版常開之兩段式延伸和弦（順階延伸 ＋ 調外張力）、快速搜尋任意和弦。
- **代理與借用和弦右側欄**（`SubstitutionDrawer.tsx`、`substitutions.ts`）：同功能代理、調式互換、副屬推進、三全音與經過減七。
- **互動 SVG 吉他指板**（`Fretboard.tsx`、`voicings.ts`、`scales.ts`）：指型 Voicing / 全指板組成音 / 反查和弦 / 14 種進階音階視圖；支援 Drop 2（含 Rootless）、Shell 張力指型、固定把位、Capo 自動換算、4 種調弦、窄螢幕直向 5 格和弦圖（`VerticalChordBox.tsx`）。
- **互動五度圈 & 聽力訓練**（`CircleOfFifthsModal.tsx`、`EarTrainerModal.tsx`）：視覺化五度圈快速轉調、順階和弦／進行盲聽猜級數。

### B. ✨ AI 編曲教練 & Voice Leading（雙雲端 ＋ 本地備援）
- **後端代理與前端引擎**（`api/ai-reharmonize.ts`、`src/lib/aiReharmonize.ts`）：
  - **第一主力**：`Google Gemini`（自動嘗試 `gemini-3.5-flash-lite` → `gemini-2.5-flash-lite` → `gemini-2.0-flash`）。
  - **第二選配雲端**：`Microsoft Azure AI Foundry / Azure OpenAI`（因應 GitHub Models 已於 2026-07-30 正式退役，已於 2026-12-06 升級為 Azure AI Foundry 相容架構）。
  - **第三本地保底**：`FretDock 本地樂理 & Voice Leading 引擎`，確保零金鑰或離線 100% 不中斷。
- **互動 UI**（`AiCoachModal.tsx`）：統一為深炭黑 × 琥珀金 Studio 主題（Figma 設計稿：`https://www.figma.com/design/9sixrZoUkMQtD1Oom4VWZO`）；支援「風格改編」與「Voice Leading 健檢」雙分頁、每格建議把位／共同音／半音導引、Solo 音階建議、套用自動鎖定最佳 `voicingIndex` 與 A/B 原版對比試聽。

### C. 編曲草稿條、靜音跟播與工作室 UX
- **浮動貼底草稿條**（`ProgressionBar.tsx`、`voiceLeading.ts`、`backingTrack.ts`、`midiExport.ts`、`shareAndPrint.ts`）：
  - 全視窗高度 `sticky bottom-2` 浮動顯示，方便與上方和弦選擇同框操作。
  - **🔇 靜音跟播鈕（`mutePlayback`）**：播放進行條時即時靜音所有聲音（和弦、鼓、Bass、節拍器），只保留指板與進行格節拍跳動，適合配影片練琴。
  - **外顯進行範例下拉選單**、分組工具列（`編輯` / `聲音與節奏` / `存取與匯出`）、精簡節拍器（圖示＋`4/4` / `3/4` / `1/1`）、延音長度調整（預設 `0.72x`）、鼓機＋自動 Bass、一鍵順把位、分享連結、可列印譜與標準 `.mid` 匯出。
- **懸停說明系統**（`Tooltip.tsx`）：Portal 浮層＋自動避邊界計算，覆蓋頂部工具列與草稿條功能鈕，並全面精簡按鈕文字。

### D. 🎬 YouTube 練歌模式（`YouTubePractice.tsx`、`bpmDetector.ts`、`audio.ts`）
- 內嵌 YouTube 播放（切換分頁保持播放進度）、多組命名 A-B 循環、0.5x–1.15x 變速、強化節拍器（音量最高 240%）。
- 支援 Chrome 分頁音訊擷取 BPM 自動偵測（100Hz resampling + comb filter）、手動 Tap Song BPM、和弦筆記一鍵匯入草稿條。

---

## 2. 本機開發與驗證指令

```bash
cd "/Users/saint/Documents/Chat GPT folder/sidequest-forge/fretcraft"
npm run dev       # 啟動本機開發伺服器（預設 http://localhost:5173）
npm run build     # TypeScript strict 檢查 + Vite 正式建置（0 錯誤）
```

> 本機測試線上雲端 AI 時，可於 **✨ AI 教練 → ⚙ 引擎設定** 的「Vercel 後端網址」填入 `https://fretdock-pro.vercel.app` 借用線上 `GEMINI_API_KEY`，或直接填入個人 Key。

---

## 3. 近期里程碑與下一步待辦

### 比賽時程（Microsoft × NCU AI Innovation Demo Day）
- **12/04（五）**：初審收件完成（已繳交簡報）
- **12/07–12/10**：書面初審（評審將檢視 `fretdock-pro.vercel.app`）
- **12/11（五）**：公告決賽入選名單（預計 8–10 組）
- **12/30（三）**：上午彩排、下午 14:00–16:30 決賽（3 分鐘發表 + 2 分鐘 Q&A）

### 接下來建議事項
1. **決賽準備（若 12/11 入選）**：
   - 蒐集 3–5 位校園吉他社／熱音社同學試用回饋補入決賽簡報。
   - （選配）以中大 `.edu.tw` 信箱申請 Azure for Students 免費額度，於 Vercel 填入 `AZURE_AI_ENDPOINT` 與 `AZURE_AI_API_KEY` 啟用雙雲端切換展示。
   - 演練 3 分鐘實機 Demo（備妥離線影片防現場網路波動）。
2. **Pro 商業化收尾（詳見 `PRO_ROADMAP.md`）**：
   - 前端 `isPro` 權限 Context 與 🔒 升級彈窗 UI。
   - Vercel Serverless API `api/verify-license.ts`（串接 Lemon Squeezy License API ＋ 親友 `VIP_LICENSE_KEYS` 白名單）。
   - 階段 B 雲端 AI 音訊抓歌和弦辨識服務整合。
