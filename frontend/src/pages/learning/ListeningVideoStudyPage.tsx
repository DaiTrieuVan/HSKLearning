import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  Award,
  RotateCcw,
  Volume2,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  BookOpen,
  Headphones,
  Pencil,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getListeningVideoDetail,
  updateListeningVideoProgress,
  type ListeningVideoCue,
  type ListeningVideoDetail,
} from '../../api/listeningVideo'
import { YouTubeSegmentPlayer } from '../../components/learning/YouTubeSegmentPlayer'
import { AddListeningVideoDrawer } from '../../components/learning/AddListeningVideoDrawer'
import { playCorrectSound, playWrongSound } from '../../utils/gameSounds'

type StudyMode = 'DICTATION' | 'SHADOWING'
type Difficulty = 'EASY' | 'MEDIUM' | 'HARD'

function stripPunctuation(text: string): string {
  return text
    .replace(/[\s\p{P}\p{S}，。！？、；：“”‘’（）《》【】·…—]/gu, '')
    .trim()
}

function normalizePinyin(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü/gi, 'u')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

interface DiffToken {
  char: string
  status: 'correct' | 'wrong' | 'missing'
}

function computeCharDiff(expectedClean: string, inputClean: string): DiffToken[] {
  const expChars = Array.from(expectedClean)
  const inpChars = Array.from(inputClean)
  return expChars.map((ch, idx) => {
    if (idx >= inpChars.length) {
      return { char: ch, status: 'missing' }
    }
    return {
      char: ch,
      status: inpChars[idx] === ch ? 'correct' : 'wrong',
    }
  })
}

