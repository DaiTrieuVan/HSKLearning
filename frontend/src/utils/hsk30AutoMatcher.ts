import type { Hsk30ExamDetail, Hsk30ExcelImportPreview } from '../api/hsk30'

export type MediaSlotTarget =
  | {
      kind: 'QUESTION_AUDIO'
      questionNumber: number
      label: string
      slotKey: string
    }
  | {
      kind: 'QUESTION_IMAGE'
      questionNumber: number
      label: string
      slotKey: string
    }
  | {
      kind: 'OPTION_IMAGE'
      questionNumber: number
      optionLabel: 'A' | 'B' | 'C'
      label: string
      slotKey: string
    }
  | {
      kind: 'SHARED_POOL_IMAGE'
      formatCode: 'LISTEN_IMAGE_MATCH' | 'READ_IMAGE_MATCH'
      poolKey: string
      optionKey: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
      label: string
      slotKey: string
    }

export interface StagedMediaEntry {
  id: string
  file: File
  relativePath: string
  mediaType: 'AUDIO' | 'IMAGE'
  target: MediaSlotTarget | null
  matchSource: 'EXCEL' | 'FILENAME' | 'MANUAL' | null
}

export interface AutoMatchResult {
  excelFile: File | null
  mediaEntries: StagedMediaEntry[]
  ignoredFiles: string[]
}

const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm'])
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif'])

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : ''
}

function stripExtension(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(0, idx) : name
}

function normalizeForLookup(name: string): string {
  return name.trim().replace(/\\/g, '/').split('/').pop()?.toLowerCase() || ''
}

export function buildSlotOptions(exam: Hsk30ExamDetail): MediaSlotTarget[] {
  const slots: MediaSlotTarget[] = []
  const poolFormatCounts = new Map<string, number>()
  for (const sec of exam.sections) {
    for (const part of sec.parts) {
      if (part.formatCode === 'LISTEN_IMAGE_MATCH' || part.formatCode === 'READ_IMAGE_MATCH') {
        poolFormatCounts.set(part.formatCode, (poolFormatCounts.get(part.formatCode) || 0) + 1)
      }
    }
  }

  for (const sec of exam.sections) {
    const isListeningSec = sec.name.toLowerCase().includes('nghe') || sec.name.includes('听力')
    for (const part of sec.parts) {
      if (part.formatCode === 'LISTEN_IMAGE_MATCH' || part.formatCode === 'READ_IMAGE_MATCH') {
        const hasMultiple = (poolFormatCounts.get(part.formatCode) || 0) > 1
        const poolKey = hasMultiple ? `${part.formatCode}#${part.partNumber}` : part.formatCode
        const poolName = hasMultiple
          ? `${isListeningSec ? 'Nghe' : 'Đọc'} ${part.title}`
          : part.formatCode === 'LISTEN_IMAGE_MATCH'
            ? 'Nghe P3 (Tranh A–F)'
            : 'Đọc P1 (Tranh A–F)'
        ;(['A', 'B', 'C', 'D', 'E', 'F'] as const).forEach((k) => {
          slots.push({
            kind: 'SHARED_POOL_IMAGE',
            formatCode: part.formatCode as 'LISTEN_IMAGE_MATCH' | 'READ_IMAGE_MATCH',
            poolKey,
            optionKey: k,
            label: `${poolName} · Tranh ${k}`,
            slotKey: `POOL:${poolKey}:${k}`,
          })
        })
      }

      for (const q of part.questions) {
        if (
          isListeningSec ||
          part.formatCode.startsWith('LISTEN') ||
          part.formatCode === 'SPEAK_REPEAT' ||
          part.formatCode === 'SPEAK_RETELL' ||
          part.formatCode === 'SPEAK_OPEN_RESPONSE'
        ) {
          slots.push({
            kind: 'QUESTION_AUDIO',
            questionNumber: q.questionNumber,
            label: `Audio Câu ${q.questionNumber}`,
            slotKey: `AUDIO:${q.questionNumber}`,
          })
        }
        if (part.formatCode === 'SPEAK_PICTURE_DESC' || part.formatCode === 'WRITE_PICTURE_SENTENCE') {
          slots.push({
            kind: 'QUESTION_IMAGE',
            questionNumber: q.questionNumber,
            label:
              part.formatCode === 'WRITE_PICTURE_SENTENCE'
                ? `Ảnh đề Viết Câu ${q.questionNumber}`
                : `Ảnh đề Nói Câu ${q.questionNumber}`,
            slotKey: `QIMG:${q.questionNumber}`,
          })
        }
        if (part.formatCode === 'LISTEN_IMAGE_3') {
          ;(['A', 'B', 'C'] as const).forEach((optLabel) => {
            slots.push({
              kind: 'OPTION_IMAGE',
              questionNumber: q.questionNumber,
              optionLabel: optLabel,
              label: `Câu ${q.questionNumber} · Ảnh đáp án ${optLabel}`,
              slotKey: `OPT:${q.questionNumber}:${optLabel}`,
            })
          })
        }
      }
    }
  }
  return slots
}

