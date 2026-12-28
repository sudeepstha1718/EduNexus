import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  FolderKanban,
  CalendarCheck,
  Calendar,
  Plus,
  Edit2,
  Trash2,
  Search,
  Copy,
  Check,
  Eye,
  X,
  Send,
  Paperclip,
  Download,
  CheckCircle2,
  Clock,
  Award,
  Users,
} from 'lucide-react';
import {
  AssignmentSubmission,
  ClassItem,
  HomeworkItem,
  StudentUser,
  SubjectCategory,
} from '../types';
import { getDualDate } from '../lib/nepaliDate';
import {
  downloadAuthenticatedBlob,
  fetchMyAssignmentSubmissions,
  getHomeworkAttachmentUrl,
} from '../lib/api';
import { AssignmentSubmitModal } from './AssignmentSubmitModal';
import { AssignmentSubmissionsModal } from './AssignmentSubmissionsModal';

interface ProjectWorkViewProps {
  projectList: HomeworkItem[];
  classes: ClassItem[];
  subjects: SubjectCategory[];
  currentClass: ClassItem | null | undefined;
  isAdmin: boolean;
  onOpenAddProject: () => void;
  onEditProject: (item: HomeworkItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
  currentStudent?: StudentUser | null;
  onOpenStudentAuth?: (mode?: 'login' | 'register') => void;
  onRefreshProjects?: () => Promise<void> | void;
}

export const ProjectWorkView: React.FC<ProjectWorkViewProps> = ({
  projectList,
  classes,
  subjects,
  currentClass,
  isAdmin,
  onOpenAddProject,
  onEditProject,
  onDeleteProject,
  currentStudent = null,
  onOpenStudentAuth,
  onRefreshProjects,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'submitted' | 'graded'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<HomeworkItem | null>(null);
  const [submitModalItem, setSubmitModalItem] = useState<HomeworkItem | null>(null);
  const [submissionsModalItem, setSubmissionsModalItem] = useState<HomeworkItem | null>(null);
  const [mySubmissions, setMySubmissions] = useState<AssignmentSubmission[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayDual = useMemo(() => getDualDate(todayStr), [todayStr]);

  const loadMySubmissions = useCallback(async () => {
    if (isAdmin || !currentStudent?.id) {
      setMySubmissions([]);
      return;
    }
    try {
      const data = await fetchMyAssignmentSubmissions();
      setMySubmissions(Array.isArray(data) ? data : []);
    } catch {
      setMySubmissions([]);
    }
  }, [isAdmin, currentStudent?.id]);

  useEffect(() => {
    loadMySubmissions();
  }, [loadMySubmissions]);

  const submissionByProjectId = useMemo(() => {
    const map: Record<string, AssignmentSubmission> = {};
    mySubmissions.forEach((sub) => {
      map[sub.homeworkId] = sub;
    });
    return map;
  }, [mySubmissions]);

  const classNameFor = useCallback(
    (classId?: string) => {
      if (!classId || classId === 'all') return 'All Classes';
      return classes.find((c) => c.id === classId)?.name || classId;
    },
    [classes]
  );

  const sortedAndFiltered = useMemo(() => {
    const filtered = projectList.filter((item) => {
      if (currentClass && item.classId !== currentClass.id && item.classId !== 'all') {
        return false;
      }
      if (
        selectedSubject !== 'all' &&
        item.subject.toLowerCase() !== selectedSubject.toLowerCase()
      ) {
        return false;
      }

      if (!isAdmin && statusFilter !== 'all') {
        const sub = submissionByProjectId[item.id];
        if (statusFilter === 'pending') {
          if (sub || item.allowSubmission === false) return false;
        } else if (statusFilter === 'submitted') {
          if (!sub || sub.status === 'graded') return false;
        } else if (statusFilter === 'graded') {
          if (!sub || sub.status !== 'graded') return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesDesc = item.description.toLowerCase().includes(q);
        const matchesSubject = item.subject.toLowerCase().includes(q);
        const matchesTeacher = item.teacherName?.toLowerCase().includes(q);
        const matchesBS =
          item.assignedDateBS?.toLowerCase().includes(q) ||
          item.dueDateBS?.toLowerCase().includes(q);
        return matchesTitle || matchesDesc || matchesSubject || matchesTeacher || Boolean(matchesBS);
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const dateA = a.assignedDate || a.createdAt || '';
      const dateB = b.assignedDate || b.createdAt || '';
      if (dateB !== dateA) return dateB.localeCompare(dateA);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [
    projectList,
    currentClass,
    selectedSubject,
    statusFilter,
    searchQuery,
    isAdmin,
    submissionByProjectId,
  ]);

  const totalClassProjects = useMemo(() => {
    return projectList.filter(
      (item) => !currentClass || item.classId === currentClass.id || item.classId === 'all'
    ).length;
  }, [projectList, currentClass]);

  const copyDetails = (item: HomeworkItem) => {
    const dueDual = getDualDate(item.dueDate, item.dueDateBS);
    const text = `Project Work: ${item.title}\nSubject: ${item.subject}\nDue: ${dueDual.adFormatted} (${dueDual.bsFormatted})\nDetails: ${item.description}`;
    navigator.clipboard.writeText(text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownloadReference = async (item: HomeworkItem) => {
    if (!item.hasAttachment || !item.attachmentName) return;
    setDownloadingId(item.id);
    try {
      await downloadAuthenticatedBlob(getHomeworkAttachmentUrl(item.id), item.attachmentName);
    } catch {
      // Keep UI calm; user can retry
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenSubmit = (item: HomeworkItem) => {
    if (!currentStudent) {
      onOpenStudentAuth?.('login');
      return;
    }
    setSubmitModalItem(item);
  };

  const handleSubmissionSaved = (submission: AssignmentSubmission) => {
    setMySubmissions((prev) => {
      const idx = prev.findIndex((s) => s.homeworkId === submission.homeworkId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = submission;
        return next;
      }
      return [submission, ...prev];
    });
    onRefreshProjects?.();
  };

  const handleSubmissionWithdrawn = (submissionId: string) => {
    setMySubmissions((prev) => prev.filter((s) => s.id !== submissionId));
    onRefreshProjects?.();
  };

  const renderStatusLabel = (item: HomeworkItem) => {
    if (isAdmin) {
      const count = item.submissionCount ?? 0;
      const graded = item.gradedCount ?? 0;
      if (item.allowSubmission === false) {
        return <span className="text-[var(--ink-muted)]">View only</span>;
      }
      return (
        <span className="font-mono tabular-nums text-[var(--ink-muted)]">
          {count} submitted{count > 0 ? ` · ${graded} graded` : ''}
        </span>
      );
    }

    if (item.allowSubmission === false) {
      return <span className="text-[var(--ink-muted)]">No upload required</span>;
    }

    const sub = submissionByProjectId[item.id];
    if (sub?.status === 'graded') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
          <Award className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono tabular-nums">
            Graded {sub.marksAwarded}/{sub.maxMarks}
          </span>
        </span>
      );
    }
    if (sub?.status === 'late') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Submitted late</span>
        </span>
      );
    }
    if (sub) {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Submitted</span>
        </span>
      );
    }
    const isPastDue = Boolean(item.dueDate && todayStr > item.dueDate);
    if (isPastDue) {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Past due</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-medium text-[var(--ink-muted)]">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Pending</span>
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-5 animate-fade-in font-sans">
      {/* Page Header */}
      <div className="pb-4 border-b border-[var(--border)] flex flex-col @xl:flex-row @xl:items-end justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--ink-muted)]">
            <span className="font-semibold text-[var(--accent)] break-words">
              {currentClass?.name || 'All Classes'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px]">
              {todayDual.adFormatted} ({todayDual.bsFormatted})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px]">
              {totalClassProjects} project{totalClassProjects === 1 ? '' : 's'}
            </span>
          </div>
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--ink)] break-words">
            Project Work
          </h1>
          <p className="text-xs text-[var(--ink-muted)] break-words leading-relaxed">
            {isAdmin
              ? 'Assign project work, share reference files, and review or grade student submissions.'
              : 'View project work, submit your files or written answers online, and track grades and feedback.'}
          </p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 w-full @xl:w-auto shrink-0">
            <button
              type="button"
              onClick={onOpenAddProject}
              className="btn btn-primary w-full @sm:w-auto justify-center py-2.5 px-5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Create Project Work</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-3.5 sm:p-4 flex flex-col @xl:flex-row items-stretch @xl:items-center justify-between gap-2.5 sm:gap-3 shadow-2xs">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search project work by title, subject, instructions, or teacher..."
            className="w-full pl-11 pr-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs text-[var(--ink)] outline-hidden transition placeholder-[var(--ink-muted)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full @xl:w-auto justify-between @xl:justify-end min-w-0">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Filter by subject"
            className="bg-[var(--input-bg)] border border-[var(--input-border)] rounded-full py-2.5 px-4 text-xs text-[var(--ink)] cursor-pointer font-medium outline-hidden focus:border-[var(--accent)] flex-1 @xl:flex-none min-w-0 max-w-full @xl:max-w-[190px]"
          >
            <option value="all">All Subjects</option>
            {subjects
              .filter((s) => s.id !== 'all')
              .map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
          </select>

          {!isAdmin && (
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'pending' | 'submitted' | 'graded')
              }
              aria-label="Filter by submission status"
              className="bg-[var(--input-bg)] border border-[var(--input-border)] rounded-full py-2.5 px-4 text-xs text-[var(--ink)] cursor-pointer font-medium outline-hidden focus:border-[var(--accent)] flex-1 @xl:flex-none min-w-0"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="submitted">Submitted</option>
              <option value="graded">Graded</option>
            </select>
          )}

          <span className="text-[11px] sm:text-xs text-[var(--ink-muted)] px-3.5 py-2 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] shrink-0 font-medium font-mono tabular-nums">
            {sortedAndFiltered.length}{' '}
            {sortedAndFiltered.length === 1 ? 'project' : 'projects'}
          </span>
        </div>
      </div>

      {/* Project List */}
      {sortedAndFiltered.length === 0 ? (
        <div className="p-10 text-center bg-[var(--surface)] border border-dashed border-[var(--border)] rounded-3xl space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
            <FolderKanban className="w-5 h-5" />
          </div>
          <h3 className="font-display font-bold text-sm text-[var(--ink)]">
            No Project Work Found
          </h3>
          <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto">
            {searchQuery || selectedSubject !== 'all' || statusFilter !== 'all'
              ? 'No project work matches your selected filters. Try resetting your search or filters.'
              : 'There is currently no project work posted for this class.'}
          </p>
          {(searchQuery || selectedSubject !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedSubject('all');
                setStatusFilter('all');
              }}
              className="btn text-xs px-5 py-2 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
          {isAdmin && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenAddProject}
                className="btn btn-primary text-xs px-5 py-2.5 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Project</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {sortedAndFiltered.map((item) => {
            const dueDual = getDualDate(item.dueDate, item.dueDateBS);
            const assignedDual = getDualDate(item.assignedDate, item.assignedDateBS);
            const mySub = submissionByProjectId[item.id];
            const isPastDue = Boolean(item.dueDate && todayStr > item.dueDate);
            const canSubmit = item.allowSubmission !== false;

            return (
              <div
                key={item.id}
                className="group bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]/40 p-4 sm:p-5 rounded-3xl transition-all duration-200 flex flex-col @3xl:flex-row @3xl:items-center justify-between gap-3 @3xl:gap-4 shadow-2xs hover:shadow-md overflow-hidden"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border bg-[var(--accent-soft)] border-[var(--accent)]/20 text-[var(--accent)] mt-0.5">
                    <FolderKanban className="w-4 h-4" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--ink-muted)] mb-1">
                      <span className="font-semibold text-[var(--ink)]">{item.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span>{classNameFor(item.classId)}</span>
                      {item.maxMarks ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.maxMarks} marks</span>
                        </>
                      ) : null}
                      {item.teacherName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.teacherName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      {renderStatusLabel(item)}
                    </div>

                    <h3 className="font-bold text-[var(--ink)] text-sm sm:text-[15px] leading-snug line-clamp-2 break-words group-hover:text-[var(--accent)] transition-colors">
                      {item.title}
                    </h3>

                    {item.description && (
                      <p className="text-xs text-[var(--ink-muted)] line-clamp-1 break-words mt-0.5">
                        {item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--ink-muted)] mt-1.5">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isPastDue && !mySub && !isAdmin
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <CalendarCheck className="w-3 h-3 shrink-0" />
                        <span>
                          Due {dueDual.adFormatted} ({dueDual.bsFormatted})
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>Assigned {assignedDual.adFormatted}</span>
                      </span>
                      {item.hasAttachment && item.attachmentName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => handleDownloadReference(item)}
                            disabled={downloadingId === item.id}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            <Paperclip className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[180px]">{item.attachmentName}</span>
                            <Download className="w-3 h-3 shrink-0" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 pt-3 @3xl:pt-0 border-t @3xl:border-t-0 border-[var(--border)] w-full @3xl:w-auto">
                  <div className="flex items-center gap-2 flex-1 @3xl:flex-none min-w-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="h-9 flex items-center justify-center gap-1.5 px-3.5 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] transition cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>Details</span>
                    </button>

                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => setSubmissionsModalItem(item)}
                        className="flex-1 @3xl:flex-none h-9 flex items-center justify-center gap-1.5 px-4 rounded-full text-xs font-bold bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white transition cursor-pointer shadow-xs whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span>Submissions</span>
                        <span className="font-mono tabular-nums text-[11px] opacity-90">
                          ({item.submissionCount ?? 0})
                        </span>
                      </button>
                    ) : canSubmit ? (
                      <button
                        type="button"
                        onClick={() => handleOpenSubmit(item)}
                        className={`flex-1 @3xl:flex-none h-9 flex items-center justify-center gap-1.5 px-4 rounded-full text-xs font-bold transition cursor-pointer shadow-xs whitespace-nowrap ${
                          mySub?.status === 'graded'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : mySub
                            ? 'bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] border border-[var(--accent)]/40 text-[var(--accent)]'
                            : 'bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white'
                        }`}
                      >
                        {mySub?.status === 'graded' ? (
                          <>
                            <Award className="w-3.5 h-3.5 shrink-0" />
                            <span>View Grade</span>
                          </>
                        ) : mySub ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>View / Edit</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5 shrink-0" />
                            <span>Submit Project</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => copyDetails(item)}
                        className="h-9 flex items-center justify-center gap-1.5 px-4 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] transition cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1.5 pl-1.5 @3xl:pl-2 border-l border-[var(--border)] shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditProject(item)}
                        className="w-9 h-9 flex items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-higher)] transition cursor-pointer"
                        title="Edit project work"
                        aria-label="Edit project work"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(item.id)}
                        className="w-9 h-9 flex items-center justify-center rounded-full border border-rose-500/20 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                        title="Delete project work"
                        aria-label="Delete project work"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project Details Preview Modal */}
      {previewItem && (() => {
        const previewSub = submissionByProjectId[previewItem.id];
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-in">
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-scale-in">
              <div className="p-4 sm:p-5 border-b border-[var(--border)] bg-[var(--surface-higher)]/60 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center shrink-0">
                    <FolderKanban className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)] truncate">
                      {previewItem.subject} · {classNameFor(previewItem.classId)}
                      {previewItem.maxMarks ? ` · ${previewItem.maxMarks} marks` : ''}
                    </div>
                    <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] leading-tight truncate">
                      Project Work Details
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-2 rounded-full hover:bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[var(--ink)] leading-snug break-words">
                    {previewItem.title}
                  </h2>
                  {previewItem.teacherName && (
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Assigned by <strong className="font-medium text-[var(--ink)]">{previewItem.teacherName}</strong>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-[var(--input-bg)]">
                  <div>
                    <div className="text-[10.5px] uppercase font-semibold text-[var(--ink-muted)] flex items-center gap-1 mb-1">
                      <Calendar className="w-3 h-3" /> Assigned
                    </div>
                    <div className="text-xs font-semibold text-[var(--ink)]">
                      {getDualDate(previewItem.assignedDate, previewItem.assignedDateBS).adFormatted}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {getDualDate(previewItem.assignedDate, previewItem.assignedDateBS).bsFormatted}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10.5px] uppercase font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mb-1">
                      <CalendarCheck className="w-3 h-3" /> Due Date
                    </div>
                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {getDualDate(previewItem.dueDate, previewItem.dueDateBS).adFormatted}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {getDualDate(previewItem.dueDate, previewItem.dueDateBS).bsFormatted}
                    </div>
                  </div>
                </div>

                {previewItem.hasAttachment && previewItem.attachmentName && (
                  <button
                    type="button"
                    onClick={() => handleDownloadReference(previewItem)}
                    disabled={downloadingId === previewItem.id}
                    className="w-full flex items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] border border-[var(--border)] text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Paperclip className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="truncate">{previewItem.attachmentName}</span>
                    </span>
                    <Download className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  </button>
                )}

                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold uppercase text-[var(--ink-muted)] tracking-wider">
                    Project Requirements
                  </h4>
                  <div className="p-3.5 rounded-2xl bg-[var(--input-bg)] text-xs text-[var(--ink)] leading-relaxed whitespace-pre-line break-words">
                    {previewItem.description || 'No specific instructions provided.'}
                  </div>
                </div>

                {!isAdmin && previewSub?.status === 'graded' && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      <span className="flex items-center gap-1.5">
                        <Award className="w-4 h-4" /> Your Grade
                      </span>
                      <span className="font-mono tabular-nums">
                        {previewSub.marksAwarded} / {previewSub.maxMarks}
                      </span>
                    </div>
                    {previewSub.teacherFeedback && (
                      <p className="text-xs text-[var(--ink)] leading-relaxed">
                        {previewSub.teacherFeedback}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="p-4 sm:px-5 border-t border-[var(--border)] bg-[var(--surface-higher)]/70 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => copyDetails(previewItem)}
                  className="btn text-xs py-2 px-4 rounded-full flex items-center gap-1.5 cursor-pointer font-medium"
                >
                  {copiedId === previewItem.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="text-emerald-500">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Details</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        const item = previewItem;
                        setPreviewItem(null);
                        setSubmissionsModalItem(item);
                      }}
                      className="btn btn-primary text-xs py-2 px-5 rounded-full flex items-center gap-1.5 cursor-pointer font-semibold"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Submissions ({previewItem.submissionCount ?? 0})</span>
                    </button>
                  ) : previewItem.allowSubmission !== false ? (
                    <button
                      type="button"
                      onClick={() => {
                        const item = previewItem;
                        setPreviewItem(null);
                        handleOpenSubmit(item);
                      }}
                      className="btn btn-primary text-xs py-2 px-5 rounded-full flex items-center gap-1.5 cursor-pointer font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {previewSub?.status === 'graded'
                          ? 'View Grade'
                          : previewSub
                          ? 'View / Edit Submission'
                          : 'Submit Project'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(null)}
                      className="btn btn-primary text-xs py-2 px-5 rounded-full cursor-pointer font-medium"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Student Submission Modal */}
      <AssignmentSubmitModal
        isOpen={Boolean(submitModalItem)}
        onClose={() => setSubmitModalItem(null)}
        assignment={submitModalItem}
        existingSubmission={submitModalItem ? submissionByProjectId[submitModalItem.id] || null : null}
        currentStudent={currentStudent}
        classNameLabel={submitModalItem ? classNameFor(submitModalItem.classId) : undefined}
        onSubmitted={handleSubmissionSaved}
        onWithdrawn={handleSubmissionWithdrawn}
      />

      {/* Teacher Review & Grading Modal */}
      <AssignmentSubmissionsModal
        isOpen={Boolean(submissionsModalItem)}
        onClose={() => setSubmissionsModalItem(null)}
        assignment={submissionsModalItem}
        classNameLabel={submissionsModalItem ? classNameFor(submissionsModalItem.classId) : undefined}
        onSubmissionsChanged={() => {
          onRefreshProjects?.();
        }}
      />
    </div>
  );
};
