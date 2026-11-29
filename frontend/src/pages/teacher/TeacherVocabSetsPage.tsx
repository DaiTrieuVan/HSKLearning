import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FolderPlus,
  LayoutGrid,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Share2,
  Sparkles,
  Table2,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  assignVocabSetToClass,
  createVocabSet,
  deleteVocabSet,
  getMyVocabSets,
  getVocabSetItems,
  removeVocabulariesBatchFromVocabSet,
  removeVocabularyFromVocabSet,
  unassignVocabSetFromClass,
  updateVocabSet,
  updateVocabulary,
  type VocabSetItem,
  type VocabularyItem,
} from '../../api/content'
import { getTeachingClasses, type ClassItem } from '../../api/classroom'
import { ApiError } from '../../api/auth'
import { VocabSetFormDrawer } from '../../components/teacher/VocabSetFormDrawer'
import { AssignVocabSetClassesDrawer } from '../../components/teacher/AssignVocabSetClassesDrawer'
import { QuickAddWordsDrawer } from '../../components/teacher/QuickAddWordsDrawer'
import { EditPrivateWordDrawer } from '../../components/teacher/EditPrivateWordDrawer'

type SetFilterMode = 'ALL' | 'ASSIGNED' | 'UNASSIGNED' | 'EMPTY'
type SetSortMode = 'NEWEST' | 'TITLE_ASC' | 'MOST_WORDS'
type WordViewMode = 'TABLE' | 'GRID'

const VIEW_MODE_STORAGE_KEY = 'hsk_teacher_vocab_set_view_mode'

const naturalCollator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

