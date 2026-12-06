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

export interface Hsk30QuestionItem {
  questionId: number
  questionNumber: number
  content: string
  audioUrl?: string
  pinyin?: string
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

export interface Hsk30ExamListItem {
  id: number
  title: string
  description: string
  hskLevel: number
  hskStandard: string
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
}

export interface Hsk30StudentAnswerItem {
  questionId: number
  selectedOptionId?: number | null
  selectedKey?: string | null
  textAnswer?: string | null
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
  totalScore: number
  maxScore: number
  passingScore: number
  passed: boolean
  listeningScore: number
  readingScore: number
  writingScore?: number | null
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
  includeDrafts = false
): Promise<Hsk30ExamListItem[]> {
  const response = await fetch(
    `${API_BASE}?hskLevel=${hskLevel}&includeDrafts=${includeDrafts ? 'true' : 'false'}`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    }
  )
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

export async function downloadHsk30ExcelTemplate(hskLevel: number, token: string): Promise<void> {
  const response = await fetch(`${API_BASE}/templates/${hskLevel}/excel`, {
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
