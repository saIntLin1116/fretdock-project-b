# 系統測試與驗收報告

- **專案／規格版本／程式版本／日期**：FretDock（Project B 自主專案）／`docs/最終系統規格書.md`（v1.1.3 基線 + Firebase 整合）／公開 Repo `saIntLin1116/fretdock-project-b`（commit `fe46339` 及後續加速修正）／`2026-12-13`
- **學生操作表與 AI 技術表路徑及版本**：
  - 原始學生操作表：`testing/學生操作測試檢核表.csv`（初始未測試版，完整保留）
  - 重測更新學生操作表：`testing/學生操作測試檢核表_v2重測版.csv`（15 題全數實測）
  - AI 技術檢核表：`testing/AI技術檢核表.csv`（7 項技術檢核，追溯 20 項基礎標準）

---

## 結果摘要

- **學生操作測試檢核表（共 15 題）**：通過 **15**、失敗 **0**、未測試 **0**、不會操作 **0**、不適用 **0**。（其中 `S012` 初次遇 AI 額度與模型 404 問題，修正重測後通過；`S015` 手機 Chrome 首次登入彈窗失敗重整後通過，並已強化 Redirect 降級邏輯。）
- **AI 技術檢核表（共 7 項）**：實測通過 **7**、靜態符合 **0**、靜態不符 **0**、失敗 **0**、未測試 **0**、受阻 **0**、不適用 **0**。

---

## 規格與基礎標準覆蓋

| 規格條目／A1–E4 | 學生案例 | 技術案例 | 判定與依據 |
|---|---|---|---|
| 規格 2.2–2.6（核心功能）／A1, A2, A3 | S002–S006, S013 | T001 | **實測通過**：調性、延伸／代理和弦、指板反查、Capo、音階、伴奏與 MIDI 匯出、YouTube 練歌匯入皆已於線上版實測通過。 |
| F-AUTH-01（Google 登入／登出）／B1, B3, C5 | S008, S015 | T002 | **實測通過**：Firebase Auth Google 登入、狀態恢復與登出實測通過；已補強手機 Chrome `auth/internal-error` 自動切換 Redirect。 |
| F-AUTH-02, 03（Firestore 同步與合併）／C1–C5 | S007–S010 | T003 | **實測通過**：訪客建立資料登入後自動合併、跨裝置登入同一帳號同步一致、刪除不復活；並已修正 Codex 審查發現之跨帳號快取隔離與同步競態。 |
| 規格 5.3（Security Rules）／C6 | S010 | T004 | **實測通過**：`firestore.rules` 已部署至 `fretdock-project-b`（`asia-east1`），僅限本人讀寫 `users/{uid}/...` 且禁止用戶端寫入授權路徑。 |
| F-AI-01–03（Gemini AI 編曲教練）／D1–D3 | S011, S012, S014 | T005 | **實測通過**：未登入呼叫 Function 回 `401 AUTH_REQUIRED` 並於前端引導登入／提供本地試用；登入後呼叫 `gemini-3.8-flash` 成功回傳並支援 A/B 還原。 |
| 規格 6（GitHub Pages 與環境隔離）／E2, E4 | S001 | T006 | **實測通過**：`https://saintlin1116.github.io/fretdock-project-b/` HTTP 200 正常開啟；GitHub Actions `vars` 注入成功、無私鑰外洩且與既有正式站隔離。 |
| 規格 4.2（RWD 與異常處理）／B2, B4, E1, E3 | S014, S015 | T007 | **實測通過**：空白／無效輸入不會當機並具提示；手機窄螢幕自動切換直向指板且可操作。 |

---

## 問題、修正與重測

| 案例 | 初次結果 | 執行者及證據 | 修正 | 重測結果及證據 |
|---|---|---|---|---|
| T003（跨帳號快取與同步競態） | Codex 唯讀審查發現 2 項中高風險 | Codex 唯讀 Review 檢視 `App.tsx`、`userDataStore.ts` | 加入 `lastSyncedUid` 判斷與登出清快取，並加 `localMutationVersionRef` 防止同步期間新增被舊快照覆蓋 | `npm run build` 通過；學生於 S008–S010 實測跨裝置同步與登出切換通過 |
| S012 / T005（登入後 AI 仍走本地備援） | 失敗（落回本地備援） | 學生於線上版「查看診斷詳情」回報 `HTTP 402`（AI Studio 額度耗盡），儲值後再回報 `HTTP 404`（`gemini-2.0-flash` 退休） | 學生完成 AI Studio 儲值；AI 協作將 `functions/src/index.ts` 與 `src/lib/aiReharmonize.ts` 預設模型更新為 `gemini-3.8-flash` 並加上 `thinkingBudget: 0`（失敗自動降級）加速回應 | 學生重測登入呼叫 AI 教練成功顯示 Gemini 回覆；已再部署 `thinkingBudget: 0` 優化 20–30 秒延遲 |
| S015 / T002（手機 Chrome 首次登入失敗） | 首次點擊失敗，重整後成功 | 學生以手機 Chrome 實測回報 | 於 `src/lib/firebase.ts` 將 `auth/internal-error` 與 `auth/network-request-failed` 納入 `REDIRECT_FALLBACK_CODES`，自動退回 Redirect 登入 | 已推送 `fe46339` 並重新部署 GitHub Pages，手機登入可正常完成 |

---

## 未完成及限制

1. **AI 回應延遲優化確認**：初次使用 `gemini-3.8-flash` 預設開啟 thinking 模式造成約 20–30 秒延遲；已於 `functions/src/index.ts` 補上 `thinkingConfig: { thinkingBudget: 0 }` 並重新部署，建議上台展示前再點一次確認已縮短至 10 秒內。
2. **第二階段環境隔離**：目前已完成獨立的 Course Demo（`fretdock-project-b`）作業環境；原有專案之 Staging／Production 分支同步留待 12/18 成果發表後進行。

---

## 展示判定

- **判定結果**：**READY**
- **理由與核心流程證據**：所有 15 項學生操作測試（含核心指板互動、草稿條伴奏與 MIDI 匯出、YouTube 練歌匯入、Google 登入與跨裝置 Firestore 同步、Gemini 雲端 AI 編曲教練與本地備援、手機 RWD）與 7 項技術檢核皆已實測通過；初次發現的 AI 額度／模型 404 與手機登入問題均已完成修正與重新部署。
- **展示網址**：https://saintlin1116.github.io/fretdock-project-b/
- **公開 Repo 與穩定版本備份**：https://github.com/saIntLin1116/fretdock-project-b（獨立公開 Repo，與既有 `main`／`feat/pro` 分支隔離）
- **學生確認**：已確認（2026-12-13）
- **備註**：本驗收為課程展示與功能驗收，不等同正式商用環境之完整安全認證。
