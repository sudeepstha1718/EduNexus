import React from 'react';
import {
  FileText,
  CalendarCheck,
  FolderKanban,
  BookOpen,
  FileQuestion,
  Menu,
} from 'lucide-react';

interface MobileBottomNavProps {
  activeTab: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons';
  onTabChange: (tab: 'files' | 'quizzes' | 'homework' | 'projects' | 'lessons') => void;
  onOpenSidebar: () => void;
  totalFilesCount: number;
  totalQuizzesCount: number;
  totalHomeworkCount: number;
  totalProjectsCount?: number;
  todayHomeworkCount: number;
  totalLessonsCount: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onTabChange,
  onOpenSidebar,
  totalFilesCount,
  totalQuizzesCount,
  totalHomeworkCount,
  totalProjectsCount = 0,
  todayHomeworkCount,
  totalLessonsCount,
}) => {
  const tabs = [
    {
      id: 'files' as const,
      label: 'Notes',
      icon: FileText,
      count: totalFilesCount,
      activeColor: 'text-[var(--accent)]',
    },
    {
      id: 'homework' as const,
      label: 'Homework',
      icon: CalendarCheck,
      count: totalHomeworkCount,
      badge: todayHomeworkCount > 0 ? todayHomeworkCount : undefined,
      activeColor: 'text-[var(--accent)]',
    },
    {
      id: 'projects' as const,
      label: 'Projects',
      icon: FolderKanban,
      count: totalProjectsCount,
      activeColor: 'text-[var(--accent)]',
    },
    {
      id: 'lessons' as const,
      label: 'Syllabus',
      icon: BookOpen,
      count: totalLessonsCount > 0 ? totalLessonsCount : 4,
      activeColor: 'text-[var(--accent)]',
    },
    {
      id: 'quizzes' as const,
      label: 'Tests',
      icon: FileQuestion,
      count: totalQuizzesCount,
      activeColor: 'text-[var(--accent)]',
    },
  ];

  return (
    <nav
      id="mobile-bottom-navigation"
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)]/95 backdrop-blur-lg border-t border-[var(--border)] px-1 sm:px-2 h-16 flex items-center justify-around shadow-lg transition-colors pb-safe select-none"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            id={`mobile-bottom-${tab.id}`}
            className={`flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center relative py-1 px-0.5 rounded-2xl transition-all cursor-pointer active:scale-95 ${
              isActive
                ? `${tab.activeColor} font-bold`
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <div
              className={`relative px-2.5 py-1 rounded-full transition-colors ${
                isActive ? 'bg-[var(--accent-soft)]' : ''
              }`}
            >
              <Icon className={`w-[17px] h-[17px] transition-transform ${isActive ? 'scale-105' : ''}`} />
              {tab.badge && (
                <span className="absolute -top-1 right-0.5 w-3.5 h-3.5 bg-[var(--accent)] text-white rounded-full text-[9px] font-bold font-mono flex items-center justify-center ring-2 ring-[var(--surface)]">
                  {tab.badge}
                </span>
              )}
            </div>

            <span className="text-[9.5px] sm:text-[10px] tracking-tight truncate max-w-full mt-0.5">
              {tab.label}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenSidebar}
        id="mobile-bottom-more-btn"
        className="flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-2xl text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer active:scale-95"
      >
        <div className="px-2.5 py-1">
          <Menu className="w-[17px] h-[17px]" />
        </div>
        <span className="text-[9.5px] sm:text-[10px] tracking-tight truncate max-w-full mt-0.5">
          Menu
        </span>
      </button>
    </nav>
  );
};
