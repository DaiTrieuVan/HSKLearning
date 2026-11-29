import React, { useEffect, useState } from 'react'
import { AlertCircle, BookOpen, Check, Loader2, Palette, X } from 'lucide-react'
import type { VocabSetItem } from '../../api/content'

interface VocabSetFormDrawerProps {
  isOpen: boolean
  initialSet?: VocabSetItem | null
  onClose: () => void
  onSubmit: (payload: { title: string; description?: string; color: string }) => Promise<void>
}

const PRESET_COLORS = [
  '#10b981', // Emerald
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#ef4444', // Red
  '#06b6d4', // Cyan
  '#6366f1', // Indigo
]

export const VocabSetFormDrawer: React.FC<VocabSetFormDrawerProps> = ({
  isOpen,
  initialSet,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(PRESET_COLORS[0])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    if (initialSet) {
      setTitle(initialSet.title || '')
      setDescription(initialSet.description || '')
      setColor(initialSet.color || PRESET_COLORS[0])
    } else {
      setTitle('')
      setDescription('')
      setColor(PRESET_COLORS[0])
    }
    setError(null)
  }, [isOpen, initialSet])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Tên bộ từ vựng không được để trống')
      return
    }
    try {
      setSubmitting(true)
      setError(null)
      await onSubmit({
        title: cleanTitle,
        description: description.trim() || undefined,
        color,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu bộ từ vựng')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-8">
        <div className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs transition-colors"
                style={{ backgroundColor: color }}
              >
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 m-0 truncate">
                  {initialSet ? 'Chỉnh sửa bộ từ vựng' : 'Tạo bộ từ vựng mới'}
                </h2>
                <p className="text-xs text-slate-500 m-0">
                  {initialSet ? 'Cập nhật tên, mô tả và màu nhận diện' : 'Tổ chức từ vựng theo bài học hoặc chủ đề'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => !submitting && onClose()}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {error && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-extrabold text-slate-700">
                    Tên bộ từ vựng <span className="text-emerald-600">*</span>
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {title.length}/150
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="VD: HSK 1 - Bài 5 Giao tiếp cơ bản"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="game-input w-full box-border px-3.5 py-2.5 text-sm"
                  autoFocus
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-extrabold text-slate-700">
                    Mô tả chi tiết (Tùy chọn)
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {description.length}/500
                  </span>
                </div>
                <textarea
                  rows={5}
                  maxLength={500}
                  placeholder="Ghi chú mục tiêu học tập, phạm vi kiến thức hoặc hướng dẫn ôn tập cho học sinh..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="game-input w-full box-border px-3.5 py-2.5 text-sm resize-y leading-relaxed"
                />
                <p className="text-[11px] text-slate-400 mt-1.5 mb-0">
                  Mô tả sẽ chỉ hiển thị trong khung chi tiết khi bấm vào bộ từ, giữ danh sách bên trái luôn gọn gàng.
                </p>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-2">
                  <Palette className="w-3.5 h-3.5 text-slate-500" />
                  <span>Màu nhận diện</span>
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {PRESET_COLORS.map((preset) => {
                    const active = color.toLowerCase() === preset.toLowerCase()
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setColor(preset)}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform cursor-pointer ${
                          active ? 'ring-2 ring-offset-2 ring-slate-800 scale-105' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: preset }}
                        aria-label={`Chọn màu ${preset}`}
                      >
                        {active && <Check className="w-4 h-4 text-white stroke-[3]" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="btn-gamified btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{initialSet ? 'Lưu thay đổi' : 'Tạo bộ từ vựng'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

