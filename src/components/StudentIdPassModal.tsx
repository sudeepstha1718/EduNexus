import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Plus,
  Edit2,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  RotateCcw,
  Printer,
  School,
  Users,
  ShieldCheck,
  AlertCircle,
  GraduationCap,
  ChevronDown,
  Sparkles
} from 'lucide-react';
import { ClassItem, StudentUser } from '../types';
import {
  fetchStudents,
  registerStudent,
  updateStudent,
  resetStudentPassword,
  deleteStudent
} from '../lib/api';
import { printHtml } from '../lib/printService';

export interface StudentCredentialsItem {
  id: string;
  studentId: string;
  rollNo?: string;
  name: string;
  classId: string;
  password?: string;
  createdAt?: string;
}

export const STUDENT_SECTION_OPTIONS = ['A', 'B', 'C', 'D'] as const;

// Format roll number with section (e.g. roll 1 with Section A -> 1A, no section -> 1)
export function formatRollWithSection(rawRoll: string, section?: string): string {
  if (!rawRoll) return '';
  const trimmed = rawRoll.trim();
  if (!trimmed) return '';
  const cleanSec = (section || '').trim().toUpperCase();
  const base = /^\d+[a-zA-Z]+$/.test(trimmed)
    ? trimmed.replace(/[a-zA-Z]+$/, '')
    : trimmed;
  if (!cleanSec || cleanSec === 'NONE') {
    return base;
  }
  return `${base}${cleanSec}`;
}

export function detectSectionFromRoll(rollNo?: string): string | null {
  if (!rollNo) return null;
  const upper = rollNo.trim().toUpperCase();
  const match = upper.match(/^\d+([A-Z])$/);
  return match ? match[1] : null;
}

export function resolveStudentSection(stu: { section?: string; rollNo?: string }): string {
  const explicit = (stu.section || '').trim().toUpperCase();
  if (explicit && explicit !== 'NONE') return explicit;
  return detectSectionFromRoll(stu.rollNo) || '';
}

function parseRollSortKey(rollNo?: string, studentId?: string) {
  const rawRoll = (rollNo || '').trim();
  if (rawRoll) {
    const m = rawRoll.match(/^(\d+)\s*(.*)$/);
    if (m) {
      return {
        hasNum: true,
        num: parseInt(m[1], 10),
        suffix: (m[2] || '').trim().toUpperCase(),
      };
    }
    return {
      hasNum: false,
      num: Number.MAX_SAFE_INTEGER,
      suffix: rawRoll.toUpperCase(),
    };
  }
  return {
    hasNum: false,
    num: Number.MAX_SAFE_INTEGER,
    suffix: (studentId || '').trim().toUpperCase(),
  };
}

export function compareStudentsByRollNo(
  a: Pick<StudentUser, 'rollNo' | 'studentId' | 'name'>,
  b: Pick<StudentUser, 'rollNo' | 'studentId' | 'name'>
): number {
  const ka = parseRollSortKey(a.rollNo, a.studentId);
  const kb = parseRollSortKey(b.rollNo, b.studentId);
  if (ka.hasNum !== kb.hasNum) return ka.hasNum ? -1 : 1;
  if (ka.num !== kb.num) return ka.num - kb.num;
  const suffixCmp = ka.suffix.localeCompare(kb.suffix, undefined, { numeric: true, sensitivity: 'base' });
  if (suffixCmp !== 0) return suffixCmp;
  const idCmp = (a.studentId || '').localeCompare(b.studentId || '', undefined, { numeric: true, sensitivity: 'base' });
  if (idCmp !== 0) return idCmp;
  return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
}

interface StudentIdPassModalProps {
  isOpen: boolean;
  onClose: () => void;
  students?: StudentCredentialsItem[];
  classes: ClassItem[];
  initialStudent?: StudentCredentialsItem | null;
  initialClassId?: string;
  onRefreshStudents?: () => void;
}

