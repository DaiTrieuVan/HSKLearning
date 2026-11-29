import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  History,
  Award,
  ChevronDown,
  ChevronUp,
  FileText,
  AlertCircle,
  RefreshCw,
  Search,
  ExternalLink,
  Layers,
  GraduationCap,
  Calendar,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getSubmissionHistory, type SubmissionHistoryResponse } from '../../api/progress'
import { SubmissionDetailDrawer } from '../../components/progress/SubmissionDetailDrawer'

export const SubmissionHistoryPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [data, setData] = useState<SubmissionHistoryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [expandedAssignments, setExpandedAssignments] = useState<Record<number, boolean>>({})

  // Drawer state for reviewing a specific submission
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<number | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  const loadData = async () => {
    if (!user?.token) return
    setLoading(true)
    setError(null)
    try {
      const res = await getSubmissionHistory(user.token)
      setData(res)
      const initialExpanded: Record<number, boolean> = {}
      res.items.forEach((item) => {
        initialExpanded[item.assignmentId] = true
      })
      setExpandedAssignments(initialExpanded)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải lịch sử làm bài')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [user?.token])

  const toggleExpand = (assignmentId: number) => {
    setExpandedAssignments((prev) => ({
      ...prev,
      [assignmentId]: !prev[assignmentId],
    }))
  }

  const handleOpenDetail = (submissionId: number) => {
    setSelectedSubmissionId(submissionId)
    setIsDrawerOpen(true)
  }

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false)
    setSelectedSubmissionId(null)
  }

  const formatTimestamp = (isoString?: string | null) => {
    if (!isoString) return 'Chưa ghi nhận'
    try {
      const d = new Date(isoString)
      return d.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return isoString
    }
  }

  const filteredItems = useMemo(() => {
    if (!data?.items) return []
    if (!searchQuery.trim()) return data.items

    const q = searchQuery.toLowerCase().trim()
    return data.items.filter(
      (item) =>
        item.assignmentTitle.toLowerCase().includes(q) ||
        (item.className && item.className.toLowerCase().includes(q))
    )
  }, [data?.items, searchQuery])

  const hasAvgScore =
    data !== null &&
    typeof data.averageScorePercentage === 'number' &&
    Number.isFinite(data.averageScorePercentage)

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6 text-slate-800 pb-10">
      {/* Page Title & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5 m-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <span className="truncate">Lịch sử bài làm &amp; điểm số</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-0">
            Theo dõi các lượt nộp bài tập lớp học, điểm cao nhất và nhận xét chấm điểm
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition disabled:opacity-50 cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Tab Switcher Row (Properly placed below header, never colliding) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-emerald-600 text-white shadow-xs cursor-pointer"
        >
          <History className="w-4 h-4" />
          <span>Bài tập lớp học</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/mock-exams/history')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer"
        >
          <GraduationCap className="w-4 h-4 text-slate-400" />
          <span>Đề thi thử HSK</span>
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-rose-800 m-0">Đã xảy ra lỗi</h4>
            <p className="text-xs text-rose-600 mt-1 mb-0">{error}</p>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        </div>
      )}

      {/* Content */}
      {!loading && data && (
        <>
          {/* KPI Overview Cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Bài tập đã nộp
                </span>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {data.totalAssignments} <span className="text-sm font-semibold text-slate-400">bài</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <Layers className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Tổng số lượt làm bài
                </span>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {data.totalSubmissions} <span className="text-sm font-semibold text-slate-400">lượt</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Điểm trung bình
                </span>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {hasAvgScore ? (
                    <span className="text-emerald-600">{data.averageScorePercentage}%</span>
                  ) : (
                    <span className="text-slate-400 text-lg font-bold">Chưa có điểm</span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Filter & Search Bar */}
          <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="submission-history-search"
                name="submissionSearch"
                type="text"
                placeholder="Tìm kiếm bài tập hoặc lớp học..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition"
              />
            </div>

            <div className="text-xs font-semibold text-slate-500">
              Hiển thị <strong className="text-slate-800">{filteredItems.length}</strong> / {data.totalAssignments} bài tập
            </div>
          </div>

          {/* Empty State */}
          {data.totalAssignments === 0 ? (
            <div className="bg-white rounded-3xl p-10 sm:p-12 text-center shadow-xs border border-slate-200/90 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <History className="w-7 h-7" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 m-0">Chưa có bài nào được nộp</h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto m-0">
                Bạn chưa nộp bài tập nào. Hãy tham gia lớp học và hoàn thành các bài tập được giao để theo dõi kết quả và lịch sử nộp bài tại đây.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 text-center shadow-xs border border-slate-200/90">
              <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <h4 className="text-sm font-bold text-slate-700 m-0">Không tìm thấy bài tập phù hợp</h4>
              <p className="text-xs text-slate-400 mt-1 mb-0">
                Thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc tìm kiếm.
              </p>
            </div>
          ) : (
            /* Assignment History List */
            <div className="space-y-4">
              {filteredItems.map((item) => {
                const isExpanded = !!expandedAssignments[item.assignmentId]
                return (
                  <div
                    key={item.assignmentId}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden hover:border-slate-300 transition"
                  >
                    {/* Assignment Card Header */}
                    <div
                      onClick={() => toggleExpand(item.assignmentId)}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {item.className && (
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              {item.className}
                            </span>
                          )}
                          <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            Nộp gần nhất: {formatTimestamp(item.latestSubmittedAt)}
                          </span>
                          <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                            <Layers className="w-3.5 h-3.5" />
                            {item.attemptsCount} lượt làm bài
                          </span>
                        </div>

                        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate m-0">
                          {item.assignmentTitle}
                        </h3>
                      </div>

                      {/* Best Score Badge */}
                      <div className="flex items-center gap-4 self-end sm:self-center shrink-0">
                        <div className="text-right">
                          <span className="text-[11px] font-bold text-slate-400 block uppercase">
                            Điểm cao nhất
                          </span>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-xl font-black text-emerald-600">
                              {item.bestScore !== null && item.bestScore !== undefined ? item.bestScore : '--'}
                            </span>
                            <span className="text-xs text-slate-500 font-semibold">/ {item.totalPoints}</span>
                            {item.bestScorePercentage !== null && item.bestScorePercentage !== undefined && (
                              <span className="ml-1 text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {item.bestScorePercentage}%
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                          {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                        </div>
                      </div>
                    </div>

                    {/* Attempts Accordion Content */}
                    {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/60 p-4 sm:p-5 space-y-2.5">
                        <div className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                          Chi tiết các lượt làm bài ({item.attempts.length} lượt)
                        </div>

                        <div className="space-y-2.5">
                          {item.attempts.map((att) => (
                            <div
                              key={att.submissionId}
                              className="bg-white rounded-xl p-3.5 sm:p-4 border border-slate-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-emerald-300 transition"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 ${
                                    att.isBestScore
                                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  #{att.attemptNumber}
                                </div>

                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-slate-800">
                                      Lượt làm thứ {att.attemptNumber}
                                    </span>
                                    {att.isBestScore && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                        <Sparkles className="w-3 h-3 text-amber-500" />
                                        Điểm cao nhất
                                      </span>
                                    )}
                                    {att.status === 'AUTO_SUBMITTED' && (
                                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                                        Tự nộp
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    <span>Nộp lúc: {formatTimestamp(att.submittedAt)}</span>
                                    {att.adjustReason && (
                                      <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                        Sửa điểm: {att.adjustReason}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-4 self-end sm:self-center shrink-0">
                                <div className="text-right">
                                  <div className="text-sm font-black text-slate-900">
                                    {att.effectiveScore !== null && att.effectiveScore !== undefined
                                      ? att.effectiveScore
                                      : '--'}{' '}
                                    <span className="text-xs text-slate-400 font-normal">/ {item.totalPoints}</span>
                                  </div>
                                  {att.scorePercentage !== null && att.scorePercentage !== undefined && (
                                    <div className="text-xs font-semibold text-slate-500">{att.scorePercentage}%</div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleOpenDetail(att.submissionId)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
                                >
                                  <span>Xem bài làm</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Submission Detail Slide-over Drawer (No Modal) */}
      <SubmissionDetailDrawer
        submissionId={selectedSubmissionId}
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        token={user?.token || ''}
      />
    </div>
  )
}
