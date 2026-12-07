import React, { useState, useMemo } from 'react';
import {
  CalendarCheck,
  Calendar,
  BookOpen,
  Plus,
  Edit2,
  Trash2,
  Search,
  Copy,
  Check,
  Star,
  Eye,
  X
} from 'lucide-react';
import { ClassItem, HomeworkItem, SubjectCategory } from '../types';
import { getDualDate } from '../lib/nepaliDate';

interface HomeworkViewProps {
  homeworkList: HomeworkItem[];
  classes: ClassItem[];
  subjects: SubjectCategory[];
  currentClass: ClassItem | null;
  isAdmin: boolean;
  onOpenAddHomework: () => void;
  onEditHomework: (item: HomeworkItem) => void;
  onDeleteHomework: (id: string) => Promise<void>;
  studentName?: string;
  studentId?: string;
}

export const HomeworkView: React.FC<HomeworkViewProps> = ({
  homeworkList,
  classes,
  subjects,
  currentClass,
  isAdmin,
  onOpenAddHomework,
  onEditHomework,
  onDeleteHomework,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<HomeworkItem | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayDual = useMemo(() => getDualDate(todayStr), [todayStr]);

  // Filter and sort homework: Latest homework first
  const sortedAndFilteredHomework = useMemo(() => {
    const filtered = homeworkList.filter((item) => {
      // Class filter
      if (currentClass && item.classId !== currentClass.id && item.classId !== 'all') {
        return false;
      }
      // Subject filter
      if (selectedSubject !== 'all' && item.subject.toLowerCase() !== selectedSubject.toLowerCase()) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesDesc = item.description.toLowerCase().includes(q);
        const matchesSubject = item.subject.toLowerCase().includes(q);
        const matchesRef = item.pageReference?.toLowerCase().includes(q);
        const matchesTeacher = item.teacherName?.toLowerCase().includes(q);
        const matchesBS = item.assignedDateBS?.toLowerCase().includes(q) || item.dueDateBS?.toLowerCase().includes(q);
        return matchesTitle || matchesDesc || matchesSubject || matchesRef || matchesTeacher || !!matchesBS;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const dateA = a.assignedDate || a.createdAt || '';
      const dateB = b.assignedDate || b.createdAt || '';
      if (dateB !== dateA) {
        return dateB.localeCompare(dateA);
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [homeworkList, currentClass, selectedSubject, searchQuery]);

  // Identify the latest homework overall for this class
  const latestHomeworkId = useMemo(() => {
    const classItems = homeworkList.filter(
      (item) => !currentClass || item.classId === currentClass.id || item.classId === 'all'
    );
    if (classItems.length === 0) return null;
    const sorted = [...classItems].sort((a, b) => {
      const dateA = a.assignedDate || a.createdAt || '';
      const dateB = b.assignedDate || b.createdAt || '';
      if (dateB !== dateA) return dateB.localeCompare(dateA);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    return sorted[0]?.id || null;
  }, [homeworkList, currentClass]);

  const totalClassHomework = useMemo(() => {
    return homeworkList.filter(
      (item) => !currentClass || item.classId === currentClass.id || item.classId === 'all'
    ).length;
  }, [homeworkList, currentClass]);

  const copyHomeworkDetails = (item: HomeworkItem) => {
    const assignedDual = getDualDate(item.assignedDate, item.assignedDateBS);
    const dueDual = getDualDate(item.dueDate, item.dueDateBS);
    const text = `📚 Homework: ${item.title}\n📖 Subject: ${item.subject}\n🗓 Due: ${dueDual.adFormatted} (${dueDual.bsFormatted})\n📝 Details: ${item.description}${item.pageReference ? `\n📌 Reference: ${item.pageReference}` : ''}${item.submissionInstructions ? `\n📍 Submission: ${item.submissionInstructions}` : ''}`;
    navigator.clipboard.writeText(text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="flex flex-col gap-5 animate-fade-in font-sans">
      {/* Editorial Website Page Header */}
      <div className="pb-4 border-b border-[var(--border)] flex flex-col @xl:flex-row @xl:items-end justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--ink-muted)]">
            <span className="font-semibold text-[var(--accent)] break-words">
              {currentClass?.name || 'All Classes'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px]">{todayDual.adFormatted} ({todayDual.bsFormatted})</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px]">{totalClassHomework} task{totalClassHomework === 1 ? '' : 's'}</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] break-words">
            Daily Homework
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] break-words leading-relaxed">
            Browse daily assignments, exercises, and submission deadlines.
          </p>
        </div>

        {/* Header Actions */}
        {isAdmin && (
          <div className="flex items-center gap-2 w-full @xl:w-auto shrink-0">
            <button
              type="button"
              onClick={onOpenAddHomework}
              className="btn btn-primary w-full @sm:w-auto justify-center py-2.5 px-5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Assign Homework</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-3.5 sm:p-4 flex flex-col @xl:flex-row items-stretch @xl:items-center justify-between gap-2.5 sm:gap-3 shadow-2xs">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search homework by title, subject, page number, or teacher..."
            className="w-full pl-11 pr-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs text-[var(--ink)] outline-hidden transition placeholder-[var(--ink-muted)]"
          />
        </div>

        {/* Right Filter Section */}
        <div className="flex items-center gap-2 w-full @xl:w-auto justify-between @xl:justify-end min-w-0">
          {/* Subject Filter */}
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="bg-[var(--input-bg)] border border-[var(--input-border)] rounded-full py-2.5 px-4 text-xs text-[var(--ink)] cursor-pointer font-medium outline-hidden focus:border-[var(--accent)] flex-1 @xl:flex-none min-w-0 max-w-full @xl:max-w-[200px]"
          >
            <option value="all">All Subjects</option>
            {subjects.filter((s) => s.id !== 'all').map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Assignment Counter Badge */}
          <span className="text-[11px] sm:text-xs text-[var(--ink-muted)] px-3.5 py-2 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] shrink-0 font-medium font-mono">
            {sortedAndFilteredHomework.length} {sortedAndFilteredHomework.length === 1 ? 'task' : 'tasks'}
          </span>
        </div>
      </div>

      {/* Homework Listed View Only */}
      {sortedAndFilteredHomework.length === 0 ? (
        <div className="p-10 text-center bg-[var(--surface)] border border-dashed border-[var(--border)] rounded-3xl space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <h3 className="font-display font-bold text-sm text-[var(--ink)]">No Homework Found</h3>
          <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto">
            {searchQuery || selectedSubject !== 'all'
              ? 'No assignments match the selected filters. Try resetting your search or subject filter.'
              : 'There are currently no homework assignments listed for this class.'}
          </p>
          {(searchQuery || selectedSubject !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedSubject('all');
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
                onClick={onOpenAddHomework}
                className="btn btn-primary text-xs px-5 py-2.5 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Assign First Homework</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Clean, Compact Horizontal Listed Cards */
        <div className="space-y-2.5">
          {sortedAndFilteredHomework.map((item, index) => {
            const isLatest = item.id === latestHomeworkId || index === 0;
            const dueDual = getDualDate(item.dueDate, item.dueDateBS);
            const assignedDual = getDualDate(item.assignedDate, item.assignedDateBS);

            return (
              <div
                key={item.id}
                className={`group bg-[var(--surface)] border ${
                  isLatest
                    ? 'border-[var(--accent)]/40 bg-[var(--accent)]/[0.02]'
                    : 'border-[var(--border)] hover:border-[var(--accent)]/40'
                } p-4 sm:p-5 rounded-3xl transition-all duration-200 flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-3 @2xl:gap-4 shadow-2xs hover:shadow-md overflow-hidden`}
              >
                <div className="flex items-center gap-3 sm:gap-3.5 flex-1 min-w-0">
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border bg-[var(--accent-soft)] border-[var(--accent)]/20 text-[var(--accent)]">
                    <BookOpen className="w-5 h-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    {/* Metadata kicker */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] text-[var(--ink-muted)] mb-1">
                      {isLatest && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent)]">
                          <Star className="w-3 h-3 fill-[var(--accent)]" /> New
                          <span aria-hidden="true" className="text-[var(--border)]">·</span>
                        </span>
                      )}
                      <span className="font-semibold text-[var(--ink)]">{item.subject}</span>
                      {item.classId && item.classId !== 'all' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{classes.find(c => c.id === item.classId)?.name || item.classId}</span>
                        </>
                      )}
                      {item.teacherName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>By {item.teacherName}</span>
                        </>
                      )}
                      {item.pageReference && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] bg-[var(--surface-higher)] px-2 py-0.5 rounded-full border border-[var(--border)] font-medium text-[var(--ink)]">
                            {item.pageReference}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-bold text-[var(--ink)] text-sm sm:text-base leading-snug line-clamp-2 break-words group-hover:text-[var(--accent)] transition-colors">
                      {item.title}
                    </h3>

                    {item.description && (
                      <p className="text-xs sm:text-[13px] text-[var(--ink-muted)] line-clamp-1 break-words mt-0.5">
                        {item.description}
                      </p>
                    )}

                    <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] mt-1.5 flex-wrap">
                      <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 text-[11px]">
                        <CalendarCheck className="w-3 h-3" />
                        <span>Due: {dueDual.adFormatted} ({dueDual.bsFormatted})</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="flex items-center gap-1 text-[11px]">
                        <Calendar className="w-3 h-3" />
                        <span>Assigned: {assignedDual.adFormatted}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 pt-3 @2xl:pt-0 border-t @2xl:border-t-0 border-[var(--border)] w-full @2xl:w-auto">
                  <div className="flex items-center gap-2 flex-1 @2xl:flex-none min-w-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="flex-1 @2xl:flex-none h-9 flex items-center justify-center gap-1.5 px-4 rounded-full text-xs font-semibold bg-[var(--input-bg)] hover:bg-[var(--surface-highest)] text-[var(--ink)] transition cursor-pointer whitespace-nowrap min-w-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span className="truncate">View</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => copyHomeworkDetails(item)}
                      className="flex-1 @2xl:flex-none h-9 flex items-center justify-center gap-1.5 px-4 sm:px-5 rounded-full text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] text-white transition cursor-pointer shadow-xs whitespace-nowrap min-w-0"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1.5 pl-1.5 @2xl:pl-2 border-l border-[var(--border)] shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditHomework(item)}
                        className="w-9 h-9 flex items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-higher)] transition cursor-pointer"
                        title="Edit homework"
                        aria-label="Edit homework"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHomework(item.id)}
                        className="w-9 h-9 flex items-center justify-center rounded-full border border-rose-500/20 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                        title="Delete homework"
                        aria-label="Delete homework"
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

      {/* Clean Homework Details Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-scale-in">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[var(--border)] bg-[var(--surface-higher)]/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider truncate">
                    {previewItem.subject} · {classes.find(c => c.id === previewItem.classId)?.name || 'Class Assignment'}
                  </div>
                  <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] leading-tight truncate">
                    Assignment Details
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-2 rounded-full hover:bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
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

              {/* Due Date & Assigned Date Grid */}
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

              {/* Page Reference if present */}
              {previewItem.pageReference && (
                <div className="flex items-center gap-2 p-3 rounded-2xl bg-[var(--input-bg)] text-xs">
                  <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div>
                    <span className="text-[var(--ink-muted)]">Textbook Reference: </span>
                    <strong className="font-semibold text-[var(--ink)]">{previewItem.pageReference}</strong>
                  </div>
                </div>
              )}

              {/* Instructions / Description */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold uppercase text-[var(--ink-muted)] tracking-wider">
                  Instructions &amp; Tasks
                </h4>
                <div className="p-3.5 rounded-2xl bg-[var(--input-bg)] text-xs text-[var(--ink)] leading-relaxed whitespace-pre-line">
                  {previewItem.description || 'No specific instructions provided.'}
                </div>
              </div>

              {/* Submission Guidelines if present */}
              {previewItem.submissionInstructions && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold uppercase text-[var(--ink-muted)] tracking-wider">
                    How to Submit
                  </h4>
                  <div className="p-3 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-xs text-[var(--ink)] leading-relaxed">
                    {previewItem.submissionInstructions}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:px-5 border-t border-[var(--border)] bg-[var(--surface-higher)]/70 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => copyHomeworkDetails(previewItem)}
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

              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="btn btn-primary text-xs py-2 px-5 rounded-full cursor-pointer font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
