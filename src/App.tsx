import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Circle,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Headphones,
  Puzzle,
  Radio,
  Sparkles,
  Star,
  Timer,
  Volume2,
  VolumeX,
  Youtube,
} from 'lucide-react'
import { TRANSLATIONS, type Lang } from './i18n'
import {
  detectKeyFromChords,
  getCapoSuggestions,
  getChordInfo,
  getDiatonicChords,
  getFallbackChordMidi,
  getKeyScaleNotes,
  getParallelKey,
  getRelativeKey,
  ROOT_KEYS,
  toggleChordMajorMinor,
  transposeChordSymbol,
  type ChordComplexity,
  type DiatonicChord,
  type Mode,
  type RootKey,
  type TuningId,
} from './lib/musicTheory'
import {
  buildCustomVoicing,
  getCustomFretsSoundingMidi,
  getGuitarVoicings,
  type PositionLockPreset,
  type StringSetFilter,
  type VoicingFilter,
} from './lib/voicings'
import {
  getChordSubstitutions,
  getKeyBorrowedPalette,
} from './lib/substitutions'
import { PROGRESSION_PRESETS } from './lib/presets'
import {
  createMultiChordArpState,
  getDefaultBeatsForTimeSig,
  getRhythmPattern,
  resolveSlotRhythmEvents,
  type MetronomeAccent,
  type RhythmId,
  type TimeSignature,
} from './lib/rhythms'
import { downloadProgressionMidi } from './lib/midiExport'
import {
  decodeShareFromLocation,
  encodeShareUrl,
  openPrintableChordSheet,
} from './lib/shareAndPrint'
import { optimizeProgressionVoiceLeading } from './lib/voiceLeading'
import {
  getBassHitsForBeat,
  getDrumHitsForBeat,
  type BassStyle,
  type DrumStyle,
} from './lib/backingTrack'
import { audioEngine, type AudioStatus, type InstrumentId } from './lib/audio'
import { KeyExplorer, type KeyboardNavRow } from './components/KeyExplorer'
import { SubstitutionDrawer } from './components/SubstitutionDrawer'
import {
  Fretboard,
  type FretboardLabelMode,
  type FretboardViewMode,
} from './components/Fretboard'
import {
  ProgressionBar,
  type ProgressionSlot,
  type SavedDraft,
  type SectionId,
} from './components/ProgressionBar'
import {
  FavoritesPanel,
  type FavoriteChord,
} from './components/FavoritesPanel'
import { GuideModal } from './components/GuideModal'
import { SpotlightTour } from './components/SpotlightTour'
import { AiCoachModal } from './components/AiCoachModal'
import { AiArrangementPage } from './components/AiArrangementPage'
import { AudienceWelcomeModal } from './components/AudienceWelcomeModal'
import { Tooltip } from './components/Tooltip'
import { YouTubePractice, type SavedVideoLoop } from './components/YouTubePractice'
import { CircleOfFifthsModal } from './components/CircleOfFifthsModal'
import { EarTrainerModal } from './components/EarTrainerModal'
import { AuthAccountButton } from './components/AuthAccountButton'
import {
  consumeGoogleRedirectResult,
  getCurrentUserIdToken,
  isFirebaseConfigured,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
} from './lib/firebase'
import {
  clearLocalDelete,
  clearSyncedAccountLocalCache,
  deleteRemoteItem,
  loadLocalDrafts,
  loadLocalFavorites,
  loadLocalPreferences,
  loadLocalYoutubeLoops,
  recordLocalDelete,
  saveLocalDrafts,
  saveLocalFavorites,
  saveLocalPreferences,
  saveLocalYoutubeLoops,
  syncAllUserDataOnLogin,
  upsertRemoteItem,
  upsertRemotePreferences,
  type SyncStatus,
  type UserPreferences,
} from './lib/userDataStore'
import type { User } from 'firebase/auth'
import type { AiArrangementResult } from './lib/aiReharmonize'

const FLAT_ROOTS = new Set<RootKey>(['F', 'Bb', 'Eb', 'Ab', 'Db'])
const STORAGE_KEY_A = 'fretcraft_progression_v1'
const STORAGE_KEY_B = 'fretcraft_progression_b_v1'
const MAX_SLOTS = 64
const CHROME_EXTENSION_URL =
  'https://chromewebstore.google.com/detail/ndelckfgmomdfgaplfjkeecfdpiflged'
const IS_CHROME_EXTENSION =
  typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:'

function normalizeSlot(slot: ProgressionSlot): ProgressionSlot {
  return {
    ...slot,
    beats: slot.beats ?? 2,
    voicingFilter: slot.voicingFilter ?? 'all',
    voicingIndex: slot.voicingIndex ?? 0,
    positionLock: slot.positionLock ?? 'free',
  }
}

function mapArrangementSection(
  chords: AiArrangementResult['sectionA'],
  section: 'A' | 'B',
): ProgressionSlot[] {
  const createdAt = Date.now()
  return chords.map((chord, index) => ({
    id: `ai-${section}-${createdAt}-${index}`,
    symbol: chord.symbol,
    beats: chord.beats,
    voicingFilter: 'all',
    voicingIndex: chord.recommendedVoicingIndex ?? 0,
    positionLock: 'free' as PositionLockPreset,
  }))
}

function loadSavedProgression(key: string): ProgressionSlot[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return (parsed as ProgressionSlot[]).slice(0, MAX_SLOTS).map(normalizeSlot)
    }
  } catch {
    // ignore storage errors
  }
  return []
}

type WorkspaceTab = 'studio' | 'youtube' | 'ai-creation'
const AUDIENCE_ONBOARDED_KEY = 'fretdock_audience_onboarded_v1'
const AUDIENCE_TAB_KEY = 'fretdock_audience_tab_v1'

function getInitialWorkspaceTab(): WorkspaceTab {
  if (typeof window === 'undefined') return 'studio'
  const params = new URLSearchParams(window.location.search)
  const demo = params.get('demo')
  const tab = params.get('tab')
  if (demo === 'ai' || tab === 'ai' || tab === 'ai-creation') return 'ai-creation'
  if (tab === 'youtube') return 'youtube'
  if (tab === 'studio') return 'studio'
  try {
    const saved = window.localStorage.getItem(AUDIENCE_TAB_KEY)
    if (saved === 'studio' || saved === 'youtube' || saved === 'ai-creation') {
      return saved
    }
  } catch {
    // ignore storage errors
  }
  return 'studio'
}

function shouldShowInitialAudienceModal(hasSharedState: boolean): boolean {
  if (typeof window === 'undefined' || hasSharedState) return false
  const params = new URLSearchParams(window.location.search)
  if (params.has('demo') || params.has('tab')) return false
  try {
    return window.localStorage.getItem(AUDIENCE_ONBOARDED_KEY) !== '1'
  } catch {
    return false
  }
}

