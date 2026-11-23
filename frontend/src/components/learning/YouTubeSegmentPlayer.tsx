import React, { useEffect, useRef, useState, useCallback } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  Repeat,
  Volume2,
  AlertTriangle,
} from 'lucide-react'
import type { ListeningVideoCue } from '../../api/listeningVideo'

declare global {
  interface Window {
    YT?: any
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytApiPromise: Promise<void> | null = null

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.YT && window.YT.Player) return Promise.resolve()
  if (ytApiPromise) return ytApiPromise

  ytApiPromise = new Promise<void>((resolve) => {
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
  return ytApiPromise
}

interface YouTubeSegmentPlayerProps {
  youtubeVideoId: string
  activeCue: ListeningVideoCue | null
  replayNonce: number
  onRevealNextChar?: () => void
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5]

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export const YouTubeSegmentPlayer: React.FC<YouTubeSegmentPlayerProps> = ({
  youtubeVideoId,
  activeCue,
  replayNonce,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const timerRef = useRef<number | null>(null)
  const activeCueRef = useRef<ListeningVideoCue | null>(activeCue)
  const loopRef = useRef<boolean>(false)

  const [isReady, setIsReady] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [loopSegment, setLoopSegment] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [segmentElapsedSec, setSegmentElapsedSec] = useState(0)
  const [ytError, setYtError] = useState(false)

  useEffect(() => {
    activeCueRef.current = activeCue
  }, [activeCue])

  useEffect(() => {
    loopRef.current = loopSegment
  }, [loopSegment])

  // Fallback TTS zh-CN cho phát âm mẫu từng câu khi video YouTube bị lỗi hoặc người học muốn nghe chậm rõ chữ
  const speakCueTts = useCallback(
    (text?: string) => {
      if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'zh-CN'
      utterance.rate = Math.min(1.5, Math.max(0.5, playbackRate))
      utterance.onstart = () => setIsPlaying(true)
      utterance.onend = () => setIsPlaying(false)
      utterance.onerror = () => setIsPlaying(false)
      window.speechSynthesis.speak(utterance)
    },
    [playbackRate]
  )

  // Khởi tạo YouTube IFrame Player
  useEffect(() => {
    let destroyed = false
    setIsReady(false)
    setYtError(false)

    loadYouTubeIframeApi().then(() => {
      if (destroyed || !containerRef.current || !window.YT?.Player) return
      containerRef.current.innerHTML = ''
      const hostEl = document.createElement('div')
      hostEl.style.width = '100%'
      hostEl.style.height = '100%'
      containerRef.current.appendChild(hostEl)

      playerRef.current = new window.YT.Player(hostEl, {
        videoId: youtubeVideoId,
        width: '100%',
        height: '100%',
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          cc_load_policy: 0,
        },
        events: {
          onReady: () => {
            if (!destroyed) {
              setIsReady(true)
            }
          },
          onStateChange: (event: any) => {
            if (destroyed) return
            const YTState = window.YT?.PlayerState
            if (!YTState) return
            setIsPlaying(event.data === YTState.PLAYING)
          },
          onError: () => {
            if (!destroyed) {
              setYtError(true)
              setIsPlaying(false)
            }
          },
        },
      })
    })

    return () => {
      destroyed = true
      if (timerRef.current) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        try {
          playerRef.current.destroy()
        } catch {
          // ignore destroy race
        }
        playerRef.current = null
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [youtubeVideoId])

  // Theo dõi mốc thời gian mỗi 100ms để tự động dừng hoặc lặp lại đúng hết câu (endMs)
  useEffect(() => {
    if (!isReady || ytError) return

    timerRef.current = window.setInterval(() => {
      const player = playerRef.current
      const cue = activeCueRef.current
      if (!player || !cue || typeof player.getCurrentTime !== 'function') return

      const currentSec = player.getCurrentTime()
      const startSec = cue.startMs / 1000
      const endSec = cue.endMs / 1000
      const durationSec = Math.max(0.5, endSec - startSec)

      setSegmentElapsedSec(Math.min(durationSec, Math.max(0, currentSec - startSec)))

      const state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1
      const isPlayingNow = window.YT?.PlayerState && state === window.YT.PlayerState.PLAYING

      if (isPlayingNow && currentSec >= endSec - 0.05) {
        if (loopRef.current) {
          player.seekTo(startSec, true)
          player.playVideo()
        } else {
          player.pauseVideo()
          setSegmentElapsedSec(durationSec)
        }
      }
    }, 100)

    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }, [isReady, ytError])

  // Nhảy tới đúng câu và phát mỗi khi chọn câu mới hoặc bấm Nghe lại (Ctrl)
  const playCurrentSegment = useCallback(() => {
    const cue = activeCueRef.current
    if (!cue) return
    setSegmentElapsedSec(0)

    if (ytError || !isReady || !playerRef.current) {
      speakCueTts(cue.hanzi)
      return
    }

    try {
      playerRef.current.setPlaybackRate(playbackRate)
      playerRef.current.seekTo(cue.startMs / 1000, true)
      playerRef.current.playVideo()
    } catch {
      speakCueTts(cue.hanzi)
    }
  }, [isReady, playbackRate, speakCueTts, ytError])

  useEffect(() => {
    if (replayNonce > 0) {
      playCurrentSegment()
    }
  }, [replayNonce, playCurrentSegment])

  const handleTogglePlayPause = () => {
    const cue = activeCueRef.current
    if (!cue) return
    if (ytError || !isReady || !playerRef.current) {
      speakCueTts(cue.hanzi)
      return
    }

    if (isPlaying) {
      playerRef.current.pauseVideo()
    } else {
      const currentSec = playerRef.current.getCurrentTime?.() ?? 0
      const startSec = cue.startMs / 1000
      const endSec = cue.endMs / 1000
      if (currentSec < startSec || currentSec >= endSec - 0.1) {
        playerRef.current.seekTo(startSec, true)
      }
      playerRef.current.setPlaybackRate(playbackRate)
      playerRef.current.playVideo()
    }
  }

  const handleChangeSpeed = (rate: number) => {
    setPlaybackRate(rate)
    if (playerRef.current && typeof playerRef.current.setPlaybackRate === 'function') {
      try {
        playerRef.current.setPlaybackRate(rate)
      } catch {
        // ignore
      }
    }
  }

  const segmentDurationSec = activeCue ? Math.max(1, (activeCue.endMs - activeCue.startMs) / 1000) : 1
  const segmentPercent = Math.min(100, Math.max(0, (segmentElapsedSec / segmentDurationSec) * 100))

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col gap-3.5">
      {/* YouTube 16:9 Container */}
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
        <div ref={containerRef} className="w-full h-full" />
        {ytError && (
          <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-5 text-center text-white">
            <AlertTriangle className="w-8 h-8 text-amber-400 mb-2" />
            <div className="text-sm font-extrabold">Video YouTube không khả dụng hoặc bị chặn nhúng</div>
            <p className="text-xs text-slate-300 mt-1 max-w-xs">
              Hệ thống đã tự động chuyển sang giọng đọc bản xứ tiếng Trung (zh-CN) để bạn vẫn luyện nghe chép chính tả bình thường.
            </p>
            <button
              type="button"
              onClick={() => speakCueTts(activeCue?.hanzi)}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Phát giọng đọc câu này</span>
            </button>
          </div>
        )}
      </div>

      {/* Controls Bar (Vocapy-style: Nghe lại, Phát/Dừng, Lặp lại, Tốc độ, Đọc mẫu TTS) */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={playCurrentSegment}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
          title="Nghe lại câu hiện tại (Phím Ctrl)"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Nghe lại</span>
        </button>

        <button
          type="button"
          onClick={handleTogglePlayPause}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer transition-colors"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{isPlaying ? 'Tạm dừng' : 'Phát'}</span>
        </button>

        <button
          type="button"
          onClick={() => setLoopSegment((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
            loopSegment
              ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
          }`}
          title="Tự động lặp lại liên tục câu đang chọn"
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>Lặp lại</span>
        </button>

        <select
          aria-label="Tốc độ phát"
          value={playbackRate}
          onChange={(e) => handleChangeSpeed(Number(e.target.value))}
          className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold cursor-pointer focus:outline-none focus:border-emerald-500"
        >
          {PLAYBACK_RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => speakCueTts(activeCue?.hanzi)}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold cursor-pointer transition-colors"
          title="Đọc chậm chuẩn giọng phổ thông Trung Quốc (zh-CN)"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>Đọc mẫu</span>
        </button>
      </div>

      {/* Segment Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono font-bold text-slate-500">
          <span>
            {formatSeconds(segmentElapsedSec)} / {formatSeconds(segmentDurationSec)}
          </span>
          {activeCue && (
            <span className="text-slate-400">
              Mốc video: {formatSeconds(activeCue.startMs / 1000)} – {formatSeconds(activeCue.endMs / 1000)}
            </span>
          )}
        </div>
        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-150"
            style={{ width: `${segmentPercent}%` }}
          />
        </div>
      </div>

      {/* Keyboard Shortcuts Footer */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
        <span className="inline-flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono font-bold text-slate-700">
            Ctrl
          </kbd>
          <span>để nghe lại</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono font-bold text-slate-700">
            Ctrl + Space
          </kbd>
          <span>để hiện từ tiếp theo</span>
        </span>
      </div>
    </div>
  )
}

