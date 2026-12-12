import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import type { Lang } from '../i18n'
import type { InstrumentId } from './audio'
import type { TuningId } from './musicTheory'
import type { FretboardLabelMode } from '../components/Fretboard'
import type { SavedDraft } from '../components/ProgressionBar'
import type { FavoriteChord } from '../components/FavoritesPanel'
import type { SavedVideoLoop } from '../components/YouTubePractice'
import { getFirebaseDb } from './firebase'

export const DRAFTS_STORAGE_KEY = 'fretcraft_saved_drafts_v1'
export const FAVORITES_STORAGE_KEY = 'fretcraft_favorites_v1'
export const YT_LOOPS_STORAGE_KEY = 'fretcraft_pro_yt_loops_v1'
export const PREFERENCES_STORAGE_KEY = 'fretdock_preferences_v1'
const LAST_SYNCED_UID_KEY = 'fretdock_last_synced_uid_v1'

const TOMBSTONE_KEYS = {
  drafts: 'fretdock_deleted_drafts_v1',
  favorites: 'fretdock_deleted_favorites_v1',
  youtubeLoops: 'fretdock_deleted_yt_loops_v1',
} as const

export type SyncCollectionKey = keyof typeof TOMBSTONE_KEYS

export type SyncStatus =
  | 'guest'
  | 'initializing'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error'

export interface UserPreferences {
  lang: Lang
  tuningId: TuningId
  instrumentId: InstrumentId
  labelMode: FretboardLabelMode
  updatedAt: number
}

export type DeletedTombstones = Record<string, number>

interface TimestampedEntity {
  id: string
  updatedAt?: number
}

export interface MergedCollectionResult<T extends TimestampedEntity> {
  merged: T[]
  toUpload: T[]
  toDeleteRemote: string[]
  remainingTombstones: DeletedTombstones
}

export interface FullUserData {
  drafts: SavedDraft[]
  favorites: FavoriteChord[]
  youtubeLoops: SavedVideoLoop[]
  preferences: UserPreferences | null
}

