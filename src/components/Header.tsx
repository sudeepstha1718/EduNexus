import React from 'react';
import {
  LogOut,
  UserCheck,
  Sun,
  Moon,
  Menu,
  PanelLeftOpen,
} from 'lucide-react';
import { StudentUser } from '../types';
import { BackgroundPicker } from './BackgroundPicker';
import { AppLogo } from './AppLogo';

interface HeaderProps {
  isAdmin: boolean;
  onToggleAdmin: () => void;
  onOpenUpload?: () => void;
  onOpenCreateQuiz?: () => void;
  onOpenAddHomework?: () => void;
  onOpenAddLesson?: () => void;
  totalFilesCount: number;
  totalQuizzesCount?: number;
  totalHomeworkCount?: number;
  todayHomeworkCount?: number;
  totalLessonsCount?: number;
  activeClassName: string;
  onSwitchClass?: () => void;
  activeTab?: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons';
  onTabChange?: (tab: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons') => void;
  currentStudent?: StudentUser | null;
  onOpenStudentAuth?: () => void;
  onStudentLogout?: () => void;
  onOpenStudentSubmissions?: () => void;
  onOpenStudentProfile?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isTakingQuiz?: boolean;
  onOpenStudentIdPass?: () => void;
  adminName?: string;
  onOpenAdminProfile?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isAdmin,
  onToggleAdmin,
  onSwitchClass,
  onTabChange,
  currentStudent,
  onOpenStudentAuth,
  onOpenStudentSubmissions,
  onOpenStudentProfile,
  theme = 'dark',
  onToggleTheme,
  isTakingQuiz = false,
  isSidebarOpen = true,
  onToggleSidebar,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)] font-sans transition-colors">
      <div className="max-w-7xl 2xl:max-w-[1540px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Left: Sidebar Toggle (mobile always; desktop only when collapsed) + Compact Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          {!isTakingQuiz && onToggleSidebar && (
            <button
              type="button"
              id="header-sidebar-toggle-btn"
              onClick={onToggleSidebar}
              className={`w-9 h-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--input-bg)] text-[var(--ink)] transition cursor-pointer shrink-0 ${
                isSidebarOpen ? 'flex md:hidden' : 'flex'
              }`}
              aria-label={isSidebarOpen ? 'Open menu' : 'Open sidebar'}
              title={isSidebarOpen ? 'Open menu' : 'Open sidebar'}
            >
              <Menu className="w-4 h-4 md:hidden" />
              <PanelLeftOpen className="w-4 h-4 hidden md:block text-[var(--accent)]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onTabChange && !isTakingQuiz && onTabChange('files')}
            className={`items-center gap-2 shrink-0 text-left ${
              !isSidebarOpen || isTakingQuiz ? 'flex' : 'flex md:hidden'
            } ${!isTakingQuiz && onTabChange ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <AppLogo size={30} />
            <span className="font-display font-extrabold text-base tracking-tight text-[var(--ink)] whitespace-nowrap">
              Edu<span className="text-[var(--accent)]">Nexus</span>
            </span>
          </button>
        </div>

        {/* Right: Clean Minimal Utility & Exit Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isAdmin && currentStudent && (onOpenStudentProfile || onOpenStudentSubmissions) && (
            <button
              type="button"
              id="header-student-profile-btn"
              onClick={onOpenStudentProfile || onOpenStudentSubmissions}
              className="h-9 flex items-center justify-center gap-2 px-3 rounded-full bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-xs font-semibold text-[var(--ink)] transition cursor-pointer shrink-0 whitespace-nowrap"
              title="Open My Student Profile"
            >
              <div className="w-5 h-5 rounded-full bg-[var(--accent)] text-white overflow-hidden flex items-center justify-center text-[10px] font-bold shrink-0">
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
              <span className="max-w-[75px] sm:max-w-[120px] truncate">
                {currentStudent.name.split(' ')[0]}
              </span>
            </button>
          )}

          {!isAdmin && !currentStudent && !isTakingQuiz && onOpenStudentAuth && (
            <button
              type="button"
              onClick={onOpenStudentAuth}
              className="flex h-9 items-center justify-center gap-1.5 px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white text-xs font-semibold transition cursor-pointer shrink-0 shadow-xs whitespace-nowrap"
              title="Student Login"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Login</span>
            </button>
          )}

          <div className="hidden sm:flex items-center shrink-0">
            <BackgroundPicker theme={theme} compact />
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              id="theme-toggle-btn"
              className="w-9 h-9 flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--input-bg)] transition cursor-pointer text-xs text-[var(--ink)] shrink-0"
              title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--accent)]" />
              )}
            </button>
          )}

          {!isAdmin && !isTakingQuiz && onSwitchClass && (
            <button
              type="button"
              onClick={onSwitchClass}
              id="exit-class-btn"
              className="h-9 flex items-center justify-center gap-1.5 px-3.5 rounded-full bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
              title="Exit Class"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Exit</span>
            </button>
          )}

          {isAdmin && !isTakingQuiz && (
            <button
              type="button"
              onClick={onToggleAdmin}
              id="admin-toggle-btn"
              className="h-9 flex items-center justify-center gap-1.5 px-3.5 rounded-full bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
              title="Exit Admin Mode"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Exit</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

