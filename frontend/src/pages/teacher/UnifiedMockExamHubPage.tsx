import React from 'react'
import { useSearchParams } from 'react-router-dom'
import { Award, Layers } from 'lucide-react'
import { Hsk30ExamManagementPage } from './Hsk30ExamManagementPage'
import { MockExamManagementPage } from './MockExamManagementPage'

type ExamHubTab = 'hsk30' | 'custom'

export const UnifiedMockExamHubPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: ExamHubTab = searchParams.get('tab') === 'custom' ? 'custom' : 'hsk30'

  const handleSelectTab = (tab: ExamHubTab) => {
    setSearchParams(tab === 'hsk30' ? {} : { tab: 'custom' }, { replace: true })
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4 sm:space-y-5">
      {/* Unified Tab Switcher: Standard HSK 3.0 vs Custom Bank Mock Exams */}
      <div className="bg-white border border-slate-200 rounded-2xl p-1.5 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => handleSelectTab('hsk30')}
          className={`flex items-center gap-3 px-4 py-3 rounded-xl text-left transition cursor-pointer ${
            activeTab === 'hsk30'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              activeTab === 'hsk30'
                ? 'bg-white/20 text-white'
                : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold leading-tight truncate">
              Đề chuẩn HSK 3.0
            </div>
            <div
              className={`text-xs mt-0.5 truncate ${
                activeTab === 'hsk30' ? 'text-emerald-50' : 'text-slate-500'
              }`}
            >
              Khung mẫu HSK 1 (40 câu), HSK 2 (60 câu) &amp; HSK 3 (85 câu gồm Bài Nói) · Phòng thi thử chuẩn
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('custom')}
          className={`flex items-center gap-3 px-4 py-3 rounded-xl text-left transition cursor-pointer ${
            activeTab === 'custom'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              activeTab === 'custom'
                ? 'bg-white/20 text-white'
                : 'bg-sky-50 text-sky-600'
            }`}
          >
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold leading-tight truncate">
              Đề tự do (Giao lớp)
            </div>
            <div
              className={`text-xs mt-0.5 truncate ${
                activeTab === 'custom' ? 'text-emerald-50' : 'text-slate-500'
              }`}
            >
              Ghép từ Ngân hàng câu hỏi · Giao lớp có hạn nộp
            </div>
          </div>
        </button>
      </div>

      {/* Tab Body */}
      {activeTab === 'hsk30' ? <Hsk30ExamManagementPage /> : <MockExamManagementPage />}
    </div>
  )
}

