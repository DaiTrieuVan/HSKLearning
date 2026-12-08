import React, { useEffect, useRef, useState } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Volume1,
  VolumeX,
  AlertCircle,
  RefreshCw,
  Gauge,
  Headphones,
} from 'lucide-react'

interface AudioPlayerProps {
  src: string
  title?: string
  autoPlay?: boolean
  className?: string
  variant?: 'dark' | 'light'
  compact?: boolean
  onErrorOccurred?: (err: string) => void
  onLoadedSuccess?: () => void
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  src,
  title,
  autoPlay = false,
  className = '',
  variant = 'dark',
  compact = false,
  onErrorOccurred,
  onLoadedSuccess,
}) => {
  const isLight = variant === 'light'
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isMuted, setIsMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1.0)
  const [hasError, setHasError] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  // Reset audio khi src thay đổi
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.load()
    }
  }, [src])

  const handleLoadStart = () => {
    setHasError(false)
    setErrorMessage('')
    setIsPlaying(false)
    setCurrentTime(0)
    setIsLoading(true)
  }

  const togglePlay = () => {
    if (!audioRef.current || hasError) return

    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          handleAudioError('Không thể phát âm thanh: ' + (err?.message || 'Lỗi thiết bị âm thanh'))
        })
    }
  }

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime)
    }
  }

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0)
      setIsLoading(false)
      setHasError(false)
      if (onLoadedSuccess) {
        onLoadedSuccess()
      }
    }
  }

  const handleEnded = () => {
    setIsPlaying(false)
    setCurrentTime(0)
  }

  // HTT-10-CN-001-TC-02: Bắt lỗi khi tệp audio không tải được hoặc đường dẫn sai
  const handleAudioError = (customMsg?: string) => {
    setIsLoading(false)
    setIsPlaying(false)
    setHasError(true)
    const msg =
      customMsg ||
      'Không thể phát tệp âm thanh này. Vui lòng kiểm tra kết nối mạng hoặc thử lại sau.'
    setErrorMessage(msg)
    if (onErrorOccurred) {
      onErrorOccurred(msg)
    }
  }

  const handleRetry = () => {
    setHasError(false)
    setErrorMessage('')
    setIsLoading(true)
    if (audioRef.current) {
      audioRef.current.load()
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true)
          if (onLoadedSuccess) {
            onLoadedSuccess()
          }
        })
        .catch(() => {
          handleAudioError('Thử lại thất bại. Tệp âm thanh không khả dụng trên máy chủ.')
        })
    }
  }

  const handleRewind5s = () => {
    if (!audioRef.current) return
    audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5)
    setCurrentTime(audioRef.current.currentTime)
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value)
    setCurrentTime(time)
    if (audioRef.current) {
      audioRef.current.currentTime = time
    }
  }

  const handleSpeedChange = (speed: number) => {
    setPlaybackRate(speed)
    if (audioRef.current) {
      audioRef.current.playbackRate = speed
    }
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value)
    setVolume(val)
    setIsMuted(val === 0)
    if (audioRef.current) {
      audioRef.current.volume = val
      audioRef.current.muted = val === 0
    }
  }

  const toggleMute = () => {
    if (!audioRef.current) return
    const nextMuted = !isMuted
    setIsMuted(nextMuted)
    audioRef.current.muted = nextMuted
  }

  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return '00:00'
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  const speedOptions = [0.75, 1.0, 1.25, 1.5]

  if (compact) {
    return (
      <div
        className={`rounded-xl border p-2.5 sm:p-3 ${
          isLight
            ? 'border-slate-200 bg-white text-slate-800 shadow-2xs'
            : 'border-slate-700 bg-slate-900 text-white shadow-sm'
        } ${className}`}
      >
        <audio
          ref={audioRef}
          src={src}
          autoPlay={autoPlay}
          onLoadStart={handleLoadStart}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={handleEnded}
          onError={() => handleAudioError()}
        />

        {hasError ? (
          <div
            className={`rounded-lg border p-2.5 flex items-start gap-2.5 ${
              isLight
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <AlertCircle
              className={`mt-0.5 h-4 w-4 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`}
            />
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-xs font-medium m-0">{errorMessage}</p>
              <button
                type="button"
                onClick={handleRetry}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  isLight
                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-200'
                    : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                }`}
              >
                <RefreshCw className="h-3 w-3" />
                <span>Thử tải lại audio</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Hàng 1: Play + Tua 5s + Scrubber + Thời gian */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                disabled={isLoading}
                title={isPlaying ? 'Tạm dừng' : 'Phát audio'}
                className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs transition active:scale-95 disabled:opacity-50 cursor-pointer ${
                  isLight
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-500 hover:bg-indigo-400'
                }`}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={handleRewind5s}
                title="Tua lùi 5 giây"
                disabled={isLoading}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition disabled:opacity-40 cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                <input
                  type="range"
                  min="0"
                  max={duration || 100}
                  value={currentTime}
                  onChange={handleSeek}
                  disabled={isLoading || duration === 0}
                  aria-label="Tiến độ âm thanh"
                  className={`h-1.5 w-full cursor-pointer appearance-none rounded-lg transition disabled:cursor-not-allowed ${
                    isLight
                      ? 'bg-slate-200 accent-emerald-600 hover:bg-slate-300'
                      : 'bg-slate-700/60 accent-indigo-400 hover:bg-slate-700'
                  }`}
                />
                <div
                  className={`flex justify-between text-[10px] font-mono tabular-nums leading-none ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>
            </div>

            {/* Hàng 2: Tên audio gọn + Tốc độ phát (+ Âm lượng trên desktop) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
              <div className="flex items-center gap-1.5 min-w-0">
                <Headphones className={`h-3.5 w-3.5 shrink-0 ${isLight ? 'text-emerald-600' : 'text-indigo-400'}`} />
                <span className={`text-[11px] font-semibold truncate ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {title || 'Audio luyện nghe'}
                </span>
                {isPlaying && (
                  <span className="inline-flex items-end gap-0.5 ml-1 shrink-0" aria-hidden="true">
                    <span className={`h-2 w-0.5 animate-pulse rounded-full ${isLight ? 'bg-emerald-500' : 'bg-indigo-400'}`} />
                    <span className={`h-3 w-0.5 animate-pulse rounded-full delay-75 ${isLight ? 'bg-emerald-400' : 'bg-indigo-300'}`} />
                    <span className={`h-2.5 w-0.5 animate-pulse rounded-full delay-150 ${isLight ? 'bg-emerald-500' : 'bg-indigo-400'}`} />
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  className={`inline-flex items-center gap-0.5 rounded-lg p-0.5 ${
                    isLight ? 'bg-slate-50 border border-slate-200' : 'bg-white/5'
                  }`}
                >
                  {speedOptions.map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => handleSpeedChange(speed)}
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                        playbackRate === speed
                          ? isLight
                            ? 'bg-emerald-600 text-white'
                            : 'bg-indigo-500 text-white'
                          : isLight
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {speed}x
                    </button>
                  ))}
                </div>

                {/* Volume slider chỉ hiện trên màn hình >= sm (mobile dùng phím âm lượng cứng) */}
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMute}
                    title={isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
                    className={`transition cursor-pointer ${
                      isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5 text-rose-500" />
                    ) : volume < 0.5 ? (
                      <Volume1 className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    aria-label="Âm lượng"
                    className={`h-1.5 w-14 cursor-pointer appearance-none rounded-lg ${
                      isLight ? 'bg-slate-200 accent-emerald-600' : 'bg-slate-700/60 accent-indigo-400'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 ${
        isLight
          ? 'border-slate-200 bg-slate-50 text-slate-800 shadow-xs'
          : 'border-slate-200/80 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl'
      } ${className}`}
    >
      <audio
        ref={audioRef}
        src={src}
        autoPlay={autoPlay}
        onLoadStart={handleLoadStart}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        onError={() => handleAudioError()}
      />

      {/* Header trình phát */}
      <div
        className={`mb-3.5 sm:mb-4 flex items-center justify-between border-b pb-3 ${
          isLight ? 'border-slate-200' : 'border-white/10'
        }`}
      >
        <div className="flex items-center space-x-3 min-w-0">
          <div
            className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
              isLight
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200'
                : 'bg-indigo-500/20 text-indigo-400 ring-indigo-500/30'
            }`}
          >
            <Headphones className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <h4
              className={`text-sm font-semibold tracking-wide truncate ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {title || 'Đoạn hội thoại luyện nghe'}
            </h4>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-indigo-200/70'}`}>
              HSK Listening Comprehension
            </p>
          </div>
        </div>

        {/* Trạng thái sóng âm thanh khi đang phát */}
        {isPlaying && (
          <div className="flex items-end space-x-1 shrink-0">
            <span className={`h-2 w-1 animate-pulse rounded-full ${isLight ? 'bg-emerald-500' : 'bg-indigo-400'}`} />
            <span className={`h-4 w-1 animate-pulse rounded-full delay-75 ${isLight ? 'bg-emerald-400' : 'bg-indigo-300'}`} />
            <span className={`h-6 w-1 animate-pulse rounded-full delay-150 ${isLight ? 'bg-emerald-500' : 'bg-indigo-400'}`} />
            <span className={`h-3 w-1 animate-pulse rounded-full delay-100 ${isLight ? 'bg-emerald-400' : 'bg-indigo-300'}`} />
            <span className={`h-5 w-1 animate-pulse rounded-full delay-200 ${isLight ? 'bg-emerald-500' : 'bg-indigo-400'}`} />
          </div>
        )}
      </div>

      {/* HTT-10-CN-001-TC-02: Thông báo lỗi inline khi audio không tải được */}
      {hasError ? (
        <div
          className={`rounded-xl border p-3.5 sm:p-4 ${
            isLight
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-amber-500/30 bg-amber-500/10'
          }`}
        >
          <div className="flex items-start space-x-3">
            <AlertCircle
              className={`mt-0.5 h-5 w-5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`}
            />
            <div className="flex-1 min-w-0">
              <p
                className={`text-xs sm:text-sm font-medium ${
                  isLight ? 'text-amber-900' : 'text-amber-200'
                }`}
              >
                {errorMessage}
              </p>
              <p
                className={`mt-1 text-xs ${
                  isLight ? 'text-amber-700' : 'text-amber-300/70'
                }`}
              >
                Hệ thống không ghi nhận lượt nộp lỗi khi âm thanh chưa thể phát.
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className={`mt-3 inline-flex items-center space-x-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isLight
                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-200'
                    : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Thử tải lại audio</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Thanh trượt tiến độ (Scrubber) */}
          <div className="space-y-1.5">
            <div className="relative flex items-center">
              <input
                type="range"
                min="0"
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                disabled={isLoading || duration === 0}
                className={`h-2 w-full cursor-pointer appearance-none rounded-lg transition disabled:cursor-not-allowed ${
                  isLight
                    ? 'bg-slate-200 accent-emerald-600 hover:bg-slate-300'
                    : 'bg-slate-700/60 accent-indigo-400 hover:bg-slate-700'
                }`}
              />
            </div>
            <div
              className={`flex justify-between text-xs font-mono ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Thanh điều khiển Play, Tua, Speed, Volume */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {/* Play/Pause & Tua 5s */}
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={handleRewind5s}
                title="Tua lùi 5 giây"
                disabled={isLoading}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition disabled:opacity-40 ${
                  isLight
                    ? 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                disabled={isLoading}
                title={isPlaying ? 'Tạm dừng' : 'Phát audio'}
                className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl text-white shadow-md transition active:scale-95 disabled:opacity-50 ${
                  isLight
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                    : 'bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/30'
                }`}
              >
                {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
              </button>
            </div>

            {/* Chọn tốc độ phát */}
            <div
              className={`flex items-center space-x-1 sm:space-x-1.5 rounded-xl p-1 ${
                isLight ? 'bg-white border border-slate-200' : 'bg-white/5'
              }`}
            >
              <Gauge className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
              {speedOptions.map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => handleSpeedChange(speed)}
                  className={`rounded-lg px-2 py-1 text-xs font-medium transition ${
                    playbackRate === speed
                      ? isLight
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-indigo-500 text-white shadow'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>

            {/* Điều chỉnh âm lượng */}
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={toggleMute}
                title={isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
                className={`transition ${
                  isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                }`}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-rose-500" />
                ) : volume < 0.5 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className={`h-1.5 w-16 cursor-pointer appearance-none rounded-lg ${
                  isLight ? 'bg-slate-200 accent-emerald-600' : 'bg-slate-700/60 accent-indigo-400'
                }`}
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
export default AudioPlayer
