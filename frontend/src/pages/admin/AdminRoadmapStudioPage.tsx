import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookMarked,
  BookOpen,
  Plus,
  Pencil,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Search,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Volume2,
  Presentation,
  FileText,
  ExternalLink,
  X,
  Save,
  Sparkles,
  Link2,
  Unlink,
  Play,
  Globe,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  addVocabularyToLesson,
  createGrammarPoint,
  createHskLevel,
  createLesson,
  createOrAddVocabularyToLesson,
  deleteGrammarPoint,
  getHskLevels,
  getLessonGrammar,
  getLessonsByLevel,
  getLessonVocabularies,
  removeVocabularyFromLesson,
  reorderLevelLessons,
  searchAccessibleVocabularies,
  updateGrammarPoint,
  updateHskLevel,
  updateHskLevelVisibility,
  updateLesson,
  type GrammarPointItem,
  type HskLevelItem,
  type LessonItem,
  type VocabularyItem,
} from '../../api/content'
import {
  getMyMaterials,
  updateMaterial,
  type MaterialSummary,
} from '../../api/material'
import { MaterialUploadDrawer } from '../../components/material/MaterialUploadDrawer'

type LessonWorkspaceTab = 'VOCAB' | 'GRAMMAR' | 'MATERIALS'

interface GrammarExampleDraft {
  hanzi: string
  pinyin: string
  meaning: string
}

