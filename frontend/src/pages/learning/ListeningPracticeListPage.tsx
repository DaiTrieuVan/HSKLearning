import React, { useEffect, useState, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  Search,
  Headphones,
  Play,
  AlertCircle,
  RefreshCw,
  Trash2,
  Lock,
  Globe,
  Eye,
  EyeOff,
  Pencil,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Award,
  HelpCircle,
  ArrowRight,
  Video,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  deleteListeningVideo,
  getListeningVideoDetail,
  getListeningVideos,
  updateListeningVideoVisibility,
  type ListeningVideoCategory,
  type ListeningVideoDetail,
  type ListeningVideoItem,
} from '../../api/listeningVideo'
import { getListeningPractices, type ListeningPracticeItem } from '../../api/listening'
import { AddListeningVideoDrawer } from '../../components/learning/AddListeningVideoDrawer'

type CategoryTab = 'ALL' | ListeningVideoCategory | 'MCQ_EXERCISES'

const CATEGORY_TABS: { key: CategoryTab; label: string }[] = [
  { key: 'ALL', label: 'Tất cả chủ đề' },
  { key: 'HSK_3_0', label: 'Giáo trình chuẩn HSK 3.0' },
  { key: 'HSK_2_0', label: 'Giáo trình chuẩn HSK 2.0' },
  { key: 'DAILY_CONVERSATION', label: 'Giao tiếp thực tế' },
  { key: 'ANIMATION', label: 'Hoạt hình tiếng Trung' },
  { key: 'BOYA', label: 'Bài khóa Boya' },
  { key: 'CUSTOM', label: 'Video của tôi' },
  { key: 'MCQ_EXERCISES', label: 'Bài nghe trắc nghiệm' },
]

function formatDurationBadge(seconds: number): string {
  if (!seconds || seconds <= 0) return '1 phút'
  if (seconds < 60) return `${seconds} giây`
  const mins = Math.floor(seconds / 60)
  const rem = seconds % 60
  return rem > 0 ? `${mins} phút ${rem}s` : `${mins} phút`
}

function getHskBadgeColor(level: number): string {
  switch (level) {
    case 1:
      return 'bg-emerald-500 text-white'
    case 2:
      return 'bg-sky-500 text-white'
    case 3:
      return 'bg-amber-500 text-white'
    case 4:
      return 'bg-orange-500 text-white'
    case 5:
      return 'bg-purple-500 text-white'
    default:
      return 'bg-rose-500 text-white'
  }
}

