import React, { useState, useMemo } from 'react'
import {
  PlusCircle,
  Zap,
  Award,
  Users,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  X,
} from 'lucide-react'
import type { ClassItem } from '../../api/classroom'

interface VocapyQuickActionsProps {
  onNavigate: (path: string) => void
  enrolledClasses?: ClassItem[]
  loadingClasses?: boolean
}

export const VocapyQuickActions: React.FC<VocapyQuickActionsProps> = ({
  onNavigate,
  enrolledClasses = [],
  loadingClasses = false,
}) => {
  const [showClassPicker, setShowClassPicker] = useState(false)

  // Prioritize active classes over archived classes for quick access
  const sortedClasses = useMemo(() => {
    return [...enrolledClasses].sort((a, b) => {
      if (a.status === b.status) return 0
      return a.status === 'ACTIVE' ? -1 : 1
    })
  }, [enrolledClasses])

  const hasJoinedClasses = sortedClasses.length > 0
  const hasSingleClass = sortedClasses.length === 1
  const hasMultipleClasses = sortedClasses.length > 1

  const classActionMeta = useMemo(() => {
    if (loadingClasses && !hasJoinedClasses) {
      return {
        title: 'Lớp học & Bài tập',
        subtitle: 'Đang tải danh sách lớp...',
        badge: null as string | null,
      }
    }
    if (hasSingleClass) {
      return {
        title: 'Lớp học & Bài tập',
        subtitle: `Vào lớp: ${sortedClasses[0].title}`,
        badge: '1 lớp',
      }
    }
    if (hasMultipleClasses) {
      return {
        title: 'Lớp học & Bài tập',
        subtitle: `Đang học ${sortedClasses.length} lớp • Chọn lớp nhanh`,
        badge: `${sortedClasses.length} lớp`,
      }
    }
    return {
      title: 'Tham gia lớp học',
      subtitle: 'Nhập mã mời để vào lớp & làm bài',
      badge: null as string | null,
    }
  }, [loadingClasses, hasJoinedClasses, hasSingleClass, hasMultipleClasses, sortedClasses])

  const handleClassActionClick = () => {
    if (loadingClasses && !hasJoinedClasses) return
    if (hasSingleClass) {
      onNavigate(`/classes/${sortedClasses[0].id}`)
      return
    }
    if (hasMultipleClasses) {
      setShowClassPicker((prev) => !prev)
      return
    }
    onNavigate('/classes/join')
  }

  const actions = [
    {
      id: 'add_vocab',
      title: 'Thêm từ & Bộ từ',
      subtitle: 'Tạo từ vựng cá nhân & Bộ từ AI',
      badge: null as string | null,
      onClick: () => onNavigate('/vocab-sets'),
      icon: PlusCircle,
      iconBg: '#eff6ff',
      iconColor: '#2563eb',
      isExpandable: false,
      isExpanded: false,
    },
    {
      id: 'practice',
      title: 'Luyện tập SRS',
      subtitle: 'Flashcard & Thuật toán lặp lại',
      badge: null as string | null,
      onClick: () => onNavigate('/srs/review'),
      icon: Zap,
      iconBg: '#fef3c7',
      iconColor: '#d97706',
      isExpandable: false,
      isExpanded: false,
    },
    {
      id: 'leaderboard',
      title: 'Bảng thành tích',
      subtitle: 'Xem tiến độ học & Cấp độ XP',
      badge: null as string | null,
      onClick: () => onNavigate('/progress'),
      icon: Award,
      iconBg: '#ecfdf5',
      iconColor: '#059669',
      isExpandable: false,
      isExpanded: false,
    },
    {
      id: 'community',
      title: classActionMeta.title,
      subtitle: classActionMeta.subtitle,
      badge: classActionMeta.badge,
      onClick: handleClassActionClick,
      icon: hasJoinedClasses ? GraduationCap : Users,
      iconBg: hasJoinedClasses ? '#ecfdf5' : '#faf5ff',
      iconColor: hasJoinedClasses ? '#059669' : '#9333ea',
      isExpandable: hasMultipleClasses,
      isExpanded: showClassPicker,
    },
  ]

  return (
    <div style={{ marginBottom: '28px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '14px',
        }}
      >
        <h3
          style={{
            fontSize: '0.98rem',
            fontWeight: 800,
            color: 'var(--text-main)',
            textTransform: 'uppercase',
            letterSpacing: '0.6px',
            margin: 0,
          }}
        >
          Truy cập nhanh
        </h3>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '14px',
        }}
      >
        {actions.map((act) => {
          const IconComp = act.icon
          const isActiveCard = act.isExpanded
          return (
            <div
              key={act.id}
              onClick={act.onClick}
              className="game-card"
              style={{
                padding: '16px 18px',
                backgroundColor: '#ffffff',
                border: isActiveCard ? '1.5px solid var(--primary)' : '1.5px solid var(--border-card)',
                borderRadius: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: act.id === 'community' && loadingClasses && !hasJoinedClasses ? 'wait' : 'pointer',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--primary)'
                e.currentTarget.style.transform = 'translateY(-2px)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = isActiveCard ? 'var(--primary)' : 'var(--border-card)'
                e.currentTarget.style.transform = 'translateY(0)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '12px',
                    backgroundColor: act.iconBg,
                    color: act.iconColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <IconComp size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      marginBottom: '3px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 800,
                        color: 'var(--text-main)',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {act.title}
                    </span>
                    {act.badge && (
                      <span
                        className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0"
                      >
                        {act.badge}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '0.74rem',
                      color: 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {act.subtitle}
                  </div>
                </div>
              </div>

              <div style={{ color: isActiveCard ? 'var(--primary)' : '#94a3b8', paddingLeft: '8px', flexShrink: 0 }}>
                {act.isExpandable ? (
                  isActiveCard ? <ChevronUp size={16} /> : <ChevronDown size={16} />
                ) : (
                  <ArrowRight size={16} />
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Inline Quick Class Picker when student is enrolled in multiple classes (No modal) */}
      {hasMultipleClasses && showClassPicker && (
        <div className="mt-3.5 bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 shadow-xs animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-sm font-bold text-slate-900">
                Chọn lớp học của bạn ({sortedClasses.length})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/classes/join')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-semibold transition cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Tham gia thêm lớp</span>
              </button>
              <button
                type="button"
                onClick={() => setShowClassPicker(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Đóng danh sách chọn lớp"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sortedClasses.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => onNavigate(`/classes/${cls.id}`)}
                className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition flex items-center justify-between gap-3 group cursor-pointer bg-slate-50/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                        cls.status === 'ARCHIVED'
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {cls.status === 'ARCHIVED' ? 'Lưu trữ' : 'Đang học'}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-400">
                      {cls.joinCode}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate group-hover:text-emerald-700 transition">
                    {cls.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    GV: {cls.teacherName} • {cls.memberCount} học viên
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

