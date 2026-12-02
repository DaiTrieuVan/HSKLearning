import { throwApiErrorFromResponse } from './auth'

export type ListeningVideoCategory =
  | 'HSK_3_0'
  | 'HSK_2_0'
  | 'DAILY_CONVERSATION'
  | 'ANIMATION'
  | 'BOYA'
  | 'CUSTOM'

export interface ListeningVideoCue {
  id: number
  sortOrder: number
  startMs: number
  endMs: number
  hanzi: string
  pinyin?: string
  translationVi?: string
}

export interface ListeningVideoItem {
  id: number
  youtubeVideoId: string
  title: string
  description?: string
  thumbnailUrl: string
  hskLevel: number
  category: ListeningVideoCategory
  categoryLabel: string
  durationSeconds: number
  visibility: 'PUBLIC' | 'PRIVATE'
  playCount: number
  cueCount: number
  completedCueCount: number
  progressPercent: number
  isOwner: boolean
  createdAt: string
}

export interface ListeningVideoDetail {
  id: number
  youtubeVideoId: string
  title: string
  description?: string
  thumbnailUrl: string
  hskLevel: number
  category: ListeningVideoCategory
  categoryLabel: string
  durationSeconds: number
  visibility: 'PUBLIC' | 'PRIVATE'
  playCount: number
  isOwner: boolean
  completedCueIds: number[]
  lastCueIndex: number
  isCompleted: boolean
  cues: ListeningVideoCue[]
}

export interface CueInput {
  startMs: number
  endMs: number
  hanzi: string
  pinyin?: string
  translationVi?: string
}

export interface CreateListeningVideoPayload {
  youtubeUrl: string
  title: string
  description?: string
  hskLevel: number
  category: ListeningVideoCategory
  visibility?: 'PUBLIC' | 'PRIVATE'
  durationSeconds?: number
  cues: CueInput[]
}

export type UpdateListeningVideoPayload = CreateListeningVideoPayload

export interface PreviewYouTubeResponse {
  youtubeVideoId: string
  title: string
  thumbnailUrl: string
  authorName?: string
}

export interface EnrichCuesResponse {
  cues: CueInput[]
  aiEnriched: boolean
}

export interface ExtractCuesResponse {
  cues: CueInput[]
  source: 'YOUTUBE_MANUAL' | 'YOUTUBE_AUTO' | 'AUDIO_WHISPER' | 'AUDIO_GEMINI' | string
  language: string
  aiEnriched: boolean
  durationSeconds?: number | null
  warning?: string | null
}

export interface UpdateListeningProgressResponse {
  completedCueIds: number[]
  completedCount: number
  totalCues: number
  progressPercent: number
  isCompleted: boolean
  xpAwarded: number
}

const API_BASE = '/api/v1/listening-videos'

export async function getListeningVideos(
  token: string,
  params?: { hskLevel?: number; category?: string; visibility?: 'PUBLIC' | 'PRIVATE' | 'ALL'; q?: string }
): Promise<ListeningVideoItem[]> {
  const qs = new URLSearchParams()
  if (params?.hskLevel) qs.set('hskLevel', String(params.hskLevel))
  if (params?.category && params.category !== 'ALL') qs.set('category', params.category)
  if (params?.visibility && params.visibility !== 'ALL') qs.set('visibility', params.visibility)
  if (params?.q && params.q.trim()) qs.set('q', params.q.trim())

  const url = qs.toString() ? `${API_BASE}?${qs.toString()}` : API_BASE
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'LISTENING_VIDEOS_LOAD_FAILED', 'Không thể tải danh sách video luyện nghe')
  }
  return (await response.json()) as ListeningVideoItem[]
}

