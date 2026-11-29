import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Check,
  Loader2,
  Plus,
  Search,
  Share2,
  Users,
  X,
} from 'lucide-react'
import type { VocabSetItem } from '../../api/content'
import type { ClassItem } from '../../api/classroom'

interface AssignVocabSetClassesDrawerProps {
  isOpen: boolean
  vocabSet: VocabSetItem | null
  classes: ClassItem[]
  onClose: () => void
  onToggleClassAssignment: (classItem: ClassItem, currentlyAssigned: boolean) => Promise<void>
}

export const AssignVocabSetClassesDrawer: React.FC<AssignVocabSetClassesDrawerProps> = ({
  isOpen,
  vocabSet,
  classes,
  onClose,
  onToggleClassAssignment,
}) => {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [busyClassId, setBusyClassId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setSearch('')
    setError(null)
  }, [isOpen, vocabSet?.id])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && busyClassId === null) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, busyClassId, onClose])

  const assignedClassIds = useMemo(() => {
    return new Set((vocabSet?.assignedClasses || []).map((c) => c.classId))
  }, [vocabSet?.assignedClasses])

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q
      ? classes.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.joinCode.toLowerCase().includes(q)
        )
      : classes
    // Put assigned classes first for quick visibility
    return [...list].sort((a, b) => {
      const aAssigned = assignedClassIds.has(a.id) ? 0 : 1
      const bAssigned = assignedClassIds.has(b.id) ? 0 : 1
      if (aAssigned !== bAssigned) return aAssigned - bAssigned
      return a.title.localeCompare(b.title, 'vi')
    })
  }, [classes, search, assignedClassIds])

  if (!isOpen || !vocabSet) return null

  const handleToggle = async (cls: ClassItem) => {
    const isAssigned = assignedClassIds.has(cls.id)
    try {
      setBusyClassId(cls.id)
      setError(null)
      await onToggleClassAssignment(cls, isAssigned)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật phân bổ lớp học')
    } finally {
      setBusyClassId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
        onClick={() => busyClassId === null && onClose()}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-8">
        <div className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Share2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 m-0 truncate">
                  Giao bộ từ cho lớp học
                </h2>
                <p className="text-xs text-slate-500 m-0 truncate" title={vocabSet.title}>
                  {vocabSet.title} · {assignedClassIds.size}/{classes.length} lớp đang dùng
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search */}
          {classes.length > 4 && (
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên lớp hoặc mã tham gia..."
                  className="game-input w-full box-border pl-9 pr-8 py-2 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Xóa từ khóa"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold mb-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {classes.length === 0 ? (
              <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                <Users className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
                <p className="text-sm font-bold text-slate-700 m-0 mb-1">
                  Bạn chưa có lớp học nào
                </p>
                <p className="text-xs text-slate-500 m-0 mb-4">
                  Tạo lớp học đầu tiên để chia sẻ bộ từ vựng này cho học sinh.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    navigate('/classes/create')
                  }}
                  className="btn-gamified btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo lớp học mới</span>
                </button>
              </div>
            ) : filteredClasses.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                Không tìm thấy lớp học phù hợp với &ldquo;{search}&rdquo;.
              </div>
            ) : (
              filteredClasses.map((cls) => {
                const isAssigned = assignedClassIds.has(cls.id)
                const isBusy = busyClassId === cls.id
                return (
                  <div
                    key={cls.id}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                      isAssigned
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-800 truncate">
                        {cls.title}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-2 mt-0.5">
                        <span>Mã: {cls.joinCode}</span>
                        {typeof cls.memberCount === 'number' && (
                          <span>· {cls.memberCount} học viên</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggle(cls)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                        isAssigned
                          ? 'bg-emerald-600 text-white hover:bg-rose-600'
                          : 'bg-slate-100 text-slate-700 hover:bg-emerald-600 hover:text-white'
                      }`}
                      title={isAssigned ? 'Bấm để gỡ bộ từ khỏi lớp này' : 'Bấm để giao bộ từ cho lớp này'}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isAssigned ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{isAssigned ? 'Đã giao' : 'Giao lớp'}</span>
                    </button>
                  </div>
                )
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between shrink-0">
            <span className="text-[11px] font-semibold text-slate-500">
              Bấm lại vào nút &ldquo;Đã giao&rdquo; để gỡ khỏi lớp.
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
            >
              Xong
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
