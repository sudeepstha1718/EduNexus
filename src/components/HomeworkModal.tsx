import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Check,
  CalendarCheck,
  Calendar,
  AlertCircle,
  Plus,
  School,
  FileText,
  Clock,
  Paperclip,
  Upload,
  Trash2,
  Award,
  FolderKanban,
} from 'lucide-react';
import { ClassItem, HomeworkItem, SubjectCategory } from '../types';
import { getDualDate } from '../lib/nepaliDate';

export type HomeworkSavePayload = Partial<HomeworkItem> & {
  blobData?: string;
  attachmentName?: string;
  attachmentMime?: string;
  removeAttachment?: boolean;
};

interface HomeworkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (homework: HomeworkSavePayload) => Promise<void>;
  editingHomework?: HomeworkItem | null;
  mode?: 'homework' | 'project';
  classes: ClassItem[];
  subjects: SubjectCategory[];
  activeClassId?: string;
  defaultClassId?: string;
  defaultSubject?: string;
  onAddSubject?: (newSubject: SubjectCategory) => Promise<void>;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_HINT =
  '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.gif,.zip,.py,.c,.cpp,.java,.sql,.json,.md';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const HomeworkModal: React.FC<HomeworkModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingHomework,
  mode = 'homework',
  classes,
  subjects,
  activeClassId,
  defaultClassId,
  defaultSubject,
  onAddSubject,
}) => {
  const effectiveMode: 'homework' | 'project' = editingHomework
    ? editingHomework.kind === 'project'
      ? 'project'
      : 'homework'
    : mode === 'project'
    ? 'project'
    : 'homework';
  const isProject = effectiveMode === 'project';

  const [classId, setClassId] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [assignedDate, setAssignedDate] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [assignedDateBS, setAssignedDateBS] = useState<string>('');
  const [dueDateBS, setDueDateBS] = useState<string>('');
  const [allowSubmission, setAllowSubmission] = useState<boolean>(isProject);
  const [maxMarks, setMaxMarks] = useState<string>('10');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mime: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [removeAttachment, setRemoveAttachment] = useState<boolean>(false);
  const [isCreatingSubject, setIsCreatingSubject] = useState<boolean>(false);
  const [customSubjectName, setCustomSubjectName] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const resolvedDefaultClassId = activeClassId || defaultClassId || '';

  const assignedDual = useMemo(
    () => getDualDate(assignedDate || todayStr, assignedDateBS),
    [assignedDate, assignedDateBS, todayStr]
  );
  const dueDual = useMemo(
    () => getDualDate(dueDate || todayStr, dueDateBS),
    [dueDate, dueDateBS, todayStr]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (editingHomework) {
      setClassId(editingHomework.classId);
      setSubject(editingHomework.subject);
      setTitle(editingHomework.title);
      setDescription(editingHomework.description);
      setAssignedDate(editingHomework.assignedDate || todayStr);
      setDueDate(editingHomework.dueDate || todayStr);
      setAssignedDateBS(editingHomework.assignedDateBS || '');
      setDueDateBS(editingHomework.dueDateBS || '');
      setAllowSubmission(
        editingHomework.kind === 'project' ? editingHomework.allowSubmission !== false : false
      );
      setMaxMarks(String(editingHomework.maxMarks ?? 10));
    } else {
      setClassId(
        resolvedDefaultClassId && resolvedDefaultClassId !== 'all'
          ? resolvedDefaultClassId
          : classes[0]?.id || ''
      );
      const validSubs = subjects.filter(
        (s) => s.id !== 'all' && s.name.toLowerCase() !== 'all subjects'
      );
      const preferredSub =
        defaultSubject &&
        defaultSubject.toLowerCase() !== 'all' &&
        defaultSubject.toLowerCase() !== 'all subjects'
          ? defaultSubject
          : validSubs[0]?.name || 'Computer Science';
      setSubject(preferredSub);
      setTitle('');
      setDescription('');
      setAssignedDate(todayStr);

      const defaultDue = new Date();
      defaultDue.setDate(defaultDue.getDate() + (mode === 'project' ? 7 : 1));
      setDueDate(defaultDue.toISOString().slice(0, 10));
      setAssignedDateBS('');
      setDueDateBS('');
      setAllowSubmission(mode === 'project');
      setMaxMarks(mode === 'project' ? '20' : '10');
    }
    setSelectedFile(null);
    setRemoveAttachment(false);
    setIsCreatingSubject(false);
    setCustomSubjectName('');
    setError(null);
  }, [editingHomework, isOpen, mode, resolvedDefaultClassId, defaultSubject, classes, subjects, todayStr]);

  const validSubjects = useMemo(() => {
    const base = subjects.filter(
      (s) => s.id !== 'all' && s.name.toLowerCase() !== 'all subjects'
    );
    if (
      subject &&
      !base.some((s) => s.name.toLowerCase() === subject.toLowerCase())
    ) {
      return [...base, { id: `current-${subject}`, name: subject, color: '' }];
    }
    return base;
  }, [subjects, subject]);

  if (!isOpen) return null;

  const hasExistingAttachment = Boolean(
    editingHomework?.hasAttachment && editingHomework?.attachmentName && !removeAttachment
  );

  const handleQuickDueDate = (daysAhead: number) => {
    const base = assignedDate ? new Date(assignedDate) : new Date();
    base.setDate(base.getDate() + daysAhead);
    setDueDate(base.toISOString().slice(0, 10));
    setDueDateBS('');
  };

  const handleCreateCustomSubject = async () => {
    if (!customSubjectName.trim()) return;
    const name = customSubjectName.trim();
    if (onAddSubject) {
      try {
        await onAddSubject({
          id: `custom-${Date.now()}`,
          name,
          color: 'from-[var(--accent)] to-indigo-600',
        });
      } catch (e) {
        console.error('Error saving subject:', e);
      }
    }
    setSubject(name);
    setIsCreatingSubject(false);
    setCustomSubjectName('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError('Reference file exceeds the 10 MB maximum size limit.');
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
      setRemoveAttachment(false);
    };
    reader.onerror = () => setError('Failed to read selected file.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError(
        isProject
          ? 'Please provide project instructions or requirements.'
          : 'Please provide homework task description.'
      );
      return;
    }
    const parsedMarks = Number(maxMarks);
    const validMarks =
      Number.isFinite(parsedMarks) && parsedMarks >= 1 && parsedMarks <= 1000
        ? Math.round(parsedMarks)
        : isProject
        ? 20
        : 10;

    const effectiveTitle =
      title.trim() ||
      description.trim().split('\n')[0].slice(0, 60) ||
      `${subject} ${isProject ? 'Project' : 'Homework'}`;

    try {
      setIsSubmitting(true);
      setError(null);
      await onSave({
        ...(editingHomework ? { id: editingHomework.id } : {}),
        classId,
        kind: effectiveMode,
        subject,
        title: effectiveTitle,
        description: description.trim(),
        assignedDate,
        dueDate,
        assignedDateBS: assignedDateBS || assignedDual.bsFormatted,
        dueDateBS: dueDateBS || dueDual.bsFormatted,
        priority: 'normal',
        allowSubmission: isProject ? allowSubmission : false,
        maxMarks: validMarks,
        ...(isProject && selectedFile
          ? {
              blobData: selectedFile.dataUrl,
              attachmentName: selectedFile.name,
              attachmentMime: selectedFile.mime,
            }
          : {}),
        ...(isProject && removeAttachment && !selectedFile ? { removeAttachment: true } : {}),
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || `Failed to save ${isProject ? 'project work' : 'homework'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-in font-sans">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl w-full max-w-3xl flex flex-col shadow-2xl overflow-hidden max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--border)] flex items-center justify-between gap-2 bg-[var(--surface-higher)]/70 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 flex items-center justify-center shadow-xs shrink-0">
              {isProject ? (
                <FolderKanban className="w-5 h-5" />
              ) : (
                <CalendarCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm sm:text-base text-[var(--ink)] truncate">
                {isProject
                  ? editingHomework
                    ? 'Edit Project Work'
                    : 'Create Project Work'
                  : editingHomework
                  ? 'Edit Homework'
                  : 'Assign New Homework'}
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--ink-muted)] truncate">
                {isProject
                  ? 'Post project instructions, optional reference file, and collect student submissions online'
                  : 'Daily classroom task with dual English (AD) & Nepali (BS) schedule'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] rounded-full transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 sm:space-y-6 overflow-y-auto flex-1">
          {error && (
            <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 rounded-2xl text-xs text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Target Class & Subject */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)] pb-1.5 border-b border-[var(--border)]">
              <School className="w-4 h-4 text-[var(--accent)]" />
              <span>Class &amp; Subject</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  Class Grade *
                </label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-full px-4 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)] transition cursor-pointer"
                  required
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.section ? `(${c.section})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[var(--ink)]">
                    Subject *
                  </label>
                  {!isCreatingSubject && onAddSubject && (
                    <button
                      type="button"
                      onClick={() => setIsCreatingSubject(true)}
                      className="text-[11px] text-[var(--accent)] font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Subject</span>
                    </button>
                  )}
                </div>

                {isCreatingSubject ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Subject name..."
                      value={customSubjectName}
                      onChange={(e) => setCustomSubjectName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCustomSubject();
                        }
                      }}
                      className="flex-1 min-w-0 bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-full px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleCreateCustomSubject}
                      className="btn btn-primary text-xs px-4 py-2 rounded-full shrink-0 shadow-xs"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCreatingSubject(false)}
                      className="btn btn-secondary text-xs p-2 rounded-full shrink-0 text-[var(--ink-muted)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-full px-4 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)] transition cursor-pointer"
                    required
                  >
                    {validSubjects.length > 0 ? (
                      validSubjects.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="Computer Science">Computer Science</option>
                        <option value="Mathematics">Mathematics</option>
                        <option value="Science">Science</option>
                        <option value="English">English</option>
                        <option value="Nepali">Nepali</option>
                        <option value="Social Studies">Social Studies</option>
                      </>
                    )}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Task & Instructions */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)] pb-1.5 border-b border-[var(--border)]">
              <FileText className="w-4 h-4 text-[var(--accent)]" />
              <span>{isProject ? 'Project Brief & Instructions' : 'Homework Task & Instructions'}</span>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  {isProject ? 'Project Title' : 'Topic / Title'}{' '}
                  <span className="text-[10px] font-normal text-[var(--ink-muted)]">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    isProject
                      ? 'e.g. HTML Portfolio Webpage or Science Lab Report'
                      : 'e.g. Chapter 4 Exercise 4.2 or Reading Comprehension'
                  }
                  className="w-full bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-full px-4 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)] transition placeholder:text-[var(--ink-muted)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  {isProject ? 'Project Requirements & Guidelines *' : 'Homework Description & Questions *'}
                </label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isProject
                      ? 'Describe the project tasks, deliverables, formatting requirements, or files students should submit...'
                      : 'Write specific instructions, question numbers (e.g. Q 1 to 5 from Page 45), or guidelines for students...'
                  }
                  className="w-full bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-2xl px-4 py-3 text-xs resize-none leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)] transition placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>
          </div>

          {/* Section 3 (Project Work only): Online Submissions & Reference File */}
          {isProject && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)] pb-1.5 border-b border-[var(--border)]">
                <Award className="w-4 h-4 text-[var(--accent)]" />
                <span>Submission Settings &amp; Reference File</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1 items-start">
                <label className="sm:col-span-2 flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--surface-higher)]/60 border border-[var(--border)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowSubmission}
                    onChange={(e) => setAllowSubmission(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--ink)]">Accept Online Submissions</div>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">
                      Shows the Submit Project button so students can submit written answers or upload files.
                    </p>
                  </div>
                </label>

                <div className="p-3.5 rounded-2xl bg-[var(--surface-higher)]/60 border border-[var(--border)]">
                  <label htmlFor="project-max-marks" className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                    Max Marks
                  </label>
                  <input
                    id="project-max-marks"
                    type="number"
                    min={1}
                    max={1000}
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                    className="w-full bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-xl px-3 py-1.5 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--ink)]">
                  Attach Brief / Template / Worksheet{' '}
                  <span className="text-[10px] font-normal text-[var(--ink-muted)]">(Optional · Max 10 MB)</span>
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_EXT_HINT}
                  onChange={handleFileChange}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--input-bg)] border border-[var(--accent)]/35">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Paperclip className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)] truncate">{selectedFile.name}</div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono tabular-nums">
                          {formatBytes(selectedFile.size)} · Will upload on save
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFile(null)}
                      className="p-1.5 rounded-full hover:bg-rose-500/10 text-rose-500 transition cursor-pointer shrink-0"
                      title="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : hasExistingAttachment && editingHomework ? (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--input-bg)] border border-[var(--border)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Paperclip className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)] truncate">
                          {editingHomework.attachmentName}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono tabular-nums">
                          {formatBytes(editingHomework.attachmentSize)} Attached file
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoveAttachment(true)}
                        className="p-1.5 rounded-full hover:bg-rose-500/10 text-rose-500 transition cursor-pointer"
                        title="Remove file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 p-3 rounded-2xl border border-dashed border-[var(--border)] hover:border-[var(--accent)]/60 bg-[var(--input-bg)]/50 text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>Attach PDF, Image, Word, PPT, ZIP, or Code File</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Section 4: Schedule & Dates */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)] pb-1.5 border-b border-[var(--border)]">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              <span>Timeline &amp; Dates (AD &amp; Nepali BS)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div className="p-4 rounded-2xl bg-[var(--surface-higher)]/60 border border-[var(--border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Assigned Date</span>
                  </label>
                  <span className="text-[10px] text-[var(--ink-muted)]">English (AD)</span>
                </div>
                <input
                  type="date"
                  required
                  value={assignedDate}
                  onChange={(e) => setAssignedDate(e.target.value)}
                  className="w-full bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--input-border)] rounded-2xl px-3.5 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)]"
                />
                <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-muted)] text-[10px]">Nepali (वि.सं.):</span>
                  <span className="font-bold text-amber-500 font-mono text-xs">
                    {assignedDual.bsFormatted}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--surface-higher)]/60 border border-[var(--border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                    <CalendarCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Submission Date *</span>
                  </label>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Target Date</span>
                </div>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-[var(--input-bg)] text-emerald-600 dark:text-emerald-400 border border-[var(--input-border)] rounded-2xl px-3.5 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
                <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-muted)] text-[10px]">Nepali (वि.सं.):</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono text-xs">
                    {dueDual.bsFormatted}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-[var(--ink-muted)] mr-0.5">Quick:</span>
                  <button
                    type="button"
                    onClick={() => handleQuickDueDate(1)}
                    className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--surface)] hover:bg-emerald-500/15 text-[var(--ink)] hover:text-emerald-500 border border-[var(--border)] transition cursor-pointer"
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDueDate(2)}
                    className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--surface)] hover:bg-emerald-500/15 text-[var(--ink)] hover:text-emerald-500 border border-[var(--border)] transition cursor-pointer"
                  >
                    +2 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDueDate(7)}
                    className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--surface)] hover:bg-emerald-500/15 text-[var(--ink)] hover:text-emerald-500 border border-[var(--border)] transition cursor-pointer"
                  >
                    +1 Week
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 sm:gap-2.5 pt-3 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary text-xs px-5 py-2.5 rounded-full cursor-pointer font-semibold justify-center"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary text-xs px-6 py-2.5 rounded-full flex items-center justify-center gap-1.5 font-bold cursor-pointer shadow-xs disabled:opacity-60"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>
                {isSubmitting
                  ? 'Saving...'
                  : isProject
                  ? editingHomework
                    ? 'Update Project Work'
                    : 'Save Project Work'
                  : editingHomework
                  ? 'Update Homework'
                  : 'Save & Assign Homework'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
