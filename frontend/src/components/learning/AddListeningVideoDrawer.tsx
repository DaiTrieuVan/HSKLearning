import React, { useEffect, useState } from 'react'
import {
  Video,
  Sparkles,
  Plus,
  Trash2,
  FileText,
  ListOrdered,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Globe,
  Lock,
  ExternalLink,
  Pencil,
} from 'lucide-react'
import { SlideOverDrawer } from '../practice/SlideOverDrawer'
import {
  createListeningVideo,
  enrichListeningCues,
  previewYouTubeVideo,
  updateListeningVideo,
  type CueInput,
  type ListeningVideoCategory,
  type ListeningVideoDetail,
} from '../../api/listeningVideo'

interface AddListeningVideoDrawerProps {
  open: boolean
  onClose: () => void
  token: string
  isAdmin: boolean
  editingVideo?: ListeningVideoDetail | null
  onSaved: (saved: ListeningVideoDetail) => void
}

interface EditableCue {
  startSec: string
  endSec: string
  hanzi: string
  pinyin: string
  translationVi: string
}

const CATEGORY_OPTIONS: { value: ListeningVideoCategory; label: string }[] = [
  { value: 'HSK_3_0', label: 'Giáo trình chuẩn HSK 3.0' },
  { value: 'HSK_2_0', label: 'Giáo trình chuẩn HSK 2.0' },
  { value: 'DAILY_CONVERSATION', label: 'Giao tiếp thực tế' },
  { value: 'ANIMATION', label: 'Hoạt hình tiếng Trung' },
  { value: 'BOYA', label: 'Bài khóa Boya' },
  { value: 'CUSTOM', label: 'Video của tôi' },
]

const SAMPLE_SRT = `1
00:00:00,000 --> 00:00:03,500
你好

2
00:00:03,500 --> 00:00:07,000
很高兴认识你`

