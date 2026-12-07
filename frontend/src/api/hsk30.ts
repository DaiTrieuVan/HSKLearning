import { ApiError } from './auth'

export interface Hsk30SharedOptionItem {
  key: string
  imageUrl?: string
  text?: string
  pinyin?: string
  description?: string
}

export interface Hsk30QuestionOptionItem {
  id: number
  label: string
  content: string
  imageUrl?: string
}

export function isWritingFormatCode(formatCode?: string | null): boolean {
  return Boolean(formatCode && formatCode.toUpperCase().startsWith('WRITE_'))
}

export function isSentenceWritingFormatCode(formatCode?: string | null): boolean {
  const upper = formatCode?.toUpperCase()
  return upper === 'WRITE_SENTENCE_MAKE' || upper === 'WRITE_PICTURE_SENTENCE'
}

export function isPictureWritingFormatCode(formatCode?: string | null): boolean {
  return Boolean(formatCode && formatCode.toUpperCase() === 'WRITE_PICTURE_SENTENCE')
}

export function isEssayWritingFormatCode(formatCode?: string | null): boolean {
  return Boolean(formatCode && formatCode.toUpperCase() === 'WRITE_SHORT_ESSAY')
}

export function isSpeakingFormatCode(formatCode?: string | null): boolean {
  return Boolean(formatCode && formatCode.toUpperCase().startsWith('SPEAK_'))
}

export function isSpeakingAudioFormatCode(formatCode?: string | null): boolean {
  const upper = formatCode?.toUpperCase()
  return upper === 'SPEAK_REPEAT' || upper === 'SPEAK_RETELL'
}

export function isSpeakingRetellFormatCode(formatCode?: string | null): boolean {
  return Boolean(formatCode && formatCode.toUpperCase() === 'SPEAK_RETELL')
}

export function isSentenceInsertFormatCode(formatCode?: string | null): boolean {
  return Boolean(formatCode && formatCode.toUpperCase() === 'READ_SENTENCE_INSERT')
}

export interface Hsk30QuestionItem {
  questionId: number
  questionNumber: number
  content: string
  audioUrl?: string
  imageUrl?: string
  pinyin?: string
  prepSeconds?: number
  speakSeconds?: number
  minChars?: number
  points: number
  options: Hsk30QuestionOptionItem[]
  correctKey?: string
  correctOptionId?: number
  correctText?: string
  acceptedAnswers?: string[]
  aiFlexibleGrading?: boolean
  explanation?: string
}

export interface Hsk30PartItem {
  groupId: number
  partNumber: number
  title: string
  instruction: string
  formatCode: string
  sharedData?: string
  sharedOptions?: Hsk30SharedOptionItem[]
  passage?: string
  questions: Hsk30QuestionItem[]
}

export interface Hsk30SectionItem {
  sectionId: number
  name: string
  sortOrder: number
  parts: Hsk30PartItem[]
}

export type Hsk30ExamStatus = 'DRAFT' | 'READY'

export type ExamDifficultyLevel = 'BASIC' | 'STANDARD' | 'ADVANCED'

export interface ExamDifficultyMeta {
  value: ExamDifficultyLevel
  label: string
  shortHint: string
  badgeClass: string
  activeButtonClass: string
  dotClass: string
}

export const EXAM_DIFFICULTY_OPTIONS: ExamDifficultyMeta[] = [
  {
    value: 'BASIC',
    label: 'Cơ bản',
    shortHint: 'Khởi động, bám từ vựng cốt lõi',
    badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
    activeButtonClass: 'border-sky-500 bg-sky-50/80 text-sky-900 ring-1 ring-sky-400',
    dotClass: 'bg-sky-500',
  },
  {
    value: 'STANDARD',
    label: 'Chuẩn thi thật',
    shortHint: 'Độ khó mô phỏng đề thi HSK chính thức',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    activeButtonClass: 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-400',
    dotClass: 'bg-emerald-500',
  },
  {
    value: 'ADVANCED',
    label: 'Nâng cao',
    shortHint: 'Phân hóa, nhiều ngữ cảnh suy luận & bẫy nhiễu',
    badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
    activeButtonClass: 'border-rose-500 bg-rose-50/80 text-rose-900 ring-1 ring-rose-400',
    dotClass: 'bg-rose-500',
  },
]

