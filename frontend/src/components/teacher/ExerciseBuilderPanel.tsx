import React, { useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckSquare,
  Divide,
  FileText,
  GripVertical,
  HelpCircle,
  MoveDown,
  MoveUp,
  Pencil,
  Save,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import type { QuestionItem } from '../../api/question'

export interface SelectedQuestionConfig {
  questionId: number
  points: number
  sortOrder: number
}

interface ExerciseBuilderPanelProps {
  editingExerciseId: number | null
  title: string
  onTitleChange: (value: string) => void
  description: string
  onDescriptionChange: (value: string) => void
  bankQuestions: QuestionItem[]
  selectedConfigs: SelectedQuestionConfig[]
  onToggleSelectQuestion: (questionId: number) => void
  onSelectMultipleQuestions: (questionIds: number[]) => void
  onDeselectMultipleQuestions: (questionIds: number[]) => void
  onClearSelectedQuestions: () => void
  onPointChange: (questionId: number, pointStr: string) => void
  onDistributePoints: (targetTotal: number) => void
  onMoveOrder: (index: number, direction: 'UP' | 'DOWN') => void
  onReorderByDrag: (fromIndex: number, toIndex: number) => void
  onRemoveFromSelected: (questionId: number) => void
  formErrors: string[]
  submitting: boolean
  submittingAction: 'DRAFT' | 'READY' | null
  onClose: () => void
  onSaveAsDraft: () => void
  onSaveAndAssign: () => void
}

const QUESTION_TYPE_LABELS: Record<QuestionItem['type'], string> = {
  MCQ: 'Trắc nghiệm',
  FILL: 'Điền khuyết',
  MATCH: 'Ghép cặp',
  ORDER: 'Sắp xếp',
}

const QUESTION_TYPE_BADGE: Record<QuestionItem['type'], string> = {
  MCQ: 'bg-sky-50 text-sky-700 border-sky-200',
  FILL: 'bg-amber-50 text-amber-700 border-amber-200',
  MATCH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ORDER: 'bg-purple-50 text-purple-700 border-purple-200',
}

const naturalCollator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

function detectHskLevel(q: QuestionItem): number | null {
  if (q.hskLevel && q.hskLevel >= 1 && q.hskLevel <= 9) {
    return q.hskLevel
  }
  const match = q.content.match(/HSK\s*([1-9])/i)
  return match ? Number(match[1]) : null
}

function detectQuestionGroup(q: QuestionItem): string {
  const bracketMatch = q.content.match(/^\[([^\]]+)\]/)
  if (bracketMatch) {
    const raw = bracketMatch[1].trim()
    const cleaned = raw
      .replace(/\s*[-–—]\s*(Câu|Mẫu|Bài)\s*\d+.*$/i, '')
      .replace(/\s+(Câu|Mẫu)\s*\d+.*$/i, '')
      .trim()
    if (cleaned) return cleaned
  }
  const hsk = detectHskLevel(q)
  return hsk ? `HSK ${hsk}` : 'Câu hỏi chung'
}