export const AddListeningVideoDrawer: React.FC<AddListeningVideoDrawerProps> = ({
  open,
  onClose,
  token,
  isAdmin,
  editingVideo = null,
  onSaved,
}) => {
  const isEditMode = Boolean(editingVideo)

  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [previewThumb, setPreviewThumb] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [hskLevel, setHskLevel] = useState<number>(1)
  const [category, setCategory] = useState<ListeningVideoCategory>(isAdmin ? 'HSK_3_0' : 'CUSTOM')
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>(isAdmin ? 'PUBLIC' : 'PRIVATE')

  const [cueTab, setCueTab] = useState<'MANUAL' | 'SRT'>('SRT')
  const [srtText, setSrtText] = useState('')
  const [enrichWithAi, setEnrichWithAi] = useState(true)
  const [cues, setCues] = useState<EditableCue[]>([
    { startSec: '0', endSec: '3.5', hanzi: '你好', pinyin: 'Nǐ hǎo', translationVi: 'Xin chào' },
  ])

  const [previewLoading, setPreviewLoading] = useState(false)
  const [parsingLoading, setParsingLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setNotice(null)
    setSrtText('')

    if (editingVideo) {
      setYoutubeUrl(`https://www.youtube.com/watch?v=${editingVideo.youtubeVideoId}`)
      setPreviewThumb(editingVideo.thumbnailUrl || null)
      setTitle(editingVideo.title || '')
      setDescription(editingVideo.description || '')
      setHskLevel(editingVideo.hskLevel || 1)
      setCategory(editingVideo.category || 'HSK_3_0')
      setVisibility(editingVideo.visibility || 'PRIVATE')
      setCues(
        editingVideo.cues.length > 0
          ? editingVideo.cues.map((c) => ({
              startSec: String(Number((c.startMs / 1000).toFixed(2))),
              endSec: String(Number((c.endMs / 1000).toFixed(2))),
              hanzi: c.hanzi || '',
              pinyin: c.pinyin || '',
              translationVi: c.translationVi || '',
            }))
          : [{ startSec: '0', endSec: '3.5', hanzi: '', pinyin: '', translationVi: '' }]
      )
      setCueTab('MANUAL')
    } else {
      setYoutubeUrl('')
      setPreviewThumb(null)
      setTitle('')
      setDescription('')
      setHskLevel(1)
      setCategory(isAdmin ? 'HSK_3_0' : 'CUSTOM')
      setVisibility(isAdmin ? 'PUBLIC' : 'PRIVATE')
      setCues([{ startSec: '0', endSec: '3.5', hanzi: '你好', pinyin: 'Nǐ hǎo', translationVi: 'Xin chào' }])
      setCueTab('SRT')
    }
  }, [open, editingVideo, isAdmin])

  const handlePreview = async () => {
    if (!youtubeUrl.trim()) {
      setError('Vui lòng dán đường dẫn video YouTube trước.')
      return
    }
    setPreviewLoading(true)
    setError(null)
    setNotice(null)
    try {
      const info = await previewYouTubeVideo(youtubeUrl.trim(), token)
      setPreviewThumb(info.thumbnailUrl)
      if (!title.trim() && info.title) {
        setTitle(info.title)
      }
      setNotice(`Đã nhận diện video YouTube (${info.youtubeVideoId}).`)
    } catch (err: any) {
      setError(err?.message || 'Không thể nhận diện đường dẫn YouTube.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleParseSrt = async () => {
    if (!srtText.trim()) {
      setError('Vui lòng dán nội dung phụ đề định dạng .SRT hoặc .VTT.')
      return
    }
    setParsingLoading(true)
    setError(null)
    setNotice(null)
    try {
      const res = await enrichListeningCues({ srtText, enrichWithAi }, token)
      const mapped: EditableCue[] = res.cues.map((c) => ({
        startSec: (c.startMs / 1000).toFixed(1),
        endSec: (c.endMs / 1000).toFixed(1),
        hanzi: c.hanzi,
        pinyin: c.pinyin || '',
        translationVi: c.translationVi || '',
      }))
      setCues(mapped)
      setCueTab('MANUAL')
      setNotice(
        res.aiEnriched
          ? `Đã phân tích ${mapped.length} câu lời thoại và tự động sinh Pinyin + Dịch tiếng Việt bằng AI.`
          : `Đã phân tích ${mapped.length} câu lời thoại thành công.`
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể phân tích phụ đề.')
    } finally {
      setParsingLoading(false)
    }
  }

  const handleAiFillManualCues = async () => {
    const validCues = buildCueInputs()
    if (!validCues) return
    setParsingLoading(true)
    setError(null)
    setNotice(null)
    try {
      const res = await enrichListeningCues({ cues: validCues, enrichWithAi: true }, token)
      setCues(
        res.cues.map((c) => ({
          startSec: (c.startMs / 1000).toFixed(1),
          endSec: (c.endMs / 1000).toFixed(1),
          hanzi: c.hanzi,
          pinyin: c.pinyin || '',
          translationVi: c.translationVi || '',
        }))
      )
      setNotice(
        res.aiEnriched
          ? 'AI đã tự động điền Pinyin và nghĩa tiếng Việt cho các câu còn trống.'
          : 'Tất cả câu đã đầy đủ thông tin hoặc AI tạm thời chưa phản hồi.'
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể dùng AI bổ sung Pinyin/dịch.')
    } finally {
      setParsingLoading(false)
    }
  }

  const buildCueInputs = (): CueInput[] | null => {
    if (cues.length === 0) {
      setError('Cần ít nhất 1 câu lời thoại có mốc thời gian.')
      return null
    }
    const result: CueInput[] = []
    for (let i = 0; i < cues.length; i++) {
      const row = cues[i]
      const startMs = Math.round(parseFloat(row.startSec) * 1000)
      const endMs = Math.round(parseFloat(row.endSec) * 1000)
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs < 0 || endMs <= startMs) {
        setError(`Câu số ${i + 1}: mốc thời gian kết thúc phải lớn hơn thời gian bắt đầu.`)
        return null
      }
      if (!row.hanzi.trim()) {
        setError(`Câu số ${i + 1}: vui lòng nhập nội dung chữ Hán.`)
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
  }

  const handleSubmit = async () => {
    setError(null)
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

    setSubmitting(true)
    try {
      const payload = {
        youtubeUrl: youtubeUrl.trim(),
        title: title.trim(),
        description: description.trim() || undefined,
        hskLevel,
        category,
        visibility: isAdmin ? visibility : ('PRIVATE' as const),
        cues: cueInputs,
      }
      const saved = editingVideo
        ? await updateListeningVideo(editingVideo.id, payload, token)
        : await createListeningVideo(payload, token)
      onSaved(saved)
      onClose()
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu bài luyện nghe. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const updateCueField = (idx: number, field: keyof EditableCue, value: string) => {
    setCues((prev) => prev.map((c, i) => (i === idx ? { ...c, [field]: value } : c)))
  }

  const addCueRow = () => {
    const last = cues[cues.length - 1]
    const nextStart = last ? parseFloat(last.endSec) || 0 : 0
    setCues((prev) => [
      ...prev,
      {
        startSec: String(nextStart),
        endSec: String(nextStart + 4),
        hanzi: '',
        pinyin: '',
        translationVi: '',
      },
    ])
  }

  const removeCueRow = (idx: number) => {
    setCues((prev) => prev.filter((_, i) => i !== idx))
  }

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      ariaLabel={isEditMode ? 'Chỉnh sửa bài luyện nghe YouTube' : 'Thêm video luyện nghe YouTube'}
      title={isEditMode ? 'Chỉnh sửa bài luyện nghe YouTube' : 'Thêm video luyện nghe YouTube'}
      subtitle={
        isEditMode
          ? 'Cập nhật đường dẫn YouTube, tiêu đề, trạng thái hiển thị và từng câu lời thoại'
          : 'Dán link YouTube + lời thoại có mốc thời gian để tạo bài nghe chép chính tả'
      }
      headerIcon={
        <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
          {isEditMode ? <Pencil className="w-4 h-4" /> : <Video className="w-5 h-5" />}
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-sm cursor-pointer transition-colors"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isEditMode ? 'Lưu thay đổi' : 'Lưu bài luyện nghe'}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* 1. YouTube Link */}
        <div className="space-y-1.5">
          <label htmlFor="lv-youtube-url" className="block text-xs font-extrabold text-slate-700">
            Đường dẫn video YouTube *
          </label>
          <div className="flex gap-2">
            <input
              id="lv-youtube-url"
              name="youtubeUrl"
              type="text"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handlePreview}
              disabled={previewLoading}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer inline-flex items-center gap-1"
            >
              {previewLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Nhận diện</span>
            </button>
          </div>
          {previewThumb && (
            <div className="mt-2 space-y-1.5">
              <div className="rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100">
                <img src={previewThumb} alt="YouTube thumbnail preview" className="w-full h-full object-cover" />
              </div>
              {youtubeUrl.trim().startsWith('http') && (
                <a
                  href={youtubeUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 hover:text-sky-700"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Kiểm tra video trên YouTube</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* 2. Title & Description */}
        <div className="space-y-1.5">
          <label htmlFor="lv-title" className="block text-xs font-extrabold text-slate-700">
            Tiêu đề bài nghe *
          </label>
          <input
            id="lv-title"
            name="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: HSK 1 - Bài 1: Xin chào (你好)"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="lv-description" className="block text-xs font-extrabold text-slate-700">
            Mô tả ngắn
          </label>
          <textarea
            id="lv-description"
            name="description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả nội dung hoặc mục tiêu luyện nghe của bài..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label htmlFor="lv-hsk-level" className="block text-xs font-extrabold text-slate-700">
              Cấp độ HSK
            </label>
            <select
              id="lv-hsk-level"
              name="hskLevel"
              value={hskLevel}
              onChange={(e) => setHskLevel(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-emerald-500"
            >
              {[1, 2, 3, 4, 5, 6].map((lv) => (
                <option key={lv} value={lv}>
                  HSK {lv}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="lv-category" className="block text-xs font-extrabold text-slate-700">
              Chủ đề
            </label>
            <select
              id="lv-category"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ListeningVideoCategory)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-emerald-500"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Visibility */}
        {isAdmin ? (
          <div className="grid grid-cols-2 gap-2">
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
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Video tự thêm sẽ được lưu ở chế độ cá nhân (chỉ mình bạn nhìn thấy).</span>
          </div>
        )}

        {/* 3. Transcript Cues Tabs */}
        <div className="pt-2 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800">Lời thoại &amp; Mốc thời gian</span>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setCueTab('SRT')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  cueTab === 'SRT' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500'
                }`}
              >
                <FileText className="w-3 h-3" />
                <span>Dán SRT/VTT</span>
              </button>
              <button
                type="button"
                onClick={() => setCueTab('MANUAL')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  cueTab === 'MANUAL' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500'
                }`}
              >
                <ListOrdered className="w-3 h-3" />
                <span>Từng câu ({cues.length})</span>
              </button>
            </div>
          </div>

          {cueTab === 'SRT' ? (
            <div className="space-y-2.5">
              <textarea
                id="lv-srt-text"
                name="srtText"
                rows={7}
                value={srtText}
                onChange={(e) => setSrtText(e.target.value)}
                placeholder={SAMPLE_SRT}
                className="w-full p-3 rounded-xl border border-slate-200 font-mono text-xs focus:outline-none focus:border-emerald-500"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={enrichWithAi}
                  onChange={(e) => setEnrichWithAi(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                <span>Tự động dùng AI điền Pinyin &amp; Dịch tiếng Việt cho từng câu</span>
              </label>
              <button
                type="button"
                onClick={handleParseSrt}
                disabled={parsingLoading}
                className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {parsingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Phân tích phụ đề sang danh sách câu</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleAiFillManualCues}
                  disabled={parsingLoading || cues.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold cursor-pointer"
                >
                  {parsingLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  <span>AI điền Pinyin &amp; Dịch Việt</span>
                </button>
                <button
                  type="button"
                  onClick={addCueRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm câu</span>
                </button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {cues.map((cue, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-500">Câu #{idx + 1}</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={cue.startSec}
                          onChange={(e) => updateCueField(idx, 'startSec', e.target.value)}
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-center"
                          title="Giây bắt đầu"
                        />
                        <span className="text-[11px] text-slate-400">→</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={cue.endSec}
                          onChange={(e) => updateCueField(idx, 'endSec', e.target.value)}
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-center"
                          title="Giây kết thúc"
                        />
                        <span className="text-[10px] text-slate-400">s</span>
                        {cues.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCueRow(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa câu"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={cue.hanzi}
                      onChange={(e) => updateCueField(idx, 'hanzi', e.target.value)}
                      placeholder="Chữ Hán (VD: 你好)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold hanzi"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={cue.pinyin}
                        onChange={(e) => updateCueField(idx, 'pinyin', e.target.value)}
                        placeholder="Pinyin (VD: Nǐ hǎo)"
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px]"
                      />
                      <input
                        type="text"
                        value={cue.translationVi}
                        onChange={(e) => updateCueField(idx, 'translationVi', e.target.value)}
                        placeholder="Nghĩa tiếng Việt"
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </SlideOverDrawer>
  )
}
