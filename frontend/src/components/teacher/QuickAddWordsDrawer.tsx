import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import {
  addVocabularyToVocabSet,
  quickSaveWordsToSet,
  searchVocabularies,
  type VocabSetItem,
  type VocabularyItem,
} from '../../api/content'

interface QuickAddWordsDrawerProps {
  isOpen: boolean
  initialTab?: 'SEARCH' | 'CREATE'
  vocabSet: VocabSetItem | null
  existingWordIds: Set<number>
  token: string
  onClose: () => void
  onWordAddedFromSearch: (vocab: VocabularyItem) => void
  onWordsCreatedInSet: () => Promise<void>
}

const PART_OF_SPEECH_SUGGESTIONS = [
  'danh từ',
  'động từ',
  'tính từ',
  'đại từ',
  'phó từ',
  'lượng từ',
  'giới từ',
  'liên từ',
  'trợ từ',
  'thán từ',
]

export const QuickAddWordsDrawer: React.FC<QuickAddWordsDrawerProps> = ({
  isOpen,
  initialTab = 'SEARCH',
  vocabSet,
  existingWordIds,
  token,
  onClose,
  onWordAddedFromSearch,
  onWordsCreatedInSet,
}) => {
  const navigate = useNavigate()
  const [tab, setTab] = useState<'SEARCH' | 'CREATE'>(initialTab)

  // Search existing words tab
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<VocabularyItem[]>([])
  const [searching, setSearching] = useState(false)
  const [addingId, setAddingId] = useState<number | null>(null)
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Quick create new word tab
  const [hanzi, setHanzi] = useState('')
  const [pinyin, setPinyin] = useState('')
  const [meaning, setMeaning] = useState('')
  const [partOfSpeech, setPartOfSpeech] = useState('')
  const [exampleSentence, setExampleSentence] = useState('')
  const [creating, setCreating] = useState(false)

  // Feedback
  const [error, setError] = useState<string | null>(null)
  const [inlineNotice, setInlineNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setTab(initialTab)
    setError(null)
    setInlineNotice(null)
  }, [isOpen, initialTab, vocabSet?.id])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !creating && addingId === null) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, creating, addingId, onClose])

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    }
  }, [])

  if (!isOpen || !vocabSet) return null

  const triggerSearch = (val: string) => {
    setQuery(val)
    setError(null)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    if (!val.trim()) {
      setResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    searchTimerRef.current = setTimeout(async () => {
      try {
        const list = await searchVocabularies(val.trim(), token)
        setResults(list.slice(0, 40))
      } catch {
        setError('Không thể tìm kiếm từ vựng lúc này')
      } finally {
        setSearching(false)
      }
    }, 260)
  }

  const handleAddExisting = async (vocab: VocabularyItem) => {
    if (existingWordIds.has(vocab.id)) return
    try {
      setAddingId(vocab.id)
      setError(null)
      await addVocabularyToVocabSet(vocabSet.id, vocab.id, token)
      onWordAddedFromSearch(vocab)
      setInlineNotice(`Đã thêm "${vocab.hanzi}" vào bộ từ.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm từ vào bộ')
    } finally {
      setAddingId(null)
    }
  }

  const handleCreateWord = async (e: React.FormEvent, keepOpen: boolean) => {
    e.preventDefault()
    if (!hanzi.trim() || !meaning.trim()) {
      setError('Vui lòng nhập Chữ Hán và Nghĩa tiếng Việt')
      return
    }
    try {
      setCreating(true)
      setError(null)
      const res = await quickSaveWordsToSet(
        vocabSet.id,
        [
          {
            hanzi: hanzi.trim(),
            pinyin: pinyin.trim() || undefined,
            meaning: meaning.trim(),
            partOfSpeech: partOfSpeech.trim() || undefined,
            exampleSentence: exampleSentence.trim() || undefined,
          },
        ],
        token
      )
      await onWordsCreatedInSet()
      if (res.addedCount === 0) {
        setInlineNotice(`Từ "${hanzi.trim()}" đã có sẵn trong bộ từ này.`)
      } else {
        setInlineNotice(`Đã tạo và thêm "${hanzi.trim()}" vào bộ từ.`)
      }
      setHanzi('')
      setPinyin('')
      setMeaning('')
      setPartOfSpeech('')
      setExampleSentence('')
      if (!keepOpen) {
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo từ mới')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
        onClick={() => !creating && addingId === null && onClose()}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-8">
        <div className="w-screen max-w-lg bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 m-0 truncate">
                Thêm từ vào bộ
              </h2>
              <p className="text-xs text-slate-500 m-0 truncate" title={vocabSet.title}>
                {vocabSet.title}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="px-5 pt-3 pb-2 border-b border-slate-100 flex items-center gap-2 shrink-0 bg-slate-50/60">
            <button
              type="button"
              onClick={() => {
                setTab('SEARCH')
                setError(null)
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                tab === 'SEARCH'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Tìm từ có sẵn</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('CREATE')
                setError(null)
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                tab === 'CREATE'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tạo nhanh từ mới</span>
            </button>
          </div>

          {/* Notices */}
          {(error || inlineNotice) && (
            <div className="px-5 pt-3 shrink-0 space-y-2">
              {error && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              {inlineNotice && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Check className="w-4 h-4 shrink-0" />
                    <span className="truncate">{inlineNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInlineNotice(null)}
                    className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
                    aria-label="Ẩn thông báo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Body */}
          {tab === 'SEARCH' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-5 pb-3 shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => triggerSearch(e.target.value)}
                    placeholder="Nhập chữ Hán, Pinyin hoặc nghĩa tiếng Việt..."
                    className="game-input w-full box-border pl-9 pr-8 py-2.5 text-sm"
                    autoFocus
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => triggerSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Xóa tìm kiếm"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-2">
                {searching ? (
                  <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span>Đang tìm kiếm...</span>
                  </div>
                ) : !query.trim() ? (
                  <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                    <Search className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-600 m-0 mb-1">
                      Tìm trong kho HSK &amp; Kho từ riêng của bạn
                    </p>
                    <p className="text-[11px] text-slate-400 m-0">
                      Gõ chữ Hán (VD: 学习), Pinyin (VD: xuéxí) hoặc nghĩa tiếng Việt để thêm ngay nhiều từ liên tiếp.
                    </p>
                  </div>
                ) : results.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-xs text-slate-500 m-0 mb-3">
                      Không tìm thấy từ nào khớp với &ldquo;{query}&rdquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setHanzi(/[\u4e00-\u9fff]/.test(query) ? query.trim() : '')
                        setTab('CREATE')
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                    >
                      Tạo mới từ này vào bộ
                    </button>
                  </div>
                ) : (
                  results.map((vocab) => {
                    const alreadyIn = existingWordIds.has(vocab.id)
                    const isAdding = addingId === vocab.id
                    return (
                      <div
                        key={vocab.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="hanzi text-lg font-black text-slate-900">
                              {vocab.hanzi}
                            </span>
                            <span className="text-xs font-bold text-emerald-600">
                              {vocab.pinyin}
                            </span>
                            {vocab.partOfSpeech && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                                {vocab.partOfSpeech}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 truncate mt-0.5">
                            {vocab.meaning}
                          </div>
                        </div>

                        {alreadyIn ? (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã có</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isAdding}
                            onClick={() => handleAddExisting(vocab)}
                            className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                          >
                            {isAdding ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            <span>Thêm</span>
                          </button>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => handleCreateWord(e, true)}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      Chữ Hán (Hanzi) <span className="text-emerald-600">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="VD: 咖啡"
                      value={hanzi}
                      onChange={(e) => setHanzi(e.target.value)}
                      className="game-input hanzi w-full box-border px-3 py-2 text-base font-bold"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      Pinyin
                    </label>
                    <input
                      type="text"
                      placeholder="VD: kāfēi"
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
                    placeholder="VD: cà phê"
                    value={meaning}
                    onChange={(e) => setMeaning(e.target.value)}
                    className="game-input w-full box-border px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    Loại từ (Tùy chọn)
                  </label>
                  <input
                    type="text"
                    list="teacher-pos-suggestions"
                    placeholder="VD: danh từ, động từ..."
                    value={partOfSpeech}
                    onChange={(e) => setPartOfSpeech(e.target.value)}
                    className="game-input w-full box-border px-3 py-2 text-sm"
                  />
                  <datalist id="teacher-pos-suggestions">
                    {PART_OF_SPEECH_SUGGESTIONS.map((pos) => (
                      <option key={pos} value={pos} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    Câu ví dụ tiếng Trung (Tùy chọn)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="VD: 我想喝一杯咖啡。"
                    value={exampleSentence}
                    onChange={(e) => setExampleSentence(e.target.value)}
                    className="game-input w-full box-border px-3 py-2 text-sm resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={creating || !hanzi.trim() || !meaning.trim()}
                    onClick={(e) => handleCreateWord(e, false)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    Lưu &amp; Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !hanzi.trim() || !meaning.trim()}
                    className="btn-gamified btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Lưu &amp; Tạo tiếp</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Footer shortcut to bulk add page */}
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose()
                navigate(`/vocab-sets/${vocabSet.id}/add-words`)
              }}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <span>Chọn hàng loạt từ giáo trình HSK / Kho riêng</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