/**
 * Firestore rejects `undefined` values anywhere in a document payload.
 * Recursively strips undefined keys so writes always succeed cleanly.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v)
      }
    }
    return out as T
  }
  return value
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function ensureUpdatedAt<T extends TimestampedEntity>(items: T[]): T[] {
  let mutated = false
  const baseTs = Date.now()
  const normalized = items.map((item, idx) => {
    if (typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)) {
      return item
    }
    mutated = true
    // Preserve relative order deterministically for legacy items lacking updatedAt
    return { ...item, updatedAt: Math.max(1, baseTs - (items.length - idx) * 1000) }
  })
  return mutated ? normalized : items
}

export function loadLocalDrafts(): SavedDraft[] {
  const raw = safeReadJson<SavedDraft[]>(DRAFTS_STORAGE_KEY, [])
  if (!Array.isArray(raw)) return []
  const migrated = ensureUpdatedAt(raw)
  if (migrated !== raw) safeWriteJson(DRAFTS_STORAGE_KEY, migrated)
  return migrated
}

export function saveLocalDrafts(drafts: SavedDraft[]): void {
  safeWriteJson(DRAFTS_STORAGE_KEY, drafts)
}

export function loadLocalFavorites(): FavoriteChord[] {
  const raw = safeReadJson<FavoriteChord[]>(FAVORITES_STORAGE_KEY, [])
  if (!Array.isArray(raw)) return []
  const migrated = ensureUpdatedAt(raw)
  if (migrated !== raw) safeWriteJson(FAVORITES_STORAGE_KEY, migrated)
  return migrated
}

export function saveLocalFavorites(favorites: FavoriteChord[]): void {
  safeWriteJson(FAVORITES_STORAGE_KEY, favorites)
}

export function loadLocalYoutubeLoops(): SavedVideoLoop[] {
  const raw = safeReadJson<SavedVideoLoop[]>(YT_LOOPS_STORAGE_KEY, [])
  if (!Array.isArray(raw)) return []
  const migrated = ensureUpdatedAt(raw)
  if (migrated !== raw) safeWriteJson(YT_LOOPS_STORAGE_KEY, migrated)
  return migrated
}

export function saveLocalYoutubeLoops(loops: SavedVideoLoop[]): void {
  safeWriteJson(YT_LOOPS_STORAGE_KEY, loops)
}

export function loadLocalPreferences(): UserPreferences | null {
  const raw = safeReadJson<Partial<UserPreferences> | null>(PREFERENCES_STORAGE_KEY, null)
  if (!raw || typeof raw !== 'object') return null
  if (!raw.lang || !raw.tuningId || !raw.instrumentId || !raw.labelMode) return null
  return {
    lang: raw.lang,
    tuningId: raw.tuningId,
    instrumentId: raw.instrumentId,
    labelMode: raw.labelMode,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  safeWriteJson(PREFERENCES_STORAGE_KEY, prefs)
}

export function loadTombstones(col: SyncCollectionKey): DeletedTombstones {
  const raw = safeReadJson<DeletedTombstones>(TOMBSTONE_KEYS[col], {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return raw
}

export function saveTombstones(col: SyncCollectionKey, tombstones: DeletedTombstones): void {
  safeWriteJson(TOMBSTONE_KEYS[col], tombstones)
}

export function recordLocalDelete(col: SyncCollectionKey, id: string, deletedAt = Date.now()): void {
  const current = loadTombstones(col)
  current[id] = deletedAt
  saveTombstones(col, current)
}

export function clearLocalDelete(col: SyncCollectionKey, id: string): void {
  const current = loadTombstones(col)
  if (id in current) {
    delete current[id]
    saveTombstones(col, current)
  }
}

export function getLastSyncedUid(): string | null {
  try {
    return localStorage.getItem(LAST_SYNCED_UID_KEY)
  } catch {
    return null
  }
}

export function setLastSyncedUid(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(LAST_SYNCED_UID_KEY, uid)
    } else {
      localStorage.removeItem(LAST_SYNCED_UID_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Clears synced account cache on sign-out so switching to another Google account
 * in the same browser never leaks or merges the previous user's data.
 */
export function clearSyncedAccountLocalCache(): void {
  saveLocalDrafts([])
  saveLocalFavorites([])
  saveLocalYoutubeLoops([])
  saveTombstones('drafts', {})
  saveTombstones('favorites', {})
  saveTombstones('youtubeLoops', {})
  setLastSyncedUid(null)
}

/**
 * Merges local and remote collections by stable `id`.
 * - Newer `updatedAt` wins; exact tie favors remote.
 * - Tombstones delete remote items when `deletedAt >= remote.updatedAt` (preventing resurrection).
 * - If remote was updated strictly after `deletedAt`, remote wins and tombstone is cleared.
 */
