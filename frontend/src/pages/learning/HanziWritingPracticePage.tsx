import React, { useState, useEffect } from 'react'
import {
  PenTool,
  Film,
  AlertCircle,
  Sparkles,
  BookOpen,
  Info,
  RefreshCw,
  Lightbulb,
  Layers,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  type HanziStrokeDetail,
  getCharacterStrokes,
} from '../../api/writing'
import { StrokeOrderAnimator } from '../../components/writing/StrokeOrderAnimator'
import { HanziTraceCanvas, type ViewMode } from '../../components/writing/HanziTraceCanvas'
import { HanziCharacterPicker } from '../../components/writing/HanziCharacterPicker'

export const HanziWritingPracticePage: React.FC = () => {
  const { user } = useAuth()
  const token = user?.token || ''

  const [selectedHanzi, setSelectedHanzi] = useState<string>('你')
  const [strokeDetail, setStrokeDetail] = useState<HanziStrokeDetail | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [errorStatus, setErrorStatus] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('compare')

  // Tải dữ liệu nét của chữ Hán đã chọn
  useEffect(() => {
    let isCurrent = true

    const fetchStrokes = async () => {
      if (!token || !selectedHanzi) return

      setLoading(true)
      setErrorStatus(null)

      try {
        const data = await getCharacterStrokes(token, selectedHanzi)
        if (isCurrent) {
          setStrokeDetail(data)
        }
      } catch (err: unknown) {
        if (isCurrent) {
          setStrokeDetail(null)
          const apiErr = err as { code?: string; message?: string }
          if (apiErr.code === 'HANZI_STROKE_DATA_NOT_FOUND') {
            setErrorStatus('Chưa hỗ trợ chữ này')
          } else {
            setErrorStatus(
              apiErr.message || 'Không thể tải dữ liệu nét vẽ của chữ này.'
            )
          }
        }
      } finally {
        if (isCurrent) {
          setLoading(false)
        }
      }
    }

    void fetchStrokes()

    return () => {
      isCurrent = false
    }
  }, [token, selectedHanzi])

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-3 w-full box-border overflow-x-hidden">
      {/* Bộ chọn chữ Hán siêu gọn trên 1 hàng */}
      <HanziCharacterPicker
        token={token}
        selectedHanzi={selectedHanzi}
        onSelectHanzi={hanzi => setSelectedHanzi(hanzi)}
      />

      {/* Trạng thái Loading */}
      {loading && (
        <div className="bg-white rounded-2xl border border-slate-200 py-14 px-5 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-7 h-7 text-emerald-500 animate-spin" />
          <div className="text-sm font-semibold">
            Đang tải dữ liệu thứ tự nét cho chữ &quot;{selectedHanzi}&quot;...
          </div>
        </div>
      )}

      {/* Trạng thái Lỗi / Chưa hỗ trợ */}
      {!loading && errorStatus && (
        <div
          role="alert"
          className="p-8 flex flex-col items-center text-center gap-3 bg-red-50 rounded-2xl border border-red-200"
        >
          <div className="p-3 rounded-full bg-red-100 flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>

          <div className="max-w-md">
            <h2 className="text-lg font-extrabold text-red-900 mb-1">
              {errorStatus}
            </h2>
            <p className="text-xs sm:text-sm text-red-700 m-0 leading-relaxed">
              Chữ Hán <strong>{selectedHanzi}</strong> hiện chưa có dữ liệu tọa độ nét. Bạn có thể chọn chữ phổ biến như <strong>你</strong> hoặc <strong>好</strong> để tiếp tục luyện viết.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedHanzi('你')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs sm:text-sm cursor-pointer transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>Chuyển sang chữ [你]</span>
          </button>
        </div>
      )}

      {/* Bố cục Song song (Dual View Layout) — cân đối 2 cột vừa khít 1 màn hình */}
      {!loading && !errorStatus && strokeDetail && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 items-stretch">
          {/* CỘT TRÁI: Hình mẫu chuẩn & Hoạt ảnh thứ tự nét */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 min-w-0 border border-slate-200/90 shadow-xs">
            {/* Header Cột Trái */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center text-xl font-black shrink-0 shadow-xs">
                  {selectedHanzi}
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-[0.95rem] font-extrabold text-slate-800 leading-tight">
                    Chữ mẫu: <strong>{selectedHanzi}</strong>
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Tổng số: {strokeDetail.strokeCount} nét</span>
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 shrink-0 whitespace-nowrap">
                <Film className="w-3.5 h-3.5 text-emerald-500" />
                <span>Hoạt ảnh mẫu</span>
              </div>
            </div>

            {/* Khung Animator */}
            <div className="flex flex-col items-center justify-center flex-1">
              <StrokeOrderAnimator
                hanzi={strokeDetail.hanzi}
                strokes={strokeDetail.strokes}
                medians={strokeDetail.medians}
              />
            </div>

            {/* Gợi ý quy tắc bút thuận thu gọn 1 dòng */}
            <div className="bg-slate-50 rounded-xl border border-slate-200/80 px-3 py-2 flex items-center gap-2 text-[11px] text-slate-600">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="leading-snug">
                <strong className="text-slate-700">Bút thuận:</strong> Ngang trước sổ sau &bull; Phẩy trước mác sau &bull; Trên trước dưới sau &bull; Trái trước phải sau &bull; Ngoài trước trong sau
              </span>
            </div>
          </div>

          {/* CỘT PHẢI: Không gian luyện viết tay tương tác */}
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 min-w-0 border border-slate-200/90 shadow-xs">
            {/* Header Cột Phải tích hợp sẵn bộ chuyển chế độ hiển thị */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <PenTool className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="text-sm sm:text-[0.95rem] font-extrabold text-slate-800 whitespace-nowrap">
                  Bảng luyện viết chữ
                </span>
              </div>

              <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg gap-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('compare')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] cursor-pointer transition whitespace-nowrap ${
                    viewMode === 'compare'
                      ? 'bg-white text-emerald-600 font-bold shadow-xs'
                      : 'text-slate-500 font-semibold hover:text-slate-700'
                  }`}
                  title="Xem nét mẫu mờ kết hợp nét bạn viết"
                >
                  <Layers className="w-3 h-3 shrink-0" />
                  <span>Đối chiếu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('handwriting')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] cursor-pointer transition whitespace-nowrap ${
                    viewMode === 'handwriting'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-500 font-semibold hover:text-slate-700'
                  }`}
                  title="Chỉ hiển thị nét chữ bạn viết"
                >
                  <PenTool className="w-3 h-3 shrink-0" />
                  <span>Chữ tôi viết</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('system')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] cursor-pointer transition whitespace-nowrap ${
                    viewMode === 'system'
                      ? 'bg-white text-sky-600 font-bold shadow-xs'
                      : 'text-slate-500 font-semibold hover:text-slate-700'
                  }`}
                  title="Hiển thị nét font chuẩn hệ thống"
                >
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span>Mẫu chuẩn</span>
                </button>
              </div>
            </div>

            {/* Vùng tương tác Canvas */}
            <div className="flex flex-col items-center justify-center flex-1">
              <HanziTraceCanvas
                hanzi={strokeDetail.hanzi}
                strokes={strokeDetail.strokes}
                medians={strokeDetail.medians}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
              />
            </div>
          </div>
        </div>
      )}

      {/* Chú thích nguồn dữ liệu siêu mảnh */}
      {!loading && !errorStatus && strokeDetail && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="break-words">
              Nguồn nét chữ: <strong>{strokeDetail.source}</strong> ({strokeDetail.license})
            </span>
          </div>
          <span>HSK Master Writing Practice</span>
        </div>
      )}
    </div>
  )
}