/**
 * Thuật toán tự động khớp tệp ảnh & audio trong thư mục vào đúng ô câu hỏi / kho tranh HSK 3.0.
 * Ưu tiên khớp theo tên file khai báo trong Excel trước, sau đó dùng quy ước tên file & thư mục con.
 */
export function autoMatchExamFiles(
  files: File[],
  exam: Hsk30ExamDetail,
  excelPreview?: Hsk30ExcelImportPreview | null
): AutoMatchResult {
  const slots = buildSlotOptions(exam)
  const slotByKey = new Map<string, MediaSlotTarget>()
  slots.forEach((s) => slotByKey.set(s.slotKey, s))

  // Bản đồ ánh xạ tường minh từ file Excel: filename (lowercase) -> slotKey
  const excelFilenameToSlot = new Map<string, string>()
  if (excelPreview) {
    for (const q of excelPreview.questions) {
      if (q.audioFileName) {
        excelFilenameToSlot.set(normalizeForLookup(q.audioFileName), `AUDIO:${q.questionNumber}`)
      }
      if (q.imageAFileName) {
        const qImgKey = `QIMG:${q.questionNumber}`
        excelFilenameToSlot.set(
          normalizeForLookup(q.imageAFileName),
          slotByKey.has(qImgKey) ? qImgKey : `OPT:${q.questionNumber}:A`
        )
      }
      if (q.imageBFileName) {
        excelFilenameToSlot.set(normalizeForLookup(q.imageBFileName), `OPT:${q.questionNumber}:B`)
      }
      if (q.imageCFileName) {
        excelFilenameToSlot.set(normalizeForLookup(q.imageCFileName), `OPT:${q.questionNumber}:C`)
      }
    }
    for (const [poolCode, items] of Object.entries(excelPreview.sharedPools || {})) {
      const baseCode = poolCode.includes('#') ? poolCode.split('#')[0] : poolCode
      if (baseCode !== 'LISTEN_IMAGE_MATCH' && baseCode !== 'READ_IMAGE_MATCH') continue
      for (const item of items) {
        if (item.imageFileName && item.key) {
          excelFilenameToSlot.set(
            normalizeForLookup(item.imageFileName),
            `POOL:${poolCode}:${item.key.toUpperCase()}`
          )
        }
      }
    }
  }

  let excelFile: File | null = null
  const mediaEntries: StagedMediaEntry[] = []
  const ignoredFiles: string[] = []

  // Sort deterministically by path/name so results are clean & readable
  const sortedFiles = [...files].sort((a, b) => {
    const pa = (a.webkitRelativePath || a.name).toLowerCase()
    const pb = (b.webkitRelativePath || b.name).toLowerCase()
    return pa.localeCompare(pb, undefined, { numeric: true })
  })

  sortedFiles.forEach((file, idx) => {
    const ext = getExtension(file.name)
    const relPath = (file.webkitRelativePath || file.name).replace(/\\/g, '/')

    // Ignore hidden macOS/Windows system files
    if (file.name.startsWith('.') || file.name.startsWith('~$') || file.name.toLowerCase() === 'thumbs.db') {
      return
    }

    if (ext === 'xlsx') {
      if (!excelFile) {
        excelFile = file
      }
      return
    }

    const isAudio = AUDIO_EXTS.has(ext)
    const isImage = IMAGE_EXTS.has(ext)
    if (!isAudio && !isImage) {
      ignoredFiles.push(relPath)
      return
    }

    const mediaType: 'AUDIO' | 'IMAGE' = isAudio ? 'AUDIO' : 'IMAGE'
    const lowerName = file.name.toLowerCase()

    // 1. Ưu tiên khớp theo cột tên file trong Excel
    const excelSlotKey = excelFilenameToSlot.get(lowerName)
    if (excelSlotKey && slotByKey.has(excelSlotKey)) {
      const target = slotByKey.get(excelSlotKey)!
      const compatible =
        (mediaType === 'AUDIO' && target.kind === 'QUESTION_AUDIO') ||
        (mediaType === 'IMAGE' && target.kind !== 'QUESTION_AUDIO')
      if (compatible) {
        mediaEntries.push({
          id: `${idx}-${relPath}`,
          file,
          relativePath: relPath,
          mediaType,
          target,
          matchSource: 'EXCEL',
        })
        return
      }
    }

    // 2. Tự động nhận diện theo quy ước tên file & thư mục con
    const inferredSlotKey = inferSlotKeyFromPath(relPath, file.name, mediaType)
    const matchedTarget = inferredSlotKey ? slotByKey.get(inferredSlotKey) ?? null : null

    mediaEntries.push({
      id: `${idx}-${relPath}`,
      file,
      relativePath: relPath,
      mediaType,
      target: matchedTarget,
      matchSource: matchedTarget ? 'FILENAME' : null,
    })
  })

  return { excelFile, mediaEntries, ignoredFiles }
}