export function mergeCollections<T extends TimestampedEntity>(
  localItems: T[],
  remoteItems: T[],
  tombstones: DeletedTombstones,
  maxItems: number,
): MergedCollectionResult<T> {
  const localMap = new Map<string, T>()
  for (const item of localItems) {
    if (item?.id) localMap.set(item.id, item)
  }

  const remoteMap = new Map<string, T>()
  for (const item of remoteItems) {
    if (item?.id) remoteMap.set(item.id, item)
  }

  const allIds = new Set<string>([
    ...localMap.keys(),
    ...remoteMap.keys(),
    ...Object.keys(tombstones),
  ])

  const merged: T[] = []
  const toUpload: T[] = []
  const toDeleteRemote: string[] = []
  const remainingTombstones: DeletedTombstones = {}

  for (const id of allIds) {
    const local = localMap.get(id)
    const remote = remoteMap.get(id)
    const deletedAt = tombstones[id]

    if (typeof deletedAt === 'number') {
      const localTs = local?.updatedAt ?? 0
      const remoteTs = remote?.updatedAt ?? 0
      // If user re-created/edited locally after deletion, local supersedes tombstone
      if (local && localTs > deletedAt) {
        if (!remote || localTs > remoteTs) {
          merged.push(local)
          toUpload.push(local)
        } else {
          merged.push(remote)
        }
        continue
      }
      if (remote) {
        if (deletedAt >= remoteTs) {
          toDeleteRemote.push(id)
          // Keep tombstone until remote delete succeeds (cleared after write)
          remainingTombstones[id] = deletedAt
        } else {
          // Remote was updated more recently on another device
          merged.push(remote)
        }
      }
      // If not on remote and deleted locally, nothing to keep or upload
      continue
    }

    if (local && remote) {
      const localTs = local.updatedAt ?? 0
      const remoteTs = remote.updatedAt ?? 0
      if (localTs > remoteTs) {
        merged.push(local)
        toUpload.push(local)
      } else {
        // Tie or remote newer => remote wins
        merged.push(remote)
      }
    } else if (local && !remote) {
      merged.push(local)
      toUpload.push(local)
    } else if (!local && remote) {
      merged.push(remote)
    }
  }

  merged.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))

  return {
    merged: merged.slice(0, maxItems),
    toUpload,
    toDeleteRemote,
    remainingTombstones,
  }
}

function mergePreferences(
  local: UserPreferences | null,
  remote: UserPreferences | null,
): { merged: UserPreferences | null; shouldUpload: boolean } {
  if (local && remote) {
    if (local.updatedAt > remote.updatedAt) {
      return { merged: local, shouldUpload: true }
    }
    return { merged: remote, shouldUpload: false }
  }
  if (local && !remote) {
    return { merged: local, shouldUpload: true }
  }
  if (!local && remote) {
    return { merged: remote, shouldUpload: false }
  }
  return { merged: null, shouldUpload: false }
}

async function fetchRemoteCollection<T extends TimestampedEntity>(
  db: Firestore,
  uid: string,
  colName: SyncCollectionKey,
): Promise<T[]> {
  const snap = await getDocs(collection(db, 'users', uid, colName))
  const items: T[] = []
  snap.forEach((docSnap) => {
    const data = docSnap.data() as T
    items.push({ ...data, id: data.id || docSnap.id })
  })
  return items
}

async function fetchRemotePreferences(
  db: Firestore,
  uid: string,
): Promise<UserPreferences | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'))
  if (!snap.exists()) return null
  const data = snap.data() as Partial<UserPreferences>
  if (!data.lang || !data.tuningId || !data.instrumentId || !data.labelMode) {
    return null
  }
  return {
    lang: data.lang,
    tuningId: data.tuningId,
    instrumentId: data.instrumentId,
    labelMode: data.labelMode,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
  }
}

/**
 * Full initial cloud sync when a user logs in or reconnects:
 * 1. Read remote Firestore first (never overwrite cloud with empty local state).
 * 2. Merge local + remote + tombstones.
 * 3. Commit merged uploads & pending deletes in a Firestore batch.
 * 4. Persist merged results locally and clear completed tombstones ONLY after remote write succeeds.
 */
