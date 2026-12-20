import { ArrowRight, Guitar, Sparkles, X, Youtube } from 'lucide-react'
import type { Lang } from '../i18n'

export type AudienceWorkspaceTab = 'studio' | 'youtube' | 'ai-creation'

interface AudienceWelcomeModalProps {
  lang: Lang
  currentTab: AudienceWorkspaceTab
  onSelectTab: (tab: AudienceWorkspaceTab) => void
  onClose: () => void
}

export function AudienceWelcomeModal({
  lang,
  currentTab,
  onSelectTab,
  onClose,
}: AudienceWelcomeModalProps) {
  const isZh = lang === 'zh'

  const cards: {
    id: AudienceWorkspaceTab
    badge: string
    title: string
    desc: string
    cta: string
    accentBorder: string
    accentBg: string
    accentText: string
    icon: typeof Sparkles
  }[] = [
    {
      id: 'ai-creation',
      badge: isZh ? '不懂樂理・靈感創作' : 'Creators · No Theory Needed',
      title: isZh ? 'AI 創作' : 'AI Create',
      desc: isZh
        ? '輸入一句情緒或曲風，AI 直接生成可彈可聽的和弦編曲與白話樂理解析，一鍵帶去練習。'
        : 'Describe a mood or style in plain words to get a playable guitar chord progression with clear explanations.',
      cta: isZh ? '從靈感開始創作' : 'Start with AI',
      accentBorder: 'border-teal-400/45 hover:border-teal-300',
      accentBg: 'bg-teal-500/10 hover:bg-teal-500/15',
      accentText: 'text-teal-200',
      icon: Sparkles,
    },
    {
      id: 'studio',
      badge: isZh ? '吉他自學・編曲寫 Riff' : 'Self-Learners · Arrangement',
      title: isZh ? '編曲工作室' : 'Studio',
      desc: isZh
        ? '查詢把位指型、直接拖曳圓點改音，或貼上整首和弦譜分段循環，邊播伴奏邊在指板編 Riff。'
        : 'Explore voicings, drag notes to morph chords, paste full chord sheets by section, and jam riffs over playback.',
      cta: isZh ? '進入編曲工作室' : 'Open Studio',
      accentBorder: 'border-amber-400/45 hover:border-amber-300',
      accentBg: 'bg-amber-500/10 hover:bg-amber-500/15',
      accentText: 'text-amber-200',
      icon: Guitar,
    },
    {
      id: 'youtube',
      badge: isZh ? '熱音社員・抓歌練團' : 'Band Players · Song Practice',
      title: isZh ? 'YouTube 練歌' : 'YouTube Practice',
      desc: isZh
        ? '貼上 YouTube 連結或純和弦譜，慢速 A-B 循環、自動測 BPM，搭配即時直／橫向指型預覽。'
        : 'Paste a YouTube link or chord chart for slow A-B looping, tap/auto BPM detection, and live chord diagrams.',
      cta: isZh ? '開始跟歌練習' : 'Practice a Song',
      accentBorder: 'border-rose-400/45 hover:border-rose-300',
      accentBg: 'bg-rose-500/10 hover:bg-rose-500/15',
      accentText: 'text-rose-200',
      icon: Youtube,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-white/[0.1] bg-[#12151e] p-5 sm:p-6 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              {isZh ? 'FretDock 情境分流' : 'Choose Your Workflow'}
            </span>
            <h2 className="mt-2 text-lg sm:text-xl font-bold text-zinc-100">
              {isZh ? '今天想怎麼使用 FretDock？' : 'How would you like to start today?'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-zinc-400">
              {isZh
                ? '三個頁面對應不同練琴與創作情境，隨時可在上方導覽列自由切換、資料互通。'
                : 'Three focused workspaces for creating, arranging, and practicing — switch anytime from the top bar.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon
            const isCurrent = currentTab === card.id
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectTab(card.id)}
                className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition ${card.accentBorder} ${card.accentBg} ${
                  isCurrent ? 'ring-1 ring-white/25' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border border-white/[0.1] bg-[#0b0d12]/80 px-2 py-0.5 text-[10.5px] font-semibold ${card.accentText}`}
                    >
                      {card.badge}
                    </span>
                    <Icon className={`h-4 w-4 shrink-0 ${card.accentText}`} />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-zinc-100">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    {card.desc}
                  </p>
                </div>

                <div
                  className={`mt-4 inline-flex items-center gap-1 text-xs font-bold ${card.accentText}`}
                >
                  <span>{card.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px] text-zinc-500">
          <span>
            {isZh
              ? '選擇後會自動記住，之後不會重複彈出；可隨時點頂部「情境分流」重新開啟。'
              : 'Your choice is saved automatically; reopen anytime from the top bar.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 font-medium text-zinc-400 transition hover:text-zinc-200"
          >
            {isZh ? '略過' : 'Skip'}
          </button>
        </div>
      </div>
    </div>
  )
}
