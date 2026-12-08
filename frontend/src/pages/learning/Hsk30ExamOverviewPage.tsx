import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Pencil,
  Headphones,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  PenLine,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getExamDifficultyMeta,
  isSpeakingFormatCode,
  isWritingFormatCode,
  takeHsk30Exam,
  type Hsk30ExamDetail,
  type Hsk30PartItem,
} from '../../api/hsk30'

const FORMAT_LABELS: Record<string, string> = {
  LISTEN_IMAGE_3: 'Nghe câu, chọn 1 trong 3 tranh',
  LISTEN_MCQ_3: 'Nghe câu hỏi, chọn câu đáp phù hợp',
  LISTEN_MCQ_4: 'Nghe hội thoại, chọn 1 trong 4 đáp án (A–D)',
  LISTEN_IMAGE_MATCH: 'Nghe hội thoại, ghép tranh (A–F)',
  LISTEN_COMPREHENSION: 'Nghe đoạn ngắn, trả lời câu hỏi',
  READ_IMAGE_MATCH: 'Đọc câu, ghép tranh (A–F)',
  READ_QA_MATCH: 'Ghép câu hỏi với câu trả lời (A–F)',
  READ_WORD_BANK: 'Chọn từ điền vào chỗ trống (A–F)',
  READ_FILL_BLANK: 'Chọn từ điền vào chỗ trống (A–F)',
  READ_COMPREHENSION: 'Đọc câu/đoạn văn ngắn, chọn đáp án đúng',
  READ_SENTENCE_INSERT: 'Chọn câu điền vào đoạn văn (A–D)',
  WRITE_HANZI_FILL: 'Điền chữ Hán vào chỗ trống',
  WRITE_HANZI_CONTEXT: 'Viết chữ Hán theo Pinyin và ngữ cảnh',
  WRITE_SENTENCE_MAKE: 'Đặt câu hoàn chỉnh với từ cho sẵn',
  WRITE_PICTURE_SENTENCE: 'Nhìn tranh, dùng từ cho sẵn đặt câu',
  WRITE_SHORT_ESSAY: 'Viết đoạn văn tối thiểu 80 chữ Hán',
  SPEAK_REPEAT: 'Nghe và nhắc lại nguyên văn',
  SPEAK_RETELL: 'Nghe đoạn ngắn và kể lại nội dung',
  SPEAK_PICTURE_DESC: 'Nhìn tranh mô tả / kể chuyện',
  SPEAK_OPEN_RESPONSE: 'Trả lời câu hỏi mở',
}

function summarizePartFormats(parts: Hsk30PartItem[]): string {
  if (!parts || parts.length === 0) return 'Trắc nghiệm tổng hợp'
  return parts
    .map((p) => {
      const mapped = p.formatCode ? FORMAT_LABELS[p.formatCode] : null
      if (mapped) return mapped
      return p.title
    })
    .join(' · ')
}