export const EXAM_DIFFICULTY_META: Record<ExamDifficultyLevel, ExamDifficultyMeta> = {
  BASIC: EXAM_DIFFICULTY_OPTIONS[0],
  STANDARD: EXAM_DIFFICULTY_OPTIONS[1],
  ADVANCED: EXAM_DIFFICULTY_OPTIONS[2],
}

export function getExamDifficultyMeta(level?: ExamDifficultyLevel | null): ExamDifficultyMeta {
  if (level && level in EXAM_DIFFICULTY_META) {
    return EXAM_DIFFICULTY_META[level]
  }
  return EXAM_DIFFICULTY_META.STANDARD
}

export interface Hsk30ExamListItem {
  id: number
  title: string
  description: string
  hskLevel: number
  hskStandard: string
  difficultyLevel?: ExamDifficultyLevel
  status: Hsk30ExamStatus
  ownerId: number
  timeLimitMinutes: number
  totalPoints: number
  passingScore: number
  totalQuestions: number
  createdAt: string
}

export interface Hsk30ExamDetail {
  id: number
  title: string
  description: string
  hskLevel: number
  hskStandard: string
  difficultyLevel?: ExamDifficultyLevel
  status: Hsk30ExamStatus
  ownerId: number
  timeLimitMinutes: number
  totalPoints: number
  passingScore: number
  totalQuestions: number
  sections: Hsk30SectionItem[]
  createdAt: string
}

export interface Hsk30TemplatePartSummary {
  partNumber: number
  title: string
  formatCode: string
  questionRange: string
  description: string
}

export interface Hsk30TemplateSectionSummary {
  name: string
  questionCount: number
  recommendedMinutes: number
  parts: Hsk30TemplatePartSummary[]
}

export interface Hsk30TemplateSummary {
  hskLevel: number
  hskStandard: string
  label: string
  description: string
  timeLimitMinutes: number
  totalPoints: number
  passingScore: number
  totalQuestions: number
  hasSampleContent?: boolean
  sections: Hsk30TemplateSectionSummary[]
}

export interface CreateHsk30ExamFromTemplatePayload {
  hskLevel: number
  title: string
  description?: string
  timeLimitMinutes?: number
  passingScore?: number
  prefillSampleContent?: boolean
  difficultyLevel?: ExamDifficultyLevel
  includeSpeaking?: boolean
}

export interface UpdateHsk30OptionPayload {
  id?: number
  label: string
  content: string
  imageUrl?: string | null
}

export interface UpdateHsk30QuestionPayload {
  questionId: number | null
  content: string
  pinyin?: string | null
  audioUrl?: string | null
  imageUrl?: string | null
  prepSeconds?: number | null
  speakSeconds?: number | null
  minChars?: number | null
  correctKey?: string | null
  correctText?: string | null
  acceptedAnswers?: string[] | null
  aiFlexibleGrading?: boolean | null
  explanation?: string | null
  points: number
  options?: UpdateHsk30OptionPayload[]
}

export interface UpdateHsk30PartPayload {
  groupId: number
  title: string
  instruction: string
  sharedOptions?: Hsk30SharedOptionItem[] | null
  passage?: string | null
  questions: UpdateHsk30QuestionPayload[]
}

export interface UpdateHsk30ExamPayload {
  title: string
  description?: string | null
  timeLimitMinutes: number
  passingScore: number
  status: Hsk30ExamStatus
  parts: UpdateHsk30PartPayload[]
  difficultyLevel?: ExamDifficultyLevel
}

export interface Hsk30StudentAnswerItem {
  questionId: number
  selectedOptionId?: number | null
  selectedKey?: string | null
  textAnswer?: string | null
  speakingTranscript?: string | null
  speakingPronunciationScore?: number | null
  speakingAccuracyScore?: number | null
  speakingFluencyScore?: number | null
  speakingCompletenessScore?: number | null
  speakingFeedback?: string | null
  speakingVerificationToken?: string | null
}