export const ExerciseBuilderPanel: React.FC<ExerciseBuilderPanelProps> = ({
  editingExerciseId,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  bankQuestions,
  selectedConfigs,
  onToggleSelectQuestion,
  onSelectMultipleQuestions,
  onDeselectMultipleQuestions,
  onClearSelectedQuestions,
  onPointChange,
  onDistributePoints,
  onMoveOrder,
  onReorderByDrag,
  onRemoveFromSelected,
  formErrors,
  submitting,
  submittingAction,
  onClose,
  onSaveAsDraft,
  onSaveAndAssign,
}) => {
  // Bộ lọc Ngân hàng câu hỏi
  const [bankSearch, setBankSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionItem['type']>('ALL')
  const [hskFilter, setHskFilter] = useState<'ALL' | number>('ALL')

  // Chia đều điểm hàng loạt
  const [equalTotalInput, setEqualTotalInput] = useState('10')

  // Kéo-thả sắp xếp thứ tự
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  const selectedIdSet = useMemo(
    () => new Set(selectedConfigs.map((c) => c.questionId)),
    [selectedConfigs]
  )

  const questionMap = useMemo(() => {
    const map = new Map<number, QuestionItem>()
    for (const q of bankQuestions) {
      map.set(q.id, q)
    }
    return map
  }, [bankQuestions])

  // Các cấp HSK có mặt trong ngân hàng câu hỏi
  const availableHskLevels = useMemo(() => {
    const set = new Set<number>()
    for (const q of bankQuestions) {
      const lvl = detectHskLevel(q)
      if (lvl) set.add(lvl)
    }
    return Array.from(set).sort((a, b) => a - b)
  }, [bankQuestions])

  // Lọc và sắp xếp tự nhiên theo tên/bộ đề (Câu 1 -> Câu 2 -> ... Câu 35)
  const filteredBankQuestions = useMemo(() => {
    const keyword = bankSearch.trim().toLowerCase()
    return bankQuestions
      .filter((q) => {
        if (typeFilter !== 'ALL' && q.type !== typeFilter) return false
        if (hskFilter !== 'ALL' && detectHskLevel(q) !== hskFilter) return false
        if (keyword) {
          const inContent = q.content.toLowerCase().includes(keyword)
          const inType = q.type.toLowerCase().includes(keyword)
          const inTypeLabel = QUESTION_TYPE_LABELS[q.type].toLowerCase().includes(keyword)
          if (!inContent && !inType && !inTypeLabel) return false
        }
        return true
      })
      .sort((a, b) => {
        const groupCmp = naturalCollator.compare(detectQuestionGroup(a), detectQuestionGroup(b))
        if (groupCmp !== 0) return groupCmp
        const contentCmp = naturalCollator.compare(a.content, b.content)
        if (contentCmp !== 0) return contentCmp
        return a.id - b.id
      })
  }, [bankQuestions, bankSearch, typeFilter, hskFilter])

  // Gom nhóm theo bộ đề để giáo viên dễ chọn theo phần (HSK1 Đọc P2, P3...)
  const groupedBankQuestions = useMemo(() => {
    const groups = new Map<string, QuestionItem[]>()
    for (const q of filteredBankQuestions) {
      const groupName = detectQuestionGroup(q)
      const list = groups.get(groupName) || []
      list.push(q)
      groups.set(groupName, list)
    }
    return Array.from(groups.entries())
  }, [filteredBankQuestions])

  const allFilteredSelected =
    filteredBankQuestions.length > 0 &&
    filteredBankQuestions.every((q) => selectedIdSet.has(q.id))

  const handleToggleAllFiltered = () => {
    const ids = filteredBankQuestions.map((q) => q.id)
    if (allFilteredSelected) {
      onDeselectMultipleQuestions(ids)
    } else {
      onSelectMultipleQuestions(ids)
    }
  }

  const handleApplyEqualPoints = () => {
    const target = parseFloat(equalTotalInput)
    if (isNaN(target) || target <= 0) return
    onDistributePoints(target)
  }

  const currentTotalPoints = selectedConfigs.reduce(
    (sum, c) => sum + (c.points > 0 ? c.points : 0),
    0
  )

  const handleDragStart = (index: number, e: React.DragEvent<HTMLDivElement>) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(index))
  }

  const handleDragOver = (index: number, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (targetIndex: number, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (draggedIndex !== null && draggedIndex !== targetIndex) {
      onReorderByDrag(draggedIndex, targetIndex)
    }
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden flex flex-col lg:h-[calc(100vh-104px)] lg:min-h-[540px]">
      {/* 1. Header gọn */}
      <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 px-4 py-3 sm:px-5 flex items-center justify-between gap-3 text-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-lg bg-white/20 flex items-center justify-center">
            {editingExerciseId ? <Pencil className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
          </div>
          <h2 className="text-sm sm:text-base font-bold truncate">
            {editingExerciseId ? 'Chỉnh sửa bài tập' : 'Tạo bài tập mới'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 shrink-0 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition cursor-pointer"
          title="Đóng"
          aria-label="Đóng"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 2. Thông tin chung thu gọn 1 hàng trên desktop */}
      <div className="px-4 py-3 sm:px-5 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-2.5">
        {formErrors.length > 0 && (
          <div className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <ul className="list-disc list-inside text-xs text-rose-700 space-y-0.5">
              {formErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
            <label
              htmlFor="exercise-title-input"
              className="text-xs font-bold text-slate-700 whitespace-nowrap shrink-0"
            >
              Tên bài tập <span className="text-rose-500">*</span>
            </label>
            <input
              id="exercise-title-input"
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="VD: Kiểm tra 15 phút từ vựng HSK 1 - Tuần 2"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-semibold text-slate-900"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
            <label
              htmlFor="exercise-desc-input"
              className="text-xs font-bold text-slate-600 whitespace-nowrap shrink-0"
            >
              Mô tả <span className="font-normal text-slate-400">(tùy chọn)</span>
            </label>
            <input
              id="exercise-desc-input"
              type="text"
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Hướng dẫn ngắn gọn cho học sinh..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* 3. Khu vực chính 2 cột song song: Trái = Ngân hàng câu hỏi | Phải = Đã chọn */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        {/* CỘT TRÁI: NGÂN HÀNG CÂU HỎI */}
        <div className="flex flex-col min-h-[360px] lg:min-h-0 overflow-hidden bg-white">
          {/* Header & Bộ lọc cột trái */}
          <div className="px-4 py-3 border-b border-slate-100 space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Ngân hàng câu hỏi
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                  {filteredBankQuestions.length}/{bankQuestions.length}
                </span>
              </div>

              {filteredBankQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllFiltered}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    allFilteredSelected
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {allFilteredSelected ? (
                    <>
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>Bỏ chọn kết quả lọc</span>
                    </>
                  ) : (
                    <>
                      <Square className="w-3.5 h-3.5" />
                      <span>Chọn tất cả ({filteredBankQuestions.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Ô tìm kiếm + Lọc Loại + Lọc HSK */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Tìm câu hỏi, chủ đề..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {bankSearch && (
                  <button
                    type="button"
                    onClick={() => setBankSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Xóa từ khóa"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | QuestionItem['type'])}
                aria-label="Lọc theo loại câu hỏi"
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="ALL">Tất cả loại</option>
                <option value="MCQ">MCQ · Trắc nghiệm</option>
                <option value="FILL">FILL · Điền khuyết</option>
                <option value="MATCH">MATCH · Ghép cặp</option>
                <option value="ORDER">ORDER · Sắp xếp</option>
              </select>

              <select
                value={hskFilter}
                onChange={(e) =>
                  setHskFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                }
                aria-label="Lọc theo cấp HSK"
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="ALL">Mọi HSK</option>
                {(availableHskLevels.length > 0 ? availableHskLevels : [1, 2, 3, 4, 5, 6]).map(
                  (lvl) => (
                    <option key={lvl} value={lvl}>
                      HSK {lvl}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          {/* Danh sách câu hỏi (cuộn độc lập duy nhất của cột trái) */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
            {bankQuestions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Ngân hàng câu hỏi của bạn đang trống. Hãy tạo câu hỏi trước khi soạn bài tập.
              </div>
            ) : filteredBankQuestions.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-slate-500 font-medium">
                  Không tìm thấy câu hỏi phù hợp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBankSearch('')
                    setTypeFilter('ALL')
                    setHskFilter('ALL')
                  }}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              groupedBankQuestions.map(([groupName, groupItems]) => {
                const groupAllSelected = groupItems.every((q) => selectedIdSet.has(q.id))
                const showGroupHeader = groupedBankQuestions.length > 1
                return (
                  <div key={groupName} className="space-y-1.5">
                    {showGroupHeader && (
                      <div className="flex items-center justify-between px-1 pt-0.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                          {groupName} ({groupItems.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const ids = groupItems.map((q) => q.id)
                            if (groupAllSelected) {
                              onDeselectMultipleQuestions(ids)
                            } else {
                              onSelectMultipleQuestions(ids)
                            }
                          }}
                          className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        >
                          {groupAllSelected ? 'Bỏ nhóm' : 'Chọn cả nhóm'}
                        </button>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {groupItems.map((q) => {
                        const isSelected = selectedIdSet.has(q.id)
                        const hsk = detectHskLevel(q)
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => onToggleSelectQuestion(q.id)}
                            className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-300'
                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 transition ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'border border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug">
                                {q.content}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${QUESTION_TYPE_BADGE[q.type]}`}
                                >
                                  {q.type}
                                </span>
                                {hsk && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                    HSK {hsk}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* CỘT PHẢI: CÂU HỎI ĐÃ CHỌN (KÉO-THẢ & GÁN ĐIỂM) */}
        <div className="flex flex-col min-h-[320px] lg:min-h-0 overflow-hidden bg-slate-50/40">
          {/* Header cột phải + Chia đều điểm hàng loạt */}
          <div className="px-4 py-3 border-b border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Đã chọn
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                {selectedConfigs.length} câu
              </span>
            </div>

            {selectedConfigs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                  <span className="text-[11px] font-semibold text-slate-500 pl-2 pr-1">Tổng</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={equalTotalInput}
                    onChange={(e) => setEqualTotalInput(e.target.value)}
                    aria-label="Tổng điểm muốn chia đều"
                    className="w-12 px-1.5 py-0.5 text-xs font-bold text-slate-800 bg-white rounded border border-slate-200 text-center focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyEqualPoints}
                    className="inline-flex items-center gap-1 px-2 py-1 ml-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer transition"
                    title="Tự động chia đều tổng điểm cho tất cả câu đã chọn"
                  >
                    <Divide className="w-3 h-3" />
                    <span>Chia đều điểm</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClearSelectedQuestions}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                  title="Bỏ chọn toàn bộ câu hỏi"
                >
                  Xóa hết
                </button>
              </div>
            )}
          </div>

          {/* Danh sách câu đã chọn (cuộn độc lập duy nhất của cột phải) */}
          <div className="flex-1 overflow-y-auto px-4 py-3">
            {selectedConfigs.length === 0 ? (
              <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-4 text-slate-400">
                <FileText className="w-6 h-6 text-slate-300 mb-1.5" />
                <p className="text-xs font-medium text-slate-500">
                  Chưa chọn câu nào. Tick câu hỏi ở cột bên trái để thêm vào bài.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedConfigs.map((cfg, idx) => {
                  const q = questionMap.get(cfg.questionId)
                  const isDragging = draggedIndex === idx
                  const isDragOver = dragOverIndex === idx && draggedIndex !== idx

                  return (
                    <div
                      key={cfg.questionId}
                      draggable
                      onDragStart={(e) => handleDragStart(idx, e)}
                      onDragOver={(e) => handleDragOver(idx, e)}
                      onDrop={(e) => handleDrop(idx, e)}
                      onDragEnd={handleDragEnd}
                      className={`px-2.5 py-2 bg-white border rounded-xl flex items-center gap-2 transition ${
                        isDragging
                          ? 'opacity-50 border-emerald-400 shadow-md'
                          : isDragOver
                          ? 'border-emerald-500 ring-2 ring-emerald-200 bg-emerald-50/30'
                          : 'border-slate-200 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      {/* Tay nắm kéo-thả */}
                      <div
                        className="p-1 text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing shrink-0"
                        title="Kéo thả để đổi thứ tự"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>

                      <span className="w-5 h-5 rounded-md bg-emerald-50 text-emerald-700 font-extrabold text-[11px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          {q ? q.content : `Câu hỏi #${cfg.questionId}`}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] font-semibold text-slate-400">
                            {q ? `${q.type} · ${QUESTION_TYPE_LABELS[q.type]}` : 'Trắc nghiệm'}
                          </span>
                        </div>
                      </div>

                      {/* Ô nhập điểm gọn */}
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          step="0.5"
                          min="0.1"
                          value={cfg.points}
                          onChange={(e) => onPointChange(cfg.questionId, e.target.value)}
                          aria-label={`Điểm câu ${idx + 1}`}
                          className="w-14 px-1.5 py-1 text-xs font-bold text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="text-[11px] text-slate-400 font-medium">đ</span>
                      </div>

                      {/* Mũi tên lên/xuống + xóa */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveOrder(idx, 'UP')}
                          disabled={idx === 0}
                          className="p-1 text-slate-400 hover:text-emerald-600 disabled:opacity-25 transition cursor-pointer disabled:cursor-default"
                          title="Đưa lên trên"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveOrder(idx, 'DOWN')}
                          disabled={idx === selectedConfigs.length - 1}
                          className="p-1 text-slate-400 hover:text-emerald-600 disabled:opacity-25 transition cursor-pointer disabled:cursor-default"
                          title="Đưa xuống dưới"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFromSelected(cfg.questionId)}
                          className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                          title="Bỏ khỏi bài tập"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Footer cố định: Thống kê luôn hiển thị bên trái + Hủy / Lưu nháp / Giao bài bên phải */}
      <div className="px-4 py-3 sm:px-5 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-xs sm:text-sm">
          <span className="font-bold text-slate-800">{selectedConfigs.length} câu</span>
          <span className="text-slate-300">&bull;</span>
          <span className="font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
            {currentTotalPoints.toFixed(1)} điểm
          </span>
          {selectedConfigs.length > 0 && (
            <span className="hidden md:inline text-[11px] text-slate-400 ml-1">
              Kéo biểu tượng đầu dòng để đổi thứ tự
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer whitespace-nowrap"
          >
            Hủy
          </button>

          <button
            type="button"
            onClick={onSaveAsDraft}
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs sm:text-sm font-bold rounded-xl transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {submitting && submittingAction === 'DRAFT' ? (
              <div className="w-3.5 h-3.5 border-2 border-amber-700 border-t-transparent rounded-full animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Lưu nháp</span>
          </button>

          <button
            type="button"
            onClick={onSaveAndAssign}
            disabled={submitting || selectedConfigs.length === 0}
            title={
              selectedConfigs.length === 0
                ? 'Hãy chọn ít nhất 1 câu hỏi để sẵn sàng giao bài'
                : 'Lưu bài ở trạng thái Sẵn sàng giao và chọn lớp'
            }
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm transition disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            {submitting && submittingAction === 'READY' ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Giao bài</span>
          </button>
        </div>
      </div>
    </div>
  )
}
