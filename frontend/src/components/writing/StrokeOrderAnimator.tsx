import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Grid,
  Eye,
  EyeOff,
  Gauge,
} from 'lucide-react'

export interface StrokeOrderAnimatorProps {
  hanzi: string
  strokes: string[]
  medians?: number[][][]
}

type GridType = 'mi' | 'tian' | 'none'

export const StrokeOrderAnimator: React.FC<StrokeOrderAnimatorProps> = ({
  hanzi,
  strokes,
}) => {
  const [currentStroke, setCurrentStroke] = useState<number>(0)
  const [isPlaying, setIsPlaying] = useState<boolean>(true)
  const [speed, setSpeed] = useState<number>(1)
  const [gridType, setGridType] = useState<GridType>('mi')
  const [showGhost, setShowGhost] = useState<boolean>(true)

  const strokeCount = strokes.length
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Reset về nét đầu tiên khi đổi chữ Hán
  useEffect(() => {
    setCurrentStroke(0)
    setIsPlaying(true)
  }, [hanzi])

  const handleNext = useCallback(() => {
    setCurrentStroke(prev => (prev + 1) % (strokeCount + 1))
  }, [strokeCount])

  const handlePrev = useCallback(() => {
    setCurrentStroke(prev => (prev === 0 ? strokeCount : prev - 1))
  }, [strokeCount])

  const handleReplay = () => {
    setCurrentStroke(0)
    setIsPlaying(true)
  }

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current)
      return
    }

    const intervalTime = Math.max(300, Math.round(900 / speed))
    timerRef.current = setInterval(() => {
      setCurrentStroke(prev => {
        if (prev >= strokeCount) {
          return 0
        }
        return prev + 1
      })
    }, intervalTime)

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isPlaying, speed, strokeCount])

  const speedOptions = [0.5, 1, 1.5, 2]

  return (
    <div className="flex flex-col items-center gap-2.5 w-full max-w-[440px] mx-auto min-w-0">
      {/* Khung vẽ SVG minh họa thứ tự nét — co gọn để vừa 1 màn hình */}
      <div
        className="relative w-full aspect-square max-w-[250px] sm:max-w-[280px] xl:max-w-[300px] bg-white rounded-2xl overflow-hidden flex items-center justify-center box-border p-2"
        style={{
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.05)',
          border: '2px solid #e2e8f0',
        }}
      >
        <svg
          viewBox="0 0 1024 1024"
          className="w-full h-full"
          role="img"
          aria-label={`Hoạt ảnh thứ tự nét của chữ ${hanzi}`}
        >
          {/* Lưới ô chữ Mễ tự (米) hoặc Điền tự (田) */}
          {gridType !== 'none' && (
            <g stroke="#cbd5e1" strokeWidth="2" strokeDasharray="8 8">
              <rect x="2" y="2" width="1020" height="1020" fill="none" stroke="#94a3b8" strokeWidth="4" strokeDasharray="none" />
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

          {/* Nhóm nét chữ Hán MakeMeAHanzi */}
          <g transform="scale(1, -1) translate(0, -900)">
            {showGhost && (
              <g fill="#e2e8f0" opacity="0.65">
                {strokes.map((strokePath, idx) => (
                  <path key={`ghost-${idx}`} d={strokePath} />
                ))}
              </g>
            )}

            <g fill="#1e293b">
              {strokes.slice(0, Math.max(0, currentStroke - 1)).map((strokePath, idx) => (
                <path key={`completed-${idx}`} d={strokePath} />
              ))}
            </g>

            {currentStroke > 0 && currentStroke <= strokeCount && (
              <path
                d={strokes[currentStroke - 1]}
                fill="#10b981"
                style={{
                  filter: 'drop-shadow(0px 0px 6px rgba(16, 185, 129, 0.5))',
                  transition: 'fill 0.2s ease',
                }}
              />
            )}
          </g>
        </svg>

        {/* Huy hiệu hiển thị nét hiện tại */}
        <div
          className="absolute bottom-2 right-2 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
          style={{
            color: currentStroke > 0 ? '#10b981' : '#64748b',
          }}
        >
          {currentStroke === 0 ? 'Bắt đầu' : `Nét ${currentStroke} / ${strokeCount}`}
        </div>
      </div>

      {/* Thanh điều khiển phát hoạt ảnh & tùy chọn hiển thị gom gọn */}
      <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl w-full border border-slate-200 box-border">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false)
              handlePrev()
            }}
            title="Nét trước"
            aria-label="Nét trước"
            className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer flex items-center justify-center transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            title={isPlaying ? 'Tạm dừng hoạt ảnh' : 'Phát hoạt ảnh'}
            aria-label={isPlaying ? 'Tạm dừng hoạt ảnh' : 'Phát hoạt ảnh'}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5 transition"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Dừng' : 'Phát'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false)
              handleNext()
            }}
            title="Nét tiếp theo"
            aria-label="Nét tiếp theo"
            className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer flex items-center justify-center transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleReplay}
            title="Phát lại từ đầu"
            aria-label="Phát lại từ đầu"
            className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer flex items-center justify-center transition"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Tốc độ */}
          <div className="flex items-center gap-1">
            <Gauge className="w-3.5 h-3.5 text-slate-400" />
            <div className="flex gap-0.5">
              {speedOptions.map(opt => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSpeed(opt)}
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition ${
                    speed === opt
                      ? 'bg-emerald-500 text-white'
                      : 'text-slate-500 hover:bg-slate-200/70'
                  }`}
                >
                  {opt}x
                </button>
              ))}
            </div>
          </div>

          <div className="w-px h-4 bg-slate-200" />

          {/* Nút gọn đổi lưới & ẩn/hiện chữ mờ */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const nextGrid: GridType = gridType === 'mi' ? 'tian' : gridType === 'tian' ? 'none' : 'mi'
                setGridType(nextGrid)
              }}
              title={`Lưới: ${gridType === 'mi' ? 'Mễ tự (米)' : gridType === 'tian' ? 'Điền tự (田)' : 'Tắt'}`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
            >
              <Grid className="w-3.5 h-3.5 text-emerald-500" />
              <span>{gridType === 'mi' ? '米' : gridType === 'tian' ? '田' : 'Tắt'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGhost(!showGhost)}
              title={showGhost ? 'Ẩn chữ mờ' : 'Hiện chữ mờ'}
              className={`p-1.5 rounded-lg border cursor-pointer flex items-center justify-center transition ${
                showGhost
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-600'
                  : 'border-slate-300 bg-white text-slate-400 hover:bg-slate-100'
              }`}
            >
              {showGhost ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
