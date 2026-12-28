import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Upload,
  FileText,
  Trash2,
  CheckCircle2,
  AlertCircle,
  CalendarCheck,
  Clock,
  Download,
  Award,
  Send,
  Paperclip,
} from 'lucide-react';
import { AssignmentSubmission, HomeworkItem, StudentUser } from '../types';
import {
  submitAssignmentWork,
  deleteAssignmentSubmission,
  downloadAuthenticatedBlob,
  getAssignmentSubmissionFileUrl,
  getHomeworkAttachmentUrl,
} from '../lib/api';
import { getDualDate } from '../lib/nepaliDate';

interface AssignmentSubmitModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: HomeworkItem | null;
  existingSubmission?: AssignmentSubmission | null;
  currentStudent: StudentUser | null;
  classNameLabel?: string;
  onSubmitted: (submission: AssignmentSubmission) => void;
  onWithdrawn?: (submissionId: string) => void;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_HINT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.gif,.zip,.py,.c,.cpp,.java,.sql,.json,.md';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AssignmentSubmitModal: React.FC<AssignmentSubmitModalProps> = ({
  isOpen,
  onClose,
  assignment,
  existingSubmission = null,
  currentStudent,
  classNameLabel,
  onSubmitted,
  onWithdrawn,
}) => {
  const [answerText, setAnswerText] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mime: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isWithdrawing, setIsWithdrawing] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAnswerText(existingSubmission?.answerText || '');
    setSelectedFile(null);
    setRemoveExistingFile(false);
    setError(null);
    setIsDragging(false);
  }, [isOpen, assignment?.id, existingSubmission?.id]);

  if (!isOpen || !assignment) return null;

  const isGraded = existingSubmission?.status === 'graded';
  const dueDual = getDualDate(assignment.dueDate, assignment.dueDateBS);
  const todayIso = new Date().toISOString().slice(0, 10);
  const isPastDue = Boolean(assignment.dueDate && todayIso > assignment.dueDate);
  const hasExistingFile = Boolean(existingSubmission?.hasFile && existingSubmission?.fileName && !removeExistingFile);

  const readFile = (file: File) => {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError('File exceeds the 10 MB maximum size limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setError('Could not read the selected file.');
        return;
      }
      setSelectedFile({
        name: file.name,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
      });
      setRemoveExistingFile(false);
    };
    reader.onerror = () => setError('Failed to read file. Please try again.');
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isGraded) return;
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGraded || isSubmitting) return;
    const cleanAnswer = answerText.trim();
    if (!cleanAnswer && !selectedFile && !hasExistingFile) {
      setError('Please write your answer or attach a file before submitting.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await submitAssignmentWork(assignment.id, {
        answerText: cleanAnswer,
        blobData: selectedFile?.dataUrl,
        fileName: selectedFile?.name,
        fileMime: selectedFile?.mime,
        removeFile: removeExistingFile && !selectedFile,
      });
      if (res.success && res.submission) {
        onSubmitted(res.submission);
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to submit assignment. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!existingSubmission || isGraded || isWithdrawing) return;
    setIsWithdrawing(true);
    setError(null);
    try {
      await deleteAssignmentSubmission(existingSubmission.id);
      onWithdrawn?.(existingSubmission.id);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not withdraw submission.');
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleDownloadOwnFile = async () => {
    if (!existingSubmission) return;
    setIsDownloading(true);
    try {
      await downloadAuthenticatedBlob(
        getAssignmentSubmissionFileUrl(existingSubmission.id),
        existingSubmission.fileName || 'submission'
      );
    } catch (err: any) {
      setError(err?.message || 'Could not download file.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownloadWorksheet = async () => {
    setIsDownloading(true);
    try {
      await downloadAuthenticatedBlob(
        getHomeworkAttachmentUrl(assignment.id),
        assignment.attachmentName || 'worksheet'
      );
    } catch (err: any) {
      setError(err?.message || 'Could not download worksheet.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-in font-sans">
      <div
        className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-higher)]/70 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
              <span className="font-semibold text-[var(--accent)]">{assignment.subject}</span>
              {classNameLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{classNameLabel}</span>
                </>
              )}
              {assignment.maxMarks ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{assignment.maxMarks} marks</span>
                </>
              ) : null}
            </div>
            <h2 className="font-display font-bold text-base text-[var(--ink)] truncate mt-0.5">
              {isGraded ? 'Assignment Feedback' : existingSubmission ? 'Update Submission' : 'Submit Assignment'}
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

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Assignment Summary */}
          <div className="pb-4 border-b border-[var(--border)] space-y-2">
            <h3 className="text-sm sm:text-base font-bold text-[var(--ink)] leading-snug break-words">
              {assignment.title}
            </h3>
            {assignment.description && (
              <p className="text-xs text-[var(--ink-muted)] whitespace-pre-line leading-relaxed break-words">
                {assignment.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-1">
              <span className={`inline-flex items-center gap-1 font-semibold ${isPastDue && !existingSubmission ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Due {dueDual.adFormatted} ({dueDual.bsFormatted})</span>
              </span>
              {currentStudent && (
                <>
                  <span aria-hidden="true" className="text-[var(--border)]">·</span>
                  <span className="text-[var(--ink-muted)]">
                    Submitting as <strong className="text-[var(--ink)]">{currentStudent.name}</strong>
                    {currentStudent.rollNo ? ` (${currentStudent.rollNo})` : ''}
                  </span>
                </>
              )}
            </div>

            {assignment.hasAttachment && assignment.attachmentName && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleDownloadWorksheet}
                  disabled={isDownloading}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] border border-[var(--border)] text-xs font-semibold text-[var(--ink)] transition cursor-pointer disabled:opacity-50"
                >
                  <Paperclip className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate max-w-[260px]">{assignment.attachmentName}</span>
                  <Download className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                </button>
              </div>
            )}
          </div>

          {/* Graded Result Banner */}
          {isGraded && existingSubmission && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>Graded by Teacher</span>
                </div>
                <span className="font-mono tabular-nums text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                  {existingSubmission.marksAwarded} / {existingSubmission.maxMarks}
                </span>
              </div>
              {existingSubmission.teacherFeedback && (
                <p className="text-xs text-[var(--ink)] leading-relaxed whitespace-pre-line">
                  {existingSubmission.teacherFeedback}
                </p>
              )}
            </div>
          )}

          {/* Already Submitted / Late Notice */}
          {!isGraded && existingSubmission && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-xs">
              <div className="flex items-center gap-2 text-[var(--accent)] font-semibold min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {existingSubmission.status === 'late' ? 'Submitted late' : 'Submitted'} on{' '}
                  {new Date(existingSubmission.updatedAt || existingSubmission.submittedAt).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {!isGraded && !existingSubmission && isPastDue && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300 font-medium">
              <Clock className="w-4 h-4 shrink-0" />
              <span>The due date has passed. You can still submit, and it will be marked as late.</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Written Answer */}
          <div className="space-y-1.5">
            <label htmlFor="assignment-answer-input" className="block text-xs font-semibold text-[var(--ink)]">
              Written Answer / Notes
            </label>
            <textarea
              id="assignment-answer-input"
              rows={5}
              readOnly={isGraded}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Write your answers, explanation, or notes for your teacher..."
              className="w-full rounded-2xl bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none leading-relaxed resize-y read-only:opacity-80"
            />
          </div>

          {/* File Attachment */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Attach File {isGraded ? '' : <span className="font-normal text-[var(--ink-muted)]">(Optional · PDF, Image, Word, PPT, TXT, ZIP up to 10 MB)</span>}
            </label>

            {selectedFile && (
              <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--input-bg)] border border-[var(--accent)]/35">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)] truncate">{selectedFile.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] font-mono tabular-nums">{formatBytes(selectedFile.size)} · Ready to upload</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="p-1.5 rounded-full hover:bg-rose-500/10 text-rose-500 transition cursor-pointer shrink-0"
                  title="Remove selected file"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {!selectedFile && hasExistingFile && existingSubmission && (
              <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--input-bg)] border border-[var(--border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)] truncate">{existingSubmission.fileName}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] font-mono tabular-nums">{formatBytes(existingSubmission.fileSize)} · Submitted file</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadOwnFile}
                    disabled={isDownloading}
                    className="p-1.5 rounded-full hover:bg-[var(--surface)] text-[var(--accent)] transition cursor-pointer"
                    title="Download submitted file"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  {!isGraded && (
                    <button
                      type="button"
                      onClick={() => setRemoveExistingFile(true)}
                      className="p-1.5 rounded-full hover:bg-rose-500/10 text-rose-500 transition cursor-pointer"
                      title="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isGraded && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border border-dashed rounded-2xl p-4 text-center cursor-pointer transition ${
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] hover:border-[var(--accent)]/60 bg-[var(--input-bg)]/50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_EXT_HINT}
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[var(--ink)]">
                  <Upload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>{selectedFile || hasExistingFile ? 'Replace attached file' : 'Choose a file or drag and drop'}</span>
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-1">
                  Take a photo of your notebook, attach a PDF, or upload your project file.
                </p>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[var(--border)] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              {!isGraded && existingSubmission && (
                <button
                  type="button"
                  onClick={handleWithdraw}
                  disabled={isWithdrawing || isSubmitting}
                  className="w-full sm:w-auto px-4 py-2 rounded-full text-xs font-semibold text-rose-500 border border-rose-500/25 hover:bg-rose-500/10 transition cursor-pointer disabled:opacity-50"
                >
                  {isWithdrawing ? 'Removing...' : 'Withdraw Submission'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="btn btn-secondary px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer"
                disabled={isSubmitting}
              >
                {isGraded ? 'Close' : 'Cancel'}
              </button>
              {!isGraded && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn btn-primary px-6 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isSubmitting
                      ? 'Submitting...'
                      : existingSubmission
                      ? 'Update Submission'
                      : 'Submit Assignment'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
