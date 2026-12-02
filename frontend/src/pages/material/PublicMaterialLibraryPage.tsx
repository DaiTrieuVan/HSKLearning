import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  FileText,
  Presentation,
  Play,
  Download,
  Lock,
  Loader2,
  AlertCircle,
  BookOpen,
  BookMarked,
  Library,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  downloadOriginalMaterial,
  getPublicMaterials,
  type MaterialFileType,
  type MaterialSummary,
} from '../../api/material'
import { ProtectedSlideCanvas } from '../../components/material/ProtectedSlideCanvas'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const PublicMaterialLibraryPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const token = user?.token || ''

  const [materials, setMaterials] = useState<MaterialSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [hskFilter, setHskFilter] = useState<string>('')
  const [fileTypeFilter, setFileTypeFilter] = useState<MaterialFileType | ''>('')
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  const loadLibrary = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const list = await getPublicMaterials(token)
      setMaterials(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thư viện giáo trình')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadLibrary()
  }, [loadLibrary])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const levelNum = hskFilter ? Number(hskFilter) : null
    return materials.filter((m) => {
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.originalFilename.toLowerCase().includes(q) &&
        !(m.lessonTitle && m.lessonTitle.toLowerCase().includes(q))
      ) {
        return false
      }
      if (levelNum != null && m.hskLevel !== levelNum) return false
      if (fileTypeFilter && m.fileType !== fileTypeFilter) return false
      return true
    })
  }, [materials, keyword, hskFilter, fileTypeFilter])

  const handleDownload = async (m: MaterialSummary) => {
    if (!m.defaultAllowDownload) return
    setDownloadingId(m.id)
    try {
      await downloadOriginalMaterial(token, m.id, m.originalFilename)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tải giáo trình thất bại')
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 overflow-x-hidden">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Library size={22} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                Thư viện giáo trình HSK
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Tổng hợp slide bài giảng và tài liệu PDF chính thức theo từng cấp độ HSK để bạn mở học trực tiếp mọi lúc.
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
            <BookOpen size={14} />
            <span>{materials.length} giáo trình sẵn sàng</span>
          </span>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo tên giáo trình, bài học..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            <select
              value={hskFilter}
              onChange={(e) => setHskFilter(e.target.value)}
              aria-label="Lọc theo cấp độ HSK"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 focus:border-emerald-500 focus:outline-none sm:w-36"
            >
              <option value="">Mọi cấp HSK</option>
              {[1, 2, 3, 4, 5, 6].map((lvl) => (
                <option key={lvl} value={lvl}>
                  HSK {lvl}
                </option>
              ))}
            </select>
            <select
              value={fileTypeFilter}
              onChange={(e) => setFileTypeFilter(e.target.value as MaterialFileType | '')}
              aria-label="Lọc theo định dạng"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 focus:border-emerald-500 focus:outline-none sm:w-36"
            >
              <option value="">Mọi định dạng</option>
              <option value="PDF">PDF</option>
              <option value="PPTX">PowerPoint</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={loadLibrary} className="text-xs font-bold underline">
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 size={30} className="animate-spin text-emerald-600" />
          <p className="mt-3 text-sm font-medium">Đang tải thư viện giáo trình...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Library size={28} />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {materials.length === 0 ? 'Thư viện giáo trình đang được cập nhật' : 'Không tìm thấy giáo trình phù hợp'}
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            {materials.length === 0
              ? 'Quản trị viên sẽ sớm xuất bản các bộ slide và tài liệu PDF chuẩn HSK tại đây.'
              : 'Thử thay đổi từ khóa hoặc chọn cấp độ HSK khác.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((m) => {
            const isPdf = m.fileType === 'PDF'
            return (
              <article
                key={m.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md min-w-0"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                  {isPdf ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/materials/${m.id}/present`)}
                      className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-rose-50 via-white to-slate-50 px-4 text-center transition-colors hover:from-rose-100/70"
                    >
                      <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 shadow-sm">
                        <FileText size={26} />
                      </div>
                      <span className="text-xs font-bold text-slate-800">Tài liệu PDF • {m.totalPages} trang</span>
                      <span className="mt-0.5 text-[11px] font-medium text-emerald-700">Bấm để mở đọc ngay</span>
                    </button>
                  ) : (
                    <div
                      onClick={() => navigate(`/materials/${m.id}/present`)}
                      className="h-full w-full cursor-pointer overflow-hidden p-1.5"
                    >
                      <ProtectedSlideCanvas
                        token={token}
                        userId={user?.id}
                        materialId={m.id}
                        cacheVersion={m.updatedAt}
                        pageNumber={1}
                        protectFromDownload={!m.defaultAllowDownload}
                        lazy
                        className="h-full w-full"
                      />
                    </div>
                  )}

                  <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold shadow-sm ${
                        isPdf ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
                      }`}
                    >
                      {isPdf ? <FileText size={12} /> : <Presentation size={12} />}
                      {m.fileType}
                    </span>
                    {m.hskLevel != null && (
                      <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white">
                        HSK {m.hskLevel}
                      </span>
                    )}
                  </div>

                  <div className="pointer-events-none absolute right-2.5 top-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold shadow-sm ${
                        m.defaultAllowDownload
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-white/95 text-slate-700'
                      }`}
                    >
                      {m.defaultAllowDownload ? <Download size={11} /> : <Lock size={11} />}
                      {m.defaultAllowDownload ? 'Cho tải' : 'Chỉ xem'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-3.5">
                  <h3 className="line-clamp-2 text-sm font-bold text-slate-900" title={m.title}>
                    {m.title}
                  </h3>
                  {m.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">{m.description}</p>
                  )}

                  {m.lessonId && m.lessonTitle && (
                    <button
                      type="button"
                      onClick={() => navigate(`/lessons/${m.lessonId}`)}
                      className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-emerald-50 px-2 py-1 text-left text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <BookMarked size={12} className="shrink-0" />
                      <span className="truncate">{m.lessonTitle}</span>
                    </button>
                  )}

                  <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-500">
                    <span>{m.totalPages} trang</span>
                    <span>•</span>
                    <span>{formatBytes(m.fileSizeBytes)}</span>
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/materials/${m.id}/present`)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Play size={14} />
                      <span>Mở học ngay</span>
                    </button>
                    {m.defaultAllowDownload && (
                      <button
                        type="button"
                        onClick={() => handleDownload(m)}
                        disabled={downloadingId === m.id}
                        title="Tải tệp gốc"
                        aria-label="Tải tệp gốc"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {downloadingId === m.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Download size={14} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
