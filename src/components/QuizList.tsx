import React, { useState, useMemo } from 'react';
import { QuizItem, ClassItem, SubjectCategory, StudentUser, ViewMode } from '../types';
import { getAuthenticatedPrintUrl } from '../lib/api';
import {
  FileQuestion,
  Sparkles,
  Clock,
  Award,
  Plus,
  Play,
  Edit,
  Trash2,
  CheckCircle2,
  Users,
  Search,
  BookOpen,
  EyeOff,
  Printer,
  LogIn,
  UserPlus,
  ShieldAlert,
  UserCheck,
  Download,
  LayoutGrid,
  List as ListIcon,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';

interface QuizListProps {
  quizzes: QuizItem[];
  isAdmin: boolean;
  selectedClassId: string;
  selectedSubject: string;
  activeClassName: string;
  classes: ClassItem[];
  subjects: SubjectCategory[];
  currentStudent?: StudentUser | null;
  onOpenStudentAuth?: (initialMode?: 'login' | 'register') => void;
  onTakeQuiz: (quiz: QuizItem) => void;
  onCreateQuiz: () => void;
  onEditQuiz: (quiz: QuizItem) => void;
  onDeleteQuiz: (quizId: string) => void;
  onViewSubmissions: (quiz?: QuizItem) => void;
  onPrintQuiz: (quiz: QuizItem) => void;
  timerEnabled?: boolean;
  onToggleTimerFeature?: () => void;
  onToggleQuizTimer?: (quiz: QuizItem) => void;
}

export const QuizList: React.FC<QuizListProps> = ({
  quizzes,
  isAdmin,
  selectedClassId,
  selectedSubject,
  activeClassName,
  classes,
  subjects,
  currentStudent,
  onOpenStudentAuth,
  onTakeQuiz,
  onCreateQuiz,
  onEditQuiz,
  onDeleteQuiz,
  onViewSubmissions,
  onPrintQuiz,
  timerEnabled = true,
  onToggleTimerFeature,
  onToggleQuizTimer,
}) => {
  const [search, setSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [quizToDelete, setQuizToDelete] = useState<QuizItem | null>(null);

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      // Admin sees unpublished too; students only see published
      if (!isAdmin && q.isPublished === false) return false;

      // Class filter
      if (!isAdmin) {
        // For students: strictly only show tests for their current unlocked class!
        if (q.classId !== selectedClassId) {
          return false;
        }
      } else {
        // For teachers/admin: filter based on selected class tab
        if (selectedClassId !== 'all' && q.classId !== selectedClassId && q.classId !== 'all') {
          return false;
        }
      }

      // Subject filter
      if (selectedSubject !== 'all' && selectedSubject !== '') {
        const match =
          q.subject === selectedSubject ||
          q.subject.toLowerCase() === selectedSubject.toLowerCase();
        if (!match) return false;
      }

      // Search query
      if (search.trim()) {
        const query = search.toLowerCase().trim();
        const matchesTitle = q.title.toLowerCase().includes(query);
        const matchesDesc = q.description?.toLowerCase().includes(query);
        const matchesSubject = q.subject.toLowerCase().includes(query);
        if (!matchesTitle && !matchesDesc && !matchesSubject) return false;
      }

      return true;
    });
  }, [quizzes, isAdmin, selectedClassId, selectedSubject, search]);

  const classNameMap = useMemo(() => {
    const map: Record<string, string> = { all: 'All Classes' };
    classes.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [classes]);

  return (
    <div className="space-y-5">
      {/* Editorial Website Page Header */}
      <div className="pb-4 border-b border-[var(--border)] flex flex-col @xl:flex-row @xl:items-end justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap text-xs text-[var(--ink-muted)]">
            <span className="font-semibold text-[var(--accent)]">
              Online Assessments
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{filteredQuizzes.length} test{filteredQuizzes.length === 1 ? '' : 's'} available</span>
          </div>
          <h1 className="font-display font-bold text-lg sm:text-xl tracking-tight text-[var(--ink)] break-words">
            Interactive Tests &amp; Automated Grading
          </h1>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed break-words">
            Practice questions, MCQ tests, and subjective problems with instant evaluation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full @xl:w-auto shrink-0">
          {isAdmin && (
            <>
              {onToggleTimerFeature && (
                <button
                  type="button"
                  onClick={onToggleTimerFeature}
                  className={`btn py-2.5 px-4 rounded-full text-xs flex-1 @xl:flex-initial justify-center whitespace-nowrap cursor-pointer border transition ${
                    timerEnabled
                      ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400 font-bold'
                      : 'bg-[var(--input-bg)] border-[var(--input-border)] text-[var(--ink-muted)] font-semibold'
                  }`}
                  title={timerEnabled ? 'Click to turn OFF test timers for all students' : 'Click to turn ON test timers'}
                >
                  {timerEnabled ? (
                    <ToggleRight className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <ToggleLeft className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  )}
                  <span>Timer: {timerEnabled ? 'ON' : 'OFF'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onViewSubmissions()}
                className="btn py-2.5 px-4 rounded-full text-xs flex-1 @xl:flex-initial justify-center whitespace-nowrap cursor-pointer bg-[var(--input-bg)] border-[var(--input-border)]"
              >
                <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>All Submissions</span>
              </button>

              <button
                type="button"
                onClick={onCreateQuiz}
                className="btn btn-primary py-2.5 px-5 rounded-full text-xs flex-1 @xl:flex-initial justify-center whitespace-nowrap shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Create Test</span>
              </button>
            </>
          )}

          {!isAdmin && (
            <button
              type="button"
              onClick={() => onViewSubmissions()}
              className="btn py-2.5 px-4 rounded-full text-xs w-full @sm:w-auto justify-center whitespace-nowrap cursor-pointer bg-[var(--input-bg)] border-[var(--input-border)]"
            >
              <Award className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>My Past Results</span>
            </button>
          )}
        </div>
      </div>

      {/* Student Authentication Gate Banner (When visiting Test section without login) */}
      {!isAdmin && !currentStudent && (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-4 sm:p-5 flex flex-col @2xl:flex-row items-start @2xl:items-center justify-between gap-3.5 @2xl:gap-5 shadow-2xs">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0 font-bold border border-[var(--accent)]/20">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display font-bold text-sm text-[var(--ink)] break-words">Student Login Required for Tests</h3>
                <span className="text-[11px] font-semibold text-amber-500 whitespace-nowrap">
                  · Authentication Required
                </span>
              </div>
              <p className="text-xs text-[var(--ink-muted)] max-w-xl leading-relaxed break-words">
                Notes &amp; study materials are freely accessible. To take online assessments, prevent duplicate retakes, and store evaluated marks, please create your student ID or log in.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 @sm:grid-cols-2 @2xl:flex items-stretch @2xl:items-center gap-2 w-full @2xl:w-auto shrink-0">
            <button
              type="button"
              onClick={() => onOpenStudentAuth?.('register')}
              className="btn btn-primary py-2.5 px-5 rounded-full text-xs font-semibold justify-center whitespace-nowrap shadow-xs cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Create Student ID</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenStudentAuth?.('login')}
              className="btn py-2.5 px-5 rounded-full text-xs font-semibold justify-center whitespace-nowrap bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] border-[var(--input-border)] cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              <span>Sign In</span>
            </button>
          </div>
        </div>
      )}

      {/* Logged in student badge banner */}
      {!isAdmin && currentStudent && (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-4 sm:px-5 sm:py-3.5 flex flex-col @2xl:flex-row items-start @2xl:items-center justify-between gap-3 text-xs text-[var(--ink)] shadow-2xs">
          <div className="flex items-start @2xl:items-center gap-2.5 min-w-0 flex-1">
            <UserCheck className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5 @2xl:mt-0" />
            <span className="leading-relaxed text-[var(--ink-muted)] break-words min-w-0">
              Logged in as <strong className="text-[var(--ink)] font-semibold">{currentStudent.name}</strong> (Student ID: <span className="font-mono text-[var(--accent)] font-semibold break-all">{currentStudent.studentId}</span>). Your progress and evaluated marks are saved automatically.
            </span>
          </div>

          <button
            type="button"
            onClick={() => onViewSubmissions()}
            className="btn py-2 px-4 rounded-full text-xs w-full @2xl:w-auto justify-center shrink-0 whitespace-nowrap cursor-pointer bg-[var(--input-bg)] border-[var(--input-border)]"
          >
            <Award className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>View My Submitted Papers</span>
          </button>
        </div>
      )}

      {/* Search & View Mode Toolbar */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-3.5 sm:p-4 flex flex-col @xl:flex-row items-stretch @xl:items-center justify-between gap-2.5 sm:gap-3 shadow-2xs">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assessments by topic, chapter, or question keywords..."
            className="w-full pl-11 pr-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs text-[var(--ink)] outline-hidden transition placeholder-[var(--ink-muted)]"
          />
        </div>

        {/* Right Section: View Mode Toggle & Counter */}
        <div className="flex items-center gap-2 justify-between @xl:justify-end shrink-0">
          <div className="flex items-center p-1 bg-[var(--input-bg)] border border-[var(--input-border)] rounded-full shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-full transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--accent)] text-white shadow-2xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
              title="List View"
              aria-label="List View"
            >
              <ListIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-full transition cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[var(--accent)] text-white shadow-2xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
              title="Grid View"
              aria-label="Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="text-[11px] sm:text-xs text-[var(--ink-muted)] px-3.5 py-1.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] shrink-0 font-medium font-mono">
            {filteredQuizzes.length} {filteredQuizzes.length === 1 ? 'test' : 'tests'}
          </span>
        </div>
      </div>

      {/* Assessment Cards List / Grid */}
      {filteredQuizzes.length > 0 ? (
        viewMode === 'list' ? (
          /* List Mode: Clean, compact horizontal rows matching FileCard and Homework */
          <div className="space-y-2.5">
            {filteredQuizzes.map((quiz) => {
              const questionCount = quiz.questions?.length || 0;
              const targetClassLabel = classNameMap[quiz.classId] || 'Class Assessment';

              return (
                <div
                  key={quiz.id}
                  className="group bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]/40 p-4 sm:p-5 rounded-3xl transition-all duration-200 flex flex-col @3xl:flex-row @3xl:items-center justify-between gap-3 @3xl:gap-4 shadow-2xs hover:shadow-md overflow-hidden"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border bg-[var(--accent-soft)] border-[var(--accent)]/20 text-[var(--accent)]">
                      <FileQuestion className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Metadata kicker */}
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--ink-muted)] mb-1">
                        <span className="font-semibold text-[var(--ink)]">{quiz.subject}</span>
                        {selectedClassId === 'all' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{targetClassLabel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">{questionCount} Qs</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] font-semibold text-amber-500">{quiz.totalPoints} Marks</span>
                        {(isAdmin || timerEnabled) && quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px]">{quiz.timeLimitMinutes}m</span>
                          </>
                        ) : null}
                        {isAdmin && !quiz.isPublished && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-500 flex items-center gap-1 text-[10.5px]">
                              <EyeOff className="w-3 h-3" /> Draft
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-bold text-[var(--ink)] text-sm leading-snug line-clamp-2 break-words group-hover:text-[var(--accent)] transition-colors">
                        {quiz.title}
                      </h3>

                      {quiz.description && (
                        <p className="text-xs text-[var(--ink-muted)] line-clamp-1 mt-0.5 break-words">
                          {quiz.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex flex-col @lg:flex-row @lg:items-center justify-between gap-2 shrink-0 pt-3 @3xl:pt-0 border-t @3xl:border-t-0 border-[var(--border)] w-full @3xl:w-auto">
                    <button
                      type="button"
                      onClick={() => onTakeQuiz(quiz)}
                      className="h-9 px-5 rounded-full text-xs font-bold bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer whitespace-nowrap w-full @lg:w-auto"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>Take Test</span>
                    </button>

                    {isAdmin && (
                      <div className="flex items-center justify-between @lg:justify-end gap-1.5 w-full @lg:w-auto flex-wrap">
                        <div className="flex items-center gap-1.5 flex-1 @lg:flex-none min-w-0 flex-wrap">
                          {onToggleQuizTimer && (
                            <button
                              type="button"
                              onClick={() => onToggleQuizTimer(quiz)}
                              className={`h-9 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                                quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0
                                  ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                                  : 'bg-[var(--input-bg)] border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                              }`}
                              title={quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? 'Turn OFF timer for this test' : 'Turn ON timer for this test'}
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>{quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? `Timer: ${quiz.timeLimitMinutes}m` : 'Timer: OFF'}</span>
                            </button>
                          )}

                          <a
                            href={getAuthenticatedPrintUrl(`/api/print/quiz/${quiz.id}`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            id={`print-quiz-btn-${quiz.id}`}
                            className="flex-1 @lg:flex-none h-9 px-3.5 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                            title="Print Question Paper (Questions Only)"
                          >
                            <Printer className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span>Print</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => onViewSubmissions(quiz)}
                            id={`view-submissions-btn-${quiz.id}`}
                            className="flex-1 @lg:flex-none h-9 px-3.5 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                            title="View Student Submissions"
                          >
                            <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span>Submissions</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 pl-1.5 border-l border-[var(--border)] shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditQuiz(quiz)}
                            className="h-9 w-9 rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-higher)] flex items-center justify-center transition cursor-pointer shrink-0"
                            title="Edit Assessment"
                            aria-label="Edit Assessment"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuizToDelete(quiz)}
                            className="h-9 w-9 rounded-full border border-rose-500/20 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center transition cursor-pointer shrink-0"
                            title="Delete Assessment"
                            aria-label="Delete Assessment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Grid Mode: Full-width container-responsive columns */
          <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4 gap-3.5 sm:gap-5">
          {filteredQuizzes.map((quiz) => {
            const questionCount = quiz.questions?.length || 0;
            const targetClassLabel = classNameMap[quiz.classId] || 'Class Assessment';

            return (
              <div
                key={quiz.id}
                className="bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]/40 rounded-3xl p-4 sm:p-5 transition-all duration-200 flex flex-col justify-between space-y-3 group relative shadow-2xs hover:shadow-md overflow-hidden"
              >
                {/* Status & Subject Kicker + Admin Quick Actions */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                      <span className="font-semibold text-[var(--accent)] text-xs">
                        {quiz.subject}
                      </span>
                      {selectedClassId === 'all' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[11px]">{targetClassLabel}</span>
                        </>
                      )}
                      {isAdmin && !quiz.isPublished && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-500 flex items-center gap-1 text-[11px]">
                            <EyeOff className="w-3 h-3" /> Draft
                          </span>
                        </>
                      )}
                    </div>

                    {/* Teacher / Admin Top Quick Actions */}
                    {isAdmin && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditQuiz(quiz)}
                          className="p-1.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-higher)] transition cursor-pointer"
                          title="Edit Assessment & Questions"
                          aria-label="Edit Assessment"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuizToDelete(quiz)}
                          className="p-1.5 rounded-full text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                          title="Delete Assessment"
                          aria-label="Delete Assessment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <h3 className="font-semibold text-sm text-[var(--ink)] group-hover:text-[var(--accent)] transition leading-snug line-clamp-2 break-words">
                    {quiz.title}
                  </h3>

                  {quiz.description && (
                    <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed font-sans break-words">
                      {quiz.description}
                    </p>
                  )}
                </div>

                {/* Question Info Metrics */}
                <div className="pt-2.5 border-t border-[var(--border)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-xs text-[var(--ink-muted)]">
                    <span className="flex items-center gap-1.5 text-[var(--ink)] whitespace-nowrap">
                      <FileQuestion className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      {questionCount} {questionCount === 1 ? 'Question' : 'Questions'}
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--warning-amber)] font-semibold whitespace-nowrap">
                      <Award className="w-3.5 h-3.5 text-[var(--warning-amber)] shrink-0" />
                      {quiz.totalPoints} Marks
                    </span>
                  </div>

                  {(isAdmin || timerEnabled) && quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? (
                    <div className="font-mono text-[11px] text-[var(--ink)]/55 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-500" />
                      <span>Limit: {quiz.timeLimitMinutes} min</span>
                    </div>
                  ) : null}

                  {/* Action Buttons: Clean full-width hierarchy */}
                  <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                    {/* Primary Take Test Button */}
                    <button
                      type="button"
                      onClick={() => onTakeQuiz(quiz)}
                      className="w-full h-9 px-4 rounded-full font-bold text-xs bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{isAdmin ? 'Take Test (Admin)' : 'Take Test'}</span>
                    </button>

                    {/* Teacher Secondary Actions: Paper, Submissions & Timer Toggle */}
                    {isAdmin && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="grid grid-cols-2 gap-2 w-full">
                          <a
                            href={getAuthenticatedPrintUrl(`/api/print/quiz/${quiz.id}`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            id={`print-quiz-btn-${quiz.id}`}
                            className="w-full py-2 px-3 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] flex items-center justify-center gap-1.5 transition cursor-pointer"
                            title="Print Question Paper (Questions Only)"
                          >
                            <Printer className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span className="font-semibold text-xs whitespace-nowrap">Print Paper</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => onViewSubmissions(quiz)}
                            id={`view-submissions-btn-${quiz.id}`}
                            className="w-full py-2 px-3 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] flex items-center justify-center gap-1.5 transition cursor-pointer"
                            title="Inspect Student Submissions & Evaluated Sheets"
                          >
                            <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span className="font-semibold text-xs whitespace-nowrap">Submissions</span>
                          </button>
                        </div>

                        {onToggleQuizTimer && (
                          <button
                            type="button"
                            onClick={() => onToggleQuizTimer(quiz)}
                            className={`w-full py-1.5 px-3 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                              quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0
                                ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                                : 'bg-[var(--input-bg)] border-[var(--input-border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>{quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? `Timer: ON (${quiz.timeLimitMinutes}m)` : 'Timer: OFF'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )
      ) : (
        /* Empty State */
        <div className="bg-[var(--surface)] border border-dashed border-[var(--border)] rounded-3xl p-6 sm:p-12 text-center max-w-md mx-auto my-4 sm:my-8 space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 flex items-center justify-center mx-auto">
            <FileQuestion className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display font-bold text-base text-[var(--ink)]">No assessments found</h3>
            <p className="text-xs text-[var(--ink-muted)] font-sans">
              {search
                ? 'No quizzes match your search term. Try a different search.'
                : `No tests created for ${activeClassName} yet.`}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onCreateQuiz}
              className="btn btn-primary inline-flex items-center gap-1.5 py-2.5 px-5 rounded-full text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Create First Test
            </button>
          )}
        </div>
      )}

      {/* CONFIRM DELETE QUIZ MODAL */}
      {quizToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4 sm:space-y-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-[var(--ink)]">Delete Assessment?</h3>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-500">Permanent action</p>
              </div>
            </div>

            <p className="text-xs text-[var(--ink-muted)] leading-relaxed bg-[var(--input-bg)] p-4 rounded-2xl font-sans break-words">
              Are you sure you want to delete <strong className="text-[var(--ink)]">"{quizToDelete.title}"</strong> ({quizToDelete.questions.length} questions, {quizToDelete.totalPoints} marks)? All student attempts for this test will also be deleted.
            </p>

            <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 sm:gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setQuizToDelete(null)}
                className="btn py-2 px-5 rounded-full text-xs justify-center"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = quizToDelete.id;
                  setQuizToDelete(null);
                  onDeleteQuiz(id);
                }}
                className="btn bg-rose-600 text-white hover:bg-rose-500 py-2 px-5 rounded-full text-xs font-semibold justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Delete Assessment</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