export const ListeningPracticeListPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [videos, setVideos] = useState<ListeningVideoItem[]>([])
  const [mcqPractices, setMcqPractices] = useState<ListeningPracticeItem[]>([])
  const [selectedHsk, setSelectedHsk] = useState<number | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>('ALL')
  const [selectedVisibility, setSelectedVisibility] = useState<'ALL' | 'PUBLIC' | 'PRIVATE'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingVideo, setEditingVideo] = useState<ListeningVideoDetail | null>(null)
  const [loadingEditId, setLoadingEditId] = useState<number | null>(null)
  const [togglingVisibilityId, setTogglingVisibilityId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const isAdmin = Boolean(user?.roles?.includes('ADMIN'))

  const loadData = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    try {
      const [videoList, mcqList] = await Promise.all([
        getListeningVideos(user.token, {
          hskLevel: selectedHsk || undefined,
        }),
        getListeningPractices(user.token, selectedHsk || undefined).catch(() => [] as ListeningPracticeItem[]),
      ])
      setVideos(videoList)
      setMcqPractices(mcqList)
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách bài luyện nghe. Vui lòng thử lại.')
    } finally {
      setIsLoading(false)
    }
  }, [selectedHsk, user])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Lọc phía client cho tìm kiếm, trạng thái hiển thị & danh mục tức thì
  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return videos.filter((v) => {
      if (isAdmin && selectedVisibility !== 'ALL' && v.visibility !== selectedVisibility) {
        return false
      }
      if (selectedCategory === 'CUSTOM') {
        if (isAdmin ? v.category !== 'CUSTOM' : !v.isOwner && v.category !== 'CUSTOM') {
          return false
        }
      }
      if (
        selectedCategory !== 'ALL' &&
        selectedCategory !== 'MCQ_EXERCISES' &&
        selectedCategory !== 'CUSTOM' &&
        v.category !== selectedCategory
      ) {
        return false
      }
      if (q && !v.title.toLowerCase().includes(q) && !(v.description || '').toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [videos, selectedCategory, selectedVisibility, searchQuery, isAdmin])

  // Gom nhóm theo chủ đề khi đang ở tab "Tất cả chủ đề"
  const groupedSections = useMemo(() => {
    if (selectedCategory !== 'ALL') {
      const tabInfo = CATEGORY_TABS.find((t) => t.key === selectedCategory)
      const label = selectedCategory === 'CUSTOM' && isAdmin ? 'Video tùy chỉnh' : tabInfo?.label || 'Bài luyện nghe'
      return filteredVideos.length > 0 ? [{ key: selectedCategory, label, items: filteredVideos }] : []
    }

    const order: { key: ListeningVideoCategory; label: string }[] = [
      { key: 'HSK_3_0', label: 'Giáo trình chuẩn HSK 3.0' },
      { key: 'HSK_2_0', label: 'Giáo trình chuẩn HSK 2.0' },
      { key: 'DAILY_CONVERSATION', label: 'Giao tiếp thực tế' },
      { key: 'ANIMATION', label: 'Hoạt hình tiếng Trung' },
      { key: 'BOYA', label: 'Bài khóa Boya' },
      { key: 'CUSTOM', label: isAdmin ? 'Video tùy chỉnh' : 'Video của tôi' },
    ]

    return order
      .map((sec) => ({
        key: sec.key,
        label: sec.label,
        items: filteredVideos.filter((v) => v.category === sec.key),
      }))
      .filter((sec) => sec.items.length > 0)
  }, [filteredVideos, selectedCategory, isAdmin])

  const visibilityCounts = useMemo(() => {
    let pub = 0
    let priv = 0
    for (const v of videos) {
      if (v.visibility === 'PUBLIC') pub += 1
      else priv += 1
    }
    return { ALL: videos.length, PUBLIC: pub, PRIVATE: priv }
  }, [videos])

  const countByCategory = useMemo(() => {
    const scopedVideos =
      isAdmin && selectedVisibility !== 'ALL' ? videos.filter((v) => v.visibility === selectedVisibility) : videos
    const counts: Record<string, number> = {
      ALL: scopedVideos.length,
      MCQ_EXERCISES: mcqPractices.length,
    }
    for (const v of scopedVideos) {
      counts[v.category] = (counts[v.category] || 0) + 1
    }
    counts.CUSTOM = scopedVideos.filter((v) => (isAdmin ? v.category === 'CUSTOM' : v.isOwner || v.category === 'CUSTOM')).length
    return counts
  }, [videos, mcqPractices, isAdmin, selectedVisibility])

  const handleOpenCreateDrawer = () => {
    setEditingVideo(null)
    setDrawerOpen(true)
  }

  const handleOpenEditDrawer = async (videoId: number) => {
    if (!user) return
    setLoadingEditId(videoId)
    setError(null)
    try {
      const detail = await getListeningVideoDetail(videoId, user.token)
      setEditingVideo(detail)
      setDrawerOpen(true)
    } catch (err: any) {
      setError(err?.message || 'Không thể tải chi tiết bài nghe để chỉnh sửa.')
    } finally {
      setLoadingEditId(null)
    }
  }

  const handleToggleVisibility = async (video: ListeningVideoItem) => {
    if (!user || !isAdmin) return
    const nextVisibility: 'PUBLIC' | 'PRIVATE' = video.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC'
    setTogglingVisibilityId(video.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await updateListeningVideoVisibility(video.id, nextVisibility, user.token)
      setVideos((prev) => prev.map((item) => (item.id === video.id ? { ...item, visibility: updated.visibility } : item)))
      setNotice(
        nextVisibility === 'PUBLIC'
          ? `Đã bật công khai bài nghe "${video.title}".`
          : `Đã ẩn bài nghe "${video.title}" khỏi học sinh.`
      )
    } catch (err: any) {
      setError(err?.message || 'Không thể thay đổi trạng thái hiển thị.')
    } finally {
      setTogglingVisibilityId(null)
    }
  }

  const handleDeleteVideo = async (videoId: number) => {
    if (!user) return
    setDeletingId(videoId)
    setNotice(null)
    try {
      await deleteListeningVideo(videoId, user.token)
      setVideos((prev) => prev.filter((v) => v.id !== videoId))
      setConfirmDeleteId(null)
      setNotice('Đã xóa bài luyện nghe khỏi kho.')
    } catch (err: any) {
      setError(err?.message || 'Không thể xóa bài nghe.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* 1. TOP TOOLBAR (Vocapy-style: + Thêm video, Search, HSK Level Pills) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleOpenCreateDrawer}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer transition-all active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isAdmin ? 'Thêm bài nghe hệ thống' : 'Thêm video của tôi'}</span>
          </button>

          {/* Search input */}
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="listening-search"
              name="listeningSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bài nghe theo tiêu đề..."
              className="w-full pl-9 pr-4 py-2 rounded-full border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 focus:outline-none text-xs sm:text-sm text-slate-800"
            />
          </div>

          {/* HSK Level Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Tất cả cấp độ', value: null },
              { label: 'HSK 1', value: 1 },
              { label: 'HSK 2', value: 2 },
              { label: 'HSK 3', value: 3 },
              { label: 'HSK 4', value: 4 },
              { label: 'HSK 5', value: 5 },
              { label: 'HSK 6', value: 6 },
            ].map((lv) => {
              const active = selectedHsk === lv.value
              return (
                <button
                  key={lv.label}
                  type="button"
                  onClick={() => setSelectedHsk(lv.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-sky-500 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {lv.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Category Filter Pills + Admin Visibility Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {CATEGORY_TABS.map((cat) => {
              if (cat.key === 'MCQ_EXERCISES' && mcqPractices.length === 0) return null
              const active = selectedCategory === cat.key
              const count = countByCategory[cat.key] || 0
              const label = cat.key === 'CUSTOM' && isAdmin ? 'Video tùy chỉnh' : cat.label
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{label}</span>
                  {cat.key !== 'ALL' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                        active ? 'bg-white/25 text-white' : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {isAdmin && (
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 border border-slate-200 shrink-0">
              {(
                [
                  { key: 'ALL', label: 'Tất cả' },
                  { key: 'PUBLIC', label: 'Công khai' },
                  { key: 'PRIVATE', label: 'Đang ẩn' },
                ] as const
              ).map((st) => {
                const active = selectedVisibility === st.key
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedVisibility(st.key)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{st.label}</span>
                    <span className="text-[10px] font-extrabold text-slate-400">
                      {visibilityCounts[st.key]}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Success Notice */}
      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
          <div className="flex-1 text-xs sm:text-sm">
            <p className="font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-rose-700 underline cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="aspect-video bg-slate-200" />
              <div className="p-4 space-y-2">
                <div className="h-4 w-4/5 rounded bg-slate-200" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : selectedCategory === 'MCQ_EXERCISES' ? (
        /* Legacy MCQ Listening Practices Tab (Backward Compatibility HTT-10-CN-001) */
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {mcqPractices.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-300 transition-all"
            >
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <span className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${getHskBadgeColor(item.hskLevel || 1)}`}>
                    HSK {item.hskLevel || 1}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>{item.questionCount} câu hỏi</span>
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                  {item.description || 'Bài luyện nghe hiểu trắc nghiệm theo ngữ cảnh đàm thoại.'}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                  <Award className="h-4 w-4 text-amber-500" />
                  {item.totalPoints} điểm
                </span>
                <button
                  type="button"
                  onClick={() => navigate(`/listening/${item.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                >
                  <span>Bắt đầu nghe</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : groupedSections.length === 0 ? (
        /* Empty State */
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Video className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-extrabold text-slate-800">Không tìm thấy bài luyện nghe phù hợp</h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm text-slate-500">
            Thử đổi bộ lọc cấp độ/chủ đề hoặc tự thêm video YouTube yêu thích của bạn để luyện nghe chép chính tả ngay!
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            {(selectedHsk || selectedCategory !== 'ALL' || selectedVisibility !== 'ALL' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedHsk(null)
                  setSelectedCategory('ALL')
                  setSelectedVisibility('ALL')
                  setSearchQuery('')
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Đặt lại bộ lọc
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreateDrawer}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAdmin ? 'Thêm bài nghe hệ thống' : 'Thêm video YouTube'}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Grouped Video Sections (Vocapy Catalog Style) */
        <div className="space-y-7">
          {groupedSections.map((section) => (
            <section key={section.key} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 m-0">
                  {section.label}
                </h2>
                <span className="text-xs font-bold text-slate-400">{section.items.length} bài nghe</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {section.items.map((video) => (
                  <div
                    key={video.id}
                    onClick={() => navigate(`/listening/videos/${video.id}`)}
                    className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md hover:border-emerald-300 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      {/* Thumbnail 16:9 with Badges */}
                      <div className="relative aspect-video bg-slate-900 overflow-hidden">
                        <img
                          src={video.thumbnailUrl}
                          alt={video.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />

                        {/* Play Count Badge (Top Left) */}
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-xs text-white text-[11px] font-bold">
                          <Headphones className="w-3 h-3" />
                          <span>{video.playCount.toLocaleString('vi-VN')}</span>
                        </span>

                        {/* HSK Badge (Top Right) */}
                        <span
                          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-xs ${getHskBadgeColor(
                            video.hskLevel
                          )}`}
                        >
                          HSK {video.hskLevel}
                        </span>

                        {/* Duration Badge (Bottom Right) */}
                        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-bold">
                          {formatDurationBadge(video.durationSeconds)}
                        </span>

                        {/* Visibility indicator */}
                        {isAdmin ? (
                          video.visibility === 'PUBLIC' ? (
                            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-extrabold">
                              <Globe className="w-2.5 h-2.5" />
                              <span>Công khai</span>
                            </span>
                          ) : (
                            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/95 text-white text-[10px] font-extrabold">
                              <EyeOff className="w-2.5 h-2.5" />
                              <span>Đang ẩn</span>
                            </span>
                          )
                        ) : (
                          video.visibility === 'PRIVATE' && (
                            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/90 text-white text-[10px] font-extrabold">
                              <Lock className="w-2.5 h-2.5" />
                              <span>Cá nhân</span>
                            </span>
                          )
                        )}

                        {/* Hover Play Icon */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <div className="w-11 h-11 rounded-full bg-emerald-500/95 text-white flex items-center justify-center shadow-lg">
                            <Play className="w-5 h-5 fill-white ml-0.5" />
                          </div>
                        </div>
                      </div>

                      {/* Title & Cue Count */}
                      <div className="p-3.5 pb-2">
                        <h3 className="text-sm font-extrabold text-slate-900 line-clamp-2 group-hover:text-emerald-700 transition-colors leading-snug">
                          {video.title}
                        </h3>
                      </div>
                    </div>

                    {/* Footer: Progress Bar & Owner Delete Inline */}
                    <div className="px-3.5 pb-3.5 pt-1 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                        <span>
                          {video.completedCueCount}/{video.cueCount} câu lời thoại
                        </span>
                        <span className={video.progressPercent === 100 ? 'text-emerald-600 font-extrabold' : ''}>
                          {video.progressPercent}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${video.progressPercent}%` }}
                        />
                      </div>

                      {(isAdmin || video.isOwner) && (
                        <div
                          className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {confirmDeleteId === video.id ? (
                            <div className="w-full flex items-center justify-end gap-1.5">
                              <span className="text-[11px] font-bold text-rose-700 mr-auto">Xóa bài này?</span>
                              <button
                                type="button"
                                disabled={deletingId === video.id}
                                onClick={() => void handleDeleteVideo(video.id)}
                                className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Xác nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={loadingEditId === video.id}
                                  onClick={() => void handleOpenEditDrawer(video.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold cursor-pointer transition-colors"
                                  title="Chỉnh sửa link YouTube, tiêu đề và lời thoại"
                                >
                                  {loadingEditId === video.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Pencil className="w-3 h-3" />
                                  )}
                                  <span>Sửa</span>
                                </button>

                                {isAdmin && (
                                  <button
                                    type="button"
                                    disabled={togglingVisibilityId === video.id}
                                    onClick={() => void handleToggleVisibility(video)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                      video.visibility === 'PUBLIC'
                                        ? 'bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-700'
                                        : 'bg-amber-50 hover:bg-emerald-50 text-amber-700 hover:text-emerald-700'
                                    }`}
                                    title={
                                      video.visibility === 'PUBLIC'
                                        ? 'Ẩn bài nghe khỏi học sinh'
                                        : 'Bật công khai cho học sinh'
                                    }
                                  >
                                    {togglingVisibilityId === video.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : video.visibility === 'PUBLIC' ? (
                                      <EyeOff className="w-3 h-3" />
                                    ) : (
                                      <Eye className="w-3 h-3" />
                                    )}
                                    <span>{video.visibility === 'PUBLIC' ? 'Ẩn' : 'Hiện'}</span>
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                <a
                                  href={`https://www.youtube.com/watch?v=${video.youtubeVideoId}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 transition-colors"
                                  title="Mở link gốc trên YouTube"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(video.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                                  title="Xóa video bài nghe"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Slide-Over Drawer for Creating / Editing YouTube Videos (Zero Modal) */}
      {user && (
        <AddListeningVideoDrawer
          open={drawerOpen}
          onClose={() => {
            setDrawerOpen(false)
            setEditingVideo(null)
          }}
          token={user.token}
          isAdmin={isAdmin}
          editingVideo={editingVideo}
          onSaved={(saved) => {
            const wasEditing = Boolean(editingVideo)
            setEditingVideo(null)
            void loadData()
            if (wasEditing) {
              setNotice(`Đã lưu thay đổi cho bài nghe "${saved.title}".`)
            } else {
              navigate(`/listening/videos/${saved.id}`)
            }
          }}
        />
      )}
    </div>
  )
}

export default ListeningPracticeListPage