export const ListeningVideoStudyPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const videoId = id ? parseInt(id, 10) : 0

  const [detail, setDetail] = useState<ListeningVideoDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editDrawerOpen, setEditDrawerOpen] = useState(false)

  const isAdmin = Boolean(user?.roles?.includes('ADMIN'))
  const canManage = Boolean(isAdmin || detail?.isOwner)

  // Study controls
  const [studyMode, setStudyMode] = useState<StudyMode>('DICTATION')
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM')
  const [showHint, setShowHint] = useState<boolean>(true)
  const [showAllTranscript, setShowAllTranscript] = useState<boolean>(false)

  // Active cue & dictation state
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const [replayNonce, setReplayNonce] = useState<number>(0)
  const [completedIds, setCompletedIds] = useState<Set<number>>(new Set())
  const [answerInput, setAnswerInput] = useState<string>('')
  const [revealedCount, setRevealedCount] = useState<number>(0)
  const [feedbackState, setFeedbackState] = useState<'IDLE' | 'CORRECT' | 'WRONG'>('IDLE')
  const [diffTokens, setDiffTokens] = useState<DiffToken[]>([])
  const [xpBanner, setXpBanner] = useState<number>(0)

  const inputRef = useRef<HTMLTextAreaElement>(null)
  const activeCueItemRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let ignore = false
    if (!user || !videoId) return
    setLoading(true)
    setError(null)

    getListeningVideoDetail(videoId, user.token)
      .then((data) => {
        if (ignore) return
        setDetail(data)
        setCompletedIds(new Set(data.completedCueIds || []))
        setActiveIndex(Math.min(data.lastCueIndex || 0, Math.max(0, data.cues.length - 1)))
      })
      .catch((err: any) => {
        if (!ignore) {
          setError(err?.message || 'Không thể tải bài luyện nghe YouTube.')
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [videoId, user])

  // Áp dụng quy tắc gợi ý theo độ khó
  useEffect(() => {
    if (difficulty === 'EASY') {
      setShowHint(true)
    } else if (difficulty === 'HARD') {
      setShowHint(false)
    }
  }, [difficulty])

  const cues = detail?.cues || []
  const activeCue: ListeningVideoCue | null = cues[activeIndex] || null
  const cleanExpectedHanzi = useMemo(() => (activeCue ? stripPunctuation(activeCue.hanzi) : ''), [activeCue])
  const expectedChars = useMemo(() => Array.from(cleanExpectedHanzi), [cleanExpectedHanzi])

  // Cuộn mượt câu đang chọn trong cột Lời thoại
  useEffect(() => {
    activeCueItemRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [activeIndex])

  const selectCue = useCallback((index: number, autoPlay: boolean) => {
    setActiveIndex(index)
    setAnswerInput('')
    setRevealedCount(0)
    setFeedbackState('IDLE')
    setDiffTokens([])
    if (autoPlay) {
      setReplayNonce((n) => n + 1)
    }
    setTimeout(() => {
      inputRef.current?.focus()
    }, 60)
  }, [])

  const handleRevealNextChar = useCallback(() => {
    if (!activeCue || difficulty === 'HARD') return
    setRevealedCount((prev) => {
      const next = Math.min(expectedChars.length, prev + 1)
      if (next > prev) {
        setAnswerInput(expectedChars.slice(0, next).join(''))
      }
      return next
    })
    inputRef.current?.focus()
  }, [activeCue, difficulty, expectedChars])

  // Phím tắt toàn trang: Ctrl (nhấn thả) -> nghe lại; Ctrl + Space -> hiện từ tiếp theo
  useEffect(() => {
    let ctrlPressedAlone = false

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        ctrlPressedAlone = true
        return
      }
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault()
        ctrlPressedAlone = false
        handleRevealNextChar()
        return
      }
      ctrlPressedAlone = false
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' && ctrlPressedAlone) {
        setReplayNonce((n) => n + 1)
      }
      ctrlPressedAlone = false
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [handleRevealNextChar])

  const markCueCompleted = useCallback(
    async (cue: ListeningVideoCue, nextIndex: number) => {
      if (!user || !detail) return
      setCompletedIds((prev) => {
        const next = new Set(prev)
        next.add(cue.id)
        return next
      })
      try {
        const res = await updateListeningVideoProgress(
          detail.id,
          { completedCueId: cue.id, lastCueIndex: nextIndex },
          user.token
        )
        setCompletedIds(new Set(res.completedCueIds))
        if (res.xpAwarded > 0) {
          setXpBanner(res.xpAwarded)
        }
      } catch {
        // Giữ trạng thái local nếu mạng gián đoạn
      }
    },
    [detail, user]
  )

  const handleCheckAnswer = async () => {
    if (!activeCue || !answerInput.trim()) return

    const inputCleanHanzi = stripPunctuation(answerInput)
    const isHanziMatch = inputCleanHanzi === cleanExpectedHanzi

    let isPinyinMatch = false
    if (difficulty !== 'HARD' && activeCue.pinyin && activeCue.pinyin.trim()) {
      const normalizedInput = normalizePinyin(answerInput)
      const normalizedExpected = normalizePinyin(activeCue.pinyin)
      isPinyinMatch = normalizedInput.length > 0 && normalizedInput === normalizedExpected
    }

    if (isHanziMatch || isPinyinMatch) {
      playCorrectSound()
      setFeedbackState('CORRECT')
      setDiffTokens([])
      setRevealedCount(expectedChars.length)

      const nextIdx = activeIndex < cues.length - 1 ? activeIndex + 1 : activeIndex
      await markCueCompleted(activeCue, nextIdx)

      if (activeIndex < cues.length - 1) {
        setTimeout(() => {
          selectCue(activeIndex + 1, true)
        }, 700)
      }
    } else {
      playWrongSound()
      setFeedbackState('WRONG')
      setDiffTokens(computeCharDiff(cleanExpectedHanzi, inputCleanHanzi))
    }
  }

  const handleResetProgress = async () => {
    if (!user || !detail) return
    try {
      await updateListeningVideoProgress(detail.id, { reset: true, lastCueIndex: 0 }, user.token)
      setCompletedIds(new Set())
      setXpBanner(0)
      selectCue(0, false)
    } catch {
      // ignore
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-11 h-11 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
        <p className="mt-3 text-sm font-bold text-slate-600">Đang tải phòng luyện nghe YouTube...</p>
      </div>
    )
  }

  if (error || !detail) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-7 text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center mb-3">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">Không thể mở bài luyện nghe</h2>
          <p className="text-xs text-slate-500 mt-1.5">{error || 'Bài nghe không tồn tại hoặc bạn không có quyền truy cập.'}</p>
          <button
            type="button"
            onClick={() => navigate('/listening')}
            className="mt-5 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Thư viện Luyện nghe</span>
          </button>
        </div>
      </div>
    )
  }

  const completedCount = completedIds.size
  const totalCues = cues.length
  const progressPercent = totalCues > 0 ? Math.round((completedCount / totalCues) * 100) : 0
  const isActiveCompleted = activeCue ? completedIds.has(activeCue.id) : false
  const canShowHint = difficulty !== 'HARD' && showHint

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* TOP DISTRACTION-FREE CONTROL BAR */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 py-2.5">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Back + Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/listening')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Thoát</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold shrink-0">
                  HSK {detail.hskLevel}
                </span>
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate m-0">
                  {detail.title}
                </h1>
              </div>
            </div>
          </div>

          {/* Right: Mode + Difficulty + Progress + Reset */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Chế độ luyện nghe"
              value={studyMode}
              onChange={(e) => setStudyMode(e.target.value as StudyMode)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-bold cursor-pointer focus:outline-none focus:border-emerald-500"
            >
              <option value="DICTATION">Nghe chép chính tả</option>
              <option value="SHADOWING">Nghe đọc hiểu (Hiện lời)</option>
            </select>

            {studyMode === 'DICTATION' && (
              <select
                aria-label="Độ khó"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-bold cursor-pointer focus:outline-none focus:border-emerald-500"
              >
                <option value="EASY">Dễ (Gợi ý + Hán/Pinyin)</option>
                <option value="MEDIUM">Trung bình (Hán/Pinyin)</option>
                <option value="HARD">Khó (Bắt buộc Chữ Hán)</option>
              </select>
            )}

            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
              <Headphones className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {completedCount}/{totalCues} câu ({progressPercent}%)
              </span>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => setEditDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
                title="Chỉnh sửa link YouTube, thông tin bài nghe và lời thoại"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Chỉnh sửa</span>
              </button>
            )}

            {completedCount > 0 && (
              <button
                type="button"
                onClick={handleResetProgress}
                title="Làm lại bài nghe từ đầu"
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* XP Completion Banner */}
      {xpBanner > 0 && (
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-emerald-900">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-emerald-600 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold">
                Xuất sắc! Bạn đã hoàn thành 100% bài luyện nghe và nhận thưởng +{xpBanner} XP!
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/listening')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Chọn bài nghe khác
            </button>
          </div>
        </div>
      )}

      {/* 3-COLUMN VOCAPY INTERACTIVE WORKSPACE */}
      <main className="max-w-[1440px] w-full mx-auto flex-1 p-3 sm:p-5 lg:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* COLUMN 1 (4/12): YOUTUBE PLAYER + SEGMENT CONTROLS */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-3">
            <YouTubeSegmentPlayer
              key={detail.youtubeVideoId}
              youtubeVideoId={detail.youtubeVideoId}
              activeCue={activeCue}
              replayNonce={replayNonce}
              onRevealNextChar={handleRevealNextChar}
            />

            {/* Quick Prev / Next Cue Navigation */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => selectCue(activeIndex - 1, true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Câu trước</span>
              </button>
              <span className="text-xs font-extrabold text-slate-600">
                Câu {activeIndex + 1} / {totalCues}
              </span>
              <button
                type="button"
                disabled={activeIndex >= totalCues - 1}
                onClick={() => selectCue(activeIndex + 1, true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <span>Câu tiếp</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* COLUMN 2 (4/12): INTERACTIVE DICTATION / SHADOWING BOX */}
          <div className="lg:col-span-7 xl:col-span-4">
            {studyMode === 'DICTATION' ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                {/* Character Slots Row (like Vocapy's •• • masks) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {expectedChars.map((ch, idx) => {
                    const isVisible = isActiveCompleted || idx < revealedCount || feedbackState === 'CORRECT'
                    return (
                      <span
                        key={idx}
                        className={`min-w-[28px] h-8 px-2 rounded-lg border text-sm font-black flex items-center justify-center hanzi transition-all ${
                          isVisible
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-sky-50/70 border-sky-200 text-sky-500'
                        }`}
                      >
                        {isVisible ? ch : '•'}
                      </span>
                    )
                  })}
                </div>

                {/* Header + Hint Toggle */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Gõ những gì bạn nghe được
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-extrabold">
                      {activeIndex + 1}/{totalCues}
                    </span>
                  </div>

                  {difficulty !== 'HARD' ? (
                    <button
                      type="button"
                      onClick={() => setShowHint((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                        showHint
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {showHint ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>Gợi ý</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-rose-600">Chế độ Khó: Ẩn gợi ý</span>
                  )}
                </div>

                {/* Hint Box (Pinyin + Vietnamese) */}
                {canShowHint && activeCue && (activeCue.pinyin || activeCue.translationVi) && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-0.5">
                    {activeCue.pinyin && (
                      <div className="text-xs font-bold text-amber-900">{activeCue.pinyin}</div>
                    )}
                    {activeCue.translationVi && (
                      <div className="text-xs text-amber-800/90">{activeCue.translationVi}</div>
                    )}
                  </div>
                )}

                {/* Answer Textarea */}
                <div>
                  <textarea
                    ref={inputRef}
                    rows={4}
                    value={answerInput}
                    onChange={(e) => {
                      setAnswerInput(e.target.value)
                      if (feedbackState !== 'IDLE') {
                        setFeedbackState('IDLE')
                        setDiffTokens([])
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        void handleCheckAnswer()
                      }
                    }}
                    placeholder={
                      difficulty === 'HARD'
                        ? 'Gõ chính xác chữ Hán bạn nghe được... (Enter để kiểm tra)'
                        : 'Gõ chữ Hán hoặc Pinyin bạn nghe được... (Enter để kiểm tra)'
                    }
                    className="w-full p-3.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none text-base font-semibold text-slate-900 hanzi resize-none"
                  />
                </div>

                {/* Character-level Diff Feedback */}
                {feedbackState === 'WRONG' && diffTokens.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                    <div className="text-xs font-extrabold text-rose-800">
                      Chưa khớp hoàn toàn — kiểm tra các vị trí tô đỏ/vàng rồi nghe lại nhé:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {diffTokens.map((tok, i) => (
                        <span
                          key={i}
                          className={`px-2 py-0.5 rounded-md text-sm font-black hanzi ${
                            tok.status === 'correct'
                              ? 'bg-emerald-100 text-emerald-800'
                              : tok.status === 'wrong'
                                ? 'bg-rose-200 text-rose-900'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {tok.status === 'correct' ? tok.char : '?'}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {feedbackState === 'CORRECT' && activeCue && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-emerald-800">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div className="text-xs font-extrabold">
                      Chính xác! <span className="hanzi text-sm ml-1">{activeCue.hanzi}</span>
                    </div>
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {difficulty !== 'HARD' && (
                      <button
                        type="button"
                        onClick={handleRevealNextChar}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        <span>Hé lộ 1 chữ</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeCue) return
                        setRevealedCount(expectedChars.length)
                        setAnswerInput(activeCue.hanzi)
                      }}
                      className="px-3 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                    >
                      Xem đáp án
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCheckAnswer()}
                    disabled={!answerInput.trim()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer transition-all active:scale-95"
                  >
                    Kiểm tra
                  </button>
                </div>
              </div>
            ) : (
              /* SHADOWING / READING MODE */
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 uppercase tracking-wider">
                    <BookOpen className="w-4 h-4" />
                    <span>Chế độ Nghe &amp; Đọc hiểu câu {activeIndex + 1}/{totalCues}</span>
                  </span>
                </div>

                {activeCue && (
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2.5">
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 hanzi leading-snug">
                      {activeCue.hanzi}
                    </div>
                    {activeCue.pinyin && (
                      <div className="text-base font-bold text-emerald-700">{activeCue.pinyin}</div>
                    )}
                    {activeCue.translationVi && (
                      <div className="text-sm text-slate-600">{activeCue.translationVi}</div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setReplayNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Nghe lại câu này</span>
                  </button>

                  {activeCue && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = activeIndex < cues.length - 1 ? activeIndex + 1 : activeIndex
                        void markCueCompleted(activeCue, nextIdx)
                        if (activeIndex < cues.length - 1) {
                          selectCue(activeIndex + 1, true)
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Đánh dấu đã hiểu &amp; Tiếp</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* COLUMN 3 (4/12): SYNCHRONIZED TRANSCRIPT LIST ("LỜI THOẠI") */}
          <div className="lg:col-span-12 xl:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col max-h-[calc(100vh-110px)]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 m-0">
                  Lời thoại
                </h2>
                <span className="text-[11px] font-bold text-slate-400">
                  (Bấm vào câu để nhảy video)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAllTranscript((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {showAllTranscript ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showAllTranscript ? 'Ẩn' : 'Hiện'}</span>
              </button>
            </div>

            {/* Transcript Overall Progress Bar */}
            <div className="flex items-center gap-2.5 mb-3">
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-[11px] font-extrabold text-slate-500 whitespace-nowrap">
                {completedCount}/{totalCues} • {progressPercent}%
              </span>
            </div>

            {/* Scrollable Cue List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {cues.map((cue, idx) => {
                const isActive = idx === activeIndex
                const isDone = completedIds.has(cue.id)
                const revealHanzi = isDone || showAllTranscript || studyMode === 'SHADOWING'
                const maskedDots = '•'.repeat(Math.min(12, Math.max(2, Array.from(stripPunctuation(cue.hanzi)).length)))

                return (
                  <button
                    key={cue.id}
                    ref={isActive ? activeCueItemRef : undefined}
                    type="button"
                    onClick={() => selectCue(idx, true)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col gap-1 ${
                      isActive
                        ? 'bg-sky-50/90 border-sky-400 shadow-2xs ring-1 ring-sky-200'
                        : isDone
                          ? 'bg-emerald-50/40 border-emerald-200/80 hover:bg-emerald-50'
                          : 'bg-slate-50/70 border-slate-200/80 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-black hanzi leading-snug ${
                          revealHanzi ? 'text-slate-900' : 'text-slate-400 tracking-widest'
                        }`}
                      >
                        {revealHanzi ? cue.hanzi : maskedDots}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          {formatClock(cue.startMs)}
                        </span>
                        {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                      </div>
                    </div>

                    {(canShowHint || revealHanzi) && cue.pinyin && (
                      <div className="text-xs font-semibold text-sky-700">{cue.pinyin}</div>
                    )}
                    {(canShowHint || revealHanzi) && cue.translationVi && (
                      <div className="text-xs text-slate-500">{cue.translationVi}</div>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </main>

      {user && canManage && (
        <AddListeningVideoDrawer
          open={editDrawerOpen}
          onClose={() => setEditDrawerOpen(false)}
          token={user.token}
          isAdmin={isAdmin}
          editingVideo={detail}
          onSaved={(updated) => {
            setDetail(updated)
            setCompletedIds(new Set(updated.completedCueIds || []))
            setActiveIndex((prev) => Math.min(prev, Math.max(0, updated.cues.length - 1)))
            setAnswerInput('')
            setRevealedCount(0)
            setFeedbackState('IDLE')
            setDiffTokens([])
          }}
        />
      )}
    </div>
  )
}

export default ListeningVideoStudyPage