function inferSlotKeyFromPath(
  relativePath: string,
  fileName: string,
  mediaType: 'AUDIO' | 'IMAGE'
): string | null {
  const base = stripExtension(fileName).trim().toLowerCase()
  const pathSegments = relativePath
    .toLowerCase()
    .split('/')
    .slice(0, -1)
    .join('/')

  if (mediaType === 'AUDIO') {
    // Match: 1, 01, q1, q01, cau1, cau_01, audio1, audio_01, track_01, listening_1
    const audioMatch = base.match(/^(?:(?:q|cau|audio|track|nghe|listen|listening)[_\-\s]*)?0*(\d{1,3})$/i)
    if (audioMatch) {
      const num = parseInt(audioMatch[1], 10)
      if (num >= 1) return `AUDIO:${num}`
    }
    return null
  }

  // ==================== IMAGE MATCHING ====================
  // 0) HSK 3 Multi-pool Listening Part 1A & 1B (nghe1a_A..F / nghe1b_A..F / l1a_A..F / l1b_A..F)
  const l1aMatch = base.match(/^(?:l1a|nghe[_\-\s]?p?1a|listen(?:ing)?[_\-\s]?p?1a|p1a)[_\-\s]*([a-f])$/i)
  if (l1aMatch) {
    return `POOL:LISTEN_IMAGE_MATCH#1:${l1aMatch[1].toUpperCase()}`
  }
  const l1bMatch = base.match(/^(?:l1b|nghe[_\-\s]?p?1b|listen(?:ing)?[_\-\s]?p?1b|p1b)[_\-\s]*([a-f])$/i)
  if (l1bMatch) {
    return `POOL:LISTEN_IMAGE_MATCH#2:${l1bMatch[1].toUpperCase()}`
  }

  // 1) Shared Pool Listening Part 3 (Nghe P3, A-F):
  //    Filename: l3_a, nghe3_a, listen3_a, p3_a, nghe_p3_a
  const l3FileMatch = base.match(/^(?:l3|nghe[_\-\s]?p?3|listen(?:ing)?[_\-\s]?p?3|p3)[_\-\s]*([a-f])$/i)
  if (l3FileMatch) {
    return `POOL:LISTEN_IMAGE_MATCH:${l3FileMatch[1].toUpperCase()}`
  }

  // 2) Shared Pool Reading Part 1 (Đọc P1, A-F):
  //    Filename: r1_a, doc1_a, read1_a, p5_a, doc_p1_a
  const r1FileMatch = base.match(/^(?:r1|doc[_\-\s]?p?1|read(?:ing)?[_\-\s]?p?1|p5)[_\-\s]*([a-f])$/i)
  if (r1FileMatch) {
    return `POOL:READ_IMAGE_MATCH:${r1FileMatch[1].toUpperCase()}`
  }

  // 3) Subfolder-based pool matching: e.g. nghe1a/A.jpg, nghe1b/A.jpg, nghe3/A.jpg, doc1/A.jpg
  const singleKeyMatch = base.match(/^(?:img[_\-\s]?|tranh[_\-\s]?|pic[_\-\s]?)?([a-f])$/i)
  if (singleKeyMatch) {
    const key = singleKeyMatch[1].toUpperCase()
    if (/(?:^|\/)(?:l1a|nghe[_\-\s]?p?1a|listen(?:ing)?[_\-\s]?p?1a|p1a)(?:\/|$)/i.test(pathSegments)) {
      return `POOL:LISTEN_IMAGE_MATCH#1:${key}`
    }
    if (/(?:^|\/)(?:l1b|nghe[_\-\s]?p?1b|listen(?:ing)?[_\-\s]?p?1b|p1b)(?:\/|$)/i.test(pathSegments)) {
      return `POOL:LISTEN_IMAGE_MATCH#2:${key}`
    }
    if (/(?:^|\/)(?:l3|nghe[_\-\s]?p?3|listen(?:ing)?[_\-\s]?p?3|p3)(?:\/|$)/i.test(pathSegments)) {
      return `POOL:LISTEN_IMAGE_MATCH:${key}`
    }
    if (/(?:^|\/)(?:r1|doc[_\-\s]?p?1|read(?:ing)?[_\-\s]?p?1|p5)(?:\/|$)/i.test(pathSegments)) {
      return `POOL:READ_IMAGE_MATCH:${key}`
    }
  }

  // 4) Option Image for Listening Part 1 (e.g. 1A, 1_A, 01-b, q1_a, cau1_c, p1_q1_a, p1_1a)
  const optMatch = base.match(/^(?:(?:p1|nghe[_\-\s]?p?1)[_\-\s]*)?(?:(?:q|cau)[_\-\s]*)?0*(\d{1,3})[_\-\s]*([a-c])$/i)
  if (optMatch) {
    const qNum = parseInt(optMatch[1], 10)
    const optLabel = optMatch[2].toUpperCase()
    if (qNum >= 1) {
      return `OPT:${qNum}:${optLabel}`
    }
  }

  // 5) Single prompt image for Speaking Picture Description (e.g. 79.jpg, q79.png, cau79.webp, noi79.jpg)
  const qImgMatch = base.match(/^(?:(?:q|cau|img|tranh|noi|speak)[_\-\s]*)?0*(\d{1,3})$/i)
  if (qImgMatch) {
    const qNum = parseInt(qImgMatch[1], 10)
    if (qNum >= 1) {
      return `QIMG:${qNum}`
    }
  }

  return null
}
