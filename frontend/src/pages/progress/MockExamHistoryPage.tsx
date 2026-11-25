import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  GraduationCap,
  Award,
  CheckCircle2,
  XCircle,
  Calendar,
  Clock,
  Search,
  ExternalLink,
  Layers,
  History,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  BookOpen,
  Filter,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getMockExamHistory, type MockExamHistoryResponse, type MockExamHistoryItem } from '../../api/mockExam'

export const MockExamHistoryPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [data, setData] = useState<MockExamHistoryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState<string>('')
  const [selectedHskLevel, setSelectedHskLevel] = useState<number | null>(null)
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'PASSED' | 'FAILED'>('ALL')

  const loadData = async () => {
    if (!user?.token) return
    setLoading(true)
    setError(null)
    try {
      const res = await getMockExamHistory(user.token)
      setData(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải lịch sử thi thử HSK')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [user?.token])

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

  const formatDuration = (seconds?: number | null) => {
    if (seconds === undefined || seconds === null) return null
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    if (mins === 0) return `${secs} giây`
    if (secs === 0) return `${mins} phút`
    return `${mins} phút ${secs} giây`
  }

  const filteredItems = useMemo(() => {
    if (!data?.items) return []
    return data.items.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchTitle = item.title?.toLowerCase().includes(q)
        const matchClass = item.className?.toLowerCase().includes(q)
        if (!matchTitle && !matchClass) return false
      }
      if (selectedHskLevel !== null && item.hskLevel !== selectedHskLevel) {
        return false
      }
      if (selectedStatus === 'PASSED' && !item.isPassed) return false
      if (selectedStatus === 'FAILED' && item.isPassed) return false
      return true
    })
  }, [data?.items, searchQuery, selectedHskLevel, selectedStatus])

  const passRate = useMemo(() => {
    if (!data || data.totalExamsTaken === 0) return 0
    return Math.round((data.totalPassed / data.totalExamsTaken) * 100)
  }, [data])

  const handleViewDetail = (item: MockExamHistoryItem) => {
    if (item.classId && item.assignmentId) {
      navigate(`/classes/${item.classId}/assignments/${item.assignmentId}/take`)
    } else {
      navigate('/history')
    }
  }

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6 text-slate-800 pb-10">
      {/* Page Title & Action Row (No redundant inner header or back button) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5 m-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="truncate">Lịch sử thi thử HSK</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-0">
            Theo dõi kết quả điểm số và mức độ tiến bộ qua các lần thi thử HSK
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Tab Switcher Row */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-emerald-600 text-white shadow-xs cursor-pointer"
        >
          <GraduationCap className="w-4 h-4" />
          <span>Đề thi thử HSK</span>
          {data && data.totalExamsTaken > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white/25 text-white">
              {data.totalExamsTaken}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate('/history')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer"
        >
          <History className="w-4 h-4 text-slate-400" />
          <span>Bài tập lớp học</span>
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-700">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium m-0">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="self-start sm:self-center text-xs font-bold text-rose-700 underline hover:text-rose-800 cursor-pointer bg-transparent border-none p-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !data && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-6 border border-slate-200 animate-pulse h-28" />
            ))}
          </div>
          <div className="bg-white rounded-2xl p-8 border border-slate-200 animate-pulse h-64" />
        </div>
      )}

      {!loading && data && (
        <div className="space-y-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Tổng số đề đã thi
                </span>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {data.totalExamsTaken} <span className="text-sm font-semibold text-slate-400">đề</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Số đề đạt / Tỷ lệ
                </span>
                <div className="text-2xl font-black text-slate-900 mt-0.5 flex items-baseline gap-1.5">
                  <span className="text-emerald-600">{data.totalPassed}</span>
                  <span className="text-sm font-semibold text-slate-400">
                    / {data.totalExamsTaken} ({passRate}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Điểm trung bình
                </span>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {data.totalExamsTaken > 0 && typeof data.averageScore === 'number' ? (
                    <span className="text-slate-900">{data.averageScore.toFixed(2)}</span>
                  ) : (
                    <span className="text-slate-400 text-lg font-bold">Chưa có điểm</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="mock-exam-history-search"
                  name="mockExamSearch"
                  type="text"
                  placeholder="Tìm kiếm theo tên đề thi hoặc tên lớp..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition"
                />
              </div>

              <div className="text-xs font-semibold text-slate-500">
                Hiển thị <strong className="text-slate-800">{filteredItems.length}</strong> / {data.totalExamsTaken} đề thi
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 mr-1">
                <Filter className="w-3.5 h-3.5" />
                <span>Bộ lọc:</span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedHskLevel(null)}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  selectedHskLevel === null
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Tất cả HSK
              </button>
              {[1, 2, 3, 4, 5, 6].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSelectedHskLevel(selectedHskLevel === level ? null : level)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                    selectedHskLevel === level
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  HSK {level}
                </button>
              ))}

              <div className="hidden sm:block h-4 w-px bg-slate-200 mx-1" />

              <button
                type="button"
                onClick={() => setSelectedStatus('ALL')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  selectedStatus === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Tất cả kết quả
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatus('PASSED')}
                className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  selectedStatus === 'PASSED'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Đạt</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatus('FAILED')}
                className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  selectedStatus === 'FAILED'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                <XCircle className="w-3 h-3" />
                <span>Chưa đạt</span>
              </button>
            </div>
          </div>

          {/* Empty State */}
          {data.totalExamsTaken === 0 ? (
            <div className="bg-white rounded-3xl p-10 sm:p-12 text-center border border-slate-200/90 shadow-xs space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <GraduationCap className="w-7 h-7" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 m-0">
                Chưa có đề thi thử nào đã làm
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto m-0">
                Bạn chưa hoàn thành đề thi thử HSK nào. Hãy vào phòng Thi thử HSK 3.0 để thử sức, đánh giá trình độ và theo dõi tiến bộ của mình nhé.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/hsk30/exams')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold rounded-xl shadow-xs transition cursor-pointer"
                >
                  <span>Vào phòng Thi thử HSK 3.0</span>
                </button>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/90 shadow-xs space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800 m-0">Không tìm thấy đề thi phù hợp</h3>
              <p className="text-xs sm:text-sm text-slate-500 m-0">
                Không có đề thi thử nào khớp với bộ lọc hoặc từ khóa tìm kiếm hiện tại.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setSelectedHskLevel(null)
                  setSelectedStatus('ALL')
                }}
                className="px-4 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            </div>
          ) : (
            /* Exam List Cards */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {filteredItems.map((item) => (
                <div
                  key={item.submissionId}
                  className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs hover:shadow-md hover:border-emerald-300 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-extrabold bg-emerald-50 text-emerald-700">
                          HSK {item.hskLevel || 1}
                        </span>
                        {item.className && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700">
                            <BookOpen className="w-3 h-3 text-slate-400" />
                            <span className="truncate max-w-[150px]">{item.className}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-500 bg-slate-50">
                          <Layers className="w-3 h-3 text-slate-400" />
                          <span>Lần #{item.attemptNumber}</span>
                        </span>
                      </div>

                      {item.isPassed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>ĐẠT</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>CHƯA ĐẠT</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 mb-3 leading-snug">{item.title}</h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 mb-4">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{formatTimestamp(item.submittedAt)}</span>
                      </span>
                      {formatDuration(item.timeSpentSeconds) && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{formatDuration(item.timeSpentSeconds)}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 uppercase block">Kết quả điểm</span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-xl font-black text-slate-900">{item.effectiveScore}</span>
                        <span className="text-xs font-semibold text-slate-400">/ {item.maxScore}</span>
                        {item.passingScore !== null && item.passingScore !== undefined && (
                          <span className="text-[11px] text-slate-400">(Đạt: {item.passingScore})</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleViewDetail(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
                    >
                      <span>Xem chi tiết</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
