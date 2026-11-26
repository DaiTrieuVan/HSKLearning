import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Flame, Award, Menu } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import type { StreakData } from '../api/streak'
import type { UserLevelData } from '../api/gamificationLevel'

interface AppHeaderProps {
  streak?: StreakData | null
  userLevel?: UserLevelData | null
  onToggleMobileSidebar?: () => void
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  streak,
  userLevel,
  onToggleMobileSidebar,
}) => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const isTeacher = user?.activeMode === 'TEACHER'
  const isAdmin = user?.roles.includes('ADMIN')
  const showStudentBadges = !isTeacher && !isAdmin && Boolean(streak || userLevel)

  return (
    <header
      className={`print:hidden h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 ${
        showStudentBadges ? '' : 'lg:hidden'
      }`}
    >
      {/* Left: Mobile/Tablet hamburger */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {onToggleMobileSidebar && (
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
            aria-label="Mở menu điều hướng"
          >
            <Menu size={20} />
          </button>
        )}
      </div>

      {/* Right: Student Gamification Badges */}
      {showStudentBadges && (
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Streak Badge */}
          {streak && (
            <div
              title={`Chuỗi học tập liên tục: ${streak.currentStreak} ngày!`}
              className="flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[0.82rem] font-extrabold shrink-0"
              style={{
                backgroundColor: streak.completedToday ? '#ffedd5' : '#f1f5f9',
                border: streak.completedToday ? '1.5px solid #fb923c' : '1px solid #cbd5e1',
                color: streak.completedToday ? '#c2410c' : '#64748b',
              }}
            >
              <Flame size={15} style={{ color: streak.completedToday ? '#ea580c' : '#94a3b8' }} />
              <span>{streak.currentStreak}</span>
              <span className="hidden sm:inline">ngày</span>
            </div>
          )}

          {/* Level Badge */}
          {userLevel && (
            <div
              onClick={() => navigate('/progress')}
              title={`Cấp ${userLevel.currentLevel}: ${userLevel.title}. Bấm xem tiến trình.`}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-xs sm:text-[0.82rem] font-extrabold cursor-pointer shrink-0"
              style={{
                backgroundColor: '#fef3c7',
                border: '1.5px solid #f59e0b',
                color: '#92400e',
              }}
            >
              <Award size={15} style={{ color: '#d97706' }} />
              <span>Cấp {userLevel.currentLevel}</span>
              <span className="hidden sm:inline">: {userLevel.title}</span>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
