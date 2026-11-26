import React, { useRef, useState, useEffect, useCallback } from 'react'
import {
  RotateCcw,
  Undo2,
  Lightbulb,
  Grid,
  CheckCircle2,
  Layers,
  PenTool,
  BookOpen,
  Award,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import {
  type Point,
  matchStroke,
} from '../../utils/strokeMatching'
import { StrokeFeedback } from './StrokeFeedback'

export type ViewMode = 'compare' | 'handwriting' | 'system'

export interface HanziTraceCanvasProps {
  hanzi: string
  strokes: string[]
  medians: number[][][]
  viewMode?: ViewMode
  onViewModeChange?: (mode: ViewMode) => void
  onCompleted?: (totalScore: number) => void
}

type GridType = 'mi' | 'tian' | 'none'

export const HanziTraceCanvas: React.FC<HanziTraceCanvasProps> = ({
  hanzi,
  strokes,
  medians,
  viewMode: controlledViewMode,
  onViewModeChange,
  onCompleted,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const innerAreaRef = useRef<HTMLDivElement | null>(null)

  const [currentStrokeIndex, setCurrentStrokeIndex] = useState<number>(0)
  const pointsRef = useRef<Point[]>([])
  const isDrawingRef = useRef<boolean>(false)

  const [userStrokesHistory, setUserStrokesHistory] = useState<Point[][]>([])
  const [internalViewMode, setInternalViewMode] = useState<ViewMode>('compare')

  const viewMode = controlledViewMode ?? internalViewMode
  const setViewMode = onViewModeChange ?? setInternalViewMode

  const [feedbackStatus, setFeedbackStatus] = useState<
    'idle' | 'drawing' | 'success_stroke' | 'error_stroke' | 'completed'
  >('idle')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [strokeScores, setStrokeScores] = useState<number[]>([])
  const [showScoreDetails, setShowScoreDetails] = useState<boolean>(false)

  const [gridType, setGridType] = useState<GridType>('mi')
  const [showHint, setShowHint] = useState<boolean>(true)
  const [flashColor, setFlashColor] = useState<'none' | 'green' | 'red'>('none')

  const totalStrokes = strokes.length

  const redrawCanvas = useCallback(
    (activePoints: Point[], history: Point[][], mode: ViewMode) => {
      const canvas = canvasRef.current
      const area = innerAreaRef.current
      if (!canvas || !area) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const rect = area.getBoundingClientRect()
      const width = rect.width
      const height = rect.height
      if (width <= 0 || height <= 0) return

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const dpr = window.devicePixelRatio || 1
      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      if (mode === 'compare' || mode === 'handwriting') {
        ctx.lineWidth = 11
        ctx.strokeStyle = mode === 'compare' ? '#047857' : '#0f172a'

        history.forEach(stroke => {
          if (stroke.length < 2) return
          ctx.beginPath()
          ctx.moveTo(stroke[0].x * width, stroke[0].y * height)
          for (let i = 1; i < stroke.length; i++) {
            ctx.lineTo(stroke[i].x * width, stroke[i].y * height)
          }
          ctx.stroke()
        })
      }

      if (activePoints.length >= 2) {
        ctx.lineWidth = 12
        ctx.strokeStyle = '#10b981'
        ctx.beginPath()
        ctx.moveTo(activePoints[0].x, activePoints[0].y)
        for (let i = 1; i < activePoints.length; i++) {
          ctx.lineTo(activePoints[i].x, activePoints[i].y)
        }
        ctx.stroke()
      }

      ctx.restore()
    },
    []
  )

  // Reset bảng luyện viết chỉ khi chuyển sang chữ Hán khác (không xóa nét khi đổi viewMode)
  useEffect(() => {
    isDrawingRef.current = false
    pointsRef.current = []
    setCurrentStrokeIndex(0)
    setUserStrokesHistory([])
    setFeedbackStatus('idle')
    setErrorMessage('')
    setStrokeScores([])
    setShowScoreDetails(false)
  }, [hanzi])

  const updateCanvasSize = useCallback(() => {
    const canvas = canvasRef.current
    const area = innerAreaRef.current
    if (!canvas || !area) return
    const rect = area.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      redrawCanvas(pointsRef.current, userStrokesHistory, viewMode)
    }
  }, [userStrokesHistory, viewMode, redrawCanvas])

  useEffect(() => {
    updateCanvasSize()
    const area = innerAreaRef.current
    if (!area) return

    const ro = new ResizeObserver(() => {
      if (!isDrawingRef.current) {
        updateCanvasSize()
      }
    })
    ro.observe(area)

    window.addEventListener('resize', updateCanvasSize)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateCanvasSize)
    }
  }, [updateCanvasSize])

  useEffect(() => {
    redrawCanvas(pointsRef.current, userStrokesHistory, viewMode)
  }, [viewMode, userStrokesHistory, redrawCanvas])

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    if (feedbackStatus === 'completed') return

    const canvas = canvasRef.current
    if (!canvas) return

    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }

    const rect = canvas.getBoundingClientRect()
    const startPoint: Point = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }

    isDrawingRef.current = true
    pointsRef.current = [startPoint]
    setFeedbackStatus('drawing')
    setFlashColor('none')
    redrawCanvas([startPoint], userStrokesHistory, viewMode)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return
    e.preventDefault()

    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const newPoint: Point = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }

    pointsRef.current.push(newPoint)
    redrawCanvas(pointsRef.current, userStrokesHistory, viewMode)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return
    e.preventDefault()
    isDrawingRef.current = false

    const canvas = canvasRef.current
    if (!canvas) return

    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId)
      }
    } catch {
      // ignore
    }

    const rect = canvas.getBoundingClientRect()
    const width = rect.width
    const height = rect.height
    const drawnPoints = pointsRef.current
    pointsRef.current = []

    if (drawnPoints.length < 2) {
      redrawCanvas([], userStrokesHistory, viewMode)
      setFeedbackStatus('idle')
      return
    }

    const expectedMedian = medians[currentStrokeIndex] as Array<[number, number]>
    const matchResult = matchStroke(
      drawnPoints,
      expectedMedian,
      currentStrokeIndex,
      width,
      height
    )

    if (matchResult.isMatch) {
      setFlashColor('green')
      setTimeout(() => setFlashColor('none'), 400)

      const normalizedStroke: Point[] = drawnPoints.map(p => ({
        x: p.x / width,
        y: p.y / height,
      }))
      const newHistory = [...userStrokesHistory, normalizedStroke]
      setUserStrokesHistory(newHistory)

      const nextIndex = currentStrokeIndex + 1
      const newScores = [...strokeScores, matchResult.score]
      setStrokeScores(newScores)

      redrawCanvas([], newHistory, viewMode)

      if (nextIndex >= totalStrokes) {
        setCurrentStrokeIndex(totalStrokes)
        setFeedbackStatus('completed')
        const avgScore = Math.round(
          newScores.reduce((a, b) => a + b, 0) / newScores.length
        )
        if (onCompleted) {
          onCompleted(avgScore)
        }
      } else {
        setCurrentStrokeIndex(nextIndex)
        setFeedbackStatus('success_stroke')
      }
    } else {
      setFlashColor('red')
      setTimeout(() => setFlashColor('none'), 400)
      setFeedbackStatus('error_stroke')
      setErrorMessage(matchResult.feedbackMessage)
      redrawCanvas([], userStrokesHistory, viewMode)
    }
  }

  const handleReset = () => {
    isDrawingRef.current = false
    pointsRef.current = []
    setCurrentStrokeIndex(0)
    setUserStrokesHistory([])
    setFeedbackStatus('idle')
    setErrorMessage('')
    setStrokeScores([])
    setShowScoreDetails(false)
    redrawCanvas([], [], viewMode)
  }

  const handleUndo = () => {
    if (currentStrokeIndex > 0) {
      isDrawingRef.current = false
      pointsRef.current = []
      const nextIndex = currentStrokeIndex - 1
      const nextHistory = userStrokesHistory.slice(0, -1)
      setCurrentStrokeIndex(nextIndex)
      setUserStrokesHistory(nextHistory)
      setStrokeScores(prev => prev.slice(0, -1))
      setFeedbackStatus('idle')
      setErrorMessage('')
      redrawCanvas([], nextHistory, viewMode)
    }
  }

  const currentMedian = medians[currentStrokeIndex]
  const hintStartFont =
    showHint &&
    currentStrokeIndex < totalStrokes &&
    currentMedian &&
    currentMedian.length > 0
      ? currentMedian[0]
      : null

  const avgTotalScore =
    strokeScores.length > 0
      ? Math.round(strokeScores.reduce((a, b) => a + b, 0) / strokeScores.length)
      : 0

  const getScoreRating = (sc: number) => {
    if (sc >= 90) return { label: 'Xuất sắc', color: '#059669', bg: '#ecfdf5' }
    if (sc >= 75) return { label: 'Rất tốt', color: '#0d9488', bg: '#f0fdfa' }
    if (sc >= 60) return { label: 'Khá tốt', color: '#d97706', bg: '#fffbeb' }
    return { label: 'Cần luyện thêm', color: '#ea580c', bg: '#fff7ed' }
  }

  return (
    <div className="flex flex-col items-center gap-2.5 w-full max-w-[460px] mx-auto min-w-0">
      {/* Chỉ render switcher nội bộ khi component không được control từ Header */}
      {!controlledViewMode && (
        <div className="flex items-center justify-center bg-slate-100 p-1 rounded-xl gap-1 w-full max-w-[360px] box-border">
          <button
            type="button"
            onClick={() => setViewMode('compare')}
            className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-xs cursor-pointer transition whitespace-nowrap ${
              viewMode === 'compare'
                ? 'bg-white text-emerald-600 font-bold shadow-xs'
                : 'text-slate-500 font-semibold'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Đối chiếu</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('handwriting')}
            className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-xs cursor-pointer transition whitespace-nowrap ${
              viewMode === 'handwriting'
                ? 'bg-white text-slate-900 font-bold shadow-xs'
                : 'text-slate-500 font-semibold'
            }`}
          >
            <PenTool className="w-3.5 h-3.5 shrink-0" />
            <span>Chữ tôi viết</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('system')}
            className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-xs cursor-pointer transition whitespace-nowrap ${
              viewMode === 'system'
                ? 'bg-white text-sky-600 font-bold shadow-xs'
                : 'text-slate-500 font-semibold'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Mẫu chuẩn</span>
          </button>
        </div>
      )}

      {/* Vùng ô luyện viết — kích thước đồng nhất 1:1 với Animator bên trái */}
      <div
        ref={containerRef}
        className="relative w-full aspect-square max-w-[250px] sm:max-w-[280px] xl:max-w-[300px] bg-white rounded-2xl overflow-hidden select-none touch-none box-border p-2 transition-colors"
        style={{
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.05)',
          border: `2px solid ${
            flashColor === 'green'
              ? '#10b981'
              : flashColor === 'red'
              ? '#ef4444'
              : '#e2e8f0'
          }`,
          WebkitUserSelect: 'none',
        }}
      >
        <div
          ref={innerAreaRef}
          className="relative w-full h-full select-none touch-none"
          style={{ WebkitUserSelect: 'none' }}
        >
          {/* Layer 1: Lưới & nét mẫu SVG */}
          <svg
            viewBox="0 0 1024 1024"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {gridType !== 'none' && (
              <g stroke="#cbd5e1" strokeWidth="2" strokeDasharray="8 8">
                <rect
                  x="2"
                  y="2"
                  width="1020"
                  height="1020"
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="4"
                  strokeDasharray="none"
                />
                <line x1="512" y1="0" x2="512" y2="1024" />
                <line x1="0" y1="512" x2="1024" y2="512" />
                {gridType === 'mi' && (
                  <>
                    <line x1="0" y1="0" x2="1024" y2="1024" />
                    <line x1="0" y1="1024" x2="1024" y2="0" />
                  </>
                )}
              </g>
            )}

            <g transform="scale(1, -1) translate(0, -900)">
              <g fill="#f1f5f9" opacity={viewMode === 'handwriting' ? '0.2' : '0.8'}>
                {strokes.map((path, idx) => (
                  <path key={`ghost-${idx}`} d={path} />
                ))}
              </g>

              {showHint && currentStrokeIndex < totalStrokes && (
                <path
                  d={strokes[currentStrokeIndex]}
                  fill="#dcfce7"
                  stroke="#86efac"
                  strokeWidth="8"
                  strokeDasharray="16 8"
                  opacity="0.9"
                />
              )}

              {viewMode === 'system' && (
                <g fill="#0f172a">
                  {strokes.slice(0, currentStrokeIndex).map((path, idx) => (
                    <path key={`done-sys-${idx}`} d={path} />
                  ))}
                </g>
              )}

              {viewMode === 'compare' && (
                <g fill="#94a3b8" opacity="0.35">
                  {strokes.slice(0, currentStrokeIndex).map((path, idx) => (
                    <path key={`done-comp-${idx}`} d={path} />
                  ))}
                </g>
              )}

              {hintStartFont && (
                <g>
                  <circle
                    cx={hintStartFont[0]}
                    cy={hintStartFont[1]}
                    r="38"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="5"
                    opacity="0.75"
                  />
                  <circle
                    cx={hintStartFont[0]}
                    cy={hintStartFont[1]}
                    r="22"
                    fill="#10b981"
                    stroke="#ffffff"
                    strokeWidth="6"
                  />
                </g>
              )}
            </g>
          </svg>

          {/* Layer 2: Canvas nhận thao tác vẽ */}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 w-full h-full select-none touch-none"
            style={{
              cursor: feedbackStatus === 'completed' ? 'default' : 'crosshair',
              WebkitUserSelect: 'none',
            }}
          />

          {/* Badge thứ tự nét */}
          <div
            className="absolute bottom-1.5 right-1.5 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-full px-2.5 py-0.5 text-[11px] font-bold flex items-center gap-1 pointer-events-none shadow-xs"
            style={{
              color: currentStrokeIndex >= totalStrokes ? '#10b981' : '#475569',
            }}
          >
            {currentStrokeIndex >= totalStrokes ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>Xong ({totalStrokes} nét)</span>
              </>
            ) : (
              <span>
                Nét {currentStrokeIndex + 1} / {totalStrokes}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Thanh công cụ thao tác gọn trên 1 hàng */}
      <div className="flex flex-wrap items-center justify-center sm:justify-between w-full gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={currentStrokeIndex === 0 || feedbackStatus === 'completed'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold cursor-pointer transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Lùi 1 nét</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Viết lại</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHint(!showHint)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
              showHint
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Lightbulb className={`w-3.5 h-3.5 ${showHint ? 'text-emerald-500' : 'text-slate-400'}`} />
            <span>{showHint ? 'Gợi ý: Bật' : 'Gợi ý: Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next: GridType =
                gridType === 'mi' ? 'tian' : gridType === 'tian' ? 'none' : 'mi'
              setGridType(next)
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition"
            title="Đổi kiểu lưới chữ"
          >
            <Grid className="w-3.5 h-3.5 text-emerald-500" />
            <span>
              {gridType === 'mi' ? 'Lưới 米' : gridType === 'tian' ? 'Lưới 田' : 'Tắt lưới'}
            </span>
          </button>
        </div>
      </div>

      {/* Thông điệp phản hồi kết quả nét vẽ — siêu gọn */}
      <div className="w-full min-h-[36px] flex flex-col justify-center">
        <StrokeFeedback
          status={feedbackStatus}
          currentStrokeIndex={currentStrokeIndex}
          totalStrokes={totalStrokes}
          errorMessage={errorMessage}
          hanzi={hanzi}
          score={avgTotalScore > 0 ? avgTotalScore : undefined}
          onReset={handleReset}
        />
      </div>

      {/* Chi tiết điểm từng nét dạng Accordion gọn khi đã hoàn thành */}
      {feedbackStatus === 'completed' && (
        <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-500" />
              <span className="font-bold text-xs text-slate-800">Đánh giá chất lượng nét</span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[11px]"
                style={{
                  backgroundColor: getScoreRating(avgTotalScore).bg,
                  color: getScoreRating(avgTotalScore).color,
                }}
              >
                {getScoreRating(avgTotalScore).label} · {avgTotalScore}/100
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowScoreDetails(!showScoreDetails)}
              className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <span>Chi tiết {strokeScores.length} nét</span>
              {showScoreDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showScoreDetails && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 bg-white p-2 rounded-lg border border-slate-200">
              {strokeScores.map((sc, i) => (
                <div
                  key={`score-item-${i}`}
                  className="flex flex-col items-center py-1 px-1 bg-slate-50 rounded-md border border-slate-100"
                >
                  <span className="text-[10px] text-slate-500">Nét {i + 1}</span>
                  <span
                    className="text-xs font-bold"
                    style={{
                      color: sc >= 80 ? '#059669' : sc >= 60 ? '#d97706' : '#ea580c',
                    }}
                  >
                    {sc}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
