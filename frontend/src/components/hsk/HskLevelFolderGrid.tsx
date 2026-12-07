import React from 'react'
import {
  ArrowRight,
  BookOpen,
  FolderOpen,
  Headphones,
  Layers,
  Mic,
  PenLine,
  Plus,
} from 'lucide-react'

export interface HskLevelSkillChip {
  label: string
  icon: 'listening' | 'reading' | 'writing' | 'speaking'
  chipClass: string
}

export type SupportedHskLevel = 1 | 2 | 3 | 4

export interface HskLevelFolderMeta {
  level: SupportedHskLevel
  title: string
  subtitle: string
  gradientClass: string
  borderHoverClass: string
  accentTextClass: string
  questionLabel: string
  durationLabel: string
  passingLabel: string
  skills: HskLevelSkillChip[]
}

export const HSK_LEVEL_FOLDERS: HskLevelFolderMeta[] = [
  {
    level: 1,
    title: 'HSK 1',
    subtitle: 'Chuẩn 3.0 · Sơ cấp 1',
    gradientClass: 'from-lime-500 via-emerald-500 to-emerald-600',
    borderHoverClass: 'hover:border-emerald-400',
    accentTextClass: 'text-emerald-700',
    questionLabel: '40',
    durationLabel: "40'",
    passingLabel: '120/200',
    skills: [
      { label: 'Nghe · 20 câu', icon: 'listening', chipClass: 'bg-sky-50 text-sky-700 border-sky-200/80' },
      { label: 'Đọc · 20 câu', icon: 'reading', chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
    ],
  },
  {
    level: 2,
    title: 'HSK 2',
    subtitle: 'Chuẩn 3.0 · Có phần Viết',
    gradientClass: 'from-sky-400 via-sky-500 to-blue-600',
    borderHoverClass: 'hover:border-sky-400',
    accentTextClass: 'text-sky-700',
    questionLabel: '60',
    durationLabel: "60'",
    passingLabel: '180/300',
    skills: [
      { label: 'Nghe · 25 câu', icon: 'listening', chipClass: 'bg-sky-50 text-sky-700 border-sky-200/80' },
      { label: 'Đọc · 25 câu', icon: 'reading', chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
      { label: 'Viết · 10 câu', icon: 'writing', chipClass: 'bg-violet-50 text-violet-700 border-violet-200/80' },
    ],
  },
  {
    level: 3,
    title: 'HSK 3',
    subtitle: 'Chuẩn 3.0 · Đầy đủ 4 kỹ năng',
    gradientClass: 'from-violet-400 via-purple-500 to-indigo-600',
    borderHoverClass: 'hover:border-violet-400',
    accentTextClass: 'text-violet-700',
    questionLabel: '85 / 70',
    durationLabel: "98' / 73'",
    passingLabel: '180 & 60',
    skills: [
      { label: 'Nghe · 30', icon: 'listening', chipClass: 'bg-sky-50 text-sky-700 border-sky-200/80' },
      { label: 'Đọc · 30', icon: 'reading', chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
      { label: 'Viết · 10', icon: 'writing', chipClass: 'bg-violet-50 text-violet-700 border-violet-200/80' },
      { label: 'Nói · 15', icon: 'speaking', chipClass: 'bg-rose-50 text-rose-700 border-rose-200/80' },
    ],
  },
  {
    level: 4,
    title: 'HSK 4',
    subtitle: 'Chuẩn 3.0 · Trung cấp 4',
    gradientClass: 'from-amber-400 via-orange-500 to-rose-500',
    borderHoverClass: 'hover:border-orange-400',
    accentTextClass: 'text-orange-700',
    questionLabel: '75 / 70',
    durationLabel: "105' / 85'",
    passingLabel: '180 & 60',
    skills: [
      { label: 'Nghe · 32', icon: 'listening', chipClass: 'bg-sky-50 text-sky-700 border-sky-200/80' },
      { label: 'Đọc · 32', icon: 'reading', chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
      { label: 'Viết · 6', icon: 'writing', chipClass: 'bg-violet-50 text-violet-700 border-violet-200/80' },
      { label: 'Nói · 5', icon: 'speaking', chipClass: 'bg-rose-50 text-rose-700 border-rose-200/80' },
    ],
  },
]

export interface HskLevelFolderCount {
  total: number
  draftCount?: number
  readyCount?: number
}

interface HskLevelFolderGridProps {
  countsByLevel: Record<number, HskLevelFolderCount>
  loading?: boolean
  onSelectLevel: (level: SupportedHskLevel) => void
  onQuickCreateLevel?: (level: SupportedHskLevel) => void
  showCustomFolder?: boolean
  customFolderCount?: HskLevelFolderCount
  onSelectCustomFolder?: () => void
  onQuickCreateCustom?: () => void
}

const renderSkillIcon = (icon: HskLevelSkillChip['icon']) => {
  switch (icon) {
    case 'listening':
      return <Headphones className="w-3 h-3 shrink-0" />
    case 'reading':
      return <BookOpen className="w-3 h-3 shrink-0" />
    case 'writing':
      return <PenLine className="w-3 h-3 shrink-0" />
    case 'speaking':
      return <Mic className="w-3 h-3 shrink-0" />
  }
}

export const HskLevelFolderGrid: React.FC<HskLevelFolderGridProps> = ({
  countsByLevel,
  loading = false,
  onSelectLevel,
  onQuickCreateLevel,
  showCustomFolder = false,
  customFolderCount,
  onSelectCustomFolder,
  onQuickCreateCustom,
}) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs animate-pulse"
          >
            <div className="h-32 bg-slate-200" />
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="h-10 bg-slate-100 rounded-lg" />
                <div className="h-10 bg-slate-100 rounded-lg" />
                <div className="h-10 bg-slate-100 rounded-lg" />
              </div>
              <div className="h-6 w-2/3 bg-slate-100 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Main HSK Level Folders */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {HSK_LEVEL_FOLDERS.map((meta) => {
          const stats = countsByLevel[meta.level] || { total: 0, draftCount: 0, readyCount: 0 }
          return (
            <div
              key={meta.level}
              role="button"
              tabIndex={0}
              onClick={() => onSelectLevel(meta.level)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectLevel(meta.level)
                }
              }}
              className={`bg-white rounded-2xl border border-slate-200 ${meta.borderHoverClass} overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500`}
            >
              {/* Colored Folder Banner */}
              <div
                className={`relative h-32 bg-gradient-to-br ${meta.gradientClass} px-5 py-4 flex flex-col justify-between select-none overflow-hidden`}
              >
                <FolderOpen className="w-24 h-24 text-white/10 absolute -bottom-4 -left-3 pointer-events-none" />

                <div className="flex items-center justify-between gap-2 relative z-10">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/15 text-white text-[11px] font-bold backdrop-blur-xs">
                    <FolderOpen className="w-3 h-3 shrink-0" />
                    <span>{meta.subtitle}</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    {typeof stats.draftCount === 'number' && stats.draftCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400/95 text-slate-900 text-[11px] font-extrabold shadow-xs whitespace-nowrap">
                        {stats.draftCount} nháp
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-800 text-xs font-extrabold shadow-xs whitespace-nowrap">
                      {stats.total} đề
                    </span>
                  </div>
                </div>

                <div className="relative z-10 text-center pb-1">
                  <div className="text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-xs">
                    {meta.title}
                  </div>
                </div>
              </div>

              {/* Structured Exam Metrics + Skill Pills */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                <div className="space-y-3">
                  <div className="grid grid-cols-3 divide-x divide-slate-100 text-center bg-slate-50/70 rounded-xl py-2.5 px-1 border border-slate-100">
                    <div className="px-1">
                      <div className="text-sm font-extrabold text-slate-900 leading-tight">
                        {meta.questionLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">câu hỏi</div>
                    </div>
                    <div className="px-1">
                      <div className="text-sm font-extrabold text-slate-900 leading-tight">
                        {meta.durationLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">thời gian</div>
                    </div>
                    <div className="px-1">
                      <div className="text-sm font-extrabold text-slate-900 leading-tight">
                        {meta.passingLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">điểm đạt</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {meta.skills.map((sk) => (
                      <span
                        key={sk.label}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${sk.chipClass}`}
                      >
                        {renderSkillIcon(sk.icon)}
                        <span>{sk.label}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Folder Footer Row */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${meta.accentTextClass} group-hover:translate-x-0.5 transition-transform`}
                  >
                    <span>Mở thư mục {meta.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </span>

                  {onQuickCreateLevel && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onQuickCreateLevel(meta.level)
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>Tạo đề</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Optional Custom Exercises Folder (Teacher /exercises only) */}
      {showCustomFolder && onSelectCustomFolder && (
        <div
          role="button"
          tabIndex={0}
          onClick={onSelectCustomFolder}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onSelectCustomFolder()
            }
          }}
          className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 group cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-700 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Layers className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 group-hover:text-indigo-700 transition">
                  Bài tập tự do (Ngân hàng câu hỏi)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-xs font-extrabold whitespace-nowrap">
                  {customFolderCount?.total ?? 0} bài
                </span>
                {typeof customFolderCount?.draftCount === 'number' && customFolderCount.draftCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold whitespace-nowrap">
                    {customFolderCount.draftCount} nháp
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Các bài tập và bài kiểm tra tự ghép từ Ngân hàng câu hỏi để giao trực tiếp cho lớp học.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onQuickCreateCustom && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onQuickCreateCustom()
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Tạo bài tập</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 group-hover:bg-slate-200/80 text-slate-700 text-xs font-bold transition whitespace-nowrap">
              <span>Mở thư mục</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

