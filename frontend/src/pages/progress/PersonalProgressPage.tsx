import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Award,
  TrendingUp,
  CheckCircle2,
  FileCheck,
  Clock,
  Sparkles,
  ChevronRight,
  GraduationCap,
  Layers,
  AlertCircle,
  RefreshCw,
  History,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getPersonalProgress, type PersonalProgressResponse } from '../../api/progress'

function formatHskCode(code: string): string {
  return code.replace(/^HSK_/, 'HSK ').replace(/_/g, '-')
}

export const PersonalProgressPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [data, setData] = useState<PersonalProgressResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadData = async () => {
    if (!user?.token) return
    setLoading(true)
    setError(null)
    try {
      const res = await getPersonalProgress(user.token)
      setData(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải thông tin tiến độ học tập')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [user?.token])

  const formatTimestamp = (isoString: string) => {
    try {
      const date = new Date(isoString)
      return date.toLocaleDateString('vi-VN', {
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

  const overallProgressPercentage =
    data && data.totalLessons > 0
      ? Math.round((data.completedLessons / data.totalLessons) * 1000) / 10
      : 0

  const hasAverageScore =
    data !== null &&
    typeof data.averageScorePercentage === 'number' &&
    Number.isFinite(data.averageScorePercentage)

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6 text-slate-800 pb-10">
      {/* Page Title & Action Bar (No duplicate header / no redundant back button) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5 m-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="truncate">Tiến độ học tập cá nhân</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-0">
            Tổng hợp bài học đã hoàn thành, vốn từ vựng tích lũy và kết quả học tập theo cấp độ HSK
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/history')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition cursor-pointer"
          >
            <History className="w-4 h-4 text-emerald-600" />
            <span>Lịch sử bài làm</span>
          </button>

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

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-3 text-rose-700">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold text-sm m-0">Đã xảy ra lỗi</p>
              <p className="text-xs mt-0.5 m-0">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="self-start sm:self-center px-3.5 py-1.5 bg-rose-600 text-white text-xs font-bold rounded-xl hover:bg-rose-700 transition cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !data && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        </div>
      )}

      {data && (
        <>
          {/* KPI Overview Cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {/* Card 1: Bài học hoàn thành */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-emerald-300 transition">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold px-2.5 py-1 bg-sky-50 text-sky-700 rounded-full whitespace-nowrap">
                  {overallProgressPercentage}% hoàn thành
                </span>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {data.completedLessons}{' '}
                  <span className="text-sm sm:text-base font-semibold text-slate-400">/ {data.totalLessons} bài</span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1 mb-0">Bài học đã hoàn thành</p>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 mt-4 overflow-hidden">
                <div
                  className="bg-sky-500 h-2 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, overallProgressPercentage)}%` }}
                />
              </div>
            </div>

            {/* Card 2: Từ vựng đã tích lũy */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-emerald-300 transition">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5" />
                  Đã ghi nhớ
                </span>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {data.learnedVocabulary}{' '}
                  <span className="text-sm sm:text-base font-semibold text-slate-400">từ</span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1 mb-0">Từ vựng đã tích lũy qua bài học</p>
              </div>
              <div className="mt-4 pt-2.5 border-t border-slate-100 text-xs text-slate-500">
                Duy trì thói quen ôn tập mỗi ngày
              </div>
            </div>

            {/* Card 3: Điểm trung bình bài tập */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-emerald-300 transition">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                    hasAverageScore
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {hasAverageScore ? 'Đạt chuẩn' : 'Chưa nộp bài'}
                </span>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {hasAverageScore ? (
                    <span className="text-emerald-600">{data.averageScorePercentage}%</span>
                  ) : (
                    <span className="text-slate-400 text-xl sm:text-2xl">Chưa có điểm</span>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1 mb-0">Điểm trung bình các bài tập</p>
              </div>
              <div className="mt-4 pt-2.5 border-t border-slate-100 text-xs text-slate-500">
                {hasAverageScore
                  ? 'Quy đổi trên thang điểm 100%'
                  : 'Nộp bài tập lớp để ghi nhận điểm số'}
              </div>
            </div>
          </section>

          {/* HSK Levels Progress Grid */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2 m-0">
                  <Layers className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Tiến độ theo cấp độ HSK</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5 mb-0">
                  Khung chương trình chuẩn hóa HSK 3.0
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/roadmap')}
                className="self-start sm:self-auto inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-emerald-600 hover:text-emerald-700 transition cursor-pointer bg-transparent border-none p-0"
              >
                <span>Xem lộ trình chi tiết</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {data.hskLevels.map((lvl) => {
                const isCompleted = lvl.totalLessons > 0 && lvl.completedLessons === lvl.totalLessons
                const safePct = typeof lvl.progressPercentage === 'number' ? lvl.progressPercentage : 0
                return (
                  <div
                    key={lvl.hskLevelId}
                    className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs hover:border-emerald-300 hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-extrabold px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg">
                          {formatHskCode(lvl.hskLevelCode)}
                        </span>
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Hoàn thành
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-slate-500">
                            {lvl.completedLessons} / {lvl.totalLessons} bài
                          </span>
                        )}
                      </div>

                      <h3 className="font-extrabold text-slate-900 text-base sm:text-lg m-0">
                        {lvl.hskLevelTitle}
                      </h3>
                    </div>

                    <div className="mt-5 space-y-2.5">
                      <div className="flex justify-between items-center text-xs font-bold text-slate-600">
                        <span>Tiến độ hoàn thành</span>
                        <span>{safePct}%</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-2 rounded-full transition-all duration-500 bg-emerald-500"
                          style={{ width: `${Math.min(100, safePct)}%` }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('/roadmap')}
                        className="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-extrabold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
                      >
                        <span>Học ngay</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Recent Activities Timeline */}
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-5">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2 m-0">
                <Clock className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Hoạt động gần đây</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5 mb-0">
                Nhật ký các bài học đã hoàn thành và bài tập đã nộp
              </p>
            </div>

            {data.recentActivities.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <p className="text-sm text-slate-700 font-bold m-0">Chưa có hoạt động nào được ghi nhận</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto m-0">
                  Hãy bắt đầu học bài đầu tiên trong Lộ trình học tập hoặc làm bài tập được giao để theo dõi tiến độ!
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/roadmap')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition cursor-pointer"
                  >
                    <span>Khám phá Lộ trình HSK</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentActivities.map((act, idx) => {
                  const isLesson = act.type === 'LESSON_COMPLETED'
                  return (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${
                          isLesson ? 'bg-sky-50 text-sky-600' : 'bg-emerald-50 text-emerald-600'
                        }`}
                      >
                        {isLesson ? <CheckCircle2 className="w-5 h-5" /> : <FileCheck className="w-5 h-5" />}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <h4 className="font-bold text-slate-900 text-sm truncate m-0">{act.title}</h4>
                          <span className="text-xs text-slate-400 shrink-0">
                            {formatTimestamp(act.timestamp)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-500">
                          {act.hskLevelTitle && (
                            <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                              {act.hskLevelTitle}
                            </span>
                          )}
                          {act.scorePercentage !== null && act.scorePercentage !== undefined && (
                            <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                              Điểm: {act.scorePercentage}%
                            </span>
                          )}
                          <span>{isLesson ? 'Đã hoàn thành bài học' : 'Đã nộp bài tập'}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