export default function App() {
  const [sharedState] = useState(() => decodeShareFromLocation())
  const [initialPrefs] = useState<UserPreferences | null>(() => loadLocalPreferences())
  const [lang, setLang] = useState<Lang>(initialPrefs?.lang ?? 'zh')
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>(getInitialWorkspaceTab)
  const [showAudienceModal, setShowAudienceModal] = useState<boolean>(() =>
    shouldShowInitialAudienceModal(Boolean(sharedState)),
  )
  const [showKeyExplorer, setShowKeyExplorer] = useState<boolean>(true)
  const isDraggingFretboardRef = useRef<boolean>(false)
  const [hasMountedYoutube, setHasMountedYoutube] = useState(false)
  const [hasMountedAiCreation, setHasMountedAiCreation] = useState(false)

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'
  }, [lang])

  useEffect(() => {
    if (workspaceTab === 'youtube') {
      setHasMountedYoutube(true)
      setShowKeyExplorer(false)
    } else if (workspaceTab === 'studio') {
      setShowKeyExplorer(true)
    }
    if (workspaceTab === 'ai-creation') {
      setHasMountedAiCreation(true)
    }
  }, [workspaceTab])
  const [compactHeader, setCompactHeader] = useState(false)
  const [rootKey, setRootKey] = useState<RootKey>(sharedState?.rootKey ?? 'G')
  const [mode, setMode] = useState<Mode>(sharedState?.mode ?? 'major')
  const [complexity, setComplexity] = useState<ChordComplexity>('triad')
  const [selectedDegreeIndex, setSelectedDegreeIndex] = useState<number>(0)
  const [customChordOverride, setCustomChordOverride] = useState<string | null>(null)
  const [kbNavRow, setKbNavRow] = useState<KeyboardNavRow>('diatonic')
  const [kbNavVisible, setKbNavVisible] = useState<boolean>(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // Fretboard view controls
  const [viewMode, setViewMode] = useState<FretboardViewMode>('voicing')
  const [voicingFilter, setVoicingFilter] = useState<VoicingFilter>('all')
  const [stringSetFilter, setStringSetFilter] = useState<StringSetFilter>('all')
  const [positionLock, setPositionLock] = useState<PositionLockPreset>('free')
  const [capo, setCapo] = useState<number>(sharedState?.capo ?? 0)
  const [tuningId, setTuningId] = useState<TuningId>(
    sharedState?.tuningId ?? initialPrefs?.tuningId ?? 'standard',
  )
  const [labelMode, setLabelMode] = useState<FretboardLabelMode>(
    initialPrefs?.labelMode ?? 'note',
  )
  const [showScaleOverlay, setShowScaleOverlay] = useState<boolean>(false)
  const [voicingIndex, setVoicingIndex] = useState<number>(0)

  // Progression scratchpad (Section A & B, up to 16 bars each) & named drafts
  const [sectionA, setSectionA] = useState<ProgressionSlot[]>(() =>
    sharedState?.sectionA.map(normalizeSlot) ?? loadSavedProgression(STORAGE_KEY_A),
  )
  const [sectionB, setSectionB] = useState<ProgressionSlot[]>(() =>
    sharedState?.sectionB.map(normalizeSlot) ?? loadSavedProgression(STORAGE_KEY_B),
  )
  const [activeSection, setActiveSection] = useState<SectionId>(
    sharedState && sharedState.sectionA.length === 0 && sharedState.sectionB.length > 0
      ? 'B'
      : 'A',
  )
  const [playChainAB, setPlayChainAB] = useState<boolean>(false)
  const [stepRecActive, setStepRecActive] = useState<boolean>(false)
  const [loopSelectionActive, setLoopSelectionActive] = useState<boolean>(false)
  const [savedDrafts, setSavedDrafts] = useState<SavedDraft[]>(loadLocalDrafts)
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([])
  const [anchorSlotId, setAnchorSlotId] = useState<string | null>(null)
  const [bpm, setBpm] = useState<number>(sharedState?.bpm ?? 92)
  const [bpmDraft, setBpmDraft] = useState<string>(String(sharedState?.bpm ?? 92))
  useEffect(() => {
    setBpmDraft(String(bpm))
  }, [bpm])
  const [timeSignature, setTimeSignature] = useState<TimeSignature>(sharedState?.timeSignature ?? '4/4')
  const [rhythmId, setRhythmId] = useState<RhythmId>(sharedState?.rhythmId ?? 'one_strum')
  const [drumStyle, setDrumStyle] = useState<DrumStyle>(sharedState?.drumStyle ?? 'off')
  const [bassStyle, setBassStyle] = useState<BassStyle>(sharedState?.bassStyle ?? 'off')
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(false)
  const [metronomeAccent, setMetronomeAccent] = useState<MetronomeAccent>(4)
  const [standaloneMetronome, setStandaloneMetronome] = useState<boolean>(false)
  const [standaloneBeat, setStandaloneBeat] = useState<number>(-1)
  const [mutePlayback, setMutePlayback] = useState<boolean>(false)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [playingIndex, setPlayingIndex] = useState<number | null>(null)
  const [isArrangementPreviewing, setIsArrangementPreviewing] = useState(false)
  const arrangementPreviewTimersRef = useRef<number[]>([])
  const arrangementPreviewCycleRef = useRef(0)

  // Undo / Redo history stack for Section A & B progressions (up to 30 steps)
  type ProgSnapshot = { sectionA: ProgressionSlot[]; sectionB: ProgressionSlot[] }
  const [undoStack, setUndoStack] = useState<ProgSnapshot[]>([])
  const [redoStack, setRedoStack] = useState<ProgSnapshot[]>([])
  const sectionsRef = useRef<ProgSnapshot>({ sectionA, sectionB })
  sectionsRef.current = { sectionA, sectionB }

  const pushUndoSnapshot = useCallback(() => {
    const snap: ProgSnapshot = {
      sectionA: sectionsRef.current.sectionA.map((s) => ({ ...s })),
      sectionB: sectionsRef.current.sectionB.map((s) => ({ ...s })),
    }
    setUndoStack((prev) => [...prev.slice(-29), snap])
    setRedoStack([])
  }, [])

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev
      const previous = prev[prev.length - 1]
      const currentSnap: ProgSnapshot = {
        sectionA: sectionsRef.current.sectionA.map((s) => ({ ...s })),
        sectionB: sectionsRef.current.sectionB.map((s) => ({ ...s })),
      }
      setRedoStack((r) => [...r.slice(-29), currentSnap])
      setSectionA(previous.sectionA)
      setSectionB(previous.sectionB)
      return prev.slice(0, -1)
    })
  }, [])

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev
      const nextSnap = prev[prev.length - 1]
      const currentSnap: ProgSnapshot = {
        sectionA: sectionsRef.current.sectionA.map((s) => ({ ...s })),
        sectionB: sectionsRef.current.sectionB.map((s) => ({ ...s })),
      }
      setUndoStack((u) => [...u.slice(-29), currentSnap])
      setSectionA(nextSnap.sectionA)
      setSectionB(nextSnap.sectionB)
      return prev.slice(0, -1)
    })
  }, [])

  const progression = activeSection === 'A' ? sectionA : sectionB
  const setProgression = useCallback(
    (
      updater:
        | ProgressionSlot[]
        | ((prev: ProgressionSlot[]) => ProgressionSlot[]),
    ) => {
      pushUndoSnapshot()
      if (activeSection === 'A') {
        setSectionA(updater)
      } else {
        setSectionB(updater)
      }
    },
    [activeSection, pushUndoSnapshot],
  )

  const primarySelectedSlotId =
    selectedSlotIds.length === 1 ? selectedSlotIds[0] : null

  const primarySelectedSlot = useMemo(
    () =>
      primarySelectedSlotId
        ? progression.find((s) => s.id === primarySelectedSlotId) ?? null
        : null,
    [primarySelectedSlotId, progression],
  )

  const [standaloneCustomFavorite, setStandaloneCustomFavorite] = useState<{
    symbol: string
    frets: (number | null)[]
  } | null>(null)

  const preDragSnapshotRef = useRef<{
    customChordOverride: string | null
    voicingFilter: VoicingFilter
    voicingIndex: number
    positionLock: PositionLockPreset
    stringSetFilter: StringSetFilter
    standaloneCustomFavorite: {
      symbol: string
      frets: (number | null)[]
    } | null
  } | null>(null)

  // Panel visibility toggles & Favorites / Guide
  const [showSubstitutions, setShowSubstitutions] = useState<boolean>(false)
  const [showFretboard, setShowFretboard] = useState<boolean>(true)
  const [showProgression, setShowProgression] = useState<boolean>(Boolean(sharedState))
  const [showFavorites, setShowFavorites] = useState<boolean>(false)
  const [showGuide, setShowGuide] = useState<boolean>(false)
  const [showSpotlightTour, setShowSpotlightTour] = useState<boolean>(false)
  const [spotlightTourStep, setSpotlightTourStep] = useState(0)
  const [showAiCoach, setShowAiCoach] = useState<boolean>(false)
  const [showCircleOfFifths, setShowCircleOfFifths] = useState<boolean>(false)
  const [showEarTrainer, setShowEarTrainer] = useState<boolean>(false)
  const [favorites, setFavorites] = useState<FavoriteChord[]>(loadLocalFavorites)
  const [youtubeLoops, setYoutubeLoops] = useState<SavedVideoLoop[]>(loadLocalYoutubeLoops)

  const startSpotlightTour = () => {
    setShowGuide(false)
    setCompactHeader(false)
    if (workspaceTab === 'youtube') {
      setHasMountedYoutube(true)
    } else if (workspaceTab === 'ai-creation') {
      setHasMountedAiCreation(true)
    } else {
      setShowFretboard(true)
    }
    setSpotlightTourStep(0)
    setShowSpotlightTour(true)
  }

  const switchToYoutubeSpotlightTour = () => {
    setHasMountedYoutube(true)
    setWorkspaceTab('youtube')
    setCompactHeader(false)
    setSpotlightTourStep(0)
    setShowSpotlightTour(true)
  }

  const switchToAiSpotlightTour = () => {
    setHasMountedAiCreation(true)
    setWorkspaceTab('ai-creation')
    setCompactHeader(false)
    setSpotlightTourStep(0)
    setShowSpotlightTour(true)
  }

  const handleSpotlightStepChange = (nextStep: number) => {
    if (workspaceTab === 'studio') {
      if (nextStep === 4) setShowSubstitutions(true)
      if (nextStep === 5) setShowProgression(true)
    }
    setSpotlightTourStep(nextStep)
  }

  useEffect(() => {
    if (!showSpotlightTour || workspaceTab !== 'studio') return
    if (spotlightTourStep === 4) setShowSubstitutions(true)
    if (spotlightTourStep === 5) setShowProgression(true)
  }, [showSpotlightTour, spotlightTourStep, workspaceTab])

  // Firebase Auth & Cloud Sync state
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isFirebaseConfigured ? 'initializing' : 'guest',
  )
  const [syncError, setSyncError] = useState<string | null>(null)
  const initialSyncDoneRef = useRef<boolean>(false)
  const applyingRemotePrefsRef = useRef<boolean>(false)
  const localMutationVersionRef = useRef<number>(0)

  // Audio controls
  const [instrument, setInstrument] = useState<InstrumentId>(
    initialPrefs?.instrumentId ?? 'acoustic_guitar_steel',
  )
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('idle')
  const [sustainScale, setSustainScale] = useState(0.72)
  const [globalMuted, setGlobalMuted] = useState<boolean>(false)

  useEffect(() => {
    audioEngine.setGlobalMuted(globalMuted)
  }, [globalMuted])

  const t = TRANSLATIONS[lang]

  useEffect(() => {
    return audioEngine.subscribe(setAudioStatus)
  }, [])

  useEffect(() => {
    audioEngine.setSustainScale(sustainScale)
  }, [sustainScale])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_A, JSON.stringify(sectionA))
    } catch {
      // ignore storage errors
    }
  }, [sectionA])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_B, JSON.stringify(sectionB))
    } catch {
      // ignore storage errors
    }
  }, [sectionB])

  useEffect(() => {
    saveLocalDrafts(savedDrafts)
  }, [savedDrafts])

  useEffect(() => {
    saveLocalFavorites(favorites)
  }, [favorites])

  useEffect(() => {
    saveLocalYoutubeLoops(youtubeLoops)
  }, [youtubeLoops])

  const latestSyncDataRef = useRef({
    drafts: savedDrafts,
    favorites,
    youtubeLoops,
    lang,
    tuningId,
    instrument,
    labelMode,
  })
  latestSyncDataRef.current = {
    drafts: savedDrafts,
    favorites,
    youtubeLoops,
    lang,
    tuningId,
    instrument,
    labelMode,
  }

  const runCloudSync = useCallback(async (uid: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline')
      return
    }
    setSyncStatus('syncing')
    setSyncError(null)
    const mutationVersionBefore = localMutationVersionRef.current
    try {
      const snap = latestSyncDataRef.current
      const localPrefs = loadLocalPreferences() ?? {
        lang: snap.lang,
        tuningId: snap.tuningId,
        instrumentId: snap.instrument,
        labelMode: snap.labelMode,
        updatedAt: 0,
      }
      const merged = await syncAllUserDataOnLogin(uid, {
        drafts: snap.drafts,
        favorites: snap.favorites,
        youtubeLoops: snap.youtubeLoops,
        preferences: localPrefs,
      })
      // If user mutated local data while sync was in-flight, re-sync with latest local state instead of overwriting
      if (localMutationVersionRef.current !== mutationVersionBefore) {
        void runCloudSync(uid)
        return
      }
      setSavedDrafts(merged.drafts)
      setFavorites(merged.favorites)
      setYoutubeLoops(merged.youtubeLoops)
      if (merged.preferences) {
        applyingRemotePrefsRef.current = true
        setLang(merged.preferences.lang)
        setTuningId(merged.preferences.tuningId)
        setInstrument(merged.preferences.instrumentId)
        setLabelMode(merged.preferences.labelMode)
        queueMicrotask(() => {
          applyingRemotePrefsRef.current = false
        })
      }
      initialSyncDoneRef.current = true
      setSyncStatus('synced')
    } catch (err) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      setSyncStatus(offline ? 'offline' : 'error')
      setSyncError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false)
      setSyncStatus('guest')
      return
    }
    void consumeGoogleRedirectResult()
    const unsubscribe = subscribeAuthState((user) => {
      setAuthUser(user)
      setAuthLoading(false)
      initialSyncDoneRef.current = false
      if (user) {
        void runCloudSync(user.uid)
      } else {
        setSyncStatus('guest')
        setSyncError(null)
      }
    })
    return unsubscribe
  }, [runCloudSync])

  useEffect(() => {
    const handleOnline = () => {
      if (authUser) {
        void runCloudSync(authUser.uid)
      }
    }
    const handleOffline = () => {
      if (authUser) {
        setSyncStatus('offline')
      }
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [authUser, runCloudSync])

  const prefsHydratedRef = useRef(false)
  useEffect(() => {
    void audioEngine.setInstrument(instrument)
  }, [instrument])

  useEffect(() => {
    if (!prefsHydratedRef.current) {
      prefsHydratedRef.current = true
      return
    }
    if (applyingRemotePrefsRef.current) return
    const nextPrefs: UserPreferences = {
      lang,
      tuningId,
      instrumentId: instrument,
      labelMode,
      updatedAt: Date.now(),
    }
    saveLocalPreferences(nextPrefs)
    if (authUser && initialSyncDoneRef.current) {
      void upsertRemotePreferences(authUser.uid, nextPrefs).catch((err) => {
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        setSyncError(err instanceof Error ? err.message : String(err))
      })
    }
  }, [lang, tuningId, instrument, labelMode, authUser])

  const handleGoogleSignIn = useCallback(async () => {
    setSyncError(null)
    try {
      await signInWithGoogle()
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return
      }
      setSyncStatus('error')
      setSyncError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await signOutGoogle()
      initialSyncDoneRef.current = false
      clearSyncedAccountLocalCache()
      setSavedDrafts([])
      setFavorites([])
      setYoutubeLoops([])
      setSyncStatus('guest')
      setSyncError(null)
    } catch (err) {
      setSyncStatus('error')
      setSyncError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const diatonicChords = useMemo(
    () => getDiatonicChords(rootKey, mode, complexity),
    [rootKey, mode, complexity],
  )

  const soundingScaleInfo = useMemo(
    () => getKeyScaleNotes(rootKey, mode),
    [rootKey, mode],
  )

  const capoSuggestions = useMemo(
    () => getCapoSuggestions(rootKey, mode),
    [rootKey, mode],
  )

  const selectedDiatonic = diatonicChords[selectedDegreeIndex] ?? diatonicChords[0]
  const activeSoundingChord = customChordOverride ?? selectedDiatonic.symbol

  const effectiveCustomFrets =
    primarySelectedSlot?.customFrets ??
    (standaloneCustomFavorite &&
    standaloneCustomFavorite.symbol === activeSoundingChord
      ? standaloneCustomFavorite.frets
      : null)

  const deselectProgressionSlots = useCallback(() => {
    preDragSnapshotRef.current = null
    if (primarySelectedSlot) {
      setCustomChordOverride(primarySelectedSlot.symbol)
      setVoicingFilter(primarySelectedSlot.voicingFilter ?? 'all')
      setPositionLock(primarySelectedSlot.positionLock ?? 'free')
      setVoicingIndex(primarySelectedSlot.voicingIndex ?? 0)
      setStringSetFilter(primarySelectedSlot.stringSetFilter ?? 'all')
      setStandaloneCustomFavorite(
        primarySelectedSlot.customFrets
          ? {
              symbol: primarySelectedSlot.symbol,
              frets: [...primarySelectedSlot.customFrets],
            }
          : null,
      )
    }
    setSelectedSlotIds([])
    setAnchorSlotId(null)
  }, [primarySelectedSlot])

  const activeCustomVoicing = useMemo(
    () =>
      effectiveCustomFrets
        ? buildCustomVoicing(effectiveCustomFrets, tuningId)
        : null,
    [effectiveCustomFrets, tuningId],
  )

  const preferFlats =
    FLAT_ROOTS.has(rootKey) || (mode !== 'major' && rootKey === 'C')

  // Shape chord & scale transposed down by Capo semitones
  const activeShapeChord = useMemo(
    () => transposeChordSymbol(activeSoundingChord, -capo, preferFlats),
    [activeSoundingChord, capo, preferFlats],
  )

  const shapeChordInfo = useMemo(
    () => getChordInfo(activeShapeChord),
    [activeShapeChord],
  )

  const shapeScaleChromas = useMemo(
    () =>
      soundingScaleInfo.chromas.map((c) => (((c - capo) % 12) + 12) % 12),
    [soundingScaleInfo.chromas, capo],
  )

  const substitutions = useMemo(
    () =>
      getChordSubstitutions(
        rootKey,
        mode,
        complexity,
        diatonicChords,
        selectedDegreeIndex,
      ),
    [rootKey, mode, complexity, diatonicChords, selectedDegreeIndex],
  )

  const borrowedPalette = useMemo(
    () => getKeyBorrowedPalette(rootKey, mode, complexity),
    [rootKey, mode, complexity],
  )

  const { voicings, hasExactMatchInPosition } = useMemo(
    () =>
      getGuitarVoicings(
        activeShapeChord,
        voicingFilter,
        positionLock,
        tuningId,
        stringSetFilter,
      ),
    [activeShapeChord, voicingFilter, positionLock, tuningId, stringSetFilter],
  )

  const safeVoicingIndex = voicings.length > 0 ? voicingIndex % voicings.length : 0

  const getSoundingMidiNotes = useCallback(
    (
      soundingSymbol: string,
      vIdx = 0,
      filter = voicingFilter,
      lock = positionLock,
      capoOffset = capo,
      tuning = tuningId,
      strSet = stringSetFilter,
    ): number[] => {
      const shapeSym = transposeChordSymbol(soundingSymbol, -capoOffset, preferFlats)
      const list = getGuitarVoicings(shapeSym, filter, lock, tuning, strSet).voicings
      const v = list[vIdx] ?? list[0]
      if (v && v.midiNotes.length > 0) {
        return v.midiNotes.map((m) => m + capoOffset)
      }
      return getFallbackChordMidi(soundingSymbol)
    },
    [voicingFilter, positionLock, capo, tuningId, stringSetFilter, preferFlats],
  )

  // Progression Loop Playback Engine (supports A/B chain, Loop Selection, per-slot beats/voicing/lock, 8 rhythms)
  const stepRef = useRef<number>(0)
  const selectedSlotIdsRef = useRef<string[]>(selectedSlotIds)
  selectedSlotIdsRef.current = selectedSlotIds
  const playbackDepsRef = useRef({
    voicingFilter,
    positionLock,
    capo,
    tuningId,
    preferFlats,
    rhythmId,
    drumStyle,
    bassStyle,
    timeSignature,
    metronomeEnabled,
    metronomeAccent,
    mutePlayback,
  })
  playbackDepsRef.current = {
    voicingFilter,
    positionLock,
    capo,
    tuningId,
    preferFlats,
    rhythmId,
    drumStyle,
    bassStyle,
    timeSignature,
    metronomeEnabled,
    metronomeAccent,
    mutePlayback,
  }

  // Standalone Metronome (works independently without playing progression chords)
  useEffect(() => {
    if (!standaloneMetronome || isPlaying || workspaceTab !== 'studio') {
      setStandaloneBeat(-1)
      return
    }
    const intervalMs = Math.max(120, Math.round((60 / Math.max(40, Math.min(240, bpm))) * 1000))
    const beatsPerBar = metronomeAccent === 3 ? 3 : metronomeAccent === 1 ? 1 : 4
    let beatIdx = 0

    const fire = () => {
      const pos = beatIdx % beatsPerBar
      audioEngine.playMetronomeClick(beatsPerBar > 1 && pos === 0, 1.15)
      setStandaloneBeat(pos)
      beatIdx++
    }

    fire()
    const id = window.setInterval(fire, intervalMs)
    return () => {
      window.clearInterval(id)
      setStandaloneBeat(-1)
    }
  }, [standaloneMetronome, isPlaying, workspaceTab, bpm, metronomeAccent])

  useEffect(() => {
    // Build playback queue (either Loop Selection, A->B Chain, or Active Section)
    type QueueItem = { slot: ProgressionSlot; section: SectionId; indexInSection: number }
    const queue: QueueItem[] = []

    const selectedSet = new Set(selectedSlotIdsRef.current)
    const useLoopSel = loopSelectionActive && selectedSet.size > 1

    if (useLoopSel) {
      progression.forEach((slot, i) => {
        if (selectedSet.has(slot.id)) {
          queue.push({ slot, section: activeSection, indexInSection: i })
        }
      })
    } else if (playChainAB && sectionA.length > 0 && sectionB.length > 0) {
      sectionA.forEach((slot, i) =>
        queue.push({ slot, section: 'A', indexInSection: i }),
      )
      sectionB.forEach((slot, i) =>
        queue.push({ slot, section: 'B', indexInSection: i }),
      )
    } else {
      progression.forEach((slot, i) =>
        queue.push({ slot, section: activeSection, indexInSection: i }),
      )
    }

    if (!isPlaying || queue.length === 0) {
      setPlayingIndex(null)
      return
    }

    let cancelled = false
    const pendingTimers = new Set<number>()
    const arpFlowState = createMultiChordArpState()

    const scheduleTimer = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(() => {
        pendingTimers.delete(id)
        if (!cancelled) fn()
      }, delayMs)
      pendingTimers.add(id)
    }

    const runStep = (qIdx: number, startBeat: number) => {
      if (cancelled) return
      const item = queue[qIdx]
      if (!item) return
      const { slot, section, indexInSection } = item

      const {
        capo: curCapo,
        tuningId: curTuning,
        preferFlats: curFlats,
        rhythmId: curRhythmId,
        timeSignature: curTimeSig,
      } = playbackDepsRef.current

      const slotFilter = slot.voicingFilter ?? 'all'
      const slotVIdx = slot.voicingIndex ?? 0
      const slotLock = slot.positionLock ?? 'free'
      const slotStringSet = slot.stringSetFilter ?? 'all'
      const slotBeats = slot.beats ?? 2

      setActiveSection(section)
      setPlayingIndex(indexInSection)
      if (!isDraggingFretboardRef.current) {
        if (!useLoopSel) {
          setSelectedSlotIds([slot.id])
        }
        setCustomChordOverride(slot.symbol)
        setVoicingFilter(slotFilter)
        setPositionLock(slotLock)
        setVoicingIndex(slotVIdx)
        setStringSetFilter(slotStringSet)
      }

      let midiNotes: number[]
      if (slot.customFrets) {
        const customMidis = getCustomFretsSoundingMidi(
          slot.customFrets,
          curTuning,
          curCapo,
        )
        midiNotes =
          customMidis.length > 0 ? customMidis : getFallbackChordMidi(slot.symbol)
      } else {
        const shapeSym = transposeChordSymbol(slot.symbol, -curCapo, curFlats)
        const list = getGuitarVoicings(
          shapeSym,
          slotFilter,
          slotLock,
          curTuning,
          slotStringSet,
        ).voicings
        const v = list[slotVIdx] ?? list[0]
        midiNotes =
          v && v.midiNotes.length > 0
            ? v.midiNotes.map((m) => m + curCapo)
            : getFallbackChordMidi(slot.symbol)
      }

      const beatSec = curTimeSig === '6/8' ? 30 / bpm : 60 / bpm
      const barStep =
        curTimeSig === '3/4'
          ? 3
          : curTimeSig === '6/8'
            ? curRhythmId === 'one_strum'
              ? 6
              : 3
            : 4

      // Schedule metronome clicks, PRO Studio Drums, and PRO Auto Bass on every beat
      const nextQueueItem = queue[(qIdx + 1) % queue.length]
      const nextChordSymbol = nextQueueItem?.slot.symbol ?? null
      const drumBarLen = curTimeSig === '3/4' ? 3 : curTimeSig === '6/8' ? 6 : 4

      for (let b = 0; b < slotBeats; b++) {
        const beatIndex = startBeat + b
        const beatDelayMs = Math.round(b * beatSec * 1000)

        const triggerBeatAccompaniment = () => {
          const deps = playbackDepsRef.current
          if (deps.mutePlayback) return
          if (deps.metronomeEnabled) {
            const accentCycle = deps.metronomeAccent
            const isAccent = accentCycle === 1 ? false : beatIndex % accentCycle === 0
            audioEngine.playMetronomeClick(isAccent)
          }
          if (deps.bassStyle !== 'off') {
            const bassHits = getBassHitsForBeat(
              deps.bassStyle,
              slot.symbol,
              nextChordSymbol,
              b,
              slotBeats,
            )
            for (const bh of bassHits) {
              const bassDelayMs = Math.round(bh.offsetBeats * beatSec * 1000)
              const bassDurSec = beatSec * bh.durationBeats
              if (bassDelayMs <= 0) {
                audioEngine.playBassNote(bh.midi, bassDurSec, bh.velocity)
              } else {
                scheduleTimer(() => {
                  if (
                    !playbackDepsRef.current.mutePlayback &&
                    playbackDepsRef.current.bassStyle !== 'off'
                  ) {
                    audioEngine.playBassNote(bh.midi, bassDurSec, bh.velocity)
                  }
                }, bassDelayMs)
              }
            }
          }
          if (deps.drumStyle !== 'off') {
            const hits = getDrumHitsForBeat(
              deps.drumStyle,
              beatIndex % drumBarLen,
              drumBarLen,
            )
            for (const h of hits) {
              const subDelayMs = Math.round(h.offsetBeats * beatSec * 1000)
              if (subDelayMs <= 0) {
                audioEngine.playDrumHit(h.piece, h.velocity)
              } else {
                scheduleTimer(() => {
                  if (
                    !playbackDepsRef.current.mutePlayback &&
                    playbackDepsRef.current.drumStyle !== 'off'
                  ) {
                    audioEngine.playDrumHit(h.piece, h.velocity)
                  }
                }, subDelayMs)
              }
            }
          }
        }

        if (beatDelayMs <= 0) {
          triggerBeatAccompaniment()
        } else {
          scheduleTimer(triggerBeatAccompaniment, beatDelayMs)
        }
      }

      const slotEvents = resolveSlotRhythmEvents(
        curRhythmId,
        midiNotes,
        qIdx,
        slotBeats,
        barStep,
        arpFlowState,
      )
      for (const effectiveEv of slotEvents) {
        const delayMs = Math.round(effectiveEv.offsetBeats * beatSec * 1000)
        if (delayMs <= 0) {
          if (!playbackDepsRef.current.mutePlayback) {
            audioEngine.playRhythmEvent(midiNotes, effectiveEv, beatSec)
          }
        } else {
          scheduleTimer(() => {
            if (!playbackDepsRef.current.mutePlayback) {
              audioEngine.playRhythmEvent(midiNotes, effectiveEv, beatSec)
            }
          }, delayMs)
        }
      }

      const durationMs = Math.round(slotBeats * beatSec * 1000)
      scheduleTimer(() => {
        stepRef.current = (qIdx + 1) % queue.length
        runStep(stepRef.current, startBeat + slotBeats)
      }, durationMs)
    }

    const selectedStartIdx =
      !useLoopSel && selectedSet.size > 0
        ? queue.findIndex((item) => selectedSet.has(item.slot.id))
        : -1
    stepRef.current = selectedStartIdx >= 0 ? selectedStartIdx : 0
    runStep(stepRef.current, 0)

    return () => {
      cancelled = true
      pendingTimers.forEach((id) => window.clearTimeout(id))
      pendingTimers.clear()
    }
  }, [isPlaying, sectionA, sectionB, playChainAB, loopSelectionActive, bpm, timeSignature])

  const kbNavRef = useRef({
    rootKey,
    mode,
    complexity,
    diatonicChords,
    selectedDegreeIndex,
    activeSoundingChord,
    kbNavRow,
    showGuide,
    showProgression,
    progression,
    selectedSlotIds,
    onSelectRoot: (_r: RootKey) => {},
    onSelectDiatonicChord: (_c: DiatonicChord) => {},
    onSelectExtension: (_s: string) => {},
    onSelectProgressionSlot: (_s: ProgressionSlot) => {},
    onToggleMajorMinor: () => {},
    strumChordSymbol: (_s: string) => {},
  })

  // Keyboard shortcuts: Arrow keys = navigate Root / Diatonic / Extensions, Space = Play/Stop, Esc = Deselect, Cmd/Ctrl+Z = Undo/Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSpotlightTour) return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'

      if (!isTyping && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) {
          handleRedo()
        } else {
          handleUndo()
        }
        return
      }
      if (!isTyping && e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        handleRedo()
        return
      }
      if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '/') {
        if (searchInputRef.current) {
          e.preventDefault()
          searchInputRef.current.focus()
          searchInputRef.current.select()
          return
        }
      }
      if (
        !isTyping &&
        !kbNavRef.current.showGuide &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'm'
      ) {
        e.preventDefault()
        kbNavRef.current.onToggleMajorMinor()
        return
      }
      if (e.code === 'Escape') {
        if (kbNavVisible) setKbNavVisible(false)
        if (selectedSlotIds.length > 0) {
          deselectProgressionSlots()
        }
        return
      }

      // Arrow-key navigation across Root Keys, Diatonic Chords, Diatonic Extensions, and Altered Tensions
      if (
        !isTyping &&
        !kbNavRef.current.showGuide &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault()
        if (tag === 'BUTTON') el?.blur()
        setKbNavVisible(true)

        const cur = kbNavRef.current
        const activeDiat =
          cur.diatonicChords[cur.selectedDegreeIndex] ?? cur.diatonicChords[0]
        if (!activeDiat) return

        const diatonicExtList = [
          activeDiat.symbol,
          ...activeDiat.diatonicExtensions
            .filter((ext) => ext.symbol !== activeDiat.symbol)
            .map((ext) => ext.symbol),
        ]
        const alteredExtList = activeDiat.alteredExtensions.map((ext) => ext.symbol)
        const rows: KeyboardNavRow[] = [
          'root',
          'diatonic',
          'diatonicExt',
          ...(alteredExtList.length > 0 ? (['alteredExt'] as const) : []),
          ...(cur.showProgression && cur.progression.length > 0
            ? (['progression'] as const)
            : []),
        ]
        const safeRow: KeyboardNavRow = rows.includes(cur.kbNavRow)
          ? cur.kbNavRow
          : 'diatonic'

        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          const rIdx = rows.indexOf(safeRow)
          const nextRIdx =
            e.key === 'ArrowUp'
              ? Math.max(0, rIdx - 1)
              : Math.min(rows.length - 1, rIdx + 1)
          const nextRow = rows[nextRIdx]
          setKbNavRow(nextRow)

          if (nextRow === 'progression') {
            if (cur.selectedSlotIds.length === 0 && cur.progression.length > 0) {
              cur.onSelectProgressionSlot(cur.progression[0])
            }
          } else if (cur.selectedSlotIds.length === 0) {
            if (
              nextRow === 'alteredExt' &&
              alteredExtList.length > 0 &&
              !alteredExtList.includes(cur.activeSoundingChord)
            ) {
              cur.onSelectExtension(alteredExtList[0])
            } else if (
              nextRow === 'diatonicExt' &&
              !diatonicExtList.includes(cur.activeSoundingChord)
            ) {
              cur.onSelectExtension(diatonicExtList[0])
            }
          }
          return
        }

        const delta = e.key === 'ArrowRight' ? 1 : -1

        if (safeRow === 'root') {
          const curIdx = ROOT_KEYS.indexOf(cur.rootKey)
          const nextRoot =
            ROOT_KEYS[(curIdx + delta + ROOT_KEYS.length) % ROOT_KEYS.length]
          cur.onSelectRoot(nextRoot)
          const nextChords = getDiatonicChords(nextRoot, cur.mode, cur.complexity)
          const target = nextChords[cur.selectedDegreeIndex] ?? nextChords[0]
          if (target) cur.strumChordSymbol(target.symbol)
        } else if (safeRow === 'diatonic') {
          const len = cur.diatonicChords.length
          const nextIdx = (cur.selectedDegreeIndex + delta + len) % len
          const nextChord = cur.diatonicChords[nextIdx]
          if (nextChord) cur.onSelectDiatonicChord(nextChord)
        } else if (safeRow === 'diatonicExt') {
          const curIdx = diatonicExtList.indexOf(cur.activeSoundingChord)
          const baseIdx = curIdx >= 0 ? curIdx : 0
          const nextSym =
            diatonicExtList[
              (baseIdx + delta + diatonicExtList.length) % diatonicExtList.length
            ]
          if (nextSym) cur.onSelectExtension(nextSym)
        } else if (safeRow === 'alteredExt' && alteredExtList.length > 0) {
          const curIdx = alteredExtList.indexOf(cur.activeSoundingChord)
          const baseIdx = curIdx >= 0 ? curIdx : 0
          const nextSym =
            alteredExtList[
              (baseIdx + delta + alteredExtList.length) % alteredExtList.length
            ]
          if (nextSym) cur.onSelectExtension(nextSym)
        } else if (safeRow === 'progression' && cur.progression.length > 0) {
          const len = cur.progression.length
          const activeId = cur.selectedSlotIds[0]
          const curIdx = activeId
            ? cur.progression.findIndex((s) => s.id === activeId)
            : -1
          const nextIdx =
            curIdx < 0
              ? delta > 0
                ? 0
                : len - 1
              : (curIdx + delta + len) % len
          const nextSlot = cur.progression[nextIdx]
          if (nextSlot) cur.onSelectProgressionSlot(nextSlot)
        }
        return
      }

      if (e.code !== 'Space') return
      if (workspaceTab !== 'studio') return
      if (isTyping) return
      if (progression.length === 0) return
      e.preventDefault()
      if (tag === 'BUTTON') el?.blur()
      setIsPlaying((prev) => !prev)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    progression.length,
    selectedSlotIds.length,
    deselectProgressionSlots,
    kbNavVisible,
    workspaceTab,
    showSpotlightTour,
    handleUndo,
    handleRedo,
  ])

  const stopPlayback = useCallback(() => {
    setIsPlaying(false)
    setPlayingIndex(null)
  }, [])

  const stopArrangementPreview = useCallback(() => {
    arrangementPreviewCycleRef.current += 1
    arrangementPreviewTimersRef.current.forEach((timer) => window.clearTimeout(timer))
    arrangementPreviewTimersRef.current = []
    setIsArrangementPreviewing(false)
  }, [])

  const handleArrangementPreview = useCallback((arrangement: AiArrangementResult | null) => {
    stopArrangementPreview()
    if (!arrangement) return

    stopPlayback()
    const cycle = arrangementPreviewCycleRef.current
    const chords = [...arrangement.sectionA, ...arrangement.sectionB]
    const beatsPerMeasure = arrangement.timeSignature === '3/4' ? 3 : arrangement.timeSignature === '6/8' ? 3 : 4
    const measureMs = Math.round((beatsPerMeasure * 60_000) / arrangement.bpm)
    setIsArrangementPreviewing(true)

    chords.forEach((chord, index) => {
      const timer = window.setTimeout(() => {
        if (arrangementPreviewCycleRef.current !== cycle) return
        const notes = getSoundingMidiNotes(chord.symbol, chord.recommendedVoicingIndex ?? 0)
        void audioEngine.strumChord(notes, { durationSec: Math.min(2.2, Math.max(0.7, measureMs / 1000 * 0.82)) })
      }, index * measureMs)
      arrangementPreviewTimersRef.current.push(timer)
    })

    const finishTimer = window.setTimeout(() => {
      if (arrangementPreviewCycleRef.current !== cycle) return
      arrangementPreviewTimersRef.current = []
      setIsArrangementPreviewing(false)
    }, chords.length * measureMs)
    arrangementPreviewTimersRef.current.push(finishTimer)
  }, [getSoundingMidiNotes, stopArrangementPreview, stopPlayback])

  useEffect(() => {
    if (workspaceTab !== 'ai-creation') {
      stopArrangementPreview()
    }
  }, [workspaceTab, stopArrangementPreview])

  const handleSelectRoot = (nextRoot: RootKey) => {
    stopPlayback()
    setRootKey(nextRoot)
    setCustomChordOverride(null)
    setVoicingIndex(0)
    setCapo(0)
  }

  const handleSelectMode = (nextMode: Mode) => {
    stopPlayback()
    setMode(nextMode)
    setCustomChordOverride(null)
    setVoicingIndex(0)
  }

  const handleSelectComplexity = (nextComplexity: ChordComplexity) => {
    stopPlayback()
    setComplexity(nextComplexity)
    setCustomChordOverride(null)
    setVoicingIndex(0)
  }

  const handleSwitchRelative = () => {
    stopPlayback()
    const rel = getRelativeKey(rootKey, mode)
    setRootKey(rel.root)
    setMode(rel.mode)
    setSelectedDegreeIndex(0)
    setCustomChordOverride(null)
    setVoicingIndex(0)
    setCapo(0)
  }

  const handleSwitchParallel = () => {
    stopPlayback()
    const par = getParallelKey(rootKey, mode)
    setRootKey(par.root)
    setMode(par.mode)
    setCustomChordOverride(null)
    setVoicingIndex(0)
  }

  const handleSelectDiatonicChord = (chord: DiatonicChord) => {
    stopPlayback()
    setSelectedDegreeIndex(chord.degreeIndex)
    setCustomChordOverride(null)
    setVoicingIndex(0)
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol: chord.symbol,
                roman: chord.roman,
                voicingFilter,
                voicingIndex: 0,
                stringSetFilter,
              }
            : s,
        ),
      )
    } else if (stepRecActive) {
      handleAddToProgression(chord.symbol, chord.roman)
    }
    void audioEngine.strumChord(getSoundingMidiNotes(chord.symbol, 0))
  }

  const handleSelectExtension = (symbol: string) => {
    stopPlayback()
    setCustomChordOverride(symbol === selectedDiatonic.symbol ? null : symbol)
    setVoicingIndex(0)
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol,
                roman: selectedDiatonic.roman,
                voicingFilter,
                voicingIndex: 0,
                stringSetFilter,
              }
            : s,
        ),
      )
    } else if (stepRecActive) {
      handleAddToProgression(symbol, selectedDiatonic.roman)
    }
    void audioEngine.strumChord(getSoundingMidiNotes(symbol, 0))
  }

  const handleToggleMajorMinor = () => {
    const flipped = toggleChordMajorMinor(activeSoundingChord)
    if (flipped === activeSoundingChord) return
    stopPlayback()
    setCustomChordOverride(flipped === selectedDiatonic.symbol ? null : flipped)
    setVoicingIndex(0)
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol: flipped,
                voicingFilter,
                voicingIndex: 0,
                stringSetFilter,
              }
            : s,
        ),
      )
    } else if (stepRecActive) {
      handleAddToProgression(flipped)
    }
    void audioEngine.strumChord(getSoundingMidiNotes(flipped, 0))
  }

  const handleSelectQuickChord = (symbol: string) => {
    stopPlayback()
    setCustomChordOverride(symbol)
    setVoicingIndex(0)
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol,
                roman: undefined,
                voicingFilter,
                voicingIndex: 0,
                stringSetFilter,
              }
            : s,
        ),
      )
    } else if (stepRecActive) {
      handleAddToProgression(symbol)
    }
    void audioEngine.strumChord(getSoundingMidiNotes(symbol, 0))
  }

  const focusProgressionSlot = (slot: ProgressionSlot) => {
    stopPlayback()
    const slotFilter = slot.voicingFilter ?? 'all'
    const slotIdx = slot.voicingIndex ?? 0
    const slotLock = slot.positionLock ?? 'free'
    const slotStringSet = slot.stringSetFilter ?? 'all'
    setSelectedSlotIds([slot.id])
    setAnchorSlotId(slot.id)
    setCustomChordOverride(slot.symbol)
    setVoicingFilter(slotFilter)
    setPositionLock(slotLock)
    setVoicingIndex(slotIdx)
    setStringSetFilter(slotStringSet)

    const slotRoot = getChordInfo(slot.symbol).root
    const matchingDeg = diatonicChords.find((c) => c.root === slotRoot)
    if (matchingDeg) {
      setSelectedDegreeIndex(matchingDeg.degreeIndex)
    }

    void audioEngine.strumChord(
      slot.customFrets
        ? getCustomFretsSoundingMidi(slot.customFrets, tuningId, capo)
        : getSoundingMidiNotes(
            slot.symbol,
            slotIdx,
            slotFilter,
            slotLock,
            capo,
            tuningId,
            slotStringSet,
          ),
    )
  }

  kbNavRef.current = {
    rootKey,
    mode,
    complexity,
    diatonicChords,
    selectedDegreeIndex,
    activeSoundingChord,
    kbNavRow,
    showGuide,
    showProgression,
    progression,
    selectedSlotIds,
    onSelectRoot: handleSelectRoot,
    onSelectDiatonicChord: handleSelectDiatonicChord,
    onSelectExtension: handleSelectExtension,
    onSelectProgressionSlot: focusProgressionSlot,
    onToggleMajorMinor: handleToggleMajorMinor,
    strumChordSymbol: (sym: string) =>
      void audioEngine.strumChord(getSoundingMidiNotes(sym, 0, voicingFilter, positionLock, 0)),
  }

  const handleSelectSubstitution = (sub: { symbol: string; roman: string }) => {
    stopPlayback()
    setCustomChordOverride(sub.symbol)
    setVoicingIndex(0)
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol: sub.symbol,
                roman: sub.roman,
                voicingFilter,
                voicingIndex: 0,
                stringSetFilter,
              }
            : s,
        ),
      )
    } else if (stepRecActive) {
      handleAddToProgression(sub.symbol, sub.roman)
    }
    void audioEngine.strumChord(getSoundingMidiNotes(sub.symbol, 0))
  }

  const handleChangeVoicingFilter = (nextFilter: VoicingFilter) => {
    setVoicingFilter(nextFilter)
    setVoicingIndex(0)
    setStandaloneCustomFavorite(null)
    preDragSnapshotRef.current = null
    if (selectedSlotIds.length > 0) {
      const idSet = new Set(selectedSlotIds)
      setProgression((prev) =>
        prev.map((s) =>
          idSet.has(s.id)
            ? { ...s, voicingFilter: nextFilter, voicingIndex: 0, customFrets: undefined }
            : s,
        ),
      )
    }
    void audioEngine.strumChord(
      getSoundingMidiNotes(activeSoundingChord, 0, nextFilter, positionLock, capo),
    )
  }

  const handleChangeStringSet = (nextSet: StringSetFilter) => {
    setStringSetFilter(nextSet)
    setVoicingIndex(0)
    setStandaloneCustomFavorite(null)
    preDragSnapshotRef.current = null
    if (selectedSlotIds.length > 0) {
      const idSet = new Set(selectedSlotIds)
      setProgression((prev) =>
        prev.map((s) =>
          idSet.has(s.id)
            ? { ...s, stringSetFilter: nextSet, voicingIndex: 0, customFrets: undefined }
            : s,
        ),
      )
    }
    if (viewMode === 'voicing') {
      void audioEngine.strumChord(
        getSoundingMidiNotes(
          activeSoundingChord,
          0,
          voicingFilter,
          positionLock,
          capo,
          tuningId,
          nextSet,
        ),
      )
    }
  }

  const handleChangePositionLock = (nextLock: PositionLockPreset) => {
    setPositionLock(nextLock)
    setVoicingIndex(0)
    setStandaloneCustomFavorite(null)
    preDragSnapshotRef.current = null
    if (selectedSlotIds.length > 0) {
      const idSet = new Set(selectedSlotIds)
      setProgression((prev) =>
        prev.map((s) =>
          idSet.has(s.id)
            ? { ...s, positionLock: nextLock, voicingIndex: 0, customFrets: undefined }
            : s,
        ),
      )
    }
    if (viewMode === 'voicing') {
      void audioEngine.strumChord(
        getSoundingMidiNotes(activeSoundingChord, 0, voicingFilter, nextLock, capo),
      )
    }
  }

  const handleChangeCapo = (nextCapo: number) => {
    setCapo(nextCapo)
    setVoicingIndex(0)
    void audioEngine.strumChord(
      getSoundingMidiNotes(activeSoundingChord, 0, voicingFilter, positionLock, nextCapo),
    )
  }

  const handleChangeVoicingIndex = (idx: number) => {
    setVoicingIndex(idx)
    setStandaloneCustomFavorite(null)
    preDragSnapshotRef.current = null
    if (selectedSlotIds.length > 0) {
      const idSet = new Set(selectedSlotIds)
      setProgression((prev) =>
        prev.map((s) =>
          idSet.has(s.id) ? { ...s, voicingIndex: idx, customFrets: undefined } : s,
        ),
      )
    }
    if (!isPlaying) {
      void audioEngine.strumChord(getSoundingMidiNotes(activeSoundingChord, idx))
    }
  }

  const handleDragEditVoicing = (
    newFrets: (number | null)[],
    detectedSymbol: string,
    detectedRoman?: string,
  ) => {
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol: detectedSymbol,
                roman: detectedRoman,
                customFrets: newFrets,
              }
            : s,
        ),
      )
    } else {
      if (!preDragSnapshotRef.current) {
        preDragSnapshotRef.current = {
          customChordOverride,
          voicingFilter,
          voicingIndex: safeVoicingIndex,
          positionLock,
          stringSetFilter,
          standaloneCustomFavorite: standaloneCustomFavorite
            ? {
                symbol: standaloneCustomFavorite.symbol,
                frets: [...standaloneCustomFavorite.frets],
              }
            : null,
        }
      }
      setStandaloneCustomFavorite({
        symbol: detectedSymbol,
        frets: [...newFrets],
      })
    }
    setCustomChordOverride(detectedSymbol)
    if (!isPlaying) {
      const midis = getCustomFretsSoundingMidi(newFrets, tuningId, capo)
      if (midis.length > 0) {
        void audioEngine.strumChord(midis)
      }
    }
  }

  const handleRenameCustomVoicing = (symbol: string, roman?: string) => {
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId ? { ...s, symbol, roman } : s,
        ),
      )
    } else {
      setStandaloneCustomFavorite((prev) =>
        prev ? { ...prev, symbol } : null,
      )
    }
    setCustomChordOverride(symbol)
  }

  const handleResetCustomVoicing = () => {
    setStandaloneCustomFavorite(null)
    preDragSnapshotRef.current = null
    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId ? { ...s, customFrets: undefined } : s,
        ),
      )
    }
    void audioEngine.strumChord(
      getSoundingMidiNotes(activeSoundingChord, safeVoicingIndex),
    )
  }

  const handleSwitchToSevenths = () => {
    stopPlayback()
    setComplexity('seventh')
    setCustomChordOverride(null)
    setVoicingIndex(0)
    const nextChords = getDiatonicChords(rootKey, mode, 'seventh')
    const target = nextChords[selectedDegreeIndex] ?? nextChords[0]
    if (target) {
      void audioEngine.strumChord(getSoundingMidiNotes(target.symbol, 0))
    }
  }

  const handleAddToProgression = (
    symbol: string,
    roman?: string,
    insertAtIndex?: number,
    customFrets?: (number | null)[],
  ) => {
    const isAddingCurrentDraggedChord =
      !primarySelectedSlotId &&
      preDragSnapshotRef.current !== null &&
      symbol === activeSoundingChord

    setShowProgression(true)
    setProgression((prev) => {
      const resolvedCustomFrets =
        customFrets ??
        (symbol === activeSoundingChord && effectiveCustomFrets
          ? [...effectiveCustomFrets]
          : undefined)
      const newSlot: ProgressionSlot = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol,
        roman,
        beats: getDefaultBeatsForTimeSig(timeSignature),
        voicingFilter,
        voicingIndex: symbol === activeSoundingChord ? safeVoicingIndex : 0,
        positionLock,
        stringSetFilter,
        ...(resolvedCustomFrets ? { customFrets: resolvedCustomFrets } : {}),
      }
      if (insertAtIndex !== undefined && insertAtIndex >= 0 && insertAtIndex <= prev.length) {
        if (prev.length >= MAX_SLOTS) {
          const replaceIdx = Math.min(insertAtIndex, prev.length - 1)
          const next = [...prev]
          next[replaceIdx] = newSlot
          return next
        }
        const next = [...prev]
        next.splice(insertAtIndex, 0, newSlot)
        return next
      }
      if (prev.length >= MAX_SLOTS) return prev
      return [...prev, newSlot]
    })

    if (isAddingCurrentDraggedChord && preDragSnapshotRef.current) {
      const snap = preDragSnapshotRef.current
      preDragSnapshotRef.current = null
      setCustomChordOverride(snap.customChordOverride)
      setVoicingFilter(snap.voicingFilter)
      setVoicingIndex(snap.voicingIndex)
      setPositionLock(snap.positionLock)
      setStringSetFilter(snap.stringSetFilter)
      setStandaloneCustomFavorite(snap.standaloneCustomFavorite)
    }
  }

  const handleAddChordsBatchToProgression = (
    items: {
      symbol: string
      roman?: string
      beats?: number
      section?: string
      customFrets?: (number | null)[]
    }[],
    insertAtIndex?: number,
  ) => {
    if (items.length === 0) return
    setShowProgression(true)
    const now = Date.now()
    const keyDiatonic = getDiatonicChords(rootKey, mode, complexity)
    setProgression((prev) => {
      const available = Math.max(0, MAX_SLOTS - prev.length)
      if (available === 0) return prev
      const newSlots: ProgressionSlot[] = items.slice(0, available).map((item, i) => {
        const itemRoot = getChordInfo(item.symbol).root
        const matched = keyDiatonic.find(
          (dc) =>
            dc.symbol === item.symbol ||
            (dc.root === itemRoot &&
              getChordInfo(dc.symbol).quality ===
                getChordInfo(item.symbol).quality),
        )
        return {
          id: `${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: item.symbol,
          roman: item.roman ?? matched?.roman,
          beats:
            item.beats !== undefined
              ? Math.max(1, Math.min(12, Math.round(item.beats)))
              : getDefaultBeatsForTimeSig(timeSignature),
          voicingFilter: 'all',
          voicingIndex: 0,
          positionLock: 'free',
          stringSetFilter: 'all',
          ...(item.section ? { section: item.section } : {}),
          ...(item.customFrets ? { customFrets: [...item.customFrets] } : {}),
        }
      })
      if (
        insertAtIndex !== undefined &&
        insertAtIndex >= 0 &&
        insertAtIndex <= prev.length
      ) {
        const next = [...prev]
        next.splice(insertAtIndex, 0, ...newSlots)
        return next
      }
      return [...prev, ...newSlots]
    })
  }

  const handlePasteChordSheetInStudio = (
    items: { symbol: string; beats: number; section?: string }[],
    pasteMode: 'replace' | 'append',
  ) => {
    if (items.length === 0) return
    if (pasteMode === 'append') {
      handleAddChordsBatchToProgression(items)
      return
    }
    stopPlayback()
    const detected = detectKeyFromChords(items.map((c) => c.symbol))
    const nextRootKey = detected?.rootKey ?? rootKey
    const nextMode = detected?.mode ?? mode
    if (detected) {
      setRootKey(nextRootKey)
      setMode(nextMode)
      setCustomChordOverride(null)
    }
    const keyDiatonic = getDiatonicChords(nextRootKey, nextMode, complexity)
    const now = Date.now()
    const nextSlots: ProgressionSlot[] = items.slice(0, MAX_SLOTS).map((item, i) => {
      const itemRoot = getChordInfo(item.symbol).root
      const matched = keyDiatonic.find(
        (dc) =>
          dc.symbol === item.symbol ||
          (dc.root === itemRoot &&
            getChordInfo(dc.symbol).quality ===
              getChordInfo(item.symbol).quality),
      )
      return {
        id: `sheet-${now}-${i}`,
        symbol: item.symbol,
        roman: matched?.roman,
        beats: Math.max(1, Math.min(12, Math.round(item.beats))),
        voicingFilter: 'all',
        voicingIndex: 0,
        positionLock: 'free',
        stringSetFilter: 'all',
        ...(item.section ? { section: item.section } : {}),
      }
    })
    setProgression(nextSlots)
    setSelectedSlotIds([])
    setAnchorSlotId(null)
    setLoopSelectionActive(false)
    setShowProgression(true)
    if (nextSlots.length > 8) {
      setShowKeyExplorer(false)
    }
  }

  const handleSelectSectionSlots = (slotIds: string[]) => {
    if (slotIds.length === 0) return
    setSelectedSlotIds(slotIds)
    setAnchorSlotId(slotIds[0])
  }

  const handleLoopSectionSlots = (slotIds: string[]) => {
    if (slotIds.length === 0) return
    const alreadyLoopingSame =
      loopSelectionActive &&
      selectedSlotIds.length === slotIds.length &&
      slotIds.every((id) => selectedSlotIds.includes(id))
    if (alreadyLoopingSame) {
      setLoopSelectionActive(false)
      return
    }
    setPlayChainAB(false)
    setSelectedSlotIds(slotIds)
    setAnchorSlotId(slotIds[0])
    setLoopSelectionActive(true)
    if (!isPlaying) {
      setTimeout(() => setIsPlaying(true), 40)
    }
  }

  const handleReorderProgression = (fromIndex: number, insertAtIndex: number) => {
    stopPlayback()
    setProgression((prev) => {
      if (fromIndex < 0 || fromIndex >= prev.length) return prev
      const targetIndex = fromIndex < insertAtIndex ? insertAtIndex - 1 : insertAtIndex
      const clampedTarget = Math.max(0, Math.min(targetIndex, prev.length - 1))
      if (clampedTarget === fromIndex) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(clampedTarget, 0, moved)
      return next
    })
  }

  const handleMoveSlot = (id: string, delta: -1 | 1) => {
    stopPlayback()
    setProgression((prev) => {
      const idx = prev.findIndex((s) => s.id === id)
      if (idx < 0) return prev
      const target = idx + delta
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      next.splice(target, 0, moved)
      return next
    })
  }

  const handleUpdateSlot = (id: string, patch: Partial<ProgressionSlot>) => {
    setProgression((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    )
    const target = progression.find((s) => s.id === id)
    if (
      target &&
      (patch.voicingFilter !== undefined ||
        patch.voicingIndex !== undefined ||
        patch.positionLock !== undefined ||
        patch.stringSetFilter !== undefined)
    ) {
      const nextFilter = patch.voicingFilter ?? target.voicingFilter ?? 'all'
      const nextIdx = patch.voicingIndex ?? target.voicingIndex ?? 0
      const nextLock = patch.positionLock ?? target.positionLock ?? 'free'
      const nextStringSet = patch.stringSetFilter ?? target.stringSetFilter ?? 'all'
      setSelectedSlotIds([id])
      setAnchorSlotId(id)
      setCustomChordOverride(target.symbol)
      setVoicingFilter(nextFilter)
      setPositionLock(nextLock)
      setVoicingIndex(nextIdx)
      setStringSetFilter(nextStringSet)
      void audioEngine.strumChord(
        getSoundingMidiNotes(
          target.symbol,
          nextIdx,
          nextFilter,
          nextLock,
          capo,
          tuningId,
          nextStringSet,
        ),
      )
    }
  }

  const handleStepSlotVoicing = (slot: ProgressionSlot, delta: number) => {
    stopPlayback()
    const slotFilter = slot.voicingFilter ?? 'all'
    const slotLock = slot.positionLock ?? 'free'
    const slotStringSet = slot.stringSetFilter ?? 'all'
    const shapeSym = transposeChordSymbol(slot.symbol, -capo, preferFlats)
    const list = getGuitarVoicings(
      shapeSym,
      slotFilter,
      slotLock,
      tuningId,
      slotStringSet,
    ).voicings
    const len = list.length
    if (len === 0) return
    const currentIdx = slot.voicingIndex ?? 0
    const nextIdx = (currentIdx + delta + len) % len
    handleUpdateSlot(slot.id, {
      voicingFilter: slotFilter,
      positionLock: slotLock,
      voicingIndex: nextIdx,
      stringSetFilter: slotStringSet,
    })
  }

  const handleAutoVoiceLead = () => {
    const result = optimizeProgressionVoiceLeading(progression, {
      capo,
      tuningId,
      preferFlats,
    })
    if (progression.length < 2) return result
    stopPlayback()
    pushUndoSnapshot()
    if (activeSection === 'A') setSectionA(result.slots)
    else setSectionB(result.slots)
    return result
  }

  const handleSaveDraft = (name: string) => {
    const nextDraft: SavedDraft = {
      id: `draft-${Date.now()}`,
      name,
      rootKey,
      mode,
      bpm,
      timeSignature,
      metronomeAccent,
      rhythmId,
      capo,
      tuningId,
      slots: sectionA.map(normalizeSlot),
      slotsB: sectionB.map(normalizeSlot),
      updatedAt: Date.now(),
    }
    localMutationVersionRef.current += 1
    clearLocalDelete('drafts', nextDraft.id)
    setSavedDrafts((prev) => [nextDraft, ...prev].slice(0, 20))
    if (authUser && initialSyncDoneRef.current) {
      void upsertRemoteItem(authUser.uid, 'drafts', nextDraft).catch((err) => {
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        setSyncError(err instanceof Error ? err.message : String(err))
      })
    }
  }

  const handleLoadDraft = (draft: SavedDraft) => {
    stopPlayback()
    setSelectedSlotIds([])
    setAnchorSlotId(null)
    setLoopSelectionActive(false)
    setRootKey(draft.rootKey)
    setMode(draft.mode)
    setBpm(draft.bpm)
    setTimeSignature(draft.timeSignature ?? '4/4')
    setMetronomeAccent(draft.metronomeAccent ?? (draft.timeSignature === '4/4' || !draft.timeSignature ? 4 : 3))
    setRhythmId(draft.rhythmId)
    setCapo(draft.capo)
    setTuningId(draft.tuningId ?? 'standard')
    pushUndoSnapshot()
    setSectionA(draft.slots.map(normalizeSlot))
    setSectionB((draft.slotsB ?? []).map(normalizeSlot))
    setActiveSection('A')
    setShowProgression(true)
  }

  const handleDeleteDraft = (id: string) => {
    localMutationVersionRef.current += 1
    recordLocalDelete('drafts', id)
    setSavedDrafts((prev) => prev.filter((d) => d.id !== id))
    if (authUser && initialSyncDoneRef.current) {
      void deleteRemoteItem(authUser.uid, 'drafts', id).catch((err) => {
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        setSyncError(err instanceof Error ? err.message : String(err))
      })
    }
  }

  const handleCopyChordSheet = () => {
    const rhythm = getRhythmPattern(rhythmId)
    const modeLabel =
      mode === 'major'
        ? 'Major'
        : mode === 'harmonicMinor'
          ? 'Harmonic Minor'
          : 'Natural Minor'
    const header = `[FretDock] ${rootKey} ${modeLabel} | ${timeSignature} | ${bpm} BPM | ${
      lang === 'zh' ? rhythm.labelZh : rhythm.labelEn
    }${capo > 0 ? ` | Capo ${capo}` : ''}`

    const fmt = (list: ProgressionSlot[]) =>
      list.map((s) => `${s.symbol}(${s.beats ?? 2}b)`).join(' | ')

    let body = `| ${fmt(progression)} |`
    if (sectionA.length > 0 && sectionB.length > 0) {
      body = `[A] | ${fmt(sectionA)} |\n[B] | ${fmt(sectionB)} |`
    }
    const text = `${header}\n${body}`
    void navigator.clipboard?.writeText(text)
  }

  const handleExportMidi = () => {
    const exportSlots =
      playChainAB && sectionA.length > 0 && sectionB.length > 0
        ? [...sectionA, ...sectionB]
        : progression
    if (exportSlots.length === 0) return
    const safeKey = rootKey.replace('#', 's')
    downloadProgressionMidi({
      slots: exportSlots,
      bpm,
      timeSignature,
      rhythmId,
      capo,
      tuningId,
      preferFlats,
      drumStyle,
      bassStyle,
      filename: `fretdock-${safeKey}-${mode}-${timeSignature.replace('/', '-')}-${bpm}bpm.mid`,
    })
  }

  const handleShare = async () => {
    const url = encodeShareUrl({
      rootKey,
      mode,
      bpm,
      timeSignature,
      rhythmId,
      capo,
      tuningId,
      drumStyle,
      bassStyle,
      sectionA,
      sectionB,
    })
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(url)
    } catch {
      const field = document.createElement('textarea')
      field.value = url
      field.setAttribute('readonly', '')
      field.style.position = 'fixed'
      field.style.opacity = '0'
      document.body.appendChild(field)
      field.select()
      const copied = document.execCommand('copy')
      document.body.removeChild(field)
      if (!copied) throw new Error('Unable to copy share URL')
    }
  }

  const handlePrintChordSheet = () => {
    openPrintableChordSheet({
      rootKey,
      mode,
      bpm,
      timeSignature,
      rhythmId,
      capo,
      tuningId,
      drumStyle,
      bassStyle,
      sectionA,
      sectionB,
      preferFlats,
      lang,
    })
  }

  const handleApplyAiArrangement = (arrangement: AiArrangementResult) => {
    stopPlayback()
    stopArrangementPreview()
    pushUndoSnapshot()
    setRootKey(arrangement.rootKey)
    setMode(arrangement.mode)
    setCustomChordOverride(null)
    setBpm(arrangement.bpm)
    setTimeSignature(arrangement.timeSignature)
    setSectionA(mapArrangementSection(arrangement.sectionA, 'A'))
    setSectionB(mapArrangementSection(arrangement.sectionB, 'B'))
    setActiveSection('A')
    setPlayChainAB(true)
    setSelectedSlotIds([])
    setAnchorSlotId(null)
    setShowProgression(true)
    setWorkspaceTab('studio')
  }

  const handlePrintAiArrangement = (arrangement: AiArrangementResult) => {
    openPrintableChordSheet({
      rootKey: arrangement.rootKey,
      mode: arrangement.mode,
      bpm: arrangement.bpm,
      timeSignature: arrangement.timeSignature,
      rhythmId,
      capo,
      tuningId,
      drumStyle: 'off',
      bassStyle: 'off',
      sectionA: mapArrangementSection(arrangement.sectionA, 'A'),
      sectionB: mapArrangementSection(arrangement.sectionB, 'B'),
      preferFlats: FLAT_ROOTS.has(arrangement.rootKey),
      lang,
      title: arrangement.provider === 'local-engine'
        ? lang === 'zh' ? '本機和弦範例' : 'Local chord example'
        : arrangement.title,
      summary: arrangement.provider === 'local-engine'
        ? lang === 'zh'
          ? '用熟悉的和弦鋪陳主歌，再讓副歌的情緒自然往上走。'
          : 'A familiar verse opens the arrangement before the chorus lifts the mood.'
        : arrangement.summary,
      sectionALabel: lang === 'zh' ? '主歌' : 'Verse',
      sectionBLabel: lang === 'zh' ? '副歌' : 'Chorus',
    })
  }

  const handleExportAiMidi = (arrangement: AiArrangementResult) => {
    const titleSlug = arrangement.title
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
      .slice(0, 36) || 'arrangement'
    downloadProgressionMidi({
      slots: [
        ...mapArrangementSection(arrangement.sectionA, 'A'),
        ...mapArrangementSection(arrangement.sectionB, 'B'),
      ],
      bpm: arrangement.bpm,
      timeSignature: arrangement.timeSignature,
      rhythmId,
      capo,
      tuningId,
      preferFlats: FLAT_ROOTS.has(arrangement.rootKey),
      drumStyle: 'off',
      bassStyle: 'off',
      filename: `fretdock-${titleSlug}.mid`,
    })
  }

  const areFretsEqual = (
    a?: (number | null)[] | null,
    b?: (number | null)[] | null,
  ): boolean => {
    if (!a || !b || a.length !== 6 || b.length !== 6) return false
    return a.every((v, idx) => v === b[idx])
  }

  // Match if exact current chord + voicing + position + capo + tuning is already in Favorites
  const matchingFavorite = useMemo(
    () =>
      favorites.find((f) => {
        if (effectiveCustomFrets) {
          return (
            areFretsEqual(f.customFrets, effectiveCustomFrets) &&
            f.capo === capo &&
            f.tuningId === tuningId
          )
        }
        return (
          !f.customFrets &&
          f.symbol === activeSoundingChord &&
          f.voicingFilter === voicingFilter &&
          f.voicingIndex === safeVoicingIndex &&
          f.positionLock === positionLock &&
          f.capo === capo &&
          f.tuningId === tuningId
        )
      }) ?? null,
    [
      favorites,
      effectiveCustomFrets,
      activeSoundingChord,
      voicingFilter,
      safeVoicingIndex,
      positionLock,
      capo,
      tuningId,
    ],
  )

  const handleRemoveFavoriteById = useCallback(
    (id: string) => {
      localMutationVersionRef.current += 1
      recordLocalDelete('favorites', id)
      setFavorites((prev) => prev.filter((f) => f.id !== id))
      if (authUser && initialSyncDoneRef.current) {
        void deleteRemoteItem(authUser.uid, 'favorites', id).catch((err) => {
          const offline = typeof navigator !== 'undefined' && !navigator.onLine
          setSyncStatus(offline ? 'offline' : 'error')
          setSyncError(err instanceof Error ? err.message : String(err))
        })
      }
    },
    [authUser],
  )

  const handleSaveYoutubeLoop = useCallback(
    (loop: SavedVideoLoop) => {
      localMutationVersionRef.current += 1
      const stamped: SavedVideoLoop = { ...loop, updatedAt: loop.updatedAt ?? Date.now() }
      clearLocalDelete('youtubeLoops', stamped.id)
      setYoutubeLoops((prev) => [stamped, ...prev.filter((l) => l.id !== stamped.id)].slice(0, 30))
      if (authUser && initialSyncDoneRef.current) {
        void upsertRemoteItem(authUser.uid, 'youtubeLoops', stamped).catch((err) => {
          const offline = typeof navigator !== 'undefined' && !navigator.onLine
          setSyncStatus(offline ? 'offline' : 'error')
          setSyncError(err instanceof Error ? err.message : String(err))
        })
      }
    },
    [authUser],
  )

  const handleDeleteYoutubeLoop = useCallback(
    (id: string) => {
      localMutationVersionRef.current += 1
      recordLocalDelete('youtubeLoops', id)
      setYoutubeLoops((prev) => prev.filter((l) => l.id !== id))
      if (authUser && initialSyncDoneRef.current) {
        void deleteRemoteItem(authUser.uid, 'youtubeLoops', id).catch((err) => {
          const offline = typeof navigator !== 'undefined' && !navigator.onLine
          setSyncStatus(offline ? 'offline' : 'error')
          setSyncError(err instanceof Error ? err.message : String(err))
        })
      }
    },
    [authUser],
  )

  const handleToggleFavorite = () => {
    if (matchingFavorite) {
      handleRemoveFavoriteById(matchingFavorite.id)
      return
    }
    const activeV = voicings[safeVoicingIndex]
    const typeTag =
      activeV?.type === 'drop2'
        ? 'D2'
        : activeV?.type === 'shell'
          ? 'Shell'
          : voicingFilter === 'standard'
            ? 'Std'
            : 'Voicing'
    const tag = effectiveCustomFrets
      ? lang === 'zh'
        ? '自訂'
        : 'Custom'
      : `${typeTag} #${safeVoicingIndex + 1}`
    const nextFav: FavoriteChord = {
      id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      symbol: activeSoundingChord,
      voicingFilter,
      voicingIndex: safeVoicingIndex,
      positionLock,
      capo,
      tuningId,
      tag,
      ...(effectiveCustomFrets ? { customFrets: [...effectiveCustomFrets] } : {}),
      updatedAt: Date.now(),
    }
    localMutationVersionRef.current += 1
    clearLocalDelete('favorites', nextFav.id)
    setFavorites((prev) => [nextFav, ...prev].slice(0, 30))
    if (authUser && initialSyncDoneRef.current) {
      void upsertRemoteItem(authUser.uid, 'favorites', nextFav).catch((err) => {
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        setSyncError(err instanceof Error ? err.message : String(err))
      })
    }
  }

  const isReverseFavorited = useCallback(
    (frets: (number | null)[], symbol?: string): boolean =>
      favorites.some(
        (f) =>
          areFretsEqual(f.customFrets, frets) &&
          f.capo === capo &&
          f.tuningId === tuningId &&
          (symbol === undefined || f.symbol === symbol),
      ),
    [favorites, capo, tuningId],
  )

  const handleToggleReverseFavorite = (
    symbol: string,
    frets: (number | null)[],
    isUnnamed: boolean,
  ) => {
    const existing = favorites.find(
      (f) =>
        areFretsEqual(f.customFrets, frets) &&
        f.capo === capo &&
        f.tuningId === tuningId &&
        f.symbol === symbol,
    )
    if (existing) {
      handleRemoveFavoriteById(existing.id)
      return
    }
    const nextFav: FavoriteChord = {
      id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      symbol,
      voicingFilter: 'all',
      voicingIndex: 0,
      positionLock: 'free',
      capo,
      tuningId,
      tag: isUnnamed
        ? lang === 'zh'
          ? '自訂'
          : 'Custom'
        : lang === 'zh'
          ? '反查'
          : 'Reverse',
      customFrets: [...frets],
      updatedAt: Date.now(),
    }
    localMutationVersionRef.current += 1
    clearLocalDelete('favorites', nextFav.id)
    setFavorites((prev) => [nextFav, ...prev].slice(0, 30))
    if (authUser && initialSyncDoneRef.current) {
      void upsertRemoteItem(authUser.uid, 'favorites', nextFav).catch((err) => {
        const offline = typeof navigator !== 'undefined' && !navigator.onLine
        setSyncStatus(offline ? 'offline' : 'error')
        setSyncError(err instanceof Error ? err.message : String(err))
      })
    }
  }

  const handleSelectFavorite = (fav: FavoriteChord) => {
    stopPlayback()
    setCustomChordOverride(fav.symbol)
    setVoicingFilter(fav.voicingFilter)
    setPositionLock(fav.positionLock)
    setCapo(fav.capo)
    setTuningId(fav.tuningId)
    setVoicingIndex(fav.voicingIndex)
    setStandaloneCustomFavorite(
      fav.customFrets ? { symbol: fav.symbol, frets: [...fav.customFrets] } : null,
    )
    setViewMode('voicing')
    setShowFretboard(true)

    if (primarySelectedSlotId) {
      setProgression((prev) =>
        prev.map((s) =>
          s.id === primarySelectedSlotId
            ? {
                ...s,
                symbol: fav.symbol,
                roman: fav.tag,
                voicingFilter: fav.voicingFilter,
                voicingIndex: fav.voicingIndex,
                positionLock: fav.positionLock,
                stringSetFilter,
                customFrets: fav.customFrets ? [...fav.customFrets] : undefined,
              }
            : s,
        ),
      )
    }

    void audioEngine.strumChord(
      fav.customFrets
        ? getCustomFretsSoundingMidi(fav.customFrets, fav.tuningId, fav.capo)
        : getSoundingMidiNotes(
            fav.symbol,
            fav.voicingIndex,
            fav.voicingFilter,
            fav.positionLock,
            fav.capo,
            fav.tuningId,
            stringSetFilter,
          ),
    )
  }

  const handleAddFavoriteToProgression = (fav: FavoriteChord) => {
    setShowProgression(true)
    setProgression((prev) => {
      if (prev.length >= MAX_SLOTS) return prev
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: fav.symbol,
          roman: fav.tag,
          beats: 2,
          voicingFilter: fav.voicingFilter,
          voicingIndex: fav.voicingIndex,
          positionLock: fav.positionLock,
          stringSetFilter,
          ...(fav.customFrets ? { customFrets: [...fav.customFrets] } : {}),
        },
      ]
    })
  }

  const handleBatchUpdateSlots = (
    ids: string[],
    patch: Partial<ProgressionSlot>,
  ) => {
    if (ids.length === 0) return
    const idSet = new Set(ids)
    setProgression((prev) =>
      prev.map((s) => (idSet.has(s.id) ? { ...s, ...patch } : s)),
    )
    if (patch.voicingFilter !== undefined) setVoicingFilter(patch.voicingFilter)
    if (patch.positionLock !== undefined) setPositionLock(patch.positionLock)
    if (patch.voicingIndex !== undefined) setVoicingIndex(patch.voicingIndex)
  }

  const handleLoadPreset = (presetId: string) => {
    stopPlayback()
    setSelectedSlotIds([])
    setAnchorSlotId(null)
    const def = PROGRESSION_PRESETS.find((p) => p.id === presetId)
    if (!def) return
    const built = def.build(rootKey, mode)
    const nextSlots: ProgressionSlot[] = built.map((item, i) => ({
      ...item,
      id: `preset-${Date.now()}-${i}`,
    }))
    setProgression(nextSlots)
  }

  const handleInstrumentChange = (nextInst: InstrumentId) => {
    setInstrument(nextInst)
    void audioEngine.setInstrument(nextInst)
  }

  return (
    <div className="min-h-screen bg-[#0b0d12] text-zinc-100">
      {/* Studio Top Bar (only sticky on desktop >=1024px wide AND >=640px tall so portrait & landscape phones scroll freely) */}
      <header data-tour="tour-header" className="z-20 border-b border-white/[0.07] bg-[#0b0d12]/85 pt-[env(safe-area-inset-top)] backdrop-blur-md [@media(min-width:1024px)_and_(min-height:640px)]:sticky [@media(min-width:1024px)_and_(min-height:640px)]:top-0">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-1.5 px-3 pt-3 sm:px-6 sm:pt-2 lg:px-8">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <img
              src="./icon.svg"
              alt="FretDock"
              className="h-7 w-7 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl shadow-[0_0_20px_-4px_rgba(245,158,11,0.7)]"
            />
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-zinc-50">
                  FretDock
                </h1>
                <span className="hidden sm:inline-block rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  {t.phaseBadge}
                </span>
                <span className="inline-block rounded-full border border-violet-400/50 bg-gradient-to-r from-amber-500/20 to-violet-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  {t.proPreviewBadge}
                </span>
              </div>
              <p className="hidden sm:block text-xs text-zinc-400">{t.appTagline}</p>
            </div>

            {/* PRO Workspace Mode Switcher: Studio | YouTube Practice | AI Create */}
            <div className="ml-1 inline-flex flex-wrap items-center rounded-lg border border-white/[0.1] bg-[#12151e] p-0.5">
              <Tooltip
                side="bottom"
                title={lang === 'zh' ? '編曲工作室（吉他自學・寫 Riff）' : 'Studio (Self-Learners & Riff Writing)'}
                desc={
                  lang === 'zh'
                    ? '查把位指型、拖曳圓點改音、直接貼上和弦譜分段循環，邊播伴奏邊編 Riff。'
                    : 'Explore voicings, drag notes to edit chords, paste sectioned charts, and jam riffs over playback.'
                }
              >
                <button
                  type="button"
                  aria-pressed={workspaceTab === 'studio'}
                  onClick={() => {
                    stopArrangementPreview()
                    setWorkspaceTab('studio')
                    try {
                      window.localStorage.setItem(AUDIENCE_TAB_KEY, 'studio')
                    } catch {
                      // ignore
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 sm:h-[34px] sm:min-h-0 sm:px-3 text-xs sm:text-[13px] font-bold transition ${
                    workspaceTab === 'studio'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{t.tabStudio}</span>
                  <span className="hidden xl:inline text-[10px] font-normal opacity-75">
                    {lang === 'zh' ? '指板編曲' : 'Arrange'}
                  </span>
                </button>
              </Tooltip>
              <Tooltip
                side="bottom"
                title={lang === 'zh' ? 'YouTube 練歌（熱音社員・抓歌練團）' : 'YouTube Practice (Band & Song Practice)'}
                desc={
                  lang === 'zh'
                    ? '貼 YouTube 或純和弦譜，慢速 A-B 循環、測 BPM 與即時直／橫向指型預覽。'
                    : 'Slow A-B looping, auto/tap BPM detection, and live chord diagrams.'
                }
              >
                <button
                  type="button"
                  aria-pressed={workspaceTab === 'youtube'}
                  onClick={() => {
                    stopPlayback()
                    stopArrangementPreview()
                    setWorkspaceTab('youtube')
                    try {
                      window.localStorage.setItem(AUDIENCE_TAB_KEY, 'youtube')
                    } catch {
                      // ignore
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 sm:h-[34px] sm:min-h-0 sm:px-3 text-xs sm:text-[13px] font-bold transition ${
                    workspaceTab === 'youtube'
                      ? 'bg-rose-500/25 text-rose-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Youtube className="h-3 w-3 text-rose-400" />
                  <span>{t.tabYoutube}</span>
                  <span className="hidden xl:inline text-[10px] font-normal opacity-75">
                    {lang === 'zh' ? '跟歌練習' : 'Practice'}
                  </span>
                </button>
              </Tooltip>
              <Tooltip
                side="bottom"
                title={lang === 'zh' ? 'AI 創作（不懂樂理・靈感生成）' : 'AI Create (Ideas Without Theory)'}
                desc={
                  lang === 'zh'
                    ? '打一句情緒或風格，AI 生成可彈可聽的和弦進行並白話解釋改編邏輯。'
                    : 'Describe a mood or style to generate a playable guitar progression with plain explanations.'
                }
              >
                <button
                  type="button"
                  aria-pressed={workspaceTab === 'ai-creation'}
                  onClick={() => {
                    stopPlayback()
                    setShowSpotlightTour(false)
                    setWorkspaceTab('ai-creation')
                    try {
                      window.localStorage.setItem(AUDIENCE_TAB_KEY, 'ai-creation')
                    } catch {
                      // ignore
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 sm:h-[34px] sm:min-h-0 sm:px-3 text-xs sm:text-[13px] font-bold transition ${
                    workspaceTab === 'ai-creation'
                      ? 'bg-teal-400/15 text-teal-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-teal-300" />
                  <span>{t.tabAiCreate}</span>
                  <span className="hidden xl:inline text-[10px] font-normal opacity-75">
                    {lang === 'zh' ? '靈感生成' : 'Create'}
                  </span>
                </button>
              </Tooltip>
            </div>
            {workspaceTab !== 'ai-creation' && (
              <button
                type="button"
                onClick={() => setCompactHeader((compact) => !compact)}
                aria-expanded={!compactHeader}
                aria-label={
                  compactHeader
                    ? lang === 'zh' ? '展開工具列' : 'Expand toolbar'
                    : lang === 'zh' ? '收合工具列' : 'Collapse toolbar'
                }
                title={
                  compactHeader
                    ? lang === 'zh' ? '展開次要工具列' : 'Expand secondary toolbar'
                    : lang === 'zh' ? '收合次要工具列' : 'Collapse secondary toolbar'
                }
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-white/[0.08] bg-[#12151e] text-amber-300 transition hover:border-amber-400/50 hover:bg-amber-500/15"
              >
                {compactHeader ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            <Tooltip
              side="bottom"
              title={lang === 'zh' ? '情境分流入口' : 'Workflow Picker'}
              desc={
                lang === 'zh'
                  ? '查看 AI 創作、編曲工作室、YouTube 練歌三種受眾情境並快速切換。'
                  : 'Compare AI Create, Studio, and YouTube Practice workflows.'
              }
            >
              <button
                type="button"
                onClick={() => setShowAudienceModal(true)}
                className="inline-flex h-[34px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 text-xs font-semibold text-zinc-300 transition hover:border-teal-400/40 hover:text-teal-200"
              >
                <Compass className="h-3.5 w-3.5 text-teal-300" />
                <span className="hidden sm:inline">
                  {lang === 'zh' ? '情境分流' : 'Modes'}
                </span>
              </button>
            </Tooltip>

            <Tooltip
              side="bottom"
              title={t.guideTitle}
              desc={
                lang === 'zh'
                  ? '查看快速操作指南與鍵盤快捷鍵（空白鍵播放、方向鍵瀏覽）。'
                  : 'Open quick-start guide and keyboard shortcuts.'
              }
            >
              <button
                type="button"
                onClick={startSpotlightTour}
                className="inline-flex h-[34px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#12151e] px-3 text-xs font-semibold text-zinc-300 transition hover:border-amber-400/40 hover:text-amber-200"
              >
                <HelpCircle className="h-3.5 w-3.5 text-amber-400" />
                {lang === 'zh' ? '快速導覽（說明）' : 'Quick Guide'}
              </button>
            </Tooltip>

            <Tooltip
              side="bottom"
              title={lang === 'zh' ? '切換介面語言' : 'Switch Language'}
              desc={lang === 'zh' ? '在繁體中文與英文介面之間切換。' : 'Toggle between Traditional Chinese and English.'}
            >
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
                className="inline-flex h-[34px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#12151e] px-3 text-xs font-semibold text-zinc-200 transition hover:border-white/20 hover:bg-zinc-800/80"
              >
                <Globe className="h-3.5 w-3.5 text-amber-400" />
                {lang === 'zh' ? '繁中 / EN' : 'EN / 繁中'}
              </button>
            </Tooltip>

            <AuthAccountButton
              lang={lang}
              user={authUser}
              authLoading={authLoading}
              syncStatus={syncStatus}
              syncError={syncError}
              isFirebaseReady={isFirebaseConfigured}
              onSignIn={() => void handleGoogleSignIn()}
              onSignOut={() => void handleGoogleSignOut()}
              onRetrySync={() => {
                if (authUser) void runCloudSync(authUser.uid)
              }}
            />
          </div>
          </div>

          {!compactHeader && workspaceTab !== 'ai-creation' && (
            <div className="mt-2.5 flex w-full flex-col gap-1.5 border-t border-white/[0.06] pt-2 pb-3.5 sm:flex-row sm:flex-wrap sm:items-end sm:gap-2">
            {/* Mobile Row 1: Fav, Sub, Fretboard, Prog, Instrument (dissolves via sm:contents on desktop) */}
            <div className="flex w-full items-center gap-1 sm:contents">
            {/* Compact Mobile toggles for Favorites, Substitutions, Fretboard & Progression */}
            <Tooltip
              side="bottom"
              title={t.favoritesLabel}
              desc={
                lang === 'zh'
                  ? '開啟或隱藏你收藏的常用和弦與把位書籤。'
                  : 'Show or hide your saved favorite chords and voicings.'
              }
            >
              <button
                type="button"
                aria-label={t.favoritesLabel}
                onClick={() => setShowFavorites((prev) => !prev)}
                className={`sm:hidden inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  showFavorites
                    ? 'border-blue-500/80 bg-blue-950/70 text-blue-200'
                    : 'border-blue-500/35 bg-blue-950/30 text-blue-300/85'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${favorites.length > 0 ? 'fill-blue-300 text-blue-300' : 'text-blue-400/70'}`} />
                {favorites.length > 0 && (
                  <span className="rounded bg-blue-400/20 px-1 font-mono text-[9.5px] text-blue-200">
                    {favorites.length}
                  </span>
                )}
              </button>
            </Tooltip>

            <button
              type="button"
              onClick={() => setShowSubstitutions((prev) => !prev)}
              className={`sm:hidden inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                showSubstitutions
                  ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
                  : 'border-rose-400/25 bg-rose-950/30 text-rose-300/75'
              }`}
            >
              {t.compactSub}
            </button>

            <button
              type="button"
              onClick={() => setShowFretboard((prev) => !prev)}
              className={`sm:hidden inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                showFretboard
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : 'border-rose-400/25 bg-rose-950/30 text-rose-300/75'
              }`}
            >
              {lang === 'zh' ? '指板' : 'Neck'}
            </button>

            <button
              type="button"
              onClick={() => setShowProgression((prev) => !prev)}
              className={`sm:hidden inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                showProgression
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/25 bg-rose-950/30 text-rose-300/75'
              }`}
            >
              {t.compactProg}
              {progression.length > 0 && (
                <span className="rounded bg-white/10 px-1 font-mono text-[9.5px]">
                  {progression.length}
                </span>
              )}
            </button>

            {/* Open Full Web Studio link (shown inside Chrome Side Panel) */}
            {IS_CHROME_EXTENSION && (
              <a
                href="https://fretdock.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="sm:hidden inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
              >
                {t.openFullApp}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {/* Desktop Favorites Toggle */}
            <Tooltip
              side="bottom"
              title={t.favoritesLabel}
              desc={
                lang === 'zh'
                  ? '開啟或隱藏你收藏的常用和弦與把位書籤。'
                  : 'Show or hide your saved favorite chords and voicings.'
              }
            >
              <button
                type="button"
                aria-label={t.favoritesLabel}
                onClick={() => setShowFavorites((prev) => !prev)}
                className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  showFavorites
                  ? 'border-blue-500/80 bg-blue-950/70 text-blue-200'
                  : 'border-blue-500/35 bg-blue-950/30 text-blue-300/80 hover:border-blue-400/60 hover:text-blue-100'
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    showFavorites || favorites.length > 0
                      ? 'fill-blue-300 text-blue-300'
                      : 'text-blue-400/70'
                  }`}
                />
                {favorites.length > 0 && (
                  <span className="rounded bg-blue-400/20 px-1 font-mono text-[10px] text-blue-200">
                    {favorites.length}
                  </span>
                )}
              </button>
            </Tooltip>

            {/* Panel Visibility Toggles (shown on >= sm; Side Panel stays focused on Key + Fretboard) */}
            <Tooltip
              side="bottom"
              title={t.toggleSubstitutions}
              desc={
                lang === 'zh'
                  ? '開啟右側代理和弦欄，查看同功能代理、調式互換與副屬推進。'
                  : 'Toggle the right sidebar for chord substitutions, modal interchange & secondary dominants.'
              }
            >
              <button
                type="button"
                onClick={() => setShowSubstitutions((prev) => !prev)}
              className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  showSubstitutions
                    ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
                  : 'border-rose-400/25 bg-rose-950/30 text-rose-300/75 hover:border-rose-400/40 hover:text-rose-200'
                }`}
              >
                {showSubstitutions ? (
                  <Eye className="h-3.5 w-3.5 text-violet-300" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-rose-300/75" />
                )}
                {lang === 'zh' ? '代理和弦' : 'Subs'}
              </button>
            </Tooltip>

            <Tooltip
              side="bottom"
              title={t.toggleFretboard}
              desc={
                lang === 'zh'
                  ? '顯示或隱藏互動吉他指板（含指型、音階與反查和弦）。'
                  : 'Show or hide the interactive guitar fretboard.'
              }
            >
              <button
                type="button"
                onClick={() => setShowFretboard((prev) => !prev)}
              className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  showFretboard
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : 'border-rose-400/25 bg-rose-950/30 text-rose-300/75 hover:border-rose-400/40 hover:text-rose-200'
                }`}
              >
                {showFretboard ? (
                  <Eye className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-rose-300/75" />
                )}
                {lang === 'zh' ? '吉他指板' : 'Neck'}
              </button>
            </Tooltip>

            <Tooltip
              side="bottom"
              title={t.toggleProgression}
              desc={
                lang === 'zh'
                  ? '顯示或隱藏底部浮動編曲草稿條，編排進行、伴奏與匯出 MIDI。'
                  : 'Show or hide the floating progression scratchpad bar.'
              }
            >
              <button
                type="button"
                onClick={() => setShowProgression((prev) => !prev)}
              className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  showProgression
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/25 bg-rose-950/30 text-rose-300/75 hover:border-rose-400/40 hover:text-rose-200'
                }`}
              >
                {showProgression ? (
                  <Eye className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-rose-300/75" />
                )}
                {lang === 'zh' ? '進行草稿條' : 'Bar'}
                {progression.length > 0 && (
                  <span className="rounded bg-white/10 px-1 font-mono text-[10px]">
                    {progression.length}
                  </span>
                )}
              </button>
            </Tooltip>

            <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-white/[0.08] bg-[#12151e] px-2 py-1.5 text-xs sm:flex-none sm:gap-1.5 sm:px-2.5">
              <Radio
                className={`h-3.5 w-3.5 shrink-0 ${
                  audioStatus === 'ready'
                    ? 'text-emerald-400'
                    : audioStatus === 'loading'
                      ? 'animate-pulse text-amber-400'
                      : 'text-zinc-500'
                }`}
              />
              <label htmlFor="instrument-select" className="sr-only">
                {t.instrument}
              </label>
              <select
                id="instrument-select"
                value={instrument}
                onChange={(e) => handleInstrumentChange(e.target.value as InstrumentId)}
                className="w-full min-w-0 truncate bg-transparent text-[11px] font-medium text-zinc-200 focus:outline-none sm:w-auto sm:text-xs"
              >
                <option value="acoustic_guitar_steel" className="bg-[#12151e]">
                  {t.steelGuitar}
                </option>
                <option value="acoustic_guitar_nylon" className="bg-[#12151e]">
                  {t.nylonGuitar}
                </option>
                <option value="electric_piano_1" className="bg-[#12151e]">
                  {t.electricPiano}
                </option>
                <option value="electric_guitar_jazz" className="bg-[#12151e]">
                  {t.jazzGuitar}
                </option>
                <option value="electric_guitar_clean" className="bg-[#12151e]">
                  {t.cleanGuitar}
                </option>
                <option value="overdriven_guitar" className="bg-[#12151e]">
                  {t.overdrivenGuitar}
                </option>
                <option value="distortion_guitar" className="bg-[#12151e]">
                  {t.distortionGuitar}
                </option>
                <option value="electric_guitar_muted" className="bg-[#12151e]">
                  {t.mutedGuitar}
                </option>
                <option value="acoustic_grand_piano" className="bg-[#12151e]">
                  {t.grandPiano}
                </option>
                <option value="pad_2_warm" className="bg-[#12151e]">
                  {t.warmPad}
                </option>
              </select>
              {audioStatus === 'loading' && (
                <span className="text-[10px] text-amber-300">{t.loadingAudio}</span>
              )}
              {audioStatus === 'fallback' && (
                <span className="text-[10px] text-zinc-400">{t.audioFallback}</span>
              )}
            </div>
            </div>

            {/* Mobile Row 2: AI Coach, Circle of Fifths, Ear Trainer, Metronome & Mute */}
            <div className="flex w-full items-center gap-1 overflow-x-auto sm:contents">

            {!IS_CHROME_EXTENSION && (
              <a
                href={CHROME_EXTENSION_URL}
                target="_blank"
                rel="noopener noreferrer"
                title={t.chromeExtensionTitle}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-200 transition hover:border-sky-400/60 hover:bg-sky-500/20"
              >
                <Puzzle className="h-3.5 w-3.5 text-sky-300" />
                {t.chromeExtension}
              </a>
            )}

            <Tooltip
              side="bottom"
              title={lang === 'zh' ? 'AI 編曲教練 & 風格改編' : 'AI Harmony Coach'}
              desc={
                lang === 'zh'
                  ? '用 AI 改編草稿條風格（City Pop / Neo-Soul / Jazz）、解析樂理並自動鎖定 Voice Leading 把位。'
                  : 'Reharmonize your progression by style, get theory breakdowns & auto-lock Voice Leading.'
              }
            >
              <button
                type="button"
                data-tour="tour-ai-tools"
                onClick={() => setShowAiCoach(true)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 transition hover:border-amber-300/70 hover:bg-amber-500/25 sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>{lang === 'zh' ? 'AI 教練' : 'AI'}</span>
              </button>
            </Tooltip>

            <Tooltip
              side="bottom"
              title={t.circleTitle}
              desc={
                lang === 'zh'
                  ? '視覺化五度圈，快速轉調、檢視關係大小調與鄰近借用調性。'
                  : 'Interactive Circle of Fifths for quick transposition and related keys.'
              }
            >
              <button
                type="button"
                aria-label={t.circleTitle}
                onClick={() => {
                  setShowEarTrainer(false)
                  setShowCircleOfFifths(true)
                }}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#12151e] p-1.5 text-zinc-300 transition hover:border-cyan-300/40 hover:text-cyan-100"
              >
                <Circle className="h-4 w-4 text-cyan-300" />
              </button>
            </Tooltip>

            <Tooltip
              side="bottom"
              title={t.earTitle}
              desc={
                lang === 'zh'
                  ? '盲聽猜級數與和弦進行，訓練抓歌聽力。'
                  : 'Train your ear to recognize chord degrees and progressions.'
              }
            >
              <button
                type="button"
                aria-label={t.earTitle}
                onClick={() => {
                  setShowCircleOfFifths(false)
                  setShowEarTrainer(true)
                }}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#12151e] p-1.5 text-zinc-300 transition hover:border-violet-300/40 hover:text-violet-100"
              >
                <Headphones className="h-4 w-4 text-violet-300" />
              </button>
            </Tooltip>

            {/* Standalone Metronome (practice with click without playing progression) */}
            <div className="ml-auto flex shrink-0 items-end gap-1 sm:flex-wrap sm:gap-2">
            <div className="inline-flex flex-wrap items-end gap-1">
              <Tooltip
                side="bottom"
                title={lang === 'zh' ? '獨立節拍器' : 'Standalone Metronome'}
                desc={
                  lang === 'zh'
                    ? '不用播放和弦草稿條也能單獨開節拍器練琴。'
                    : 'Practice with a steady click without playing chords.'
                }
              >
                <button
                  type="button"
                  aria-label={lang === 'zh' ? '獨立節拍器' : 'Standalone Metronome'}
                  onClick={() => {
                    if (isPlaying) stopPlayback()
                    setStandaloneMetronome((v) => !v)
                  }}
                  aria-pressed={standaloneMetronome}
                  className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border p-1.5 transition ${
                    standaloneMetronome
                      ? 'border-cyan-400/70 bg-cyan-950/60 text-cyan-200'
                      : 'border-cyan-400/70 bg-cyan-950/60 text-cyan-200 hover:border-cyan-300'
                  }`}
                >
                  <Timer className="h-4 w-4 text-cyan-300" />
                  {standaloneMetronome && (
                    <span
                      className={`h-2 w-2 rounded-full transition ${
                        standaloneBeat === 0
                          ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                          : 'bg-emerald-400'
                      }`}
                    />
                  )}
                </button>
              </Tooltip>

              {standaloneMetronome && (
                <div className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-950/30 px-1.5 py-1 font-mono text-[10.5px] text-zinc-300">
                  <button
                    type="button"
                    onClick={() => setBpm((b) => Math.max(40, b - 5))}
                    className="rounded px-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                    aria-label="-5 BPM"
                  >
                    -
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bpmDraft}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '')
                      setBpmDraft(digits)
                      const num = Number(digits)
                      if (digits && num >= 20 && num <= 300) {
                        setBpm(num)
                      }
                    }}
                    onBlur={() => {
                      const num = Number(bpmDraft.trim())
                      if (!bpmDraft.trim() || !Number.isFinite(num) || num <= 0) {
                        setBpmDraft(String(bpm))
                        return
                      }
                      const clamped = Math.max(20, Math.min(300, Math.round(num)))
                      setBpm(clamped)
                      setBpmDraft(String(clamped))
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        ;(e.target as HTMLInputElement).blur()
                      }
                    }}
                    aria-label="Metronome BPM"
                    className="w-11 rounded border border-emerald-400/35 bg-[#0b0d12] px-1 py-0.5 text-center font-mono text-[11px] font-bold text-emerald-200 focus:border-emerald-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setBpm((b) => Math.min(240, b + 5))}
                    className="rounded px-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                    aria-label="+5 BPM"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMetronomeAccent((a) => (a === 4 ? 3 : a === 3 ? 1 : 4))
                    }
                    className="rounded border border-white/10 px-1 py-0.5 text-[9.5px] text-zinc-300 hover:border-emerald-400/50"
                    title={lang === 'zh' ? '切換強拍（4拍 / 3拍 / 無強拍）' : 'Cycle accent (4/3/1)'}
                  >
                    {metronomeAccent === 1 ? '1' : `${metronomeAccent}/4`}
                  </button>
                </div>
              )}
            </div>

            {/* Global Mute Toggle (silences chord clicks, fretboard, playback & click) */}
            <Tooltip
              side="bottom"
              title={lang === 'zh' ? '全域靜音' : 'Global Mute'}
              desc={
                lang === 'zh'
                  ? '開啟後點選和弦、查看指板或播放都不會發出聲音，適合邊聽歌邊查指型。'
                  : 'Silence all chord clicks, fretboard previews, and playback while listening to music.'
              }
            >
              <button
                type="button"
                aria-label={globalMuted ? (lang === 'zh' ? '已靜音（點擊取消靜音）' : 'Muted (click to unmute)') : (lang === 'zh' ? '全域靜音' : 'Global Mute')}
                onClick={() => setGlobalMuted((m) => !m)}
                aria-pressed={globalMuted}
                className={`inline-flex shrink-0 items-center justify-center rounded-lg border p-1.5 transition ${
                  globalMuted
                    ? 'border-rose-400/65 bg-rose-950/50 text-rose-200'
                    : 'border-rose-400/65 bg-rose-950/50 text-rose-200 hover:border-rose-300'
                }`}
              >
                {globalMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-300" />
                ) : (
                  <Volume2 className="h-4 w-4 text-rose-300" />
                )}
              </button>
            </Tooltip>

            </div>
            </div>

            </div>
          )}
        </div>
      </header>

      {/* Main Studio Workspace (or YouTube Practice PRO Tab — kept mounted once opened to preserve video timestamp) */}
      <main className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6 lg:px-8">
        {hasMountedYoutube && (
          <div className={workspaceTab === 'youtube' ? 'block' : 'hidden'}>
            <YouTubePractice
              lang={lang}
              isActive={workspaceTab === 'youtube'}
              capo={capo}
              tuningId={tuningId}
              preferFlats={preferFlats}
              savedLoops={youtubeLoops}
              onSaveLoop={handleSaveYoutubeLoop}
              onDeleteLoop={handleDeleteYoutubeLoop}
              studioIsPlaying={isPlaying}
              studioPlayingIndex={playingIndex}
              studioPlayingSymbol={
                playingIndex !== null ? progression[playingIndex]?.symbol ?? null : null
              }
              onToggleStudioPlay={() => setIsPlaying((p) => !p)}
              onAuditionChord={(sym) => {
                void audioEngine.strumChord(getSoundingMidiNotes(sym, 0))
                setSelectedSlotIds([])
                setStandaloneCustomFavorite(null)
                const symRoot = getChordInfo(sym).root
                const matchedIdx = diatonicChords.findIndex(
                  (dc) => dc.symbol === sym || dc.root === symRoot,
                )
                if (matchedIdx >= 0) {
                  setSelectedDegreeIndex(matchedIdx)
                  setCustomChordOverride(
                    diatonicChords[matchedIdx].symbol === sym ? null : sym,
                  )
                } else {
                  setCustomChordOverride(sym)
                }
                setVoicingIndex(0)
              }}
              onAppendChordsToStudio={(chords) =>
                handleAddChordsBatchToProgression(chords)
              }
              onImportToStudio={(chords, importedBpm, autoPlay = false) => {
                stopPlayback()
                setBpm(importedBpm)
                const detected = detectKeyFromChords(chords.map((c) => c.symbol))
                const nextRootKey = detected?.rootKey ?? rootKey
                const nextMode = detected?.mode ?? mode
                if (detected) {
                  setRootKey(nextRootKey)
                  setMode(nextMode)
                  setCustomChordOverride(null)
                }
                const keyDiatonic = getDiatonicChords(nextRootKey, nextMode, complexity)
                const nextSlots: ProgressionSlot[] = chords
                  .slice(0, MAX_SLOTS)
                  .map((item, i) => {
                    const itemRoot = getChordInfo(item.symbol).root
                    const matched = keyDiatonic.find(
                      (dc) =>
                        dc.symbol === item.symbol ||
                        (dc.root === itemRoot &&
                          getChordInfo(dc.symbol).quality ===
                            getChordInfo(item.symbol).quality),
                    )
                    return {
                      id: `yt-${Date.now()}-${i}`,
                      symbol: item.symbol,
                      roman: matched?.roman,
                      beats: Math.max(1, Math.min(12, Math.round(item.beats))),
                      voicingFilter: 'all',
                      voicingIndex: 0,
                      positionLock: 'free',
                      ...(item.section ? { section: item.section } : {}),
                    }
                  })
                pushUndoSnapshot()
                setSectionA(nextSlots)
                setActiveSection('A')
                setShowProgression(true)
                if (autoPlay && nextSlots.length > 0) {
                  setTimeout(() => setIsPlaying(true), 60)
                }
              }}
              onSaveChordDraft={(draftName, chords, importedBpm) => {
                stopPlayback()
                const detected = detectKeyFromChords(chords.map((c) => c.symbol))
                const nextRootKey = detected?.rootKey ?? rootKey
                const nextMode = detected?.mode ?? mode
                setRootKey(nextRootKey)
                setMode(nextMode)
                setBpm(importedBpm)
                setCustomChordOverride(null)
                const keyDiatonic = getDiatonicChords(nextRootKey, nextMode, complexity)
                const nextSlots: ProgressionSlot[] = chords
                  .slice(0, MAX_SLOTS)
                  .map((item, i) => {
                    const itemRoot = getChordInfo(item.symbol).root
                    const matched = keyDiatonic.find(
                      (dc) =>
                        dc.symbol === item.symbol ||
                        (dc.root === itemRoot &&
                          getChordInfo(dc.symbol).quality ===
                            getChordInfo(item.symbol).quality),
                    )
                    return {
                      id: `yt-draft-${Date.now()}-${i}`,
                      symbol: item.symbol,
                      roman: matched?.roman,
                      beats: Math.max(1, Math.min(12, Math.round(item.beats))),
                      voicingFilter: 'all',
                      voicingIndex: 0,
                      positionLock: 'free',
                      ...(item.section ? { section: item.section } : {}),
                    }
                  })
                pushUndoSnapshot()
                setSectionA(nextSlots)
                setActiveSection('A')
                setShowProgression(true)

                const nextDraft: SavedDraft = {
                  id: `draft-${Date.now()}`,
                  name: draftName,
                  rootKey: nextRootKey,
                  mode: nextMode,
                  bpm: importedBpm,
                  timeSignature,
                  metronomeAccent,
                  rhythmId,
                  capo,
                  tuningId,
                  slots: nextSlots.map(normalizeSlot),
                  slotsB: [],
                  updatedAt: Date.now(),
                }
                localMutationVersionRef.current += 1
                clearLocalDelete('drafts', nextDraft.id)
                setSavedDrafts((prev) => [nextDraft, ...prev].slice(0, 20))
                if (authUser && initialSyncDoneRef.current) {
                  void upsertRemoteItem(authUser.uid, 'drafts', nextDraft).catch(
                    (err) => {
                      const offline =
                        typeof navigator !== 'undefined' && !navigator.onLine
                      setSyncStatus(offline ? 'offline' : 'error')
                      setSyncError(
                        err instanceof Error ? err.message : String(err),
                      )
                    },
                  )
                }
                return { rootKey: nextRootKey, mode: nextMode }
              }}
            />
          </div>
        )}
        {hasMountedAiCreation && (
          <div className={workspaceTab === 'ai-creation' ? 'block' : 'hidden'}>
            <AiArrangementPage
              lang={lang}
              tuningId={tuningId}
              isSignedIn={Boolean(authUser)}
              isFirebaseReady={isFirebaseConfigured}
              isPreviewing={isArrangementPreviewing}
              getAuthToken={() => getCurrentUserIdToken()}
              onRequestGoogleSignIn={() => void handleGoogleSignIn()}
              onApplyArrangement={handleApplyAiArrangement}
              onPreviewArrangement={handleArrangementPreview}
              onOpenPracticeSheet={handlePrintAiArrangement}
              onExportMidi={handleExportAiMidi}
            />
          </div>
        )}
        <div
          className={
            workspaceTab === 'studio' || workspaceTab === 'youtube'
              ? `flex flex-col gap-3 xl:flex-row xl:items-start${workspaceTab === 'youtube' ? ' mt-3' : ''}`
              : 'hidden'
          }
        >
          {/* Left / Main Stage */}
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {showKeyExplorer ? (
              <div className="relative">
                <KeyExplorer
                  lang={lang}
                  rootKey={rootKey}
                  mode={mode}
                  complexity={complexity}
                  diatonicChords={diatonicChords}
                  selectedDegreeIndex={selectedDegreeIndex}
                  activeChordSymbol={activeSoundingChord}
                  kbNavRow={kbNavRow}
                  kbNavVisible={kbNavVisible}
                  searchInputRef={searchInputRef}
                  onSelectRoot={(rk) => {
                    setKbNavRow('root')
                    setKbNavVisible(false)
                    handleSelectRoot(rk)
                  }}
                  onSelectMode={handleSelectMode}
                  onSelectComplexity={handleSelectComplexity}
                  onSwitchRelative={handleSwitchRelative}
                  onSwitchParallel={handleSwitchParallel}
                  onSelectDiatonicChord={(chord) => {
                    setKbNavRow('diatonic')
                    setKbNavVisible(false)
                    handleSelectDiatonicChord(chord)
                  }}
                  onSelectExtension={(sym) => {
                    const isAlt = selectedDiatonic.alteredExtensions.some(
                      (ext) => ext.symbol === sym,
                    )
                    setKbNavRow(isAlt ? 'alteredExt' : 'diatonicExt')
                    setKbNavVisible(false)
                    handleSelectExtension(sym)
                  }}
                  onSelectQuickChord={handleSelectQuickChord}
                  onAddChordToProgression={handleAddToProgression}
                />
                <button
                  type="button"
                  onClick={() => setShowKeyExplorer(false)}
                  title={
                    lang === 'zh'
                      ? '收合選調區，讓指板與下方草稿條同屏顯示'
                      : 'Collapse Key Explorer to focus on Fretboard + Progression Bar'
                  }
                  className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0b0d12]/90 px-2 py-0.5 text-[10.5px] font-medium text-zinc-400 transition hover:border-amber-400/40 hover:text-amber-200"
                >
                  <ChevronUp className="h-3 w-3" />
                  {lang === 'zh' ? '收合選調區' : 'Collapse Key'}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#12151e] px-3 py-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-amber-300">
                    {rootKey}{' '}
                    {lang === 'zh'
                      ? mode === 'major'
                        ? '大調'
                        : mode === 'minor'
                          ? '小調'
                          : '和聲小調'
                      : mode === 'major'
                        ? 'Major'
                        : mode === 'minor'
                          ? 'Minor'
                          : 'Harmonic Minor'}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    {workspaceTab === 'youtube'
                      ? lang === 'zh'
                        ? '已同步工作室完整指板（可點按、拖曳改音、改草稿條和弦；點擊右側可展開延伸和弦）'
                        : 'Full Studio Fretboard synced (tap, drag-edit, edit progression; expand for extensions)'
                      : lang === 'zh'
                        ? '專注模式：指板＋分段草稿條同屏（播放時可直接點按指板彈 Riff）'
                        : 'Focus view: Fretboard + Progression Bar (play riffs on fretboard during playback)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKeyExplorer(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <ChevronDown className="h-3 w-3" />
                  {lang === 'zh' ? '展開選調與延伸和弦' : 'Show Key & Extensions'}
                </button>
              </div>
            )}

            {showFavorites && (
              <FavoritesPanel
                lang={lang}
                favorites={favorites}
                activeFavoriteId={matchingFavorite?.id ?? null}
                onSelectFavorite={handleSelectFavorite}
                onAddFavoriteToProgression={handleAddFavoriteToProgression}
                onRemoveFavorite={handleRemoveFavoriteById}
                onClose={() => setShowFavorites(false)}
              />
            )}

            {showFretboard && (
              <Fretboard
                lang={lang}
                tourStep={showSpotlightTour ? spotlightTourStep : null}
                rootKey={rootKey}
                soundingChordSymbol={activeSoundingChord}
                shapeChordSymbol={activeShapeChord}
                shapeChordNotes={shapeChordInfo.notes}
                shapeChordChromas={shapeChordInfo.chromas}
                shapeChordDegreeLabels={shapeChordInfo.degreeLabels}
                diatonicChords={diatonicChords}
                soundingScaleChromas={soundingScaleInfo.chromas}
                shapeScaleChromas={shapeScaleChromas}
                shapeScaleNotes={soundingScaleInfo.notes}
                preferFlats={preferFlats}
                capo={capo}
                capoSuggestions={capoSuggestions}
                tuningId={tuningId}
                voicings={voicings}
                voicingIndex={safeVoicingIndex}
                hasExactMatchInPosition={hasExactMatchInPosition}
                viewMode={viewMode}
                voicingFilter={voicingFilter}
                stringSetFilter={stringSetFilter}
                positionLock={positionLock}
                labelMode={labelMode}
                showScaleOverlay={showScaleOverlay}
                onChangeCapo={handleChangeCapo}
                onChangeTuning={(nextTuning) => {
                  setTuningId(nextTuning)
                  setVoicingIndex(0)
                }}
                onChangeViewMode={setViewMode}
                onChangeVoicingFilter={handleChangeVoicingFilter}
                onChangeStringSet={handleChangeStringSet}
                onChangePositionLock={handleChangePositionLock}
                onChangeLabelMode={setLabelMode}
                onToggleScaleOverlay={() => setShowScaleOverlay((s) => !s)}
                onChangeVoicingIndex={handleChangeVoicingIndex}
                onSwitchToSevenths={handleSwitchToSevenths}
                isFavorited={matchingFavorite !== null}
                onToggleFavorite={handleToggleFavorite}
                onToggleMajorMinor={handleToggleMajorMinor}
                onAddChord={(sym, rom, customFrets) =>
                  handleAddToProgression(sym, rom, undefined, customFrets)
                }
                isReverseFavorited={isReverseFavorited}
                onToggleReverseFavorite={handleToggleReverseFavorite}
                onStrum={() =>
                  void audioEngine.strumChord(
                    effectiveCustomFrets
                      ? getCustomFretsSoundingMidi(
                          effectiveCustomFrets,
                          tuningId,
                          capo,
                        )
                      : getSoundingMidiNotes(activeSoundingChord, safeVoicingIndex),
                  )
                }
                onArpeggio={() =>
                  void audioEngine.strumChord(
                    effectiveCustomFrets
                      ? getCustomFretsSoundingMidi(
                          effectiveCustomFrets,
                          tuningId,
                          capo,
                        )
                      : getSoundingMidiNotes(activeSoundingChord, safeVoicingIndex),
                    { arpeggio: true },
                  )
                }
                onStrumMidiNotes={(midis) => void audioEngine.strumChord(midis)}
                onArpeggioMidiNotes={(midis) =>
                  void audioEngine.strumChord(midis, { arpeggio: true })
                }
                onPlayNote={(soundingMidi) => void audioEngine.playNote(soundingMidi)}
                onStartInteractiveNote={(soundingMidi) => audioEngine.startInteractiveNote(soundingMidi)}
                canDragEditVoicing={true}
                selectedSlotId={primarySelectedSlotId}
                customVoicing={activeCustomVoicing}
                onDragEditVoicing={handleDragEditVoicing}
                onRenameCustomVoicing={handleRenameCustomVoicing}
                onResetCustomVoicing={handleResetCustomVoicing}
                onDragEditActiveChange={(active) => {
                  isDraggingFretboardRef.current = active
                }}
              />
            )}
          </div>

          {/* Right Docked Sidebar: Substitutions Drawer (doesn't push Fretboard down on wide screens) */}
          {showSubstitutions && (
            <div data-tour="tour-substitutions" className="w-full shrink-0 xl:w-[340px] 2xl:w-[370px]">
              <SubstitutionDrawer
                lang={lang}
                targetRoman={selectedDiatonic.roman}
                targetSymbol={selectedDiatonic.symbol}
                substitutions={substitutions}
                borrowedPalette={borrowedPalette}
                activeChordSymbol={activeSoundingChord}
                onSelectSubstitution={handleSelectSubstitution}
                onAddToProgression={handleAddToProgression}
                onClose={() => setShowSubstitutions(false)}
              />
            </div>
          )}
        </div>

        {/* Shared Bottom Progression Bar (sticky at bottom on desktop >=1024x640, inline on portrait & landscape phones) */}
        {showProgression && workspaceTab !== 'ai-creation' && (
          <div data-tour="tour-progression" className="mt-3 [@media(min-width:1024px)_and_(min-height:640px)]:sticky [@media(min-width:1024px)_and_(min-height:640px)]:bottom-2 [@media(min-width:1024px)_and_(min-height:640px)]:z-30">
            <ProgressionBar
              lang={lang}
              activeSection={activeSection}
              sectionACount={sectionA.length}
              sectionBCount={sectionB.length}
              playChainAB={playChainAB}
              stepRecActive={stepRecActive}
              loopSelectionActive={loopSelectionActive}
              slots={progression}
              savedDrafts={savedDrafts}
              selectedSlotIds={selectedSlotIds}
              playingIndex={playingIndex}
              isPlaying={isPlaying}
              mutePlayback={mutePlayback}
              onToggleMutePlayback={() => setMutePlayback((m) => !m)}
              bpm={bpm}
              timeSignature={timeSignature}
              rhythmId={rhythmId}
              drumStyle={drumStyle}
              bassStyle={bassStyle}
              metronomeEnabled={metronomeEnabled}
              metronomeAccent={metronomeAccent}
              sustainScale={sustainScale}
              kbFocused={kbNavVisible && kbNavRow === 'progression'}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={() => {
                stopPlayback()
                handleUndo()
              }}
              onRedo={() => {
                stopPlayback()
                handleRedo()
              }}
              onChangeSection={(sec) => {
                stopPlayback()
                setActiveSection(sec)
                setSelectedSlotIds([])
                setAnchorSlotId(null)
                setLoopSelectionActive(false)
              }}
              onTogglePlayChainAB={() => {
                setLoopSelectionActive(false)
                setPlayChainAB((p) => !p)
              }}
              onToggleStepRec={() => {
                setSelectedSlotIds([])
                setAnchorSlotId(null)
                setStepRecActive((p) => !p)
              }}
              onToggleLoopSelection={() => {
                setPlayChainAB(false)
                setLoopSelectionActive((p) => !p)
              }}
              onToggleMetronome={() => setMetronomeEnabled((m) => !m)}
              onChangeMetronomeAccent={setMetronomeAccent}
              onChangeTimeSignature={(nextTs) => {
                setTimeSignature(nextTs)
                setMetronomeAccent(nextTs === '4/4' ? 4 : 3)
              }}
              onChangeDrumStyle={setDrumStyle}
              onChangeBassStyle={setBassStyle}
              onChangeSustainScale={setSustainScale}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onChangeBpm={setBpm}
              onChangeRhythm={setRhythmId}
              onSelectSlot={(slot, idx, { shiftKey, metaOrCtrlKey }) => {
                stopPlayback()

                // Shift+Click: select contiguous range from anchor to clicked slot
                if (shiftKey) {
                  const anchorId = anchorSlotId ?? selectedSlotIds[0]
                  const anchorIdx = anchorId
                    ? progression.findIndex((s) => s.id === anchorId)
                    : -1
                  if (anchorIdx >= 0) {
                    const start = Math.min(anchorIdx, idx)
                    const end = Math.max(anchorIdx, idx)
                    const rangeIds = progression
                      .slice(start, end + 1)
                      .map((s) => s.id)
                    setSelectedSlotIds(rangeIds)
                    return
                  }
                }

                // Cmd/Ctrl+Click: toggle individual slot in multi-selection
                if (metaOrCtrlKey) {
                  setAnchorSlotId(slot.id)
                  setSelectedSlotIds((prev) =>
                    prev.includes(slot.id)
                      ? prev.filter((id) => id !== slot.id)
                      : [...prev, slot.id],
                  )
                  return
                }

                // Normal click: toggle single selection
                if (selectedSlotIds.length === 1 && selectedSlotIds[0] === slot.id) {
                  deselectProgressionSlots()
                  return
                }

                setKbNavRow('progression')
                setKbNavVisible(true)
                focusProgressionSlot(slot)
              }}
              onDeselectSlot={deselectProgressionSlots}
              onUpdateSlot={handleUpdateSlot}
              onBatchUpdateSlots={handleBatchUpdateSlots}
              onStepSlotVoicing={handleStepSlotVoicing}
              onMoveSlot={handleMoveSlot}
              onRemoveSlot={(id) => {
                stopPlayback()
                setSelectedSlotIds((prev) => prev.filter((sid) => sid !== id))
                if (anchorSlotId === id) setAnchorSlotId(null)
                setProgression((prev) => prev.filter((s) => s.id !== id))
              }}
              onClear={() => {
                stopPlayback()
                setSelectedSlotIds([])
                setAnchorSlotId(null)
                setProgression([])
              }}
              onLoadPreset={handleLoadPreset}
              onSaveDraft={handleSaveDraft}
              onLoadDraft={handleLoadDraft}
              onDeleteDraft={handleDeleteDraft}
              onCopyChordSheet={handleCopyChordSheet}
              onExportMidi={handleExportMidi}
              onAutoVoiceLead={handleAutoVoiceLead}
              onShare={handleShare}
              onPrintChordSheet={handlePrintChordSheet}
              onDropChord={handleAddToProgression}
              onDropChordsBatch={handleAddChordsBatchToProgression}
              onPasteChordSheet={handlePasteChordSheetInStudio}
              onSelectSectionSlots={handleSelectSectionSlots}
              onLoopSectionSlots={handleLoopSectionSlots}
              onReorderSlots={handleReorderProgression}
              onOpenAiCoach={() => setShowAiCoach(true)}
            />
          </div>
        )}
      </main>

      {/* Ultra-slim studio footer (desktop only, keeps narrow Side Panel 1-screen) */}
      <footer className="hidden sm:flex mx-auto max-w-[1600px] items-center justify-between px-6 pb-4 pt-1 text-[11px] text-zinc-500 lg:px-8">
        <span>FretDock · SideQuest Forge</span>
        <div className="flex items-center gap-3">
          {!IS_CHROME_EXTENSION && (
            <>
              <a
                href={CHROME_EXTENSION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-300/90 transition hover:text-sky-200"
              >
                <Puzzle className="h-3 w-3" />
                {t.chromeExtension}
              </a>
              <span className="text-zinc-700">·</span>
            </>
          )}
          <a
            href="./privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-zinc-300"
          >
            {lang === 'zh' ? '隱私權政策' : 'Privacy Policy'}
          </a>
          <span className="text-zinc-700">·</span>
          <a
            href="mailto:sidequestforge.app@gmail.com"
            className="transition hover:text-zinc-300"
          >
            {lang === 'zh' ? '聯絡我們' : 'Contact'}
          </a>
        </div>
      </footer>

      {showAudienceModal && (
        <AudienceWelcomeModal
          lang={lang}
          currentTab={workspaceTab}
          onSelectTab={(nextTab) => {
            stopPlayback()
            stopArrangementPreview()
            setWorkspaceTab(nextTab)
            setShowAudienceModal(false)
            try {
              window.localStorage.setItem(AUDIENCE_ONBOARDED_KEY, '1')
              window.localStorage.setItem(AUDIENCE_TAB_KEY, nextTab)
            } catch {
              // ignore
            }
          }}
          onClose={() => {
            setShowAudienceModal(false)
            try {
              window.localStorage.setItem(AUDIENCE_ONBOARDED_KEY, '1')
            } catch {
              // ignore
            }
          }}
        />
      )}

      {showGuide && (
        <GuideModal
          lang={lang}
          onClose={() => setShowGuide(false)}
          onStartTour={startSpotlightTour}
        />
      )}

      {showSpotlightTour && (
        <SpotlightTour
          lang={lang}
          mode={workspaceTab}
          step={spotlightTourStep}
          onStepChange={handleSpotlightStepChange}
          onSwitchToYoutubeTour={switchToYoutubeSpotlightTour}
          onSwitchToAiTour={switchToAiSpotlightTour}
          onClose={() => setShowSpotlightTour(false)}
          onOpenGuide={() => setShowGuide(true)}
        />
      )}

      {showAiCoach && (
        <AiCoachModal
          lang={lang}
          rootKey={rootKey}
          mode={mode}
          tuningId={tuningId}
          slots={progression}
          isSignedIn={Boolean(authUser)}
          isFirebaseReady={isFirebaseConfigured}
          onRequestGoogleSignIn={() => void handleGoogleSignIn()}
          getAuthToken={() => getCurrentUserIdToken()}
          onClose={() => setShowAiCoach(false)}
          onAuditionChord={(sym) =>
            void audioEngine.strumChord(getSoundingMidiNotes(sym, 0))
          }
          onLoadStarterProgression={() => {
            const starterIndices = [0, 5, 3, 4]
            const starterSlots: ProgressionSlot[] = starterIndices
              .map((idx, i) => {
                const chord = diatonicChords[idx]
                if (!chord) return null
                return {
                  id: `starter-${Date.now()}-${i}`,
                  symbol: chord.symbol,
                  roman: chord.roman,
                  beats: getDefaultBeatsForTimeSig(timeSignature),
                  voicingFilter: 'all' as VoicingFilter,
                  voicingIndex: 0,
                  positionLock: 'free' as PositionLockPreset,
                }
              })
              .filter((s): s is NonNullable<typeof s> => s !== null)
            setProgression(starterSlots)
            setShowProgression(true)
          }}
          onApplyChords={(aiChords, autoPlay) => {
            stopPlayback()
            const nextSlots: ProgressionSlot[] = aiChords
              .slice(0, MAX_SLOTS)
              .map((c, i) => ({
                id: `ai-${Date.now()}-${i}`,
                symbol: c.symbol,
                beats: c.beats,
                voicingFilter: 'all',
                voicingIndex: c.recommendedVoicingIndex ?? 0,
                positionLock: 'free',
              }))
            setProgression(nextSlots)
            setShowProgression(true)
            setWorkspaceTab('studio')
            if (autoPlay && nextSlots.length > 0) {
              setTimeout(() => setIsPlaying(true), 60)
            }
          }}
          onRestoreSlots={(originalSlots, autoPlay) => {
            stopPlayback()
            setProgression(originalSlots.map((s) => ({ ...s })))
            setShowProgression(true)
            if (autoPlay && originalSlots.length > 0) {
              setTimeout(() => setIsPlaying(true), 60)
            }
          }}
        />
      )}

      {showCircleOfFifths && (
        <CircleOfFifthsModal
          lang={lang}
          rootKey={rootKey}
          mode={mode}
          onClose={() => setShowCircleOfFifths(false)}
          onSelectKey={(nextRoot, nextMode) => {
            handleSelectRoot(nextRoot)
            handleSelectMode(nextMode)
            setSelectedDegreeIndex(0)
          }}
          onAuditionChord={(symbol) =>
            void audioEngine.strumChord(getSoundingMidiNotes(symbol, 0))
          }
        />
      )}

      {showEarTrainer && (
        <EarTrainerModal
          lang={lang}
          rootKey={rootKey}
          onClose={() => setShowEarTrainer(false)}
          onAuditionChord={(symbol, durationSec) =>
            void audioEngine.strumChord(getSoundingMidiNotes(symbol, 0), { durationSec })
          }
          onImportProgression={(symbols) => {
            stopPlayback()
            setShowProgression(true)
            setProgression((prev) => {
              const availableSlots = Math.max(0, MAX_SLOTS - prev.length)
              const imported = symbols.slice(0, availableSlots).map((symbol, index) => ({
                id: `ear-${Date.now()}-${index}`,
                symbol,
                beats: getDefaultBeatsForTimeSig(timeSignature),
                voicingFilter,
                voicingIndex: 0,
                positionLock,
                stringSetFilter,
              }))
              return [...prev, ...imported]
            })
          }}
        />
      )}
    </div>
  )
}
