import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Download,
  CheckCircle2,
  Clock,
  Award,
  FileText,
  Trash2,
  AlertCircle,
  Loader2,
  Save,
} from 'lucide-react';
import { AssignmentSubmission, HomeworkItem } from '../types';
import {
  fetchAssignmentSubmissions,
  gradeAssignmentSubmission,
  deleteAssignmentSubmission,
  downloadAuthenticatedBlob,
  getAssignmentSubmissionFileUrl,
} from '../lib/api';

interface AssignmentSubmissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: HomeworkItem | null;
  classNameLabel?: string;
  onSubmissionsChanged?: () => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AssignmentSubmissionsModal: React.FC<AssignmentSubmissionsModalProps> = ({
  isOpen,
  onClose,
  assignment,
  classNameLabel,
  onSubmissionsChanged,
}) => {
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'late' | 'graded'>('all');
  const [drafts, setDrafts] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadData = async () => {
    if (!assignment) return;
    setIsLoading(true);
    setError(null);
    try {
      const list = await fetchAssignmentSubmissions({ homeworkId: assignment.id });
      setSubmissions(list);
      const nextDrafts: Record<string, { marks: string; feedback: string }> = {};
      list.forEach((s) => {
        nextDrafts[s.id] = {
          marks: s.marksAwarded !== null && s.marksAwarded !== undefined ? String(s.marksAwarded) : '',
          feedback: s.teacherFeedback || '',
        };
      });
      setDrafts(nextDrafts);
    } catch (err: any) {
      setError(err?.message || 'Failed to load assignment submissions.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && assignment) {
      setSearchQuery('');
      setStatusFilter('all');
      setNotice(null);
      loadData();
    }
  }, [isOpen, assignment?.id]);

  const counts = useMemo(() => {
    return {
      total: submissions.length,
      graded: submissions.filter((s) => s.status === 'graded').length,
      late: submissions.filter((s) => s.status === 'late').length,
      pending: submissions.filter((s) => s.status !== 'graded').length,
    };
  }, [submissions]);

  const filtered = useMemo(() => {
    return submissions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.studentName.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          (s.studentRoll || '').toLowerCase().includes(q) ||
          (s.answerText || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [submissions, statusFilter, searchQuery]);

  if (!isOpen || !assignment) return null;

  const handleSaveGrade = async (sub: AssignmentSubmission) => {
    const draft = drafts[sub.id];
    if (!draft) return;
    const num = Number(draft.marks);
    if (draft.marks.trim() === '' || !Number.isFinite(num) || num < 0 || num > sub.maxMarks) {
      setError(`Please enter marks between 0 and ${sub.maxMarks} for ${sub.studentName}.`);
      return;
    }
    setSavingId(sub.id);
    setError(null);
    setNotice(null);
    try {
      const res = await gradeAssignmentSubmission(sub.id, {
        marksAwarded: num,
        teacherFeedback: draft.feedback,
      });
      setSubmissions((prev) => prev.map((item) => (item.id === sub.id ? { ...item, ...res.submission } : item)));
      setNotice(`Saved grade for ${sub.studentName} (${num}/${sub.maxMarks}).`);
      onSubmissionsChanged?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to save grade.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (sub: AssignmentSubmission) => {
    setError(null);
    try {
      await deleteAssignmentSubmission(sub.id);
      setSubmissions((prev) => prev.filter((item) => item.id !== sub.id));
      setNotice(`Removed submission from ${sub.studentName}.`);
      onSubmissionsChanged?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete submission.');
    }
  };

  const handleDownload = async (sub: AssignmentSubmission) => {
    setDownloadingId(sub.id);
    try {
      await downloadAuthenticatedBlob(
        getAssignmentSubmissionFileUrl(sub.id),
        sub.fileName || `${sub.studentName}-assignment`
      );
    } catch (err: any) {
      setError(err?.message || 'Could not download file.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-in font-sans">
      <div
        className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-higher)]/70 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
              <span className="font-semibold text-[var(--accent)]">{assignment.subject}</span>
              {classNameLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{classNameLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Max {assignment.maxMarks || 10} marks</span>
            </div>
            <h2 className="font-display font-bold text-base sm:text-lg text-[var(--ink)] truncate mt-0.5">
              {assignment.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary & Controls */}
        <div className="px-5 py-3.5 border-b border-[var(--border)] space-y-3 shrink-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span><strong className="text-[var(--ink)] font-mono tabular-nums">{counts.total}</strong> submitted</span>
            <span aria-hidden="true">·</span>
            <span><strong className="text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{counts.graded}</strong> graded</span>
            <span aria-hidden="true">·</span>
            <span><strong className="text-amber-600 dark:text-amber-400 font-mono tabular-nums">{counts.pending}</strong> awaiting review</span>
            {counts.late > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span><strong className="text-rose-600 dark:text-rose-400 font-mono tabular-nums">{counts.late}</strong> late</span>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name, roll no, ID, or answer..."
                className="w-full h-9 pl-10 pr-4 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] outline-none"
              />
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] shrink-0 overflow-x-auto">
              {(['all', 'submitted', 'graded', 'late'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize transition cursor-pointer whitespace-nowrap ${
                    statusFilter === tab
                      ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
          {isLoading ? (
            <div className="p-12 flex items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              <span>Loading student submissions...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[var(--ink)]">No submissions yet</p>
              <p className="text-xs text-[var(--ink-muted)]">
                {submissions.length === 0
                  ? 'Student submissions will appear here as soon as they submit their work.'
                  : 'No submissions match your current search or filter.'}
              </p>
            </div>
          ) : (
            filtered.map((sub) => {
              const draft = drafts[sub.id] || { marks: '', feedback: '' };
              const isSaving = savingId === sub.id;

              return (
                <div key={sub.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-sm text-[var(--ink)]">{sub.studentName}</span>
                        {sub.studentRoll && (
                          <span className="text-xs font-mono text-[var(--ink-muted)]">Roll {sub.studentRoll}</span>
                        )}
                        <span className="text-xs font-mono text-[var(--ink-muted)]">@{sub.studentId}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--ink-muted)] mt-0.5">
                        <span>{new Date(sub.updatedAt || sub.submittedAt).toLocaleString()}</span>
                        <span aria-hidden="true">·</span>
                        {sub.status === 'graded' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <Award className="w-3 h-3" /> Graded {sub.marksAwarded}/{sub.maxMarks}
                          </span>
                        ) : sub.status === 'late' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                            <Clock className="w-3 h-3" /> Late submission
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
                            <CheckCircle2 className="w-3 h-3" /> Submitted
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {sub.hasFile && sub.fileName && (
                        <button
                          type="button"
                          onClick={() => handleDownload(sub)}
                          disabled={downloadingId === sub.id}
                          className="h-8 px-3 rounded-full bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] border border-[var(--border)] text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className="truncate max-w-[160px]">{sub.fileName}</span>
                          {sub.fileSize ? <span className="text-[10px] font-mono text-[var(--ink-muted)]">({formatBytes(sub.fileSize)})</span> : null}
                          <Download className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(sub)}
                        className="w-8 h-8 flex items-center justify-center rounded-full border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                        title="Remove submission"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {sub.answerText && (
                    <div className="p-3.5 rounded-2xl bg-[var(--input-bg)] text-xs text-[var(--ink)] leading-relaxed whitespace-pre-line break-words">
                      {sub.answerText}
                    </div>
                  )}

                  {/* Inline Grading Row */}
                  <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 pt-1">
                    <div className="sm:w-28 shrink-0">
                      <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                        Marks (/{sub.maxMarks})
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={sub.maxMarks}
                        value={draft.marks}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [sub.id]: { ...draft, marks: e.target.value },
                          }))
                        }
                        placeholder="0"
                        className="w-full h-9 px-3 rounded-xl bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs font-mono font-bold text-[var(--ink)] outline-none"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                        Teacher Feedback
                      </label>
                      <input
                        type="text"
                        value={draft.feedback}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [sub.id]: { ...draft, feedback: e.target.value },
                          }))
                        }
                        placeholder="Add remarks or suggestions for the student..."
                        className="w-full h-9 px-3 rounded-xl bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSaveGrade(sub)}
                      disabled={isSaving}
                      className="btn btn-primary h-9 px-4 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>{isSaving ? 'Saving...' : sub.status === 'graded' ? 'Update Grade' : 'Save Grade'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