export const TeacherVocabSetsPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  // Data state
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [sets, setSets] = useState<VocabSetItem[]>([])
  const [selectedSetId, setSelectedSetId] = useState<number | null>(null)
  const [setWords, setSetWords] = useState<VocabularyItem[]>([])

  // Loading & feedback state
  const [loadingSets, setLoadingSets] = useState(true)
  const [loadingWords, setLoadingWords] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Left pane: search, filter, sort
  const [setSearch, setSetSearch] = useState('')
  const [setFilter, setSetFilter] = useState<SetFilterMode>('ALL')
  const [setSort, setSetSort] = useState<SetSortMode>('NEWEST')

  // Right pane: word search, filter, view mode, selection, expanded states
  const [wordSearch, setWordSearch] = useState('')
  const [posFilter, setPosFilter] = useState<string>('ALL')
  const [viewMode, setViewMode] = useState<WordViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY)
      return saved === 'GRID' ? 'GRID' : 'TABLE'
    } catch {
      return 'TABLE'
    }
  })
  const [selectedWordIds, setSelectedWordIds] = useState<Set<number>>(new Set())
  const [expandedDescription, setExpandedDescription] = useState(false)
  const [expandedWordId, setExpandedWordId] = useState<number | null>(null)
  const [playingWordId, setPlayingWordId] = useState<number | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Mobile responsive view toggle
  const [mobilePane, setMobilePane] = useState<'LIST' | 'DETAIL'>('LIST')

  // Inline confirmation states (NO window.confirm / NO modal)
  const [confirmDeleteSet, setConfirmDeleteSet] = useState(false)
  const [deletingSet, setDeletingSet] = useState(false)
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false)
  const [bulkRemoving, setBulkRemoving] = useState(false)
  const [removingWordId, setRemovingWordId] = useState<number | null>(null)
  const [unassigningClassId, setUnassigningClassId] = useState<number | null>(null)

  // Slide-over Drawers
  const [setFormDrawerOpen, setSetFormDrawerOpen] = useState(false)
  const [editingSet, setEditingSet] = useState<VocabSetItem | null>(null)
  const [assignClassesDrawerOpen, setAssignClassesDrawerOpen] = useState(false)
  const [quickAddDrawerOpen, setQuickAddDrawerOpen] = useState(false)
  const [quickAddInitialTab, setQuickAddInitialTab] = useState<'SEARCH' | 'CREATE'>('SEARCH')
  const [editingWord, setEditingWord] = useState<VocabularyItem | null>(null)

  const selectedSet = useMemo(
    () => sets.find((s) => s.id === selectedSetId) ?? null,
    [sets, selectedSetId]
  )

  const showNotification = useCallback((msg: string) => {
    setSuccessMessage(msg)
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = setTimeout(() => setSuccessMessage(null), 3500)
  }, [])

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const handleChangeViewMode = (mode: WordViewMode) => {
    setViewMode(mode)
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    } catch {
      // ignore storage errors
    }
  }

  const fetchWordsForSet = useCallback(
    async (setId: number, token: string) => {
      try {
        setLoadingWords(true)
        setErrorMessage(null)
        const words = await getVocabSetItems(setId, token)
        setSetWords(words)
        // Sync item count accurately with fetched list
        setSets((prev) =>
          prev.map((s) => (s.id === setId ? { ...s, itemCount: words.length } : s))
        )
      } catch (err) {
        if (err instanceof ApiError) {
          setErrorMessage(err.message)
        } else {
          setErrorMessage('Không thể tải danh sách từ vựng trong bộ')
        }
      } finally {
        setLoadingWords(false)
      }
    },
    []
  )

  const loadInitialData = useCallback(async () => {
    if (!user) return
    try {
      setLoadingSets(true)
      setErrorMessage(null)
      const [fetchedSets, fetchedClasses] = await Promise.all([
        getMyVocabSets(user.token),
        getTeachingClasses(user.token).catch(() => [] as ClassItem[]),
      ])
      setSets(fetchedSets)
      setClasses(fetchedClasses)

      if (fetchedSets.length > 0) {
        setSelectedSetId((prev) => {
          if (prev && fetchedSets.some((s) => s.id === prev)) return prev
          return fetchedSets[0].id
        })
      } else {
        setSelectedSetId(null)
        setSetWords([])
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể tải danh sách bộ từ vựng')
      }
    } finally {
      setLoadingSets(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) {
      navigate('/')
      return
    }
    loadInitialData()
  }, [user, navigate, loadInitialData])

  // Load words whenever selectedSetId changes
  useEffect(() => {
    if (!user || selectedSetId === null) {
      setSetWords([])
      return
    }
    setWordSearch('')
    setPosFilter('ALL')
    setSelectedWordIds(new Set())
    setExpandedDescription(false)
    setExpandedWordId(null)
    setConfirmDeleteSet(false)
    setConfirmBulkRemove(false)
    fetchWordsForSet(selectedSetId, user.token)
  }, [selectedSetId, user, fetchWordsForSet])

  // Filtered & sorted left list
  const filteredSets = useMemo(() => {
    const q = setSearch.trim().toLowerCase()
    const filtered = sets.filter((s) => {
      if (q) {
        const matchTitle = s.title.toLowerCase().includes(q)
        const matchDesc = (s.description || '').toLowerCase().includes(q)
        if (!matchTitle && !matchDesc) return false
      }
      const assignedCount = s.assignedClasses?.length ?? 0
      if (setFilter === 'ASSIGNED' && assignedCount === 0) return false
      if (setFilter === 'UNASSIGNED' && assignedCount > 0) return false
      if (setFilter === 'EMPTY' && s.itemCount > 0) return false
      return true
    })

    return [...filtered].sort((a, b) => {
      if (setSort === 'TITLE_ASC') {
        return naturalCollator.compare(a.title, b.title)
      }
      if (setSort === 'MOST_WORDS') {
        if (b.itemCount !== a.itemCount) return b.itemCount - a.itemCount
        return naturalCollator.compare(a.title, b.title)
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [sets, setSearch, setFilter, setSort])

  // Available parts of speech in current set
  const availablePosOptions = useMemo(() => {
    const set = new Set<string>()
    for (const w of setWords) {
      if (w.partOfSpeech && w.partOfSpeech.trim()) {
        set.add(w.partOfSpeech.trim())
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'))
  }, [setWords])

  // Filtered words inside selected set
  const filteredWords = useMemo(() => {
    const q = wordSearch.trim().toLowerCase()
    return setWords.filter((w) => {
      if (posFilter !== 'ALL' && (w.partOfSpeech || '').trim() !== posFilter) {
        return false
      }
      if (!q) return true
      return (
        w.hanzi.toLowerCase().includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        (w.exampleSentence || '').toLowerCase().includes(q)
      )
    })
  }, [setWords, wordSearch, posFilter])

  const existingWordIds = useMemo(() => new Set(setWords.map((w) => w.id)), [setWords])

  const allFilteredSelected =
    filteredWords.length > 0 && filteredWords.every((w) => selectedWordIds.has(w.id))

  if (!user) return null

  const handleSelectSet = (setId: number) => {
    setSelectedSetId(setId)
    setMobilePane('DETAIL')
  }

  const handleToggleSelectAllFiltered = () => {
    setSelectedWordIds((prev) => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        filteredWords.forEach((w) => next.delete(w.id))
      } else {
        filteredWords.forEach((w) => next.add(w.id))
      }
      return next
    })
    setConfirmBulkRemove(false)
  }

  const handleToggleWordSelection = (wordId: number) => {
    setSelectedWordIds((prev) => {
      const next = new Set(prev)
      if (next.has(wordId)) {
        next.delete(wordId)
      } else {
        next.add(wordId)
      }
      return next
    })
    setConfirmBulkRemove(false)
  }

  const handlePlayPronunciation = (word: VocabularyItem) => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }

    const speakFallback = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setPlayingWordId(null)
        return
      }
      const utterance = new SpeechSynthesisUtterance(word.hanzi)
      utterance.lang = 'zh-CN'
      utterance.rate = 0.9
      utterance.onend = () => setPlayingWordId(null)
      utterance.onerror = () => setPlayingWordId(null)
      setPlayingWordId(word.id)
      window.speechSynthesis.speak(utterance)
    }

    if (word.audioUrl) {
      try {
        const audio = new Audio(word.audioUrl)
        audioRef.current = audio
        setPlayingWordId(word.id)
        audio.onended = () => setPlayingWordId(null)
        audio.onerror = () => speakFallback()
        audio.play().catch(() => speakFallback())
        return
      } catch {
        speakFallback()
        return
      }
    }

    speakFallback()
  }

  // Create or Update Vocab Set
  const handleSaveVocabSet = async (payload: {
    title: string
    description?: string
    color: string
  }) => {
    if (editingSet) {
      const updated = await updateVocabSet(editingSet.id, payload, user.token)
      setSets((prev) =>
        prev.map((s) =>
          s.id === editingSet.id
            ? {
                ...s,
                title: updated.title,
                description: updated.description,
                color: updated.color || payload.color,
              }
            : s
        )
      )
      showNotification(`Đã cập nhật bộ từ "${updated.title}"`)
    } else {
      const created = await createVocabSet(payload, user.token)
      const normalized: VocabSetItem = {
        ...created,
        color: created.color || payload.color,
        assignedClasses: created.assignedClasses || [],
      }
      setSets((prev) => [normalized, ...prev])
      setSelectedSetId(normalized.id)
      setSetWords([])
      setMobilePane('DETAIL')
      showNotification(`Đã tạo bộ từ "${normalized.title}"`)
    }
  }

  // Delete Vocab Set (inline confirmed)
  const handleConfirmDeleteSet = async () => {
    if (!selectedSet) return
    try {
      setDeletingSet(true)
      setErrorMessage(null)
      const deletedTitle = selectedSet.title
      const deletedId = selectedSet.id
      await deleteVocabSet(deletedId, user.token)
      const remaining = sets.filter((s) => s.id !== deletedId)
      setSets(remaining)
      setConfirmDeleteSet(false)
      if (remaining.length > 0) {
        setSelectedSetId(remaining[0].id)
      } else {
        setSelectedSetId(null)
        setSetWords([])
        setMobilePane('LIST')
      }
      showNotification(`Đã xóa bộ từ "${deletedTitle}"`)
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Không thể xóa bộ từ vựng')
    } finally {
      setDeletingSet(false)
    }
  }

  // Toggle assign / unassign class for selected set
  const handleToggleClassAssignment = async (cls: ClassItem, currentlyAssigned: boolean) => {
    if (!selectedSet) return
    if (currentlyAssigned) {
      await unassignVocabSetFromClass(cls.id, selectedSet.id, user.token)
      setSets((prev) =>
        prev.map((s) =>
          s.id === selectedSet.id
            ? {
                ...s,
                assignedClasses: (s.assignedClasses || []).filter((c) => c.classId !== cls.id),
              }
            : s
        )
      )
      showNotification(`Đã gỡ bộ từ khỏi lớp "${cls.title}"`)
    } else {
      await assignVocabSetToClass(cls.id, selectedSet.id, user.token)
      setSets((prev) =>
        prev.map((s) => {
          if (s.id !== selectedSet.id) return s
          const current = s.assignedClasses || []
          if (current.some((c) => c.classId === cls.id)) return s
          return {
            ...s,
            assignedClasses: [
              { classId: cls.id, classTitle: cls.title, joinCode: cls.joinCode },
              ...current,
            ],
          }
        })
      )
      showNotification(`Đã giao bộ từ cho lớp "${cls.title}"`)
    }
  }

  const handleQuickUnassignClass = async (classId: number, classTitle: string) => {
    if (!selectedSet) return
    try {
      setUnassigningClassId(classId)
      setErrorMessage(null)
      await unassignVocabSetFromClass(classId, selectedSet.id, user.token)
      setSets((prev) =>
        prev.map((s) =>
          s.id === selectedSet.id
            ? {
                ...s,
                assignedClasses: (s.assignedClasses || []).filter((c) => c.classId !== classId),
              }
            : s
        )
      )
      showNotification(`Đã gỡ bộ từ khỏi lớp "${classTitle}"`)
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Không thể gỡ bộ từ khỏi lớp')
    } finally {
      setUnassigningClassId(null)
    }
  }

  // Remove single word
  const handleRemoveSingleWord = async (vocab: VocabularyItem) => {
    if (!selectedSet) return
    try {
      setRemovingWordId(vocab.id)
      setErrorMessage(null)
      await removeVocabularyFromVocabSet(selectedSet.id, vocab.id, user.token)
      setSetWords((prev) => prev.filter((w) => w.id !== vocab.id))
      setSelectedWordIds((prev) => {
        const next = new Set(prev)
        next.delete(vocab.id)
        return next
      })
      setSets((prev) =>
        prev.map((s) =>
          s.id === selectedSet.id ? { ...s, itemCount: Math.max(0, s.itemCount - 1) } : s
        )
      )
      showNotification(`Đã gỡ "${vocab.hanzi}" khỏi bộ từ`)
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Không thể gỡ từ khỏi bộ')
    } finally {
      setRemovingWordId(null)
    }
  }

  // Batch remove selected words
  const handleConfirmBulkRemove = async () => {
    if (!selectedSet || selectedWordIds.size === 0) return
    const ids = Array.from(selectedWordIds)
    try {
      setBulkRemoving(true)
      setErrorMessage(null)
      const res = await removeVocabulariesBatchFromVocabSet(selectedSet.id, ids, user.token)
      const removedSet = new Set(ids)
      setSetWords((prev) => {
        const remaining = prev.filter((w) => !removedSet.has(w.id))
        setSets((setsPrev) =>
          setsPrev.map((s) =>
            s.id === selectedSet.id ? { ...s, itemCount: remaining.length } : s
          )
        )
        return remaining
      })
      setSelectedWordIds(new Set())
      setConfirmBulkRemove(false)
      showNotification(`Đã gỡ ${res.removedCount} từ khỏi bộ "${selectedSet.title}"`)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Không thể gỡ các từ đã chọn khỏi bộ'
      )
    } finally {
      setBulkRemoving(false)
    }
  }

  // Update teacher's private vocabulary word
  const handleSaveEditedWord = async (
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
  ) => {
    const updated = await updateVocabulary(wordId, payload, user.token)
    setSetWords((prev) => prev.map((w) => (w.id === wordId ? updated : w)))
    showNotification(`Đã cập nhật từ "${updated.hanzi}"`)
  }

  const descriptionText = selectedSet?.description?.trim() || ''
  const isLongDescription = descriptionText.length > 130 || descriptionText.includes('\n')
  const assignedClasses = selectedSet?.assignedClasses || []

  const filterChips: Array<{ id: SetFilterMode; label: string }> = [
    { id: 'ALL', label: 'Tất cả' },
    { id: 'ASSIGNED', label: 'Đã giao' },
    { id: 'UNASSIGNED', label: 'Chưa giao' },
    { id: 'EMPTY', label: 'Trống' },
  ]

  return (
    <div className="w-full max-w-[1440px] mx-auto flex flex-col lg:h-[calc(100vh-3rem)] lg:overflow-hidden">
      {/* Compact Dismissible Alerts */}
      {(successMessage || errorMessage) && (
        <div className="shrink-0 mb-3 space-y-2">
          {successMessage && (
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">{successMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMessage(null)}
                className="text-emerald-600 hover:text-emerald-800 cursor-pointer shrink-0"
                aria-label="Đóng thông báo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {errorMessage && (
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                aria-label="Đóng lỗi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Master-Detail 2-Column Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
        {/* ==================== LEFT PANE: COMPACT SETS LIST ==================== */}
        <aside
          className={`${
            mobilePane === 'DETAIL' ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[320px] xl:w-[350px] shrink-0 flex-col min-h-0 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden`}
        >
          {/* Pinned Left Header */}
          <div className="p-3.5 border-b border-slate-200 bg-white space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <h1 className="text-sm font-extrabold text-slate-900 m-0 truncate">
                  Bộ từ vựng
                </h1>
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                  {sets.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingSet(null)
                  setSetFormDrawerOpen(true)
                }}
                className="btn-gamified btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo mới</span>
              </button>
            </div>

            {/* Search Sets */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={setSearch}
                onChange={(e) => setSetSearch(e.target.value)}
                placeholder="Tìm tên bộ từ vựng..."
                className="game-input w-full box-border pl-8 pr-7 py-1.5 text-xs"
              />
              {setSearch && (
                <button
                  type="button"
                  onClick={() => setSetSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Xóa tìm kiếm bộ từ"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter pills + Sort */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1 flex-wrap">
                {filterChips.map((chip) => {
                  const active = setFilter === chip.id
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setSetFilter(chip.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                      }`}
                    >
                      {chip.label}
                    </button>
                  )
                })}
              </div>

              <select
                value={setSort}
                onChange={(e) => setSetSort(e.target.value as SetSortMode)}
                aria-label="Sắp xếp bộ từ vựng"
                className="text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="NEWEST">Mới nhất</option>
                <option value="TITLE_ASC">Tên A–Z</option>
                <option value="MOST_WORDS">Nhiều từ nhất</option>
              </select>
            </div>
          </div>

          {/* Independent Scrollable Set List */}
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {loadingSets ? (
              <div className="py-12 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                <span>Đang tải danh sách bộ từ...</span>
              </div>
            ) : sets.length === 0 ? (
              <div className="py-12 px-5 text-center">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
                <p className="text-xs font-bold text-slate-700 m-0 mb-1">
                  Chưa có bộ từ vựng nào
                </p>
                <p className="text-[11px] text-slate-400 m-0 mb-4">
                  Tạo bộ từ đầu tiên để gom từ vựng theo bài học và giao cho lớp.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSet(null)
                    setSetFormDrawerOpen(true)
                  }}
                  className="btn-gamified btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo bộ từ đầu tiên</span>
                </button>
              </div>
            ) : filteredSets.length === 0 ? (
              <div className="py-10 px-5 text-center">
                <p className="text-xs font-semibold text-slate-500 m-0 mb-2">
                  Không có bộ từ nào khớp bộ lọc.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSetSearch('')
                    setSetFilter('ALL')
                  }}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              filteredSets.map((s) => {
                const isSelected = selectedSetId === s.id
                const accentColor = s.color || '#10b981'
                const classCount = s.assignedClasses?.length ?? 0

                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSet(s.id)}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer relative flex items-center gap-2.5 ${
                      isSelected ? 'bg-emerald-50/80' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    {/* Active Left Indicator Bar */}
                    {isSelected && (
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full"
                        style={{ backgroundColor: accentColor }}
                      />
                    )}

                    {/* Color Dot */}
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                    />

                    {/* Compact Content: NO inline description */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs sm:text-[13px] font-extrabold truncate ${
                            isSelected ? 'text-slate-900' : 'text-slate-800'
                          }`}
                          title={s.title}
                        >
                          {s.title}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                            isSelected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {s.itemCount} từ
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold truncate ${
                            classCount > 0 ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          <Users className="w-3 h-3 shrink-0" />
                          <span>
                            {classCount > 0 ? `Đã giao ${classCount} lớp` : 'Chưa giao lớp'}
                          </span>
                        </span>
                        {isSelected && (
                          <ChevronRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        {/* ==================== RIGHT PANE: SELECTED SET DETAIL & WORDS ==================== */}
        <section
          className={`${
            mobilePane === 'LIST' ? 'hidden lg:flex' : 'flex'
          } flex-1 min-w-0 flex-col min-h-0 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden`}
        >
          {selectedSet ? (
            <>
              {/* Pinned Set Header */}
              <div className="px-3.5 sm:px-5 py-3.5 border-b border-slate-200 bg-white shrink-0 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setMobilePane('LIST')}
                      className="lg:hidden mt-0.5 p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0 cursor-pointer"
                      aria-label="Quay lại danh sách bộ từ"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <span
                      className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: selectedSet.color || '#10b981' }}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 m-0 leading-snug break-words">
                          {selectedSet.title}
                        </h2>
                        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                          {setWords.length} từ
                        </span>
                      </div>

                      {/* Description shown ONLY here in detail pane, with inline expand for long text */}
                      {descriptionText ? (
                        <div className="mt-1">
                          <p
                            className={`text-xs text-slate-600 m-0 leading-relaxed whitespace-pre-line break-words ${
                              !expandedDescription && isLongDescription ? 'line-clamp-2' : ''
                            }`}
                          >
                            {descriptionText}
                          </p>
                          {isLongDescription && (
                            <button
                              type="button"
                              onClick={() => setExpandedDescription((prev) => !prev)}
                              className="inline-flex items-center gap-0.5 mt-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                            >
                              <span>{expandedDescription ? 'Thu gọn mô tả' : 'Xem đầy đủ mô tả'}</span>
                              {expandedDescription ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-slate-400">
                          <span>Chưa có mô tả cho bộ từ này.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSet(selectedSet)
                              setSetFormDrawerOpen(true)
                            }}
                            className="font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                          >
                            Thêm mô tả
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1.5 sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSet(selectedSet)
                        setSetFormDrawerOpen(true)
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer shrink-0"
                      title="Chỉnh sửa tên, mô tả và màu bộ từ"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAssignClassesDrawerOpen(true)}
                      className="btn-gamified btn-gold flex-1 sm:flex-none justify-center px-3 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Giao lớp{assignedClasses.length > 0 ? ` (${assignedClasses.length})` : ''}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSet((prev) => !prev)}
                      className={`p-2 rounded-xl border text-xs font-bold transition cursor-pointer shrink-0 ${
                        confirmDeleteSet
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50'
                      }`}
                      title="Xóa bộ từ vựng"
                      aria-label="Xóa bộ từ vựng"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline Delete Set Confirmation (NO modal / NO window.confirm) */}
                {confirmDeleteSet && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-xs font-bold text-rose-800">
                      Xóa bộ từ &ldquo;{selectedSet.title}&rdquo;? Các từ gốc trong kho không bị xóa, nhưng bộ từ sẽ bị gỡ khỏi tất cả lớp học.
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={deletingSet}
                        onClick={() => setConfirmDeleteSet(false)}
                        className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={deletingSet}
                        onClick={handleConfirmDeleteSet}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                      >
                        {deletingSet && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Xác nhận xóa</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Assigned Classes Strip */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-0.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Lớp đang dùng:</span>
                  </span>
                  {assignedClasses.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setAssignClassesDrawerOpen(true)}
                      className="text-[11px] font-bold text-slate-400 hover:text-emerald-600 transition cursor-pointer"
                    >
                      Chưa giao cho lớp nào — Bấm để giao
                    </button>
                  ) : (
                    <>
                      {assignedClasses.map((cls) => (
                        <span
                          key={cls.classId}
                          className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold"
                        >
                          <span className="truncate max-w-[160px]" title={cls.classTitle}>
                            {cls.classTitle}
                          </span>
                          <button
                            type="button"
                            disabled={unassigningClassId === cls.classId}
                            onClick={() => handleQuickUnassignClass(cls.classId, cls.classTitle)}
                            className="p-0.5 rounded-full hover:bg-emerald-200/70 text-emerald-700 cursor-pointer disabled:opacity-50"
                            title={`Gỡ khỏi lớp ${cls.classTitle}`}
                            aria-label={`Gỡ khỏi lớp ${cls.classTitle}`}
                          >
                            {unassigningClassId === cls.classId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <X className="w-3 h-3" />
                            )}
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={() => setAssignClassesDrawerOpen(true)}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-dashed border-slate-300 text-[11px] font-bold text-slate-500 hover:border-emerald-400 hover:text-emerald-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Quản lý lớp</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Pinned Word Management Toolbar */}
              <div className="px-3.5 sm:px-5 py-2.5 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-2">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  {/* Left: Search & POS Filter inside current set */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:flex-1 md:min-w-0">
                    <div className="relative flex-1 sm:max-w-xs min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={wordSearch}
                        onChange={(e) => setWordSearch(e.target.value)}
                        placeholder={`Tìm trong ${setWords.length} từ...`}
                        className="game-input w-full box-border pl-8 pr-7 py-1.5 text-xs bg-white"
                      />
                      {wordSearch && (
                        <button
                          type="button"
                          onClick={() => setWordSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label="Xóa từ khóa lọc"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {availablePosOptions.length > 0 && (
                      <select
                        value={posFilter}
                        onChange={(e) => setPosFilter(e.target.value)}
                        aria-label="Lọc theo loại từ"
                        className="w-full sm:w-auto sm:max-w-[190px] text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-emerald-500 cursor-pointer truncate"
                      >
                        <option value="ALL">Tất cả loại từ</option>
                        {availablePosOptions.map((pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Right: View toggle (md+) & Add Word actions */}
                  <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full md:w-auto shrink-0">
                    <div className="hidden md:inline-flex items-center p-0.5 rounded-xl bg-white border border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleChangeViewMode('TABLE')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          viewMode === 'TABLE'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                        title="Xem dạng bảng gọn"
                      >
                        <Table2 className="w-3.5 h-3.5" />
                        <span>Bảng</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeViewMode('GRID')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          viewMode === 'GRID'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                        title="Xem dạng lưới thẻ"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Lưới</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddInitialTab('SEARCH')
                        setQuickAddDrawerOpen(true)
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-700 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Thêm nhanh</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate(`/vocab-sets/${selectedSet.id}/add-words`)}
                      className="btn-gamified btn-primary justify-center px-2.5 sm:px-3 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Chọn nhiều từ</span>
                    </button>
                  </div>
                </div>

                {/* Bulk Selection Action Bar */}
                {selectedWordIds.size > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900">
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>Đã chọn {selectedWordIds.size} từ vựng</span>
                    </div>

                    {confirmBulkRemove ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-rose-700">
                          Gỡ {selectedWordIds.size} từ khỏi bộ này?
                        </span>
                        <button
                          type="button"
                          disabled={bulkRemoving}
                          onClick={() => setConfirmBulkRemove(false)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={bulkRemoving}
                          onClick={handleConfirmBulkRemove}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                        >
                          {bulkRemoving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Xác nhận gỡ</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedWordIds(new Set())}
                          className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white text-emerald-800 text-xs font-bold hover:bg-emerald-100/60 cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBulkRemove(true)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Gỡ khỏi bộ ({selectedWordIds.size})</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Independent Scrollable Word List Body */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                {loadingWords ? (
                  <div className="py-16 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                    <span>Đang tải danh sách từ vựng...</span>
                  </div>
                ) : setWords.length === 0 ? (
                  <div className="py-14 px-6 text-center max-w-md mx-auto">
                    <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-sm font-extrabold text-slate-800 m-0 mb-1">
                      Bộ từ vựng này chưa có từ nào
                    </h3>
                    <p className="text-xs text-slate-500 m-0 mb-5 leading-relaxed">
                      Bạn có thể tìm nhanh từ kho HSK, tạo mới trực tiếp hoặc chọn hàng loạt từ theo từng bài học.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/vocab-sets/${selectedSet.id}/add-words`)}
                        className="btn-gamified btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Chọn hàng loạt từ kho</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddInitialTab('CREATE')
                          setQuickAddDrawerOpen(true)
                        }}
                        className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tạo nhanh từ mới</span>
                      </button>
                    </div>
                  </div>
                ) : filteredWords.length === 0 ? (
                  <div className="py-14 px-6 text-center">
                    <p className="text-xs font-semibold text-slate-500 m-0 mb-2">
                      Không tìm thấy từ vựng nào khớp với bộ lọc hiện tại.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setWordSearch('')
                        setPosFilter('ALL')
                      }}
                      className="text-xs font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                    >
                      Xóa bộ lọc từ vựng
                    </button>
                  </div>
                ) : viewMode === 'TABLE' ? (
                  <>
                    {/* Mobile & Small Tablet Responsive Word List (< md) */}
                    <div className="md:hidden">
                      <div className="sticky top-0 z-10 px-3.5 py-2 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allFilteredSelected}
                            onChange={handleToggleSelectAllFiltered}
                            aria-label="Chọn tất cả từ đang hiển thị"
                            className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                          />
                          <span>Chọn tất cả ({filteredWords.length} từ)</span>
                        </label>
                        {selectedWordIds.size > 0 && (
                          <span className="text-[11px] font-extrabold text-emerald-700">
                            Đã chọn {selectedWordIds.size}
                          </span>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100">
                        {filteredWords.map((word) => {
                          const isChecked = selectedWordIds.has(word.id)
                          const isExpanded = expandedWordId === word.id
                          const isOwnedPrivate =
                            word.isPrivate && (!word.ownerId || word.ownerId === user.id)
                          const hasRichExample = Boolean(
                            word.exampleSentence || word.examplePinyin || word.exampleMeaning
                          )

                          return (
                            <div
                              key={word.id}
                              className={`px-3.5 py-3 transition-colors ${
                                isChecked ? 'bg-emerald-50/60' : 'bg-white'
                              }`}
                            >
                              {/* Top line: Checkbox + Speaker + Hanzi + Action Icons */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleToggleWordSelection(word.id)}
                                    aria-label={`Chọn từ ${word.hanzi}`}
                                    className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handlePlayPronunciation(word)}
                                    title="Nghe phát âm"
                                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer ${
                                      playingWordId === word.id
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 text-slate-500 hover:bg-emerald-100 hover:text-emerald-700'
                                    }`}
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="hanzi text-lg font-black text-slate-900 leading-snug break-words min-w-0">
                                    {word.hanzi}
                                  </span>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  {isOwnedPrivate && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingWord(word)}
                                      title="Chỉnh sửa từ riêng"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={removingWordId === word.id}
                                    onClick={() => handleRemoveSingleWord(word)}
                                    title="Gỡ từ khỏi bộ"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                                  >
                                    {removingWordId === word.id ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {/* Details indented cleanly */}
                              <div className="pl-6 mt-1 space-y-1">
                                <div className="text-xs font-bold text-emerald-700 break-words">
                                  {word.pinyin}
                                </div>
                                <div className="text-xs font-semibold text-slate-800 leading-relaxed break-words">
                                  {word.meaning}
                                </div>

                                {(word.partOfSpeech || hasRichExample) && (
                                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                                    {word.partOfSpeech && (
                                      <span
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 max-w-full truncate"
                                        title={word.partOfSpeech}
                                      >
                                        {word.partOfSpeech}
                                      </span>
                                    )}
                                    {hasRichExample && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedWordId(isExpanded ? null : word.id)
                                        }
                                        className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>{isExpanded ? 'Ẩn ví dụ' : 'Xem ví dụ'}</span>
                                        {isExpanded ? (
                                          <ChevronUp className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                )}

                                {isExpanded && hasRichExample && (
                                  <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 space-y-1 text-xs">
                                    {word.exampleSentence && (
                                      <div className="hanzi text-sm font-bold text-slate-800 break-words">
                                        {word.exampleSentence}
                                      </div>
                                    )}
                                    {word.examplePinyin && (
                                      <div className="text-emerald-700 font-semibold break-words">
                                        {word.examplePinyin}
                                      </div>
                                    )}
                                    {word.exampleMeaning && (
                                      <div className="text-slate-600 break-words">
                                        {word.exampleMeaning}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Tablet & Desktop Compact Table (md+) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200">
                          <tr className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 pl-4 pr-2 w-10">
                              <input
                                type="checkbox"
                                checked={allFilteredSelected}
                                onChange={handleToggleSelectAllFiltered}
                                aria-label="Chọn tất cả từ đang hiển thị"
                                className="w-4 h-4 rounded accent-emerald-600 cursor-pointer align-middle"
                              />
                            </th>
                            <th className="py-2.5 px-2 w-[180px]">Chữ Hán</th>
                            <th className="py-2.5 px-2 w-[155px]">Pinyin</th>
                            <th className="py-2.5 px-2">Nghĩa tiếng Việt</th>
                            <th className="py-2.5 px-2 hidden xl:table-cell w-[240px]">Câu ví dụ</th>
                            <th className="py-2.5 pl-2 pr-4 w-[84px] text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredWords.map((word) => {
                            const isChecked = selectedWordIds.has(word.id)
                            const isExpanded = expandedWordId === word.id
                            const isOwnedPrivate =
                              word.isPrivate && (!word.ownerId || word.ownerId === user.id)
                            const hasRichExample = Boolean(
                              word.exampleSentence || word.examplePinyin || word.exampleMeaning
                            )

                            return (
                              <React.Fragment key={word.id}>
                                <tr
                                  className={`group transition-colors ${
                                    isChecked
                                      ? 'bg-emerald-50/60'
                                      : isExpanded
                                      ? 'bg-slate-50/80'
                                      : 'hover:bg-slate-50/70'
                                  }`}
                                >
                                  <td className="py-2.5 pl-4 pr-2 align-middle">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => handleToggleWordSelection(word.id)}
                                      aria-label={`Chọn từ ${word.hanzi}`}
                                      className="w-4 h-4 rounded accent-emerald-600 cursor-pointer align-middle"
                                    />
                                  </td>

                                  <td className="py-2.5 px-2 align-middle">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handlePlayPronunciation(word)}
                                        title="Nghe phát âm"
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer ${
                                          playingWordId === word.id
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-slate-100 text-slate-500 hover:bg-emerald-100 hover:text-emerald-700'
                                        }`}
                                      >
                                        <Volume2 className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="hanzi text-base font-black text-slate-900 leading-tight">
                                        {word.hanzi}
                                      </span>
                                    </div>
                                  </td>

                                  <td className="py-2.5 px-2 align-middle">
                                    <span className="font-bold text-emerald-700 break-words">
                                      {word.pinyin}
                                    </span>
                                  </td>

                                  <td className="py-2.5 px-2 align-middle">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-slate-800 font-semibold leading-snug">
                                        {word.meaning}
                                      </span>
                                      {word.partOfSpeech && (
                                        <span
                                          className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 max-w-[180px] truncate"
                                          title={word.partOfSpeech}
                                        >
                                          {word.partOfSpeech}
                                        </span>
                                      )}
                                    </div>
                                    {/* On medium viewports (< xl), show compact toggle for example */}
                                    {hasRichExample && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedWordId(isExpanded ? null : word.id)
                                        }
                                        className="xl:hidden mt-1 text-[11px] font-semibold text-slate-400 hover:text-emerald-600 inline-flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>{isExpanded ? 'Ẩn ví dụ' : 'Xem ví dụ'}</span>
                                        {isExpanded ? (
                                          <ChevronUp className="w-3 h-3" />
                                        ) : (
                                          <ChevronDown className="w-3 h-3" />
                                        )}
                                      </button>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-2 align-middle hidden xl:table-cell">
                                    {hasRichExample ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedWordId(isExpanded ? null : word.id)
                                        }
                                        className="text-left w-full group/ex cursor-pointer"
                                        title="Bấm để xem đầy đủ câu ví dụ"
                                      >
                                        <div className="text-xs text-slate-500 truncate max-w-[220px] group-hover/ex:text-slate-800">
                                          {word.exampleSentence || word.exampleMeaning}
                                        </div>
                                      </button>
                                    ) : (
                                      <span className="text-slate-300">—</span>
                                    )}
                                  </td>

                                  <td className="py-2.5 pl-2 pr-4 align-middle text-right">
                                    <div className="inline-flex items-center justify-end gap-1">
                                      {isOwnedPrivate && (
                                        <button
                                          type="button"
                                          onClick={() => setEditingWord(word)}
                                          title="Chỉnh sửa từ riêng"
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={removingWordId === word.id}
                                        onClick={() => handleRemoveSingleWord(word)}
                                        title="Gỡ từ khỏi bộ"
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                                      >
                                        {removingWordId === word.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </td>
                                </tr>

                                {/* Inline Expanded Example Row */}
                                {isExpanded && hasRichExample && (
                                  <tr className="bg-slate-50/80">
                                    <td colSpan={6} className="px-4 py-2.5 pl-14">
                                      <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 space-y-1 text-xs">
                                        {word.exampleSentence && (
                                          <div className="hanzi text-sm font-bold text-slate-800">
                                            {word.exampleSentence}
                                          </div>
                                        )}
                                        {word.examplePinyin && (
                                          <div className="text-emerald-700 font-semibold">
                                            {word.examplePinyin}
                                          </div>
                                        )}
                                        {word.exampleMeaning && (
                                          <div className="text-slate-600">
                                            {word.exampleMeaning}
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  /* COMPACT GRID VIEW */
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredWords.map((word) => {
                      const isChecked = selectedWordIds.has(word.id)
                      const isOwnedPrivate =
                        word.isPrivate && (!word.ownerId || word.ownerId === user.id)
                      return (
                        <div
                          key={word.id}
                          className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                            isChecked
                              ? 'bg-emerald-50/60 border-emerald-300'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleWordSelection(word.id)}
                                  aria-label={`Chọn từ ${word.hanzi}`}
                                  className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                                />
                                <span className="hanzi text-xl font-black text-slate-900 truncate">
                                  {word.hanzi}
                                </span>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handlePlayPronunciation(word)}
                                  title="Nghe phát âm"
                                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                                    playingWordId === word.id
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-slate-400 hover:bg-emerald-50 hover:text-emerald-700'
                                  }`}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                                {isOwnedPrivate && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingWord(word)}
                                    title="Chỉnh sửa từ riêng"
                                    className="p-1.5 rounded-lg text-slate-400 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={removingWordId === word.id}
                                  onClick={() => handleRemoveSingleWord(word)}
                                  title="Gỡ từ khỏi bộ"
                                  className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                                >
                                  {removingWordId === word.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap mt-1">
                              <span className="text-xs font-bold text-emerald-700">
                                {word.pinyin}
                              </span>
                              {word.partOfSpeech && (
                                <span
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 max-w-full truncate"
                                  title={word.partOfSpeech}
                                >
                                  {word.partOfSpeech}
                                </span>
                              )}
                            </div>

                            <div className="text-xs font-semibold text-slate-700 mt-1.5 leading-snug">
                              {word.meaning}
                            </div>
                          </div>

                          {word.exampleSentence && (
                            <div
                              className="text-[11px] text-slate-500 italic pt-1.5 border-t border-slate-100 line-clamp-2"
                              title={word.exampleSentence}
                            >
                              &ldquo;{word.exampleSentence}&rdquo;
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Subtle Footer Count Bar */}
              {setWords.length > 0 && (
                <div className="px-4 sm:px-5 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] font-semibold text-slate-500 shrink-0">
                  <span>
                    Hiển thị {filteredWords.length} / {setWords.length} từ trong bộ
                  </span>
                  {selectedWordIds.size > 0 && (
                    <span className="text-emerald-700 font-bold">
                      Đang chọn {selectedWordIds.size} từ
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <BookOpen className="w-10 h-10 text-slate-300 mb-3" />
              <h2 className="text-base font-extrabold text-slate-700 m-0 mb-1">
                Chọn một bộ từ vựng bên trái
              </h2>
              <p className="text-xs text-slate-400 m-0 max-w-sm">
                Xem mô tả chi tiết, quản lý danh sách lớp học đang sử dụng và thêm/sửa/gỡ từ vựng ngay trong cùng một không gian.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* ==================== SLIDE-OVER DRAWERS (ZERO MODALS) ==================== */}
      <VocabSetFormDrawer
        isOpen={setFormDrawerOpen}
        initialSet={editingSet}
        onClose={() => {
          setSetFormDrawerOpen(false)
          setEditingSet(null)
        }}
        onSubmit={handleSaveVocabSet}
      />

      <AssignVocabSetClassesDrawer
        isOpen={assignClassesDrawerOpen}
        vocabSet={selectedSet}
        classes={classes}
        onClose={() => setAssignClassesDrawerOpen(false)}
        onToggleClassAssignment={handleToggleClassAssignment}
      />

      <QuickAddWordsDrawer
        isOpen={quickAddDrawerOpen}
        initialTab={quickAddInitialTab}
        vocabSet={selectedSet}
        existingWordIds={existingWordIds}
        token={user.token}
        onClose={() => setQuickAddDrawerOpen(false)}
        onWordAddedFromSearch={(vocab) => {
          if (!selectedSet) return
          setSetWords((prev) => (prev.some((w) => w.id === vocab.id) ? prev : [...prev, vocab]))
          setSets((prev) =>
            prev.map((s) =>
              s.id === selectedSet.id ? { ...s, itemCount: s.itemCount + 1 } : s
            )
          )
        }}
        onWordsCreatedInSet={async () => {
          if (selectedSet) {
            await fetchWordsForSet(selectedSet.id, user.token)
          }
        }}
      />

      <EditPrivateWordDrawer
        isOpen={Boolean(editingWord)}
        word={editingWord}
        onClose={() => setEditingWord(null)}
        onSubmit={handleSaveEditedWord}
      />
    </div>
  )
}
