import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileAudio,
  FileText,
  Globe,
  ListPlus,
  Loader2,
  Lock,
  Merge,
  Pause,
  Play,
  Plus,
  Save,
  SkipBack,
  SkipForward,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  createListeningVideo,
  enrichListeningCues,
  extractYouTubeCaptions,
  getListeningVideoDetail,
  previewYouTubeVideo,
  transcribeListeningAudio,
  updateListeningVideo,
  type CueInput,
  type ListeningVideoCategory,
} from '../../api/listeningVideo'

interface EditableCue {
  localId: string
  startSec: string
  endSec: string
  hanzi: string
  pinyin: string
  translationVi: string
}

type ExtractTab = 'YOUTUBE_CC' | 'AUDIO_AI' | 'SRT'

const CATEGORY_OPTIONS: { value: ListeningVideoCategory; label: string }[] = [
  { value: 'HSK_3_0', label: 'Giáo trình chuẩn HSK 3.0' },
  { value: 'HSK_2_0', label: 'Giáo trình chuẩn HSK 2.0' },
  { value: 'DAILY_CONVERSATION', label: 'Giao tiếp thực tế' },
  { value: 'ANIMATION', label: 'Hoạt hình tiếng Trung' },
  { value: 'BOYA', label: 'Bài khóa Boya' },
  { value: 'CUSTOM', label: 'Video tùy chỉnh' },
]

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5]

const SAMPLE_SRT = `1
00:00:00,000 --> 00:00:03,500
你好

2
00:00:03,500 --> 00:00:07,000
很高兴认识你`

let studioYtApiPromise: Promise<void> | null = null

function loadYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.YT && window.YT.Player) return Promise.resolve()
  if (studioYtApiPromise) return studioYtApiPromise

  studioYtApiPromise = new Promise<void>((resolve) => {
    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
    const prevCallback = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback()
      resolve()
    }
    if (!existingScript) {
      const tag = document.createElement('script')
      tag.src = 'https://www.youtube.com/iframe_api'
      tag.async = true
      document.head.appendChild(tag)
    }
  })
  return studioYtApiPromise
}

function extractYouTubeIdClient(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
  const match = trimmed.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : null
}

function formatClock(sec: number): string {
  const safe = Math.max(0, sec)
  const mins = Math.floor(safe / 60)
  const rem = safe % 60
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`
}

function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms))
  const hours = Math.floor(safe / 3600000)
  const minutes = Math.floor((safe % 3600000) / 60000)
  const seconds = Math.floor((safe % 60000) / 1000)
  const millis = safe % 1000
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`
}