export interface Hsk30SpeakingTranscribeResponse {
  questionId: number
  transcript: string
  overallScore: number
  accuracyScore: number
  fluencyScore: number
  completenessScore: number
  feedbackCode: string
  feedback: string
  verificationToken: string
}

export interface Hsk30SubmitExamPayload {
  answers: Hsk30StudentAnswerItem[]
  timeSpentSeconds?: number
  assignmentId?: number | null
}

export interface Hsk30GradedQuestion {
  questionId: number
  questionNumber: number
  content: string
  audioUrl?: string
  imageUrl?: string
  pinyin?: string
  selectedKey?: string
  correctKey?: string
  selectedOptionId?: number
  correctOptionId?: number
  textAnswer?: string
  correctText?: string
  acceptedAnswers?: string[]
  gradedBy?: string
  aiFeedback?: string
  pronunciationScore?: number | null
  accuracyScore?: number | null
  fluencyScore?: number | null
  completenessScore?: number | null
  correct: boolean
  earnedPoints: number
  maxPoints: number
  explanation?: string
}

export interface Hsk30GradedPart {
  groupId: number
  partNumber: number
  title: string
  instruction: string
  formatCode: string
  sharedData?: string
  sharedOptions?: Hsk30SharedOptionItem[]
  passage?: string
  questions: Hsk30GradedQuestion[]
  correctCount: number
  totalCount: number
  partScore: number
}

export interface Hsk30GradedSection {
  sectionId: number
  name: string
  skillType: string
  sortOrder: number
  parts: Hsk30GradedPart[]
  correctCount: number
  totalCount: number
  score: number
  maxScore: number
}

export interface Hsk30ExamResult {
  examId: number
  examTitle: string
  hskLevel: number
  hskStandard: string
  difficultyLevel?: ExamDifficultyLevel
  totalScore: number
  maxScore: number
  passingScore: number
  passed: boolean
  listeningScore: number
  readingScore: number
  writingScore?: number | null
  speakingScore?: number | null
  speakingMaxScore?: number | null
  speakingPassingScore?: number | null
  speakingPassed?: boolean | null
  writtenTotalScore?: number | null
  writtenMaxScore?: number | null
  writtenPassed?: boolean | null
  totalCorrect: number
  totalQuestions: number
  timeSpentSeconds?: number
  sections: Hsk30GradedSection[]
  submittedAt: string
}

const API_BASE = '/api/hsk30/exams'

export async function getHsk30Templates(token: string): Promise<Hsk30TemplateSummary[]> {
  const response = await fetch(`${API_BASE}/templates`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể tải danh sách khung mẫu đề thi HSK'
    )
  }
  return data as Hsk30TemplateSummary[]
}

export async function getHsk30Exams(
  token: string,
  hskLevel = 1,
  includeDrafts = false,
  difficultyLevel?: ExamDifficultyLevel | 'ALL'
): Promise<Hsk30ExamListItem[]> {
  const params = new URLSearchParams({
    hskLevel: String(hskLevel),
    includeDrafts: includeDrafts ? 'true' : 'false',
  })
  if (difficultyLevel && difficultyLevel !== 'ALL') {
    params.set('difficultyLevel', difficultyLevel)
  }
  const response = await fetch(`${API_BASE}?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể tải danh sách đề thi HSK 3.0'
    )
  }
  return data as Hsk30ExamListItem[]
}

export async function getHsk30ExamDetail(
  examId: number,
  token: string
): Promise<Hsk30ExamDetail> {
  const response = await fetch(`${API_BASE}/${examId}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể tải chi tiết đề thi HSK 3.0'
    )
  }
  return data as Hsk30ExamDetail
}

export async function createHsk30ExamFromTemplate(
  payload: CreateHsk30ExamFromTemplatePayload,
  token: string
): Promise<Hsk30ExamDetail> {
  const response = await fetch(`${API_BASE}/from-template`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể khởi tạo khung đề thi HSK'
    )
  }
  return data as Hsk30ExamDetail
}

