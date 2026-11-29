import React, { useEffect, useState } from 'react'
import { AlertCircle, Loader2, Pencil, X } from 'lucide-react'
import type { VocabularyItem } from '../../api/content'

interface EditPrivateWordDrawerProps {
  isOpen: boolean
  word: VocabularyItem | null
  onClose: () => void
  onSubmit: (
    wordId: number,
    payload: {
      hanzi: string
      pinyin: string
      meaning: string
      partOfSpeech?: string
      exampleSentence?: string
      examplePinyin?: string
      exampleMeaning?: string
    }
  ) => Promise<void>
}

export const EditPrivateWordDrawer: React.FC<EditPrivateWordDrawerProps> = ({
  isOpen,
  word,
  onClose,
  onSubmit,
}) => {
  const [hanzi, setHanzi] = useState('')
  const [pinyin, setPinyin] = useState('')
  const [meaning, setMeaning] = useState('')
  const [partOfSpeech, setPartOfSpeech] = useState('')
  const [exampleSentence, setExampleSentence] = useState('')
  const [examplePinyin, setExamplePinyin] = useState('')
  const [exampleMeaning, setExampleMeaning] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !word) return
    setHanzi(word.hanzi || '')
    setPinyin(word.pinyin || '')
    setMeaning(word.meaning || '')
    setPartOfSpeech(word.partOfSpeech || '')
    setExampleSentence(word.exampleSentence || '')
    setExamplePinyin(word.examplePinyin || '')
    setExampleMeaning(word.exampleMeaning || '')
    setError(null)
  }, [isOpen, word])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, submitting, onClose])

  if (!isOpen || !word) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!hanzi.trim() || !pinyin.trim() || !meaning.trim()) {
      setError('Chữ Hán, Pinyin và Nghĩa tiếng Việt là bắt buộc')
      return
    }
    try {
      setSubmitting(true)
      setError(null)
      await onSubmit(word.id, {
        hanzi: hanzi.trim(),
        pinyin: pinyin.trim(),
        meaning: meaning.trim(),
        partOfSpeech: partOfSpeech.trim(),
        exampleSentence: exampleSentence.trim(),
        examplePinyin: examplePinyin.trim(),
        exampleMeaning: exampleMeaning.trim(),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật từ vựng')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-8">
        <div className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Pencil className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 m-0 truncate">
                  Chỉnh sửa từ vựng
                </h2>
                <p className="text-xs text-slate-500 m-0 truncate">
                  Từ riêng của bạn · Đồng bộ ở mọi bộ từ chứa từ này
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

          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    Chữ Hán <span className="text-emerald-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={hanzi}
                    onChange={(e) => setHanzi(e.target.value)}
                    className="game-input hanzi w-full box-border px-3 py-2 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    Pinyin <span className="text-emerald-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={pinyin}
                    onChange={(e) => setPinyin(e.target.value)}
                    className="game-input w-full box-border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Nghĩa tiếng Việt <span className="text-emerald-600">*</span>
                </label>
                <input
                  type="text"
                  value={meaning}
                  onChange={(e) => setMeaning(e.target.value)}
                  className="game-input w-full box-border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Loại từ
                </label>
                <input
                  type="text"
                  value={partOfSpeech}
                  onChange={(e) => setPartOfSpeech(e.target.value)}
                  placeholder="VD: danh từ, động từ..."
                  className="game-input w-full box-border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Câu ví dụ (Chữ Hán)
                </label>
                <textarea
                  rows={2}
                  value={exampleSentence}
                  onChange={(e) => setExampleSentence(e.target.value)}
                  className="game-input w-full box-border px-3 py-2 text-sm resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Pinyin câu ví dụ
                </label>
                <input
                  type="text"
                  value={examplePinyin}
                  onChange={(e) => setExamplePinyin(e.target.value)}
                  className="game-input w-full box-border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Dịch nghĩa câu ví dụ
                </label>
                <input
                  type="text"
                  value={exampleMeaning}
                  onChange={(e) => setExampleMeaning(e.target.value)}
                  className="game-input w-full box-border px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || !hanzi.trim() || !pinyin.trim() || !meaning.trim()}
                className="btn-gamified btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Lưu cập nhật</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