export const Hsk30ExamOverviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const examId = Number(id)
  const assignmentIdParam = searchParams.get('assignmentId')
  const classIdParam = searchParams.get('classId')
  const { user } = useAuth()
  const navigate = useNavigate()

  const [exam, setExam] = useState<Hsk30ExamDetail | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const isTeacherOrAdmin = Boolean(
    user?.activeMode === 'TEACHER' || user?.roles?.includes('ADMIN')
  )
  const isAdmin = Boolean(user?.roles?.includes('ADMIN'))

  useEffect(() => {
    if (!user || !examId) return
    let cancelled = false
    setIsLoading(true)
    setError(null)
    takeHsk30Exam(examId, user.token)
      .then((data) => {
        if (!cancelled) setExam(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải thông tin đề thi HSK 3.0')
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [examId, user])

  const backPath = classIdParam
    ? `/classes/${classIdParam}`
    : isAdmin
      ? '/hsk30/exams'
      : isTeacherOrAdmin
        ? '/exercises'
        : '/hsk30/exams'

  const takeQuery = useMemo(() => {
    const params = new URLSearchParams()
    if (assignmentIdParam) params.set('assignmentId', assignmentIdParam)
    if (classIdParam) params.set('classId', classIdParam)
    const qs = params.toString()
    return qs ? `?${qs}` : ''
  }, [assignmentIdParam, classIdParam])

  const sectionSummaries = useMemo(() => {
    if (!exam) return []
    return exam.sections.map((sec) => {
      const isListening = sec.name.toLowerCase().includes('nghe') || sec.name.includes('听力')
      const isSpeaking =
        sec.name.toLowerCase().includes('nói') ||
        sec.name.includes('口语') ||
        sec.parts.some((p) => isSpeakingFormatCode(p.formatCode))
      const isWriting =
        sec.name.toLowerCase().includes('viết') ||
        sec.name.includes('书写') ||
        sec.parts.some((p) => isWritingFormatCode(p.formatCode))
      const questionCount = sec.parts.reduce((acc, p) => acc + p.questions.length, 0)
      const totalSectionPoints = sec.parts.reduce(
        (acc, p) => acc + p.questions.reduce((qAcc, q) => qAcc + (Number(q.points) || 0), 0),
        0
      )
      // HSK 1 (3.0): Nghe ~12p, Đọc 20p; HSK 2 (3.0): Nghe ~17p, Đọc 25p, Viết 10p; HSK 3 (3.0): Nghe ~23p, Đọc 30p, Viết 20p, Nói ~15p
      let estimatedMinutes = Math.max(1, Math.round((exam.timeLimitMinutes || 40) / Math.max(1, exam.sections.length)))
      if (exam.hskLevel === 1 && exam.sections.length === 2) {
        estimatedMinutes = isListening ? 12 : 20
      } else if (exam.hskLevel === 2 && exam.sections.length === 3) {
        estimatedMinutes = isListening ? 17 : isWriting ? 10 : 25
      } else if (exam.hskLevel === 3) {
        estimatedMinutes = isListening ? 23 : isSpeaking ? 15 : isWriting ? 20 : 30
      } else if (exam.hskLevel === 4) {
        estimatedMinutes = isListening ? 20 : isSpeaking ? 20 : isWriting ? 25 : 30
      }

      const partItems = sec.parts.map((p) => ({
        groupId: p.groupId,
        title: p.title,
        formatLabel: (p.formatCode && FORMAT_LABELS[p.formatCode]) || p.title,
        questionCount: p.questions.length,
      }))

      return {
        sectionId: sec.sectionId,
        shortLabel: isListening ? 'Nghe' : isSpeaking ? 'Nói' : isWriting ? 'Viết' : 'Đọc',
        isListening,
        isSpeaking,
        isWriting,
        formatsText: summarizePartFormats(sec.parts),
        partItems,
        questionCount,
        estimatedMinutes,
        points: Math.round(totalSectionPoints),
      }
    })
  }, [exam])

  const totalQuestions = useMemo(
    () => sectionSummaries.reduce((acc, s) => acc + s.questionCount, 0),
    [sectionSummaries]
  )

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Đang tải thông tin cấu trúc đề thi...</p>
      </div>
    )
  }

  if (error || !exam) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="bg-white border border-rose-200 rounded-2xl p-6 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Không thể mở đề thi</h2>
          <p className="text-sm text-slate-500">{error || 'Đề thi không tồn tại hoặc đã bị xóa.'}</p>
          <button
            type="button"
            onClick={() => navigate(backPath)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại danh sách đề</span>
          </button>
        </div>
      </div>
    )
  }

  const isDraft = exam.status === 'DRAFT'
  const canEdit = isAdmin || (isTeacherOrAdmin && user?.id === exam.ownerId)
  const diffMeta = getExamDifficultyMeta(exam.difficultyLevel)
  const hasSpeakingSection = sectionSummaries.some((s) => s.isSpeaking)

  return (
    <div className="max-w-4xl mx-auto w-full space-y-4 sm:space-y-5 pb-10 text-slate-800">
      {/* Card 1: Tiêu đề, mô tả và 4 ô thông số ngang */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight m-0">
              {exam.title}
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
              HSK {exam.hskLevel} · 3.0
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${diffMeta.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${diffMeta.dotClass}`} />
              <span>{diffMeta.label}</span>
            </span>
            {isTeacherOrAdmin && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
                  isDraft
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-sky-50 text-sky-700 border border-sky-200'
                }`}
              >
                {isDraft ? 'Bản nháp' : 'Đã xuất bản'}
              </span>
            )}
          </div>

          {exam.description && (
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed m-0">
              {exam.description}
            </p>
          )}
        </div>

        {/* 4 Stat Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-4 py-3 text-center">
            <div className="text-lg sm:text-xl font-extrabold text-amber-600 tabular-nums">
              {exam.timeLimitMinutes}&prime;
            </div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">Tổng thời gian</div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-4 py-3 text-center">
            <div className="text-lg sm:text-xl font-extrabold text-amber-600 tabular-nums">
              {totalQuestions}
            </div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">Câu hỏi</div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-4 py-3 text-center">
            <div className="text-lg sm:text-xl font-extrabold text-amber-600 tabular-nums">
              {exam.totalPoints}
            </div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">Điểm tối đa</div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-4 py-3 text-center">
            <div className="text-lg sm:text-xl font-extrabold text-emerald-600 tabular-nums">
              {hasSpeakingSection ? `${exam.passingScore} / 60` : exam.passingScore}
            </div>
            <div className="text-xs text-slate-500 font-medium mt-0.5">
              {hasSpeakingSection ? 'Đạt Viết / Nói' : 'Điểm đạt'}
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Action CTA Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-slate-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              {isDraft ? 'Đề thi đang ở trạng thái Bản nháp' : 'Sẵn sàng làm bài thi thử?'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 m-0 leading-relaxed">
            {isDraft
              ? 'Hoàn thiện đầy đủ nội dung câu hỏi, hình ảnh, audio và xuất bản để học sinh có thể tham gia thi.'
              : hasSpeakingSection
                ? `Đồng hồ sẽ bắt đầu đếm ngược khi vào phòng thi. Hãy kiểm tra loa/tai nghe cho phần Nghe và Micro cho Bài Nói cấp ${exam.hskLevel}.`
                : 'Đồng hồ sẽ bắt đầu đếm ngược khi vào phòng thi. Hãy kiểm tra loa hoặc tai nghe trước khi làm phần Nghe.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
          {canEdit && !isDraft && (
            <button
              type="button"
              onClick={() => navigate(`/hsk30/exams/${exam.id}/edit`)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-4 h-4 shrink-0" />
              <span>Chỉnh sửa đề</span>
            </button>
          )}

          {isDraft ? (
            <button
              type="button"
              onClick={() => navigate(`/hsk30/exams/${exam.id}/edit`)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-4 h-4 shrink-0" />
              <span>Tiếp tục soạn đề</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/hsk30/exams/${exam.id}/take${takeQuery}`)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <span>Bắt đầu làm bài</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Card 3: Cấu trúc đề thi (Mobile: Skill Cards, Desktop: Bảng 5 cột) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
        <h2 className="text-base font-extrabold text-slate-900 m-0">Cấu trúc đề thi</h2>

        {/* Mobile Skill Cards (< md) */}
        <div className="md:hidden space-y-3">
          {sectionSummaries.map((sec) => {
            const accentBg = sec.isListening
              ? 'bg-sky-50/70 border-sky-200/80'
              : sec.isSpeaking
                ? 'bg-rose-50/70 border-rose-200/80'
                : sec.isWriting
                  ? 'bg-violet-50/70 border-violet-200/80'
                  : 'bg-amber-50/70 border-amber-200/80'
            const dotColor = sec.isListening
              ? 'bg-sky-500'
              : sec.isSpeaking
                ? 'bg-rose-500'
                : sec.isWriting
                  ? 'bg-violet-500'
                  : 'bg-amber-500'

            return (
              <div
                key={sec.sectionId}
                className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden"
              >
                {/* Header row: Skill name + 3 stat pills */}
                <div className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${accentBg}`}>
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-slate-900">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                    {sec.isListening ? (
                      <Headphones className="w-4 h-4 text-sky-600 shrink-0" />
                    ) : sec.isSpeaking ? (
                      <Mic className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : sec.isWriting ? (
                      <PenLine className="w-4 h-4 text-violet-600 shrink-0" />
                    ) : (
                      <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    <span>{sec.shortLabel}</span>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums">
                    <span className="px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200 whitespace-nowrap">
                      {sec.questionCount} câu
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200 whitespace-nowrap">
                      {sec.isListening || sec.isSpeaking ? `~${sec.estimatedMinutes}p` : `${sec.estimatedMinutes}p`}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200 whitespace-nowrap">
                      {sec.points} điểm
                    </span>
                  </div>
                </div>

                {/* Part format bullets */}
                <ul className="px-3.5 py-2.5 m-0 list-none space-y-1.5 bg-white">
                  {sec.partItems.map((part, idx) => (
                    <li
                      key={part.groupId ?? idx}
                      className="flex items-start justify-between gap-2 text-xs text-slate-600 leading-relaxed"
                    >
                      <span className="flex items-start gap-2 min-w-0">
                        <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 opacity-70 ${dotColor}`} />
                        <span className="break-words">{part.formatLabel}</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                        {part.questionCount} câu
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4 whitespace-nowrap">Phần thi</th>
                <th className="py-2.5 px-4">Dạng câu hỏi</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Số câu</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Thời gian</th>
                <th className="py-2.5 pl-3 text-right whitespace-nowrap">Điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {sectionSummaries.map((sec) => (
                <tr key={sec.sectionId} className="align-top">
                  <td className="py-3.5 pr-4 font-bold text-slate-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          sec.isListening
                            ? 'bg-sky-500'
                            : sec.isSpeaking
                              ? 'bg-rose-500'
                              : sec.isWriting
                                ? 'bg-violet-500'
                                : 'bg-amber-500'
                        }`}
                      />
                      {sec.isListening ? (
                        <Headphones className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      ) : sec.isSpeaking ? (
                        <Mic className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : sec.isWriting ? (
                        <PenLine className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span>{sec.shortLabel}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 leading-relaxed">
                    {sec.formatsText}
                  </td>
                  <td className="py-3.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                    {sec.questionCount} câu
                  </td>
                  <td className="py-3.5 px-3 text-right text-slate-600 whitespace-nowrap tabular-nums">
                    {sec.isListening || sec.isSpeaking ? `~${sec.estimatedMinutes} phút` : `${sec.estimatedMinutes} phút`}
                  </td>
                  <td className="py-3.5 pl-3 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                    {sec.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Back Button */}
      <div>
        <button
          type="button"
          onClick={() => navigate(backPath)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Danh sách đề</span>
        </button>
      </div>
    </div>
  )
}
