import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  CheckCircle2,
  AlertCircle,
  Search,
  Layers,
  Calendar,
  FileCheck,
  HelpCircle,
  FileText,
  X,
  Eye,
  Copy,
  Pencil,
  Send,
  Clock,
  Award,
  Trash2,
  Loader2,
  Headphones,
  BookOpen,
  PenLine,
  Mic,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getMyExercises,
  createExercise,
  updateExercise,
  getExerciseDetail,
  copyExercise,
  type ExerciseItem,
  type ExerciseStatus,
  type CreateExerciseQuestionItem,
} from '../../api/exercise'
import {
  createHsk30ExamFromTemplate,
  deleteHsk30Exam,
  EXAM_DIFFICULTY_OPTIONS,
  getExamDifficultyMeta,
  type ExamDifficultyLevel,
} from '../../api/hsk30'
import { getMyQuestions, type QuestionItem } from '../../api/question'
import { assignExercise } from '../../api/assignment'
import { getTeachingClasses, type ClassItem } from '../../api/classroom'
import { ApiError } from '../../api/auth'
import {
  ExerciseBuilderPanel,
  type SelectedQuestionConfig,
} from '../../components/teacher/ExerciseBuilderPanel'

export const ExerciseManagementPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [exercises, setExercises] = useState<ExerciseItem[]>([])
  const [bankQuestions, setBankQuestions] = useState<QuestionItem[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'READY'>('ALL')
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CUSTOM' | 'HSK30'>('ALL')
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | ExamDifficultyLevel>('ALL')

  // Chế độ tạo bên trong 1 nút "+ Tạo bài tập" duy nhất: Tự chọn từ Ngân hàng câu hỏi hoặc Từ mẫu chuẩn HSK
  const [createMode, setCreateMode] = useState<'BANK' | 'HSK_TEMPLATE'>('BANK')
  const [templateLevel, setTemplateLevel] = useState<number>(1)
  const [templateDifficulty, setTemplateDifficulty] = useState<ExamDifficultyLevel>('STANDARD')
  const [templateIncludeSpeaking, setTemplateIncludeSpeaking] = useState<boolean>(true)
  const [templateTitle, setTemplateTitle] = useState<string>('Đề thi thử HSK 1 - Chuẩn 3.0')
  const [templatePrefillSample, setTemplatePrefillSample] = useState<boolean>(false)
  const [creatingTemplate, setCreatingTemplate] = useState<boolean>(false)
  const [confirmDeleteHskId, setConfirmDeleteHskId] = useState<number | null>(null)
  const [deletingHskId, setDeletingHskId] = useState<number | null>(null)

  // Panel Create & Edit Exercise state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [editingExerciseId, setEditingExerciseId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [submittingAction, setSubmittingAction] = useState<'DRAFT' | 'READY' | null>(null)
  const [selectedConfigs, setSelectedConfigs] = useState<SelectedQuestionConfig[]>([])
  const [formErrors, setFormErrors] = useState<string[]>([])

  // Detail Drawer state (No Modal!)
  const [detailExercise, setDetailExercise] = useState<ExerciseItem | null>(null)

  // Copy Drawer state (No Modal! HTT-05-CN-007)
  const [isCopyDrawerOpen, setIsCopyDrawerOpen] = useState(false)
  const [sourceExerciseToCopy, setSourceExerciseToCopy] = useState<ExerciseItem | null>(null)
  const [newCopyTitle, setNewCopyTitle] = useState('')
  const [copying, setCopying] = useState(false)

  // Assign Drawer state (No Modal! HTT-06-CN-001)
  const [isAssignDrawerOpen, setIsAssignDrawerOpen] = useState(false)
  const [exerciseToAssign, setExerciseToAssign] = useState<ExerciseItem | null>(null)
  const [teachingClasses, setTeachingClasses] = useState<ClassItem[]>([])
  const [loadingClasses, setLoadingClasses] = useState(false)
  const [selectedClassId, setSelectedClassId] = useState<number | ''>('')
  const [assignMode, setAssignMode] = useState<'NOW' | 'SCHEDULED'>('NOW')
  const [scheduledStartTime, setScheduledStartTime] = useState('')
  const [dueTime, setDueTime] = useState('')
  const [assignErrors, setAssignErrors] = useState<string[]>([])
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    if (user) {
      loadExercises()
      loadBankQuestions()
    }
  }, [user])

  const loadExercises = async () => {
    if (!user) return
    setLoading(true)
    setErrorMessage(null)
    try {
      const data = await getMyExercises(user.token)
      setExercises(data)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể tải danh sách bài tập')
      }
    } finally {
      setLoading(false)
    }
  }

  const loadBankQuestions = async () => {
    if (!user) return
    try {
      const data = await getMyQuestions(user.token)
      setBankQuestions(data)
    } catch {
      // silently fail if bank questions fail
    }
  }

  // --- Handlers for Create & Edit Exercise Builder ---
  const handleOpenCreateDrawer = () => {
    setEditingExerciseId(null)
    setTitle('')
    setDescription('')
    setSelectedConfigs([])
    setFormErrors([])
    setErrorMessage(null)
    setDetailExercise(null)
    setIsCopyDrawerOpen(false)
    setIsAssignDrawerOpen(false)
    setIsDrawerOpen(true)
  }

  const handleOpenEditDrawer = (ex: ExerciseItem) => {
    setEditingExerciseId(ex.id)
    setTitle(ex.title)
    setDescription(ex.description || '')
    const configs: SelectedQuestionConfig[] = (ex.questions || []).map((q, idx) => ({
      questionId: q.questionId,
      points: q.points,
      sortOrder: q.sortOrder || idx + 1,
    }))
    setSelectedConfigs(configs)
    setFormErrors([])
    setErrorMessage(null)
    setDetailExercise(null)
    setIsCopyDrawerOpen(false)
    setIsAssignDrawerOpen(false)
    setIsDrawerOpen(true)
  }

  const handleCloseCreateDrawer = () => {
    setIsDrawerOpen(false)
    setEditingExerciseId(null)
    setFormErrors([])
    setSubmittingAction(null)
  }

  const handleToggleSelectQuestion = (questionId: number) => {
    setSelectedConfigs((prev) => {
      const exists = prev.some((c) => c.questionId === questionId)
      if (exists) {
        return prev
          .filter((c) => c.questionId !== questionId)
          .map((c, idx) => ({ ...c, sortOrder: idx + 1 }))
      }
      return [...prev, { questionId, points: 2.0, sortOrder: prev.length + 1 }]
    })
  }

  const handleSelectMultipleQuestions = (questionIds: number[]) => {
    setSelectedConfigs((prev) => {
      const existing = new Set(prev.map((c) => c.questionId))
      const additions: SelectedQuestionConfig[] = []
      for (const id of questionIds) {
        if (!existing.has(id)) {
          existing.add(id)
          additions.push({ questionId: id, points: 2.0, sortOrder: prev.length + additions.length + 1 })
        }
      }
      if (additions.length === 0) return prev
      return [...prev, ...additions].map((c, idx) => ({ ...c, sortOrder: idx + 1 }))
    })
  }

  const handleDeselectMultipleQuestions = (questionIds: number[]) => {
    const removeSet = new Set(questionIds)
    setSelectedConfigs((prev) =>
      prev
        .filter((c) => !removeSet.has(c.questionId))
        .map((c, idx) => ({ ...c, sortOrder: idx + 1 }))
    )
  }

  const handleClearSelectedQuestions = () => {
    setSelectedConfigs([])
  }

  const handlePointChange = (questionId: number, pointStr: string) => {
    const val = parseFloat(pointStr)
    setSelectedConfigs((prev) =>
      prev.map((c) =>
        c.questionId === questionId
          ? { ...c, points: isNaN(val) ? 0 : val }
          : c
      )
    )
  }

  const handleDistributePoints = (targetTotal: number) => {
    setSelectedConfigs((prev) => {
      const count = prev.length
      if (count === 0 || targetTotal <= 0) return prev

      // Tính theo đơn vị 0.1 (hoặc 0.01 nếu số câu lớn) để tổng điểm khớp chính xác không bị sai số dấu phẩy động
      const scale = Math.round(targetTotal * 10) >= count ? 10 : 100
      const totalUnits = Math.round(targetTotal * scale)
      const baseUnits = Math.max(1, Math.floor(totalUnits / count))
      const remainderUnits = totalUnits - baseUnits * count

      return prev.map((c, idx) => {
        const units = idx === count - 1 ? Math.max(1, baseUnits + remainderUnits) : baseUnits
        return { ...c, points: Number((units / scale).toFixed(scale === 10 ? 1 : 2)) }
      })
    })
  }

  const handleMoveOrder = (index: number, direction: 'UP' | 'DOWN') => {
    if (
      (direction === 'UP' && index === 0) ||
      (direction === 'DOWN' && index === selectedConfigs.length - 1)
    ) {
      return
    }

    const next = [...selectedConfigs]
    const targetIndex = direction === 'UP' ? index - 1 : index + 1
    const temp = next[index]
    next[index] = next[targetIndex]
    next[targetIndex] = temp

    setSelectedConfigs(next.map((c, idx) => ({ ...c, sortOrder: idx + 1 })))
  }

  const handleReorderByDrag = (fromIndex: number, toIndex: number) => {
    setSelectedConfigs((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev
      }
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return next.map((c, idx) => ({ ...c, sortOrder: idx + 1 }))
    })
  }

  const handleRemoveFromSelected = (questionId: number) => {
    const next = selectedConfigs
      .filter((c) => c.questionId !== questionId)
      .map((c, idx) => ({ ...c, sortOrder: idx + 1 }))
    setSelectedConfigs(next)
  }

  const validateForm = (targetStatus: ExerciseStatus): string[] => {
    const errors: string[] = []
    if (!title.trim()) {
      errors.push('Tên bài tập không được để trống.')
    }

    if (targetStatus === 'READY' && selectedConfigs.length === 0) {
      errors.push('Vui lòng chọn ít nhất 1 câu hỏi trước khi giao bài.')
    }

    for (let i = 0; i < selectedConfigs.length; i++) {
      const c = selectedConfigs[i]
      if (c.points <= 0) {
        errors.push(`Điểm của câu số ${i + 1} phải lớn hơn 0.`)
      }
    }

    const seen = new Set<number>()
    for (const c of selectedConfigs) {
      if (seen.has(c.questionId)) {
        errors.push('Bài tập không được chứa câu hỏi trùng lặp.')
        break
      }
      seen.add(c.questionId)
    }

    return errors
  }

  const handleSaveExercise = async (targetStatus: ExerciseStatus, openAssignAfterSave: boolean) => {
    if (!user) return

    setErrorMessage(null)
    setSuccessMessage(null)

    const errors = validateForm(targetStatus)
    setFormErrors(errors)
    if (errors.length > 0) return

    setSubmitting(true)
    setSubmittingAction(targetStatus)
    try {
      const questionsPayload: CreateExerciseQuestionItem[] = selectedConfigs.map(
        (c) => ({
          questionId: c.questionId,
          points: c.points,
          sortOrder: c.sortOrder,
        })
      )

      let savedExercise: ExerciseItem
      if (editingExerciseId) {
        savedExercise = await updateExercise(
          editingExerciseId,
          {
            title: title.trim(),
            description: description.trim() ? description.trim() : undefined,
            status: targetStatus,
            questions: questionsPayload,
          },
          user.token
        )
      } else {
        savedExercise = await createExercise(
          {
            title: title.trim(),
            description: description.trim() ? description.trim() : undefined,
            status: targetStatus,
            questions: questionsPayload,
          },
          user.token
        )
      }

      handleCloseCreateDrawer()
      await loadExercises()

      if (openAssignAfterSave) {
        setSuccessMessage(
          `Đã lưu bài tập "${savedExercise.title}" ở trạng thái Sẵn sàng giao. Chọn lớp bên dưới để giao bài ngay.`
        )
        void handleOpenAssignDrawer(savedExercise)
      } else {
        setSuccessMessage(
          editingExerciseId
            ? `Đã lưu bản nháp bài tập "${savedExercise.title}" thành công.`
            : `Đã tạo bản nháp bài tập "${savedExercise.title}" thành công.`
        )
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage(editingExerciseId ? 'Không thể cập nhật bài tập' : 'Không thể tạo bài tập')
      }
    } finally {
      setSubmitting(false)
      setSubmittingAction(null)
    }
  }

  // --- Handlers for Detail Drawer ---
  const handleOpenDetail = async (exerciseId: number) => {
    if (!user) return
    setIsDrawerOpen(false)
    try {
      const item = await getExerciseDetail(exerciseId, user.token)
      setDetailExercise(item)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể lấy chi tiết bài tập')
      }
    }
  }

  // --- Handlers for Copy Exercise Drawer (HTT-05-CN-007) ---
  const handleOpenCopyDrawer = (ex: ExerciseItem) => {
    setIsDrawerOpen(false)
    setDetailExercise(null)
    setSourceExerciseToCopy(ex)
    setNewCopyTitle(`${ex.title} (Bản sao)`)
    setIsCopyDrawerOpen(true)
  }

  const handleCloseCopyDrawer = () => {
    setIsCopyDrawerOpen(false)
    setSourceExerciseToCopy(null)
    setNewCopyTitle('')
  }

  const handleExecuteCopy = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !sourceExerciseToCopy) return
    setCopying(true)
    setErrorMessage(null)
    try {
      const copied = await copyExercise(
        sourceExerciseToCopy.id,
        { newTitle: newCopyTitle },
        user.token
      )
      setSuccessMessage(
        `Đã sao chép thành công bài tập "${copied.title}" (Lưu ở trạng thái Bản nháp).`
      )
      handleCloseCopyDrawer()
      await loadExercises()
      setDetailExercise(copied)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể sao chép bài tập')
      }
    } finally {
      setCopying(false)
    }
  }

  // --- Handlers for Assign Exercise to Classroom Drawer (HTT-06-CN-001) ---
  const getDefaultDueDate = () => {
    const d = new Date()
    d.setDate(d.getDate() + 3)
    d.setHours(23, 59, 0, 0)
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
    return d.toISOString().slice(0, 16)
  }

  const getDefaultStartDate = () => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    d.setHours(8, 0, 0, 0)
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
    return d.toISOString().slice(0, 16)
  }

  const handleOpenAssignDrawer = async (ex: ExerciseItem) => {
    setIsDrawerOpen(false)
    setIsCopyDrawerOpen(false)
    setDetailExercise(null)
    setExerciseToAssign(ex)
    setAssignMode('NOW')
    setScheduledStartTime(getDefaultStartDate())
    setDueTime(getDefaultDueDate())
    setAssignErrors([])
    setIsAssignDrawerOpen(true)

    if (user) {
      setLoadingClasses(true)
      try {
        const classes = await getTeachingClasses(user.token)
        const activeClasses = classes.filter((c) => c.status === 'ACTIVE')
        setTeachingClasses(activeClasses)
        if (activeClasses.length > 0) {
          setSelectedClassId(activeClasses[0].id)
        } else {
          setSelectedClassId('')
        }
      } catch {
        setAssignErrors(['Không thể tải danh sách lớp học của bạn'])
      } finally {
        setLoadingClasses(false)
      }
    }
  }

  const handleCloseAssignDrawer = () => {
    setIsAssignDrawerOpen(false)
    setExerciseToAssign(null)
    setAssignErrors([])
  }

  const handleExecuteAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !exerciseToAssign) return

    const errors: string[] = []
    if (!selectedClassId) {
      errors.push('Vui lòng chọn lớp học để giao bài')
    }
    if (!dueTime) {
      errors.push('Hạn nộp bài không được để trống')
    } else {
      const due = new Date(dueTime)
      const start =
        assignMode === 'SCHEDULED' && scheduledStartTime
          ? new Date(scheduledStartTime)
          : new Date()
      if (due <= start) {
        errors.push('Hạn nộp bài phải sau thời gian bắt đầu / thời điểm giao bài')
      }
    }

    if (errors.length > 0) {
      setAssignErrors(errors)
      return
    }

    setAssigning(true)
    setAssignErrors([])
    try {
      const payload = {
        exerciseId: exerciseToAssign.id,
        classId: Number(selectedClassId),
        startTime:
          assignMode === 'SCHEDULED' && scheduledStartTime
            ? new Date(scheduledStartTime).toISOString()
            : null,
        dueTime: new Date(dueTime).toISOString(),
      }
      const assigned = await assignExercise(payload, user.token)
      setSuccessMessage(
        `Đã giao thành công bài tập "${assigned.title}" cho lớp "${assigned.classTitle}"!`
      )
      handleCloseAssignDrawer()
    } catch (err) {
      if (err instanceof ApiError) {
        setAssignErrors([err.message])
      } else {
        setAssignErrors(['Không thể giao bài tập cho lớp. Vui lòng thử lại sau.'])
      }
    } finally {
      setAssigning(false)
    }
  }

  const handleSelectTemplateLevel = (lvl: number) => {
    setTemplateLevel(lvl)
    setTemplateTitle((prev) => {
      const trimmed = prev.trim()
      if (!trimmed || /^Đề thi thử HSK \d+ - Chuẩn 3\.0$/.test(trimmed)) {
        return `Đề thi thử HSK ${lvl} - Chuẩn 3.0`
      }
      return prev
    })
    if (lvl !== 1) {
      setTemplatePrefillSample(false)
    }
  }

  const handleCreateFromHskTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || creatingTemplate) return
    if (!templateTitle.trim()) {
      setErrorMessage('Vui lòng nhập tên bài tập / đề thi trước khi khởi tạo.')
      return
    }
    setCreatingTemplate(true)
    setErrorMessage(null)
    try {
      const isHsk3Full = templateLevel === 3 && templateIncludeSpeaking
      const timeLimitMinutes = isHsk3Full ? 98 : templateLevel === 3 ? 73 : templateLevel === 2 ? 60 : 40
      const passingScore = templateLevel >= 2 ? 180 : 120
      const created = await createHsk30ExamFromTemplate(
        {
          hskLevel: templateLevel,
          title: templateTitle.trim(),
          timeLimitMinutes,
          passingScore,
          prefillSampleContent: templateLevel === 1 ? templatePrefillSample : false,
          difficultyLevel: templateDifficulty,
          includeSpeaking: templateLevel === 3 ? templateIncludeSpeaking : false,
        },
        user.token
      )
      navigate(`/hsk30/exams/${created.id}/edit`)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể khởi tạo từ mẫu chuẩn HSK')
      }
    } finally {
      setCreatingTemplate(false)
    }
  }

  const handleDeleteHskExam = async (examId: number) => {
    if (!user || deletingHskId) return
    setDeletingHskId(examId)
    setErrorMessage(null)
    try {
      await deleteHsk30Exam(examId, user.token)
      setConfirmDeleteHskId(null)
      setSuccessMessage('Đã xóa đề thi HSK thành công.')
      await loadExercises()
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Không thể xóa đề thi HSK')
      }
    } finally {
      setDeletingHskId(null)
    }
  }

  const filteredExercises = exercises.filter((ex) => {
    const matchSearch = ex.title.toLowerCase().includes(searchTerm.toLowerCase().trim())
    const isHsk30 = ex.hskStandard === 'HSK_3_0'
    const matchType =
      typeFilter === 'ALL' ||
      (typeFilter === 'HSK30' && isHsk30) ||
      (typeFilter === 'CUSTOM' && !isHsk30)
    const matchStatus = statusFilter === 'ALL' || ex.status === statusFilter
    const matchDifficulty =
      difficultyFilter === 'ALL' ||
      (isHsk30 && (ex.difficultyLevel || 'STANDARD') === difficultyFilter)
    return matchSearch && matchType && matchStatus && matchDifficulty
  })

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-5 text-slate-800">
      {/* Compact Top Action Bar (ẩn khi đang mở giao diện soạn bài để tránh cuộn lồng nhau) */}
      {!isDrawerOpen && (
        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
          <button
            onClick={() => navigate('/questions')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium rounded-xl shadow-xs transition text-xs sm:text-sm whitespace-nowrap"
          >
            <HelpCircle className="w-4 h-4 shrink-0 text-indigo-600" />
            <span>Ngân hàng câu hỏi</span>
          </button>

          <button
            onClick={handleOpenCreateDrawer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl shadow-sm transition text-xs sm:text-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tạo bài tập mới</span>
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="space-y-5 sm:space-y-6">
        {/* Banner Alert Messages */}
        {errorMessage && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-3 text-rose-800">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-sm font-medium">{errorMessage}</div>
            <button onClick={() => setErrorMessage(null)} className="text-rose-400 hover:text-rose-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start space-x-3 text-emerald-800">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-sm font-medium">{successMessage}</div>
            <button onClick={() => setSuccessMessage(null)} className="text-emerald-400 hover:text-emerald-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* CREATE & EDIT EXERCISE: 1 luồng tạo thống nhất (Ngân hàng câu hỏi HOẶC Mẫu chuẩn HSK) */}
        {isDrawerOpen && (
          <div className="space-y-4">
            {!editingExerciseId && (
              <div className="bg-white border border-slate-200 rounded-2xl p-1.5 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreateMode('BANK')}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-left transition cursor-pointer ${
                    createMode === 'BANK'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      createMode === 'BANK' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                      Tự chọn từ Ngân hàng câu hỏi
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        createMode === 'BANK' ? 'text-emerald-50' : 'text-slate-500'
                      }`}
                    >
                      Tự chọn câu, chia điểm & đặt tên bài tập / đề kiểm tra
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCreateMode('HSK_TEMPLATE')}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-left transition cursor-pointer ${
                    createMode === 'HSK_TEMPLATE'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      createMode === 'HSK_TEMPLATE'
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-50 text-amber-600'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                      Khởi tạo từ mẫu chuẩn HSK
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        createMode === 'HSK_TEMPLATE' ? 'text-emerald-50' : 'text-slate-500'
                      }`}
                    >
                      Sẵn khung chuẩn HSK 1, HSK 2 &amp; HSK 3 (3.0) · tự do thêm/bớt câu tùy chỉnh
                    </div>
                  </div>
                </button>
              </div>
            )}

            {editingExerciseId || createMode === 'BANK' ? (
              <ExerciseBuilderPanel
                editingExerciseId={editingExerciseId}
                title={title}
                onTitleChange={setTitle}
                description={description}
                onDescriptionChange={setDescription}
                bankQuestions={bankQuestions}
                selectedConfigs={selectedConfigs}
                onToggleSelectQuestion={handleToggleSelectQuestion}
                onSelectMultipleQuestions={handleSelectMultipleQuestions}
                onDeselectMultipleQuestions={handleDeselectMultipleQuestions}
                onClearSelectedQuestions={handleClearSelectedQuestions}
                onPointChange={handlePointChange}
                onDistributePoints={handleDistributePoints}
                onMoveOrder={handleMoveOrder}
                onReorderByDrag={handleReorderByDrag}
                onRemoveFromSelected={handleRemoveFromSelected}
                formErrors={formErrors}
                submitting={submitting}
                submittingAction={submittingAction}
                onClose={handleCloseCreateDrawer}
                onSaveAsDraft={() => void handleSaveExercise('DRAFT', false)}
                onSaveAndAssign={() => void handleSaveExercise('READY', true)}
              />
            ) : (
              <form
                onSubmit={handleCreateFromHskTemplate}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <Award className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        Khởi tạo từ mẫu đề chuẩn HSK 3.0
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Đề tạo ra ở chế độ riêng tư của bạn và chỉ hiển thị cho học sinh khi bạn giao vào lớp. Bạn có thể giữ nguyên khung chuẩn (
                        {templateLevel === 3
                          ? templateIncludeSpeaking
                            ? '85 câu · 4 kỹ năng gồm Bài Nói'
                            : '70 câu · 3 kỹ năng Thi viết'
                          : templateLevel === 2
                            ? '60 câu · 3 kỹ năng'
                            : '40 câu · 2 kỹ năng'}
                        ) hoặc tự do thêm/xóa câu hỏi trong trình biên tập.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseCreateDrawer}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    aria-label="Đóng"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Chọn cấp độ mẫu HSK
                    </label>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3].map((lvl) => {
                        const supported = lvl === 1 || lvl === 2 || lvl === 3
                        return (
                          <button
                            key={lvl}
                            type="button"
                            disabled={!supported}
                            onClick={() => handleSelectTemplateLevel(lvl)}
                            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                              templateLevel === lvl
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : supported
                                  ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer'
                                  : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            HSK {lvl} {!supported && '(Sắp có)'}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Tên bài tập / đề thi <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={templateTitle}
                      onChange={(e) => setTemplateTitle(e.target.value)}
                      placeholder={
                        templateLevel === 3
                          ? 'VD: Kiểm tra giữa kỳ HSK 3 - Lớp K12'
                          : templateLevel === 2
                            ? 'VD: Kiểm tra giữa kỳ HSK 2 - Lớp K12'
                            : 'VD: Kiểm tra giữa kỳ HSK 1 - Lớp K12'
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Mức độ khó của đề thi
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {EXAM_DIFFICULTY_OPTIONS.map((opt) => {
                      const isSelected = templateDifficulty === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTemplateDifficulty(opt.value)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            isSelected
                              ? opt.activeButtonClass
                              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-xs font-extrabold">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />
                            <span>{opt.label}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1 leading-snug">{opt.shortHint}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {templateLevel === 1 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <button
                      type="button"
                      onClick={() => setTemplatePrefillSample(false)}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        !templatePrefillSample
                          ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-slate-900">
                        Khung đề trống sẵn 8 phần / 40 câu (Khuyên dùng)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        Sẵn tiêu đề, hướng dẫn chuẩn HSK 1 và kho 6 ô A–F để bạn tải ảnh, audio, giữ nguyên hoặc thêm/xóa câu tùy ý.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTemplatePrefillSample(true)}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        templatePrefillSample
                          ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-slate-900">
                        Khung đề có sẵn ví dụ gợi ý (40 câu)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        Điền sẵn nội dung minh họa cho cả 8 phần để bạn tham khảo định dạng và chỉnh sửa/thêm câu nâng cao ngay.
                      </p>
                    </button>
                  </div>
                ) : templateLevel === 2 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="p-3.5 rounded-xl border border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400 text-left">
                      <div className="text-xs font-extrabold text-slate-900">
                        Khung đề trống sẵn 10 phần / 60 câu (Chuẩn HSK 2 · 3.0)
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        Kế thừa 8 phần Nghe &amp; Đọc kèm kho 6 ô A–F và bổ sung 2 phần Viết chữ Hán tự chấm (trường Pinyin gợi ý hoàn toàn tùy chọn). Hỗ trợ nhập nhanh bằng Excel &amp; thư mục.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="text-xs font-extrabold text-slate-800">
                        Phân bổ khung chuẩn HSK 2 (60 phút · 300 điểm · Đạt ≥ 180)
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div className="p-2 rounded-lg bg-white border border-slate-200/80">
                          <div className="flex items-center gap-1 font-bold text-sky-700">
                            <Headphones className="w-3.5 h-3.5 shrink-0" />
                            <span>Nghe</span>
                          </div>
                          <div className="text-slate-600 font-semibold mt-0.5">25 câu · 100đ</div>
                        </div>
                        <div className="p-2 rounded-lg bg-white border border-slate-200/80">
                          <div className="flex items-center gap-1 font-bold text-emerald-700">
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            <span>Đọc</span>
                          </div>
                          <div className="text-slate-600 font-semibold mt-0.5">25 câu · 100đ</div>
                        </div>
                        <div className="p-2 rounded-lg bg-white border border-slate-200/80">
                          <div className="flex items-center gap-1 font-bold text-violet-700">
                            <PenLine className="w-3.5 h-3.5 shrink-0" />
                            <span>Viết</span>
                          </div>
                          <div className="text-slate-600 font-semibold mt-0.5">10 câu · 100đ</div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <button
                        type="button"
                        onClick={() => setTemplateIncludeSpeaking(true)}
                        className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                          templateIncludeSpeaking
                            ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-900">
                          HSK 3 Đầy đủ 4 kỹ năng — 85 câu / 98 phút (Khuyên dùng)
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                          Gồm Thi viết 70 câu (300đ · Đạt ≥ 180) + Bài Nói cấp 3 gồm 15 câu (8 nhắc lại, 5 nhìn tranh, 2 trả lời mở · 100đ · Đạt ≥ 60).
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTemplateIncludeSpeaking(false)}
                        className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                          !templateIncludeSpeaking
                            ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-900">
                          HSK 3 Chỉ Thi viết 3 kỹ năng — 70 câu / 73 phút
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                          Phù hợp kiểm tra lớp không dùng micro: Nghe 30 câu + Đọc 30 câu + Viết 10 câu (gồm Đặt câu AI Rubric · 300đ · Đạt ≥ 180).
                        </p>
                      </button>
                    </div>

                    <div className={`grid grid-cols-2 ${templateIncludeSpeaking ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2 text-[11px]`}>
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="flex items-center gap-1 font-bold text-sky-700">
                          <Headphones className="w-3.5 h-3.5 shrink-0" />
                          <span>Nghe</span>
                        </div>
                        <div className="text-slate-600 font-semibold mt-0.5">30 câu · 100đ</div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="flex items-center gap-1 font-bold text-emerald-700">
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>Đọc</span>
                        </div>
                        <div className="text-slate-600 font-semibold mt-0.5">30 câu · 100đ</div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="flex items-center gap-1 font-bold text-violet-700">
                          <PenLine className="w-3.5 h-3.5 shrink-0" />
                          <span>Viết</span>
                        </div>
                        <div className="text-slate-600 font-semibold mt-0.5">10 câu · 100đ</div>
                      </div>
                      {templateIncludeSpeaking && (
                        <div className="p-2 rounded-lg bg-rose-50/60 border border-rose-200/80">
                          <div className="flex items-center gap-1 font-bold text-rose-700">
                            <Mic className="w-3.5 h-3.5 shrink-0" />
                            <span>Nói (口语)</span>
                          </div>
                          <div className="text-slate-600 font-semibold mt-0.5">15 câu · 100đ</div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <span className="text-xs text-slate-500">
                    Mặc định lưu ở <strong>Bản nháp</strong> — chỉ học sinh lớp được giao mới thấy sau khi bạn Xuất bản & Giao bài.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCloseCreateDrawer}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={creatingTemplate}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs disabled:opacity-60 cursor-pointer transition"
                    >
                      {creatingTemplate ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      <span>Khởi tạo & Mở trình biên tập</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}

        {/* COPY EXERCISE PANEL */}
        {isCopyDrawerOpen && sourceExerciseToCopy && (
          <div className="bg-white rounded-3xl border-2 border-indigo-200 shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-purple-600 px-4 py-3.5 sm:px-6 sm:py-4 flex items-start sm:items-center justify-between gap-3 text-white">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 shrink-0 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-bold text-white text-sm">
                  <Copy className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold">Sao chép bài tập</h2>
                  <p className="text-xs text-indigo-100 mt-0.5">
                    Tạo bản sao độc lập ở trạng thái Bản nháp để tái sử dụng cho lớp khác.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseCopyDrawer}
                className="p-1.5 shrink-0 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition"
                title="Đóng sao chép"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteCopy} className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 text-xs text-indigo-900 space-y-2">
                <div className="font-bold flex items-center space-x-2">
                  <span>Bài tập gốc:</span>
                  <span className="text-indigo-700 font-extrabold">{sourceExerciseToCopy.title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-slate-600">
                  <span>
                    Số câu hỏi: <strong className="text-indigo-700">{sourceExerciseToCopy.questionCount}</strong>
                  </span>
                  <span>
                    Tổng điểm: <strong className="text-purple-700">{sourceExerciseToCopy.totalPoints} điểm</strong>
                  </span>
                  <span>
                    Trạng thái gốc: <strong className="text-slate-800">{sourceExerciseToCopy.status === 'READY' ? 'Sẵn sàng giao' : 'Bản nháp'}</strong>
                  </span>
                </div>
                <p className="text-slate-500 text-[11px] italic">
                  * Bản sao sẽ được khởi tạo ở trạng thái <strong>Bản nháp (DRAFT)</strong> và hoàn toàn độc lập với bài gốc. Các bài nộp hay hạn nộp cũ sẽ không bị mang sang bản sao.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Tên bài tập cho bản sao mới <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={newCopyTitle}
                  onChange={(e) => setNewCopyTitle(e.target.value)}
                  placeholder="Nhập tên bài tập mới..."
                  required
                  className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCloseCopyDrawer}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium text-xs transition whitespace-nowrap"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={copying}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm text-xs transition disabled:opacity-50 whitespace-nowrap"
                >
                  {copying ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Đang sao chép...</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Tạo bản sao ngay</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ASSIGN EXERCISE TO CLASS DRAWER (NO MODAL! HTT-06-CN-001) */}
        {isAssignDrawerOpen && exerciseToAssign && (
          <div className="bg-white rounded-3xl border-2 border-emerald-300 shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-cyan-600 px-4 py-3.5 sm:px-6 sm:py-4 flex items-start sm:items-center justify-between gap-3 text-white">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 shrink-0 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-bold text-white text-sm">
                  <Send className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold">
                    Giao bài tập cho lớp học
                  </h2>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    Cố định nội dung đề, câu hỏi và điểm số cho lớp tại thời điểm giao bài.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseAssignDrawer}
                className="p-1.5 shrink-0 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition"
                title="Đóng giao bài"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteAssign} className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {assignErrors.length > 0 && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
                  <div className="flex items-center space-x-2 text-rose-800 font-bold text-sm">
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                    <span>Vui lòng kiểm tra lại:</span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-rose-700 space-y-0.5 pl-1">
                    {assignErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Tóm tắt bài tập */}
              <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900 text-sm">{exerciseToAssign.title}</div>
                  <div className="text-slate-500 mt-0.5">
                    Mã bài #{exerciseToAssign.id} • {exerciseToAssign.questionCount} câu hỏi • Tổng {exerciseToAssign.totalPoints} điểm
                  </div>
                </div>
                <span className="inline-flex items-center space-x-1.5 text-xs font-bold text-emerald-800 bg-white px-3 py-1.5 rounded-xl border border-emerald-200 shadow-2xs self-start sm:self-auto">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Sẵn sàng giao</span>
                </span>
              </div>

              {/* Chọn lớp học */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Chọn lớp học phụ trách <span className="text-rose-500">*</span>
                </label>
                {loadingClasses ? (
                  <div className="py-3 text-center text-xs text-slate-400">Đang tải danh sách lớp học...</div>
                ) : teachingClasses.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                    Bạn chưa có lớp học nào đang hoạt động. Vui lòng tạo lớp học trước khi giao bài!
                  </div>
                ) : (
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(Number(e.target.value))}
                    required
                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold bg-white"
                  >
                    {teachingClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} (Mã: {c.joinCode} - {c.memberCount} học sinh)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Tùy chọn thời gian bắt đầu */}
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Thời gian bắt đầu làm bài <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`flex items-center space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                      assignMode === 'NOW'
                        ? 'border-emerald-500 bg-emerald-50/50 text-emerald-900 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-medium'
                    }`}
                  >
                    <input
                      type="radio"
                      name="assignMode"
                      value="NOW"
                      checked={assignMode === 'NOW'}
                      onChange={() => setAssignMode('NOW')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="text-xs">
                      <div>Giao ngay bây giờ</div>
                      <div className="text-slate-400 font-normal text-[11px]">Học sinh có thể làm bài ngay lập tức</div>
                    </div>
                  </label>

                  <label
                    className={`flex items-center space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                      assignMode === 'SCHEDULED'
                        ? 'border-emerald-500 bg-emerald-50/50 text-emerald-900 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-medium'
                    }`}
                  >
                    <input
                      type="radio"
                      name="assignMode"
                      value="SCHEDULED"
                      checked={assignMode === 'SCHEDULED'}
                      onChange={() => setAssignMode('SCHEDULED')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="text-xs">
                      <div>Hẹn giờ mở bài</div>
                      <div className="text-slate-400 font-normal text-[11px]">Chỉ hiển thị và cho làm từ giờ hẹn</div>
                    </div>
                  </label>
                </div>

                {assignMode === 'SCHEDULED' && (
                  <div className="pt-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Thời điểm mở bài (Giờ & Ngày):
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduledStartTime}
                      onChange={(e) => setScheduledStartTime(e.target.value)}
                      required={assignMode === 'SCHEDULED'}
                      className="w-full sm:w-72 px-4 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                    />
                  </div>
                )}
              </div>

              {/* Hạn nộp bài */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Hạn chót nộp bài (Hạn nộp) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-3">
                  <input
                    type="datetime-local"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    required
                    className="w-full sm:w-72 px-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                  />
                  <span className="text-xs text-slate-400 flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Sau hạn nộp hệ thống sẽ đóng bài và không nhận thêm bài làm</span>
                  </span>
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseAssignDrawer}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium text-xs transition whitespace-nowrap"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={assigning || teachingClasses.length === 0}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm text-xs transition disabled:opacity-50 whitespace-nowrap"
                >
                  {assigning ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Đang giao bài...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Xác nhận giao bài</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* DETAIL SLIDE-OVER DRAWER (NO MODAL!) */}
        {detailExercise && (
          <div className="bg-white rounded-3xl border-2 border-slate-200 shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="bg-slate-900 px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-white">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 shrink-0 rounded-xl bg-white/10 flex items-center justify-center font-bold text-white text-sm">
                  <FileText className="w-5 h-5 text-purple-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold flex flex-wrap items-center gap-2">
                    <span className="break-words">{detailExercise.title}</span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap ${
                        detailExercise.status === 'READY'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {detailExercise.status === 'READY' ? 'Sẵn sàng giao' : 'Bản nháp'}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Mã bài tập: #{detailExercise.id} • Tổng {detailExercise.totalPoints} điểm •{' '}
                    {detailExercise.questionCount} câu hỏi
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {detailExercise.status === 'READY' && (
                  <button
                    type="button"
                    onClick={() => handleOpenAssignDrawer(detailExercise)}
                    className="flex items-center space-x-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg transition shadow-sm whitespace-nowrap"
                    title="Giao bài tập này cho lớp"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Giao bài</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenEditDrawer(detailExercise)}
                  className="flex items-center space-x-1 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 px-3 py-1.5 rounded-lg transition shadow-sm whitespace-nowrap"
                  title="Chỉnh sửa bài tập này"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Sửa</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCopyDrawer(detailExercise)}
                  className="flex items-center space-x-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg transition shadow-sm whitespace-nowrap"
                  title="Sao chép bài tập này"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao chép bài này</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailExercise(null)}
                  className="p-1.5 ml-auto text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              {detailExercise.description && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                  <span className="font-bold text-slate-900">Mô tả: </span>
                  <span>{detailExercise.description}</span>
                </div>
              )}

              <div className="space-y-3">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                  Danh sách câu hỏi trong bài:
                </span>
                {detailExercise.questions && detailExercise.questions.length > 0 ? (
                  <div className="space-y-2">
                    {detailExercise.questions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                          <span className="w-6 h-6 shrink-0 rounded-md bg-purple-100 text-purple-800 font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 break-words">{q.content}</div>
                            <span className="text-slate-400 text-[11px]">Dạng: {q.type}</span>
                          </div>
                        </div>
                        <span className="shrink-0 font-extrabold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg whitespace-nowrap">
                          {q.points} điểm
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 italic">Bài tập chưa có câu hỏi nào.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Filter, Search Bar and Exercises Grid List (ẩn khi đang mở builder để không tạo 2 vùng cuộn lồng nhau) */}
        {!isDrawerOpen && (
          <>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm bài tập theo tên..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl text-xs font-medium gap-1">
              <button
                type="button"
                onClick={() => setTypeFilter('ALL')}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                  typeFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Tất cả loại
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('CUSTOM')}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                  typeFilter === 'CUSTOM'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Bài tập tự do
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('HSK30')}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                  typeFilter === 'HSK30'
                    ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Đề chuẩn HSK
              </button>
            </div>

            <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl text-xs font-medium gap-1">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Mọi trạng thái
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('DRAFT')}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'DRAFT'
                    ? 'bg-white text-amber-700 shadow-sm font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Bản nháp
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('READY')}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'READY'
                    ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sẵn sàng giao
              </button>
            </div>

            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as 'ALL' | ExamDifficultyLevel)}
              aria-label="Lọc theo mức độ khó đề HSK"
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="ALL">Tất cả mức độ</option>
              {EXAM_DIFFICULTY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <span className="inline-flex items-center gap-1.5 font-medium text-xs text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl whitespace-nowrap">
              <Layers className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{filteredExercises.length} mục</span>
            </span>
          </div>
        </div>

        {/* Exercises Grid List */}
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium">Đang tải danh sách bài tập...</p>
          </div>
        ) : filteredExercises.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-12 text-center max-w-lg mx-auto shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-purple-50 flex items-center justify-center text-purple-600 mx-auto mb-4">
              <FileCheck className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-800 mb-1">
              {searchTerm ? 'Không tìm thấy bài tập phù hợp' : 'Chưa có bài tập nào'}
            </h3>
            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              {searchTerm
                ? 'Thử tìm với từ khóa khác hoặc chuyển sang bộ lọc Tất cả.'
                : 'Bạn chưa tạo bài tập nào. Hãy đóng gói các câu hỏi từ ngân hàng thành bài tập hoàn chỉnh ngay!'}
            </p>
            {!searchTerm && (
              <button
                onClick={handleOpenCreateDrawer}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-xl shadow-sm transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Tạo bài tập đầu tiên</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredExercises.map((ex) => {
              const isHsk30 = ex.hskStandard === 'HSK_3_0'
              const diffMeta = isHsk30 ? getExamDifficultyMeta(ex.difficultyLevel) : null
              return (
              <div
                key={ex.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isHsk30 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                          <Award className="w-3 h-3 shrink-0" />
                          <span>HSK {ex.hskLevel || 1} · 3.0</span>
                        </span>
                      )}
                      {diffMeta && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${diffMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${diffMeta.dotClass}`} />
                          <span>{diffMeta.label}</span>
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
                          ex.status === 'READY'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        <span>{ex.status === 'READY' ? 'Sẵn sàng giao' : 'Bản nháp'}</span>
                      </span>
                    </div>

                    <span className="text-xs text-slate-400 flex items-center space-x-1 shrink-0">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{new Date(ex.createdAt).toLocaleDateString('vi-VN')}</span>
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug break-words">
                    {ex.title}
                  </h3>

                  {ex.description && (
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {ex.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs">
                    <span className="text-slate-600 font-medium whitespace-nowrap">
                      {ex.questionCount} câu hỏi
                    </span>
                    <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {ex.totalPoints} điểm
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {ex.status === 'READY' && (
                      <button
                        type="button"
                        onClick={() => handleOpenAssignDrawer(ex)}
                        className="flex items-center space-x-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer"
                        title="Giao bài cho lớp"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Giao lớp</span>
                      </button>
                    )}

                    {isHsk30 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => navigate(`/hsk30/exams/${ex.id}/edit`)}
                          className="flex items-center space-x-1 text-xs font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer"
                          title="Chỉnh sửa trong Studio HSK 3.0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/hsk30/exams/${ex.id}`)}
                          className="flex items-center space-x-1 text-xs font-bold text-sky-700 hover:text-sky-800 bg-sky-50 hover:bg-sky-100 px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer"
                          title="Xem cấu trúc & thi thử"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem</span>
                        </button>
                        {confirmDeleteHskId === ex.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingHskId === ex.id}
                              onClick={() => void handleDeleteHskExam(ex.id)}
                              className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                            >
                              {deletingHskId === ex.id ? '...' : 'Xóa'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteHskId(null)}
                              className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteHskId(ex.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Xóa đề HSK"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEditDrawer(ex)}
                          className="flex items-center space-x-1 text-xs font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer"
                          title="Chỉnh sửa bài tập"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenCopyDrawer(ex)}
                          className="flex items-center space-x-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer"
                          title="Sao chép bài tập"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenDetail(ex.id)}
                          className="flex items-center space-x-1 text-xs font-bold text-purple-600 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              )
            })}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  )
}
