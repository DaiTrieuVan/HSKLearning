import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Award,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Mic,
  PenLine,
  Play,
  Plus,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getHsk30ExamDetail,
  isEssayWritingFormatCode,
  isPictureWritingFormatCode,
  isSentenceInsertFormatCode,
  isSentenceWritingFormatCode,
  isSpeakingAudioFormatCode,
  isSpeakingFormatCode,
  isWritingFormatCode,
  updateHsk30Exam,
  EXAM_DIFFICULTY_OPTIONS,
  type ExamDifficultyLevel,
  type Hsk30ExamDetail,
  type Hsk30ExamStatus,
  type Hsk30PartItem,
  type Hsk30QuestionItem,
  type Hsk30SharedOptionItem,
} from '../../api/hsk30'
import { uploadQuestionMedia } from '../../api/question'
import { AudioPlayer } from '../../components/learning/AudioPlayer'
import {
  Hsk30BulkImportDrawer,
  type AppliedBulkImportData,
} from '../../components/teacher/Hsk30BulkImportDrawer'

const FORMAT_LABELS: Record<string, string> = {
  LISTEN_IMAGE_3: 'Nghe · Chọn 1 trong 3 tranh',
  LISTEN_MCQ_3: 'Nghe câu hỏi · Chọn câu đáp A/B/C',
  LISTEN_MCQ_4: 'Nghe hội thoại · Chọn 1/4 đáp án A–D',
  LISTEN_IMAGE_MATCH: 'Nghe hội thoại · Ghép 6 tranh A–F',
  LISTEN_COMPREHENSION: 'Nghe đoạn ngắn · Chọn đáp án',
  READ_IMAGE_MATCH: 'Đọc · Ghép câu với 6 tranh A–F',
  READ_QA_MATCH: 'Đọc · Ghép câu hỏi & đáp án A–F',
  READ_WORD_BANK: 'Đọc · Chọn từ điền chỗ trống A–F',
  READ_COMPREHENSION: 'Đọc đoạn ngắn · Chọn đáp án',
  READ_SENTENCE_INSERT: 'Đọc · Chọn câu điền vào đoạn văn A–D',
  WRITE_HANZI_FILL: 'Viết · Điền chữ Hán vào chỗ trống',
  WRITE_HANZI_CONTEXT: 'Viết · Chữ Hán theo Pinyin & ngữ cảnh',
  WRITE_SENTENCE_MAKE: 'Viết · Đặt câu hoàn chỉnh với từ cho sẵn',
  WRITE_PICTURE_SENTENCE: 'Viết · Nhìn tranh dùng từ cho sẵn đặt câu',
  WRITE_SHORT_ESSAY: 'Viết · Đoạn văn tối thiểu 80 chữ Hán',
  SPEAK_REPEAT: 'Nói P1 · Nghe & nhắc lại nguyên văn',
  SPEAK_RETELL: 'Nói P1 · Nghe đoạn ngắn & kể lại nội dung',
  SPEAK_PICTURE_DESC: 'Nói P2 · Nhìn tranh mô tả',
  SPEAK_OPEN_RESPONSE: 'Nói P3 · Trả lời câu hỏi mở',
}

function splitWritingAnswers(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(/[|｜;；]/)) {
    const trimmed = part.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      result.push(trimmed)
    }
  }
  return result
}

function hydrateExamForEditor(data: Hsk30ExamDetail): Hsk30ExamDetail {
  return {
    ...data,
    sections: data.sections.map((sec) => ({
      ...sec,
      parts: sec.parts.map((part) => {
        if (!isWritingFormatCode(part.formatCode) && !isSpeakingFormatCode(part.formatCode)) return part
        const isSpeaking = isSpeakingFormatCode(part.formatCode)
        return {
          ...part,
          questions: part.questions.map((q) => {
            const joined =
              q.acceptedAnswers && q.acceptedAnswers.length > 0
                ? q.acceptedAnswers.join(' | ')
                : q.correctText || ''
            return {
              ...q,
              correctText: joined,
              acceptedAnswers: splitWritingAnswers(joined),
              aiFlexibleGrading: isSpeaking ? undefined : q.aiFlexibleGrading !== false,
            }
          }),
        }
      }),
    })),
  }
}

function isQuestionComplete(part: Hsk30PartItem, q: Hsk30QuestionItem): boolean {
  if (isSpeakingFormatCode(part.formatCode)) {
    const refs = splitWritingAnswers(q.correctText || (q.acceptedAnswers || []).join('|'))
    if (isSpeakingAudioFormatCode(part.formatCode)) {
      return (Boolean(q.audioUrl?.trim()) || Boolean(q.content?.trim())) && (refs.length > 0 || Boolean(q.content?.trim()))
    }
    if (part.formatCode === 'SPEAK_PICTURE_DESC') {
      return Boolean(q.imageUrl?.trim()) && refs.length > 0
    }
    return (Boolean(q.content?.trim()) || Boolean(q.audioUrl?.trim())) && refs.length > 0
  }

  if (isWritingFormatCode(part.formatCode)) {
    const answers = splitWritingAnswers(q.correctText || (q.acceptedAnswers || []).join('|'))
    if (isPictureWritingFormatCode(part.formatCode) && !q.imageUrl?.trim()) {
      return false
    }
    return Boolean(q.content?.trim()) && answers.length > 0
  }

  if (!q.correctKey || !q.correctKey.trim()) return false
  const hasContentOrAudio = Boolean(q.content?.trim() || q.audioUrl?.trim())

  if (part.formatCode === 'LISTEN_IMAGE_3') {
    const hasOptionImage = q.options.some((o) => Boolean(o.imageUrl?.trim()))
    return hasContentOrAudio || hasOptionImage
  }

  if (
    part.formatCode === 'LISTEN_MCQ_3' ||
    part.formatCode === 'LISTEN_MCQ_4' ||
    part.formatCode === 'LISTEN_COMPREHENSION' ||
    part.formatCode === 'READ_COMPREHENSION' ||
    part.formatCode === 'READ_SENTENCE_INSERT'
  ) {
    const allOptsFilled =
      q.options.length >= 2 && q.options.every((o) => Boolean(o.content?.trim()))
    return hasContentOrAudio && allOptsFilled
  }

  return hasContentOrAudio
}

