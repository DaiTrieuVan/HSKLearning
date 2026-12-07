import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  FileCheck,
  Plus,
  Pencil,
  Trash2,
  FileText,
  X,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  PenLine,
  Mic,
  ArrowLeft,
  FolderOpen,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getHsk30Exams,
  createHsk30ExamFromTemplate,
  deleteHsk30Exam,
  seedSampleHsk30Exam,
  EXAM_DIFFICULTY_OPTIONS,
  getExamDifficultyMeta,
  type ExamDifficultyLevel,
  type Hsk30ExamListItem,
} from '../../api/hsk30'
import {
  HskLevelFolderGrid,
  HSK_LEVEL_FOLDERS,
  type HskLevelFolderCount,
  type SupportedHskLevel,
} from '../../components/hsk/HskLevelFolderGrid'

const PAGE_SIZE = 12

const LEVEL_BANNER_STYLES: Record<number, { gradient: string; accent: string }> = {
  1: { gradient: 'from-lime-500 via-emerald-500 to-emerald-600', accent: 'text-emerald-600' },
  2: { gradient: 'from-sky-400 via-sky-500 to-blue-600', accent: 'text-sky-600' },
  3: { gradient: 'from-violet-400 via-purple-500 to-indigo-600', accent: 'text-violet-600' },
  4: { gradient: 'from-amber-400 via-orange-500 to-rose-500', accent: 'text-orange-600' },
}

const parseLevelParam = (raw: string | null): SupportedHskLevel | null => {
  if (raw === '1') return 1
  if (raw === '2') return 2
  if (raw === '3') return 3
  if (raw === '4') return 4
  return null
}

