import React from 'react'
import { CheckCircle2, AlertCircle, Sparkles, Info, RotateCcw, PenTool } from 'lucide-react'
import type { StrokeErrorReason } from '../../utils/strokeMatching'

export interface StrokeFeedbackProps {
  status: 'idle' | 'drawing' | 'success_stroke' | 'error_stroke' | 'completed'
  currentStrokeIndex: number
  totalStrokes: number
  errorReason?: StrokeErrorReason
  errorMessage?: string
  hanzi: string
  score?: number
  onReset?: () => void
}

export const StrokeFeedback: React.FC<StrokeFeedbackProps> = ({
  status,
  currentStrokeIndex,
  totalStrokes,
  errorMessage,
  hanzi,
  score,
  onReset,
}) => {
  if (status === 'drawing') {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold">
        <PenTool className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>
          Đang viết nét thứ <strong>{currentStrokeIndex + 1}</strong>... Vẽ theo hướng gợi ý.
        </span>
      </div>
    )
  }

  if (status === 'idle') {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50/70 border border-emerald-200/80 rounded-xl text-xs text-emerald-800 font-semibold">
        <Info className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Bắt đầu vẽ nét <strong>{currentStrokeIndex + 1}/{totalStrokes}</strong> của chữ <strong>{hanzi}</strong>.
        </span>
      </div>
    )
  }

  if (status === 'error_stroke') {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
      >
        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
        <div className="min-w-0 truncate">
          <strong className="mr-1">Nét {currentStrokeIndex + 1} chưa chuẩn:</strong>
          <span className="text-red-700">
            {errorMessage || 'Sai thứ tự hoặc hướng nét, thử lại theo nét gợi ý!'}
          </span>
        </div>
      </div>
    )
  }

  if (status === 'success_stroke') {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Chuẩn rồi! Hoàn thành nét <strong>{currentStrokeIndex}</strong> — tiếp tục nét tiếp theo.
        </span>
      </div>
    )
  }

  if (status === 'completed') {
    return (
      <div className="flex items-center justify-between flex-wrap gap-2 px-3 py-2 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-extrabold text-xs sm:text-sm">
            Hoàn thành chữ {hanzi}!
            {score !== undefined && (
              <span className="ml-1.5 font-bold text-emerald-700">({score}/100 điểm)</span>
            )}
          </span>
        </div>

        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Viết lại</span>
          </button>
        )}
      </div>
    )
  }

  return null
}
