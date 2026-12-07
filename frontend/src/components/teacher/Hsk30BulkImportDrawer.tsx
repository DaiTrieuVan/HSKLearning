import React, { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FolderUp,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import {
  downloadHsk30ExcelTemplate,
  parseHsk30Excel,
  type Hsk30ExamDetail,
  type Hsk30ExcelImportPreview,
} from '../../api/hsk30'
import { uploadQuestionMedia } from '../../api/question'
import {
  autoMatchExamFiles,
  buildSlotOptions,
  type MediaSlotTarget,
  type StagedMediaEntry,
} from '../../utils/hsk30AutoMatcher'

export interface AppliedBulkImportData {
  audioByQuestionNumber: Record<number, string>
  questionImageByNumber: Record<number, string>
  optionImageByQuestionAndLabel: Record<string, string> // `${qNum}:${label}` -> url
  sharedPoolImageByFormatAndKey: Record<string, string> // `${formatCode}:${key}` -> url
  excelPreview: Hsk30ExcelImportPreview | null
  onlyFillEmpty: boolean
}

interface Hsk30BulkImportDrawerProps {
  exam: Hsk30ExamDetail
  token: string
  onClose: () => void
  onApply: (data: AppliedBulkImportData) => void
}

const UPLOAD_CONCURRENCY = 4

export const Hsk30BulkImportDrawer: React.FC<Hsk30BulkImportDrawerProps> = ({
  exam,
  token,
  onClose,
  onApply,
}) => {
  const folderInputRef = useRef<HTMLInputElement | null>(null)
  const filesInputRef = useRef<HTMLInputElement | null>(null)

  const [stagedFiles, setStagedFiles] = useState<File[]>([])
  const [excelFile, setExcelFile] = useState<File | null>(null)
  const [excelPreview, setExcelPreview] = useState<Hsk30ExcelImportPreview | null>(null)
  const [mediaEntries, setMediaEntries] = useState<StagedMediaEntry[]>([])
  const [ignoredFiles, setIgnoredFiles] = useState<string[]>([])

  const [isParsingExcel, setIsParsingExcel] = useState(false)
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 })
  const [uploadFailures, setUploadFailures] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const [onlyFillEmpty, setOnlyFillEmpty] = useState<boolean>(false)
  const [showGuide, setShowGuide] = useState<boolean>(false)

  const allSlotOptions = useMemo(() => buildSlotOptions(exam), [exam])
  const totalPartCount = useMemo(
    () => exam.sections.reduce((sum, s) => sum + s.parts.length, 0),
    [exam]
  )
  const listeningQuestionCount = useMemo(
    () =>
      exam.sections
        .filter((s) => s.name.toLowerCase().includes('nghe') || s.name.includes('听力'))
        .reduce((sum, s) => sum + s.parts.reduce((ps, p) => ps + p.questions.length, 0), 0),
    [exam]
  )
  const hasWritingSection = useMemo(
    () =>
      exam.sections.some(
        (s) =>
          s.name.toLowerCase().includes('viết') ||
          s.name.includes('书写') ||
          s.parts.some((p) => p.formatCode.toUpperCase().startsWith('WRITE_'))
      ),
    [exam]
  )
  const hasSpeakingSection = useMemo(
    () =>
      exam.sections.some(
        (s) =>
          s.name.toLowerCase().includes('nói') ||
          s.name.includes('口语') ||
          s.parts.some((p) => p.formatCode.toUpperCase().startsWith('SPEAK_'))
      ),
    [exam]
  )
  const audioSlotOptions = useMemo(
    () => allSlotOptions.filter((s) => s.kind === 'QUESTION_AUDIO'),
    [allSlotOptions]
  )
  const imageSlotOptions = useMemo(
    () => allSlotOptions.filter((s) => s.kind !== 'QUESTION_AUDIO'),
    [allSlotOptions]
  )
  const slotByKey = useMemo(() => {
    const map = new Map<string, MediaSlotTarget>()
    allSlotOptions.forEach((s) => map.set(s.slotKey, s))
    return map
  }, [allSlotOptions])

  const processSelectedFiles = async (incomingFiles: FileList | null) => {
    if (!incomingFiles || incomingFiles.length === 0) return
    setError(null)
    setUploadFailures([])

    const merged = [...stagedFiles, ...Array.from(incomingFiles)]
    // Deduplicate by relativePath + size
    const seen = new Set<string>()
    const deduped: File[] = []
    for (const f of merged) {
      const k = `${f.webkitRelativePath || f.name}::${f.size}`
      if (!seen.has(k)) {
        seen.add(k)
        deduped.push(f)
      }
    }
    setStagedFiles(deduped)

    const initialMatch = autoMatchExamFiles(deduped, exam, excelPreview)
    let latestExcelPreview = excelPreview

    if (initialMatch.excelFile && initialMatch.excelFile !== excelFile) {
      setExcelFile(initialMatch.excelFile)
      setIsParsingExcel(true)
      try {
        latestExcelPreview = await parseHsk30Excel(initialMatch.excelFile, token)
        setExcelPreview(latestExcelPreview)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Không thể đọc file Excel'
        setError(msg)
      } finally {
        setIsParsingExcel(false)
      }
    }

    const finalMatch = autoMatchExamFiles(deduped, exam, latestExcelPreview)
    setMediaEntries(finalMatch.mediaEntries)
    setIgnoredFiles(finalMatch.ignoredFiles)
  }

  const handleClearSelection = () => {
    setStagedFiles([])
    setExcelFile(null)
    setExcelPreview(null)
    setMediaEntries([])
    setIgnoredFiles([])
    setUploadFailures([])
    setError(null)
  }

  const handleManualAssign = (entryId: string, slotKey: string) => {
    const target = slotKey ? slotByKey.get(slotKey) ?? null : null
    setMediaEntries((prev) =>
      prev.map((entry) =>
        entry.id === entryId
          ? { ...entry, target, matchSource: target ? 'MANUAL' : null }
          : entry
      )
    )
  }

  const handleDownloadTemplate = async () => {
    if (isDownloadingTemplate) return
    setIsDownloadingTemplate(true)
    setError(null)
    try {
      await downloadHsk30ExcelTemplate(exam.hskLevel || 1, token, hasSpeakingSection)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải file mẫu Excel')
    } finally {
      setIsDownloadingTemplate(false)
    }
  }

  const stats = useMemo(() => {
    let audioMatched = 0
    let optionImgMatched = 0
    let poolImgMatched = 0
    let unmatched = 0
    for (const entry of mediaEntries) {
      if (!entry.target) {
        unmatched++
      } else if (entry.target.kind === 'QUESTION_AUDIO') {
        audioMatched++
      } else if (entry.target.kind === 'OPTION_IMAGE') {
        optionImgMatched++
      } else {
        poolImgMatched++
      }
    }
    const excelQCount = excelPreview?.questions.length || 0
    const excelPoolCount = Object.values(excelPreview?.sharedPools || {}).reduce(
      (sum, list) => sum + list.length,
      0
    )
    return {
      audioMatched,
      optionImgMatched,
      poolImgMatched,
      totalMatchedMedia: audioMatched + optionImgMatched + poolImgMatched,
      unmatched,
      excelQCount,
      excelPoolCount,
    }
  }, [mediaEntries, excelPreview])

  const canApply =
    !isUploading &&
    !isParsingExcel &&
    (stats.totalMatchedMedia > 0 || stats.excelQCount > 0 || stats.excelPoolCount > 0)

  const handleUploadAndApply = async () => {
    if (!canApply) return
    setIsUploading(true)
    setError(null)
    setUploadFailures([])

    const matchedEntries = mediaEntries.filter((e) => e.target !== null)
    setUploadProgress({ done: 0, total: matchedEntries.length })

    const audioByQuestionNumber: Record<number, string> = {}
    const questionImageByNumber: Record<number, string> = {}
    const optionImageByQuestionAndLabel: Record<string, string> = {}
    const sharedPoolImageByFormatAndKey: Record<string, string> = {}
    const failures: string[] = []

    // Upload theo lô song song (concurrency = 4) để nhanh và không quá tải server
    let cursor = 0
    let completed = 0
    const worker = async () => {
      while (cursor < matchedEntries.length) {
        const currentIdx = cursor++
        const entry = matchedEntries[currentIdx]
        const target = entry.target!
        try {
          const uploadedUrl = await uploadQuestionMedia(entry.file, token)
          if (target.kind === 'QUESTION_AUDIO') {
            audioByQuestionNumber[target.questionNumber] = uploadedUrl
          } else if (target.kind === 'QUESTION_IMAGE') {
            questionImageByNumber[target.questionNumber] = uploadedUrl
          } else if (target.kind === 'OPTION_IMAGE') {
            optionImageByQuestionAndLabel[`${target.questionNumber}:${target.optionLabel}`] = uploadedUrl
          } else {
            sharedPoolImageByFormatAndKey[`${target.poolKey}:${target.optionKey}`] = uploadedUrl
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Lỗi tải tệp'
          failures.push(`${entry.file.name}: ${msg}`)
        } finally {
          completed++
          setUploadProgress({ done: completed, total: matchedEntries.length })
        }
      }
    }

    const poolSize = Math.min(UPLOAD_CONCURRENCY, Math.max(1, matchedEntries.length))
    await Promise.all(Array.from({ length: poolSize }, () => worker()))

    setIsUploading(false)
    if (failures.length > 0) {
      setUploadFailures(failures)
    }

    onApply({
      audioByQuestionNumber,
      questionImageByNumber,
      optionImageByQuestionAndLabel,
      sharedPoolImageByFormatAndKey,
      excelPreview,
      onlyFillEmpty,
    })

    if (failures.length === 0) {
      onClose()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex justify-end"
      onClick={() => !isUploading && onClose()}
    >
      <div
        className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 m-0 truncate">
                Nhập nhanh đề thi (Thư mục Ảnh/Audio &amp; Excel)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 m-0">
                Chọn cả thư mục chứa audio, ảnh đặt tên chuẩn và/hoặc file Excel (.xlsx) để tự động điền vào {totalPartCount} phần.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Action Picker Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => folderInputRef.current?.click()}
              className="p-3.5 rounded-2xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/50 hover:bg-emerald-50 text-left transition cursor-pointer space-y-1.5"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                <FolderUp className="w-4 h-4" />
              </div>
              <div className="text-xs font-extrabold text-emerald-950">Chọn cả thư mục</div>
              <div className="text-[11px] text-emerald-700/90 leading-snug">
                Tự quét toàn bộ ảnh, audio &amp; file .xlsx bên trong
              </div>
            </button>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => filesInputRef.current?.click()}
              className="p-3.5 rounded-2xl border border-slate-200 hover:border-sky-400 bg-white hover:bg-sky-50/40 text-left transition cursor-pointer space-y-1.5"
            >
              <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                <Upload className="w-4 h-4" />
              </div>
              <div className="text-xs font-extrabold text-slate-900">Chọn nhiều tệp lẻ</div>
              <div className="text-[11px] text-slate-500 leading-snug">
                Chọn nhiều .mp3, .jpg, .png hoặc file .xlsx
              </div>
            </button>

            <button
              type="button"
              disabled={isDownloadingTemplate}
              onClick={() => void handleDownloadTemplate()}
              className="p-3.5 rounded-2xl border border-slate-200 hover:border-amber-400 bg-white hover:bg-amber-50/40 text-left transition cursor-pointer space-y-1.5"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                {isDownloadingTemplate ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </div>
              <div className="text-xs font-extrabold text-slate-900">Tải file mẫu Excel</div>
              <div className="text-[11px] text-slate-500 leading-snug">
                Sẵn {exam.totalQuestions} dòng câu hỏi HSK {exam.hskLevel}, 4 kho A–F &amp; hướng dẫn
              </div>
            </button>

            {/* Hidden Folder Input */}
            <input
              ref={folderInputRef}
              type="file"
              multiple
              // @ts-expect-error webkitdirectory is supported by Chromium/Edge/Firefox/Safari
              webkitdirectory=""
              className="hidden"
              onChange={(e) => {
                void processSelectedFiles(e.target.files)
                e.target.value = ''
              }}
            />

            {/* Hidden Multi-File Input */}
            <input
              ref={filesInputRef}
              type="file"
              multiple
              accept=".xlsx,.mp3,.wav,.ogg,.m4a,.jpg,.jpeg,.png,.webp,.gif"
              className="hidden"
              onChange={(e) => {
                void processSelectedFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </div>

          {/* Collapsible Naming Guide */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-slate-700 hover:bg-slate-100/70 transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Quy ước đặt tên file để hệ thống tự khớp 100%</span>
              </span>
              {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showGuide && (
              <div className="px-3.5 pb-3.5 pt-1 text-xs text-slate-600 space-y-1.5 border-t border-slate-200/70">
                <div>
                  <strong className="text-slate-800">
                    Audio Câu 1–{listeningQuestionCount || 20}:
                  </strong>{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">1.mp3</code> ..{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">
                    {listeningQuestionCount || 20}.mp3
                  </code>{' '}
                  (hoặc{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">q1.mp3</code>,{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">cau1.mp3</code>,{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">audio/1.mp3</code>)
                </div>
                <div>
                  <strong className="text-slate-800">Ảnh đáp án Nghe P1 (Câu 1–5):</strong>{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">1A.jpg</code>,{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">1B.jpg</code>,{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">1C.jpg</code> ..{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">5C.png</code> (hoặc{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">q1_a.jpg</code>)
                </div>
                <div>
                  <strong className="text-slate-800">Kho 6 tranh Nghe P3 (A–F):</strong>{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">nghe3_A.jpg</code> ..{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">nghe3_F.jpg</code> (hoặc thư mục con{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">nghe3/A.jpg</code>,{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">l3_A.png</code>)
                </div>
                <div>
                  <strong className="text-slate-800">Kho 6 tranh Đọc P1 (A–F):</strong>{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">doc1_A.jpg</code> ..{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200">doc1_F.jpg</code> (hoặc thư mục con{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">doc1/A.jpg</code>,{' '}
                  <code className="px-1 rounded bg-white border border-slate-200">r1_A.png</code>)
                </div>
                {hasWritingSection && (
                  <div>
                    <strong className="text-slate-800">Phần Viết (Điền chữ Hán):</strong>{' '}
                    Trong Excel điền câu chữ Hán ở cột <em>Nội dung</em>, Pinyin tùy chọn ở cột <em>Pinyin</em> và chữ Hán đáp án ở cột <em>Đáp án đúng</em> (nhiều đáp án ngăn cách bởi{' '}
                    <code className="px-1 rounded bg-white border border-slate-200">|</code>, VD:{' '}
                    <code className="px-1 rounded bg-white border border-slate-200">茶|绿茶</code>).
                  </div>
                )}
                <div className="text-[11px] text-emerald-700 font-medium pt-0.5">
                  Mẹo: Đặt file <strong>.xlsx</strong> chung thư mục với ảnh &amp; audio để nhập cả chữ, đáp án lẫn media chỉ trong 1 lần chọn!
                </div>
              </div>
            )}
          </div>

          {/* Alerts */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {uploadFailures.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Một số tệp không tải lên được (các tệp còn lại đã được áp dụng):</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {uploadFailures.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {isParsingExcel && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs font-semibold text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>Đang phân tích file Excel {excelFile?.name}...</span>
            </div>
          )}

          {/* Live Summary Stats */}
          {(stagedFiles.length > 0 || excelPreview) && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Kết quả nhận diện tự động
                </span>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={handleClearSelection}
                  className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Xóa danh sách chọn
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80">
                  <div className="text-[11px] font-semibold text-sky-700">Audio khớp</div>
                  <div className="text-lg font-black text-sky-900 tabular-nums">{stats.audioMatched}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                  <div className="text-[11px] font-semibold text-emerald-700">Ảnh đáp án P1</div>
                  <div className="text-lg font-black text-emerald-900 tabular-nums">{stats.optionImgMatched}</div>
                </div>
                <div className="p-3 rounded-xl bg-violet-50/70 border border-violet-200/80">
                  <div className="text-[11px] font-semibold text-violet-700">Ảnh kho A–F</div>
                  <div className="text-lg font-black text-violet-900 tabular-nums">{stats.poolImgMatched}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                  <div className="text-[11px] font-semibold text-amber-800">Câu từ Excel</div>
                  <div className="text-lg font-black text-amber-950 tabular-nums">{stats.excelQCount}</div>
                </div>
              </div>

              {/* Excel Preview Pill */}
              {excelPreview && (
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-emerald-900">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{excelFile?.name}</span>
                    <span className="ml-auto px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[11px] text-emerald-700 whitespace-nowrap">
                      {stats.excelQCount} câu · {stats.excelPoolCount} mục kho A–F
                    </span>
                  </div>
                  {excelPreview.warnings.length > 0 && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 space-y-0.5">
                      {excelPreview.warnings.map((w, idx) => (
                        <div key={idx}>• {w}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Unmatched Media Files -> Manual Quick Dropdown Mapping */}
              {stats.unmatched > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{stats.unmatched} tệp chưa tự nhận diện — bạn có thể chọn vị trí gán nhanh hoặc bỏ qua:</span>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {mediaEntries
                      .filter((e) => !e.target)
                      .map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {entry.mediaType === 'AUDIO' ? (
                              <Volume2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-800 truncate" title={entry.relativePath}>
                              {entry.relativePath}
                            </span>
                          </div>
                          <select
                            value=""
                            onChange={(e) => handleManualAssign(entry.id, e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 max-w-[230px]"
                          >
                            <option value="">— Bỏ qua tệp này —</option>
                            {(entry.mediaType === 'AUDIO' ? audioSlotOptions : imageSlotOptions).map((slot) => (
                              <option key={slot.slotKey} value={slot.slotKey}>
                                {slot.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Matched Media Preview List */}
              {stats.totalMatchedMedia > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{stats.totalMatchedMedia} tệp media đã khớp tự động:</span>
                  </div>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {mediaEntries
                      .filter((e) => e.target !== null)
                      .map((entry) => (
                        <div
                          key={entry.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50/70"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {entry.mediaType === 'AUDIO' ? (
                              <Volume2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                            <span className="text-slate-700 font-medium truncate" title={entry.relativePath}>
                              {entry.file.name}
                            </span>
                          </div>
                          <select
                            value={entry.target?.slotKey || ''}
                            onChange={(e) => handleManualAssign(entry.id, e.target.value)}
                            className="px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50/60 text-emerald-800 text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500 max-w-[230px]"
                          >
                            <option value="">— Bỏ qua —</option>
                            {(entry.mediaType === 'AUDIO' ? audioSlotOptions : imageSlotOptions).map((slot) => (
                              <option key={slot.slotKey} value={slot.slotKey}>
                                {slot.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {ignoredFiles.length > 0 && (
                <p className="text-[11px] text-slate-400 m-0">
                  Đã bỏ qua {ignoredFiles.length} tệp không phải ảnh/audio/Excel.
                </p>
              )}

              {/* Overwrite Option */}
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={onlyFillEmpty}
                  onChange={(e) => setOnlyFillEmpty(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Chỉ điền vào các ô đang trống (giữ nguyên dữ liệu bạn đã nhập tay trước đó)</span>
              </label>
            </div>
          )}

          {/* Upload Progress Bar */}
          {isUploading && uploadProgress.total > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                  <span>Đang tải lên máy chủ...</span>
                </span>
                <span className="tabular-nums">
                  {uploadProgress.done} / {uploadProgress.total} tệp
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-emerald-200/70 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{
                    width: `${Math.round((uploadProgress.done / uploadProgress.total) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs sm:text-sm font-bold cursor-pointer transition"
          >
            Đóng
          </button>

          <button
            type="button"
            disabled={!canApply}
            onClick={() => void handleUploadAndApply()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer disabled:cursor-not-allowed"
          >
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {isUploading
                ? 'Đang tải & áp dụng...'
                : `Tải lên & Điền vào đề (${stats.totalMatchedMedia} tệp${stats.excelQCount > 0 ? ` + ${stats.excelQCount} câu` : ''})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
