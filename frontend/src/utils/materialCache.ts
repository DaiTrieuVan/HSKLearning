import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { MaterialDetail } from '../api/material'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export interface PresentationViewState {
  currentPage: number
  zoom: number
  scrollTop: number
  showThumbs?: boolean
  savedAt: number
}

const VIEW_STATE_PREFIX = 'hsk_mat_view_state_v1:'
const IDB_NAME = 'hsk-material-cache-v1'
const IDB_STORE = 'entries'
const IDB_VERSION = 1

const MAX_RAM_PDF_DOCS = 2
const MAX_RAM_SLIDE_BYTES = 50 * 1024 * 1024 // 50 MB
const MAX_RAM_SLIDE_COUNT = 160
const MAX_IDB_TOTAL_BYTES = 120 * 1024 * 1024 // 120 MB

interface CachedPdfEntry {
  version: string
  loadingTask: ReturnType<typeof pdfjsLib.getDocument>
  doc: PDFDocumentProxy
  byteLength: number
}

interface CachedSlideEntry {
  blob: Blob
  size: number
}

interface IdbCacheRecord {
  key: string
  userId: string
  materialId: number
  version: string
  kind: 'pdf' | 'slide'
  size: number
  lastAccessed: number
  payload: ArrayBuffer | Blob
}

const detailCache = new Map<string, MaterialDetail>()
const pdfDocCache = new Map<string, CachedPdfEntry>()
const inFlightPdfLoads = new Map<string, Promise<PDFDocumentProxy>>()
const slideBlobCache = new Map<string, CachedSlideEntry>()
const inFlightSlideLoads = new Map<string, Promise<Blob>>()
let ramSlideBytes = 0

let idbPromise: Promise<IDBDatabase | null> | null = null

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  if (idbPromise) {
    return idbPromise
  }
  idbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: 'key' })
          store.createIndex('lastAccessed', 'lastAccessed', { unique: false })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return idbPromise
}

async function idbGet(key: string): Promise<IdbCacheRecord | null> {
  const db = await openCacheDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      const req = store.get(key)
      req.onsuccess = () => {
        const record = (req.result as IdbCacheRecord | undefined) ?? null
        if (record) {
          record.lastAccessed = Date.now()
          try {
            store.put(record)
          } catch {
            // best-effort LRU touch
          }
        }
        resolve(record)
      }
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function idbPut(record: IdbCacheRecord): Promise<void> {
  const db = await openCacheDb()
  if (!db) return
  if (record.size > MAX_IDB_TOTAL_BYTES) return

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      store.put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })

  await idbPruneLru(db)
}