export async function getListeningVideoDetail(
  id: number,
  token: string
): Promise<ListeningVideoDetail> {
  const response = await fetch(`${API_BASE}/${id}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'LISTENING_VIDEO_DETAIL_FAILED', 'Không thể tải chi tiết bài nghe YouTube')
  }
  return (await response.json()) as ListeningVideoDetail
}

export async function previewYouTubeVideo(
  youtubeUrl: string,
  token: string
): Promise<PreviewYouTubeResponse> {
  const response = await fetch(`${API_BASE}/preview-youtube`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ youtubeUrl }),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'YOUTUBE_PREVIEW_FAILED', 'Không thể nhận diện đường dẫn YouTube')
  }
  return (await response.json()) as PreviewYouTubeResponse
}

export async function enrichListeningCues(
  payload: { srtText?: string; cues?: CueInput[]; enrichWithAi?: boolean },
  token: string
): Promise<EnrichCuesResponse> {
  const response = await fetch(`${API_BASE}/enrich-cues`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'ENRICH_CUES_FAILED', 'Không thể phân tích phụ đề')
  }
  return (await response.json()) as EnrichCuesResponse
}

export async function extractYouTubeCaptions(
  payload: { youtubeUrl: string; preferredLang?: string; enrichWithAi?: boolean },
  token: string
): Promise<ExtractCuesResponse> {
  const response = await fetch(`${API_BASE}/extract-youtube-captions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(
      response,
      'EXTRACT_YOUTUBE_CAPTIONS_FAILED',
      'Không thể tự động lấy phụ đề từ video YouTube này'
    )
  }
  return (await response.json()) as ExtractCuesResponse
}

export async function transcribeListeningAudio(
  file: File,
  enrichWithAi: boolean,
  token: string
): Promise<ExtractCuesResponse> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('enrichWithAi', String(enrichWithAi))

  const response = await fetch(`${API_BASE}/transcribe-audio`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(
      response,
      'TRANSCRIBE_AUDIO_FAILED',
      'Không thể tự động bóc tách lời thoại từ tệp âm thanh'
    )
  }
  return (await response.json()) as ExtractCuesResponse
}

export async function createListeningVideo(
  payload: CreateListeningVideoPayload,
  token: string
): Promise<ListeningVideoDetail> {
  const response = await fetch(API_BASE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'CREATE_LISTENING_VIDEO_FAILED', 'Không thể tạo bài luyện nghe')
  }
  return (await response.json()) as ListeningVideoDetail
}

export async function updateListeningVideo(
  id: number,
  payload: UpdateListeningVideoPayload,
  token: string
): Promise<ListeningVideoDetail> {
  const response = await fetch(`${API_BASE}/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'UPDATE_LISTENING_VIDEO_FAILED', 'Không thể cập nhật bài luyện nghe')
  }
  return (await response.json()) as ListeningVideoDetail
}

export async function updateListeningVideoVisibility(
  id: number,
  visibility: 'PUBLIC' | 'PRIVATE',
  token: string
): Promise<ListeningVideoItem> {
  const response = await fetch(`${API_BASE}/${id}/visibility`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ visibility }),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(
      response,
      'UPDATE_LISTENING_VIDEO_VISIBILITY_FAILED',
      'Không thể cập nhật trạng thái hiển thị bài luyện nghe'
    )
  }
  return (await response.json()) as ListeningVideoItem
}

export async function deleteListeningVideo(id: number, token: string): Promise<void> {
  const response = await fetch(`${API_BASE}/${id}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'DELETE_LISTENING_VIDEO_FAILED', 'Không thể xóa bài luyện nghe')
  }
}

export async function updateListeningVideoProgress(
  id: number,
  payload: { completedCueId?: number; lastCueIndex?: number; reset?: boolean },
  token: string
): Promise<UpdateListeningProgressResponse> {
  const response = await fetch(`${API_BASE}/${id}/progress`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    await throwApiErrorFromResponse(response, 'UPDATE_PROGRESS_FAILED', 'Không thể lưu tiến độ luyện nghe')
  }
  return (await response.json()) as UpdateListeningProgressResponse
}