export async function syncAllUserDataOnLogin(
  uid: string,
  currentLocal: FullUserData,
): Promise<FullUserData> {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('FIREBASE_NOT_CONFIGURED')
  }

  const [remoteDrafts, remoteFavorites, remoteLoops, remotePrefs] = await Promise.all([
    fetchRemoteCollection<SavedDraft>(db, uid, 'drafts'),
    fetchRemoteCollection<FavoriteChord>(db, uid, 'favorites'),
    fetchRemoteCollection<SavedVideoLoop>(db, uid, 'youtubeLoops'),
    fetchRemotePreferences(db, uid),
  ])

  // Prevent cross-account data bleed if a different account was previously synced in this browser
  const lastUid = getLastSyncedUid()
  const isAccountSwitch = Boolean(lastUid && lastUid !== uid)

  const effectiveLocalDrafts = isAccountSwitch ? [] : ensureUpdatedAt(currentLocal.drafts)
  const effectiveLocalFavorites = isAccountSwitch ? [] : ensureUpdatedAt(currentLocal.favorites)
  const effectiveLocalLoops = isAccountSwitch ? [] : ensureUpdatedAt(currentLocal.youtubeLoops)
  const effectiveLocalPrefs = isAccountSwitch ? null : currentLocal.preferences

  const draftMerge = mergeCollections(
    effectiveLocalDrafts,
    remoteDrafts,
    isAccountSwitch ? {} : loadTombstones('drafts'),
    20,
  )
  const favMerge = mergeCollections(
    effectiveLocalFavorites,
    remoteFavorites,
    isAccountSwitch ? {} : loadTombstones('favorites'),
    30,
  )
  const loopMerge = mergeCollections(
    effectiveLocalLoops,
    remoteLoops,
    isAccountSwitch ? {} : loadTombstones('youtubeLoops'),
    30,
  )
  const prefMerge = mergePreferences(effectiveLocalPrefs, remotePrefs)

  const batch = writeBatch(db)
  let opsCount = 0

  for (const item of draftMerge.toUpload) {
    batch.set(doc(db, 'users', uid, 'drafts', item.id), stripUndefined(item))
    opsCount++
  }
  for (const id of draftMerge.toDeleteRemote) {
    batch.delete(doc(db, 'users', uid, 'drafts', id))
    opsCount++
  }

  for (const item of favMerge.toUpload) {
    batch.set(doc(db, 'users', uid, 'favorites', item.id), stripUndefined(item))
    opsCount++
  }
  for (const id of favMerge.toDeleteRemote) {
    batch.delete(doc(db, 'users', uid, 'favorites', id))
    opsCount++
  }

  for (const item of loopMerge.toUpload) {
    batch.set(doc(db, 'users', uid, 'youtubeLoops', item.id), stripUndefined(item))
    opsCount++
  }
  for (const id of loopMerge.toDeleteRemote) {
    batch.delete(doc(db, 'users', uid, 'youtubeLoops', id))
    opsCount++
  }

  if (prefMerge.shouldUpload && prefMerge.merged) {
    batch.set(
      doc(db, 'users', uid, 'settings', 'preferences'),
      stripUndefined(prefMerge.merged),
    )
    opsCount++
  }

  if (opsCount > 0) {
    await batch.commit()
  }

  // Only persist merged state & clear completed tombstones after remote commit succeeds
  saveLocalDrafts(draftMerge.merged)
  saveLocalFavorites(favMerge.merged)
  saveLocalYoutubeLoops(loopMerge.merged)
  if (prefMerge.merged) {
    saveLocalPreferences(prefMerge.merged)
  }

  saveTombstones('drafts', {})
  saveTombstones('favorites', {})
  saveTombstones('youtubeLoops', {})
  setLastSyncedUid(uid)

  return {
    drafts: draftMerge.merged,
    favorites: favMerge.merged,
    youtubeLoops: loopMerge.merged,
    preferences: prefMerge.merged,
  }
}

export async function upsertRemoteItem<T extends TimestampedEntity>(
  uid: string,
  colName: SyncCollectionKey,
  item: T,
): Promise<void> {
  const db = getFirebaseDb()
  if (!db) return
  clearLocalDelete(colName, item.id)
  await setDoc(doc(db, 'users', uid, colName, item.id), stripUndefined(item))
}

export async function deleteRemoteItem(
  uid: string,
  colName: SyncCollectionKey,
  id: string,
): Promise<void> {
  const db = getFirebaseDb()
  if (!db) return
  recordLocalDelete(colName, id)
  await deleteDoc(doc(db, 'users', uid, colName, id))
  clearLocalDelete(colName, id)
}

export async function upsertRemotePreferences(
  uid: string,
  prefs: UserPreferences,
): Promise<void> {
  const db = getFirebaseDb()
  if (!db) return
  await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), stripUndefined(prefs))
}
