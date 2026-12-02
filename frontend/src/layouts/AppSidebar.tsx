import React, { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  BookMarked,
  BookOpen,
  BrainCircuit,
  Search,
  BarChart3,
  Clock,
  HelpCircle,
  FileCheck,
  ShieldCheck,
  GraduationCap,
  Headphones,
  PenTool,
  Mic,
  Bot,
  Award,
  Layers,
  BookA,
  Gamepad2,
  User,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  Presentation,
  Library,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getSrsSummary, type SrsSummary } from '../api/srs'

interface AppSidebarProps {
  isCollapsed: boolean
  isMobileOpen?: boolean
  onCloseMobile?: () => void
  onToggleCollapse: () => void
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isCollapsed: desktopCollapsed,
  isMobileOpen = false,
  onCloseMobile,
  onToggleCollapse,
}) => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // Trên mobile/tablet slide-over drawer luôn hiển thị đầy đủ tên mục điều hướng
  const isCollapsed = desktopCollapsed && !isMobileOpen

  const [srsSummary, setSrsSummary] = useState<SrsSummary | null>(null)

  const isTeacher = user?.activeMode === 'TEACHER'
  const isAdmin = user?.roles.includes('ADMIN')

  useEffect(() => {
    // Chỉ tải SRS khi ở chế độ học sinh
    if (user && !isAdmin && !isTeacher) {
      getSrsSummary(user.token)
        .then((data) => setSrsSummary(data))
        .catch(() => {})
    }
  }, [user, isAdmin, isTeacher])

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/'
    }
    return location.pathname.startsWith(path)
  }

  const navItemStyle = (active: boolean) => ({
    display: 'flex',
    alignItems: 'center',
    gap: isCollapsed ? '0px' : '12px',
    justifyContent: isCollapsed ? 'center' : 'flex-start',
    padding: isCollapsed ? '12px 0' : '10px 14px',
    borderRadius: 'var(--radius-md)',
    backgroundColor: active ? 'var(--primary-light)' : 'transparent',
    color: active ? 'var(--primary)' : 'var(--text-main)',
    fontWeight: active ? 800 : 600,
    fontSize: '0.88rem',
    border: 'none',
    width: '100%',
    cursor: 'pointer',
    transition: 'all 0.18s ease',
    textAlign: 'left' as const,
    position: 'relative' as const,
  })

  return (
    <aside
      className={`print:hidden fixed inset-y-0 left-0 z-50 h-screen bg-white border-r border-slate-200 flex flex-col justify-between overflow-y-auto overflow-x-hidden transition-all duration-200 lg:sticky lg:top-0 lg:shrink-0 ${
        isMobileOpen ? 'translate-x-0 shadow-2xl w-[260px]' : '-translate-x-full lg:translate-x-0 w-[260px]'
      } ${desktopCollapsed ? 'lg:w-[72px]' : 'lg:w-[250px]'}`}
    >
      {/* Top Brand / Logo */}
      <div>
        <div
          className="flex items-center justify-between border-b border-slate-200"
          style={{ padding: isCollapsed ? '18px 0' : '18px 16px' }}
        >
          <div
            onClick={() => navigate('/')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              cursor: 'pointer',
              flex: 1,
              minWidth: 0,
            }}
            title="HSK Master - Trang chủ"
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--primary)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: '1.25rem',
                flexShrink: 0,
                boxShadow: '0 3px 8px rgba(16, 185, 129, 0.3)',
              }}
              className="hanzi"
            >
              华
            </div>
            {!isCollapsed && (
              <div style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 900, fontSize: '1.15rem', color: 'var(--text-main)', letterSpacing: '-0.3px' }}>
                  HSK Master<span style={{ color: 'var(--primary)' }}>.</span>
                </div>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                  {isAdmin ? 'HỆ THỐNG QUẢN TRỊ' : isTeacher ? 'KHÔNG GIAN GIÁO VIÊN' : 'KHÔNG GIAN HỌC SINH'}
                </div>
              </div>
            )}
          </div>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              aria-label="Đóng thanh menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <div style={{ padding: isCollapsed ? '16px 8px' : '16px 12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          
          {/* KHÔNG GIAN 1: GIÁO VIÊN (activeMode === 'TEACHER') */}
          {isTeacher && !isAdmin && (
            <>
              {/* 1. Trang chủ Giáo viên */}
              <button
                type="button"
                onClick={() => navigate('/')}
                style={navItemStyle(isActive('/'))}
                title={isCollapsed ? 'Trang chủ Giáo viên' : undefined}
              >
                <LayoutDashboard size={20} style={{ flexShrink: 0, color: isActive('/') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Trang chủ</span>}
              </button>

              {/* 2. Kho từ vựng của tôi */}
              <button
                type="button"
                onClick={() => navigate('/private-vocab')}
                style={navItemStyle(isActive('/private-vocab') || isActive('/teacher/private-vocab'))}
                title={isCollapsed ? 'Kho từ vựng của tôi' : undefined}
              >
                <BookOpen size={20} style={{ flexShrink: 0, color: (isActive('/private-vocab') || isActive('/teacher/private-vocab')) ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Kho từ vựng của tôi</span>}
              </button>

              {/* 3. Bộ từ vựng của lớp */}
              <button
                type="button"
                onClick={() => navigate('/vocab-sets')}
                style={navItemStyle(isActive('/vocab-sets'))}
                title={isCollapsed ? 'Bộ từ vựng của lớp' : undefined}
              >
                <BookMarked size={20} style={{ flexShrink: 0, color: isActive('/vocab-sets') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Bộ từ vựng của lớp</span>}
              </button>

              {/* 3.1. Quản lý giáo trình (PDF / PowerPoint) */}
              <button
                type="button"
                onClick={() => navigate('/materials')}
                style={navItemStyle(isActive('/materials'))}
                title={isCollapsed ? 'Giáo trình' : undefined}
              >
                <Presentation size={20} style={{ flexShrink: 0, color: isActive('/materials') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Giáo trình</span>}
              </button>

              {/* 3. Ngân hàng câu hỏi */}
              <button
                type="button"
                onClick={() => navigate('/questions')}
                style={navItemStyle(isActive('/questions'))}
                title={isCollapsed ? 'Ngân hàng câu hỏi' : undefined}
              >
                <HelpCircle size={20} style={{ flexShrink: 0, color: isActive('/questions') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Ngân hàng câu hỏi</span>}
              </button>

              {/* 4. Bài tập & Đề thi (Gom thống nhất Bài tập thường & Đề mẫu HSK 3.0) */}
              <button
                type="button"
                onClick={() => navigate('/exercises')}
                style={navItemStyle(isActive('/exercises') || isActive('/mock-exams') || isActive('/hsk30/exams'))}
                title={isCollapsed ? 'Bài tập & Đề thi' : undefined}
              >
                <FileCheck
                  size={20}
                  style={{
                    flexShrink: 0,
                    color:
                      isActive('/exercises') || isActive('/mock-exams') || isActive('/hsk30/exams')
                        ? 'var(--primary)'
                        : '#64748b',
                  }}
                />
                {!isCollapsed && <span>Bài tập & Đề thi</span>}
              </button>

              {/* 6. Tra cứu từ vựng (Hỗ trợ soạn bài) */}
              <button
                type="button"
                onClick={() => navigate('/vocab-search')}
                style={navItemStyle(isActive('/vocab-search'))}
                title={isCollapsed ? 'Tra cứu từ vựng' : undefined}
              >
                <Search size={20} style={{ flexShrink: 0, color: isActive('/vocab-search') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Tra cứu từ vựng</span>}
              </button>
            </>
          )}

          {/* KHÔNG GIAN 2: HỌC SINH (!isTeacher && !isAdmin) */}
          {!isTeacher && !isAdmin && (
            <>
              {/* 1. Trang chủ */}
              <button
                type="button"
                onClick={() => navigate('/')}
                style={navItemStyle(isActive('/'))}
                title={isCollapsed ? 'Trang chủ' : undefined}
              >
                <LayoutDashboard size={20} style={{ flexShrink: 0, color: isActive('/') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Trang chủ</span>}
              </button>

              {/* 1.1. Bộ từ vựng */}
              <button
                type="button"
                onClick={() => navigate('/vocab-sets')}
                style={navItemStyle(isActive('/vocab-sets'))}
                title={isCollapsed ? 'Bộ từ vựng' : undefined}
              >
                <Layers size={20} style={{ flexShrink: 0, color: isActive('/vocab-sets') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Bộ từ vựng</span>}
              </button>

              {/* 1.2. Từ vựng */}
              <button
                type="button"
                onClick={() => navigate('/words')}
                style={navItemStyle(isActive('/words'))}
                title={isCollapsed ? 'Từ vựng' : undefined}
              >
                <BookA size={20} style={{ flexShrink: 0, color: isActive('/words') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Từ vựng</span>}
              </button>

              {/* 1.3. Luyện tập phản xạ (Vocapy Games) */}
              <button
                type="button"
                onClick={() => navigate('/practice')}
                style={navItemStyle(isActive('/practice'))}
                title={isCollapsed ? 'Luyện tập phản xạ' : undefined}
              >
                <Gamepad2 size={20} style={{ flexShrink: 0, color: isActive('/practice') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Luyện tập</span>}
              </button>

              {/* 2. Lộ trình HSK */}
              <button
                type="button"
                onClick={() => navigate('/roadmap')}
                style={navItemStyle(isActive('/roadmap') || isActive('/lessons'))}
                title={isCollapsed ? 'Lộ trình HSK' : undefined}
              >
                <BookMarked size={20} style={{ flexShrink: 0, color: (isActive('/roadmap') || isActive('/lessons')) ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Lộ trình HSK</span>}
              </button>

              {/* 2.1. Thư viện giáo trình công khai (PDF / PPTX) */}
              <button
                type="button"
                onClick={() => navigate('/materials/library')}
                style={navItemStyle(isActive('/materials/library'))}
                title={isCollapsed ? 'Thư viện giáo trình' : undefined}
              >
                <Library size={20} style={{ flexShrink: 0, color: isActive('/materials/library') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Thư viện giáo trình</span>}
              </button>

              {/* 3.1. Luyện nghe hiểu (HTT-10-CN-001) */}
              <button
                type="button"
                onClick={() => navigate('/listening')}
                style={navItemStyle(isActive('/listening'))}
                title={isCollapsed ? 'Luyện nghe hiểu' : undefined}
              >
                <Headphones size={20} style={{ flexShrink: 0, color: isActive('/listening') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Luyện nghe hiểu</span>}
              </button>

              {/* 3.1.1. Luyện viết chữ Hán (HTT-10-CN-002) */}
              <button
                type="button"
                onClick={() => navigate('/writing')}
                style={navItemStyle(isActive('/writing'))}
                title={isCollapsed ? 'Luyện viết chữ Hán' : undefined}
              >
                <PenTool size={20} style={{ flexShrink: 0, color: isActive('/writing') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Luyện viết chữ Hán</span>}
              </button>

              {/* 3.1.2. Luyện phát âm (HTT-10-CN-003) */}
              <button
                type="button"
                onClick={() => navigate('/pronunciation')}
                style={navItemStyle(isActive('/pronunciation'))}
                title={isCollapsed ? 'Luyện phát âm' : undefined}
              >
                <Mic size={20} style={{ flexShrink: 0, color: isActive('/pronunciation') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Luyện phát âm</span>}
              </button>

              {/* 3.1.3. Trợ lý AI tiếng Việt (HTT-10-CN-004) */}
              <button
                type="button"
                onClick={() => navigate('/ai-assistant')}
                style={navItemStyle(isActive('/ai-assistant'))}
                title={isCollapsed ? 'Trợ lý AI' : undefined}
              >
                <Bot size={20} style={{ flexShrink: 0, color: isActive('/ai-assistant') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Trợ lý AI</span>}
              </button>

              {/* 3.2. Thi thử Chuẩn HSK 3.0 */}
              <button
                type="button"
                onClick={() => navigate('/hsk30/exams')}
                style={navItemStyle(isActive('/hsk30/exams'))}
                title={isCollapsed ? 'Thi thử HSK 3.0' : undefined}
              >
                <Award size={20} style={{ flexShrink: 0, color: isActive('/hsk30/exams') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Thi thử HSK 3.0</span>}
              </button>

              {/* 4. Ôn từ SRS */}
              <button
                type="button"
                onClick={() => navigate('/srs/review')}
                style={navItemStyle(isActive('/srs/review'))}
                title={isCollapsed ? 'Ôn từ SRS' : undefined}
              >
                <BrainCircuit size={20} style={{ flexShrink: 0, color: isActive('/srs/review') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <span>Ôn từ SRS</span>
                    {srsSummary && srsSummary.dueTodayCount > 0 && (
                      <span
                        style={{
                          backgroundColor: '#ef4444',
                          color: '#ffffff',
                          borderRadius: 'var(--radius-full)',
                          padding: '1px 7px',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                        }}
                      >
                        {srsSummary.dueTodayCount}
                      </span>
                    )}
                  </div>
                )}
                {isCollapsed && srsSummary && srsSummary.dueTodayCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '6px',
                      right: '6px',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: '#ef4444',
                    }}
                  />
                )}
              </button>

              {/* 5. Tra cứu từ vựng */}
              <button
                type="button"
                onClick={() => navigate('/vocab-search')}
                style={navItemStyle(isActive('/vocab-search'))}
                title={isCollapsed ? 'Tra cứu từ vựng' : undefined}
              >
                <Search size={20} style={{ flexShrink: 0, color: isActive('/vocab-search') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Tra cứu từ vựng</span>}
              </button>

              {/* 6. Tiến độ cá nhân */}
              <button
                type="button"
                onClick={() => navigate('/progress')}
                style={navItemStyle(isActive('/progress'))}
                title={isCollapsed ? 'Tiến độ học tập' : undefined}
              >
                <BarChart3 size={20} style={{ flexShrink: 0, color: isActive('/progress') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Tiến độ học tập</span>}
              </button>

              {/* 7. Lịch sử bài tập */}
              <button
                type="button"
                onClick={() => navigate('/history')}
                style={navItemStyle(isActive('/history'))}
                title={isCollapsed ? 'Lịch sử nộp bài' : undefined}
              >
                <Clock size={20} style={{ flexShrink: 0, color: isActive('/history') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Lịch sử nộp bài</span>}
              </button>

              {/* 8. Lịch sử thi thử HSK (HTT-09-CN-004) */}
              <button
                type="button"
                onClick={() => navigate('/mock-exams/history')}
                style={navItemStyle(isActive('/mock-exams/history'))}
                title={isCollapsed ? 'Lịch sử thi thử HSK' : undefined}
              >
                <GraduationCap size={20} style={{ flexShrink: 0, color: isActive('/mock-exams/history') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Lịch sử thi thử HSK</span>}
              </button>
            </>
          )}

          {/* KHÔNG GIAN 3: QUẢN TRỊ VIÊN (ADMIN) */}
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => navigate('/')}
                style={navItemStyle(isActive('/'))}
                title={isCollapsed ? 'Duyệt giáo viên & Quản trị' : undefined}
              >
                <ShieldCheck size={20} style={{ flexShrink: 0, color: isActive('/') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Bảng điều khiển Admin</span>}
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/roadmap')}
                style={navItemStyle(isActive('/admin/roadmap'))}
                title={isCollapsed ? 'Quản trị Lộ trình HSK' : undefined}
              >
                <BookMarked size={20} style={{ flexShrink: 0, color: isActive('/admin/roadmap') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Quản trị Lộ trình HSK</span>}
              </button>

              <button
                type="button"
                onClick={() => navigate('/materials')}
                style={navItemStyle(isActive('/materials'))}
                title={isCollapsed ? 'Giáo trình hệ thống' : undefined}
              >
                <Presentation size={20} style={{ flexShrink: 0, color: isActive('/materials') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Giáo trình hệ thống</span>}
              </button>

              <button
                type="button"
                onClick={() => navigate('/listening')}
                style={navItemStyle(isActive('/listening'))}
                title={isCollapsed ? 'Kho luyện nghe' : undefined}
              >
                <Headphones size={20} style={{ flexShrink: 0, color: isActive('/listening') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Kho luyện nghe</span>}
              </button>

              <button
                type="button"
                onClick={() => navigate('/hsk30/exams')}
                style={navItemStyle(isActive('/hsk30/exams'))}
                title={isCollapsed ? 'Kho đề thi HSK 3.0' : undefined}
              >
                <Award size={20} style={{ flexShrink: 0, color: isActive('/hsk30/exams') ? 'var(--primary)' : '#64748b' }} />
                {!isCollapsed && <span>Kho đề thi HSK 3.0</span>}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bottom Footer: User Profile & Collapse Toggle */}
      <div style={{ borderTop: '1px solid var(--border-card)', padding: isCollapsed ? '12px 6px' : '14px 12px' }}>
        {/* User Card */}
        <div
          onClick={() => navigate('/profile')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isCollapsed ? '0' : '10px',
            justifyContent: isCollapsed ? 'center' : 'flex-start',
            padding: '8px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: '#f8fafc',
            cursor: 'pointer',
            transition: 'background-color 0.15s ease',
            marginBottom: '8px',
          }}
          title={isCollapsed ? `${user?.fullName || 'Tài khoản'}` : 'Bấm để xem hồ sơ'}
        >
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              flexShrink: 0,
              overflow: 'hidden',
            }}
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <User size={18} />
            )}
          </div>
          {!isCollapsed && (
            <div style={{ overflow: 'hidden', flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.fullName || 'Người dùng'}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {isTeacher ? 'Giáo viên' : isAdmin ? 'Quản trị viên' : 'Học sinh'}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons: Collapse (desktop) + Logout */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex flex-1 items-center justify-center gap-1.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 text-xs font-bold cursor-pointer hover:bg-slate-50"
            title={desktopCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
          >
            {desktopCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            {!desktopCollapsed && <span>Thu gọn</span>}
          </button>

          <button
            type="button"
            onClick={logout}
            style={{
              padding: '7px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid #fee2e2',
              backgroundColor: '#fff1f2',
              color: '#b91c1c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
            className="flex-1 lg:flex-none gap-1.5 text-xs font-bold"
            title="Đăng xuất"
          >
            <LogOut size={16} />
            <span className="lg:hidden">Đăng xuất</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
