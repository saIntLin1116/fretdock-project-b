export const DND_CHORD_MIME = 'application/x-fretcraft-chord'
export const DND_SLOT_MIME = 'application/x-fretcraft-slot-index'

export interface DragChordItem {
  symbol: string
  roman?: string
  beats?: number
  section?: string
  customFrets?: (number | null)[]
}

export interface DragChordPayload extends DragChordItem {
  /** Optional multi-chord batch when dragging multiple selected chords at once */
  batch?: DragChordItem[]
}

export function setChordDragData(
  e: React.DragEvent,
  payload: DragChordPayload,
) {
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData(DND_CHORD_MIME, JSON.stringify(payload))
  e.dataTransfer.setData('text/plain', payload.symbol)
}

export function getChordDragData(e: React.DragEvent): DragChordPayload | null {
  const raw = e.dataTransfer.getData(DND_CHORD_MIME)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as DragChordPayload
    if (parsed && typeof parsed.symbol === 'string') return parsed
  } catch {
    // ignore malformed drag data
  }
  return null
}

export function setSlotDragData(e: React.DragEvent, index: number) {
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData(DND_SLOT_MIME, String(index))
  e.dataTransfer.setData('text/plain', String(index))
}

export function getSlotDragIndex(e: React.DragEvent): number | null {
  const raw = e.dataTransfer.getData(DND_SLOT_MIME)
  if (raw === '') return null
  const num = Number(raw)
  return Number.isInteger(num) && num >= 0 ? num : null
}
