import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Headphones,
  Play,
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
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getHsk30Exams,
  createHsk30ExamFromTemplate,
  deleteHsk30Exam,
  seedSampleHsk30Exam,
  type Hsk30ExamListItem,
} from '../../api/hsk30'

export const Hsk30ExamManagementPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [exams, setExams] = useState<Hsk30ExamListItem[]>([])
  const [selectedLevel, setSelectedLevel] = useState<number>(1)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSeeding, setIsSeeding] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Inline Create-from-Template Panel (No Modal)
  const [showTemplateCreator, setShowTemplateCreator] = useState<boolean>(false)
  const [newExamTitle, setNewExamTitle] = useState<string>('Đề thi thử HSK 1 - Chuẩn 3.0')
  const [prefillSample, setPrefillSample] = useState<boolean>(false)
  const [isCreatingTemplate, setIsCreatingTemplate] = useState<boolean>(false)

  // Inline Delete Confirmation (No Modal)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const isTeacherOrAdmin = Boolean(
    user?.roles?.includes('TEACHER') || user?.roles?.includes('ADMIN')
  )
  const isAdmin = Boolean(user?.roles?.includes('ADMIN'))

  const fetchExams = async (level = selectedLevel) => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    try {
      const data = await getHsk30Exams(user.token, level, isTeacherOrAdmin)
      setExams(data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể tải danh sách đề thi HSK 3.0'
      setError(msg)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void fetchExams(selectedLevel)
  }, [selectedLevel, user])

  const handleSeedSampleExam = async () => {
    if (!user || isSeeding) return
    setIsSeeding(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const created = await seedSampleHsk30Exam(user.token)
      setSuccessMessage(`Đã tạo thành công: "${created.title}" với 40 câu hỏi chuẩn hóa!`)
      await fetchExams(1)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi tạo đề thi mẫu.'
      setError(msg)
    } finally {
      setIsSeeding(false)
    }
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
      const created = await createHsk30ExamFromTemplate(
        {
          hskLevel: 1,
          title: newExamTitle.trim(),
          timeLimitMinutes: 40,
          passingScore: 120,
          prefillSampleContent: prefillSample,
        },
        user.token
      )
      navigate(`/hsk30/exams/${created.id}/edit`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể khởi tạo khung đề thi HSK 1'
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
      await fetchExams(selectedLevel)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa đề thi'
      setError(msg)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4 sm:space-y-5 text-slate-800 pb-8">
      {/* Teacher Action Bar */}
      {isTeacherOrAdmin && (
        <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              setShowTemplateCreator((prev) => !prev)
              setError(null)
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tạo đề từ mẫu chuẩn HSK</span>
          </button>

          <button
            type="button"
            onClick={handleSeedSampleExam}
            disabled={isSeeding}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-emerald-700 border border-emerald-200 font-semibold text-xs sm:text-sm transition shadow-xs disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {isSeeding ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 shrink-0" />
            )}
            <span>Tạo nhanh đề mẫu sẵn nội dung</span>
          </button>
        </div>
      )}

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
                  Khởi tạo khung đề thi chuẩn HSK 1 (Bản 3.0)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tạo sẵn 2 kỹ năng (Nghe 20 câu + Đọc 20 câu), 8 phần nhỏ và 40 khung câu hỏi — bạn chỉ cần thêm ảnh, audio và hoàn thiện nội dung.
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tên đề thi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newExamTitle}
                onChange={(e) => setNewExamTitle(e.target.value)}
                placeholder="VD: Đề kiểm tra HSK 1 - Lớp K12 (Bộ đề 01)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              Cấu trúc tạo sẵn: <strong>40 câu</strong> · <strong>40 phút</strong> · <strong>200 điểm</strong> (Lưu ở Bản nháp cho tới khi bạn xuất bản)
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
        <div className="p-3.5 sm:p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5 sm:mt-0" />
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
        <div className="p-3.5 sm:p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5 sm:mt-0" />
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

      {/* HSK 3.0 Level Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[1, 2, 3].map((lvl) => {
          const active = selectedLevel === lvl
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <span>HSK {lvl}</span>
              {lvl === 1 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  Có mẫu 3.0
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* HSK 3.0 Format Explanatory Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-xs sm:text-sm">
            <span className="p-1.5 rounded-lg bg-sky-50 text-sky-600 border border-sky-100 shrink-0">
              <Headphones className="w-4 h-4" />
            </span>
            <span>Phần Nghe (听力 - 20 câu · ~12 phút · 100 điểm)</span>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Phần 1 (Câu 1–5): Nghe rồi chọn 1 trong 3 tranh (A/B/C).</li>
            <li>Phần 2 (Câu 6–10): Nghe 1 câu hỏi/câu nói, chọn câu đáp phù hợp (A/B/C).</li>
            <li>Phần 3 (Câu 11–15): Nghe hội thoại ngắn, chọn tranh phù hợp trong 6 tranh (A–F).</li>
            <li>Phần 4 (Câu 16–20): Nghe đoạn nói ngắn kèm câu hỏi, chọn 1 trong 3 đáp án (A/B/C).</li>
          </ul>
        </div>

        <div className="space-y-2 pt-3 border-t border-slate-100 md:pt-0 md:border-t-0 md:border-l md:pl-6">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-xs sm:text-sm">
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            <span>Phần Đọc (阅读 - 20 câu · 20 phút · 100 điểm)</span>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Phần 1 (Câu 21–25): Ghép câu với tranh trong 6 tranh (A–F).</li>
            <li>Phần 2 (Câu 26–30): Ghép câu hỏi với câu trả lời (A–F).</li>
            <li>Phần 3 (Câu 31–35): Chọn từ điền chỗ trống từ kho 6 từ (A–F).</li>
            <li>Phần 4 (Câu 36–40): Đọc 1–2 câu hoặc đoạn ngắn, chọn 1 trong 3 đáp án (A/B/C).</li>
          </ul>
        </div>
      </div>

      {/* Exam Cards Grid */}
      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 text-xs sm:text-sm font-medium">
            Đang tải danh sách đề thi HSK {selectedLevel}...
          </p>
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-6 sm:p-10 text-center space-y-3.5 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
            <FileCheck className="w-7 h-7" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Chưa có đề thi HSK {selectedLevel}
          </h3>
          <p className="text-slate-500 text-xs sm:text-sm max-w-md mx-auto leading-relaxed">
            {isTeacherOrAdmin
              ? 'Khởi tạo ngay khung đề thi chuẩn HSK 1 (8 phần, 40 câu) để tải ảnh, audio và hoàn thiện đề cho học sinh.'
              : 'Chưa có đề thi nào được xuất bản cho cấp độ này.'}
          </p>
          {isTeacherOrAdmin && selectedLevel === 1 && (
            <button
              type="button"
              onClick={() => setShowTemplateCreator(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tạo đề từ mẫu chuẩn HSK 1 ngay</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {exams.map((exam) => {
            const canEdit = isAdmin || (isTeacherOrAdmin && user?.id === exam.ownerId)
            const isDraft = exam.status === 'DRAFT'
            return (
              <div
                key={exam.id}
                className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 sm:p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                        HSK {exam.hskLevel} • Chuẩn 3.0
                      </span>
                      {isTeacherOrAdmin && (
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap ${
                            isDraft
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-sky-50 text-sky-700 border border-sky-200'
                          }`}
                        >
                          {isDraft ? 'Bản nháp' : 'Đã xuất bản'}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 font-mono">
                      {new Date(exam.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition break-words">
                    {exam.title}
                  </h3>

                  {exam.description && (
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {exam.description}
                    </p>
                  )}
                </div>

                {/* Exam Details Badges */}
                <div className="pt-3.5 border-t border-slate-100 space-y-3.5">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="block text-[11px] text-slate-500">Thời gian</span>
                      <strong className="text-xs sm:text-sm text-slate-900 font-mono">
                        {exam.timeLimitMinutes} phút
                      </strong>
                    </div>

                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="block text-[11px] text-slate-500">Số câu</span>
                      <strong className="text-xs sm:text-sm text-slate-900 font-mono">
                        {exam.totalQuestions} câu
                      </strong>
                    </div>

                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="block text-[11px] text-slate-500">Điểm đạt</span>
                      <strong className="text-xs sm:text-sm text-emerald-600 font-mono">
                        ≥ {exam.passingScore}
                      </strong>
                    </div>
                  </div>

                  {/* Action CTA */}
                  <div className="flex flex-wrap items-center gap-2">
                    {isDraft ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/hsk30/exams/${exam.id}/edit`)}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-4 h-4 shrink-0" />
                        <span>Tiếp tục soạn đề</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(`/hsk30/exams/${exam.id}/take`)}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-white shrink-0" />
                        <span>Vào phòng thi thử</span>
                      </button>
                    )}

                    {canEdit && !isDraft && (
                      <button
                        type="button"
                        onClick={() => navigate(`/hsk30/exams/${exam.id}/edit`)}
                        className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        title="Chỉnh sửa nội dung đề thi"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>
                    )}

                    {canEdit &&
                      (confirmDeleteId === exam.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === exam.id}
                            onClick={() => void handleDeleteExam(exam.id)}
                            className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                          >
                            {deletingId === exam.id ? '...' : 'Xác nhận xóa'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="py-2.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(exam.id)}
                          className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                          title="Xóa đề thi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