async function idbPruneLru(db: IDBDatabase): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      const index = store.index('lastAccessed')
      const records: Array<{ key: string; size: number }> = []
      let totalSize = 0

      const cursorReq = index.openCursor()
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result
        if (cursor) {
          const val = cursor.value as IdbCacheRecord
          records.push({ key: val.key, size: val.size || 0 })
          totalSize += val.size || 0
          cursor.continue()
        } else {
          let i = 0
          while (totalSize > MAX_IDB_TOTAL_BYTES && i < records.length) {
            store.delete(records[i].key)
            totalSize -= records[i].size
            i++
          }
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

async function idbDeleteByMaterial(userId: string, materialId: number): Promise<void> {
  const db = await openCacheDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      const cursorReq = store.openCursor()
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result
        if (cursor) {
          const val = cursor.value as IdbCacheRecord
          if (val.userId === userId && val.materialId === materialId) {
            cursor.delete()
          }
          cursor.continue()
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

async function idbClearAll(): Promise<void> {
  const db = await openCacheDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      tx.objectStore(IDB_STORE).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

function userKey(userId: number | string | undefined): string {
  return userId != null && String(userId).trim() ? String(userId) : 'anon'
}

function materialKey(userId: number | string | undefined, materialId: number): string {
  return `${userKey(userId)}:${materialId}`
}

function slideKey(
  userId: number | string | undefined,
  materialId: number,
  version: string,
  pageNumber: number
): string {
  return `slide:${userKey(userId)}:${materialId}:${version}:${pageNumber}`
}

function pdfIdbKey(
  userId: number | string | undefined,
  materialId: number,
  version: string
): string {
  return `pdf:${userKey(userId)}:${materialId}:${version}`
}

// -----------------------------------------------------------------------------
// 1. Lưu & khôi phục trạng thái trình chiếu (trang hiện tại, zoom, vị trí cuộn)
// -----------------------------------------------------------------------------

export function loadPresentationState(
  userId: number | string | undefined,
  materialId: number
): PresentationViewState | null {
  const key = `${VIEW_STATE_PREFIX}${materialKey(userId, materialId)}`
  const readFrom = (storage: Storage | undefined): PresentationViewState | null => {
    if (!storage) return null
    try {
      const raw = storage.getItem(key)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<PresentationViewState>
      if (typeof parsed.currentPage !== 'number' || Number.isNaN(parsed.currentPage)) {
        return null
      }
      return {
        currentPage: Math.max(1, Math.floor(parsed.currentPage)),
        zoom:
          typeof parsed.zoom === 'number' && !Number.isNaN(parsed.zoom)
            ? Math.max(0.75, Math.min(2, parsed.zoom))
            : 1,
        scrollTop:
          typeof parsed.scrollTop === 'number' && !Number.isNaN(parsed.scrollTop)
            ? Math.max(0, parsed.scrollTop)
            : 0,
        showThumbs: typeof parsed.showThumbs === 'boolean' ? parsed.showThumbs : undefined,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      }
    } catch {
      return null
    }
  }

  return (
    readFrom(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined) ??
    readFrom(typeof localStorage !== 'undefined' ? localStorage : undefined)
  )
}

export function savePresentationState(
  userId: number | string | undefined,
  materialId: number,
  patch: Partial<PresentationViewState>
): void {
  const key = `${VIEW_STATE_PREFIX}${materialKey(userId, materialId)}`
  const prev = loadPresentationState(userId, materialId)
  const next: PresentationViewState = {
    currentPage: patch.currentPage ?? prev?.currentPage ?? 1,
    zoom: patch.zoom ?? prev?.zoom ?? 1,
    scrollTop: patch.scrollTop ?? prev?.scrollTop ?? 0,
    showThumbs: patch.showThumbs !== undefined ? patch.showThumbs : prev?.showThumbs,
    savedAt: Date.now(),
  }
  const serialized = JSON.stringify(next)
  try {
    sessionStorage.setItem(key, serialized)
  } catch {
    // bỏ qua lỗi quota
  }
  try {
    localStorage.setItem(key, serialized)
  } catch {
    // bỏ qua lỗi quota
  }
}

function clearStorageByPrefix(storage: Storage | undefined, prefix: string): void {
  if (!storage) return
  try {
    const keysToRemove: string[] = []
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)
      if (k && k.startsWith(prefix)) {
        keysToRemove.push(k)
      }
    }
    for (const k of keysToRemove) {
      storage.removeItem(k)
    }
  } catch {
    // ignore storage errors
  }
}

// -----------------------------------------------------------------------------
// 2. Metadata Cache (Stale-While-Revalidate)
// -----------------------------------------------------------------------------

export function getCachedMaterialDetail(
  userId: number | string | undefined,
  materialId: number
): MaterialDetail | null {
  return detailCache.get(materialKey(userId, materialId)) ?? null
}

export function setCachedMaterialDetail(
  userId: number | string | undefined,
  detail: MaterialDetail
): void {
  const key = materialKey(userId, detail.id)
  if (detailCache.size >= 24 && !detailCache.has(key)) {
    const oldest = detailCache.keys().next().value
    if (oldest) detailCache.delete(oldest)
  }
  detailCache.set(key, detail)
}

// -----------------------------------------------------------------------------
// 3. PDF Document Cache (RAM PDFDocumentProxy LRU + IndexedDB ArrayBuffer)
// -----------------------------------------------------------------------------

function touchPdfRamCache(key: string, entry: CachedPdfEntry): void {
  pdfDocCache.delete(key)
  pdfDocCache.set(key, entry)
  while (pdfDocCache.size > MAX_RAM_PDF_DOCS) {
    const oldestKey = pdfDocCache.keys().next().value
    if (!oldestKey) break
    const evicted = pdfDocCache.get(oldestKey)
    pdfDocCache.delete(oldestKey)
    if (evicted) {
      void evicted.loadingTask.destroy()
    }
  }
}

export function getCachedPdfDocumentSync(
  userId: number | string | undefined,
  materialId: number,
  version: string
): PDFDocumentProxy | null {
  const key = materialKey(userId, materialId)
  const hit = pdfDocCache.get(key)
  if (hit && hit.version === version) {
    touchPdfRamCache(key, hit)
    return hit.doc
  }
  return null
}

export async function getOrLoadPdfDocument(
  userId: number | string | undefined,
  materialId: number,
  version: string,
  fetchBytes: () => Promise<Uint8Array>
): Promise<PDFDocumentProxy> {
  const mKey = materialKey(userId, materialId)
  const existing = pdfDocCache.get(mKey)
  if (existing) {
    if (existing.version === version) {
      touchPdfRamCache(mKey, existing)
      return existing.doc
    }
    pdfDocCache.delete(mKey)
    void existing.loadingTask.destroy()
    void idbDeleteByMaterial(userKey(userId), materialId)
  }

  const flightKey = `${mKey}:${version}`
  const pending = inFlightPdfLoads.get(flightKey)
  if (pending) {
    return pending
  }

  const loadPromise = (async () => {
    const dbKey = pdfIdbKey(userId, materialId, version)
    let rawBuffer: ArrayBuffer | null = null

    const idbHit = await idbGet(dbKey)
    if (idbHit && idbHit.version === version && idbHit.payload instanceof ArrayBuffer) {
      rawBuffer = idbHit.payload
    }

    if (!rawBuffer) {
      const fetchedBytes = await fetchBytes()
      rawBuffer = fetchedBytes.buffer.slice(
        fetchedBytes.byteOffset,
        fetchedBytes.byteOffset + fetchedBytes.byteLength
      ) as ArrayBuffer
      void idbPut({
        key: dbKey,
        userId: userKey(userId),
        materialId,
        version,
        kind: 'pdf',
        size: rawBuffer.byteLength,
        lastAccessed: Date.now(),
        payload: rawBuffer,
      })
    }

    // Tạo bản sao buffer trước khi chuyển cho PDF.js Worker (vì Worker có thể detach ArrayBuffer)
    const workerCopy = new Uint8Array(rawBuffer.slice(0))
    const loadingTask = pdfjsLib.getDocument({ data: workerCopy })
    const doc = await loadingTask.promise

    touchPdfRamCache(mKey, {
      version,
      loadingTask,
      doc,
      byteLength: rawBuffer.byteLength,
    })
    return doc
  })()

  inFlightPdfLoads.set(flightKey, loadPromise)
  try {
    return await loadPromise
  } finally {
    inFlightPdfLoads.delete(flightKey)
  }
}

// -----------------------------------------------------------------------------
// 4. PPTX Slide Blob Cache (RAM LRU + IndexedDB + Request Deduplication)
// -----------------------------------------------------------------------------

function putSlideInRam(key: string, blob: Blob): void {
  const prev = slideBlobCache.get(key)
  if (prev) {
    ramSlideBytes -= prev.size
    slideBlobCache.delete(key)
  }
  const size = blob.size || 0
  slideBlobCache.set(key, { blob, size })
  ramSlideBytes += size

  while (
    (slideBlobCache.size > MAX_RAM_SLIDE_COUNT || ramSlideBytes > MAX_RAM_SLIDE_BYTES) &&
    slideBlobCache.size > 1
  ) {
    const oldestKey = slideBlobCache.keys().next().value
    if (!oldestKey) break
    const evicted = slideBlobCache.get(oldestKey)
    slideBlobCache.delete(oldestKey)
    if (evicted) {
      ramSlideBytes -= evicted.size
    }
  }
}

export function getCachedSlideBlobSync(
  userId: number | string | undefined,
  materialId: number,
  version: string,
  pageNumber: number
): Blob | null {
  const key = slideKey(userId, materialId, version, pageNumber)
  const hit = slideBlobCache.get(key)
  if (!hit) return null
  // Refresh LRU order
  slideBlobCache.delete(key)
  slideBlobCache.set(key, hit)
  return hit.blob
}

export async function getOrLoadSlideBlob(
  userId: number | string | undefined,
  materialId: number,
  version: string,
  pageNumber: number,
  fetchBlob: () => Promise<Blob>
): Promise<Blob> {
  const key = slideKey(userId, materialId, version, pageNumber)
  const ramHit = getCachedSlideBlobSync(userId, materialId, version, pageNumber)
  if (ramHit) {
    return ramHit
  }

  const pending = inFlightSlideLoads.get(key)
  if (pending) {
    return pending
  }

  const promise = (async () => {
    const idbHit = await idbGet(key)
    if (idbHit && idbHit.version === version && idbHit.payload instanceof Blob) {
      putSlideInRam(key, idbHit.payload)
      return idbHit.payload
    }

    const blob = await fetchBlob()
    putSlideInRam(key, blob)
    void idbPut({
      key,
      userId: userKey(userId),
      materialId,
      version,
      kind: 'slide',
      size: blob.size || 0,
      lastAccessed: Date.now(),
      payload: blob,
    })
    return blob
  })()

  inFlightSlideLoads.set(key, promise)
  try {
    return await promise
  } finally {
    inFlightSlideLoads.delete(key)
  }
}

export function prefetchSlideBlob(
  userId: number | string | undefined,
  materialId: number,
  version: string,
  pageNumber: number,
  fetchBlob: () => Promise<Blob>
): void {
  if (getCachedSlideBlobSync(userId, materialId, version, pageNumber)) {
    return
  }
  void getOrLoadSlideBlob(userId, materialId, version, pageNumber, fetchBlob).catch(() => {
    // Prefetch ngầm không làm gián đoạn trải nghiệm người dùng
  })
}

// -----------------------------------------------------------------------------
// 5. Eviction & Security Cleanup (Logout / Access Revoked / Re-rendered)
// -----------------------------------------------------------------------------

export function evictMaterialCache(
  userId: number | string | undefined,
  materialId: number
): void {
  const uKey = userKey(userId)
  const mKey = materialKey(userId, materialId)

  detailCache.delete(mKey)

  const pdfEntry = pdfDocCache.get(mKey)
  if (pdfEntry) {
    pdfDocCache.delete(mKey)
    void pdfEntry.loadingTask.destroy()
  }

  const slidePrefix = `slide:${uKey}:${materialId}:`
  for (const [key, entry] of slideBlobCache.entries()) {
    if (key.startsWith(slidePrefix)) {
      ramSlideBytes -= entry.size
      slideBlobCache.delete(key)
    }
  }

  void idbDeleteByMaterial(uKey, materialId)
}

export function clearAllMaterialCaches(): void {
  detailCache.clear()

  for (const entry of pdfDocCache.values()) {
    void entry.loadingTask.destroy()
  }
  pdfDocCache.clear()
  inFlightPdfLoads.clear()

  slideBlobCache.clear()
  inFlightSlideLoads.clear()
  ramSlideBytes = 0

  clearStorageByPrefix(
    typeof sessionStorage !== 'undefined' ? sessionStorage : undefined,
    VIEW_STATE_PREFIX
  )
  clearStorageByPrefix(
    typeof localStorage !== 'undefined' ? localStorage : undefined,
    VIEW_STATE_PREFIX
  )

  void idbClearAll()
}