export const Hsk30ExamEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const examId = id ? parseInt(id, 10) : 0
  const { user } = useAuth()
  const navigate = useNavigate()

  const [exam, setExam] = useState<Hsk30ExamDetail | null>(null)
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [savingTarget, setSavingTarget] = useState<Hsk30ExamStatus | null>(null)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [showBulkImport, setShowBulkImport] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

  useEffect(() => {
    if (!user || !examId) return
    setIsLoading(true)
    setError(null)
    getHsk30ExamDetail(examId, user.token)
      .then((data) => {
        setExam(hydrateExamForEditor(data))
        const firstGroupId = data.sections?.[0]?.parts?.[0]?.groupId ?? null
        setActiveGroupId(firstGroupId)
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Không thể tải dữ liệu đề thi'
        setError(msg)
      })
      .finally(() => setIsLoading(false))
  }, [examId, user])

  const flatParts = useMemo(() => {
    if (!exam) return []
    const list: Array<{ sectionName: string; part: Hsk30PartItem }> = []
    for (const sec of exam.sections) {
      for (const p of sec.parts) {
        list.push({ sectionName: sec.name, part: p })
      }
    }
    return list
  }, [exam])

  const activePartIndex = useMemo(
    () => flatParts.findIndex((item) => item.part.groupId === activeGroupId),
    [flatParts, activeGroupId]
  )

  const activeEntry = activePartIndex >= 0 ? flatParts[activePartIndex] : flatParts[0] || null
  const activePart = activeEntry?.part || null

  // Thống kê mức độ hoàn thiện toàn đề
  const completionStats = useMemo(() => {
    let completed = 0
    let total = 0
    let totalPoints = 0
    let missingAudio = 0
    for (const { part } of flatParts) {
      for (const q of part.questions) {
        total++
        totalPoints += Number(q.points) || 0
        if (isQuestionComplete(part, q)) completed++
        if (part.formatCode.startsWith('LISTEN') && !q.audioUrl?.trim()) {
          missingAudio++
        }
      }
    }
    return { completed, total, totalPoints, missingAudio }
  }, [flatParts])

  // Helpers cập nhật state immutable
  const updateExamField = <K extends keyof Hsk30ExamDetail>(key: K, value: Hsk30ExamDetail[K]) => {
    setExam((prev) => (prev ? { ...prev, [key]: value } : prev))
    setHasUnsavedChanges(true)
  }

  const updatePart = (groupId: number, updater: (part: Hsk30PartItem) => Hsk30PartItem) => {
    setExam((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        sections: prev.sections.map((sec) => ({
          ...sec,
          parts: sec.parts.map((p) => (p.groupId === groupId ? updater(p) : p)),
        })),
      }
    })
    setHasUnsavedChanges(true)
  }

  const updateQuestion = (
    groupId: number,
    questionId: number,
    updater: (q: Hsk30QuestionItem) => Hsk30QuestionItem
  ) => {
    updatePart(groupId, (part) => ({
      ...part,
      questions: part.questions.map((q) => (q.questionId === questionId ? updater(q) : q)),
    }))
  }

  const updateSharedOption = (
    groupId: number,
    slotIndex: number,
    updater: (opt: Hsk30SharedOptionItem) => Hsk30SharedOptionItem
  ) => {
    updatePart(groupId, (part) => {
      const current: Hsk30SharedOptionItem[] = part.sharedOptions && part.sharedOptions.length > 0
        ? [...part.sharedOptions]
        : ['A', 'B', 'C', 'D', 'E', 'F'].map((key): Hsk30SharedOptionItem => ({ key }))
      current[slotIndex] = updater(current[slotIndex])
      return { ...part, sharedOptions: current }
    })
  }

  // Renumber questions 1..N sequentially after adding/removing questions
  const renumberExam = (next: Hsk30ExamDetail): Hsk30ExamDetail => {
    let running = 1
    let totalPts = 0
    const nextSections = next.sections.map((sec) => ({
      ...sec,
      parts: sec.parts.map((part) => ({
        ...part,
        questions: part.questions.map((q) => {
          totalPts += Number(q.points) || 0
          return { ...q, questionNumber: running++ }
        }),
      })),
    }))
    return {
      ...next,
      totalQuestions: running - 1,
      totalPoints: Math.round(totalPts * 100) / 100,
      sections: nextSections,
    }
  }

  const handleAddQuestionToPart = (groupId: number, formatCode: string) => {
    const tempId = -Math.floor(Date.now() + Math.random() * 1000)
    const isWriting = isWritingFormatCode(formatCode)
    const isSpeaking = isSpeakingFormatCode(formatCode)
    const needsMcqOptions =
      formatCode === 'LISTEN_IMAGE_3' ||
      formatCode === 'LISTEN_MCQ_3' ||
      formatCode === 'LISTEN_MCQ_4' ||
      formatCode === 'LISTEN_COMPREHENSION' ||
      formatCode === 'READ_COMPREHENSION' ||
      formatCode === 'READ_SENTENCE_INSERT'

    setExam((prev) => {
      if (!prev) return prev
      const useFourOptions =
        formatCode === 'LISTEN_MCQ_4' ||
        formatCode === 'READ_SENTENCE_INSERT' ||
        (prev.hskLevel >= 4 &&
          (formatCode === 'LISTEN_COMPREHENSION' || formatCode === 'READ_COMPREHENSION'))
      const optionLabels = useFourOptions ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C']
      const defaultOptions = needsMcqOptions
        ? optionLabels.map((label, idx) => ({
            id: tempId - (idx + 1),
            label,
            content: formatCode === 'LISTEN_IMAGE_3' ? label : '',
            imageUrl: undefined,
          }))
        : []

      const fallbackPoints =
        formatCode === 'SPEAK_REPEAT'
          ? 5
          : formatCode === 'SPEAK_RETELL'
            ? 20
            : formatCode === 'SPEAK_PICTURE_DESC'
              ? prev.hskLevel === 4
                ? 20
                : 6
              : formatCode === 'SPEAK_OPEN_RESPONSE'
                ? prev.hskLevel === 4
                  ? 20
                  : 15
                : formatCode === 'WRITE_SHORT_ESSAY'
                  ? 50
                  : isWriting
                    ? 10
                    : prev.hskLevel === 4
                      ? 3.13
                      : prev.hskLevel === 3
                        ? 3.33
                        : prev.hskLevel === 2
                          ? 4
                          : 5
      const defaultPrep =
        formatCode === 'SPEAK_RETELL'
          ? 15
          : formatCode === 'SPEAK_PICTURE_DESC'
            ? prev.hskLevel === 4
              ? 60
              : 10
            : formatCode === 'SPEAK_OPEN_RESPONSE'
              ? prev.hskLevel === 4
                ? 60
                : 30
              : 0
      const defaultSpeak =
        formatCode === 'SPEAK_RETELL'
          ? 60
          : formatCode === 'SPEAK_PICTURE_DESC'
            ? prev.hskLevel === 4
              ? 120
              : 15
            : formatCode === 'SPEAK_OPEN_RESPONSE'
              ? prev.hskLevel === 4
                ? 120
                : 90
              : 10
      const updated: Hsk30ExamDetail = {
        ...prev,
        sections: prev.sections.map((sec) => ({
          ...sec,
          parts: sec.parts.map((part) => {
            if (part.groupId !== groupId) return part
            const inheritedPoints =
              part.questions.length > 0
                ? Number(part.questions[part.questions.length - 1].points) || fallbackPoints
                : fallbackPoints
            return {
              ...part,
              questions: [
                ...part.questions,
                {
                  questionId: tempId,
                  questionNumber: part.questions.length + 1,
                  content: '',
                  audioUrl: undefined,
                  imageUrl: undefined,
                  pinyin: undefined,
                  prepSeconds: isSpeaking ? defaultPrep : undefined,
                  speakSeconds: isSpeaking ? defaultSpeak : undefined,
                  minChars: isEssayWritingFormatCode(formatCode) ? 80 : undefined,
                  points: inheritedPoints,
                  options: defaultOptions,
                  correctKey: isWriting || isSpeaking ? undefined : '',
                  correctText: isWriting || isSpeaking ? '' : undefined,
                  acceptedAnswers: isWriting || isSpeaking ? [] : undefined,
                  aiFlexibleGrading: isWriting ? true : undefined,
                  explanation: '',
                },
              ],
            }
          }),
        })),
      }
      return renumberExam(updated)
    })
    setHasUnsavedChanges(true)
  }

  const handleRemoveQuestionFromPart = (groupId: number, questionId: number) => {
    setExam((prev) => {
      if (!prev) return prev
      const updated: Hsk30ExamDetail = {
        ...prev,
        sections: prev.sections.map((sec) => ({
          ...sec,
          parts: sec.parts.map((part) =>
            part.groupId === groupId
              ? {
                  ...part,
                  questions: part.questions.filter((q) => q.questionId !== questionId),
                }
              : part
          ),
        })),
      }
      return renumberExam(updated)
    })
    setHasUnsavedChanges(true)
  }

  // Áp dụng dữ liệu nhập nhanh (Thư mục ảnh/audio + Excel) vào state của Studio
  const handleApplyBulkImport = (imported: AppliedBulkImportData) => {
    const excelQByNum = new Map<number, NonNullable<AppliedBulkImportData['excelPreview']>['questions'][number]>()
    imported.excelPreview?.questions.forEach((row) => excelQByNum.set(row.questionNumber, row))

    const excelPoolByFormat = imported.excelPreview?.sharedPools || {}
    const keepIfFilled = <T,>(current: T | null | undefined, incoming: T | null | undefined): T | undefined => {
      if (incoming === null || incoming === undefined || (typeof incoming === 'string' && !incoming.trim())) {
        return current ?? undefined
      }
      if (imported.onlyFillEmpty && current !== null && current !== undefined) {
        if (typeof current !== 'string' || current.trim().length > 0) {
          return current
        }
      }
      return incoming
    }

    let updatedCount = 0

    setExam((prev) => {
      if (!prev) return prev
      const nextSections = prev.sections.map((sec) => ({
        ...sec,
        parts: sec.parts.map((part) => {
          // 1. Merge Shared Pool (A-F) cho các phần kho chung (hỗ trợ cả khóa formatCode#partNumber của HSK 3 và formatCode của HSK 1/2)
          let nextShared = part.sharedOptions
          const indexedPoolKey = `${part.formatCode}#${part.partNumber}`
          const matchedExcelRows = excelPoolByFormat[indexedPoolKey] || excelPoolByFormat[part.formatCode] || []
          const hasPoolExcel = matchedExcelRows.length > 0
          const hasPoolMedia = Object.keys(imported.sharedPoolImageByFormatAndKey).some(
            (k) => k.startsWith(`${indexedPoolKey}:`) || k.startsWith(`${part.formatCode}:`)
          )
          if (hasPoolExcel || hasPoolMedia) {
            const existingMap = new Map<string, Hsk30SharedOptionItem>()
            ;(part.sharedOptions || []).forEach((s) => existingMap.set(s.key.toUpperCase(), { ...s }))
            const excelMap = new Map(matchedExcelRows.map((r) => [r.key.toUpperCase(), r]))

            nextShared = (['A', 'B', 'C', 'D', 'E', 'F'] as const).map((k) => {
              const curr: Hsk30SharedOptionItem = existingMap.get(k) || { key: k }
              const exRow = excelMap.get(k)
              const uploadedImg =
                imported.sharedPoolImageByFormatAndKey[`${indexedPoolKey}:${k}`] ??
                imported.sharedPoolImageByFormatAndKey[`${part.formatCode}:${k}`]
              if (exRow || uploadedImg) updatedCount++
              const isImagePool =
                part.formatCode === 'LISTEN_IMAGE_MATCH' || part.formatCode === 'READ_IMAGE_MATCH'
              return {
                key: k,
                text: isImagePool ? curr.text : keepIfFilled(curr.text, exRow?.content),
                description: isImagePool ? keepIfFilled(curr.description, exRow?.content) : curr.description,
                pinyin: keepIfFilled(curr.pinyin, exRow?.pinyin),
                imageUrl: keepIfFilled(curr.imageUrl, uploadedImg),
              }
            })
          }

          // 2. Merge từng câu hỏi theo questionNumber
          const nextQuestions = part.questions.map((q) => {
            const qNum = q.questionNumber
            const exRow = excelQByNum.get(qNum)
            const uploadedAudio = imported.audioByQuestionNumber[qNum]
            const uploadedQuestionImg = imported.questionImageByNumber?.[qNum]
            const optImgA = imported.optionImageByQuestionAndLabel[`${qNum}:A`]
            const optImgB = imported.optionImageByQuestionAndLabel[`${qNum}:B`]
            const optImgC = imported.optionImageByQuestionAndLabel[`${qNum}:C`]

            if (!exRow && !uploadedAudio && !uploadedQuestionImg && !optImgA && !optImgB && !optImgC) {
              return q
            }
            updatedCount++

            const nextOptions = q.options.map((opt) => {
              const lbl = opt.label.toUpperCase()
              const incomingText =
                lbl === 'A'
                  ? exRow?.optionA
                  : lbl === 'B'
                    ? exRow?.optionB
                    : lbl === 'C'
                      ? exRow?.optionC
                      : lbl === 'D'
                        ? exRow?.optionD
                        : undefined
              const incomingImg = lbl === 'A' ? optImgA : lbl === 'B' ? optImgB : lbl === 'C' ? optImgC : undefined
              return {
                ...opt,
                content: keepIfFilled(opt.content, incomingText) ?? opt.content,
                imageUrl: keepIfFilled(opt.imageUrl, incomingImg),
              }
            })

            const isWritingPart = isWritingFormatCode(part.formatCode)
            const isSpeakingPart = isSpeakingFormatCode(part.formatCode)
            const nextCorrectText =
              isWritingPart || isSpeakingPart
                ? keepIfFilled(q.correctText, exRow?.correctText ?? exRow?.correctKey)
                : q.correctText

            return {
              ...q,
              content: keepIfFilled(q.content, exRow?.content) ?? q.content,
              pinyin: keepIfFilled(q.pinyin, exRow?.pinyin),
              audioUrl: keepIfFilled(q.audioUrl, uploadedAudio),
              imageUrl: keepIfFilled(q.imageUrl, uploadedQuestionImg),
              correctKey: isWritingPart || isSpeakingPart ? q.correctKey : keepIfFilled(q.correctKey, exRow?.correctKey),
              correctText: nextCorrectText,
              acceptedAnswers: isWritingPart || isSpeakingPart ? splitWritingAnswers(nextCorrectText) : q.acceptedAnswers,
              explanation: keepIfFilled(q.explanation, exRow?.explanation),
              points: exRow?.points && exRow.points > 0 ? exRow.points : q.points,
              options: nextOptions,
            }
          })

          return {
            ...part,
            sharedOptions: nextShared,
            questions: nextQuestions,
          }
        }),
      }))

      return renumberExam({ ...prev, sections: nextSections })
    })

    setHasUnsavedChanges(true)
    setSuccessMessage(
      `Đã nhập nhanh tự động vào ${updatedCount} mục câu hỏi/kho tranh! Hãy kiểm tra lại rồi bấm Lưu nháp hoặc Xuất bản đề thi.`
    )
  }

  // Upload ảnh / audio dùng lại API /api/questions/upload-media
  const handleMediaUpload = async (
    file: File | undefined,
    uploadId: string,
    onSuccessUrl: (url: string) => void
  ) => {
    if (!file || !user) return
    setUploadingKey(uploadId)
    setError(null)
    try {
      const url = await uploadQuestionMedia(file, user.token)
      onSuccessUrl(url)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể tải tệp lên máy chủ'
      setError(msg)
    } finally {
      setUploadingKey(null)
    }
  }

  // Lưu nháp hoặc Xuất bản
  const handleSave = async (targetStatus: Hsk30ExamStatus) => {
    if (!user || !exam || isSaving) return
    if (!exam.title.trim()) {
      setError('Tên đề thi không được để trống.')
      return
    }

    setIsSaving(true)
    setSavingTarget(targetStatus)
    setError(null)
    setSuccessMessage(null)

    try {
      const partsPayload = flatParts.map(({ part }) => {
        const isWritingPart = isWritingFormatCode(part.formatCode)
        const isSpeakingPart = isSpeakingFormatCode(part.formatCode)
        const fallbackPts =
          part.formatCode === 'SPEAK_REPEAT'
            ? 5
            : part.formatCode === 'SPEAK_RETELL'
              ? 20
              : part.formatCode === 'SPEAK_PICTURE_DESC'
                ? exam.hskLevel === 4
                  ? 20
                  : 6
                : part.formatCode === 'SPEAK_OPEN_RESPONSE'
                  ? exam.hskLevel === 4
                    ? 20
                    : 15
                  : part.formatCode === 'WRITE_SHORT_ESSAY'
                    ? 50
                    : isWritingPart
                      ? 10
                      : exam.hskLevel === 4
                        ? 3.13
                        : exam.hskLevel === 3
                          ? 3.33
                          : exam.hskLevel === 2
                            ? 4
                            : 5
        return {
          groupId: part.groupId,
          title: part.title,
          instruction: part.instruction,
          sharedOptions: part.sharedOptions ?? null,
          passage: part.passage ?? null,
          questions: part.questions.map((q) => {
            const parsedTextAnswers = isWritingPart || isSpeakingPart ? splitWritingAnswers(q.correctText) : []
            return {
              questionId: q.questionId > 0 ? q.questionId : null,
              content: q.content ?? '',
              pinyin: q.pinyin ?? null,
              audioUrl: isWritingPart ? null : q.audioUrl ?? null,
              imageUrl: isSpeakingPart || isPictureWritingFormatCode(part.formatCode) ? q.imageUrl ?? null : null,
              prepSeconds: isSpeakingPart ? (q.prepSeconds ?? null) : null,
              speakSeconds: isSpeakingPart ? (q.speakSeconds ?? null) : null,
              minChars: isEssayWritingFormatCode(part.formatCode) ? (q.minChars ?? 80) : null,
              correctKey: isWritingPart || isSpeakingPart ? null : q.correctKey ?? null,
              correctText: isWritingPart || isSpeakingPart ? (q.correctText?.trim() || null) : null,
              acceptedAnswers: isWritingPart || isSpeakingPart ? parsedTextAnswers : null,
              aiFlexibleGrading: isWritingPart ? q.aiFlexibleGrading !== false : null,
              explanation: q.explanation ?? null,
              points: Number(q.points) > 0 ? Number(q.points) : fallbackPts,
              options: isWritingPart || isSpeakingPart
                ? []
                : q.options.map((opt) => ({
                    id: opt.id > 0 ? opt.id : undefined,
                    label: opt.label,
                    content: opt.content ?? '',
                    imageUrl: opt.imageUrl ?? null,
                  })),
            }
          }),
        }
      })

      const updated = await updateHsk30Exam(
        exam.id,
        {
          title: exam.title.trim(),
          description: exam.description?.trim() || null,
          timeLimitMinutes:
            Number(exam.timeLimitMinutes) || (exam.hskLevel === 3 ? 73 : exam.hskLevel === 2 ? 60 : 40),
          passingScore: Number(exam.passingScore) || (exam.hskLevel >= 2 ? 180 : 120),
          status: targetStatus,
          difficultyLevel: exam.difficultyLevel || 'STANDARD',
          parts: partsPayload,
        },
        user.token
      )

      setExam(hydrateExamForEditor(updated))
      setHasUnsavedChanges(false)
      const isAdminUser = Boolean(user.roles?.includes('ADMIN'))
      setSuccessMessage(
        targetStatus === 'READY'
          ? isAdminUser
            ? 'Đã xuất bản đề thi chung toàn hệ thống! Tất cả học sinh đã có thể vào thi thử ngay.'
            : 'Đã xuất bản đề thi thành công! Bạn có thể quay lại Bài tập & Đề thi để bấm Giao lớp cho học sinh.'
          : 'Đã lưu bản nháp đề thi. Bạn có thể tiếp tục bổ sung ảnh, audio hoặc thêm/bớt câu hỏi bất cứ lúc nào.'
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu đề thi'
      setError(msg)
    } finally {
      setIsSaving(false)
      setSavingTarget(null)
    }
  }

  if (isLoading) {
    return (
      <div className="w-full max-w-7xl mx-auto py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-sm font-medium">Đang mở Trình biên tập đề thi HSK...</p>
      </div>
    )
  }

  if (!exam) {
    return (
      <div className="w-full max-w-xl mx-auto py-16 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800">Không tìm thấy đề thi</h2>
        <p className="text-sm text-slate-500">{error || 'Đề thi không tồn tại hoặc bạn không có quyền truy cập.'}</p>
        <button
          type="button"
          onClick={() => navigate('/hsk30/exams')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách đề</span>
        </button>
      </div>
    )
  }

  // Phát hiện trùng khóa A–F trong cùng 1 phần ghép cặp
  const keyUsageCount: Record<string, number> = {}
  if (
    activePart &&
    (activePart.formatCode === 'LISTEN_IMAGE_MATCH' ||
      activePart.formatCode === 'READ_IMAGE_MATCH' ||
      activePart.formatCode === 'READ_QA_MATCH' ||
      activePart.formatCode === 'READ_WORD_BANK')
  ) {
    for (const q of activePart.questions) {
      if (q.correctKey) {
        keyUsageCount[q.correctKey] = (keyUsageCount[q.correctKey] || 0) + 1
      }
    }
  }

  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden lg:h-[calc(100vh-56px)] lg:min-h-[580px]">
      {/* 1. HEADER BAR: Tên đề, thời gian, điểm đạt, trạng thái */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
          <button
            type="button"
            onClick={() => navigate(user?.roles?.includes('ADMIN') ? '/hsk30/exams' : '/exercises')}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition cursor-pointer shrink-0"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-emerald-100 text-emerald-800 shrink-0">
                HSK {exam.hskLevel} · 3.0
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                  exam.status === 'READY'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {exam.status === 'READY' ? 'Đã xuất bản' : 'Bản nháp'}
              </span>
              {hasUnsavedChanges && (
                <span className="text-[11px] font-semibold text-amber-600 hidden sm:inline">
                  &bull; Chưa lưu
                </span>
              )}
            </div>
            <input
              type="text"
              value={exam.title}
              onChange={(e) => updateExamField('title', e.target.value)}
              placeholder="Nhập tên đề thi HSK..."
              className="w-full mt-1 px-2.5 py-1 rounded-lg border border-transparent hover:border-slate-300 focus:border-emerald-500 focus:bg-white bg-transparent text-sm sm:text-base font-extrabold text-slate-900 outline-none transition"
            />
          </div>
        </div>

        {/* Thời gian, Điểm đạt & Nút Nhập nhanh */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowBulkImport(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Nhập nhanh (Thư mục / Excel)</span>
          </button>

          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600"
            title="Mức độ khó của đề thi"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={exam.difficultyLevel || 'STANDARD'}
              onChange={(e) =>
                updateExamField('difficultyLevel', e.target.value as ExamDifficultyLevel)
              }
              aria-label="Mức độ khó của đề thi"
              className="font-bold text-slate-800 bg-transparent outline-none cursor-pointer"
            >
              {EXAM_DIFFICULTY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="number"
              min={5}
              max={240}
              value={exam.timeLimitMinutes}
              onChange={(e) => updateExamField('timeLimitMinutes', Number(e.target.value))}
              className="w-12 text-center font-bold text-slate-900 outline-none"
            />
            <span>phút</span>
          </label>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600">
            <Award className="w-3.5 h-3.5 text-amber-500" />
            <span>Đạt ≥</span>
            <input
              type="number"
              min={0}
              step={5}
              value={exam.passingScore}
              onChange={(e) => updateExamField('passingScore', Number(e.target.value))}
              className="w-14 text-center font-bold text-slate-900 outline-none"
            />
          </label>
        </div>
      </div>

      {/* Thông báo lỗi / thành công inline */}
      {(error || successMessage) && (
        <div className="px-4 py-2 border-b border-slate-200 shrink-0">
          {error && (
            <div className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span className="break-words">{error}</span>
              </div>
              <button type="button" onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {successMessage && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span className="break-words">{successMessage}</span>
              </div>
              <button type="button" onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. MAIN 2-COLUMN WORKSPACE: Trái = Cây 8 phần | Phải = Biên tập phần đang chọn */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        {/* CỘT TRÁI: Điều hướng 2 kỹ năng -> 8 phần nhỏ */}
        <aside className="overflow-y-auto p-3 space-y-4 bg-slate-50/50">
          {exam.sections.map((sec) => {
            const isListening = sec.name.includes('Nghe') || sec.name.includes('听力')
            const isSpeaking =
              sec.name.includes('Nói') ||
              sec.name.includes('口语') ||
              sec.parts.some((p) => isSpeakingFormatCode(p.formatCode))
            const isWriting =
              sec.name.includes('Viết') ||
              sec.name.includes('书写') ||
              sec.parts.some((p) => isWritingFormatCode(p.formatCode))
            return (
              <div key={sec.sectionId} className="space-y-1.5">
                <div className="px-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-600">
                  {isListening ? (
                    <Headphones className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  ) : isSpeaking ? (
                    <Mic className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  ) : isWriting ? (
                    <PenLine className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  ) : (
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span className="truncate">{sec.name}</span>
                </div>

                <div className="space-y-1">
                  {sec.parts.map((part) => {
                    const isActive = part.groupId === activePart?.groupId
                    const doneCount = part.questions.filter((q) => isQuestionComplete(part, q)).length
                    const allDone = doneCount === part.questions.length && part.questions.length > 0

                    return (
                      <button
                        key={part.groupId}
                        type="button"
                        onClick={() => setActiveGroupId(part.groupId)}
                        className={`w-full text-left px-3 py-2 rounded-xl border transition cursor-pointer flex items-start justify-between gap-2 ${
                          isActive
                            ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300 shadow-2xs'
                            : 'bg-white border-slate-200/80 hover:border-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-bold truncate ${
                              isActive ? 'text-emerald-900' : 'text-slate-800'
                            }`}
                          >
                            {part.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {FORMAT_LABELS[part.formatCode] || part.formatCode}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                            allDone
                              ? 'bg-emerald-100 text-emerald-700'
                              : doneCount > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {doneCount}/{part.questions.length}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </aside>

        {/* CỘT PHẢI: Biên tập chi tiết Phần đang chọn (cuộn độc lập) */}
        <div className="overflow-y-auto p-4 sm:p-5 space-y-5 bg-white">
          {activePart && (
            <>
              {/* Tiêu đề & Hướng dẫn Phần */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-600 text-white">
                      {activePart.title}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {FORMAT_LABELS[activePart.formatCode] || activePart.formatCode}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {activePart.questions.length} câu hỏi
                  </span>
                </div>

                <input
                  type="text"
                  value={activePart.instruction || ''}
                  onChange={(e) =>
                    updatePart(activePart.groupId, (p) => ({ ...p, instruction: e.target.value }))
                  }
                  placeholder="Hướng dẫn làm bài cho phần này..."
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 font-medium"
                />
              </div>

              {/* NGÂN HÀNG 6 ẢNH DÙNG CHUNG A-F (Nghe Phần 3 & Đọc Phần 1) */}
              {(activePart.formatCode === 'LISTEN_IMAGE_MATCH' ||
                activePart.formatCode === 'READ_IMAGE_MATCH') && (
                <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-900">
                      <ImageIcon className="w-4 h-4 text-amber-600" />
                      <span>Kho 6 tranh dùng chung (A–F) cho 5 câu hỏi bên dưới</span>
                    </div>
                    <span className="text-[11px] text-amber-700 font-medium">Gồm 5 tranh đúng + 1 tranh gây nhiễu</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {(activePart.sharedOptions && activePart.sharedOptions.length > 0
                      ? activePart.sharedOptions
                      : ['A', 'B', 'C', 'D', 'E', 'F'].map((key): Hsk30SharedOptionItem => ({ key }))
                    ).map((slot, sIdx) => {
                      const uploadId = `shared-img-${activePart.groupId}-${slot.key}`
                      const isUploading = uploadingKey === uploadId
                      return (
                        <div
                          key={slot.key}
                          className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-black">
                              Tranh {slot.key}
                            </span>

                            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer transition">
                              {isUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{isUploading ? 'Đang tải...' : 'Tải ảnh'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  e.target.value = ''
                                  void handleMediaUpload(f, uploadId, (url) =>
                                    updateSharedOption(activePart.groupId, sIdx, (o) => ({
                                      ...o,
                                      imageUrl: url,
                                    }))
                                  )
                                }}
                              />
                            </label>
                          </div>

                          {slot.imageUrl ? (
                            <div className="relative group w-full aspect-[4/3] max-h-40 rounded-lg border border-slate-200 bg-slate-50 p-1.5 flex items-center justify-center overflow-hidden">
                              <img
                                src={slot.imageUrl}
                                alt={`Tranh ${slot.key}`}
                                className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateSharedOption(activePart.groupId, sIdx, (o) => ({
                                    ...o,
                                    imageUrl: '',
                                  }))
                                }
                                className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 cursor-pointer"
                                title="Xóa ảnh"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="w-full aspect-[4/3] max-h-40 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[11px] text-slate-400">
                              <ImageIcon className="w-5 h-5 mb-1 text-slate-300" />
                              <span>Chưa có ảnh {slot.key}</span>
                            </div>
                          )}

                          <input
                            type="text"
                            value={slot.imageUrl || ''}
                            onChange={(e) =>
                              updateSharedOption(activePart.groupId, sIdx, (o) => ({
                                ...o,
                                imageUrl: e.target.value,
                              }))
                            }
                            placeholder="Hoặc dán URL ảnh..."
                            className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                          <input
                            type="text"
                            value={slot.description || ''}
                            onChange={(e) =>
                              updateSharedOption(activePart.groupId, sIdx, (o) => ({
                                ...o,
                                description: e.target.value,
                              }))
                            }
                            placeholder="Ghi chú ngắn (tùy chọn)..."
                            className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* KHO 6 CÂU ĐÁP / TỪ VỰNG DÙNG CHUNG A-F (Đọc Phần 2 & Đọc Phần 3) */}
              {(activePart.formatCode === 'READ_QA_MATCH' ||
                activePart.formatCode === 'READ_WORD_BANK') && (
                <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-amber-900">
                      {activePart.formatCode === 'READ_QA_MATCH'
                        ? 'Kho 6 câu trả lời dùng chung (A–F)'
                        : 'Kho 6 từ vựng điền chỗ trống (A–F)'}
                    </span>
                    <span className="text-[11px] text-amber-700 font-medium">5 đáp án đúng + 1 lựa chọn dư</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {(activePart.sharedOptions && activePart.sharedOptions.length > 0
                      ? activePart.sharedOptions
                      : ['A', 'B', 'C', 'D', 'E', 'F'].map((key): Hsk30SharedOptionItem => ({ key }))
                    ).map((slot, sIdx) => (
                      <div
                        key={slot.key}
                        className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-start gap-2.5"
                      >
                        <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                          {slot.key}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <input
                            type="text"
                            value={slot.text || ''}
                            onChange={(e) =>
                              updateSharedOption(activePart.groupId, sIdx, (o) => ({
                                ...o,
                                text: e.target.value,
                              }))
                            }
                            placeholder={
                              activePart.formatCode === 'READ_QA_MATCH'
                                ? `Nhập câu trả lời ${slot.key} (chữ Hán)...`
                                : `Nhập từ vựng ${slot.key} (chữ Hán)...`
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                          <input
                            type="text"
                            value={slot.pinyin || ''}
                            onChange={(e) =>
                              updateSharedOption(activePart.groupId, sIdx, (o) => ({
                                ...o,
                                pinyin: e.target.value,
                              }))
                            }
                            placeholder="Pinyin (tùy chọn)..."
                            className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-600"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ĐOẠN VĂN CHUNG TÙY CHỌN CHO ĐỌC HIỂU / CHỌN CÂU ĐIỀN ĐOẠN */}
              {(activePart.formatCode === 'READ_COMPREHENSION' ||
                isSentenceInsertFormatCode(activePart.formatCode)) && (
                <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-emerald-900">
                      Đoạn văn dùng chung (tùy chọn)
                    </label>
                    <span className="text-[11px] text-emerald-700">
                      {isSentenceInsertFormatCode(activePart.formatCode)
                        ? 'Nhập đoạn văn có các chỗ trống 【58】, 【59】... (hoặc để trống nếu nhập đoạn riêng cho từng câu)'
                        : 'Để trống nếu mỗi câu có đoạn văn đọc riêng'}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={activePart.passage || ''}
                    onChange={(e) =>
                      updatePart(activePart.groupId, (p) => ({ ...p, passage: e.target.value }))
                    }
                    placeholder="Nhập đoạn văn dùng chung cho nhóm câu hỏi này (hoặc bỏ trống)..."
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-emerald-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              {/* HƯỚNG DẪN ĐỊNH DẠNG PHẦN VIẾT */}
              {isWritingFormatCode(activePart.formatCode) && (
                <div className="p-3.5 rounded-2xl border border-violet-200 bg-violet-50/50 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-violet-900">
                    <PenLine className="w-4 h-4 text-violet-600 shrink-0" />
                    <span>
                      {isEssayWritingFormatCode(activePart.formatCode)
                        ? 'Định dạng Viết đoạn văn ngắn HSK 4 (Tối thiểu 80 chữ Hán · AI Rubric 4 tiêu chí)'
                        : isPictureWritingFormatCode(activePart.formatCode)
                          ? 'Định dạng Nhìn tranh, dùng từ cho sẵn đặt câu HSK 4 (AI chấm điểm thành phần)'
                          : isSentenceWritingFormatCode(activePart.formatCode)
                            ? 'Định dạng Đặt câu với từ cho sẵn (AI chấm điểm thành phần)'
                            : activePart.formatCode === 'WRITE_HANZI_CONTEXT'
                              ? 'Định dạng Viết theo Pinyin & ngữ cảnh (Tự chấm + AI ngữ cảnh)'
                              : 'Định dạng Điền chữ Hán vào chỗ trống'}
                    </span>
                  </div>
                  <p className="text-[11px] text-violet-800/90 leading-relaxed m-0">
                    {isEssayWritingFormatCode(activePart.formatCode)
                      ? 'Nhập chủ đề bài viết vào ô nội dung, đặt số chữ Hán tối thiểu (mặc định 80 chữ) và nhập bài mẫu / dàn ý chấm để AI đánh giá 4 tiêu chí (Đúng đề, Ngữ pháp, Từ vựng, Độ dài).'
                      : isPictureWritingFormatCode(activePart.formatCode)
                        ? 'Tải 1 ảnh tranh đề bài, nhập từ cho sẵn vào ô nội dung (VD: 坚持) và nhập 1–2 câu mẫu mô tả bức tranh vào ô tham khảo để AI đối chiếu cả từ khóa lẫn bối cảnh tranh.'
                        : isSentenceWritingFormatCode(activePart.formatCode)
                          ? 'Nhập từ hoặc cặp cấu trúc cho sẵn (VD: 决定, 虽然……但是……) vào ô nội dung và câu mẫu tham khảo vào ô bên dưới.'
                          : activePart.formatCode === 'WRITE_HANZI_CONTEXT'
                            ? 'Nhập câu chữ Hán có chỗ trống （　　　） và đáp án chữ Hán đúng. Trường Pinyin là tùy chọn.'
                            : 'Nhập câu chữ Hán có chỗ trống （　　　） hoặc Pinyin gợi ý (VD: （dǎ）车) và đáp án chữ Hán đúng. Nhiều đáp án ngăn cách bằng dấu |.'}
                  </p>
                </div>
              )}

              {isSpeakingFormatCode(activePart.formatCode) && (
                <div className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50/50 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-rose-900">
                    <Mic className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      {activePart.formatCode === 'SPEAK_REPEAT'
                        ? 'Bài Nói P1 · Nghe và nhắc lại nguyên văn (Chấm phát âm & độ khớp câu)'
                        : activePart.formatCode === 'SPEAK_RETELL'
                          ? 'Bài Nói P1 (HSK 4) · Nghe đoạn ngắn và kể lại nội dung (35% Âm học + 65% Ý chính AI Rubric)'
                          : activePart.formatCode === 'SPEAK_PICTURE_DESC'
                            ? 'Bài Nói P2 · Nhìn tranh mô tả (40% Âm học + 60% Nội dung AI Rubric)'
                            : 'Bài Nói P3 · Trả lời câu hỏi mở (35% Âm học + 65% Nội dung & Mạch lạc AI Rubric)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-800/90 leading-relaxed m-0">
                    {activePart.formatCode === 'SPEAK_REPEAT'
                      ? 'Tải audio câu mẫu và nhập câu chữ Hán chuẩn ở ô bên dưới để hệ thống đối chiếu phát âm. Khi thí sinh vào phòng thi, hệ thống sẽ tự ẩn kịch bản chữ Hán nếu câu đã có file audio.'
                      : activePart.formatCode === 'SPEAK_RETELL'
                        ? 'Tải audio đoạn nói ngắn (~40 giây) và nhập văn bản gốc đoạn nghe vào ô tham khảo để AI chấm mức độ kể lại đủ ý chính. Khi thí sinh làm bài, kịch bản sẽ tự động ẩn.'
                        : activePart.formatCode === 'SPEAK_PICTURE_DESC'
                          ? 'Tải 1 ảnh đề bài và nhập mô tả cảnh tranh / các ý chính vào ô tham khảo để AI chấm chính xác nội dung thí sinh mô tả.'
                          : 'Nhập câu hỏi mở (có thể kèm Pinyin hoặc audio đọc câu hỏi) và gợi ý dàn ý / câu mẫu để AI đánh giá trọng tâm, ngữ pháp và độ mạch lạc.'}
                  </p>
                </div>
              )}

              {/* DANH SÁCH CÂU HỎI CỦA PHẦN ĐANG CHỌN */}
              <div className="space-y-4">
                {activePart.questions.map((q) => {
                  const done = isQuestionComplete(activePart, q)
                  const isListeningPart = activePart.formatCode.startsWith('LISTEN')
                  const isWritingPart = isWritingFormatCode(activePart.formatCode)
                  const isSpeakingPart = isSpeakingFormatCode(activePart.formatCode)
                  const isPictureQuestionPart =
                    activePart.formatCode === 'SPEAK_PICTURE_DESC' ||
                    isPictureWritingFormatCode(activePart.formatCode)
                  const showAudioUploader =
                    isListeningPart ||
                    activePart.formatCode === 'SPEAK_REPEAT' ||
                    activePart.formatCode === 'SPEAK_RETELL' ||
                    activePart.formatCode === 'SPEAK_OPEN_RESPONSE'
                  const audioUploadId = `audio-${q.questionId}`
                  const isAudioUploading = uploadingKey === audioUploadId
                  const qImgUploadId = `qimg-${q.questionId}`
                  const isQImgUploading = uploadingKey === qImgUploadId
                  const parsedWritingAnswers = isWritingPart ? splitWritingAnswers(q.correctText) : []

                  return (
                    <div
                      key={q.questionId}
                      className={`p-4 rounded-2xl border space-y-3 transition ${
                        done
                          ? 'bg-white border-slate-200'
                          : 'bg-amber-50/20 border-amber-200/80'
                      }`}
                    >
                      {/* Header câu hỏi */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-extrabold">
                            Câu {q.questionNumber}
                          </span>
                          {done ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Đã hoàn thiện
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-amber-700">
                              Cần điền nội dung / đáp án đúng
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>Điểm:</span>
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={q.points}
                            onChange={(e) =>
                              updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                ...item,
                                points: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-14 px-2 py-1 text-xs font-bold text-center rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveQuestionFromPart(activePart.groupId, q.questionId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Xóa câu hỏi này khỏi phần"
                            aria-label="Xóa câu hỏi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Khu vực tải Audio (Nghe & Nói P1/P3) */}
                      {showAudioUploader && (
                        <div className="p-3 rounded-xl bg-sky-50/60 border border-sky-200/80 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Volume2 className="w-4 h-4 text-sky-600 shrink-0" />
                            <span className="text-xs font-bold text-sky-900">Audio Câu {q.questionNumber}:</span>

                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer transition">
                              {isAudioUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{isAudioUploading ? 'Đang tải audio...' : 'Tải file Audio'}</span>
                              <input
                                type="file"
                                accept="audio/*"
                                className="hidden"
                                disabled={isAudioUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  e.target.value = ''
                                  void handleMediaUpload(f, audioUploadId, (url) =>
                                    updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                      ...item,
                                      audioUrl: url,
                                    }))
                                  )
                                }}
                              />
                            </label>

                            <input
                              type="text"
                              value={q.audioUrl || ''}
                              onChange={(e) =>
                                updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                  ...item,
                                  audioUrl: e.target.value,
                                }))
                              }
                              placeholder="Hoặc dán đường dẫn audio (.mp3, .wav, .ogg)..."
                              className="flex-1 min-w-[180px] px-2.5 py-1 text-xs rounded-lg border border-sky-200 bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                            />
                          </div>

                          {q.audioUrl && (
                            <AudioPlayer
                              variant="light"
                              src={q.audioUrl}
                              title={`Nghe thử Câu ${q.questionNumber}`}
                            />
                          )}
                        </div>
                      )}

                      {/* Khu vực tải Ảnh đề bài (Nói P2 Nhìn tranh & Viết P1 Nhìn tranh đặt câu) */}
                      {isPictureQuestionPart && (
                        <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200/80 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ImageIcon className="w-4 h-4 text-rose-600 shrink-0" />
                              <span className="text-xs font-bold text-rose-900">
                                Ảnh đề bài Câu {q.questionNumber} <span className="text-rose-500">*</span>
                              </span>
                            </div>
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer transition">
                              {isQImgUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{isQImgUploading ? 'Đang tải ảnh...' : q.imageUrl ? 'Đổi ảnh' : 'Tải ảnh đề'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isQImgUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  e.target.value = ''
                                  void handleMediaUpload(f, qImgUploadId, (url) =>
                                    updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                      ...item,
                                      imageUrl: url,
                                    }))
                                  )
                                }}
                              />
                            </label>
                          </div>
                          {q.imageUrl ? (
                            <div className="relative rounded-xl border border-rose-200 bg-white p-2 flex items-center justify-center max-h-56 overflow-hidden">
                              <img
                                src={q.imageUrl}
                                alt={`Ảnh đề Câu ${q.questionNumber}`}
                                className="max-h-52 w-auto object-contain rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                    ...item,
                                    imageUrl: undefined,
                                  }))
                                }
                                className="absolute top-2 right-2 p-1 rounded-lg bg-white/90 hover:bg-rose-100 text-slate-600 hover:text-rose-700 border border-slate-200 cursor-pointer"
                                title="Gỡ ảnh"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={q.imageUrl || ''}
                              onChange={(e) =>
                                updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                  ...item,
                                  imageUrl: e.target.value,
                                }))
                              }
                              placeholder="Hoặc dán đường dẫn ảnh đề bài (.jpg, .png, .webp)..."
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-rose-200 bg-white focus:outline-none focus:ring-1 focus:ring-rose-500"
                            />
                          )}
                        </div>
                      )}

                      {/* Nội dung câu hỏi & Pinyin (hỗ trợ Enter xuống dòng cho hội thoại 男/女/问) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-[11px] font-bold text-slate-600">
                              {isListeningPart
                                ? 'Nội dung băng nghe / Câu hỏi (nhấn Enter để xuống dòng)'
                                : isSentenceWritingFormatCode(activePart.formatCode)
                                ? 'Từ / cấu trúc cho sẵn để đặt câu'
                                : isWritingPart
                                ? 'Câu chữ Hán có chỗ trống'
                                : activePart.formatCode === 'READ_WORD_BANK'
                                ? 'Câu có chỗ trống (dùng ______ cho chỗ trống)'
                                : 'Nội dung câu (chữ Hán · hỗ trợ xuống dòng)'}
                            </label>
                            {isWritingPart && !isSentenceWritingFormatCode(activePart.formatCode) && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                    ...item,
                                    content: `${item.content || ''}（　　　）`,
                                  }))
                                }
                                className="px-2 py-0.5 rounded-md bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 text-[10px] font-bold cursor-pointer transition whitespace-nowrap"
                              >
                                + Chèn （　　　）
                              </button>
                            )}
                          </div>
                          <textarea
                            rows={
                              activePart.formatCode === 'LISTEN_COMPREHENSION' ||
                              activePart.formatCode === 'LISTEN_IMAGE_MATCH' ||
                              activePart.formatCode === 'READ_COMPREHENSION'
                                ? 3
                                : 2
                            }
                            value={q.content || ''}
                            onChange={(e) =>
                              updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                ...item,
                                content: e.target.value,
                              }))
                            }
                            placeholder={
                              isListeningPart
                                ? 'VD:\n男：王小姐，你每天几点起床？\n女：我每天早上六点起床。\n问：王小姐每天几点起床？'
                                : isSentenceWritingFormatCode(activePart.formatCode)
                                ? 'VD: 决定 (hoặc cấu trúc: 虽然……但是……)'
                                : activePart.formatCode === 'WRITE_HANZI_CONTEXT'
                                ? 'VD: 你想喝（　　　）还是喝咖啡？'
                                : isWritingPart
                                ? 'VD: 咱们一会儿（dǎ）车回家吧。'
                                : activePart.formatCode === 'READ_WORD_BANK'
                                ? 'VD: 今天认识你，我非常______。'
                                : `Nhập nội dung câu ${q.questionNumber}...`
                            }
                            className="w-full px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y leading-relaxed"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-[11px] font-bold text-slate-600">
                              {isSentenceWritingFormatCode(activePart.formatCode)
                                ? 'Pinyin từ cho sẵn (tùy chọn · có thể bỏ trống)'
                                : isWritingPart
                                ? 'Pinyin đi kèm (tùy chọn · có thể bỏ trống)'
                                : 'Pinyin (tùy chọn · hỗ trợ xuống dòng)'}
                            </label>
                            {isWritingPart && !isSentenceWritingFormatCode(activePart.formatCode) && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                    ...item,
                                    pinyin: `${item.pinyin || ''}( ______ )`,
                                  }))
                                }
                                className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[10px] font-bold cursor-pointer transition whitespace-nowrap"
                              >
                                + Chèn ( ______ )
                              </button>
                            )}
                          </div>
                          <textarea
                            rows={
                              activePart.formatCode === 'LISTEN_COMPREHENSION' ||
                              activePart.formatCode === 'LISTEN_IMAGE_MATCH' ||
                              activePart.formatCode === 'READ_COMPREHENSION'
                                ? 3
                                : 2
                            }
                            value={q.pinyin || ''}
                            onChange={(e) =>
                              updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                ...item,
                                pinyin: e.target.value,
                              }))
                            }
                            placeholder={
                              isSentenceWritingFormatCode(activePart.formatCode)
                                ? 'VD: juédìng (có thể bỏ trống)'
                                : activePart.formatCode === 'WRITE_HANZI_CONTEXT'
                                ? 'VD: Nǐ xiǎng hē ( ______ ) háishi hē kāfēi? (bỏ trống nếu không cần)'
                                : isWritingPart
                                ? 'Có thể bỏ trống, hoặc nhập dòng Pinyin gợi ý...'
                                : 'VD:\nNán: Nǐ hǎo!\nNǚ: Nǐ hǎo!'
                            }
                            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-600 resize-y leading-relaxed"
                          />
                        </div>
                      </div>

                      {/* DẠNG 4: PHẦN VIẾT — ĐÁP ÁN CHỮ HÁN / CÂU MẪU THAM KHẢO */}
                      {isWritingPart && (
                        <div className="p-3 rounded-xl bg-violet-50/50 border border-violet-200/80 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[11px] font-extrabold text-violet-900">
                              {isEssayWritingFormatCode(activePart.formatCode)
                                ? 'Bài mẫu / dàn ý tham khảo cho AI chấm luận'
                                : isSentenceWritingFormatCode(activePart.formatCode)
                                  ? 'Câu mẫu tham khảo (cho AI chấm điểm thành phần)'
                                  : 'Đáp án chữ Hán đúng'}{' '}
                              <span className="text-rose-500">*</span>
                            </label>
                            {isEssayWritingFormatCode(activePart.formatCode) ? (
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-violet-900 bg-white px-2.5 py-0.5 rounded-lg border border-violet-200">
                                <span>Tối thiểu:</span>
                                <input
                                  type="number"
                                  min={20}
                                  max={400}
                                  value={q.minChars ?? 80}
                                  onChange={(e) =>
                                    updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                      ...item,
                                      minChars: Math.max(20, Number(e.target.value) || 80),
                                    }))
                                  }
                                  className="w-12 text-center font-extrabold text-violet-800 outline-none"
                                />
                                <span>chữ Hán</span>
                              </label>
                            ) : (
                              <span className="text-[11px] text-violet-700">
                                {isSentenceWritingFormatCode(activePart.formatCode)
                                  ? 'Nhiều câu mẫu ngăn cách bằng dấu | (thí sinh tự do đặt câu khác đúng ngữ pháp)'
                                  : (
                                    <>
                                      Nhiều đáp án hợp lệ ngăn cách bằng dấu <code className="px-1 rounded bg-white border border-violet-200 font-bold">|</code> (VD: 茶|绿茶)
                                    </>
                                  )}
                              </span>
                            )}
                          </div>
                          {isEssayWritingFormatCode(activePart.formatCode) ? (
                            <textarea
                              rows={4}
                              lang="zh-Hans"
                              value={q.correctText || ''}
                              onChange={(e) => {
                                const rawVal = e.target.value
                                updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                  ...item,
                                  correctText: rawVal,
                                  acceptedAnswers: splitWritingAnswers(rawVal),
                                }))
                              }}
                              placeholder="Nhập bài văn mẫu (~80–120 chữ Hán) hoặc dàn ý các ý chính để AI chấm điểm thành phần..."
                              className="w-full px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-violet-200 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-900 resize-y leading-relaxed"
                            />
                          ) : (
                            <input
                              type="text"
                              lang="zh-Hans"
                              value={q.correctText || ''}
                              onChange={(e) => {
                                const rawVal = e.target.value
                                updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                  ...item,
                                  correctText: rawVal,
                                  acceptedAnswers: splitWritingAnswers(rawVal),
                                }))
                              }}
                              placeholder={
                                isSentenceWritingFormatCode(activePart.formatCode)
                                  ? 'VD: 我决定明天去北京旅游。'
                                  : 'VD: 茶 (hoặc nhiều đáp án: 茶|绿茶)'
                              }
                              className="w-full px-3 py-2 text-sm sm:text-base font-bold rounded-xl border border-violet-200 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-900"
                            />
                          )}
                          {parsedWritingAnswers.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="text-slate-500 font-semibold">Chấp nhận tự chấm:</span>
                              {parsedWritingAnswers.map((ans) => (
                                <span
                                  key={ans}
                                  className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold border border-emerald-200"
                                >
                                  {ans}
                                </span>
                              ))}
                              <span className="text-slate-400">
                                (tự bỏ khoảng trắng &amp; dấu câu thừa)
                              </span>
                            </div>
                          )}

                          {/* Tùy chọn AI chấm linh hoạt ngữ cảnh (mặc định BẬT, tự giữ nguyên khi import Excel) */}
                          <div className="pt-2 border-t border-violet-200/70 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                  ...item,
                                  aiFlexibleGrading: item.aiFlexibleGrading === false,
                                }))
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                                q.aiFlexibleGrading !== false
                                  ? 'bg-violet-600 text-white border-violet-600 shadow-2xs'
                                  : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                              }`}
                            >
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {q.aiFlexibleGrading !== false
                                  ? 'AI chấm linh hoạt ngữ cảnh: Bật'
                                  : 'Chỉ chấm khớp chính xác đáp án mẫu'}
                              </span>
                            </button>
                            <span className="text-[11px] text-slate-500">
                              {isSentenceWritingFormatCode(activePart.formatCode)
                                ? q.aiFlexibleGrading !== false
                                  ? 'AI tự chấm điểm thành phần (0–10đ) theo từ cho sẵn, ngữ pháp và độ tự nhiên kèm nhận xét tiếng Việt.'
                                  : 'Bỏ qua AI — chỉ tính điểm khi khớp chính xác câu mẫu ở trên.'
                                : q.aiFlexibleGrading !== false
                                  ? 'Nếu học sinh điền từ khác nhưng vẫn hợp ngữ cảnh (VD: 水, 牛奶), AI sẽ đánh giá & ghi nhận xét.'
                                  : 'Bỏ qua AI — chỉ tính điểm khi khớp chính xác danh sách đáp án ở trên.'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* DẠNG 5: BÀI NÓI — CÂU MẪU / MÔ TẢ TRANH & THỜI GIAN CHUẨN BỊ / NÓI */}
                      {isSpeakingPart && (
                        <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200/80 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[11px] font-extrabold text-rose-900">
                              {activePart.formatCode === 'SPEAK_REPEAT'
                                ? 'Câu chữ Hán chuẩn để chấm nhắc lại'
                                : activePart.formatCode === 'SPEAK_PICTURE_DESC'
                                  ? 'Mô tả nội dung tranh & câu mẫu tham khảo cho AI'
                                  : 'Gợi ý dàn ý / câu trả lời mẫu cho AI Rubric'}{' '}
                              <span className="text-rose-500">*</span>
                            </label>
                            <div className="flex items-center gap-2 text-[11px] text-slate-600">
                              <label className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-rose-200">
                                <span>Chuẩn bị:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={120}
                                  value={q.prepSeconds ?? (activePart.formatCode === 'SPEAK_OPEN_RESPONSE' ? 30 : activePart.formatCode === 'SPEAK_PICTURE_DESC' ? 10 : 0)}
                                  onChange={(e) =>
                                    updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                      ...item,
                                      prepSeconds: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className="w-10 text-center font-bold text-slate-900 outline-none"
                                />
                                <span>s</span>
                              </label>
                              <label className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-rose-200">
                                <span>Trả lời:</span>
                                <input
                                  type="number"
                                  min={5}
                                  max={180}
                                  value={q.speakSeconds ?? (activePart.formatCode === 'SPEAK_RETELL' ? 60 : activePart.formatCode === 'SPEAK_OPEN_RESPONSE' ? 90 : activePart.formatCode === 'SPEAK_PICTURE_DESC' ? 15 : 10)}
                                  onChange={(e) =>
                                    updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                      ...item,
                                      speakSeconds: Math.max(5, Number(e.target.value) || 10),
                                    }))
                                  }
                                  className="w-10 text-center font-bold text-slate-900 outline-none"
                                />
                                <span>s</span>
                              </label>
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            lang="zh-Hans"
                            value={q.correctText || ''}
                            onChange={(e) => {
                              const rawVal = e.target.value
                              updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                ...item,
                                correctText: rawVal,
                                acceptedAnswers: splitWritingAnswers(rawVal),
                              }))
                            }}
                            placeholder={
                              activePart.formatCode === 'SPEAK_REPEAT'
                                ? 'VD: 明天上午九点，我们在学校门口见面。'
                                : activePart.formatCode === 'SPEAK_PICTURE_DESC'
                                  ? 'VD: 一个女孩正在图书馆里认真看书，桌子上放着一杯咖啡。'
                                  : 'VD: Giới thiệu 1 người thân (tuổi, nghề nghiệp, sở thích, lý do yêu quý)...'
                            }
                            className="w-full px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-rose-200 bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-900 resize-y leading-relaxed"
                          />
                        </div>
                      )}

                      {/* DẠNG 1: NGHE PHẦN 1 — 3 TRANH A/B/C */}
                      {activePart.formatCode === 'LISTEN_IMAGE_3' && (
                        <div className="space-y-2">
                          <span className="block text-[11px] font-bold text-slate-600">
                            3 tranh lựa chọn (bấm vào nhãn A / B / C để chọn đáp án đúng):
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {q.options.map((opt, optIdx) => {
                              const isCorrect = q.correctKey === opt.label
                              const optUploadId = `opt-img-${q.questionId}-${opt.label}`
                              const isOptUploading = uploadingKey === optUploadId
                              return (
                                <div
                                  key={opt.id || opt.label}
                                  className={`p-2.5 rounded-xl border space-y-2 transition ${
                                    isCorrect
                                      ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-400'
                                      : 'border-slate-200 bg-slate-50/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                          ...item,
                                          correctKey: opt.label,
                                        }))
                                      }
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                                        isCorrect
                                          ? 'bg-emerald-600 text-white'
                                          : 'bg-white border border-slate-300 text-slate-700 hover:border-emerald-400'
                                      }`}
                                    >
                                      {isCorrect && <Check className="w-3 h-3" />}
                                      <span>Đáp án {opt.label}</span>
                                    </button>

                                    <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer">
                                      {isOptUploading ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Upload className="w-3 h-3 text-emerald-600" />
                                      )}
                                      <span>Ảnh</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        disabled={isOptUploading}
                                        onChange={(e) => {
                                          const f = e.target.files?.[0]
                                          e.target.value = ''
                                          void handleMediaUpload(f, optUploadId, (url) =>
                                            updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                              ...item,
                                              options: item.options.map((o, idx) =>
                                                idx === optIdx ? { ...o, imageUrl: url } : o
                                              ),
                                            }))
                                          )
                                        }}
                                      />
                                    </label>
                                  </div>

                                  {opt.imageUrl ? (
                                    <div className="relative group w-full aspect-[4/3] max-h-40 rounded-lg border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                                      <img
                                        src={opt.imageUrl}
                                        alt={`Câu ${q.questionNumber} - ${opt.label}`}
                                        className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                            ...item,
                                            options: item.options.map((o, idx) =>
                                              idx === optIdx ? { ...o, imageUrl: '' } : o
                                            ),
                                          }))
                                        }
                                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 cursor-pointer"
                                        title="Xóa ảnh"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="w-full aspect-[4/3] max-h-40 rounded-lg border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-[11px] text-slate-400">
                                      <ImageIcon className="w-4 h-4 mb-0.5 text-slate-300" />
                                      <span>Chưa có ảnh {opt.label}</span>
                                    </div>
                                  )}

                                  <input
                                    type="text"
                                    value={opt.imageUrl || ''}
                                    onChange={(e) =>
                                      updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                        ...item,
                                        options: item.options.map((o, idx) =>
                                          idx === optIdx ? { ...o, imageUrl: e.target.value } : o
                                        ),
                                      }))
                                    }
                                    placeholder="URL ảnh..."
                                    className="w-full px-2 py-1 text-[11px] rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  />
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* DẠNG 2: ĐÁP ÁN TEXT A/B/C HOẶC A/B/C/D (Nghe, Đọc hiểu, Chọn câu điền đoạn) */}
                      {(activePart.formatCode === 'LISTEN_MCQ_3' ||
                        activePart.formatCode === 'LISTEN_MCQ_4' ||
                        activePart.formatCode === 'LISTEN_COMPREHENSION' ||
                        activePart.formatCode === 'READ_COMPREHENSION' ||
                        activePart.formatCode === 'READ_SENTENCE_INSERT') && (
                        <div className="space-y-2">
                          <span className="block text-[11px] font-bold text-slate-600">
                            {q.options.length >= 4
                              ? '4 đáp án A / B / C / D (bấm vào chữ cái để chọn đáp án đúng):'
                              : '3 đáp án A / B / C (bấm vào chữ cái để chọn đáp án đúng):'}
                          </span>
                          <div
                            className={`grid gap-2 ${
                              activePart.formatCode === 'READ_SENTENCE_INSERT'
                                ? 'grid-cols-1'
                                : q.options.length >= 4
                                  ? 'grid-cols-1 sm:grid-cols-2'
                                  : 'grid-cols-1 sm:grid-cols-3'
                            }`}
                          >
                            {q.options.map((opt, optIdx) => {
                              const isCorrect = q.correctKey === opt.label
                              return (
                                <div
                                  key={opt.id || opt.label}
                                  className={`p-2 rounded-xl border flex items-center gap-2 transition ${
                                    isCorrect
                                      ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-400'
                                      : 'border-slate-200 bg-white'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                        ...item,
                                        correctKey: opt.label,
                                      }))
                                    }
                                    title={`Chọn ${opt.label} làm đáp án đúng`}
                                    className={`w-7 h-7 rounded-lg font-extrabold text-xs flex items-center justify-center shrink-0 cursor-pointer transition ${
                                      isCorrect
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-emerald-100 hover:text-emerald-700'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                  <input
                                    type="text"
                                    value={opt.content || ''}
                                    onChange={(e) =>
                                      updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                        ...item,
                                        options: item.options.map((o, idx) =>
                                          idx === optIdx ? { ...o, content: e.target.value } : o
                                        ),
                                      }))
                                    }
                                    placeholder={`Nhập đáp án ${opt.label}...`}
                                    className="flex-1 min-w-0 px-2 py-1 text-xs font-medium bg-transparent outline-none"
                                  />
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* DẠNG 3: GHÉP THẺ A-F (Nghe Phần 3, Đọc Phần 1-3) */}
                      {(activePart.formatCode === 'LISTEN_IMAGE_MATCH' ||
                        activePart.formatCode === 'READ_IMAGE_MATCH' ||
                        activePart.formatCode === 'READ_QA_MATCH' ||
                        activePart.formatCode === 'READ_WORD_BANK') && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-600">Đáp án đúng:</span>
                          {['A', 'B', 'C', 'D', 'E', 'F'].map((key) => {
                            const isSelected = q.correctKey === key
                            const isDuplicate = isSelected && (keyUsageCount[key] || 0) > 1
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  updateQuestion(activePart.groupId, q.questionId, (item) => ({
                                    ...item,
                                    correctKey: key,
                                  }))
                                }
                                className={`px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer transition inline-flex items-center gap-1 ${
                                  isDuplicate
                                    ? 'bg-amber-500 text-white border-amber-600'
                                    : isSelected
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                                }`}
                              >
                                <span>{key}</span>
                                {isSelected && <Check className="w-3 h-3" />}
                              </button>
                            )
                          })}
                          {q.correctKey && (keyUsageCount[q.correctKey] || 0) > 1 && (
                            <span className="text-[11px] font-semibold text-amber-700">
                              Lưu ý: Thẻ {q.correctKey} đang được chọn ở nhiều hơn 1 câu trong phần này
                            </span>
                          )}
                        </div>
                      )}

                      {/* Giải thích đáp án */}
                      <input
                        type="text"
                        value={q.explanation || ''}
                        onChange={(e) =>
                          updateQuestion(activePart.groupId, q.questionId, (item) => ({
                            ...item,
                            explanation: e.target.value,
                          }))
                        }
                        placeholder="Giải thích đáp án cho học sinh sau khi nộp bài (tùy chọn)..."
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-600"
                      />
                    </div>
                  )
                })}

                {/* Nút thêm câu hỏi tùy chỉnh vào phần đang chọn */}
                <button
                  type="button"
                  onClick={() => handleAddQuestionToPart(activePart.groupId, activePart.formatCode)}
                  className="w-full py-3 rounded-2xl border-2 border-dashed border-emerald-200 hover:border-emerald-400 bg-emerald-50/30 hover:bg-emerald-50/70 text-emerald-700 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Thêm câu hỏi vào {activePart.title}</span>
                </button>
              </div>

              {/* Điều hướng Phần trước / Phần tiếp theo */}
              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={activePartIndex <= 0}
                  onClick={() => {
                    if (activePartIndex > 0) {
                      setActiveGroupId(flatParts[activePartIndex - 1].part.groupId)
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer disabled:cursor-default transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Phần trước</span>
                </button>

                <button
                  type="button"
                  disabled={activePartIndex < 0 || activePartIndex >= flatParts.length - 1}
                  onClick={() => {
                    if (activePartIndex < flatParts.length - 1) {
                      setActiveGroupId(flatParts[activePartIndex + 1].part.groupId)
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer disabled:cursor-default transition"
                >
                  <span>Phần tiếp theo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 3. STICKY FOOTER BAR: Tiến độ hoàn thiện + Lưu nháp / Xuất bản */}
      <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-2.5 py-1 rounded-lg font-extrabold ${
              completionStats.completed === completionStats.total && completionStats.total > 0
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            Hoàn thiện {completionStats.completed}/{completionStats.total} câu
          </span>
          <span className="font-bold text-slate-700">
            Tổng {completionStats.totalPoints} điểm
          </span>
          {completionStats.missingAudio > 0 && (
            <span className="text-slate-400 hidden md:inline">
              &bull; {completionStats.missingAudio} câu Nghe chưa gắn file audio
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {exam.status === 'READY' && (
            <button
              type="button"
              onClick={() => navigate(`/hsk30/exams/${exam.id}/take`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-emerald-600" />
              <span>Xem phòng thi</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSave('DRAFT')}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 transition whitespace-nowrap"
          >
            {isSaving && savingTarget === 'DRAFT' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Lưu nháp</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave('READY')}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50 transition whitespace-nowrap"
          >
            {isSaving && savingTarget === 'READY' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Xuất bản đề thi</span>
          </button>
        </div>
      </div>

      {/* Slide-over Drawer Nhập nhanh (Thư mục Ảnh/Audio & Excel) - Không dùng Modal */}
      {showBulkImport && user && (
        <Hsk30BulkImportDrawer
          exam={exam}
          token={user.token}
          onClose={() => setShowBulkImport(false)}
          onApply={handleApplyBulkImport}
        />
      )}
    </div>
  )
}
