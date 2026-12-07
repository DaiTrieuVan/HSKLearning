import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  RotateCcw,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react'
import {
  transcribeHsk30SpeakingAnswer,
  type Hsk30SpeakingTranscribeResponse,
} from '../../api/hsk30'

export interface SpeakingRecordedPayload {
  response: Hsk30SpeakingTranscribeResponse
  localAudioUrl: string
  durationSeconds: number
}

interface SpeakingQuestionRecorderProps {
  examId: number
  questionId: number
  questionNumber: number
  formatCode: string
  prepSeconds: number
  speakSeconds: number
  token: string
  recorded?: {
    transcript?: string | null
    pronunciationScore?: number | null
    localAudioUrl?: string | null
  }
  onRecorded: (payload: SpeakingRecordedPayload) => void
}

type RecorderPhase = 'IDLE' | 'PREPARING' | 'RECORDING' | 'TRANSCRIBING'

export const SpeakingQuestionRecorder: React.FC<SpeakingQuestionRecorderProps> = ({
  examId,
  questionId,
  questionNumber,
  formatCode,
  prepSeconds,
  speakSeconds,
  token,
  recorded,
  onRecorded,
}) => {
  const effectivePrep = Math.max(0, prepSeconds || 0)
  const effectiveSpeak = Math.max(5, speakSeconds || 10)

  const [phase, setPhase] = useState<RecorderPhase>('IDLE')
  const [countdown, setCountdown] = useState<number>(effectiveSpeak)
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0)
  const [liveTranscript, setLiveTranscript] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const recordStartedAtRef = useRef<number>(0)
  const liveTranscriptRef = useRef<string>('')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  const stopSpeechRecognition = () => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop()
      } catch {
        // ignore stop errors
      }
      speechRecRef.current = null
    }
  }

  const stopMediaStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      clearTimer()
      stopSpeechRecognition()
      stopMediaStream()
    }
  }, [])

  const startRecordingNow = async () => {
    clearTimer()
    setError(null)
    setLiveTranscript('')
    liveTranscriptRef.current = ''

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Trình duyệt hiện tại không hỗ trợ thu âm Micro. Bạn vẫn có thể làm và nộp các phần Thi viết.')
      setPhase('IDLE')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data)
        }
      }

      recorder.onstop = async () => {
        clearTimer()
        stopSpeechRecognition()
        stopMediaStream()

        const durationSec = Math.max(0.6, (Date.now() - recordStartedAtRef.current) / 1000)
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        chunksRef.current = []

        if (blob.size < 200) {
          setError('Bản ghi âm quá ngắn hoặc không có tín hiệu micro. Vui lòng thử thu lại.')
          setPhase('IDLE')
          return
        }

        const localAudioUrl = URL.createObjectURL(blob)
        setPhase('TRANSCRIBING')
        try {
          const resp = await transcribeHsk30SpeakingAnswer(
            examId,
            questionId,
            blob,
            token,
            durationSec,
            liveTranscriptRef.current
          )
          onRecorded({ response: resp, localAudioUrl, durationSeconds: durationSec })
          setPhase('IDLE')
        } catch (err: unknown) {
          URL.revokeObjectURL(localAudioUrl)
          setError(err instanceof Error ? err.message : 'Không thể phân tích bản ghi âm, vui lòng thử lại.')
          setPhase('IDLE')
        }
      }

      // Khởi chạy Web Speech API song song (zh-CN) làm bản phiên âm dự phòng khi mạng ngoài chậm
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRec) {
        try {
          const rec = new SpeechRec()
          rec.lang = 'zh-CN'
          rec.continuous = true
          rec.interimResults = true
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rec.onresult = (event: any) => {
            let combined = ''
            for (let i = 0; i < event.results.length; i++) {
              combined += event.results[i][0]?.transcript || ''
            }
            liveTranscriptRef.current = combined.trim()
            setLiveTranscript(combined.trim())
          }
          rec.onerror = () => {
            // Bỏ qua lỗi Web Speech vì server Whisper/Gemini là nguồn chính
          }
          rec.start()
          speechRecRef.current = rec
        } catch {
          // ignore if Web Speech unsupported
        }
      }

      recordStartedAtRef.current = Date.now()
      recorder.start(250)
      setPhase('RECORDING')
      setElapsedSeconds(0)
      setCountdown(effectiveSpeak)

      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartedAtRef.current) / 1000)
        setElapsedSeconds(elapsed)
        const remaining = Math.max(0, effectiveSpeak - elapsed)
        setCountdown(remaining)
        if (remaining <= 0 && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop()
        }
      }, 250)
    } catch {
      stopMediaStream()
      setError('Không thể truy cập Micro. Hãy cấp quyền Micro cho trình duyệt rồi bấm Thu lại.')
      setPhase('IDLE')
    }
  }

  const startPreparationOrRecord = () => {
    setError(null)
    if (effectivePrep <= 0) {
      void startRecordingNow()
      return
    }
    clearTimer()
    setPhase('PREPARING')
    setCountdown(effectivePrep)
    const startedAt = Date.now()
    timerRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000)
      const remaining = Math.max(0, effectivePrep - elapsed)
      setCountdown(remaining)
      if (remaining <= 0) {
        clearTimer()
        void startRecordingNow()
      }
    }, 250)
  }

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
  }

  const hasRecorded = Boolean(recorded && (recorded.localAudioUrl || recorded.transcript !== undefined))
  const progressPct =
    phase === 'RECORDING'
      ? Math.min(100, Math.round((elapsedSeconds / effectiveSpeak) * 100))
      : phase === 'PREPARING' && effectivePrep > 0
        ? Math.min(100, Math.round(((effectivePrep - countdown) / effectivePrep) * 100))
        : 0

  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-rose-50/40 border border-rose-200/80 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
          <Mic className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            {formatCode === 'SPEAK_REPEAT'
              ? `Ghi âm nhắc lại Câu ${questionNumber}`
              : formatCode === 'SPEAK_RETELL'
                ? `Ghi âm kể lại nội dung Câu ${questionNumber}`
                : formatCode === 'SPEAK_PICTURE_DESC'
                  ? `Ghi âm mô tả tranh Câu ${questionNumber}`
                  : `Ghi âm trả lời Câu ${questionNumber}`}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
          {effectivePrep > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200">
              <Clock className="w-3 h-3 text-amber-500" /> Chuẩn bị {effectivePrep}s
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-rose-200 text-rose-700">
            <Clock className="w-3 h-3" /> Trả lời {effectiveSpeak}s
          </span>
        </div>
      </div>

      {phase === 'IDLE' && (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={startPreparationOrRecord}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
          >
            {hasRecorded ? <RotateCcw className="w-4 h-4 shrink-0" /> : <Mic className="w-4 h-4 shrink-0" />}
            <span>
              {hasRecorded
                ? 'Thu lại bài nói'
                : effectivePrep > 0
                  ? `Bắt đầu chuẩn bị (${effectivePrep}s)`
                  : `Bắt đầu nói (${effectiveSpeak}s)`}
            </span>
          </button>

          {!hasRecorded && effectivePrep > 0 && (
            <button
              type="button"
              onClick={() => void startRecordingNow()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5 shrink-0" />
              <span>Nói ngay</span>
            </button>
          )}
        </div>
      )}

      {phase === 'PREPARING' && (
        <div className="space-y-2.5 bg-amber-50/80 border border-amber-200 rounded-xl p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-amber-900">
              Đang chuẩn bị ý tưởng... Tự động thu âm sau <span className="font-mono text-base">{countdown}s</span>
            </span>
            <button
              type="button"
              onClick={() => void startRecordingNow()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Bắt đầu nói ngay</span>
            </button>
          </div>
          <div className="w-full h-1.5 bg-amber-200/80 rounded-full overflow-hidden">
            <div className="h-full bg-amber-500 transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {phase === 'RECORDING' && (
        <div className="space-y-2.5 bg-white border-2 border-rose-400 rounded-xl p-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-rose-700">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
              <span>Đang ghi âm... Còn {countdown}s</span>
            </div>
            <button
              type="button"
              onClick={handleStopRecording}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Dừng &amp; Lưu bài nói</span>
            </button>
          </div>
          <div className="w-full h-2 bg-rose-100 rounded-full overflow-hidden">
            <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
          {liveTranscript && (
            <p className="text-[11px] text-slate-500 italic m-0">
              Đang nhận diện: {liveTranscript}
            </p>
          )}
        </div>
      )}

      {phase === 'TRANSCRIBING' && (
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-rose-200 text-xs sm:text-sm font-semibold text-rose-800">
          <Loader2 className="w-4 h-4 animate-spin text-rose-600 shrink-0" />
          <span>Đang phiên âm &amp; chấm âm học bài nói (không lưu file lên máy chủ)...</span>
        </div>
      )}

      {hasRecorded && phase === 'IDLE' && (
        <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Đã ghi nhận bài nói cho Câu {questionNumber}</span>
            </span>
            {recorded?.localAudioUrl && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Volume2 className="w-3.5 h-3.5" /> Nghe lại cục bộ
              </span>
            )}
          </div>
          {recorded?.transcript && (
            <p className="text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100 m-0 break-words">
              <span className="font-semibold text-slate-500">Nội dung nhận diện: </span>
              <span className="font-bold text-slate-900">{recorded.transcript}</span>
            </p>
          )}
          {recorded?.localAudioUrl && (
            <audio controls src={recorded.localAudioUrl} className="w-full h-8" />
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-100/70 border border-rose-200 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
