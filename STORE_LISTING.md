# FretDock — Chrome Web Store 上架資料與圖文導覽（Launch Kit）

> 直接複製貼上即可提交 Chrome Web Store：https://chrome.google.com/webstore/devconsole
> 上傳檔案：`fretdock-v1.1.3.zip`（位於本專案根目錄）

---

## 一、後台基本欄位填答對照表

| 欄位名稱 | 建議填入內容 |
| :--- | :--- |
| **上傳 ZIP 檔** | `fretdock-v1.1.3.zip` |
| **類別（Category）** | `Productivity`（生產力工具）或 `Music` / `Entertainment`（依後台選單，推薦 `Productivity` 或 `Tools`） |
| **語言（Language）** | `English`（預設）＋ 新增 `Chinese (Traditional)` |
| **官方網站（Homepage URL）** | `https://fretdock.vercel.app/` |
| **支援網址（Support URL）** | `https://fretdock.vercel.app/` |
| **聯絡信箱（Contact Email）** | `sidequestforge.app@gmail.com` |
| **隱私權政策網址（Privacy Policy URL）** | `https://fretdock.vercel.app/privacy.html` |

---

## 二、Privacy Practices（隱私權與權限填答）

1. **Single Purpose Description（單一用途說明）**：
   > Provides an interactive guitar fretboard, music theory chord explorer, and chord progression scratchpad inside Chrome's Side Panel for guitarists and songwriters.

2. **`sidePanel` Permission Justification（權限理由）**：
   > Required to display the FretDock guitar fretboard and harmony reference inside Chrome's Side Panel alongside any web page or music video without reading or modifying page content.

3. **Are you using remote code?（是否使用遠端程式碼？）**：
   > **No, I am not using remote code.**

4. **Data Usage（資料收集勾選）**：
   > 全部**不勾選**（不收集任何個人資料、瀏覽紀錄或分析數據；僅使用瀏覽器本地 `localStorage` 儲存使用者的編曲草稿與最愛和弦）。

---

## 三、英文商店文案（English Listing）

### Name（名稱，≤ 75 字元）
```
FretDock — Guitar Fretboard & Harmony Studio
```

### Summary（簡短摘要，≤ 132 字元）
```
Interactive guitar fretboard, Drop 2 voicings, borrowed chords, reverse chord finder & MIDI progression builder in your Side Panel.
```

### Detailed Description（詳細介紹）
```
FretDock is a fast, dark-studio guitar fretboard and harmony companion built for songwriters, guitarists, and producers. Open it right inside Chrome's Side Panel while watching YouTube, jamming, or arranging — zero tab-switching required.

🎸 KEY FEATURES

• Key, 3 Modes & Outside Tension Explorer
  Explore all 12 keys across Major, Natural Minor, and Harmonic Minor. Instantly audition diatonic triads, 7th chords, and two-tier color extensions — including altered tensions (7b9, 7#9, 7#11, 7b13, maj7#11, m6, m(maj7)) highlighted with dashed tension rings on the neck.

• Interactive Guitar Fretboard, Drop 2 & Position Lock
  - Automatic vertical 5-fret chord diagram in Chrome's narrow Side Panel, and full 15-fret TAB-oriented neck in full-screen mode.
  - Algorithmic Drop 2 voicing generator (all 4 inversions × 3 adjacent 4-string sets) plus Shell+Tension 4-string jazz grips.
  - Position Lock (Frets 0–4, 3–7, 5–9, 7–12, 9–14) keeps your left hand anchored for smooth voice-leading.
  - Open-key Capo auto-transposition and 4 tunings (Standard, Drop D, Half-Step Down Eb, DADGAD).

• Reverse Chord Finder (Power Chords & Shells Supported)
  Click any frets directly on the neck to identify chord names — including guitar power chords (5), omitted-3rd/5th shells (1-5-7, 1-3-7), and their degree in your current key, with both Strum and Arpeggio audition.

• Chord Substitutions & Borrowed Ideas
  Break writer's block with same-function subs, modal interchange (bIII, iv, bVI, bVII, bII7), secondary dominants, tritone subs, and freeform custom chord input.

• 16-Bar A/B Progression Studio, 12 Grooves & MIDI Export
  - Build up to 16 bars per Section A & Section B (32 bars total) with seamless A→B chain playback.
  - Step Record mode (click any chord above to record straight into your progression), Shift/Cmd multi-select batch editing (beats, voicing type, position lock), Loop Selection, and 30-step Undo/Redo (Ctrl/Cmd+Z).
  - Built-in woodblock metronome, 10 starter presets, and 12 strumming/fingerstyle/jazz grooves (Freddie Green, Charleston, Jazz Ballad, Jazz Waltz, Bossa Nova, Neo-Soul, City Pop/Funk, Pop Folk).
  - Save named drafts, copy chord sheets, and export Standard MIDI (.mid) straight into Ableton, Logic, FL Studio, or GarageBand.

• Favorite Voicings, Quick Guide & Bilingual UI
  Star any exact chord, voicing type, and neck position to build your personal chord library. Includes an in-app Quick Guide and instant English / Traditional Chinese toggle.

100% client-side, zero account required, and privacy-first.
Full web studio: https://fretdock.vercel.app/
```

---

## 四、繁體中文商店文案（Traditional Chinese Listing）

