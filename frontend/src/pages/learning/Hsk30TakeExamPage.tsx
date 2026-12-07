import React, { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Clock,
  Award,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  Send,
  Headphones,
  BookOpen,
  Check,
  FileText,
  LayoutGrid,
  Mic,
  PenLine,
  Sparkles,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getExamDifficultyMeta,
  isEssayWritingFormatCode,
  isPictureWritingFormatCode,
  isSentenceInsertFormatCode,
  isSentenceWritingFormatCode,
  isSpeakingFormatCode,
  isWritingFormatCode,
  takeHsk30Exam,
  submitHsk30Exam,
  type Hsk30ExamDetail,
  type Hsk30ExamResult,
  type Hsk30QuestionItem,
} from '../../api/hsk30'

function countHanziChars(text?: string | null): number {
  if (!text) return 0
  let count = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 0x4e00 && code <= 0x9fff) {
      count++
    }
  }
  return count
}
import { AudioPlayer } from '../../components/learning/AudioPlayer'
import {
  SpeakingQuestionRecorder,
  type SpeakingRecordedPayload,
} from '../../components/learning/SpeakingQuestionRecorder'

export const Hsk30TakeExamPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const navigate = useNavigate()

  const examId = id ? parseInt(id, 10) : 0
  const assignmentIdParam = searchParams.get('assignmentId')
  const classIdParam = searchParams.get('classId')
  const parsedAssignmentId = assignmentIdParam ? parseInt(assignmentIdParam, 10) : null
  const exitDestination = classIdParam
    ? `/classes/${classIdParam}`
    : user?.activeMode === 'TEACHER'
      ? '/exercises'
      : '/hsk30/exams'

  const [exam, setExam] = useState<Hsk30ExamDetail | null>(null)
  const [answers, setAnswers] = useState<
    Record<
      number,
      {
        selectedOptionId?: number | null
        selectedKey?: string | null
        textAnswer?: string | null
        speakingTranscript?: string | null
        speakingPronunciationScore?: number | null
        speakingAccuracyScore?: number | null
        speakingFluencyScore?: number | null
        speakingCompletenessScore?: number | null
        speakingFeedback?: string | null
        speakingVerificationToken?: string | null
        localAudioUrl?: string | null
      }
    >
  >({})
  const [timeLeft, setTimeLeft] = useState<number>(2400) // 40 phút = 2400s
  const [activeSectionId, setActiveSectionId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [showSubmitConfirm, setShowSubmitConfirm] = useState<boolean>(false)
  const [result, setResult] = useState<Hsk30ExamResult | null>(null)

  // Timer interval ref
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!user || !examId) return
    setIsLoading(true)
    setError(null)
    setResult(null)
    setAnswers({})

    takeHsk30Exam(examId, user.token)
      .then((data) => {
        setExam(data)
        if (data.sections && data.sections.length > 0) {
          setActiveSectionId(data.sections[0].sectionId)
        }
        const initialSeconds = (data.timeLimitMinutes || 40) * 60
        setTimeLeft(initialSeconds)
      })
      .catch((err: any) => {
        setError(err?.message || 'Không thể tải đề thi HSK 3.0')
      })
      .finally(() => setIsLoading(false))
  }, [examId, user])

  // Countdown timer
  useEffect(() => {
    if (!exam || result) return

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!)
          handleAutoSubmit()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [exam, result])

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  // Thu thập toàn bộ 40 câu hỏi của đề thi
  const allQuestions: Array<{ q: Hsk30QuestionItem; sectionName: string; partNumber: number }> = []
  if (exam?.sections) {
    exam.sections.forEach((sec) => {
      sec.parts.forEach((p) => {
        p.questions.forEach((q) => {
          allQuestions.push({ q, sectionName: sec.name, partNumber: p.partNumber })
        })
      })
    })
  }

  const answeredCount = Object.values(answers).filter(
    (a) =>
      Boolean(
        a.selectedKey ||
          a.selectedOptionId ||
          a.textAnswer?.trim() ||
          a.speakingVerificationToken
      )
  ).length
  const totalQuestionsCount = allQuestions.length || (exam?.hskLevel === 3 ? 85 : exam?.hskLevel === 2 ? 60 : 40)

  const handleSelectOptionId = (questionId: number, optionId: number, labelKey?: string) => {
    if (result) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        selectedOptionId: optionId,
        selectedKey: labelKey || prev[questionId]?.selectedKey,
      },
    }))
  }

  const handleSelectKey = (questionId: number, key: string) => {
    if (result) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        selectedKey: prev[questionId]?.selectedKey === key ? null : key,
      },
    }))
  }

  const handleTextAnswerChange = (questionId: number, text: string) => {
    if (result) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        textAnswer: text,
      },
    }))
  }

  const handleSpeakingRecorded = (questionId: number, payload: SpeakingRecordedPayload) => {
    if (result) return
    setAnswers((prev) => {
      const prevUrl = prev[questionId]?.localAudioUrl
      if (prevUrl && prevUrl !== payload.localAudioUrl) {
        URL.revokeObjectURL(prevUrl)
      }
      return {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          speakingTranscript: payload.response.transcript,
          speakingPronunciationScore: payload.response.overallScore,
          speakingAccuracyScore: payload.response.accuracyScore,
          speakingFluencyScore: payload.response.fluencyScore,
          speakingCompletenessScore: payload.response.completenessScore,
          speakingFeedback: payload.response.feedback,
          speakingVerificationToken: payload.response.verificationToken,
          localAudioUrl: payload.localAudioUrl,
        },
      }
    })
  }

  const scrollToQuestion = (questionId: number) => {
    const element = document.getElementById(`question-card-${questionId}`)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const handleJumpToQuestion = (sectionId: number | undefined, questionId: number) => {
    if (sectionId && sectionId !== activeSectionId) {
      setActiveSectionId(sectionId)
      // Wait for React to mount the target section before scrolling to its question card
      window.setTimeout(() => scrollToQuestion(questionId), 80)
      return
    }
    scrollToQuestion(questionId)
  }

  const handleAutoSubmit = () => {
    handleSubmit()
  }

  const handleSubmit = async () => {
    if (!user || !examId || isSubmitting || result) return

    setIsSubmitting(true)
    setError(null)

    const payloadAnswers = Object.entries(answers).map(([qIdStr, ans]) => ({
      questionId: parseInt(qIdStr, 10),
      selectedOptionId: ans.selectedOptionId || null,
      selectedKey: ans.selectedKey || null,
      textAnswer: ans.textAnswer?.trim() || null,
      speakingTranscript: ans.speakingTranscript ?? null,
      speakingPronunciationScore: ans.speakingPronunciationScore ?? null,
      speakingAccuracyScore: ans.speakingAccuracyScore ?? null,
      speakingFluencyScore: ans.speakingFluencyScore ?? null,
      speakingCompletenessScore: ans.speakingCompletenessScore ?? null,
      speakingFeedback: ans.speakingFeedback ?? null,
      speakingVerificationToken: ans.speakingVerificationToken ?? null,
    }))

    const initialSeconds = (exam?.timeLimitMinutes || 40) * 60
    const timeSpent = Math.max(0, initialSeconds - timeLeft)

    try {
      const res = await submitHsk30Exam(examId, user.token, {
        answers: payloadAnswers,
        timeSpentSeconds: timeSpent,
        assignmentId: parsedAssignmentId || null,
      })
      setResult(res)
      setShowSubmitConfirm(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err: any) {
      setError(err?.message || 'Có lỗi xảy ra khi nộp bài. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-800 p-4">
        <div className="flex flex-col items-center gap-3 bg-white p-8 rounded-2xl border border-slate-200 shadow-xs max-w-sm w-full text-center">
          <div className="w-11 h-11 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-700 font-bold text-sm m-0">Đang chuẩn bị phòng thi HSK 3.0...</p>
          <span className="text-xs text-slate-400">Vui lòng chờ trong giây lát</span>
        </div>
      </div>
    )
  }

  if (error && !exam) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 sm:p-6 flex flex-col items-center justify-center text-slate-800">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-rose-200 shadow-sm text-center">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3.5" />
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">Không thể tải đề thi</h2>
          <p className="text-slate-600 text-xs sm:text-sm mb-5">{error}</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold text-sm transition"
          >
            Quay lại
          </button>
        </div>
      </div>
    )
  }

  // ==================== RESULT CERTIFICATE VIEW ====================
  if (result) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3 shadow-xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(exitDestination)}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium rounded-xl shadow-xs transition text-xs sm:text-sm whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{classIdParam ? 'Quay lại lớp học' : 'Về danh sách đề thi'}</span>
            </button>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-bold whitespace-nowrap ${
                  getExamDifficultyMeta(result.difficultyLevel ?? exam?.difficultyLevel).badgeClass
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    getExamDifficultyMeta(result.difficultyLevel ?? exam?.difficultyLevel).dotClass
                  }`}
                />
                <span>{getExamDifficultyMeta(result.difficultyLevel ?? exam?.difficultyLevel).label}</span>
              </span>
              <span className="text-xs px-3 py-1 rounded-full font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                Chuẩn HSK 3.0 • Cấp {result.hskLevel || exam?.hskLevel || 1}
              </span>
            </div>
          </div>
        </header>

        <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 flex-1">

        {/* Certificate Header Card */}
        <div className="rounded-2xl sm:rounded-3xl bg-white border border-emerald-200 p-4 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-5">
            <div className="text-center md:text-left min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider mb-2.5 bg-amber-50 text-amber-700 border border-amber-200">
                <Award className="w-4 h-4 shrink-0" />
                <span>Bảng điểm thi thử HSK 3.0</span>
              </div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight break-words">
                {result.examTitle}
              </h1>
              <p className="text-slate-500 text-xs sm:text-sm mt-1">
                Thí sinh: <span className="text-slate-800 font-semibold">{user?.fullName || user?.email}</span> • Ngày nộp:{' '}
                {new Date(result.submittedAt).toLocaleDateString('vi-VN')}
              </p>
            </div>

            {/* Total Score Badge (tách 2 chuẩn đạt Thi viết /300 & Bài Nói /100 nếu đề có Bài Nói) */}
            {result.speakingScore !== null && result.speakingScore !== undefined ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full md:w-auto shrink-0">
                <div className="flex flex-col items-center p-4 bg-slate-50 rounded-2xl border border-slate-200 min-w-[170px]">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Thi viết (Nghe·Đọc·Viết)</span>
                  <div className="flex items-baseline gap-1 my-1">
                    <span className={`text-3xl font-black ${result.writtenPassed ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {result.writtenTotalScore ?? 0}
                    </span>
                    <span className="text-slate-500 text-sm font-bold">/ {result.writtenMaxScore ?? 300}</span>
                  </div>
                  <div
                    className={`mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                      result.writtenPassed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {result.writtenPassed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> ĐẠT (≥ {result.passingScore})
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 shrink-0" /> CHƯA ĐẠT (≥ {result.passingScore})
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center p-4 bg-rose-50/40 rounded-2xl border border-rose-200 min-w-[170px]">
                  <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">Bài Nói cấp 3 (口语)</span>
                  <div className="flex items-baseline gap-1 my-1">
                    <span className={`text-3xl font-black ${result.speakingPassed ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {result.speakingScore}
                    </span>
                    <span className="text-slate-500 text-sm font-bold">/ {result.speakingMaxScore ?? 100}</span>
                  </div>
                  <div
                    className={`mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                      result.speakingPassed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {result.speakingPassed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> ĐẠT (≥ {result.speakingPassingScore ?? 60})
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 shrink-0" /> CHƯA ĐẠT (≥ {result.speakingPassingScore ?? 60})
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center p-4 sm:p-6 bg-slate-50 rounded-2xl border border-slate-200 w-full sm:w-auto sm:min-w-[200px] shrink-0">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng điểm đạt được</span>
                <div className="flex items-baseline gap-1 my-1">
                  <span
                    className={`text-4xl sm:text-5xl font-black ${
                      result.passed ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {result.totalScore}
                  </span>
                  <span className="text-slate-500 text-base sm:text-lg font-bold">/ {result.maxScore}</span>
                </div>
                <div
                  className={`mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                    result.passed
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {result.passed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" /> ĐẠT YÊU CẦU (PASS)
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 shrink-0" /> CHƯA ĐẠT (≥ {result.passingScore} điểm)
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Skills Breakdown Grid (động cho 2, 3 hoặc 4 kỹ năng) */}
          <div
            className={`mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 ${
              result.sections.length >= 4 ? 'lg:grid-cols-5' : result.sections.length >= 3 ? 'lg:grid-cols-4' : 'md:grid-cols-3'
            } gap-3.5 sm:gap-4`}
          >
            {result.sections.map((sec) => {
              const isListening = sec.skillType === 'LISTENING'
              const isWriting = sec.skillType === 'WRITING'
              const isSpeaking = sec.skillType === 'SPEAKING'
              const pct = sec.maxScore > 0 ? Math.min(100, Math.round((sec.score / sec.maxScore) * 100)) : 0
              return (
                <div key={sec.sectionId} className="bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1 gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-700 truncate">
                      {isListening ? (
                        <Headphones className="w-4 h-4 text-sky-600 shrink-0" />
                      ) : isSpeaking ? (
                        <Mic className="w-4 h-4 text-rose-600 shrink-0" />
                      ) : isWriting ? (
                        <PenLine className="w-4 h-4 text-violet-600 shrink-0" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      <span className="truncate">{sec.name}</span>
                    </span>
                    <span
                      className={`font-bold whitespace-nowrap tabular-nums ${
                        isListening ? 'text-sky-700' : isSpeaking ? 'text-rose-700' : isWriting ? 'text-violet-700' : 'text-emerald-700'
                      }`}
                    >
                      {sec.score} / {sec.maxScore}
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden mt-2">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isListening ? 'bg-sky-500' : isSpeaking ? 'bg-rose-500' : isWriting ? 'bg-violet-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}

            <div className="bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200">
              <div className="text-xs mb-1 font-semibold text-slate-700 flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" /> Tỉ lệ câu đúng
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">
                {result.totalCorrect}{' '}
                <span className="text-xs font-normal text-slate-500">/ {result.totalQuestions} câu</span>
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {result.totalQuestions > 0 ? Math.round((result.totalCorrect / result.totalQuestions) * 100) : 0}% chính xác
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setResult(null)
              setAnswers({})
              setTimeLeft((exam?.timeLimitMinutes || 40) * 60)
            }}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 sm:py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-sm whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" /> Làm lại bài thi
          </button>
          <button
            type="button"
            onClick={() => navigate('/learning/listening')}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 sm:py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition border border-slate-200 whitespace-nowrap"
          >
            Về danh sách bài học
          </button>
        </div>

        {/* Detailed Question Review Breakdown */}
        <div className="space-y-5 sm:space-y-6">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600 shrink-0" /> Chi tiết đáp án và lời giải ({result.totalQuestions} câu)
          </h2>

          {result.sections.map((sec) => (
            <div key={sec.sectionId} className="space-y-3.5 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <h3 className="text-base sm:text-lg font-bold text-emerald-700">{sec.name}</h3>
                <span className="text-xs sm:text-sm font-semibold text-slate-500">
                  Đúng: {sec.correctCount} / {sec.totalCount} câu • Điểm: {sec.score} / {sec.maxScore}
                </span>
              </div>

              {sec.parts.map((p) => (
                <div key={p.groupId} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3.5 sm:space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-xs sm:text-sm">{p.title}</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                      {p.correctCount}/{p.totalCount} câu đúng
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {p.questions.map((q) => {
                      const isSentencePart = isSentenceWritingFormatCode(p.formatCode)
                      const isSpeakingPartReview = isSpeakingFormatCode(p.formatCode)
                      const localReplayUrl = answers[q.questionId]?.localAudioUrl
                      const isPartialCredit =
                        Number(q.earnedPoints) > 0 && Number(q.earnedPoints) < Number(q.maxPoints)
                      return (
                      <div
                        key={q.questionId}
                        className={`p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm transition ${
                          isPartialCredit
                            ? 'bg-amber-50/50 border-amber-200'
                            : q.correct
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-rose-50/50 border-rose-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="font-bold text-slate-900 break-words whitespace-pre-line">
                              Câu {q.questionNumber}: {isSentencePart ? `Đặt câu với từ 「${q.content}」` : q.content}
                            </div>
                            {q.pinyin && <p className="text-xs text-slate-500 italic break-words whitespace-pre-line">{q.pinyin}</p>}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 self-start shrink-0">
                            {q.gradedBy === 'AI_CONTEXT' && Number(q.earnedPoints) > 0 && (
                              <span className="text-[11px] font-bold px-2 py-1 rounded-md inline-flex items-center gap-1 whitespace-nowrap bg-violet-100 text-violet-800 border border-violet-200">
                                <Sparkles className="w-3 h-3 shrink-0" />{' '}
                                {isSentencePart ? 'AI chấm điểm thành phần' : 'AI xác nhận hợp ngữ cảnh'}
                              </span>
                            )}
                            <span
                              className={`text-xs font-bold px-2.5 py-1 rounded-md inline-flex items-center gap-1 whitespace-nowrap ${
                                isPartialCredit
                                  ? 'bg-amber-100 text-amber-800'
                                  : q.correct
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {isPartialCredit ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Đạt một phần (+{q.earnedPoints}/{q.maxPoints})
                                </>
                              ) : q.correct ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Đúng (+{q.earnedPoints})
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5" /> Sai (0/{q.maxPoints})
                                </>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 pt-2 border-t border-slate-200/80 flex flex-wrap gap-3 sm:gap-4 text-xs">
                          {isSpeakingPartReview ? (
                            <div className="w-full space-y-2">
                              <div className="flex flex-wrap gap-3 sm:gap-4">
                                <span className="text-slate-600">
                                  Nội dung bạn đã nói:{' '}
                                  <strong className={`text-sm ${q.correct ? 'text-emerald-700' : isPartialCredit ? 'text-amber-700' : 'text-rose-600'}`}>
                                    {q.textAnswer || 'Chưa thu âm'}
                                  </strong>
                                </span>
                                <span className="text-slate-600">
                                  Câu mẫu / Gợi ý:{' '}
                                  <strong className="text-sm text-emerald-700">
                                    {q.correctText || q.acceptedAnswers?.[0] || '—'}
                                  </strong>
                                </span>
                              </div>
                              {q.pronunciationScore !== null && q.pronunciationScore !== undefined && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                  <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                                    Phát âm tổng: {q.pronunciationScore}/100
                                  </span>
                                  {q.accuracyScore !== null && q.accuracyScore !== undefined && (
                                    <span className="px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200">
                                      Chính xác: {q.accuracyScore}
                                    </span>
                                  )}
                                  {q.fluencyScore !== null && q.fluencyScore !== undefined && (
                                    <span className="px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200">
                                      Lưu loát: {q.fluencyScore}
                                    </span>
                                  )}
                                  {q.completenessScore !== null && q.completenessScore !== undefined && (
                                    <span className="px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200">
                                      Đầy đủ: {q.completenessScore}
                                    </span>
                                  )}
                                </div>
                              )}
                              {localReplayUrl && (
                                <audio controls src={localReplayUrl} className="w-full max-w-md h-8" />
                              )}
                            </div>
                          ) : isWritingFormatCode(p.formatCode) ? (
                            <>
                              <span className="text-slate-600">
                                Bài viết của bạn:{' '}
                                <strong className={`text-sm ${q.correct ? 'text-emerald-700' : isPartialCredit ? 'text-amber-700' : 'text-rose-600'}`}>
                                  {q.textAnswer || 'Chưa điền'}
                                </strong>
                              </span>
                              <span className="text-slate-600">
                                {isSentencePart ? 'Câu mẫu tham khảo: ' : 'Đáp án đúng: '}
                                <strong className="text-sm text-emerald-700">
                                  {q.correctText || q.acceptedAnswers?.[0] || '—'}
                                </strong>
                                {q.acceptedAnswers && q.acceptedAnswers.length > 1 && (
                                  <span className="text-slate-500 ml-1">
                                    (Chấp nhận: {q.acceptedAnswers.join(' / ')})
                                  </span>
                                )}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-slate-600">
                                Đáp án của bạn:{' '}
                                <strong className={q.correct ? 'text-emerald-700' : 'text-rose-600'}>
                                  {q.selectedKey || 'Chưa chọn'}
                                </strong>
                              </span>
                              <span className="text-slate-600">
                                Đáp án đúng: <strong className="text-emerald-700">{q.correctKey}</strong>
                              </span>
                            </>
                          )}
                        </div>

                        {q.aiFeedback && (
                          <div className="mt-2 text-xs bg-violet-50/70 p-2.5 rounded-lg text-violet-900 border border-violet-200 flex items-start gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-violet-600 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold">Nhận xét AI: </span>
                              <span>{q.aiFeedback}</span>
                            </div>
                          </div>
                        )}

                        {q.explanation && (
                          <div className="mt-2 text-xs bg-white p-2.5 rounded-lg text-slate-700 border border-slate-200">
                            <span className="font-semibold text-amber-700">Giải thích: </span>
                            {q.explanation}
                          </div>
                        )}
                      </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

  // ==================== EXAM ROOM (TAKE TEST) VIEW ====================
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Sleek Vocapy-style Top Control Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3 shadow-xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm transition shrink-0 shadow-xs"
              title="Thoát phòng thi"
            >
              <ArrowLeft className="w-4 h-4 shrink-0 text-slate-500" />
              <span className="hidden sm:inline">Thoát phòng thi</span>
              <span className="sm:hidden">Thoát</span>
            </button>
            <div className="h-5 w-px bg-slate-200 hidden md:block shrink-0" />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {exam?.title}
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:flex items-center gap-1.5 flex-wrap">
                <span>
                  HSK {exam?.hskLevel || 1} Chuẩn 3.0 • {totalQuestionsCount} câu • {exam?.totalPoints || 200} điểm (Đạt ≥ {exam?.passingScore || 120})
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                    getExamDifficultyMeta(exam?.difficultyLevel).badgeClass
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      getExamDifficultyMeta(exam?.difficultyLevel).dotClass
                    }`}
                  />
                  <span>{getExamDifficultyMeta(exam?.difficultyLevel).label}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Center Vocapy Capsule Progress */}
          <div className="hidden md:flex items-center gap-3 bg-slate-100/90 border border-slate-200/80 px-4 py-1.5 rounded-full">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              Đã làm {answeredCount} / {totalQuestionsCount} câu
            </span>
            <div className="w-20 lg:w-28 h-2 bg-slate-200 rounded-full overflow-hidden shrink-0">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${totalQuestionsCount > 0 ? Math.round((answeredCount / totalQuestionsCount) * 100) : 0}%` }}
              />
            </div>
          </div>

          {/* Right Timer & Submit */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-bold text-xs sm:text-sm tracking-wider ${
                timeLeft < 300
                  ? 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              <Clock className={`w-4 h-4 shrink-0 ${timeLeft < 300 ? 'text-rose-600' : 'text-emerald-600'}`} />
              <span>{formatTimer(timeLeft)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm transition shadow-xs whitespace-nowrap cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Nộp bài ({answeredCount}/{totalQuestionsCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_300px] gap-5 lg:gap-6 items-start">
        {/* Left main column: Sections & Questions */}
        <div className="space-y-5 sm:space-y-6 min-w-0">
          {/* Section Navigation Tabs */}
          <div className="flex flex-col sm:flex-row gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-xs">
            {exam?.sections.map((sec) => {
              const isListeningSec = sec.name.includes('Nghe') || sec.name.includes('听力')
              const isSpeakingSec =
                sec.name.includes('Nói') ||
                sec.name.includes('口语') ||
                sec.parts.some((p) => isSpeakingFormatCode(p.formatCode))
              const isWritingSec =
                sec.name.includes('Viết') ||
                sec.name.includes('书写') ||
                sec.parts.some((p) => isWritingFormatCode(p.formatCode))
              return (
                <button
                  key={sec.sectionId}
                  type="button"
                  onClick={() => setActiveSectionId(sec.sectionId)}
                  className={`flex-1 py-2.5 sm:py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition whitespace-nowrap cursor-pointer ${
                    activeSectionId === sec.sectionId
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {isListeningSec ? (
                    <Headphones className="w-4 h-4 shrink-0" />
                  ) : isSpeakingSec ? (
                    <Mic className="w-4 h-4 shrink-0" />
                  ) : isWritingSec ? (
                    <PenLine className="w-4 h-4 shrink-0" />
                  ) : (
                    <BookOpen className="w-4 h-4 shrink-0" />
                  )}
                  <span>{sec.name}</span>
                </button>
              )
            })}
          </div>

          {/* Active Section Content */}
          {exam?.sections
            .filter((s) => s.sectionId === activeSectionId)
            .map((section) => (
              <div key={section.sectionId} className="space-y-5 sm:space-y-6">
                {section.parts.map((part) => (
                  <div
                    key={part.groupId}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-5"
                  >
                    {/* Part Header */}
                    <div className="border-b border-slate-100 pb-3.5 sm:pb-4">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                          {part.title}
                        </span>
                      </div>
                      <h2 className="text-sm sm:text-base md:text-lg font-bold text-slate-900">
                        {part.instruction}
                      </h2>
                    </div>

                    {/* Shared Resources: If Matching Images/QA/Words or Passage exists */}
                    {part.sharedOptions && part.sharedOptions.length > 0 && (
                      <div className="p-3.5 sm:p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 uppercase tracking-wider">
                          <LayoutGrid className="w-4 h-4 shrink-0" /> Ngân hàng lựa chọn dùng chung (A–F):
                        </div>

                        {/* Shared Options Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                          {part.sharedOptions.map((opt) => (
                            <div
                              key={opt.key}
                              className="bg-white rounded-xl p-2.5 sm:p-3 border border-slate-200 flex flex-col items-center text-center group hover:border-emerald-300 transition"
                            >
                              <span className="inline-block px-2.5 py-0.5 mb-2 bg-emerald-50 text-emerald-700 font-black rounded-lg text-xs sm:text-sm border border-emerald-200">
                                {opt.key}
                              </span>

                              {opt.imageUrl && (
                                <div className="w-full aspect-[4/3] max-h-44 bg-slate-50 rounded-lg border border-slate-100 p-1.5 mb-2 flex items-center justify-center overflow-hidden">
                                  <img
                                    src={opt.imageUrl}
                                    alt={`Option ${opt.key}`}
                                    className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                                  />
                                </div>
                              )}

                              {opt.text && (
                                <p className="font-bold text-slate-900 text-sm sm:text-base break-words">{opt.text}</p>
                              )}

                              {opt.pinyin && (
                                <p className="text-xs text-slate-500 italic break-words">{opt.pinyin}</p>
                              )}

                              {opt.description && (
                                <p className="text-xs text-slate-500 mt-1 break-words">{opt.description}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Shared Reading Passage if Present */}
                    {part.passage && (
                      <div className="p-4 sm:p-5 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 uppercase tracking-wider">
                          <BookOpen className="w-4 h-4 shrink-0" /> Đoạn văn bài đọc:
                        </div>
                        <p className="text-sm sm:text-base md:text-lg text-slate-900 leading-relaxed font-serif tracking-wide break-words">
                          {part.passage}
                        </p>
                      </div>
                    )}

                    {/* Questions in this Part */}
                    <div className="space-y-4">
                      {part.questions.map((question) => {
                        const isWritingPart = isWritingFormatCode(part.formatCode)
                        const isSpeakingPart = isSpeakingFormatCode(part.formatCode)
                        const currentAnswer = answers[question.questionId]
                        const hasAnswer = Boolean(
                          currentAnswer?.selectedKey ||
                            currentAnswer?.selectedOptionId ||
                            currentAnswer?.textAnswer?.trim() ||
                            currentAnswer?.speakingVerificationToken
                        )

                        return (
                          <div
                            key={question.questionId}
                            id={`question-card-${question.questionId}`}
                            className={`p-3.5 sm:p-5 rounded-xl border transition-all ${
                              hasAnswer
                                ? 'bg-emerald-50/30 border-emerald-200'
                                : 'bg-slate-50/50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5 mb-3">
                              <div className="min-w-0 space-y-1.5 flex-1">
                                {isWritingPart ? (
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-violet-50 text-violet-700 border border-violet-200 shrink-0">
                                        Câu {question.questionNumber}
                                      </span>
                                      {isEssayWritingFormatCode(part.formatCode) ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-violet-100 text-violet-800 border border-violet-200">
                                          <PenLine className="w-3 h-3 shrink-0" />
                                          <span>Đoạn văn ≥ {question.minChars || 80} chữ Hán</span>
                                        </span>
                                      ) : isPictureWritingFormatCode(part.formatCode) ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                          <PenLine className="w-3 h-3 shrink-0" />
                                          <span>Nhìn tranh · Đặt câu với từ cho sẵn</span>
                                        </span>
                                      ) : isSentenceWritingFormatCode(part.formatCode) ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                          <PenLine className="w-3 h-3 shrink-0" />
                                          <span>Đặt câu với từ cho sẵn</span>
                                        </span>
                                      ) : null}
                                    </div>
                                    {question.pinyin && (
                                      <p className="text-xs sm:text-sm text-slate-500 font-medium break-words whitespace-pre-line m-0">
                                        {question.pinyin}
                                      </p>
                                    )}
                                    {isPictureWritingFormatCode(part.formatCode) && question.imageUrl && (
                                      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center overflow-hidden">
                                        <img
                                          src={question.imageUrl}
                                          alt={`Tranh đề bài Câu ${question.questionNumber}`}
                                          className="max-h-56 w-auto object-contain rounded-lg"
                                        />
                                      </div>
                                    )}
                                    {isSentenceWritingFormatCode(part.formatCode) ? (
                                      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-violet-50/80 border border-violet-200 text-base sm:text-lg font-extrabold text-violet-950 tracking-wide">
                                        <span className="text-xs font-bold text-violet-600 uppercase tracking-wider">Từ cho sẵn:</span>
                                        <span>{question.content}</span>
                                      </div>
                                    ) : (
                                      <div className="text-base sm:text-lg font-bold text-slate-900 tracking-wide break-words whitespace-pre-line leading-relaxed">
                                        {question.content}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-start gap-2">
                                      <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-white text-slate-700 border border-slate-200 shrink-0 mt-0.5">
                                        Câu {question.questionNumber}
                                      </span>
                                      <span className="text-sm sm:text-base font-semibold text-slate-900 break-words whitespace-pre-line leading-relaxed">
                                        {question.content}
                                      </span>
                                    </div>
                                    {question.pinyin && (
                                      <p className="text-xs text-slate-500 italic mt-0.5 break-words whitespace-pre-line">{question.pinyin}</p>
                                    )}
                                  </>
                                )}
                              </div>
                              <span className="shrink-0 text-xs text-slate-500 font-mono whitespace-nowrap">
                                {Number(question.points).toFixed(1)} điểm
                              </span>
                            </div>

                            {/* Audio Player if Available */}
                            {question.audioUrl && (
                              <div className="mb-4">
                                <AudioPlayer
                                  variant="light"
                                  src={question.audioUrl}
                                  title={`Audio Câu ${question.questionNumber}`}
                                />
                              </div>
                            )}

                            {/* Format 1: LISTEN_IMAGE_3 (Image options A/B/C) */}
                            {part.formatCode === 'LISTEN_IMAGE_3' && question.options && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                                {question.options.map((opt) => {
                                  const isSelected =
                                    currentAnswer?.selectedOptionId === opt.id ||
                                    currentAnswer?.selectedKey === opt.label

                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleSelectOptionId(question.questionId, opt.id, opt.label)}
                                      className={`p-2.5 sm:p-3 rounded-xl border text-center flex flex-col items-center gap-2 transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 shadow-xs'
                                          : 'bg-white border-slate-200 hover:border-emerald-300'
                                      }`}
                                    >
                                      <span
                                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                                          isSelected
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        {opt.label}
                                      </span>
                                      {opt.imageUrl ? (
                                        <div className="w-full aspect-[4/3] max-h-44 bg-slate-50 rounded-lg border border-slate-100 p-1.5 flex items-center justify-center overflow-hidden">
                                          <img
                                            src={opt.imageUrl}
                                            alt={`Option ${opt.label}`}
                                            className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                                          />
                                        </div>
                                      ) : (
                                        <span className="text-xs text-slate-700 break-words">{opt.content}</span>
                                      )}
                                    </button>
                                  )
                                })}
                              </div>
                            )}

                            {/* Format 2, 4 & Reading MCQ: Text options A/B/C hoặc A/B/C/D & READ_SENTENCE_INSERT */}
                            {(part.formatCode === 'LISTEN_MCQ_3' ||
                              part.formatCode === 'LISTEN_MCQ_4' ||
                              part.formatCode === 'LISTEN_COMPREHENSION' ||
                              part.formatCode === 'READ_COMPREHENSION' ||
                              isSentenceInsertFormatCode(part.formatCode)) &&
                              question.options &&
                              question.options.length > 0 && (
                                <div
                                  className={`grid gap-2.5 sm:gap-3 ${
                                    isSentenceInsertFormatCode(part.formatCode)
                                      ? 'grid-cols-1'
                                      : question.options.length >= 4
                                        ? 'grid-cols-1 sm:grid-cols-2'
                                        : 'grid-cols-1 sm:grid-cols-3'
                                  }`}
                                >
                                  {question.options.map((opt) => {
                                    const isSelected =
                                      currentAnswer?.selectedOptionId === opt.id ||
                                      currentAnswer?.selectedKey === opt.label

                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => handleSelectOptionId(question.questionId, opt.id, opt.label)}
                                        className={`p-3 rounded-xl border text-left flex items-center gap-3 transition ${
                                          isSelected
                                            ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 shadow-xs'
                                            : 'bg-white border-slate-200 hover:border-emerald-300'
                                        }`}
                                      >
                                        <span
                                          className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${
                                            isSelected
                                              ? 'bg-emerald-600 text-white'
                                              : 'bg-slate-100 text-slate-700'
                                          }`}
                                        >
                                          {opt.label}
                                        </span>
                                        <span className="text-xs sm:text-sm font-medium text-slate-800 break-words min-w-0">
                                          {opt.content}
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              )}

                            {/* Format 3, 5, 6, 7: Matching A–F Key Selectors */}
                            {(part.formatCode === 'LISTEN_IMAGE_MATCH' ||
                              part.formatCode === 'READ_IMAGE_MATCH' ||
                              part.formatCode === 'READ_QA_MATCH' ||
                              part.formatCode === 'READ_WORD_BANK') && (
                              <div className="space-y-2">
                                <span className="text-xs text-slate-500 font-medium">
                                  Chọn thẻ ghép tương ứng (A–F):
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  {['A', 'B', 'C', 'D', 'E', 'F'].map((key) => {
                                    const isSelected = currentAnswer?.selectedKey === key

                                    return (
                                      <button
                                        key={key}
                                        type="button"
                                        onClick={() => handleSelectKey(question.questionId, key)}
                                        className={`px-3.5 py-2 rounded-xl border font-bold text-xs sm:text-sm transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                                          isSelected
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                        }`}
                                      >
                                        <span>Thẻ {key}</span>
                                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}
                            {/* Format 4: Writing Hanzi Input (Fill / Sentence Make / Picture Sentence / 80-char Essay) */}
                            {isWritingPart && (() => {
                              const isEssay = isEssayWritingFormatCode(part.formatCode)
                              const isSentence = isSentenceWritingFormatCode(part.formatCode)
                              const requiredMinChars = question.minChars || 80
                              const currentHanziCount = isEssay ? countHanziChars(currentAnswer?.textAnswer) : 0
                              const meetsMinChars = currentHanziCount >= requiredMinChars
                              return (
                              <div className="space-y-2 pt-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label
                                    htmlFor={`writing-input-${question.questionId}`}
                                    className="text-xs font-semibold text-slate-600"
                                  >
                                    {isEssay
                                      ? `Viết đoạn văn tiếng Trung giản thể theo chủ đề (tối thiểu ${requiredMinChars} chữ Hán):`
                                      : isPictureWritingFormatCode(part.formatCode)
                                        ? 'Quan sát tranh và đặt một câu tiếng Trung hoàn chỉnh có dùng từ cho sẵn:'
                                        : isSentence
                                          ? 'Đặt một câu tiếng Trung hoàn chỉnh có sử dụng từ cho sẵn:'
                                          : 'Gõ chữ Hán điền vào chỗ trống:'}
                                  </label>
                                  {isEssay ? (
                                    <span
                                      className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                                        meetsMinChars
                                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                          : currentHanziCount > 0
                                            ? 'text-amber-700 bg-amber-50 border-amber-200'
                                            : 'text-slate-500 bg-slate-100 border-slate-200'
                                      }`}
                                    >
                                      {currentHanziCount} / ≥ {requiredMinChars} chữ Hán
                                    </span>
                                  ) : currentAnswer?.textAnswer?.trim() ? (
                                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                      {currentAnswer.textAnswer.trim().length} ký tự
                                    </span>
                                  ) : null}
                                </div>
                                {isEssay ? (
                                  <div className="relative">
                                    <textarea
                                      id={`writing-input-${question.questionId}`}
                                      rows={7}
                                      lang="zh-Hans"
                                      autoComplete="off"
                                      value={currentAnswer?.textAnswer || ''}
                                      onChange={(e) => handleTextAnswerChange(question.questionId, e.target.value)}
                                      placeholder={`Viết đoạn văn ít nhất ${requiredMinChars} chữ Hán giản thể (nên triển khai mở đầu, diễn biến và cảm nghĩ/kết luận)...`}
                                      className="w-full px-4 py-3 pr-10 rounded-xl border border-slate-300 bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none text-base font-medium text-slate-900 placeholder:text-slate-400 placeholder:text-sm transition resize-y leading-relaxed"
                                    />
                                    {currentAnswer?.textAnswer && (
                                      <button
                                        type="button"
                                        onClick={() => handleTextAnswerChange(question.questionId, '')}
                                        className="absolute right-2.5 top-2.5 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                        title="Xóa nội dung đã nhập"
                                        aria-label="Xóa nội dung"
                                      >
                                        <X className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                ) : isSentence ? (
                                  <div className="relative">
                                    <textarea
                                      id={`writing-input-${question.questionId}`}
                                      rows={2}
                                      lang="zh-Hans"
                                      autoComplete="off"
                                      value={currentAnswer?.textAnswer || ''}
                                      onChange={(e) => handleTextAnswerChange(question.questionId, e.target.value)}
                                      placeholder={`Nhập câu hoàn chỉnh bằng chữ Hán chứa "${question.content || '...'}"`}
                                      className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none text-base font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:text-sm transition resize-y leading-relaxed"
                                    />
                                    {currentAnswer?.textAnswer && (
                                      <button
                                        type="button"
                                        onClick={() => handleTextAnswerChange(question.questionId, '')}
                                        className="absolute right-2.5 top-2.5 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                        title="Xóa nội dung đã nhập"
                                        aria-label="Xóa nội dung"
                                      >
                                        <X className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="relative flex items-center">
                                    <input
                                      id={`writing-input-${question.questionId}`}
                                      type="text"
                                      lang="zh-Hans"
                                      autoComplete="off"
                                      value={currentAnswer?.textAnswer || ''}
                                      onChange={(e) => handleTextAnswerChange(question.questionId, e.target.value)}
                                      placeholder="Nhập chữ Hán giản thể (VD: 茶)..."
                                      className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none text-base sm:text-lg font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:text-sm transition"
                                    />
                                    {currentAnswer?.textAnswer && (
                                      <button
                                        type="button"
                                        onClick={() => handleTextAnswerChange(question.questionId, '')}
                                        className="absolute right-2.5 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                        title="Xóa nội dung đã nhập"
                                        aria-label="Xóa nội dung"
                                      >
                                        <X className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                              )
                            })()}
                            {/* Format 5: Speaking Recorder (HSK 3 SPEAK_REPEAT / SPEAK_PICTURE_DESC / SPEAK_OPEN_RESPONSE) */}
                            {isSpeakingPart && user && (
                              <div className="space-y-3 pt-1">
                                {question.imageUrl && (
                                  <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center overflow-hidden">
                                    <img
                                      src={question.imageUrl}
                                      alt={`Tranh đề bài Câu ${question.questionNumber}`}
                                      className="max-h-64 w-auto object-contain rounded-lg"
                                    />
                                  </div>
                                )}
                                <SpeakingQuestionRecorder
                                  examId={examId}
                                  questionId={question.questionId}
                                  questionNumber={question.questionNumber}
                                  formatCode={part.formatCode}
                                  prepSeconds={question.prepSeconds ?? 0}
                                  speakSeconds={question.speakSeconds ?? 10}
                                  token={user.token}
                                  recorded={
                                    currentAnswer?.speakingVerificationToken
                                      ? {
                                          transcript: currentAnswer.speakingTranscript,
                                          pronunciationScore: currentAnswer.speakingPronunciationScore,
                                          localAudioUrl: currentAnswer.localAudioUrl,
                                        }
                                      : undefined
                                  }
                                  onRecorded={(payload) => handleSpeakingRecorded(question.questionId, payload)}
                                />
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </div>

        {/* Right sidebar: Sticky Question Palette & Submit Bar */}
        <aside className="lg:sticky lg:top-[84px] lg:self-start lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto space-y-4 sm:space-y-5">
            {/* Palette Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 whitespace-nowrap">
                  <LayoutGrid className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Bảng câu hỏi</span>
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap tabular-nums">
                  {answeredCount}/{totalQuestionsCount} câu
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                  style={{ width: `${totalQuestionsCount > 0 ? (answeredCount / totalQuestionsCount) * 100 : 0}%` }}
                />
              </div>

              {/* Dynamic Section Palettes (hỗ trợ HSK 1, HSK 2 & đề GV thêm/bớt câu) */}
              {exam?.sections.map((sec, secIdx) => {
                const secQuestions = sec.parts.flatMap((p) => p.questions)
                if (secQuestions.length === 0) return null
                const firstNum = secQuestions[0].questionNumber
                const lastNum = secQuestions[secQuestions.length - 1].questionNumber
                const isListeningSec = sec.name.toLowerCase().includes('nghe') || sec.name.includes('听力')
                const isSpeakingSec =
                  sec.name.toLowerCase().includes('nói') ||
                  sec.name.includes('口语') ||
                  sec.parts.some((p) => isSpeakingFormatCode(p.formatCode))
                const isWritingSec =
                  sec.name.toLowerCase().includes('viết') ||
                  sec.name.includes('书写') ||
                  sec.parts.some((p) => isWritingFormatCode(p.formatCode))
                return (
                  <div
                    key={sec.sectionId}
                    className={`space-y-1.5 ${secIdx > 0 ? 'pt-2.5 border-t border-slate-100' : ''}`}
                  >
                    <span
                      className={`text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
                        isListeningSec
                          ? 'text-sky-700'
                          : isSpeakingSec
                            ? 'text-rose-700'
                            : isWritingSec
                              ? 'text-violet-700'
                              : 'text-emerald-700'
                      }`}
                    >
                      {isListeningSec ? (
                        <Headphones className="w-3.5 h-3.5 shrink-0" />
                      ) : isSpeakingSec ? (
                        <Mic className="w-3.5 h-3.5 shrink-0" />
                      ) : isWritingSec ? (
                        <PenLine className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {sec.name} ({firstNum}–{lastNum})
                      </span>
                    </span>
                    <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-1.5">
                      {secQuestions.map((q) => {
                        const ans = answers[q.questionId]
                        const isAnswered = Boolean(
                          ans?.selectedKey ||
                            ans?.selectedOptionId ||
                            ans?.textAnswer?.trim() ||
                            ans?.speakingVerificationToken
                        )
                        return (
                          <button
                            key={q.questionId}
                            type="button"
                            onClick={() => handleJumpToQuestion(sec.sectionId, q.questionId)}
                            className={`h-8 rounded-lg text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                              isAnswered
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                            }`}
                          >
                            {q.questionNumber}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}

              {/* Submit CTA */}
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                className="w-full mt-2 py-2.5 sm:py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition flex items-center justify-center gap-2 shadow-xs whitespace-nowrap cursor-pointer"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>Nộp bài thi</span>
              </button>
            </div>

            {/* Inline Confirm Submit Card (No modal popup constraint) */}
            {showSubmitConfirm && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 shadow-md space-y-3.5 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>Xác nhận nộp bài?</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Bạn đã trả lời <strong className="text-slate-900">{answeredCount}</strong> trên tổng số{' '}
                  <strong className="text-slate-900">{totalQuestionsCount}</strong> câu hỏi.
                  {answeredCount < totalQuestionsCount && (
                    <span className="block mt-1 text-amber-800 font-medium">
                      Còn {totalQuestionsCount - answeredCount} câu chưa trả lời. Bạn có chắc chắn muốn nộp ngay?
                    </span>
                  )}
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSubmit()}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {isSubmitting ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Check className="w-4 h-4 shrink-0" /> Đồng ý nộp
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setShowSubmitConfirm(false)}
                    className="py-2.5 px-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold text-xs transition whitespace-nowrap cursor-pointer"
                  >
                    Làm tiếp
                  </button>
                </div>
              </div>
            )}
        </aside>
      </div>
    </main>
  </div>
)
}