export const AdminRoadmapStudioPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const token = user?.token || ''

  // Core data
  const [levels, setLevels] = useState<HskLevelItem[]>([])
  const [selectedLevelId, setSelectedLevelId] = useState<number | null>(null)
  const [lessons, setLessons] = useState<LessonItem[]>([])
  const [selectedLessonId, setSelectedLessonId] = useState<number | null>(null)

  const [vocabularies, setVocabularies] = useState<VocabularyItem[]>([])
  const [grammarPoints, setGrammarPoints] = useState<GrammarPointItem[]>([])
  const [allMaterials, setAllMaterials] = useState<MaterialSummary[]>([])

  // UI states
  const [loadingLevels, setLoadingLevels] = useState(true)
  const [loadingLessons, setLoadingLessons] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [activeTab, setActiveTab] = useState<LessonWorkspaceTab>('VOCAB')
  const [lessonSearch, setLessonSearch] = useState('')
  const [lessonStatusFilter, setLessonStatusFilter] = useState<'ALL' | 'VISIBLE' | 'HIDDEN'>('ALL')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Level Drawer
  const [levelDrawerOpen, setLevelDrawerOpen] = useState(false)
  const [editingLevel, setEditingLevel] = useState<HskLevelItem | null>(null)
  const [lvlCode, setLvlCode] = useState('')
  const [lvlTitle, setLvlTitle] = useState('')
  const [lvlNumber, setLvlNumber] = useState('1')
  const [lvlTargetVocab, setLvlTargetVocab] = useState('500')
  const [lvlDescription, setLvlDescription] = useState('')
  const [savingLevel, setSavingLevel] = useState(false)

  // Lesson create drawer + inline edit
  const [createLessonOpen, setCreateLessonOpen] = useState(false)
  const [newLessonTitle, setNewLessonTitle] = useState('')
  const [newLessonDesc, setNewLessonDesc] = useState('')
  const [savingLesson, setSavingLesson] = useState(false)

  const [editLessonTitle, setEditLessonTitle] = useState('')
  const [editLessonDesc, setEditLessonDesc] = useState('')
  const [savingLessonMeta, setSavingLessonMeta] = useState(false)

  // Vocab Drawer
  const [vocabDrawerOpen, setVocabDrawerOpen] = useState(false)
  const [vocabDrawerMode, setVocabDrawerMode] = useState<'SEARCH' | 'CREATE'>('SEARCH')
  const [vocabQuery, setVocabQuery] = useState('')
  const [vocabSearchResults, setVocabSearchResults] = useState<VocabularyItem[]>([])
  const [searchingVocab, setSearchingVocab] = useState(false)
  const [newHanzi, setNewHanzi] = useState('')
  const [newPinyin, setNewPinyin] = useState('')
  const [newMeaning, setNewMeaning] = useState('')
  const [newPos, setNewPos] = useState('')
  const [newExHanzi, setNewExHanzi] = useState('')
  const [newExPinyin, setNewExPinyin] = useState('')
  const [newExMeaning, setNewExMeaning] = useState('')
  const [savingVocab, setSavingVocab] = useState(false)

  // Grammar Drawer
  const [grammarDrawerOpen, setGrammarDrawerOpen] = useState(false)
  const [editingGrammar, setEditingGrammar] = useState<GrammarPointItem | null>(null)
  const [grammarTitle, setGrammarTitle] = useState('')
  const [grammarStructure, setGrammarStructure] = useState('')
  const [grammarExplanation, setGrammarExplanation] = useState('')
  const [grammarExamples, setGrammarExamples] = useState<GrammarExampleDraft[]>([
    { hanzi: '', pinyin: '', meaning: '' },
  ])
  const [savingGrammar, setSavingGrammar] = useState(false)
  const [confirmDeleteGrammarId, setConfirmDeleteGrammarId] = useState<number | null>(null)

  // Material Upload Drawer & attach selector
  const [materialUploadOpen, setMaterialUploadOpen] = useState(false)
  const [attachMaterialId, setAttachMaterialId] = useState<string>('')
  const [updatingMaterialId, setUpdatingMaterialId] = useState<number | null>(null)

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev))
    }, 4500)
  }, [])

  const selectedLevel = useMemo(
    () => levels.find((l) => l.id === selectedLevelId) ?? null,
    [levels, selectedLevelId]
  )

  const selectedLesson = useMemo(
    () => lessons.find((l) => l.id === selectedLessonId) ?? null,
    [lessons, selectedLessonId]
  )

  const filteredLessons = useMemo(() => {
    const q = lessonSearch.trim().toLowerCase()
    return lessons.filter((l) => {
      if (lessonStatusFilter === 'VISIBLE' && l.hidden) return false
      if (lessonStatusFilter === 'HIDDEN' && !l.hidden) return false
      if (q && !l.title.toLowerCase().includes(q) && !(l.description || '').toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [lessons, lessonSearch, lessonStatusFilter])

  const lessonMaterials = useMemo(
    () => allMaterials.filter((m) => selectedLessonId != null && m.lessonId === selectedLessonId),
    [allMaterials, selectedLessonId]
  )

  const attachableMaterials = useMemo(
    () => allMaterials.filter((m) => m.lessonId !== selectedLessonId),
    [allMaterials, selectedLessonId]
  )

  const loadLevels = useCallback(async () => {
    if (!token) return
    setLoadingLevels(true)
    try {
      const list = await getHskLevels({ includeHidden: true, token })
      setLevels(list)
      setSelectedLevelId((prev) =>
        prev && list.some((l) => l.id === prev) ? prev : list[0]?.id ?? null
      )
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể tải danh sách cấp độ HSK')
    } finally {
      setLoadingLevels(false)
    }
  }, [token, showToast])

  const loadMaterials = useCallback(async () => {
    if (!token) return
    try {
      const list = await getMyMaterials(token, { scope: 'ALL' })
      setAllMaterials(list)
    } catch {
      // ignore non-blocking failure
    }
  }, [token])

  const loadLessons = useCallback(
    async (levelId: number) => {
      if (!token) return
      setLoadingLessons(true)
      try {
        const list = await getLessonsByLevel(levelId, token, true)
        setLessons(list)
        setSelectedLessonId((prev) =>
          prev && list.some((l) => l.id === prev) ? prev : list[0]?.id ?? null
        )
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Không thể tải danh sách bài học')
      } finally {
        setLoadingLessons(false)
      }
    },
    [token, showToast]
  )

  const loadLessonContent = useCallback(
    async (lessonId: number) => {
      if (!token) return
      setLoadingDetail(true)
      try {
        const [vList, gList] = await Promise.all([
          getLessonVocabularies(lessonId, token),
          getLessonGrammar(lessonId, token),
        ])
        setVocabularies(vList)
        setGrammarPoints(gList)
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Không thể tải nội dung bài học')
      } finally {
        setLoadingDetail(false)
      }
    },
    [token, showToast]
  )

  useEffect(() => {
    void loadLevels()
    void loadMaterials()
  }, [loadLevels, loadMaterials])

  useEffect(() => {
    if (selectedLevelId != null) {
      void loadLessons(selectedLevelId)
    } else {
      setLessons([])
      setSelectedLessonId(null)
    }
  }, [selectedLevelId, loadLessons])

  useEffect(() => {
    if (selectedLesson) {
      setEditLessonTitle(selectedLesson.title)
      setEditLessonDesc(selectedLesson.description || '')
      void loadLessonContent(selectedLesson.id)
    } else {
      setVocabularies([])
      setGrammarPoints([])
    }
  }, [selectedLesson?.id, loadLessonContent])

  // ------------------- LEVEL HANDLERS -------------------

  const openCreateLevelDrawer = () => {
    const nextNum = levels.length > 0 ? Math.max(...levels.map((l) => l.levelNumber)) + 1 : 1
    setEditingLevel(null)
    setLvlCode(`HSK_${nextNum}`)
    setLvlTitle(`HSK ${nextNum}`)
    setLvlNumber(String(nextNum))
    setLvlTargetVocab('500')
    setLvlDescription('')
    setLevelDrawerOpen(true)
  }

  const openEditLevelDrawer = (lvl: HskLevelItem) => {
    setEditingLevel(lvl)
    setLvlCode(lvl.code)
    setLvlTitle(lvl.title)
    setLvlNumber(String(lvl.levelNumber))
    setLvlTargetVocab(String(lvl.targetVocabCount))
    setLvlDescription(lvl.description || '')
    setLevelDrawerOpen(true)
  }

  const handleSaveLevel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) return
    setSavingLevel(true)
    try {
      if (editingLevel) {
        const updated = await updateHskLevel(
          editingLevel.id,
          {
            title: lvlTitle.trim(),
            levelNumber: Number(lvlNumber),
            targetVocabCount: Number(lvlTargetVocab) || 0,
            description: lvlDescription.trim(),
          },
          token
        )
        setLevels((prev) =>
          prev.map((l) => (l.id === updated.id ? updated : l)).sort((a, b) => a.levelNumber - b.levelNumber)
        )
        showToast('success', `Đã cập nhật cấp độ "${updated.title}"`)
      } else {
        const created = await createHskLevel(
          {
            code: lvlCode.trim(),
            title: lvlTitle.trim(),
            levelNumber: Number(lvlNumber),
            targetVocabCount: Number(lvlTargetVocab) || 0,
            description: lvlDescription.trim() || undefined,
          },
          token
        )
        setLevels((prev) => [...prev, created].sort((a, b) => a.levelNumber - b.levelNumber))
        setSelectedLevelId(created.id)
        showToast('success', `Đã tạo cấp độ "${created.title}"`)
      }
      setLevelDrawerOpen(false)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Lưu cấp độ thất bại')
    } finally {
      setSavingLevel(false)
    }
  }

  const handleToggleLevelVisibility = async (lvl: HskLevelItem) => {
    if (!token) return
    try {
      const updated = await updateHskLevelVisibility(lvl.id, !lvl.hidden, token)
      setLevels((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
      showToast('success', updated.hidden ? `Đã ẩn cấp độ "${updated.title}" khỏi học sinh` : `Đã hiển thị cấp độ "${updated.title}"`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể đổi trạng thái cấp độ')
    }
  }

  // ------------------- LESSON HANDLERS -------------------

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !selectedLevelId || !newLessonTitle.trim()) return
    setSavingLesson(true)
    try {
      const maxOrder = lessons.length > 0 ? Math.max(...lessons.map((l) => l.sortOrder)) : 0
      const created = await createLesson(
        {
          hskLevelId: selectedLevelId,
          title: newLessonTitle.trim(),
          description: newLessonDesc.trim() || undefined,
          sortOrder: maxOrder + 1,
        },
        token
      )
      setLessons((prev) => [...prev, created])
      setSelectedLessonId(created.id)
      setNewLessonTitle('')
      setNewLessonDesc('')
      setCreateLessonOpen(false)
      showToast('success', `Đã thêm bài học "${created.title}"`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Tạo bài học thất bại')
    } finally {
      setSavingLesson(false)
    }
  }

  const handleSaveLessonMeta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !selectedLesson || !editLessonTitle.trim()) return
    setSavingLessonMeta(true)
    try {
      const updated = await updateLesson(
        selectedLesson.id,
        {
          title: editLessonTitle.trim(),
          description: editLessonDesc.trim(),
        },
        token
      )
      setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
      showToast('success', 'Đã lưu thông tin bài học')
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Cập nhật bài học thất bại')
    } finally {
      setSavingLessonMeta(false)
    }
  }

  const handleToggleLessonHidden = async (lesson: LessonItem) => {
    if (!token) return
    try {
      const updated = await updateLesson(lesson.id, { hidden: !lesson.hidden }, token)
      setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
      showToast(
        'success',
        updated.hidden
          ? `Đã ẩn "${updated.title}" khỏi Lộ trình học sinh (dữ liệu vẫn được bảo toàn)`
          : `Đã hiển thị lại "${updated.title}" trên Lộ trình học sinh`
      )
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Đổi trạng thái bài học thất bại')
    }
  }

  const handleMoveLesson = async (lessonId: number, direction: 'UP' | 'DOWN') => {
    if (!token || !selectedLevelId) return
    const idx = lessons.findIndex((l) => l.id === lessonId)
    if (idx < 0) return
    const targetIdx = direction === 'UP' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= lessons.length) return

    const reordered = [...lessons]
    const [moved] = reordered.splice(idx, 1)
    reordered.splice(targetIdx, 0, moved)

    try {
      const updatedList = await reorderLevelLessons(
        selectedLevelId,
        reordered.map((l) => l.id),
        token
      )
      setLessons(updatedList)
      showToast('success', 'Đã cập nhật thứ tự bài học')
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Sắp xếp thứ tự thất bại')
    }
  }

  // ------------------- VOCABULARY HANDLERS -------------------

  const handleSearchVocab = async (q: string) => {
    if (!token) return
    setSearchingVocab(true)
    try {
      const results = await searchAccessibleVocabularies(q, token)
      const attachedIds = new Set(vocabularies.map((v) => v.id))
      setVocabSearchResults(results.filter((v) => !v.isPrivate && !attachedIds.has(v.id)).slice(0, 40))
    } catch {
      setVocabSearchResults([])
    } finally {
      setSearchingVocab(false)
    }
  }

  useEffect(() => {
    if (!vocabDrawerOpen || vocabDrawerMode !== 'SEARCH') return
    const timer = window.setTimeout(() => {
      void handleSearchVocab(vocabQuery)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [vocabDrawerOpen, vocabDrawerMode, vocabQuery])

  const handleAttachExistingVocab = async (vocab: VocabularyItem) => {
    if (!token || !selectedLesson) return
    try {
      await addVocabularyToLesson(selectedLesson.id, vocab.id, token)
      setVocabularies((prev) => [...prev, vocab])
      setVocabSearchResults((prev) => prev.filter((v) => v.id !== vocab.id))
      setLessons((prev) =>
        prev.map((l) => (l.id === selectedLesson.id ? { ...l, vocabCount: l.vocabCount + 1 } : l))
      )
      showToast('success', `Đã thêm từ "${vocab.hanzi}" vào bài học`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể gắn từ vào bài học')
    }
  }

  const handleCreateAndAttachVocab = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !selectedLesson || !newHanzi.trim() || !newPinyin.trim() || !newMeaning.trim()) return
    setSavingVocab(true)
    try {
      const created = await createOrAddVocabularyToLesson(
        selectedLesson.id,
        {
          hanzi: newHanzi.trim(),
          pinyin: newPinyin.trim(),
          meaning: newMeaning.trim(),
          partOfSpeech: newPos.trim() || undefined,
          exampleSentence: newExHanzi.trim() || undefined,
          examplePinyin: newExPinyin.trim() || undefined,
          exampleMeaning: newExMeaning.trim() || undefined,
          hskLevelId: selectedLevel?.id,
          isPrivate: false,
        },
        token
      )
      setVocabularies((prev) => (prev.some((v) => v.id === created.id) ? prev : [...prev, created]))
      setLessons((prev) =>
        prev.map((l) => (l.id === selectedLesson.id ? { ...l, vocabCount: l.vocabCount + 1 } : l))
      )
      setNewHanzi('')
      setNewPinyin('')
      setNewMeaning('')
      setNewPos('')
      setNewExHanzi('')
      setNewExPinyin('')
      setNewExMeaning('')
      showToast('success', `Đã thêm từ "${created.hanzi}" vào bài học`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Thêm từ vựng thất bại')
    } finally {
      setSavingVocab(false)
    }
  }

  const handleRemoveVocab = async (vocabId: number) => {
    if (!token || !selectedLesson) return
    try {
      await removeVocabularyFromLesson(selectedLesson.id, vocabId, token)
      setVocabularies((prev) => prev.filter((v) => v.id !== vocabId))
      setLessons((prev) =>
        prev.map((l) =>
          l.id === selectedLesson.id ? { ...l, vocabCount: Math.max(0, l.vocabCount - 1) } : l
        )
      )
      showToast('success', 'Đã gỡ từ vựng khỏi bài học')
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gỡ từ vựng thất bại')
    }
  }

  const handleSpeak = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'zh-CN'
      utter.rate = 0.85
      window.speechSynthesis.speak(utter)
    }
  }

  // ------------------- GRAMMAR HANDLERS -------------------

  const openCreateGrammarDrawer = () => {
    setEditingGrammar(null)
    setGrammarTitle('')
    setGrammarStructure('')
    setGrammarExplanation('')
    setGrammarExamples([{ hanzi: '', pinyin: '', meaning: '' }])
    setGrammarDrawerOpen(true)
  }

  const openEditGrammarDrawer = (gp: GrammarPointItem) => {
    setEditingGrammar(gp)
    setGrammarTitle(gp.title)
    setGrammarStructure(gp.structure || '')
    setGrammarExplanation(gp.explanation)
    setGrammarExamples(
      gp.examples.length > 0
        ? gp.examples.map((ex) => ({ hanzi: ex.hanzi, pinyin: ex.pinyin, meaning: ex.meaning }))
        : [{ hanzi: '', pinyin: '', meaning: '' }]
    )
    setGrammarDrawerOpen(true)
  }

  const handleSaveGrammar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !selectedLesson || !grammarTitle.trim() || !grammarExplanation.trim()) return
    setSavingGrammar(true)
    const validExamples = grammarExamples
      .filter((ex) => ex.hanzi.trim() && ex.pinyin.trim() && ex.meaning.trim())
      .map((ex, idx) => ({
        hanzi: ex.hanzi.trim(),
        pinyin: ex.pinyin.trim(),
        meaning: ex.meaning.trim(),
        sortOrder: idx + 1,
      }))

    try {
      if (editingGrammar) {
        const updated = await updateGrammarPoint(
          editingGrammar.id,
          {
            title: grammarTitle.trim(),
            structure: grammarStructure.trim() || undefined,
            explanation: grammarExplanation.trim(),
            sortOrder: editingGrammar.sortOrder,
            examples: validExamples,
          },
          token
        )
        setGrammarPoints((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
        showToast('success', `Đã cập nhật ngữ pháp "${updated.title}"`)
      } else {
        const created = await createGrammarPoint(
          selectedLesson.id,
          {
            title: grammarTitle.trim(),
            structure: grammarStructure.trim() || undefined,
            explanation: grammarExplanation.trim(),
            sortOrder: grammarPoints.length + 1,
            examples: validExamples,
          },
          token
        )
        setGrammarPoints((prev) => [...prev, created])
        setLessons((prev) =>
          prev.map((l) =>
            l.id === selectedLesson.id ? { ...l, grammarCount: l.grammarCount + 1 } : l
          )
        )
        showToast('success', `Đã thêm ngữ pháp "${created.title}"`)
      }
      setGrammarDrawerOpen(false)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Lưu điểm ngữ pháp thất bại')
    } finally {
      setSavingGrammar(false)
    }
  }

  const handleDeleteGrammar = async (grammarId: number) => {
    if (!token || !selectedLesson) return
    try {
      await deleteGrammarPoint(grammarId, token)
      setGrammarPoints((prev) => prev.filter((g) => g.id !== grammarId))
      setLessons((prev) =>
        prev.map((l) =>
          l.id === selectedLesson.id ? { ...l, grammarCount: Math.max(0, l.grammarCount - 1) } : l
        )
      )
      setConfirmDeleteGrammarId(null)
      showToast('success', 'Đã xóa điểm ngữ pháp')
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Xóa điểm ngữ pháp thất bại')
    }
  }

  // ------------------- LESSON MATERIAL HANDLERS -------------------

  const handleAttachExistingMaterial = async () => {
    if (!token || !selectedLesson || !attachMaterialId) return
    const target = allMaterials.find((m) => m.id === Number(attachMaterialId))
    if (!target) return
    setUpdatingMaterialId(target.id)
    try {
      const updated = await updateMaterial(token, target.id, {
        title: target.title,
        description: target.description ?? null,
        hskLevel: target.hskLevel ?? selectedLevel?.levelNumber ?? null,
        defaultAllowDownload: target.defaultAllowDownload,
        isPublic: true,
        lessonId: selectedLesson.id,
      })
      setAllMaterials((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
      setAttachMaterialId('')
      showToast('success', `Đã gắn giáo trình "${updated.title}" vào bài học và bật công khai`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể gắn giáo trình vào bài học')
    } finally {
      setUpdatingMaterialId(null)
    }
  }

  const handleUnlinkMaterialFromLesson = async (mat: MaterialSummary) => {
    if (!token) return
    setUpdatingMaterialId(mat.id)
    try {
      const updated = await updateMaterial(token, mat.id, {
        title: mat.title,
        description: mat.description ?? null,
        hskLevel: mat.hskLevel ?? null,
        defaultAllowDownload: mat.defaultAllowDownload,
        isPublic: mat.isPublic,
        clearLesson: true,
      })
      setAllMaterials((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
      showToast('success', `Đã gỡ "${updated.title}" khỏi bài học này`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể gỡ giáo trình khỏi bài học')
    } finally {
      setUpdatingMaterialId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 overflow-x-hidden">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <BookMarked size={22} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                Quản trị Lộ trình HSK
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Quản lý cấp độ HSK, sắp xếp & ẩn/hiện bài học, biên tập từ vựng, ngữ pháp và gắn giáo trình PDF/PPTX trực tiếp cho học sinh tự học.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateLevelDrawer}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Plus size={15} />
              <span>Thêm cấp độ HSK</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/roadmap')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <ExternalLink size={14} />
              <span>Xem như học sinh</span>
            </button>
          </div>
        </div>

        {/* HSK Level Tabs */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {loadingLevels ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 size={15} className="animate-spin text-emerald-600" />
              <span>Đang tải các cấp độ HSK...</span>
            </div>
          ) : (
            levels.map((lvl) => {
              const active = lvl.id === selectedLevelId
              return (
                <div key={lvl.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedLevelId(lvl.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span>{lvl.code.replace('_', ' ')}</span>
                    <span className="text-[11px] font-medium text-slate-500">
                      ({lvl.targetVocabCount} từ)
                    </span>
                    {lvl.hidden && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        <EyeOff size={10} />
                        Ẩn
                      </span>
                    )}
                  </button>
                </div>
              )
            })
          )}
        </div>

        {selectedLevel && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <span className="font-bold text-slate-900">{selectedLevel.title}</span>
              {selectedLevel.description && (
                <span className="ml-2 text-slate-500">— {selectedLevel.description}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditLevelDrawer(selectedLevel)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Pencil size={13} />
                <span>Sửa cấp độ</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleLevelVisibility(selectedLevel)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                  selectedLevel.hidden
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                {selectedLevel.hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>{selectedLevel.hidden ? 'Hiện cấp độ' : 'Ẩn cấp độ'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-bold underline">
            Đóng
          </button>
        </div>
      )}

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)] items-start">
        {/* LEFT COLUMN: Lessons List */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-100 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                Bài học ({lessons.filter((l) => !l.hidden).length} hiện / {lessons.length} tổng)
              </h2>
              <button
                type="button"
                onClick={() => setCreateLessonOpen((v) => !v)}
                disabled={!selectedLevelId}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus size={14} />
                <span>Thêm bài</span>
              </button>
            </div>

            {/* Inline Create Lesson Form (no modal) */}
            {createLessonOpen && (
              <form
                onSubmit={handleCreateLesson}
                className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"
              >
                <input
                  type="text"
                  required
                  value={newLessonTitle}
                  onChange={(e) => setNewLessonTitle(e.target.value)}
                  placeholder="Tiêu đề bài học (VD: Bài 1: 你好！Chào bạn!)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={newLessonDesc}
                  onChange={(e) => setNewLessonDesc(e.target.value)}
                  placeholder="Mô tả ngắn nội dung bài học..."
                  className="w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreateLessonOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingLesson}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingLesson && <Loader2 size={12} className="animate-spin" />}
                    <span>Tạo bài</span>
                  </button>
                </div>
              </form>
            )}

            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={lessonSearch}
                onChange={(e) => setLessonSearch(e.target.value)}
                placeholder="Lọc nhanh bài học..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5">
              {(
                [
                  ['ALL', 'Tất cả'],
                  ['VISIBLE', 'Đang hiện'],
                  ['HIDDEN', 'Đang ẩn'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLessonStatusFilter(key)}
                  className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                    lessonStatusFilter === key
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[68vh] divide-y divide-slate-100 overflow-y-auto">
            {loadingLessons ? (
              <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                <Loader2 size={20} className="animate-spin text-emerald-600 mr-2" />
                <span>Đang tải bài học...</span>
              </div>
            ) : filteredLessons.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                Chưa có bài học nào khớp bộ lọc.
              </div>
            ) : (
              filteredLessons.map((lesson) => {
                const active = lesson.id === selectedLessonId
                const fullIdx = lessons.findIndex((l) => l.id === lesson.id)
                const matCount = allMaterials.filter((m) => m.lessonId === lesson.id).length
                return (
                  <div
                    key={lesson.id}
                    onClick={() => setSelectedLessonId(lesson.id)}
                    className={`cursor-pointer p-3 transition-colors ${
                      active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    } ${lesson.hidden ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                            #{lesson.sortOrder}
                          </span>
                          {lesson.hidden && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <EyeOff size={10} />
                              Đang ẩn
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-bold text-slate-900 line-clamp-2">
                          {lesson.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>{lesson.vocabCount} từ</span>
                          <span>•</span>
                          <span>{lesson.grammarCount} ngữ pháp</span>
                          {matCount > 0 && (
                            <>
                              <span>•</span>
                              <span className="font-semibold text-emerald-700">{matCount} giáo trình</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex shrink-0 flex-col gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveLesson(lesson.id, 'UP')}
                            disabled={fullIdx <= 0}
                            title="Đưa lên trên"
                            aria-label="Đưa bài học lên trên"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveLesson(lesson.id, 'DOWN')}
                            disabled={fullIdx < 0 || fullIdx >= lessons.length - 1}
                            title="Đưa xuống dưới"
                            aria-label="Đưa bài học xuống dưới"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLessonHidden(lesson)}
                            title={lesson.hidden ? 'Hiển thị lại bài học' : 'Ẩn bài học khỏi học sinh'}
                            aria-label={lesson.hidden ? 'Hiển thị lại bài học' : 'Ẩn bài học'}
                            className={`rounded border p-1 ${
                              lesson.hidden
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            }`}
                          >
                            {lesson.hidden ? <Eye size={12} /> : <EyeOff size={12} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Lesson Content Editor */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm min-w-0">
          {!selectedLesson ? (
            <div className="flex flex-col items-center justify-center px-6 py-20 text-center text-slate-500">
              <BookOpen size={36} className="mb-3 text-slate-300" />
              <p className="text-sm font-bold text-slate-700">Chọn một bài học ở cột trái để biên tập</p>
              <p className="mt-1 text-xs">Hoặc bấm &quot;Thêm bài&quot; để tạo bài học mới cho cấp độ này.</p>
            </div>
          ) : (
            <div>
              {/* Inline Lesson Metadata Form */}
              <form onSubmit={handleSaveLessonMeta} className="border-b border-slate-100 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800">
                      Thứ tự #{selectedLesson.sortOrder}
                    </span>
                    {selectedLesson.hidden && (
                      <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                        Đang ẩn khỏi học sinh
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/lessons/${selectedLesson.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink size={13} />
                      <span>Mở trang học</span>
                    </button>
                    <button
                      type="submit"
                      disabled={savingLessonMeta}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {savingLessonMeta ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                      <span>Lưu bài học</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <input
                    type="text"
                    required
                    value={editLessonTitle}
                    onChange={(e) => setEditLessonTitle(e.target.value)}
                    placeholder="Tiêu đề bài học"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={editLessonDesc}
                    onChange={(e) => setEditLessonDesc(e.target.value)}
                    placeholder="Mô tả bài học..."
                    className="w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </form>

              {/* Content Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => setActiveTab('VOCAB')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    activeTab === 'VOCAB'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <BookOpen size={14} />
                  <span>Từ vựng ({vocabularies.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('GRAMMAR')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    activeTab === 'GRAMMAR'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Sparkles size={14} />
                  <span>Ngữ pháp ({grammarPoints.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('MATERIALS')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    activeTab === 'MATERIALS'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Presentation size={14} />
                  <span>Giáo trình / Slide ({lessonMaterials.length})</span>
                </button>
              </div>

              {/* Tab Content */}
              <div className="p-4 sm:p-5">
                {loadingDetail ? (
                  <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                    <Loader2 size={22} className="animate-spin text-emerald-600 mr-2" />
                    <span>Đang tải nội dung bài học...</span>
                  </div>
                ) : activeTab === 'VOCAB' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">
                        Danh sách từ vựng học sinh sẽ học và ôn flashcard trong bài này.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setVocabDrawerMode('SEARCH')
                          setVocabQuery('')
                          setVocabDrawerOpen(true)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Plus size={14} />
                        <span>Thêm từ vào bài</span>
                      </button>
                    </div>

                    {vocabularies.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                        Bài học chưa có từ vựng nào. Bấm &quot;Thêm từ vào bài&quot; để chọn từ kho chung hoặc tạo mới.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {vocabularies.map((v) => (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={() => handleSpeak(v.hanzi)}
                                title="Nghe phát âm"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                              >
                                <Volume2 size={15} />
                              </button>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-baseline gap-2">
                                  <span className="hanzi text-base font-extrabold text-slate-900">
                                    {v.hanzi}
                                  </span>
                                  <span className="text-xs font-semibold text-emerald-700">
                                    {v.pinyin}
                                  </span>
                                  {v.partOfSpeech && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                      {v.partOfSpeech}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600">{v.meaning}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveVocab(v.id)}
                              title="Gỡ khỏi bài học"
                              aria-label="Gỡ từ khỏi bài học"
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : activeTab === 'GRAMMAR' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">
                        Các cấu trúc ngữ pháp và câu ví dụ hiển thị trong tab Ngữ pháp của bài học.
                      </p>
                      <button
                        type="button"
                        onClick={openCreateGrammarDrawer}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Plus size={14} />
                        <span>Thêm điểm ngữ pháp</span>
                      </button>
                    </div>

                    {grammarPoints.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                        Bài học chưa có điểm ngữ pháp nào.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {grammarPoints.map((gp) => (
                          <div
                            key={gp.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h4 className="text-sm font-extrabold text-slate-900">{gp.title}</h4>
                                {gp.structure && (
                                  <p className="mt-1 inline-block rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                                    {gp.structure}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditGrammarDrawer(gp)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  <Pencil size={12} />
                                  <span>Sửa</span>
                                </button>
                                {confirmDeleteGrammarId === gp.id ? (
                                  <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteGrammar(gp.id)}
                                      className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white"
                                    >
                                      Xóa
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteGrammarId(null)}
                                      className="text-[11px] font-semibold text-slate-600"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteGrammarId(gp.id)}
                                    title="Xóa điểm ngữ pháp"
                                    aria-label="Xóa điểm ngữ pháp"
                                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            </div>

                            <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">
                              {gp.explanation}
                            </p>

                            {gp.examples.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {gp.examples.map((ex) => (
                                  <div
                                    key={ex.id}
                                    className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs"
                                  >
                                    <p className="hanzi font-bold text-slate-900">{ex.hanzi}</p>
                                    <p className="text-emerald-700">{ex.pinyin}</p>
                                    <p className="text-slate-600">{ex.meaning}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Giáo trình PDF / PowerPoint đính kèm bài học
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Học sinh khi vào học bài này sẽ thấy ngay tab Giáo trình / Slide để mở trình chiếu.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMaterialUploadOpen(true)}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Plus size={14} />
                        <span>Tải giáo trình cho bài này</span>
                      </button>
                    </div>

                    {/* Attach existing material inline */}
                    {attachableMaterials.length > 0 && (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <select
                          value={attachMaterialId}
                          onChange={(e) => setAttachMaterialId(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                        >
                          <option value="">Hoặc chọn giáo trình đã có sẵn trong hệ thống để gắn...</option>
                          {attachableMaterials.map((m) => (
                            <option key={m.id} value={m.id}>
                              [{m.fileType}] {m.title} {m.hskLevel ? `(HSK ${m.hskLevel})` : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAttachExistingMaterial}
                          disabled={!attachMaterialId || updatingMaterialId != null}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          <Link2 size={14} />
                          <span>Gắn & Công khai</span>
                        </button>
                      </div>
                    )}

                    {lessonMaterials.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                        Chưa có giáo trình nào được gắn vào bài học này.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {lessonMaterials.map((m) => (
                          <div
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-3 p-3.5 hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                  m.fileType === 'PDF'
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-amber-50 text-amber-600'
                                }`}
                              >
                                {m.fileType === 'PDF' ? <FileText size={18} /> : <Presentation size={18} />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="truncate text-sm font-bold text-slate-900">{m.title}</p>
                                  {m.isPublic && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                      <Globe size={10} />
                                      Công khai
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500">
                                  {m.fileType} • {m.totalPages} trang • {m.status}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => navigate(`/materials/${m.id}/present`)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                              >
                                <Play size={13} />
                                <span>Xem</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUnlinkMaterialFromLesson(m)}
                                disabled={updatingMaterialId === m.id}
                                title="Gỡ khỏi bài học"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                              >
                                <Unlink size={13} />
                                <span>Gỡ</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* SLIDE-OVER DRAWER 1: Create / Edit HSK Level */}
      {levelDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => !savingLevel && setLevelDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-[440px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingLevel ? 'Cập nhật cấp độ HSK' : 'Thêm cấp độ HSK mới'}
              </h2>
              <button
                type="button"
                onClick={() => setLevelDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveLevel} className="flex flex-1 flex-col overflow-y-auto p-5 space-y-4">
              {!editingLevel && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Mã cấp độ (VD: HSK_7_9)</label>
                  <input
                    type="text"
                    required
                    value={lvlCode}
                    onChange={(e) => setLvlCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tên hiển thị</label>
                <input
                  type="text"
                  required
                  value={lvlTitle}
                  onChange={(e) => setLvlTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Thứ tự cấp độ</label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    required
                    value={lvlNumber}
                    onChange={(e) => setLvlNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Mục tiêu từ vựng</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={lvlTargetVocab}
                    onChange={(e) => setLvlTargetVocab(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Mô tả lộ trình</label>
                <textarea
                  rows={3}
                  value={lvlDescription}
                  onChange={(e) => setLvlDescription(e.target.value)}
                  className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="mt-auto flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setLevelDrawerOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingLevel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingLevel && <Loader2 size={14} className="animate-spin" />}
                  <span>Lưu cấp độ</span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* SLIDE-OVER DRAWER 2: Add Vocabulary to Lesson */}
      {vocabDrawerOpen && selectedLesson && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => !savingVocab && setVocabDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-[480px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Thêm từ vựng vào bài học</h2>
                <p className="text-xs text-slate-500 truncate">{selectedLesson.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setVocabDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setVocabDrawerMode('SEARCH')}
                className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                  vocabDrawerMode === 'SEARCH'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Chọn từ kho chung
              </button>
              <button
                type="button"
                onClick={() => setVocabDrawerMode('CREATE')}
                className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                  vocabDrawerMode === 'CREATE'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Tạo từ mới & gắn
              </button>
            </div>

            {vocabDrawerMode === 'SEARCH' ? (
              <div className="flex flex-1 flex-col overflow-hidden p-5 space-y-3">
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={vocabQuery}
                    onChange={(e) => setVocabQuery(e.target.value)}
                    placeholder="Nhập chữ Hán, Pinyin hoặc nghĩa tiếng Việt..."
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="flex-1 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                  {searchingVocab ? (
                    <div className="flex items-center justify-center py-10 text-xs text-slate-500">
                      <Loader2 size={18} className="animate-spin text-emerald-600 mr-2" />
                      <span>Đang tìm từ vựng...</span>
                    </div>
                  ) : vocabSearchResults.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Không tìm thấy từ phù hợp hoặc từ đã có trong bài học.
                    </div>
                  ) : (
                    vocabSearchResults.map((v) => (
                      <div key={v.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <div className="min-w-0">
                          <span className="hanzi font-bold text-slate-900 mr-2">{v.hanzi}</span>
                          <span className="text-xs font-semibold text-emerald-700">{v.pinyin}</span>
                          <p className="truncate text-xs text-slate-600">{v.meaning}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAttachExistingVocab(v)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Plus size={13} />
                          <span>Thêm</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateAndAttachVocab} className="flex flex-1 flex-col overflow-y-auto p-5 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Chữ Hán *</label>
                    <input
                      type="text"
                      required
                      value={newHanzi}
                      onChange={(e) => setNewHanzi(e.target.value)}
                      placeholder="你好"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Pinyin *</label>
                    <input
                      type="text"
                      required
                      value={newPinyin}
                      onChange={(e) => setNewPinyin(e.target.value)}
                      placeholder="nǐ hǎo"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Nghĩa tiếng Việt *</label>
                  <input
                    type="text"
                    required
                    value={newMeaning}
                    onChange={(e) => setNewMeaning(e.target.value)}
                    placeholder="Xin chào"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Từ loại (tùy chọn)</label>
                  <input
                    type="text"
                    value={newPos}
                    onChange={(e) => setNewPos(e.target.value)}
                    placeholder="danh từ, động từ, đại từ..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-bold text-slate-700">Câu ví dụ (tùy chọn)</p>
                  <input
                    type="text"
                    value={newExHanzi}
                    onChange={(e) => setNewExHanzi(e.target.value)}
                    placeholder="Câu chữ Hán..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={newExPinyin}
                    onChange={(e) => setNewExPinyin(e.target.value)}
                    placeholder="Pinyin câu ví dụ..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={newExMeaning}
                    onChange={(e) => setNewExMeaning(e.target.value)}
                    placeholder="Dịch nghĩa tiếng Việt..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="mt-auto flex justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setVocabDrawerOpen(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={savingVocab}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingVocab && <Loader2 size={14} className="animate-spin" />}
                    <span>Lưu & gắn vào bài</span>
                  </button>
                </div>
              </form>
            )}
          </aside>
        </div>
      )}

      {/* SLIDE-OVER DRAWER 3: Create / Edit Grammar Point */}
      {grammarDrawerOpen && selectedLesson && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => !savingGrammar && setGrammarDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-[520px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingGrammar ? 'Cập nhật điểm ngữ pháp' : 'Thêm điểm ngữ pháp mới'}
              </h2>
              <button
                type="button"
                onClick={() => setGrammarDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveGrammar} className="flex flex-1 flex-col overflow-y-auto p-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tiêu đề ngữ pháp *</label>
                <input
                  type="text"
                  required
                  value={grammarTitle}
                  onChange={(e) => setGrammarTitle(e.target.value)}
                  placeholder="Ví dụ: Câu vị ngữ chữ 是 (Shì)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Công thức / Cấu trúc</label>
                <input
                  type="text"
                  value={grammarStructure}
                  onChange={(e) => setGrammarStructure(e.target.value)}
                  placeholder="Chủ ngữ + 是 + Tân ngữ"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Giải thích chi tiết *</label>
                <textarea
                  rows={4}
                  required
                  value={grammarExplanation}
                  onChange={(e) => setGrammarExplanation(e.target.value)}
                  placeholder="Giải thích cách dùng, lưu ý và thể phủ định..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Câu ví dụ minh họa</label>
                  <button
                    type="button"
                    onClick={() =>
                      setGrammarExamples((prev) => [...prev, { hanzi: '', pinyin: '', meaning: '' }])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                  >
                    <Plus size={12} />
                    <span>Thêm ví dụ</span>
                  </button>
                </div>
                {grammarExamples.map((ex, idx) => (
                  <div key={idx} className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">Ví dụ #{idx + 1}</span>
                      {grammarExamples.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setGrammarExamples((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={ex.hanzi}
                      onChange={(e) =>
                        setGrammarExamples((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, hanzi: e.target.value } : row))
                        )
                      }
                      placeholder="Câu chữ Hán (VD: 我是越南人。)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={ex.pinyin}
                      onChange={(e) =>
                        setGrammarExamples((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, pinyin: e.target.value } : row))
                        )
                      }
                      placeholder="Pinyin (VD: Wǒ shì Yuènán rén.)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={ex.meaning}
                      onChange={(e) =>
                        setGrammarExamples((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, meaning: e.target.value } : row))
                        )
                      }
                      placeholder="Nghĩa tiếng Việt (VD: Tôi là người Việt Nam.)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-auto flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setGrammarDrawerOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingGrammar}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingGrammar && <Loader2 size={14} className="animate-spin" />}
                  <span>Lưu ngữ pháp</span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* SLIDE-OVER DRAWER 4: Upload Material directly attached to Lesson */}
      <MaterialUploadDrawer
        open={materialUploadOpen}
        token={token}
        isAdmin
        presetPublic
        presetHskLevel={selectedLevel?.levelNumber ?? null}
        presetLessonId={selectedLesson?.id ?? null}
        onClose={() => setMaterialUploadOpen(false)}
        onSaved={(saved) => {
          setAllMaterials((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)])
          showToast('success', `Đã tải lên & gắn giáo trình "${saved.title}" vào bài học`)
        }}
      />
    </div>
  )
}