export const StudentIdPassModal: React.FC<StudentIdPassModalProps> = ({
  isOpen,
  onClose,
  classes,
  initialStudent = null,
  initialClassId = 'all',
  onRefreshStudents,
}) => {
  const [studentList, setStudentList] = useState<StudentUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || 'all');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Editable School Name
  const [schoolName, setSchoolName] = useState<string>(() => {
    return localStorage.getItem('academic_institution_name') || 'ACADEMIC ASSESSMENT & EXAMINATION BOARD';
  });
  const [academicSession] = useState<string>('Academic Session 2026–2027');

  // Notices & Errors
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add Student State
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newRollNo, setNewRollNo] = useState<string>('');
  const [newSection, setNewSection] = useState<string>('');
  const [newClassId, setNewClassId] = useState<string>(classes[0]?.id || 'grade-9');
  const [newStudentId, setNewStudentId] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('password');

  // Section Filter
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>('all');

  // Batch Generation State
  const [isBatchOpen, setIsBatchOpen] = useState<boolean>(false);
  const [batchClassId, setBatchClassId] = useState<string>(classes[0]?.id || 'grade-9');
  const [batchSection, setBatchSection] = useState<string>('');
  const [batchStartRoll, setBatchStartRoll] = useState<number>(1);
  const [batchEndRoll, setBatchEndRoll] = useState<number>(25);
  const [batchDefaultPassword, setBatchDefaultPassword] = useState<string>('password');
  const [isGeneratingBatch, setIsGeneratingBatch] = useState<boolean>(false);

  // Edit Student State
  const [editingStudent, setEditingStudent] = useState<StudentUser | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editRollNo, setEditRollNo] = useState<string>('');
  const [editSection, setEditSection] = useState<string>('');
  const [editClassId, setEditClassId] = useState<string>('');
  const [editStudentId, setEditStudentId] = useState<string>('');
  const [editPassword, setEditPassword] = useState<string>('');

  // Reset Password State
  const [resetModalStudent, setResetModalStudent] = useState<StudentUser | null>(null);
  const [customResetPassword, setCustomResetPassword] = useState<string>('');

  // Delete Confirm State
  const [deleteModalStudent, setDeleteModalStudent] = useState<StudentUser | null>(null);

  // Load students from database
  const loadStudents = async () => {
    setIsLoading(true);
    try {
      const data = await fetchStudents();
      setStudentList(data);
    } catch (err: any) {
      console.error('Failed to load student directory:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStudents();
      if (initialStudent) {
        setSearchQuery(initialStudent.studentId || initialStudent.name || '');
        setSelectedClassId('all');
      } else {
        setSearchQuery('');
        setSelectedClassId(initialClassId || 'all');
      }
    }
  }, [isOpen, initialStudent?.id, initialClassId]);

  if (!isOpen) return null;

  const handleSchoolNameChange = (val: string) => {
    setSchoolName(val);
    try {
      localStorage.setItem('academic_institution_name', val);
    } catch {}
  };

  const getClassName = (clsId: string) => {
    if (!clsId) return 'Grade 9';
    const found = classes.find(
      (c) =>
        c.id === clsId ||
        c.id.toLowerCase() === clsId.toLowerCase() ||
        c.name.toLowerCase() === clsId.toLowerCase()
    );
    if (found) return found.name;
    // Format slugs like "grade-9" -> "Grade 9", "class-10" -> "Class 10"
    return clsId
      .split(/[-_]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  };

  const togglePasswordVisibility = (id: string) => {
    setVisiblePasswords((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleCopyValue = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyCredentials = (stu: StudentUser) => {
    const text = `Student: ${stu.name}\nRoll No: ${stu.rollNo || 'N/A'}\nRegistration ID: ${stu.studentId}\nClass: ${getClassName(stu.classId)}\nPassword: ${stu.password || '(not set)'}`;
    handleCopyValue(text, `cred-${stu.id}`);
  };

  // Add Student Handler
  const handleAddStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setActionError('Student full name is required.');
      return;
    }

    const effectiveRoll = formatRollWithSection(newRollNo.trim() || '1', newSection);
    const effectiveId = newStudentId.trim() || (effectiveRoll ? `STD-${effectiveRoll}` : `STD-${Date.now().toString().slice(-4)}`);

    try {
      await registerStudent({
        studentId: effectiveId,
        rollNo: effectiveRoll,
        section: newSection,
        name: newName.trim(),
        classId: newClassId,
        password: newPassword.trim() || 'password',
      });
      setNewName('');
      setNewRollNo('');
      setNewStudentId('');
      setNewPassword('password');
      setIsAddOpen(false);
      setActionError(null);
      setActionNotice(`Student account "${newName.trim()}" (${effectiveId}) created successfully.`);
      setTimeout(() => setActionNotice(null), 3500);
      loadStudents();
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(err.message || 'Failed to create student account');
    }
  };

  // Quick Section Change Handler directly from table
  const handleQuickChangeSection = async (stu: StudentUser, targetSection: string) => {
    const currentSec = resolveStudentSection(stu);
    const cleanTarget = (targetSection || '').trim().toUpperCase();
    if (currentSec === cleanTarget) return;

    const oldRoll = (stu.rollNo || '').trim();
    const numPart = oldRoll
      ? (/^\d+[a-zA-Z]+$/.test(oldRoll) ? oldRoll.replace(/[a-zA-Z]+$/, '').trim() : oldRoll)
      : '1';
    const newRoll = cleanTarget ? `${numPart}${cleanTarget}` : numPart;

    // Only auto-update studentId if it previously matched the exact STD-<oldRoll> pattern
    let newStudentId = stu.studentId;
    if (oldRoll && stu.studentId.toUpperCase() === `STD-${oldRoll}`.toUpperCase()) {
      newStudentId = `STD-${newRoll}`;
    }

    // Optimistic local update
    setStudentList((prev) =>
      prev.map((s) =>
        s.id === stu.id
          ? { ...s, rollNo: newRoll, section: cleanTarget, studentId: newStudentId }
          : s
      )
    );
    setActionNotice(
      cleanTarget
        ? `Moved ${stu.name} to Section ${cleanTarget} (Roll #${newRoll}).`
        : `Cleared section for ${stu.name} (Roll #${newRoll}).`
    );
    setTimeout(() => setActionNotice(null), 3000);

    try {
      const res = await updateStudent(stu.id, {
        section: cleanTarget,
        rollNo: newRoll,
        studentId: newStudentId,
        name: stu.name,
        classId: stu.classId,
      });
      if (res?.student) {
        setStudentList((prev) =>
          prev.map((s) => (s.id === stu.id ? { ...s, ...res.student } : s))
        );
      }
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(`Failed to update section: ${err.message || 'Error'}`);
      loadStudents();
    }
  };

  // Edit Student Handler
  const handleStartEdit = (stu: StudentUser) => {
    setEditingStudent(stu);
    setEditName(stu.name);
    const detected = resolveStudentSection(stu);
    setEditSection(detected);
    const rawRoll = (stu.rollNo || '').trim();
    setEditRollNo(rawRoll ? (/^\d+[a-zA-Z]+$/.test(rawRoll) ? rawRoll.replace(/[a-zA-Z]+$/, '') : rawRoll) : '');
    setEditClassId(stu.classId);
    setEditStudentId(stu.studentId);
    setEditPassword(stu.password || '');
  };

  const handleUpdateStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    const cleanId = editStudentId.trim();
    const cleanName = editName.trim();
    if (!cleanId || !cleanName) {
      setActionError('Student ID and Full Name are required.');
      return;
    }

    const formattedRoll = editRollNo.trim()
      ? formatRollWithSection(editRollNo.trim(), editSection)
      : '';

    try {
      const res = await updateStudent(editingStudent.id, {
        name: cleanName,
        rollNo: formattedRoll,
        section: editSection,
        classId: editClassId,
        studentId: cleanId,
        password: editPassword.trim() || undefined,
      });
      if (res?.student) {
        setStudentList((prev) =>
          prev.map((s) => (s.id === editingStudent.id ? { ...s, ...res.student } : s))
        );
      }
      setEditingStudent(null);
      setActionError(null);
      setActionNotice(`Student "${cleanName}" (${cleanId}) updated successfully.`);
      setTimeout(() => setActionNotice(null), 3500);
      loadStudents();
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(err.message || 'Failed to update student');
    }
  };

  // Reset Password Handler
  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalStudent) return;
    try {
      const targetPwd = customResetPassword.trim() || 'password';
      await resetStudentPassword(resetModalStudent.id, targetPwd);
      setActionError(null);
      setActionNotice(`Password for ${resetModalStudent.name} updated to: ${targetPwd}`);
      setResetModalStudent(null);
      setCustomResetPassword('');
      setTimeout(() => setActionNotice(null), 4000);
      loadStudents();
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(err.message || 'Failed to reset password');
    }
  };

  // Delete Student Handler
  const handleConfirmDelete = async () => {
    if (!deleteModalStudent) return;
    try {
      await deleteStudent(deleteModalStudent.id);
      setActionError(null);
      setActionNotice(`Student "${deleteModalStudent.name}" removed successfully.`);
      setDeleteModalStudent(null);
      setTimeout(() => setActionNotice(null), 4000);
      loadStudents();
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(err.message || 'Failed to delete student');
    }
  };

  // Batch Generate Students Handler
  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = Math.max(1, batchStartRoll);
    const end = Math.max(start, batchEndRoll);
    const count = end - start + 1;
    if (count > 100) {
      setActionError('Cannot generate more than 100 accounts in one batch.');
      return;
    }

    setIsGeneratingBatch(true);
    setActionError(null);
    let createdCount = 0;

    try {
      for (let r = start; r <= end; r++) {
        const rollWithSec = batchSection ? `${r}${batchSection}` : `${r}`;
        const studentId = `STD-${rollWithSec}`;
        try {
          await registerStudent({
            studentId,
            rollNo: rollWithSec,
            section: batchSection,
            name: `Student ${rollWithSec}`,
            classId: batchClassId,
            password: batchDefaultPassword.trim() || 'password',
          });
          createdCount++;
        } catch (err: any) {
          console.warn(`Student ${rollWithSec} could not be created or already exists:`, err?.message);
        }
      }

      setIsBatchOpen(false);
      setActionNotice(
        `Generated ${createdCount} accounts for Class ${getClassName(batchClassId)}${batchSection ? ` (Section ${batchSection}, Rolls ${start}${batchSection} to ${end}${batchSection})` : ` (Rolls ${start} to ${end})`}.`
      );
      setTimeout(() => setActionNotice(null), 5000);
      loadStudents();
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(err.message || 'Batch generation encountered an error');
    } finally {
      setIsGeneratingBatch(false);
    }
  };

  // Filter and sort students strictly by Roll Number
  const filteredStudents = studentList
    .filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;
      if (selectedSectionFilter !== 'all') {
        const sec = resolveStudentSection(s);
        if (selectedSectionFilter === 'none') {
          if (sec) return false;
        } else if (sec !== selectedSectionFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          s.name.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          (s.rollNo && s.rollNo.toLowerCase().includes(q)) ||
          (s.password && s.password.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .sort(compareStudentsByRollNo);

  const allPasswordsRevealed =
    filteredStudents.length > 0 && filteredStudents.every((s) => !!visiblePasswords[s.id]);

  const handleToggleRevealAllPasswords = () => {
    if (allPasswordsRevealed) {
      setVisiblePasswords({});
    } else {
      const next: Record<string, boolean> = {};
      studentList.forEach((s) => {
        next[s.id] = true;
      });
      setVisiblePasswords(next);
    }
  };

  // Clean Tabular Print Handler (No bloated design, proper information table)
  const handlePrintTable = () => {
    const classLabel = selectedClassId === 'all' ? 'All Classes' : getClassName(selectedClassId);

    const rowsHtml = filteredStudents
      .map(
        (stu, idx) => {
          const sec = resolveStudentSection(stu);
          return `
        <tr>
          <td style="text-align: center; font-weight: bold; width: 55px;">${stu.rollNo || idx + 1}</td>
          <td style="text-align: center; font-weight: bold; width: 65px;">${sec ? `Sec ${sec}` : '-'}</td>
          <td style="font-weight: 600;">${stu.name}</td>
          <td style="text-align: center;">${getClassName(stu.classId)}</td>
          <td style="text-align: center; font-family: monospace; font-weight: bold;">${stu.studentId}</td>
          <td style="text-align: center; font-family: monospace; font-weight: bold; letter-spacing: 1px;">${stu.password || '-'}</td>
        </tr>
      `;
        }
      )
      .join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Student ID & Passwords Sheet - ${schoolName}</title>
        <meta charset="utf-8" />
        <style>
          @page {
            size: A4 portrait;
            margin: 15mm 12mm 15mm 12mm;
          }
          body {
            font-family: Arial, Helvetica, sans-serif;
            color: #000;
            background: #fff;
            margin: 0;
            padding: 10px;
          }
          .header-box {
            text-align: center;
            border-bottom: 2px solid #000;
            padding-bottom: 12px;
            margin-bottom: 15px;
          }
          .school-title {
            font-size: 20px;
            font-weight: 900;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin: 0 0 4px 0;
          }
          .sub-title {
            font-size: 13px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin: 0 0 6px 0;
            color: #333;
          }
          .meta-info {
            display: flex;
            justify-content: space-between;
            font-size: 11px;
            font-weight: 600;
            margin-top: 8px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
            margin-top: 10px;
          }
          th {
            background-color: #f0f0f0;
            color: #000;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            border: 1px solid #000;
            padding: 8px 6px;
            font-size: 10px;
          }
          td {
            border: 1px solid #333;
            padding: 6px 8px;
          }
          tr:nth-child(even) {
            background-color: #fafafa;
          }
          .footer-signs {
            display: flex;
            justify-content: space-between;
            margin-top: 40px;
            font-size: 11px;
            font-weight: bold;
          }
          .sign-line {
            width: 160px;
            border-top: 1px solid #000;
            text-align: center;
            padding-top: 4px;
          }
          @media print {
            body { padding: 0; }
            th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header-box">
          <div class="school-title">${schoolName}</div>
          <div class="sub-title">Student Credentials & Examination Passes Register</div>
          <div class="meta-info">
            <div>Target Class: <strong>${classLabel}</strong></div>
            <div>Academic Session: <strong>${academicSession}</strong></div>
            <div>Total Students: <strong>${filteredStudents.length}</strong></div>
            <div>Date: <strong>${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</strong></div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 55px;">Roll No</th>
              <th style="width: 65px;">Section</th>
              <th style="text-align: left;">Student Full Name</th>
              <th style="width: 110px;">Class Grade</th>
              <th style="width: 130px;">Registration ID</th>
              <th style="width: 120px;">Password</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="6" style="text-align: center; padding: 20px;">No students found for this class.</td></tr>'}
          </tbody>
        </table>

        <div class="footer-signs">
          <div class="sign-line">Class Teacher Signature</div>
          <div class="sign-line">Exam Coordinator</div>
          <div class="sign-line">Principal / Headmaster</div>
        </div>

        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
      </html>
    `;

    printHtml(htmlContent, {
      title: `Student Credentials - ${schoolName}`,
      fallbackFilename: `Student_Credentials_${(schoolName || 'School').replace(/[^a-zA-Z0-9]/g, '_')}.html`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 animate-in fade-in duration-200">
      <div
        id="student-id-directory-modal"
        className="bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] rounded-3xl w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl overflow-hidden flex flex-col max-h-[92vh] shadow-2xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-[var(--surface-higher)]/70 text-[var(--ink)] px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col md:flex-row md:items-center justify-between border-b border-[var(--border)] shrink-0 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 pr-12 md:pr-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-xs sm:text-base text-[var(--ink)] truncate">
                  Student ID &amp; Credentials Directory
                </h2>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 font-bold shrink-0">
                  {filteredStudents.length} Students
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-[var(--ink-muted)] truncate">
                View Roll No, Name, Registration, Password, and manage student accounts
              </p>
            </div>
          </div>

          {/* School Name Editable Header & Actions */}
          <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus-within:border-[var(--accent)] flex-1 min-w-0 xs:min-w-[160px] sm:flex-none transition">
              <School className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <input
                type="text"
                value={schoolName}
                onChange={(e) => handleSchoolNameChange(e.target.value)}
                placeholder="Institution / School Name"
                className="bg-transparent text-xs font-semibold text-[var(--ink)] outline-none w-full sm:w-56 truncate focus:w-full sm:focus:w-72 transition-all"
                title="Click to edit school name. Changes are saved automatically."
              />
            </div>

            <button
              type="button"
              onClick={handlePrintTable}
              className="btn btn-primary px-4 py-2 min-h-[38px] text-xs font-bold rounded-full flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
              title="Print clean table with School Name, Roll No, Name, Registration, and Password"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Table</span>
            </button>

            <button
              onClick={onClose}
              className="absolute top-3 right-3.5 md:static p-2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] rounded-full transition cursor-pointer shrink-0"
              title="Close Dialog"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Notices */}
        {actionNotice && (
          <div className="mx-3.5 sm:mx-6 mt-3 sm:mt-4 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-2xl text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {actionError && (
          <div className="mx-3.5 sm:mx-6 mt-3 sm:mt-4 p-3 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-2xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Search, Filter & Add Student Bar */}
        <div className="p-3.5 sm:p-6 pb-2 space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            {/* Search */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Roll No, Student Name, Registration ID, or Password..."
                className="w-full pl-10 pr-4 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none rounded-full transition"
              />
            </div>

            {/* Filter & Action Controls - Responsive wrapping */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              {/* Class Filter */}
              <div className="relative flex items-center flex-1 sm:flex-none min-w-0 xs:min-w-[140px]">
                <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)] absolute left-3.5 pointer-events-none" />
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full pl-9 pr-8 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs font-semibold text-[var(--ink)] outline-none cursor-pointer transition appearance-none"
                  aria-label="Filter by Class Grade"
                >
                  <option value="all">All Classes ({studentList.length})</option>
                  {classes.map((cls) => {
                    const count = studentList.filter((s) => s.classId === cls.id).length;
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({count})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute right-3 pointer-events-none" />
              </div>

              {/* Section Filter Dropdown */}
              <div className="relative flex items-center min-w-[125px]">
                <select
                  value={selectedSectionFilter}
                  onChange={(e) => setSelectedSectionFilter(e.target.value)}
                  className="w-full pl-3.5 pr-8 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs font-semibold text-[var(--ink)] outline-none cursor-pointer transition appearance-none"
                  aria-label="Filter by Section"
                >
                  <option value="all">All Sections</option>
                  {STUDENT_SECTION_OPTIONS.map((sec) => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                  <option value="none">No Section</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute right-3 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={handleToggleRevealAllPasswords}
                disabled={filteredStudents.length === 0}
                className={`flex-1 sm:flex-none px-3.5 py-2 min-h-[38px] border text-xs font-bold rounded-full flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition disabled:opacity-40 ${
                  allPasswordsRevealed
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                    : 'border-[var(--border)] bg-[var(--surface-higher)] hover:bg-[var(--input-bg)] text-[var(--ink)]'
                }`}
                title={allPasswordsRevealed ? 'Hide all student passwords' : 'Reveal all student passwords at once'}
              >
                {allPasswordsRevealed ? <EyeOff className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 shrink-0" />}
                <span>{allPasswordsRevealed ? 'Hide All Passwords' : 'Reveal All Passwords'}</span>
              </button>

              <button
                type="button"
                onClick={loadStudents}
                className="p-2.5 min-h-[38px] min-w-[38px] flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--input-bg)] text-[var(--ink)] rounded-full transition cursor-pointer"
                title="Reload Directory"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => setIsBatchOpen(true)}
                className="flex-1 sm:flex-none px-4 py-2 min-h-[38px] border border-[var(--accent)]/25 bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent)] text-xs font-bold rounded-full flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition"
                title="Batch generate student accounts"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Batch Generate</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAddOpen(!isAddOpen)}
                className="flex-1 sm:flex-none btn btn-primary px-4 py-2 min-h-[38px] text-xs font-bold rounded-full flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{isAddOpen ? 'Close' : 'Add Student'}</span>
              </button>
            </div>
          </div>

          {/* Add Student Form (Collapsible) */}
          {isAddOpen && (
            <form
              onSubmit={handleAddStudentSubmit}
              className="p-4 sm:p-5 bg-[var(--surface-higher)]/70 border border-[var(--accent)]/30 rounded-3xl space-y-3.5 animate-in fade-in"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <h4 className="font-bold text-xs uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Create New Student Account
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] px-2.5 py-1 rounded-full hover:bg-[var(--input-bg)] transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">
                    Roll Number
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1 or 15"
                    value={newRollNo}
                    onChange={(e) => {
                      const val = e.target.value;
                      const prevAuto = newRollNo.trim()
                        ? `STD-${formatRollWithSection(newRollNo.trim(), newSection)}`
                        : '';
                      setNewRollNo(val);
                      if (!newStudentId.trim() || newStudentId.trim() === prevAuto) {
                        const nextRoll = formatRollWithSection(val.trim(), newSection);
                        setNewStudentId(nextRoll ? `STD-${nextRoll}` : '');
                      }
                    }}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none font-mono"
                  />
                  <span className="text-[10px] text-[var(--accent)] font-mono block">
                    Saved as: <strong>{formatRollWithSection(newRollNo || '1', newSection)}</strong>
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">
                    Section (under Class)
                  </label>
                  <select
                    value={newSection}
                    onChange={(e) => {
                      const nextSec = e.target.value;
                      const prevAuto = newRollNo.trim()
                        ? `STD-${formatRollWithSection(newRollNo.trim(), newSection)}`
                        : '';
                      setNewSection(nextSec);
                      if (!newStudentId.trim() || newStudentId.trim() === prevAuto) {
                        const nextRoll = formatRollWithSection(newRollNo.trim() || '1', nextSec);
                        setNewStudentId(nextRoll ? `STD-${nextRoll}` : '');
                      }
                    }}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none cursor-pointer"
                  >
                    <option value="">Select Section</option>
                    {STUDENT_SECTION_OPTIONS.map((sec) => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">
                    Student ID
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. STD-1A or STU101"
                    value={newStudentId}
                    onChange={(e) => setNewStudentId(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none font-mono font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aarav Sharma"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] flex items-center gap-1">
                    <GraduationCap className="w-3 h-3 text-[var(--accent)]" />
                    <span>Class Grade</span>
                  </label>
                  <select
                    value={newClassId}
                    onChange={(e) => setNewClassId(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none cursor-pointer"
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">Password</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="btn btn-primary px-5 py-2 text-xs font-bold rounded-full cursor-pointer"
                >
                  Create Student
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Students Table */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 pb-4 sm:pb-6">
          <div className="border border-[var(--border)] rounded-3xl overflow-hidden bg-[var(--surface)] shadow-xs">
            {isLoading ? (
              <div className="p-12 text-center text-xs text-[var(--ink-muted)] space-y-2 font-mono">
                <RotateCcw className="w-5 h-5 animate-spin mx-auto text-[var(--accent)]" />
                <p>Loading student directory...</p>
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-12 text-center text-xs text-[var(--ink-muted)] space-y-2">
                <Users className="w-6 h-6 mx-auto text-[var(--ink-muted)]" />
                <p>No student accounts found matching your query.</p>
              </div>
            ) : (
              <>
                {/* Mobile & Portrait Tablet View: High-clarity touch-friendly student cards */}
                <div className="block lg:hidden space-y-3 p-3">
                  {filteredStudents.map((stu) => {
                    const isPwdVisible = visiblePasswords[stu.id] || false;
                    const pwd = stu.password || '';
                    const isIdCopied = copiedId === `id-${stu.id}`;
                    const isPwdCopied = copiedId === `pwd-${stu.id}`;
                    const currentSec = resolveStudentSection(stu);

                    return (
                      <div
                        key={stu.id}
                        className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-higher)]/70 shadow-2xs space-y-3"
                      >
                        {/* Top: Avatar, Name, Roll No & Section Dropdown */}
                        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-bold text-xs shrink-0 border border-[var(--accent)]/20">
                              {stu.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-xs text-[var(--ink)] truncate">
                                {stu.name}
                              </h4>
                              <div className="flex items-center gap-1.5 text-[10px] text-[var(--ink-muted)] mt-0.5">
                                <span className="font-mono font-bold text-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 rounded-full border border-[var(--accent)]/20">
                                  Roll {stu.rollNo || '-'}
                                </span>
                                <span>·</span>
                                <span className="truncate">{getClassName(stu.classId)}</span>
                              </div>
                            </div>
                          </div>

                          {/* Quick Section Dropdown */}
                          <select
                            value={currentSec}
                            onChange={(e) => handleQuickChangeSection(stu, e.target.value)}
                            className="px-2.5 py-1 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-[11px] font-bold text-[var(--ink)] outline-none cursor-pointer shrink-0 min-h-[30px]"
                            aria-label={`Section for ${stu.name}`}
                          >
                            <option value="">Select Section</option>
                            {STUDENT_SECTION_OPTIONS.map((sec) => (
                              <option key={sec} value={sec}>Sec {sec}</option>
                            ))}
                            {currentSec && !STUDENT_SECTION_OPTIONS.includes(currentSec as any) && (
                              <option value={currentSec}>Sec {currentSec}</option>
                            )}
                          </select>
                        </div>

                        {/* Middle: Monospace Credentials (ID & Password) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {/* Student ID */}
                          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
                            <div className="min-w-0">
                              <span className="text-[9px] uppercase font-bold text-[var(--ink-muted)] block">
                                Student ID
                              </span>
                              <span className="font-mono font-bold text-xs text-[var(--ink)] truncate block">
                                {stu.studentId}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyValue(stu.studentId, `id-${stu.id}`)}
                              className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer shrink-0 rounded-full hover:bg-[var(--input-bg)]"
                              title="Copy Student ID"
                            >
                              {isIdCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                            </button>
                          </div>

                          {/* Password */}
                          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
                            <div className="min-w-0">
                              <span className="text-[9px] uppercase font-bold text-[var(--ink-muted)] block">
                                Password
                              </span>
                              <span className="font-mono font-bold text-xs text-[var(--ink)] truncate block">
                                {pwd ? (isPwdVisible ? pwd : '••••••••') : 'Not set'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => togglePasswordVisibility(stu.id)}
                                className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer rounded-full hover:bg-[var(--input-bg)]"
                                title={isPwdVisible ? 'Hide password' : 'Show password'}
                              >
                                {isPwdVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                              {pwd && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyValue(pwd, `pwd-${stu.id}`)}
                                  className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer rounded-full hover:bg-[var(--input-bg)]"
                                  title="Copy password"
                                >
                                  {isPwdCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Actions Footer */}
                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(stu)}
                            className="flex-1 min-h-[36px] py-1.5 px-3 rounded-full bg-[var(--surface)] hover:bg-[var(--input-bg)] text-[var(--ink)] border border-[var(--border)] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setResetModalStudent(stu);
                              setCustomResetPassword('');
                            }}
                            className="flex-1 min-h-[36px] py-1.5 px-3 rounded-full bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent)] border border-[var(--accent)]/20 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                          >
                            <KeyRound className="w-3.5 h-3.5 shrink-0" />
                            <span>Reset Pass</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteModalStudent(stu)}
                            className="min-h-[36px] min-w-[36px] p-2 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 flex items-center justify-center transition cursor-pointer shrink-0"
                            title="Delete Student"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop View: Full Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[700px]">
                    <thead className="bg-[var(--surface-higher)]/70 border-b border-[var(--border)] text-[var(--ink-muted)] font-mono font-bold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4 w-20 text-center">Roll No</th>
                        <th className="py-3.5 px-3 w-36 text-center">Section</th>
                        <th className="py-3.5 px-4 min-w-[150px]">Student Name</th>
                        <th className="py-3.5 px-4 min-w-[140px] whitespace-nowrap">Class Grade</th>
                        <th className="py-3.5 px-4 min-w-[140px]">Registration ID</th>
                        <th className="py-3.5 px-4 min-w-[190px]">
                          <div className="flex items-center gap-2">
                            <span>Password</span>
                            <button
                              type="button"
                              onClick={handleToggleRevealAllPasswords}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--input-bg)] border border-[var(--border)] text-[9px] normal-case font-semibold text-[var(--ink)] hover:border-[var(--accent)]/40 cursor-pointer"
                              title={allPasswordsRevealed ? 'Hide all passwords' : 'Reveal all passwords'}
                            >
                              {allPasswordsRevealed ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                              <span>{allPasswordsRevealed ? 'Hide' : 'Reveal All'}</span>
                            </button>
                          </div>
                        </th>
                        <th className="py-3.5 px-4 text-right min-w-[150px]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] font-sans">
                      {filteredStudents.map((stu) => {
                        const isPwdVisible = visiblePasswords[stu.id] || false;
                        const pwd = stu.password || '';
                        const isIdCopied = copiedId === `id-${stu.id}`;
                        const isCredCopied = copiedId === `cred-${stu.id}`;
                        const currentSec = resolveStudentSection(stu);

                        return (
                          <tr
                            key={stu.id}
                            className="hover:bg-[var(--surface-higher)]/50 transition-colors duration-150"
                          >
                            {/* Roll No */}
                            <td className="py-3.5 px-4 text-center font-mono font-bold text-xs text-[var(--accent)] whitespace-nowrap">
                              <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/20">
                                {stu.rollNo || '-'}
                              </span>
                            </td>

                            {/* Section Dropdown */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <select
                                value={currentSec}
                                onChange={(e) => handleQuickChangeSection(stu, e.target.value)}
                                className="px-2.5 py-1 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] text-[11px] font-bold text-[var(--ink)] outline-none cursor-pointer focus:border-[var(--accent)]"
                                aria-label={`Section for ${stu.name}`}
                              >
                                <option value="">Select Section</option>
                                {STUDENT_SECTION_OPTIONS.map((sec) => (
                                  <option key={sec} value={sec}>Sec {sec}</option>
                                ))}
                                {currentSec && !STUDENT_SECTION_OPTIONS.includes(currentSec as any) && (
                                  <option value={currentSec}>Sec {currentSec}</option>
                                )}
                              </select>
                            </td>

                            {/* Name */}
                            <td className="py-3.5 px-4 font-bold text-[var(--ink)] text-xs">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-bold text-[11px] shrink-0 border border-[var(--accent)]/20">
                                  {stu.name.charAt(0).toUpperCase()}
                                </div>
                                <span className="truncate max-w-[180px]">{stu.name}</span>
                              </div>
                            </td>

                            {/* Class Grade */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 text-xs font-semibold">
                                <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                <span>{getClassName(stu.classId)}</span>
                              </span>
                            </td>

                            {/* Registration ID */}
                            <td className="py-3 px-4 font-mono font-semibold text-[var(--ink)]">
                              <div className="flex items-center gap-1.5">
                                <span>{stu.studentId}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyValue(stu.studentId, `id-${stu.id}`)}
                                  className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer rounded-full"
                                  title="Copy Student ID"
                                >
                                  {isIdCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                </button>
                              </div>
                            </td>

                            {/* Password with Eye & Copy */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 font-mono">
                                <span className="bg-[var(--input-bg)] px-3 py-1 rounded-full text-xs font-semibold text-[var(--ink)] tracking-wider">
                                  {pwd ? (isPwdVisible ? pwd : '••••••••') : 'Not set'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordVisibility(stu.id)}
                                  className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer rounded-full hover:bg-[var(--input-bg)]"
                                  title={isPwdVisible ? 'Hide password' : 'Show password'}
                                >
                                  {isPwdVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyCredentials(stu)}
                                  className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer rounded-full hover:bg-[var(--input-bg)]"
                                  title="Copy full login credentials"
                                >
                                  {isCredCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                              </div>
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(stu)}
                                  className="p-2 rounded-full hover:bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
                                  title="Edit student details"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetModalStudent(stu);
                                    setCustomResetPassword('');
                                  }}
                                  className="p-2 rounded-full hover:bg-[var(--accent-soft)] text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer"
                                  title="Reset student password"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setDeleteModalStudent(stu)}
                                  className="p-2 rounded-full hover:bg-rose-500/10 text-[var(--ink-muted)] hover:text-rose-500 transition cursor-pointer"
                                  title="Delete student"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[var(--surface-higher)]/70 px-4 sm:px-6 py-3.5 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--ink-muted)] shrink-0">
          <div>
            Showing <strong className="text-[var(--ink)]">{filteredStudents.length}</strong> of {studentList.length} students
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary px-5 py-2 text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* EDIT STUDENT MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl text-[var(--ink)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-[var(--accent)]" /> Edit Student Account
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateStudentSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Roll Number</label>
                <input
                  type="text"
                  value={editRollNo}
                  onChange={(e) => {
                    const val = e.target.value;
                    const prevAuto = editRollNo.trim()
                      ? `STD-${formatRollWithSection(editRollNo.trim(), editSection)}`
                      : '';
                    setEditRollNo(val);
                    if (!editStudentId.trim() || editStudentId.trim() === prevAuto) {
                      const nextRoll = formatRollWithSection(val.trim(), editSection);
                      setEditStudentId(nextRoll ? `STD-${nextRoll}` : '');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Class Grade</span>
                </label>
                <select
                  value={editClassId}
                  onChange={(e) => setEditClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none cursor-pointer"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                  {editClassId && !classes.some((c) => c.id === editClassId) && (
                    <option value={editClassId}>{getClassName(editClassId)}</option>
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">
                  Section (under Class)
                </label>
                <select
                  value={editSection}
                  onChange={(e) => {
                    const nextSec = e.target.value;
                    const prevAuto = editRollNo.trim()
                      ? `STD-${formatRollWithSection(editRollNo.trim(), editSection)}`
                      : '';
                    setEditSection(nextSec);
                    if (!editStudentId.trim() || editStudentId.trim() === prevAuto) {
                      const nextRoll = formatRollWithSection(editRollNo.trim() || '1', nextSec);
                      setEditStudentId(nextRoll ? `STD-${nextRoll}` : '');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none cursor-pointer"
                >
                  <option value="">Select Section</option>
                  {STUDENT_SECTION_OPTIONS.map((sec) => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                  {editSection && !STUDENT_SECTION_OPTIONS.includes(editSection as any) && (
                    <option value={editSection}>Section {editSection}</option>
                  )}
                </select>
                {editRollNo.trim() && (
                  <span className="text-[11px] text-[var(--accent)] font-mono block">
                    Roll will save as: <strong>{formatRollWithSection(editRollNo.trim(), editSection)}</strong>
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Registration / Student ID</label>
                <input
                  type="text"
                  required
                  value={editStudentId}
                  onChange={(e) => setEditStudentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Password</label>
                <input
                  type="text"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave as is or type new password"
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none font-mono"
                />
              </div>

              <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="btn btn-secondary px-4 py-2 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary px-5 py-2 text-xs font-bold justify-center"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BATCH GENERATE MODAL */}
      {isBatchOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl text-[var(--ink)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" /> Batch Generate Accounts
              </h3>
              <button
                type="button"
                onClick={() => setIsBatchOpen(false)}
                className="p-1.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Create roll numbers and credentials for a class section. Rolls will be formatted as e.g. <strong className="text-[var(--ink)]">1A, 2A, 3A...</strong> or <strong className="text-[var(--ink)]">1, 2, 3...</strong> if no section is chosen.
            </p>

            <form onSubmit={handleBatchSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Class Grade</span>
                </label>
                <select
                  value={batchClassId}
                  onChange={(e) => setBatchClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none cursor-pointer"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">
                  Choose Section (under Class)
                </label>
                <select
                  value={batchSection}
                  onChange={(e) => setBatchSection(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none cursor-pointer"
                >
                  <option value="">Select Section (No Suffix)</option>
                  {STUDENT_SECTION_OPTIONS.map((sec) => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink)] block">Start Roll No</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={batchStartRoll}
                    onChange={(e) => setBatchStartRoll(parseInt(e.target.value) || 1)}
                    className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-2xl text-xs font-mono text-[var(--ink)] outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--ink)] block">End Roll No</label>
                  <input
                    type="number"
                    min={batchStartRoll}
                    max={batchStartRoll + 99}
                    required
                    value={batchEndRoll}
                    onChange={(e) => setBatchEndRoll(parseInt(e.target.value) || batchStartRoll)}
                    className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-2xl text-xs font-mono text-[var(--ink)] outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Default Password</label>
                <input
                  type="text"
                  required
                  value={batchDefaultPassword}
                  onChange={(e) => setBatchDefaultPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs font-mono text-[var(--ink)] outline-none"
                />
              </div>

              {/* Live Preview Info */}
              <div className="p-3.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[11px] text-[var(--accent)] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    Will create {Math.max(0, batchEndRoll - batchStartRoll + 1)} accounts:
                  </span>
                </div>
                <div className="font-mono text-[10px] pl-5 text-[var(--ink)]">
                  Rolls: <strong>{batchStartRoll}{batchSection}</strong> to <strong>{batchEndRoll}{batchSection}</strong> (IDs: STD-{batchStartRoll}{batchSection} to STD-{batchEndRoll}{batchSection})
                </div>
              </div>

              <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBatchOpen(false)}
                  className="btn btn-secondary px-4 py-2 text-xs cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isGeneratingBatch}
                  className="btn btn-primary px-5 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingBatch ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generate Accounts</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetModalStudent && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl max-w-sm w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl text-[var(--ink)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[var(--accent)]" /> Reset Password
              </h3>
              <button
                type="button"
                onClick={() => setResetModalStudent(null)}
                className="p-1.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--ink-muted)]">
              Set a new login password for <strong className="text-[var(--ink)]">{resetModalStudent.name}</strong> (Roll: {resetModalStudent.rollNo || '-'}):
            </p>

            <form onSubmit={handleConfirmResetPassword} className="space-y-3.5">
              <input
                type="text"
                required
                value={customResetPassword}
                onChange={(e) => setCustomResetPassword(e.target.value)}
                placeholder="Enter new password (e.g. 123456)"
                className="w-full px-4 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] rounded-full text-xs font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />

              <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetModalStudent(null)}
                  className="btn btn-secondary px-4 py-2 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary px-5 py-2 text-xs font-bold justify-center"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteModalStudent && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl max-w-sm w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl text-[var(--ink)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[var(--ink)]">Delete Student?</h3>
                <p className="text-[11px] text-[var(--ink-muted)]">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs text-[var(--ink-muted)] leading-relaxed bg-[var(--surface-higher)]/70 p-3.5 rounded-2xl border border-[var(--border)] break-words">
              Are you sure you want to delete <strong className="text-[var(--ink)]">"{deleteModalStudent.name}"</strong> (ID: {deleteModalStudent.studentId})? All test attempts and scores will be removed.
            </p>

            <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteModalStudent(null)}
                className="btn btn-secondary px-4 py-2 text-xs text-center"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-xs font-bold transition cursor-pointer text-center"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