export const Hsk30ExamManagementPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedLevel = parseLevelParam(searchParams.get('level'))

  const [examsByLevel, setExamsByLevel] = useState<Record<number, Hsk30ExamListItem[]>>({
    1: [],
    2: [],
    3: [],
    4: [],
  })
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'READY' | 'DRAFT'>('ALL')
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | ExamDifficultyLevel>('ALL')
  const [currentPage, setCurrentPage] = useState<number>(1)

  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSeeding, setIsSeeding] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Inline Create-from-Template Panel (No Modal)
  const [showTemplateCreator, setShowTemplateCreator] = useState<boolean>(false)
  const [createLevel, setCreateLevel] = useState<number>(1)
  const [createDifficulty, setCreateDifficulty] = useState<ExamDifficultyLevel>('STANDARD')
  const [createIncludeSpeaking, setCreateIncludeSpeaking] = useState<boolean>(true)
  const [newExamTitle, setNewExamTitle] = useState<string>('Đề thi thử HSK 1 - Chuẩn 3.0')
  const [prefillSample, setPrefillSample] = useState<boolean>(false)
  const [isCreatingTemplate, setIsCreatingTemplate] = useState<boolean>(false)

  // Inline Delete Confirmation (No Modal)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  // Trang /hsk30/exams là Kho đề chung toàn hệ thống -> CHỈ ADMIN được quản lý (tạo/sửa/xóa)
  const isAdmin = Boolean(user?.roles?.includes('ADMIN'))
  const isTeacherOrAdmin = isAdmin

  const handleSelectLevelFolder = (lvl: SupportedHskLevel | null) => {
    setSearchQuery('')
    setStatusFilter('ALL')
    setDifficultyFilter('ALL')
    setCurrentPage(1)
    setConfirmDeleteId(null)
    const next = new URLSearchParams(searchParams)
    if (lvl) {
      next.set('level', String(lvl))
    } else {
      next.delete('level')
    }
    setSearchParams(next, { replace: false })
  }

  const fetchAllLevels = async () => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    try {
      const [lvl1, lvl2, lvl3, lvl4] = await Promise.all([
        getHsk30Exams(user.token, 1, isTeacherOrAdmin, 'ALL'),
        getHsk30Exams(user.token, 2, isTeacherOrAdmin, 'ALL'),
        getHsk30Exams(user.token, 3, isTeacherOrAdmin, 'ALL'),
        getHsk30Exams(user.token, 4, isTeacherOrAdmin, 'ALL'),
      ])
      setExamsByLevel({ 1: lvl1, 2: lvl2, 3: lvl3, 4: lvl4 })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể tải danh sách đề thi HSK 3.0'
      setError(msg)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void fetchAllLevels()
  }, [user, isTeacherOrAdmin])

  useEffect(() => {
    setCurrentPage(1)
  }, [selectedLevel, searchQuery, statusFilter, difficultyFilter])

  const countsByLevel = useMemo<Record<number, HskLevelFolderCount>>(() => {
    const out: Record<number, HskLevelFolderCount> = {}
    for (const lvl of [1, 2, 3, 4]) {
      const list = examsByLevel[lvl] || []
      const draftCount = isTeacherOrAdmin ? list.filter((e) => e.status === 'DRAFT').length : 0
      out[lvl] = {
        total: list.length,
        draftCount,
        readyCount: list.length - draftCount,
      }
    }
    return out
  }, [examsByLevel, isTeacherOrAdmin])

  const totalAllExams = useMemo(
    () =>
      (examsByLevel[1]?.length || 0) +
      (examsByLevel[2]?.length || 0) +
      (examsByLevel[3]?.length || 0) +
      (examsByLevel[4]?.length || 0),
    [examsByLevel]
  )

  const isGlobalSearching = selectedLevel === null && searchQuery.trim().length > 0

  const filteredExams = useMemo(() => {
    const source =
      selectedLevel !== null
        ? examsByLevel[selectedLevel] || []
        : [
            ...(examsByLevel[1] || []),
            ...(examsByLevel[2] || []),
            ...(examsByLevel[3] || []),
            ...(examsByLevel[4] || []),
          ]

    const q = searchQuery.trim().toLowerCase()
    return source.filter((exam) => {
      if (statusFilter !== 'ALL' && exam.status !== statusFilter) return false
      if (difficultyFilter !== 'ALL' && (exam.difficultyLevel || 'STANDARD') !== difficultyFilter) {
        return false
      }
      if (q && !exam.title.toLowerCase().includes(q)) return false
      return true
    })
  }, [examsByLevel, selectedLevel, searchQuery, statusFilter, difficultyFilter])

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const pagedExams = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredExams.slice(start, start + PAGE_SIZE)
  }, [filteredExams, safePage])

  const handleSeedSampleExam = async () => {
    if (!user || isSeeding) return
    setIsSeeding(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const created = await seedSampleHsk30Exam(user.token)
      setSuccessMessage(`Đã tạo thành công: "${created.title}" với 40 câu hỏi chuẩn hóa!`)
      await fetchAllLevels()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi tạo đề thi mẫu.'
      setError(msg)
    } finally {
      setIsSeeding(false)
    }
  }

  const handleSelectCreateLevel = (lvl: number) => {
    setCreateLevel(lvl)
    setNewExamTitle((prev) => {
      const trimmed = prev.trim()
      if (!trimmed || /^Đề thi thử HSK \d+ - Chuẩn 3\.0$/.test(trimmed)) {
        return `Đề thi thử HSK ${lvl} - Chuẩn 3.0`
      }
      return prev
    })
    if (lvl !== 1) {
      setPrefillSample(false)
    }
  }

  const handleOpenTemplateCreator = (targetLevel?: number) => {
    const lvl = targetLevel ?? selectedLevel ?? 1
    handleSelectCreateLevel(lvl)
    setShowTemplateCreator(true)
    setError(null)
  }

  const handleCreateFromTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || isCreatingTemplate) return
    if (!newExamTitle.trim()) {
      setError('Vui lòng nhập tên đề thi trước khi khởi tạo.')
      return
    }

    setIsCreatingTemplate(true)
    setError(null)
    setSuccessMessage(null)
    try {
      const isHsk4Full = createLevel === 4 && createIncludeSpeaking
      const isHsk3Full = createLevel === 3 && createIncludeSpeaking
      const timeLimitMinutes =
        isHsk4Full ? 105 : createLevel === 4 ? 85 : isHsk3Full ? 98 : createLevel === 3 ? 73 : createLevel === 2 ? 60 : 40
      const passingScore = createLevel >= 2 ? 180 : 120
      const created = await createHsk30ExamFromTemplate(
        {
          hskLevel: createLevel,
          title: newExamTitle.trim(),
          timeLimitMinutes,
          passingScore,
          prefillSampleContent: createLevel === 1 ? prefillSample : false,
          difficultyLevel: createDifficulty,
          includeSpeaking: createLevel >= 3 ? createIncludeSpeaking : false,
        },
        user.token
      )
      navigate(`/hsk30/exams/${created.id}/edit`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Không thể khởi tạo khung đề thi HSK ${createLevel}`
      setError(msg)
    } finally {
      setIsCreatingTemplate(false)
    }
  }

  const handleDeleteExam = async (examId: number) => {
    if (!user || deletingId) return
    setDeletingId(examId)
    setError(null)
    try {
      await deleteHsk30Exam(examId, user.token)
      setConfirmDeleteId(null)
      setSuccessMessage('Đã xóa đề thi thành công.')
      await fetchAllLevels()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa đề thi'
      setError(msg)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4 sm:space-y-5 text-slate-800 pb-10">
      {/* Compact Header Row: Breadcrumb / Title + Admin Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {selectedLevel !== null ? (
            <>
              <button
                type="button"
                onClick={() => handleSelectLevelFolder(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Tất cả cấp độ</span>
              </button>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight m-0 truncate">
                Thư mục HSK {selectedLevel}
              </h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                HSK 3.0
              </span>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight m-0">
                    Kho đề thi chuẩn HSK 3.0
                  </h1>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                    HSK 1 · 2 · 3 · 4
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chọn cấp độ HSK bên dưới để mở thư mục đề thi tương ứng
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isTeacherOrAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (showTemplateCreator) {
                    setShowTemplateCreator(false)
                  } else {
                    handleOpenTemplateCreator()
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>
                  {selectedLevel ? `Tạo đề HSK ${selectedLevel}` : 'Tạo đề từ mẫu chuẩn'}
                </span>
              </button>

              {(selectedLevel === null || selectedLevel === 1) && (
                <button
                  type="button"
                  onClick={handleSeedSampleExam}
                  disabled={isSeeding}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-emerald-700 border border-emerald-200 font-semibold text-xs sm:text-sm transition shadow-xs disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {isSeeding ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Sparkles className="w-4 h-4 shrink-0" />
                  )}
                  <span>Đề mẫu sẵn HSK 1</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Quick Level Switcher Tabs (when inside a level folder) */}
      {selectedLevel !== null && (
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/70">
          {HSK_LEVEL_FOLDERS.map((f) => {
            const isActive = selectedLevel === f.level
            const cnt = countsByLevel[f.level]?.total ?? 0
            return (
              <button
                key={f.level}
                type="button"
                onClick={() => handleSelectLevelFolder(f.level)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-emerald-700 shadow-xs border border-emerald-200/70'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{f.title}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {cnt}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Compact Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 pb-1 border-b border-slate-200/80">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              selectedLevel
                ? `Tìm đề trong HSK ${selectedLevel}...`
                : 'Tìm nhanh đề thi trong tất cả cấp độ...'
            }
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Xóa từ khóa"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {(selectedLevel !== null || isGlobalSearching) && (
          <>
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as 'ALL' | ExamDifficultyLevel)}
              aria-label="Lọc theo mức độ khó"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="ALL">Tất cả mức độ</option>
              {EXAM_DIFFICULTY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {isTeacherOrAdmin && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'READY' | 'DRAFT')}
                aria-label="Lọc theo trạng thái đề thi"
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="READY">Đã xuất bản</option>
                <option value="DRAFT">Bản nháp</option>
              </select>
            )}
          </>
        )}

        <span className="ml-auto text-xs text-slate-500 font-semibold whitespace-nowrap">
          {selectedLevel !== null || isGlobalSearching
            ? `${filteredExams.length} đề thi`
            : `Tổng ${totalAllExams} đề thi`}
        </span>
      </div>

      {/* Inline Create-from-Template Panel (No Modal) */}
      {isTeacherOrAdmin && showTemplateCreator && (
        <form
          onSubmit={handleCreateFromTemplate}
          className="bg-white rounded-2xl border-2 border-emerald-200 shadow-sm p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Khởi tạo khung đề thi chuẩn HSK {createLevel} (Bản 3.0)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {createLevel === 4
                    ? createIncludeSpeaking
                      ? 'Tạo sẵn 4 kỹ năng đầy đủ (Nghe 32 câu A–D + Đọc 32 câu + Viết 6 câu gồm Đoạn văn ≥ 80 chữ + Bài Nói cấp 4 gồm 5 câu), 75 khung câu hỏi.'
                      : 'Tạo sẵn 3 kỹ năng Thi viết (Nghe 32 câu A–D + Đọc 32 câu gồm Chọn câu điền đoạn + Viết 6 câu gồm Đoạn văn ≥ 80 chữ), 70 khung câu hỏi.'
                    : createLevel === 3
                      ? createIncludeSpeaking
                        ? 'Tạo sẵn 4 kỹ năng đầy đủ (Nghe 30 + Đọc 30 + Viết 10 + Bài Nói 15 câu), 14 nhóm phần và 85 khung câu hỏi.'
                        : 'Tạo sẵn 3 kỹ năng Thi viết (Nghe 30 câu + Đọc 30 câu + Viết 10 câu gồm Đặt câu AI), 11 nhóm phần và 70 khung câu hỏi.'
                      : createLevel === 2
                        ? 'Tạo sẵn 3 kỹ năng (Nghe 25 câu + Đọc 25 câu + Viết 10 câu), 10 phần nhỏ và 60 khung câu hỏi — bạn chỉ cần thêm ảnh, audio và nội dung.'
                        : 'Tạo sẵn 2 kỹ năng (Nghe 20 câu + Đọc 20 câu), 8 phần nhỏ và 40 khung câu hỏi — bạn chỉ cần thêm ảnh, audio và hoàn thiện nội dung.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTemplateCreator(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Chọn cấp độ mẫu HSK
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleSelectCreateLevel(lvl)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      createLevel === lvl
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    HSK {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tên đề thi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newExamTitle}
                onChange={(e) => setNewExamTitle(e.target.value)}
                placeholder={
                  createLevel === 4
                    ? 'VD: Đề thi thử HSK 4 - Chuẩn 3.0 (Bộ đề 01)'
                    : createLevel === 3
                      ? 'VD: Đề thi thử HSK 3 - Chuẩn 3.0 (Bộ đề 01)'
                      : createLevel === 2
                        ? 'VD: Đề thi thử HSK 2 - Chuẩn 3.0 (Bộ đề 01)'
                        : 'VD: Đề kiểm tra HSK 1 - Lớp K12 (Bộ đề 01)'
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Mức độ khó của đề thi
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {EXAM_DIFFICULTY_OPTIONS.map((opt) => {
                const isSelected = createDifficulty === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCreateDifficulty(opt.value)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? opt.activeButtonClass
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-extrabold">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />
                      <span>{opt.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">{opt.shortHint}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {createLevel === 1 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setPrefillSample(false)}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  !prefillSample
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900">
                  Khung đề trống sẵn 8 phần / 40 câu (Khuyên dùng)
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Sẵn toàn bộ tiêu đề phần, hướng dẫn chuẩn HSK 1, kho 6 ô A–F và 40 khung câu trống để bạn tải ảnh, audio và nhập đề riêng.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPrefillSample(true)}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  prefillSample
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900">
                  Khung đề có sẵn ví dụ gợi ý (40 câu)
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Điền sẵn dữ liệu minh họa cho cả 8 phần để bạn tham khảo định dạng và chỉnh sửa trực tiếp thành đề của mình.
                </p>
              </button>
            </div>
          ) : createLevel === 2 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl border border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400 text-left">
                <div className="text-xs font-extrabold text-slate-900">
                  Khung đề trống sẵn 10 phần / 60 câu (Chuẩn HSK 2 · 3.0)
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Sẵn tiêu đề, hướng dẫn chuẩn HSK 2, 4 kho 6 ô A–F và 2 phần Viết điền chữ Hán tự chấm (trường Pinyin gợi ý tùy chọn).
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="text-xs font-extrabold text-slate-800">
                  Cấu trúc 3 kỹ năng chuẩn HSK 2 (3.0)
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-white border border-slate-200/80">
                    <div className="flex items-center gap-1 font-bold text-sky-700">
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>Nghe</span>
                    </div>
                    <div className="text-slate-600 font-semibold mt-0.5">25 câu · 100đ</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200/80">
                    <div className="flex items-center gap-1 font-bold text-emerald-700">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Đọc</span>
                    </div>
                    <div className="text-slate-600 font-semibold mt-0.5">25 câu · 100đ</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200/80">
                    <div className="flex items-center gap-1 font-bold text-violet-700">
                      <PenLine className="w-3.5 h-3.5 shrink-0" />
                      <span>Viết</span>
                    </div>
                    <div className="text-slate-600 font-semibold mt-0.5">10 câu · 100đ</div>
                  </div>
                </div>
              </div>
            </div>
          ) : createLevel === 3 ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setCreateIncludeSpeaking(true)}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    createIncludeSpeaking
                      ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">
                    HSK 3 Đầy đủ 4 kỹ năng — 85 câu / 98 phút (Khuyên dùng)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Gồm Thi viết 70 câu (300đ · Đạt ≥ 180) + Bài Nói cấp 3 gồm 15 câu (8 nhắc lại, 5 nhìn tranh, 2 trả lời mở · 100đ · Đạt ≥ 60).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCreateIncludeSpeaking(false)}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    !createIncludeSpeaking
                      ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">
                    HSK 3 Chỉ Thi viết 3 kỹ năng — 70 câu / 73 phút
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Dành cho đề luyện viết/đọc/nghe không yêu cầu micro (300 điểm · Đạt ≥ 180).
                  </p>
                </button>
              </div>

              <div className={`grid grid-cols-2 ${createIncludeSpeaking ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2 text-[11px]`}>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1 font-bold text-sky-700">
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                    <span>Nghe</span>
                  </div>
                  <div className="text-slate-600 font-semibold mt-0.5">30 câu · 100đ</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1 font-bold text-emerald-700">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Đọc</span>
                  </div>
                  <div className="text-slate-600 font-semibold mt-0.5">30 câu · 100đ</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1 font-bold text-violet-700">
                    <PenLine className="w-3.5 h-3.5 shrink-0" />
                    <span>Viết</span>
                  </div>
                  <div className="text-slate-600 font-semibold mt-0.5">10 câu · 100đ</div>
                </div>
                {createIncludeSpeaking && (
                  <div className="p-2 rounded-lg bg-rose-50/60 border border-rose-200/80">
                    <div className="flex items-center gap-1 font-bold text-rose-700">
                      <Mic className="w-3.5 h-3.5 shrink-0" />
                      <span>Nói (口语)</span>
                    </div>
                    <div className="text-slate-600 font-semibold mt-0.5">15 câu · 100đ</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setCreateIncludeSpeaking(true)}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    createIncludeSpeaking
                      ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">
                    HSK 4 Đầy đủ 4 kỹ năng — 75 câu / 105 phút (Khuyên dùng)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Gồm Thi viết 70 câu (4 đáp án A–D, chọn câu điền đoạn, 5 nhìn tranh đặt câu &amp; 1 đoạn văn ≥ 80 chữ · 300đ) + Bài Nói cấp 4 gồm 5 câu (2 nghe kể lại, 1 nhìn tranh, 2 trả lời mở · 100đ · Đạt ≥ 60).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCreateIncludeSpeaking(false)}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    !createIncludeSpeaking
                      ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">
                    HSK 4 Chỉ Thi viết 3 kỹ năng — 70 câu / 85 phút
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Dành cho đề luyện Nghe–Đọc–Viết không yêu cầu micro (300 điểm · Đạt ≥ 180).
                  </p>
                </button>
              </div>

              <div className={`grid grid-cols-2 ${createIncludeSpeaking ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2 text-[11px]`}>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1 font-bold text-sky-700">
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                    <span>Nghe</span>
                  </div>
                  <div className="text-slate-600 font-semibold mt-0.5">32 câu (A–D) · 100đ</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1 font-bold text-emerald-700">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Đọc</span>
                  </div>
                  <div className="text-slate-600 font-semibold mt-0.5">32 câu · 100đ</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1 font-bold text-violet-700">
                    <PenLine className="w-3.5 h-3.5 shrink-0" />
                    <span>Viết</span>
                  </div>
                  <div className="text-slate-600 font-semibold mt-0.5">6 câu (50+50đ) · 100đ</div>
                </div>
                {createIncludeSpeaking && (
                  <div className="p-2 rounded-lg bg-rose-50/60 border border-rose-200/80">
                    <div className="flex items-center gap-1 font-bold text-rose-700">
                      <Mic className="w-3.5 h-3.5 shrink-0" />
                      <span>Nói (口语)</span>
                    </div>
                    <div className="text-slate-600 font-semibold mt-0.5">5 câu · 100đ</div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              Cấu trúc tạo sẵn:{' '}
              <strong>
                {createLevel === 4
                  ? createIncludeSpeaking
                    ? '75 câu'
                    : '70 câu'
                  : createLevel === 3
                    ? createIncludeSpeaking
                      ? '85 câu'
                      : '70 câu'
                    : createLevel === 2
                      ? '60 câu'
                      : '40 câu'}
              </strong>{' '}
              ·{' '}
              <strong>
                {createLevel === 4
                  ? createIncludeSpeaking
                    ? '105 phút'
                    : '85 phút'
                  : createLevel === 3
                    ? createIncludeSpeaking
                      ? '98 phút'
                      : '73 phút'
                    : createLevel === 2
                      ? '60 phút'
                      : '40 phút'}
              </strong>{' '}
              ·{' '}
              <strong>
                {createLevel >= 3 && createIncludeSpeaking ? '400 điểm' : createLevel >= 2 ? '300 điểm' : '200 điểm'}
              </strong>{' '}
              (Lưu ở Bản nháp cho tới khi bạn xuất bản)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTemplateCreator(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreatingTemplate}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs disabled:opacity-60 cursor-pointer transition"
              >
                {isCreatingTemplate ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Khởi tạo & Mở trình biên tập</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Success / Error Alerts */}
      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5 sm:mt-0" />
            <span className="font-medium break-words">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-xs font-semibold hover:underline shrink-0 whitespace-nowrap cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5 sm:mt-0" />
            <span className="font-medium break-words">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold hover:underline shrink-0 whitespace-nowrap cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Folder Overview OR Compact 4-Column Exam Cards Grid */}
      {selectedLevel === null && !isGlobalSearching ? (
        <HskLevelFolderGrid
          countsByLevel={countsByLevel}
          loading={isLoading}
          onSelectLevel={(lvl) => handleSelectLevelFolder(lvl)}
          onQuickCreateLevel={isTeacherOrAdmin ? (lvl) => handleOpenTemplateCreator(lvl) : undefined}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse">
              <div className="h-24 bg-slate-200" />
              <div className="p-3.5 space-y-2">
                <div className="h-4 w-24 bg-slate-200 rounded" />
                <div className="h-4 w-full bg-slate-200 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredExams.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-6 sm:p-10 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
            <FileCheck className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {searchQuery.trim() || difficultyFilter !== 'ALL' || statusFilter !== 'ALL'
              ? 'Không tìm thấy đề thi phù hợp'
              : `Chưa có đề thi HSK ${selectedLevel}`}
          </h3>
          <p className="text-slate-500 text-xs sm:text-sm max-w-md mx-auto leading-relaxed">
            {searchQuery.trim() || difficultyFilter !== 'ALL' || statusFilter !== 'ALL'
              ? 'Thử đổi từ khóa hoặc đặt lại bộ lọc mức độ khó / trạng thái.'
              : isTeacherOrAdmin && selectedLevel
                ? selectedLevel === 4
                  ? 'Khởi tạo ngay khung đề thi chuẩn HSK 4 (75 câu đầy đủ 4 kỹ năng gồm Bài Nói cấp 4 hoặc 70 câu chỉ Thi viết với 4 đáp án A–D và bài luận ≥ 80 chữ).'
                  : selectedLevel === 3
                    ? 'Khởi tạo ngay khung đề thi chuẩn HSK 3 (85 câu đầy đủ 4 kỹ năng gồm Bài Nói hoặc 70 câu chỉ Thi viết) để hoàn thiện đề cho học sinh.'
                    : selectedLevel === 2
                      ? 'Khởi tạo ngay khung đề thi chuẩn HSK 2 (10 phần, 60 câu gồm Nghe, Đọc, Viết) để hoàn thiện đề cho học sinh.'
                      : 'Khởi tạo ngay khung đề thi chuẩn HSK 1 (8 phần, 40 câu) để tải ảnh, audio và hoàn thiện đề cho học sinh.'
                : 'Chưa có đề thi nào được xuất bản cho cấp độ này.'}
          </p>
          {!searchQuery.trim() && difficultyFilter === 'ALL' && statusFilter === 'ALL' && isTeacherOrAdmin && selectedLevel && (
            <button
              type="button"
              onClick={() => handleOpenTemplateCreator(selectedLevel)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tạo đề từ mẫu chuẩn HSK {selectedLevel}</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {pagedExams.map((exam) => {
              const canEdit = isAdmin || (isTeacherOrAdmin && user?.id === exam.ownerId)
              const isDraft = exam.status === 'DRAFT'
              const diffMeta = getExamDifficultyMeta(exam.difficultyLevel)
              const cardBannerTheme = LEVEL_BANNER_STYLES[exam.hskLevel] || LEVEL_BANNER_STYLES[1]

              return (
                <div
                  key={exam.id}
                  onClick={() => navigate(`/hsk30/exams/${exam.id}`)}
                  className="bg-white border border-slate-200 hover:border-emerald-400 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer"
                >
                  {/* Compact Visual Banner */}
                  <div
                    className={`relative h-24 bg-gradient-to-br ${cardBannerTheme.gradient} flex items-center justify-center select-none`}
                  >
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/25 text-white text-[10px] font-bold tracking-wide">
                      HSK {exam.hskLevel}
                    </span>

                    <div className="flex items-center gap-2 text-white drop-shadow-xs">
                      <span className="text-xl font-black tracking-tight">HSK</span>
                      <span
                        className={`w-7 h-7 rounded-full bg-white ${cardBannerTheme.accent} flex items-center justify-center text-base font-black shadow-xs`}
                      >
                        {exam.hskLevel}
                      </span>
                    </div>
                  </div>

                  {/* Compact White Body */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isTeacherOrAdmin ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                              isDraft
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isDraft ? 'Bản nháp' : 'Đã xuất bản'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 whitespace-nowrap">
                            <BookOpen className="w-3 h-3 shrink-0 text-slate-500" />
                            <span>{exam.totalQuestions} câu</span>
                          </span>
                        )}

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${diffMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${diffMeta.dotClass}`} />
                          <span>{diffMeta.label}</span>
                        </span>

                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium whitespace-nowrap">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{exam.timeLimitMinutes}p</span>
                        </span>
                      </div>

                      <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-emerald-700 transition line-clamp-2 leading-snug m-0">
                        {exam.title}
                      </h3>
                    </div>

                    {/* Teacher compact inline actions (stopPropagation so card click opens Overview) */}
                    {canEdit && (
                      <div
                        className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {confirmDeleteId === exam.id ? (
                          <div className="flex items-center gap-1.5 w-full">
                            <button
                              type="button"
                              disabled={deletingId === exam.id}
                              onClick={() => void handleDeleteExam(exam.id)}
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              {deletingId === exam.id ? 'Đang xóa...' : 'Xác nhận xóa'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/hsk30/exams/${exam.id}/edit`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 text-[11px] font-bold transition cursor-pointer"
                            >
                              <Pencil className="w-3 h-3 shrink-0" />
                              <span>{isDraft ? 'Soạn tiếp' : 'Sửa'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(exam.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Xóa đề thi"
                              aria-label="Xóa đề thi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Pagination (when > 12 exams) */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                aria-label="Trang trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                    page === safePage
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                aria-label="Trang sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <span className="ml-2 text-xs text-slate-500 font-medium">
                Trang {safePage}/{totalPages} ({filteredExams.length} đề)
              </span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