export async function updateHsk30Exam(
  examId: number,
  payload: UpdateHsk30ExamPayload,
  token: string
): Promise<Hsk30ExamDetail> {
  const response = await fetch(`${API_BASE}/${examId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể lưu thay đổi đề thi HSK 3.0'
    )
  }
  return data as Hsk30ExamDetail
}

export async function deleteHsk30Exam(examId: number, token: string): Promise<void> {
  const response = await fetch(`${API_BASE}/${examId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể xóa đề thi HSK 3.0'
    )
  }
}

export async function takeHsk30Exam(examId: number, token: string): Promise<Hsk30ExamDetail> {
  const response = await fetch(`${API_BASE}/${examId}/take`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể mở phòng thi HSK 3.0'
    )
  }
  return data as Hsk30ExamDetail
}

export async function transcribeHsk30SpeakingAnswer(
  examId: number,
  questionId: number,
  audioBlob: Blob,
  token: string,
  durationSeconds?: number,
  clientRecognizedText?: string
): Promise<Hsk30SpeakingTranscribeResponse> {
  const formData = new FormData()
  formData.append('questionId', String(questionId))
  const ext = audioBlob.type.includes('wav')
    ? 'wav'
    : audioBlob.type.includes('ogg')
      ? 'ogg'
      : audioBlob.type.includes('mp4')
        ? 'm4a'
        : 'webm'
  formData.append('audio', audioBlob, `speaking_q${questionId}.${ext}`)
  if (typeof durationSeconds === 'number' && !Number.isNaN(durationSeconds)) {
    formData.append('durationSeconds', durationSeconds.toFixed(2))
  }
  if (clientRecognizedText && clientRecognizedText.trim()) {
    formData.append('clientRecognizedText', clientRecognizedText.trim())
  }
  const response = await fetch(`${API_BASE}/${examId}/speaking-transcribe`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể phiên âm và đánh giá bản ghi âm bài nói'
    )
  }
  return data as Hsk30SpeakingTranscribeResponse
}

export async function submitHsk30Exam(
  examId: number,
  token: string,
  payload: Hsk30SubmitExamPayload
): Promise<Hsk30ExamResult> {
  const response = await fetch(`${API_BASE}/${examId}/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể nộp bài thi HSK 3.0'
    )
  }
  return data as Hsk30ExamResult
}

export interface Hsk30ExcelParsedQuestion {
  questionNumber: number
  partLabel?: string | null
  content?: string | null
  pinyin?: string | null
  optionA?: string | null
  optionB?: string | null
  optionC?: string | null
  optionD?: string | null
  correctKey?: string | null
  correctText?: string | null
  explanation?: string | null
  points?: number | null
  audioFileName?: string | null
  imageAFileName?: string | null
  imageBFileName?: string | null
  imageCFileName?: string | null
}

export interface Hsk30ExcelParsedSharedOption {
  formatCode: string
  key: string
  content?: string | null
  pinyin?: string | null
  imageFileName?: string | null
}

export interface Hsk30ExcelImportPreview {
  questions: Hsk30ExcelParsedQuestion[]
  sharedPools: Record<string, Hsk30ExcelParsedSharedOption[]>
  warnings: string[]
}

export async function downloadHsk30ExcelTemplate(
  hskLevel: number,
  token: string,
  includeSpeaking = true
): Promise<void> {
  const query = hskLevel >= 3 ? `?includeSpeaking=${includeSpeaking ? 'true' : 'false'}` : ''
  const response = await fetch(`${API_BASE}/templates/${hskLevel}/excel${query}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể tải file mẫu Excel HSK 3.0'
    )
  }
  const blob = await response.blob()
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `HSK${hskLevel}_3.0_Mau_Nhap_Nhanh.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

export async function parseHsk30Excel(file: File, token: string): Promise<Hsk30ExcelImportPreview> {
  const formData = new FormData()
  formData.append('file', file)
  const response = await fetch(`${API_BASE}/parse-excel`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể phân tích file Excel HSK 3.0'
    )
  }
  return data as Hsk30ExcelImportPreview
}

export async function seedSampleHsk30Exam(token: string): Promise<Hsk30ExamDetail> {
  const response = await fetch(`${API_BASE}/seed-sample`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code || 'UNKNOWN_ERROR',
      data?.message || 'Không thể tạo đề thi mẫu HSK 1'
    )
  }
  return data as Hsk30ExamDetail
}