function nextLocalId(): string {
  return `cue_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export const ListeningVideoStudioPage: React.FC = () => {
  const { id } = useParams<{ id?: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const isEditMode = Boolean(id && id !== 'new')
  const videoIdNum = isEditMode && id ? parseInt(id, 10) : null
  const isAdmin = Boolean(user?.roles?.includes('ADMIN'))

  // Form states
  const [loadingDetail, setLoadingDetail] = useState(isEditMode)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [hskLevel, setHskLevel] = useState<number>(1)
  const [category, setCategory] = useState<ListeningVideoCategory>(isAdmin ? 'HSK_3_0' : 'CUSTOM')
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>(isAdmin ? 'PUBLIC' : 'PRIVATE')
  const [durationSeconds, setDurationSeconds] = useState<number | undefined>(undefined)
  const [cues, setCues] = useState<EditableCue[]>([
    { localId: nextLocalId(), startSec: '0', endSec: '3.5', hanzi: '你好', pinyin: 'Nǐ hǎo', translationVi: 'Xin chào' },
  ])

  // Auto-extract states
  const [extractTab, setExtractTab] = useState<ExtractTab>('YOUTUBE_CC')
  const [enrichWithAi, setEnrichWithAi] = useState(true)
  const [srtText, setSrtText] = useState('')
  const [selectedAudioFile, setSelectedAudioFile] = useState<File | null>(null)

  // Async action states
  const [previewLoading, setPreviewLoading] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [aiEnriching, setAiEnriching] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showAudioFallbackHint, setShowAudioFallbackHint] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)

  // Live YouTube Studio Player states
  const playerHostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const pollTimerRef = useRef<number | null>(null)
  const previewStopSecRef = useRef<number | null>(null)

  const [playerReady, setPlayerReady] = useState(false)
  const [playerPlaying, setPlayerPlaying] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [currentTimeSec, setCurrentTimeSec] = useState(0)
  const [playerDurationSec, setPlayerDurationSec] = useState(0)
  const [activeCueLocalId, setActiveCueLocalId] = useState<string | null>(null)

  const parsedYouTubeId = useMemo(() => extractYouTubeIdClient(youtubeUrl), [youtubeUrl])

  // Load existing video when editing
  useEffect(() => {
    if (!isEditMode || !videoIdNum || !user) return
    let ignore = false
    setLoadingDetail(true)
    setError(null)

    getListeningVideoDetail(videoIdNum, user.token)
      .then((detail) => {
        if (ignore) return
        if (!detail.isOwner && !isAdmin) {
          setError('Bạn không có quyền chỉnh sửa bài luyện nghe này.')
          return
        }
        setYoutubeUrl(`https://www.youtube.com/watch?v=${detail.youtubeVideoId}`)
        setTitle(detail.title || '')
        setDescription(detail.description || '')
        setHskLevel(detail.hskLevel || 1)
        setCategory(detail.category || 'HSK_3_0')
        setVisibility(detail.visibility || 'PRIVATE')
        setDurationSeconds(detail.durationSeconds || undefined)
        setCues(
          detail.cues.length > 0
            ? detail.cues.map((c) => ({
                localId: nextLocalId(),
                startSec: String(Number((c.startMs / 1000).toFixed(2))),
                endSec: String(Number((c.endMs / 1000).toFixed(2))),
                hanzi: c.hanzi || '',
                pinyin: c.pinyin || '',
                translationVi: c.translationVi || '',
              }))
            : [{ localId: nextLocalId(), startSec: '0', endSec: '3.5', hanzi: '', pinyin: '', translationVi: '' }]
        )
      })
      .catch((err: any) => {
        if (!ignore) {
          setError(err?.message || 'Không thể tải thông tin bài luyện nghe để chỉnh sửa.')
        }
      })
      .finally(() => {
        if (!ignore) setLoadingDetail(false)
      })

    return () => {
      ignore = true
    }
  }, [isEditMode, videoIdNum, user, isAdmin])

  // Mount live YouTube player whenever parsedYouTubeId changes
  useEffect(() => {
    if (!parsedYouTubeId) {
      setPlayerReady(false)
      setPlayerPlaying(false)
      setCurrentTimeSec(0)
      setPlayerDurationSec(0)
      return
    }

    let destroyed = false
    setPlayerReady(false)
    setPlayerPlaying(false)
    previewStopSecRef.current = null

    loadYouTubeApi().then(() => {
      if (destroyed || !playerHostRef.current || !window.YT?.Player) return
      playerHostRef.current.innerHTML = ''
      const host = document.createElement('div')
      host.style.width = '100%'
      host.style.height = '100%'
      playerHostRef.current.appendChild(host)

      playerRef.current = new window.YT.Player(host, {
        videoId: parsedYouTubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (e: any) => {
            if (destroyed) return
            setPlayerReady(true)
            const dur = e?.target?.getDuration?.()
            if (typeof dur === 'number' && dur > 0) {
              setPlayerDurationSec(dur)
            }
          },
          onStateChange: (e: any) => {
            if (destroyed) return
            const YTState = window.YT?.PlayerState
            if (!YTState) return
            setPlayerPlaying(e.data === YTState.PLAYING)
            const dur = e?.target?.getDuration?.()
            if (typeof dur === 'number' && dur > 0) {
              setPlayerDurationSec(dur)
            }
          },
        },
      })
    })

    return () => {
      destroyed = true
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        try {
          playerRef.current.destroy()
        } catch {
          // ignore destroy race
        }
        playerRef.current = null
      }
    }
  }, [parsedYouTubeId])

  // Poll playhead every 100ms for smooth timestamp snapping & cue preview auto-stop
  useEffect(() => {
    if (!playerReady) return
    pollTimerRef.current = window.setInterval(() => {
      const p = playerRef.current
      if (!p || typeof p.getCurrentTime !== 'function') return
      const cur = p.getCurrentTime()
      if (typeof cur === 'number' && !Number.isNaN(cur)) {
        setCurrentTimeSec(cur)
        if (previewStopSecRef.current !== null && cur >= previewStopSecRef.current - 0.05) {
          previewStopSecRef.current = null
          p.pauseVideo?.()
        }
      }
    }, 100)

    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [playerReady])

  const handleTogglePlay = () => {
    const p = playerRef.current
    if (!p || !playerReady) return
    previewStopSecRef.current = null
    if (playerPlaying) {
      p.pauseVideo?.()
    } else {
      p.setPlaybackRate?.(playbackRate)
      p.playVideo?.()
    }
  }

  const handleSeekRelative = (deltaSec: number) => {
    const p = playerRef.current
    if (!p || !playerReady) return
    previewStopSecRef.current = null
    const next = Math.max(0, (p.getCurrentTime?.() ?? 0) + deltaSec)
    p.seekTo?.(next, true)
    setCurrentTimeSec(next)
  }

  const handleChangeSpeed = (rate: number) => {
    setPlaybackRate(rate)
    playerRef.current?.setPlaybackRate?.(rate)
  }

  const handlePlayCueSegment = (cue: EditableCue) => {
    const p = playerRef.current
    if (!p || !playerReady) return
    const start = parseFloat(cue.startSec)
    const end = parseFloat(cue.endSec)
    if (Number.isNaN(start) || start < 0) return
    setActiveCueLocalId(cue.localId)
    previewStopSecRef.current = !Number.isNaN(end) && end > start ? end : null
    p.setPlaybackRate?.(playbackRate)
    p.seekTo?.(start, true)
    p.playVideo?.()
  }

  const getCurrentPlayerSec = (): string => {
    const cur = playerRef.current?.getCurrentTime?.()
    const val = typeof cur === 'number' && !Number.isNaN(cur) ? cur : currentTimeSec
    return String(Number(Math.max(0, val).toFixed(1)))
  }

  const mapInputsToEditable = (inputs: CueInput[]): EditableCue[] =>
    inputs.map((c) => ({
      localId: nextLocalId(),
      startSec: String(Number((c.startMs / 1000).toFixed(2))),
      endSec: String(Number((c.endMs / 1000).toFixed(2))),
      hanzi: c.hanzi || '',
      pinyin: c.pinyin || '',
      translationVi: c.translationVi || '',
    }))

  const handlePreviewYouTube = async () => {
    if (!user) return
    if (!youtubeUrl.trim()) {
      setError('Vui lòng dán đường dẫn video YouTube trước.')
      return
    }
    setPreviewLoading(true)
    setError(null)
    setNotice(null)
    try {
      const info = await previewYouTubeVideo(youtubeUrl.trim(), user.token)
      if (!title.trim() && info.title) {
        setTitle(info.title)
      }
      setNotice(`Đã nhận diện video YouTube (${info.youtubeVideoId})${info.authorName ? ` — Kênh: ${info.authorName}` : ''}.`)
    } catch (err: any) {
      setError(err?.message || 'Không thể nhận diện đường dẫn YouTube.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleExtractYouTubeCaptions = async () => {
    if (!user) return
    if (!youtubeUrl.trim()) {
      setError('Vui lòng nhập đường dẫn YouTube ở cột bên trái trước khi bóc tách phụ đề.')
      return
    }
    setExtracting(true)
    setError(null)
    setWarning(null)
    setNotice(null)
    setShowAudioFallbackHint(false)
    try {
      const res = await extractYouTubeCaptions(
        { youtubeUrl: youtubeUrl.trim(), preferredLang: 'zh', enrichWithAi },
        user.token
      )
      setCues(mapInputsToEditable(res.cues))
      if (res.durationSeconds && res.durationSeconds > 0) {
        setDurationSeconds(res.durationSeconds)
      }
      if (res.warning) {
        setWarning(res.warning)
      }
      setNotice(
        `Đã tự động bóc tách ${res.cues.length} câu lời thoại từ phụ đề YouTube (${res.language})${
          res.aiEnriched ? ' kèm Pinyin & Nghĩa tiếng Việt từ AI' : ''
        }.`
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể lấy phụ đề tự động từ video YouTube này.')
      setShowAudioFallbackHint(true)
    } finally {
      setExtracting(false)
    }
  }

  const handleTranscribeAudio = async () => {
    if (!user) return
    if (!selectedAudioFile) {
      setError('Vui lòng chọn tệp âm thanh (.mp3, .m4a, .wav, .mp4...) trước khi bấm bóc tách.')
      return
    }
    setExtracting(true)
    setError(null)
    setWarning(null)
    setNotice(null)
    setShowAudioFallbackHint(false)
    try {
      const res = await transcribeListeningAudio(selectedAudioFile, enrichWithAi, user.token)
      setCues(mapInputsToEditable(res.cues))
      if (res.durationSeconds && res.durationSeconds > 0) {
        setDurationSeconds(res.durationSeconds)
      }
      if (res.warning) {
        setWarning(res.warning)
      }
      setNotice(
        `AI đã bóc tách thành công ${res.cues.length} câu lời thoại kèm mốc thời gian từ "${selectedAudioFile.name}"${
          res.aiEnriched ? ' (đã điền Pinyin & Dịch Việt)' : ''
        }.`
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể bóc tách lời thoại từ tệp âm thanh này.')
    } finally {
      setExtracting(false)
    }
  }

  const handleImportSrtFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setSrtText(text)
    setNotice(`Đã nạp nội dung từ tệp "${file.name}". Bấm "Phân tích SRT/VTT" để đổ vào danh sách câu.`)
    e.target.value = ''
  }

  const handleParseSrt = async () => {
    if (!user) return
    if (!srtText.trim()) {
      setError('Vui lòng dán hoặc tải lên nội dung phụ đề định dạng .SRT / .VTT.')
      return
    }
    setExtracting(true)
    setError(null)
    setWarning(null)
    setNotice(null)
    try {
      const res = await enrichListeningCues({ srtText, enrichWithAi }, user.token)
      setCues(mapInputsToEditable(res.cues))
      setNotice(
        res.aiEnriched
          ? `Đã phân tích ${res.cues.length} câu từ phụ đề SRT/VTT và tự động điền Pinyin + Nghĩa tiếng Việt bằng AI.`
          : `Đã phân tích ${res.cues.length} câu lời thoại từ phụ đề SRT/VTT.`
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể phân tích phụ đề SRT/VTT.')
    } finally {
      setExtracting(false)
    }
  }

  const buildCueInputs = useCallback((): CueInput[] | null => {
    if (cues.length === 0) {
      setError('Bài nghe cần ít nhất 1 câu lời thoại có mốc thời gian.')
      return null
    }
    const result: CueInput[] = []
    for (let i = 0; i < cues.length; i++) {
      const row = cues[i]
      const startMs = Math.round(parseFloat(row.startSec) * 1000)
      const endMs = Math.round(parseFloat(row.endSec) * 1000)
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs < 0 || endMs <= startMs) {
        setError(`Câu số #${i + 1}: thời gian kết thúc phải lớn hơn thời gian bắt đầu (hiện tại ${row.startSec}s → ${row.endSec}s).`)
        return null
      }
      if (!row.hanzi.trim()) {
        setError(`Câu số #${i + 1}: vui lòng nhập nội dung chữ Hán.`)
        return null
      }
      result.push({
        startMs,
        endMs,
        hanzi: row.hanzi.trim(),
        pinyin: row.pinyin.trim(),
        translationVi: row.translationVi.trim(),
      })
    }
    return result
  }, [cues])

  const handleAiEnrichAll = async () => {
    if (!user) return
    const valid = buildCueInputs()
    if (!valid) return
    setAiEnriching(true)
    setError(null)
    setNotice(null)
    try {
      const res = await enrichListeningCues({ cues: valid, enrichWithAi: true }, user.token)
      setCues(mapInputsToEditable(res.cues))
      setNotice(
        res.aiEnriched
          ? 'AI đã tự động điền Pinyin và Nghĩa tiếng Việt cho các câu còn trống.'
          : 'Tất cả câu đã đầy đủ thông tin hoặc AI tạm thời chưa phản hồi.'
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể dùng AI điền Pinyin và dịch tiếng Việt.')
    } finally {
      setAiEnriching(false)
    }
  }

  const handleExportSrt = () => {
    const valid = buildCueInputs()
    if (!valid) return
    const srtContent = valid
      .map((c, idx) => `${idx + 1}\n${formatSrtTimestamp(c.startMs)} --> ${formatSrtTimestamp(c.endMs)}\n${c.hanzi}`)
      .join('\n\n')
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(title.trim() || 'listening-cues').replace(/[^a-zA-Z0-9\u4e00-\u9fff-_]+/g, '_')}.srt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleSave = async () => {
    if (!user) return
    setError(null)
    setNotice(null)
    if (!youtubeUrl.trim()) {
      setError('Vui lòng nhập đường dẫn video YouTube.')
      return
    }
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài luyện nghe.')
      return
    }
    const cueInputs = buildCueInputs()
    if (!cueInputs) return

    const computedDuration =
      playerDurationSec > 0
        ? Math.round(playerDurationSec)
        : durationSeconds && durationSeconds > 0
          ? durationSeconds
          : undefined

    setSubmitting(true)
    try {
      const payload = {
        youtubeUrl: youtubeUrl.trim(),
        title: title.trim(),
        description: description.trim() || undefined,
        hskLevel,
        category,
        visibility: isAdmin ? visibility : ('PRIVATE' as const),
        durationSeconds: computedDuration,
        cues: cueInputs,
      }

      if (isEditMode && videoIdNum) {
        const updated = await updateListeningVideo(videoIdNum, payload, user.token)
        setCues(mapInputsToEditable(updated.cues))
        setNotice(`Đã lưu thay đổi bài nghe "${updated.title}" thành công!`)
      } else {
        const created = await createListeningVideo(payload, user.token)
        navigate(`/listening/studio/${created.id}`, { replace: true })
        setNotice(`Đã tạo bài nghe "${created.title}" thành công!`)
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu bài luyện nghe. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const updateCueField = (localId: string, field: keyof Omit<EditableCue, 'localId'>, value: string) => {
    setCues((prev) => prev.map((c) => (c.localId === localId ? { ...c, [field]: value } : c)))
  }

  const addCueAtPlayhead = () => {
    const startVal = Number(getCurrentPlayerSec())
    const newCue: EditableCue = {
      localId: nextLocalId(),
      startSec: String(startVal),
      endSec: String(Number((startVal + 3.5).toFixed(1))),
      hanzi: '',
      pinyin: '',
      translationVi: '',
    }
    setCues((prev) => [...prev, newCue])
    setActiveCueLocalId(newCue.localId)
  }

  const insertCueBelow = (idx: number) => {
    const cur = cues[idx]
    const nextStart = parseFloat(cur.endSec) || 0
    const nextCue = cues[idx + 1]
    const nextEnd =
      nextCue && parseFloat(nextCue.startSec) > nextStart + 0.5
        ? Number(parseFloat(nextCue.startSec).toFixed(1))
        : Number((nextStart + 3.5).toFixed(1))

    const inserted: EditableCue = {
      localId: nextLocalId(),
      startSec: String(Number(nextStart.toFixed(1))),
      endSec: String(nextEnd),
      hanzi: '',
      pinyin: '',
      translationVi: '',
    }
    setCues((prev) => [...prev.slice(0, idx + 1), inserted, ...prev.slice(idx + 1)])
    setActiveCueLocalId(inserted.localId)
  }

  const mergeWithNextCue = (idx: number) => {
    if (idx < 0 || idx >= cues.length - 1) return
    const first = cues[idx]
    const second = cues[idx + 1]
    const merged: EditableCue = {
      localId: first.localId,
      startSec: first.startSec,
      endSec: second.endSec,
      hanzi: `${first.hanzi.trim()}${first.hanzi.trim() && second.hanzi.trim() ? ' ' : ''}${second.hanzi.trim()}`,
      pinyin: `${first.pinyin.trim()}${first.pinyin.trim() && second.pinyin.trim() ? ' ' : ''}${second.pinyin.trim()}`,
      translationVi: `${first.translationVi.trim()}${first.translationVi.trim() && second.translationVi.trim() ? ' ' : ''}${second.translationVi.trim()}`,
    }
    setCues((prev) => [...prev.slice(0, idx), merged, ...prev.slice(idx + 2)])
  }

  const removeCue = (localId: string) => {
    setCues((prev) => (prev.length > 1 ? prev.filter((c) => c.localId !== localId) : prev))
  }

  const sortCuesByTime = () => {
    setCues((prev) =>
      [...prev].sort((a, b) => (parseFloat(a.startSec) || 0) - (parseFloat(b.startSec) || 0))
    )
  }

  const totalCueSpanSec = useMemo(() => {
    return cues.reduce((max, c) => {
      const end = parseFloat(c.endSec)
      return !Number.isNaN(end) && end > max ? end : max
    }, 0)
  }, [cues])

  if (loadingDetail) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-slate-600 text-sm font-bold">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>Đang tải Listening Studio...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* STICKY STUDIO TOP HEADER */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/listening')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kho luyện nghe</span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate m-0">
                  {isEditMode ? 'Listening Studio — Chỉnh sửa bài nghe' : 'Listening Studio — Tạo bài nghe mới'}
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-extrabold">
                  HSK {hskLevel}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                    visibility === 'PUBLIC'
                      ? 'bg-sky-50 border border-sky-200 text-sky-700'
                      : 'bg-amber-50 border border-amber-200 text-amber-700'
                  }`}
                >
                  {visibility === 'PUBLIC' ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  <span>{visibility === 'PUBLIC' ? 'Công khai' : isAdmin ? 'Đang ẩn' : 'Cá nhân'}</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 m-0 mt-0.5">
                {cues.length} câu lời thoại • Tổng thời lượng ước tính {formatClock(playerDurationSec || totalCueSpanSec)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isEditMode && videoIdNum && (
              <button
                type="button"
                onClick={() => navigate(`/listening/videos/${videoIdNum}`)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5 text-emerald-600" />
                <span>Xem trang học</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportSrt}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              title="Tải về danh sách lời thoại hiện tại dưới định dạng phụ đề .SRT"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất .SRT</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-sm cursor-pointer transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isEditMode ? 'Lưu thay đổi' : 'Tạo bài luyện nghe'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ALERTS */}
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4 space-y-2.5">
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {showAudioFallbackHint && (
              <button
                type="button"
                onClick={() => {
                  setExtractTab('AUDIO_AI')
                  setError(null)
                  setShowAudioFallbackHint(false)
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                <FileAudio className="w-3.5 h-3.5" />
                <span>Chuyển sang Bóc tách Audio AI</span>
              </button>
            )}
          </div>
        )}

        {warning && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-semibold flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{warning}</span>
            </div>
            <button
              type="button"
              onClick={() => setWarning(null)}
              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        )}

        {notice && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        )}
      </div>

      {/* MAIN 2-COLUMN FULL-PAGE STUDIO */}
      <main className="max-w-[1440px] w-full mx-auto flex-1 px-4 sm:px-6 py-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN (5/12): LIVE YOUTUBE PLAYER + METADATA (STICKY) */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            {/* 1. Live YouTube Studio Player */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <Video className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 m-0">Trình phát đối chiếu trực tiếp</h2>
                    <p className="text-[11px] text-slate-500 m-0">Phát video &amp; ghim mốc thời gian chính xác từng 0.1s</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-emerald-400 font-mono text-xs font-extrabold">
                  {formatClock(currentTimeSec)}
                  {playerDurationSec > 0 ? ` / ${formatClock(playerDurationSec)}` : ''}
                </span>
              </div>

              <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                {parsedYouTubeId ? (
                  <div ref={playerHostRef} className="w-full h-full" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-6 text-center gap-2">
                    <Video className="w-8 h-8 opacity-60" />
                    <span className="text-xs font-semibold">
                      Dán đường dẫn YouTube bên dưới để xem và căn chỉnh mốc thời gian trực tiếp
                    </span>
                  </div>
                )}
              </div>

              {/* Studio Transport Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!playerReady}
                    onClick={() => handleSeekRelative(-2)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 text-xs font-bold cursor-pointer"
                    title="Tua lùi 2 giây"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                    <span>-2s</span>
                  </button>

                  <button
                    type="button"
                    disabled={!playerReady}
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {playerPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{playerPlaying ? 'Tạm dừng' : 'Phát'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!playerReady}
                    onClick={() => handleSeekRelative(2)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 text-xs font-bold cursor-pointer"
                    title="Tua tới 2 giây"
                  >
                    <span>+2s</span>
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Tốc độ phát Studio"
                    value={playbackRate}
                    onChange={(e) => handleChangeSpeed(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold cursor-pointer focus:outline-none focus:border-emerald-500"
                  >
                    {PLAYBACK_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}x
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={addCueAtPlayhead}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-extrabold cursor-pointer"
                    title="Tạo câu mới bắt đầu tại mốc video đang chạy"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm câu tại {formatClock(currentTimeSec)}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Video Metadata Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="studio-youtube-url" className="text-xs font-extrabold text-slate-700">
                    Đường dẫn video YouTube *
                  </label>
                  {parsedYouTubeId && (
                    <a
                      href={`https://www.youtube.com/watch?v=${parsedYouTubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 hover:text-sky-700"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Mở trên YouTube</span>
                    </a>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    id="studio-youtube-url"
                    type="text"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handlePreviewYouTube()}
                    disabled={previewLoading}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer inline-flex items-center gap-1"
                  >
                    {previewLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Nhận diện</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="studio-title" className="block text-xs font-extrabold text-slate-700">
                  Tiêu đề bài luyện nghe *
                </label>
                <input
                  id="studio-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: HSK 1 (3.0) - Bài 1: Xin chào (你好)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="studio-desc" className="block text-xs font-extrabold text-slate-700">
                  Mô tả ngắn
                </label>
                <textarea
                  id="studio-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả trọng tâm ngữ pháp, từ vựng hoặc tình huống giao tiếp trong bài nghe..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="studio-hsk" className="block text-xs font-extrabold text-slate-700">
                    Cấp độ HSK
                  </label>
                  <select
                    id="studio-hsk"
                    value={hskLevel}
                    onChange={(e) => setHskLevel(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:border-emerald-500"
                  >
                    {[1, 2, 3, 4, 5, 6].map((lv) => (
                      <option key={lv} value={lv}>
                        HSK {lv}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="studio-cat" className="block text-xs font-extrabold text-slate-700">
                    Chủ đề
                  </label>
                  <select
                    id="studio-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ListeningVideoCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isAdmin ? (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibility('PUBLIC')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                      visibility === 'PUBLIC'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span>Công khai toàn hệ thống</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('PRIVATE')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                      visibility === 'PRIVATE'
                        ? 'border-amber-500 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Đang ẩn (Chỉ Admin thấy)</span>
                  </button>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Video tự tạo được lưu ở chế độ cá nhân (chỉ mình bạn nhìn thấy).</span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (7/12): AUTO-EXTRACTION PIPELINE + SPACIOUS CUE TIMELINE */}
          <div className="lg:col-span-7 space-y-4">
            {/* 1. 3-Layer Auto-Extraction Panel */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 m-0 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>Tự động bóc tách lời thoại &amp; mốc thời gian</span>
                  </h2>
                  <p className="text-xs text-slate-500 m-0 mt-0.5">
                    Chọn 1 trong 3 cách để tạo nhanh danh sách câu thoại, sau đó tinh chỉnh trực tiếp bên dưới
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={enrichWithAi}
                    onChange={(e) => setEnrichWithAi(e.target.checked)}
                    className="rounded accent-emerald-600"
                  />
                  <span>Tự điền Pinyin &amp; Dịch Việt (AI)</span>
                </label>
              </div>

              {/* 3 Tabs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setExtractTab('YOUTUBE_CC')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                    extractTab === 'YOUTUBE_CC'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Subtitles className="w-4 h-4" />
                  <span>1. Phụ đề YouTube</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExtractTab('AUDIO_AI')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                    extractTab === 'AUDIO_AI'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileAudio className="w-4 h-4" />
                  <span>2. Audio AI (Whisper)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExtractTab('SRT')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                    extractTab === 'SRT'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>3. Tệp / Dán SRT</span>
                </button>
              </div>

              {/* Tab Content */}
              {extractTab === 'YOUTUBE_CC' && (
                <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[220px]">
                    <div className="text-xs font-extrabold text-emerald-900">
                      Bóc tách 1-click trực tiếp từ phụ đề CC / Auto-Caption của video YouTube
                    </div>
                    <p className="text-[11px] text-emerald-800/80 m-0 leading-relaxed">
                      Hệ thống tự tìm phụ đề tiếng Trung (ưu tiên phụ đề thủ công), tự gộp câu tự nhiên và sinh Pinyin + nghĩa tiếng Việt. Nếu video không có CC, bạn chỉ cần chuyển sang tab <strong>Audio AI</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={extracting || !parsedYouTubeId}
                    onClick={() => void handleExtractYouTubeCaptions()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
                  >
                    {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Subtitles className="w-4 h-4" />}
                    <span>Lấy phụ đề YouTube ngay</span>
                  </button>
                </div>
              )}

              {extractTab === 'AUDIO_AI' && (
                <div className="rounded-xl bg-sky-50/50 border border-sky-200/80 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold text-sky-900">
                        Nhận diện giọng nói AI (Groq Whisper / OpenAI Whisper / Gemini Audio)
                      </div>
                      <p className="text-[11px] text-sky-800/80 m-0">
                        Tải lên file audio giáo trình (.mp3, .m4a, .wav, .mp4, tối đa 25MB) — chạy chuẩn 100% kể cả khi video YouTube không có phụ đề CC.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="flex-1 min-w-[220px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-dashed border-sky-300 bg-white hover:bg-sky-50/40 cursor-pointer transition-colors">
                      <Upload className="w-4 h-4 text-sky-600 shrink-0" />
                      <span className="text-xs font-bold text-slate-700 truncate">
                        {selectedAudioFile
                          ? `${selectedAudioFile.name} (${(selectedAudioFile.size / (1024 * 1024)).toFixed(2)} MB)`
                          : 'Chọn tệp âm thanh (.mp3, .m4a, .wav, .webm, .mp4)...'}
                      </span>
                      <input
                        type="file"
                        accept=".mp3,.m4a,.wav,.webm,.ogg,.mp4,.mpeg,.mpga,.flac,.aac,audio/*,video/mp4"
                        onChange={(e) => setSelectedAudioFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={extracting || !selectedAudioFile}
                      onClick={() => void handleTranscribeAudio()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
                    >
                      {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      <span>Bóc tách bằng AI</span>
                    </button>
                  </div>
                </div>
              )}

              {extractTab === 'SRT' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 font-semibold">
                      Dán trực tiếp nội dung phụ đề hoặc chọn tệp <code>.srt</code> / <code>.vtt</code> từ máy tính:
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Tải tệp .SRT / .VTT</span>
                      <input
                        type="file"
                        accept=".srt,.vtt,.txt"
                        onChange={(e) => void handleImportSrtFile(e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <textarea
                    rows={5}
                    value={srtText}
                    onChange={(e) => setSrtText(e.target.value)}
                    placeholder={SAMPLE_SRT}
                    className="w-full p-3 rounded-xl border border-slate-200 font-mono text-xs focus:outline-none focus:border-emerald-500"
                  />

                  <button
                    type="button"
                    disabled={extracting || !srtText.trim()}
                    onClick={() => void handleParseSrt()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                    <span>Phân tích SRT/VTT sang danh sách câu</span>
                  </button>
                </div>
              )}
            </section>

            {/* 2. Spacious Cue Timeline Editor */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 m-0">
                    Biên tập từng câu lời thoại ({cues.length} câu)
                  </h2>
                  <p className="text-[11px] text-slate-500 m-0 mt-0.5">
                    Bấm biểu tượng <span className="font-bold text-slate-700">Phát</span> để nghe thử đúng đoạn câu, bấm biểu tượng <span className="font-bold text-slate-700">Đồng hồ</span> để ghim mốc video đang chạy
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={aiEnriching || cues.length === 0}
                    onClick={() => void handleAiEnrichAll()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
                  >
                    {aiEnriching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>AI điền Pinyin &amp; Dịch Việt</span>
                  </button>

                  <button
                    type="button"
                    onClick={sortCuesByTime}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold cursor-pointer"
                    title="Sắp xếp các câu theo thứ tự thời gian tăng dần"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Sắp xếp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => insertCueBelow(cues.length - 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm câu</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {cues.map((cue, idx) => {
                  const startNum = parseFloat(cue.startSec)
                  const endNum = parseFloat(cue.endSec)
                  const invalidTime = Number.isNaN(startNum) || Number.isNaN(endNum) || startNum < 0 || endNum <= startNum
                  const durLabel = !invalidTime ? `${(endNum - startNum).toFixed(1)}s` : 'Lỗi mốc'
                  const isActive = activeCueLocalId === cue.localId

                  return (
                    <div
                      key={cue.localId}
                      onClick={() => setActiveCueLocalId(cue.localId)}
                      className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                        invalidTime
                          ? 'bg-rose-50/40 border-rose-300'
                          : isActive
                            ? 'bg-emerald-50/35 border-emerald-400 ring-1 ring-emerald-200'
                            : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Row 1: Index + Play Segment + Start/End Snap + Quick Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-xs font-extrabold font-mono">
                            #{idx + 1}
                          </span>

                          <button
                            type="button"
                            disabled={!playerReady || invalidTime}
                            onClick={(e) => {
                              e.stopPropagation()
                              handlePlayCueSegment(cue)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                            title="Nghe thử đúng đoạn câu này trên video"
                          >
                            <Play className="w-3 h-3" />
                            <span>Nghe thử</span>
                          </button>

                          {/* Start sec + snap */}
                          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={cue.startSec}
                              onChange={(e) => updateCueField(cue.localId, 'startSec', e.target.value)}
                              className="w-16 px-2 py-1 text-xs font-mono text-center focus:outline-none"
                              title="Giây bắt đầu"
                            />
                            <button
                              type="button"
                              disabled={!playerReady}
                              onClick={(e) => {
                                e.stopPropagation()
                                updateCueField(cue.localId, 'startSec', getCurrentPlayerSec())
                              }}
                              className="px-1.5 py-1 bg-slate-50 hover:bg-sky-50 text-slate-500 hover:text-sky-700 border-l border-slate-200 disabled:opacity-40 cursor-pointer"
                              title="Ghim mốc bắt đầu theo vị trí video đang phát"
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="text-xs font-bold text-slate-400">→</span>

                          {/* End sec + snap */}
                          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              value={cue.endSec}
                              onChange={(e) => updateCueField(cue.localId, 'endSec', e.target.value)}
                              className="w-16 px-2 py-1 text-xs font-mono text-center focus:outline-none"
                              title="Giây kết thúc"
                            />
                            <button
                              type="button"
                              disabled={!playerReady}
                              onClick={(e) => {
                                e.stopPropagation()
                                updateCueField(cue.localId, 'endSec', getCurrentPlayerSec())
                              }}
                              className="px-1.5 py-1 bg-slate-50 hover:bg-sky-50 text-slate-500 hover:text-sky-700 border-l border-slate-200 disabled:opacity-40 cursor-pointer"
                              title="Ghim mốc kết thúc theo vị trí video đang phát"
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                              invalidTime ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {durLabel}
                          </span>
                        </div>

                        {/* Quick Row Actions */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              insertCueBelow(idx)
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer transition-colors"
                            title="Chèn 1 câu mới ngay bên dưới"
                          >
                            <ListPlus className="w-4 h-4" />
                          </button>

                          {idx < cues.length - 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                mergeWithNextCue(idx)
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-sky-700 hover:bg-sky-50 cursor-pointer transition-colors"
                              title="Gộp câu này với câu bên dưới"
                            >
                              <Merge className="w-4 h-4" />
                            </button>
                          )}

                          {cues.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                removeCue(cue.localId)
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                              title="Xóa câu này"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Hanzi */}
                      <input
                        type="text"
                        value={cue.hanzi}
                        onChange={(e) => updateCueField(cue.localId, 'hanzi', e.target.value)}
                        placeholder="Nhập nội dung chữ Hán (VD: AI小语，你好！)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm sm:text-base font-bold hanzi text-slate-900 focus:outline-none focus:border-emerald-500"
                      />

                      {/* Row 3: Pinyin + Vietnamese Translation */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={cue.pinyin}
                          onChange={(e) => updateCueField(cue.localId, 'pinyin', e.target.value)}
                          placeholder="Pinyin có dấu thanh điệu (VD: Nǐ hǎo)"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-sky-800 focus:outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          value={cue.translationVi}
                          onChange={(e) => updateCueField(cue.localId, 'translationVi', e.target.value)}
                          placeholder="Bản dịch nghĩa tiếng Việt"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => insertCueBelow(cues.length - 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm câu mới ở cuối</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isEditMode ? 'Lưu thay đổi' : 'Tạo bài luyện nghe'}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}

export default ListeningVideoStudioPage