### 名稱
```
FretDock — 編曲和弦速查與互動吉他指板工作室
```

### 簡短摘要（≤ 132 字元）
```
專為吉他手與編曲人打造的側邊欄工具：順階與調外代理和弦、Drop 2 固定把位、指板反查、12 種爵士／流行刷法、A/B 段編曲與匯出 MIDI。
```

### 詳細介紹
```
FretDock 是一款專為吉他手與編曲人打造的深色工作室和弦速查與互動指板工具。直接在 Chrome 側邊欄開啟，邊看 YouTube 抓歌、邊編曲卡關查和弦，完全不用切分頁！

🎸 核心亮點

• 調性、三調式順階與調外張力
  支援 12 調 × 大調／自然小調／和聲小調，一鍵試聽三和弦、七和弦與兩段式色彩延伸（順階延伸 ＋ 7b9 / 7#9 / 7#11 / 7b13 / maj7#11 / m6 / m(maj7) 調外張力），落在調外的張力音會在指板以玫紅虛線圈標示。

• 互動吉他指板 ＋ 完整 Drop 2 ＋ 固定把位
  - Chrome 側邊欄自動切換為極簡「直向 5 格和弦圖」，免捲動一屏看清；完整網頁版提供 0–15 格橫向六線譜視角。
  - 演算法即時生成完整四弦 Drop 2 指型（4 轉位 × 3 組四弦）與 Shell 4 弦變化指型。
  - 固定把位鎖定（0–4 / 3–7 / 5–9 / 7–12 / 9–14 格），換和弦時左手不用大跳把位。
  - 支援 Capo 開放把位自動換算與 4 種調弦（Standard、Drop D、降半音 Eb、DADGAD）。

• 指板反向查和弦（支援強力和弦與省略音指型）
  隨手按到一個好聽的形狀卻不知道叫什麼？切到「反查和弦」點選按弦位置，即時反推和弦名稱（含 1-5-8 強力和弦、1-5-7 / 1-3-7 省略三／五音指型）與它在當前調性的級數，支援刷弦與分解撥弦試聽。

• 代理與借用和弦靈感
  內建同功能代理、調式互換（bIII / iv / bVI / bVII / bII7）、副屬推進、三全音代理與自由輸入任意和弦，編曲卡關一秒破局。

• 16 小節 A/B 段編曲草稿條、12 種節奏型與匯出 MIDI
  - A 段與 B 段各支援最多 16 格（共 32 格），支援 A→B 無縫連播。
  - 支援「步進錄入（點和弦即自動寫入）」、Shift 連選／Cmd·Ctrl 跳選批量改拍數與把位、選區循環（Loop Selection）與 30 步上一步／下一步（Ctrl/Cmd+Z）。
  - 內建木魚節拍器、10 組精選範例進行與 12 種刷弦／指彈／爵士伴奏律動（Freddie Green、查爾斯頓、爵士慢板、爵士圓舞曲、Bossa Nova、Neo-Soul、City Pop/Funk、萬能流行）。
  - 支援多組命名草稿存檔、一鍵複製和弦譜與一鍵匯出標準 .mid 檔直接進 DAW 編曲！

• 最愛和弦收藏 ＋ 快速導覽 ＋ 繁中／英文即時切換
  遇到超好聽的指型按 ★ 精準收藏把位與種類，隨時一鍵還原或拖進進行條。

純前端運行、免登入、不收集任何個資。
完整網頁工作室：https://fretdock.vercel.app/
```

---

## 五、社群推廣用「圖文導覽短文」（可直接貼 Threads / 吉他社團 / Reddit）

> **標題：寫給編曲卡關的吉他手：我做了一個免費的「互動吉他指板 ＋ 代理和弦 ＋ MIDI 匯出」工具 FretDock 🎸**
>
> 以前編曲或抓歌時，常常得同時開四個網站：一個查順階和弦、一個想代理／借用和弦、一個查 Drop 2 把位、手上按到怪和弦還要再開 Oolimo 反查。
>
> 乾脆自己做了一個深色工作室風的純前端工具 **FretDock**（網頁版免登入直接用，也能裝成 Chrome 側邊欄邊看 YouTube 邊查）：
>
> 1. **一鍵看順階＋調外張力**：大調／自然小調／和聲小調，連 `7b9`、`7#9`、`maj7#11`、`m(maj7)` 都會在指板上用虛線圈標出哪根手指是調外張力音。
> 2. **固定把位 ＋ 演算法 Drop 2**：鎖定 `5–9 格` 後換和弦，左手完全不用大跳把位；喜歡的指型按 ★ 直接收進最愛和弦。
> 3. **編曲卡關救星**：右側打開「代理／借用和弦」，直接試聽 `iv`、`bVI`、`bVII`、副屬與三全音代理，還能直接拖拉進底部進行條。
> 4. **8 種吉他刷弦／指彈律動 ＋ 一鍵匯出 `.mid`**：排好進行按空白鍵試聽，滿意直接匯出標準 MIDI 拖進 Ableton / Logic 繼續做！
> 5. **指板反查和弦 ＋ Capo ＋ 特殊調弦**：支援 Drop D / Eb / DADGAD。
>
> 線上免費試玩：https://fretdock.vercel.app/
> 歡迎吉他手跟編曲人試玩給回饋！🙌
