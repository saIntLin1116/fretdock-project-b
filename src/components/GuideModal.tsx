import {
  BookOpen,
  Download,
  Guitar,
  Keyboard,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'

interface GuideModalProps {
  lang: Lang
  onClose: () => void
  onStartTour: () => void
}

export function GuideModal({ lang, onClose, onStartTour }: GuideModalProps) {
  const t = TRANSLATIONS[lang]

  const steps = [
    {
      icon: BookOpen,
      color: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
      title: t.guideStep1Title,
      desc: t.guideStep1Desc,
    },
    {
      icon: Star,
      color: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
      title: t.guideStep2Title,
      desc: t.guideStep2Desc,
    },
    {
      icon: Sparkles,
      color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
      title: t.guideStep3Title,
      desc: t.guideStep3Desc,
    },
    {
      icon: Guitar,
      color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
      title: t.guideStep4Title,
      desc: t.guideStep4Desc,
    },
    {
      icon: Search,
      color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
      title: t.guideStep5Title,
      desc: t.guideStep5Desc,
    },
    {
      icon: Download,
      color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
      title: t.guideStep6Title,
      desc: t.guideStep6Desc,
    },
    {
      icon: Sparkles,
      color: 'text-violet-300 bg-violet-500/15 border-violet-500/30',
      title: t.guideStep7Title,
      desc: t.guideStep7Desc,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/[0.12] bg-[#12151e] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-50">{t.guideTitle}</h2>
              <p className="text-xs text-zinc-400">{t.guideSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onStartTour}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-200 transition hover:border-amber-300/60 hover:bg-amber-500/20"
        >
          <Sparkles className="h-4 w-4" />{t.guideStartTour}
        </button>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {steps.map((s) => {
            const Icon = s.icon
            return (
              <div
                key={s.title}
                className="rounded-xl border border-white/[0.07] bg-[#0d1017] p-3.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${s.color}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <h3 className="text-xs font-bold text-zinc-100">{s.title}</h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  {s.desc}
                </p>
              </div>
            )
          })}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#0b0d12] px-3.5 py-2.5 text-xs text-zinc-300">
          <Keyboard className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{t.guideShortcuts}</span>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Guitar className="h-3.5 w-3.5 text-amber-500" />
            FretDock · SideQuest Forge
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
          >
            {t.guideClose}
          </button>
        </div>
      </div>
    </div>
  )
}
