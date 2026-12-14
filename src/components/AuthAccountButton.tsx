import { Cloud, CloudOff, Loader2, LogIn, LogOut, RefreshCw, AlertTriangle } from 'lucide-react'
import type { User } from 'firebase/auth'
import type { Lang } from '../i18n'
import type { SyncStatus } from '../lib/userDataStore'

interface AuthAccountButtonProps {
  lang: Lang
  user: User | null
  authLoading: boolean
  syncStatus: SyncStatus
  syncError: string | null
  isFirebaseReady: boolean
  onSignIn: () => void
  onSignOut: () => void
  onRetrySync: () => void
}

export function AuthAccountButton({
  lang,
  user,
  authLoading,
  syncStatus,
  syncError,
  isFirebaseReady,
  onSignIn,
  onSignOut,
  onRetrySync,
}: AuthAccountButtonProps) {
  const zh = lang === 'zh'

  if (!isFirebaseReady) {
    return (
      <span
        title={
          zh
            ? '目前為本機訪客模式（尚未設定 Firebase 環境變數）'
            : 'Local guest mode (Firebase env not configured)'
        }
        className="inline-flex h-[34px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#12151e] px-2 text-[11px] font-medium text-zinc-400"
      >
        <CloudOff className="h-3.5 w-3.5 text-zinc-500" />
        <span className="hidden md:inline">{zh ? '訪客模式' : 'Guest'}</span>
      </span>
    )
  }

  if (authLoading || syncStatus === 'initializing') {
    return (
      <span className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 text-xs font-medium text-zinc-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
        <span className="hidden sm:inline">{zh ? '連線中…' : 'Loading…'}</span>
      </span>
    )
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={onSignIn}
        title={
          zh
            ? '使用 Google 登入以同步草稿、最愛和弦、YouTube 練歌循環與啟用 Gemini 雲端 AI'
            : 'Sign in with Google to sync drafts, favorites, YouTube loops & Gemini Cloud AI'
        }
        className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-300/70 hover:bg-emerald-500/25"
      >
        <LogIn className="h-3.5 w-3.5 text-emerald-300" />
        <span>{zh ? 'Google 登入' : 'Sign In'}</span>
      </button>
    )
  }

  const displayName = user.displayName || user.email?.split('@')[0] || 'User'
  const initials = displayName.slice(0, 1).toUpperCase()

  const syncBadge = (() => {
    if (syncStatus === 'syncing') {
      return {
        icon: <Loader2 className="h-3 w-3 animate-spin text-amber-300" />,
        label: zh ? '同步中' : 'Syncing',
        cls: 'text-amber-300',
      }
    }
    if (syncStatus === 'offline') {
      return {
        icon: <CloudOff className="h-3 w-3 text-zinc-400" />,
        label: zh ? '離線' : 'Offline',
        cls: 'text-zinc-400',
      }
    }
    if (syncStatus === 'error') {
      return {
        icon: <AlertTriangle className="h-3 w-3 text-rose-300" />,
        label: zh ? '同步失敗' : 'Sync err',
        cls: 'text-rose-300',
      }
    }
    return {
      icon: <Cloud className="h-3 w-3 text-emerald-400" />,
      label: zh ? '已同步' : 'Synced',
      cls: 'text-emerald-300',
    }
  })()

  return (
    <div className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#12151e] px-2 text-xs">
      {user.photoURL ? (
        <img
          src={user.photoURL}
          alt={displayName}
          referrerPolicy="no-referrer"
          className="h-5 w-5 rounded-full border border-white/15 object-cover"
        />
      ) : (
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/25 text-[10px] font-bold text-amber-200">
          {initials}
        </span>
      )}

      <span className="hidden max-w-[96px] truncate font-medium text-zinc-200 lg:inline">
        {displayName}
      </span>

      <span
        title={syncError || syncBadge.label}
        className={`inline-flex items-center gap-1 text-[10px] font-medium ${syncBadge.cls}`}
      >
        {syncBadge.icon}
        <span className="hidden sm:inline">{syncBadge.label}</span>
      </span>

      {(syncStatus === 'error' || syncStatus === 'offline') && (
        <button
          type="button"
          onClick={onRetrySync}
          title={zh ? '重新同步雲端資料' : 'Retry cloud sync'}
          className="rounded p-1 text-zinc-400 transition hover:bg-white/10 hover:text-amber-200"
        >
          <RefreshCw className="h-3 w-3" />
        </button>
      )}

      <button
        type="button"
        onClick={onSignOut}
        title={zh ? '登出 Google 帳號' : 'Sign out'}
        className="rounded p-1 text-zinc-400 transition hover:bg-white/10 hover:text-rose-300"
      >
        <LogOut className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
