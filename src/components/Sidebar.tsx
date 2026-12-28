import React from 'react';
import {
  FileText,
  CalendarCheck,
  BookOpen,
  FileQuestion,
  Plus,
  UserCheck,
  LogOut,
  Sun,
  Moon,
  ShieldCheck,
  ChevronDown,
  X,
  GraduationCap,
  User,
  Tag,
  KeyRound,
  CreditCard,
  PanelLeftClose,
  FolderKanban,
} from 'lucide-react';
import { ClassItem, StudentUser } from '../types';
import { AppLogo } from './AppLogo';
import { BackgroundPicker } from './BackgroundPicker';

export interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isDesktopOpen?: boolean;
  onToggleDesktop?: () => void;
  isAdmin: boolean;
  onToggleAdmin: () => void;
  classes: ClassItem[];
  activeClass?: ClassItem;
  activeClassName: string;
  selectedClassId: string;
  onSelectClass?: (classId: string) => void;
  onManageClasses?: () => void;
  onManageSubjects?: () => void;
  onSwitchClass?: () => void;
  activeTab: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons';
  onTabChange: (tab: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons') => void;
  totalFilesCount: number;
  totalQuizzesCount: number;
  totalHomeworkCount: number;
  totalProjectsCount?: number;
  todayHomeworkCount: number;
  totalLessonsCount: number;
  currentStudent?: StudentUser | null;
  onOpenStudentAuth?: (mode?: 'login' | 'register') => void;
  onStudentLogout?: () => void;
  onOpenStudentSubmissions?: () => void;
  onOpenStudentProfile?: () => void;
  onOpenUpload?: () => void;
  onOpenCreateQuiz?: () => void;
  onOpenAddHomework?: () => void;
  onOpenAddProject?: () => void;
  onOpenAddLesson?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isTakingQuiz?: boolean;
  adminName?: string;
  onOpenAdminProfile?: () => void;
  onOpenStudentIdPass?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen = false,
  onClose,
  isDesktopOpen = true,
  onToggleDesktop,
  isAdmin,
  onToggleAdmin,
  classes,
  activeClass,
  activeClassName,
  selectedClassId,
  onSelectClass,
  onManageClasses,
  onManageSubjects,
  onManageStudents,
  onSwitchClass,
  activeTab,
  onTabChange,
  totalFilesCount,
  totalQuizzesCount,
  totalHomeworkCount,
  totalProjectsCount = 0,
  todayHomeworkCount,
  totalLessonsCount,
  currentStudent,
  onOpenStudentAuth,
  onStudentLogout,
  onOpenStudentSubmissions,
  onOpenStudentProfile,
  onOpenUpload,
  onOpenCreateQuiz,
  onOpenAddHomework,
  onOpenAddProject,
  onOpenAddLesson,
  theme = 'dark',
  onToggleTheme,
  isTakingQuiz = false,
  adminName = 'Sudeep Shrestha',
  onOpenAdminProfile,
  onOpenStudentIdPass,
}) => {
  const handleTabClick = (tab: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons') => {
    onTabChange(tab);
    if (onClose) {
      onClose();
    }
  };

  const navItems = [
    {
      id: 'files' as const,
      label: 'Materials',
      subtitle: 'Notes, PDFs & Handouts',
      icon: FileText,
      count: totalFilesCount,
      iconColor: 'text-[var(--accent)]',
      iconBg: 'bg-[var(--accent-soft)]',
    },
    {
      id: 'homework' as const,
      label: 'Homework',
      subtitle: todayHomeworkCount > 0 ? `${todayHomeworkCount} due today` : 'Daily assignments',
      icon: CalendarCheck,
      count: totalHomeworkCount,
      iconColor: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-500/12',
      badge: todayHomeworkCount > 0 ? `${todayHomeworkCount} today` : undefined,
    },
    {
      id: 'projects' as const,
      label: 'Project Work',
      subtitle: 'Submit work & due dates',
      icon: FolderKanban,
      count: totalProjectsCount,
      iconColor: 'text-sky-600 dark:text-sky-400',
      iconBg: 'bg-sky-500/12',
    },
    {
      id: 'lessons' as const,
      label: 'Syllabus',
      subtitle: 'Term progression',
      icon: BookOpen,
      count: totalLessonsCount > 0 ? totalLessonsCount : 4,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-500/12',
    },
    {
      id: 'quizzes' as const,
      label: 'Tests',
      subtitle: 'Online tests & past marks',
      icon: FileQuestion,
      count: totalQuizzesCount,
      iconColor: 'text-[var(--accent)]',
      iconBg: 'bg-[var(--accent-soft)]',
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 md:hidden transition-opacity duration-300"
          aria-hidden="true"
        />
      )}

      {/* Collapsible Left Sidebar (>= md) + Slide-Over Mobile Drawer (< md) */}
      <aside
        id="app-left-sidebar"
        className={`fixed inset-y-0 left-0 h-dvh w-[84vw] max-w-xs md:sticky md:top-0 bg-[var(--surface)] border-r border-[var(--border)] z-50 md:z-20 flex flex-col transition-all duration-200 ease-in-out shrink-0 select-none overflow-hidden ${
          isOpen
            ? 'translate-x-0 shadow-2xl pointer-events-auto'
            : '-translate-x-full pointer-events-none'
        } ${
          isDesktopOpen
            ? 'md:translate-x-0 md:pointer-events-auto md:w-64 lg:w-[272px] md:opacity-100 md:shadow-none'
            : 'md:-translate-x-full md:pointer-events-none md:w-0 md:border-r-0 md:opacity-0 md:shadow-none'
        }`}
      >
        <div className="flex flex-col h-full w-full md:w-64 lg:w-[272px] shrink-0">
          {/* Top Brand Section */}
          <div className="px-4 h-16 border-b border-[var(--border)] flex items-center justify-between gap-2.5 shrink-0 bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => !isTakingQuiz && handleTabClick('files')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <AppLogo size={34} className="shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="font-display font-extrabold text-base tracking-tight text-[var(--ink)] leading-none truncate">
                  Edu<span className="text-[var(--accent)]">Nexus</span>
                </span>
                <span className="text-[11px] font-semibold tracking-wide text-[var(--ink-muted)] mt-0.5 truncate">
                  Learning Portal
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
              aria-label="Close menu"
              title="Close menu"
            >
              <X className="w-4 h-4" />
            </button>

            {onToggleDesktop && (
              <button
                type="button"
                id="sidebar-collapse-btn"
                onClick={onToggleDesktop}
                className="hidden md:flex w-8 h-8 items-center justify-center rounded-full bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer shrink-0"
                aria-label="Close sidebar"
                title="Close sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

        {/* Scrollable Middle Container */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5 no-scrollbar">
          {/* Active Classroom Card */}
          <div className="rounded-3xl bg-[var(--input-bg)]/85 p-3.5 space-y-2.5 transition-colors">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)] px-1">
              <span className="flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Classroom</span>
              </span>
              {!isAdmin && onSwitchClass && !isTakingQuiz && (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchClass();
                    if (onClose) onClose();
                  }}
                  className="text-xs text-[var(--accent)] hover:underline font-semibold cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>

            {isAdmin ? (
              <div className="space-y-2">
                <div className="relative">
                  <select
                    value={selectedClassId}
                    onChange={(e) => onSelectClass && onSelectClass(e.target.value)}
                    aria-label="Filter Workspace Class"
                    className="w-full text-[13px] font-semibold bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] rounded-full pl-3.5 pr-8 py-2.5 appearance-none focus:outline-none focus:border-[var(--accent)] cursor-pointer shadow-2xs"
                  >
                    <option value="all">All Classes (Combined)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {onManageClasses && (
                  <button
                    type="button"
                    onClick={() => {
                      onManageClasses();
                      if (onClose) onClose();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-[13px] font-semibold bg-[var(--surface)] hover:bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--accent)] transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Manage Classes</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[var(--ink)] truncate">
                    {activeClassName}
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 px-2.5 py-0.5 rounded-full shrink-0">
                  Enrolled
                </span>
              </div>
            )}
          </div>

          {/* Primary Navigation Menu (Left Side) */}
          <div className="space-y-1.5">
            <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Workspace
            </div>

            <nav className="space-y-1" aria-label="Portal Navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabClick(item.id)}
                    id={`sidebar-nav-${item.id}`}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-full text-left transition-all cursor-pointer group ${
                      isActive
                        ? 'bg-[var(--accent)] text-white shadow-sm'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : `${item.iconBg} ${item.iconColor} group-hover:scale-105`
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span
                          className={`text-[13.5px] leading-snug truncate ${
                            isActive ? 'font-bold text-white' : 'font-semibold text-[var(--ink)]'
                          }`}
                        >
                          {item.label}
                        </span>
                        <span
                          className={`text-[11px] truncate leading-none mt-0.5 ${
                            isActive ? 'text-white/85' : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {item.subtitle}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.badge && !isActive && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          {item.badge}
                        </span>
                      )}
                      <span
                        className={`text-xs font-mono tabular-nums px-2 py-0.5 rounded-full leading-none ${
                          isActive
                            ? 'bg-white/25 text-white font-bold'
                            : 'bg-[var(--input-bg)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {item.count}
                      </span>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Role Actions & Tools (Left Side) */}
          <div className="space-y-3 pt-3 border-t border-[var(--border)]">
            {isAdmin ? (
              <>
                <div className="space-y-1">
                  <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Create &amp; Publish
                  </div>

                  {onOpenUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenUpload();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                      <span>Upload Material</span>
                    </button>
                  )}

                  {onOpenCreateQuiz && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenCreateQuiz();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                      <span>Create Test / Exam</span>
                    </button>
                  )}

                  {onOpenAddHomework && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAddHomework();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-amber-500/12 text-amber-500 flex items-center justify-center shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                      <span>Assign Homework</span>
                    </button>
                  )}

                  {onOpenAddProject && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAddProject();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-sky-500/12 text-sky-500 flex items-center justify-center shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                      <span>Create Project Work</span>
                    </button>
                  )}

                  {onOpenAddLesson && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAddLesson();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-emerald-500/12 text-emerald-500 flex items-center justify-center shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                      <span>Add Syllabus Topic</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1 pt-2 border-t border-[var(--border)]">
                  <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Management
                  </div>

                  {onManageSubjects && (
                    <button
                      type="button"
                      id="sidebar-manage-subjects-btn"
                      onClick={() => {
                        onManageSubjects();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <Tag className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 ml-1" />
                      <span>Manage Subjects</span>
                    </button>
                  )}

                  {onOpenStudentIdPass && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenStudentIdPass();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--input-bg)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 ml-1" />
                      <span>Student ID Directory</span>
                    </button>
                  )}

                  {onOpenAdminProfile && (
                    <button
                      type="button"
                      id="sidebar-admin-profile-btn"
                      onClick={() => {
                        onOpenAdminProfile();
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 mt-1 rounded-full text-[13px] font-semibold text-[var(--ink)] bg-[var(--input-bg)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0 ml-0.5">
                        <User className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span className="truncate">My Profile</span>
                      </span>
                      <span className="text-[11px] font-medium text-[var(--ink-muted)] truncate max-w-[95px]">
                        {adminName || 'Admin'}
                      </span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Student Center
                </div>
                {currentStudent ? (
                  <div className="rounded-3xl bg-[var(--input-bg)]/80 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0 overflow-hidden text-xs font-bold">
                        {currentStudent.avatarUrl ? (
                          <img
                            src={currentStudent.avatarUrl}
                            alt={currentStudent.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          currentStudent.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-[var(--ink)] truncate">
                          {currentStudent.name}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono truncate">
                          @{currentStudent.studentId}
                          {currentStudent.rollNo && ` · Roll ${currentStudent.rollNo}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      {!isTakingQuiz && onOpenStudentProfile && (
                        <button
                          type="button"
                          id="sidebar-student-profile-btn"
                          onClick={() => {
                            onOpenStudentProfile();
                            if (onClose) onClose();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-[13px] font-semibold bg-[var(--surface)] hover:bg-[var(--surface-highest)] border border-[var(--border)] text-[var(--ink)] transition cursor-pointer"
                        >
                          <User className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>My Profile</span>
                        </button>
                      )}

                      {onOpenStudentSubmissions && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenStudentSubmissions();
                            if (onClose) onClose();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-[13px] font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-vibrant)] transition cursor-pointer shadow-xs"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>My Marks &amp; Submissions</span>
                        </button>
                      )}

                      {!isTakingQuiz && onStudentLogout && (
                        <button
                          type="button"
                          onClick={() => {
                            onStudentLogout();
                            if (onClose) onClose();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-full text-xs font-semibold text-[var(--ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>Sign Out</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  !isTakingQuiz && onOpenStudentAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenStudentAuth('login');
                        if (onClose) onClose();
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white text-[13px] font-bold transition cursor-pointer shadow-sm"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Student Login / Sign Up</span>
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile-Only Bottom Utility Controls */}
        <div className="p-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[var(--border)] bg-[var(--surface)] space-y-2 shrink-0 md:hidden">
          <div className="flex items-center justify-between gap-2">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                id="sidebar-theme-toggle"
                className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>Dark Mode</span>
                  </>
                )}
              </button>
            )}

            <div className="shrink-0">
              <BackgroundPicker theme={theme} />
            </div>
          </div>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => {
                onToggleAdmin();
                if (onClose) onClose();
              }}
              id="sidebar-admin-toggle"
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Exit Admin Mode</span>
            </button>
          ) : (
            !isTakingQuiz && onSwitchClass && (
              <button
                type="button"
                onClick={() => {
                  onSwitchClass();
                  if (onClose) onClose();
                }}
                id="sidebar-exit-class-btn"
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-rose-500/10 hover:bg-rose-500/15 text-rose-500 dark:text-rose-400 text-xs font-semibold transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Exit Class</span>
              </button>
            )
          )}
        </div>
        </div>
      </aside>
    </>
  );
};
