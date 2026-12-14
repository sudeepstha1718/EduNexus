import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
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
  AlertCircle,
  GraduationCap,
  ChevronDown,
  CreditCard,
  FileText
} from 'lucide-react';
import { ClassItem, StudentUser } from '../types';
import {
  fetchStudents,
  registerStudent,
  updateStudent,
  resetStudentPassword,
  deleteStudent,
  fetchInstitutionName,
  getCachedInstitutionName,
} from '../lib/api';
import { printHtml } from '../lib/printService';
import { getEduNexusCrestSvgHtml, getCustomSchoolSuffix } from '../lib/printEngine';

export interface StudentCredentialsItem {
  id: string;
  studentId: string;
  rollNo?: string;
  name: string;
  classId: string;
  password?: string;
  createdAt?: string;
}

export const MAX_CLASS_SECTIONS = 8;

export function buildSectionLabels(count?: number): string[] {
  const n = Math.max(0, Math.min(MAX_CLASS_SECTIONS, Math.floor(Number(count) || 0)));
  return Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
}

export function getClassSections(cls?: Pick<ClassItem, 'sectionCount' | 'sections'> | null): string[] {
  if (!cls) return [];
  if (Array.isArray(cls.sections) && cls.sections.length > 0) {
    return cls.sections.map((s) => String(s).trim().toUpperCase()).filter(Boolean);
  }
  return buildSectionLabels(cls.sectionCount);
}

export function getAvailableSectionsForClass(
  classId: string | undefined,
  classes: ClassItem[],
  students?: Array<{ classId?: string; section?: string; rollNo?: string }>
): string[] {
  const set = new Set<string>();
  if (!classId || classId === 'all') {
    classes.forEach((c) => getClassSections(c).forEach((s) => set.add(s)));
    students?.forEach((stu) => {
      const sec = resolveStudentSection(stu);
      if (sec) set.add(sec);
    });
  } else {
    const cls = classes.find((c) => c.id === classId);
    getClassSections(cls).forEach((s) => set.add(s));
    students?.forEach((stu) => {
      if (stu.classId === classId) {
        const sec = resolveStudentSection(stu);
        if (sec) set.add(sec);
      }
    });
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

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
  institutionName?: string;
}

export const StudentIdPassModal: React.FC<StudentIdPassModalProps> = ({
  isOpen,
  onClose,
  classes,
  initialStudent = null,
  initialClassId = 'all',
  onRefreshStudents,
  institutionName,
}) => {
  const [studentList, setStudentList] = useState<StudentUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || 'all');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Synced School / Institution Name & Print Layout Format
  const [schoolName, setSchoolName] = useState<string>(() => institutionName || getCachedInstitutionName());
  const [academicSession] = useState<string>('Session 2026–2027');
  const [printLayout, setPrintLayout] = useState<'cards' | 'table'>('cards');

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
  const [newPassword, setNewPassword] = useState<string>('1234');

  // Section Filter
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>('all');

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
    if (institutionName) {
      setSchoolName(institutionName);
    }
  }, [institutionName]);

  useEffect(() => {
    if (isOpen) {
      loadStudents();
      fetchInstitutionName()
        .then((name) => {
          if (name) setSchoolName(name);
        })
        .catch(() => {});
      if (initialStudent) {
        setSearchQuery(initialStudent.studentId || initialStudent.name || '');
        setSelectedClassId(initialStudent.classId || 'all');
        setSelectedSectionFilter('all');
      } else {
        setSearchQuery('');
        setSelectedClassId(initialClassId || 'all');
        setSelectedSectionFilter('all');
      }
    }
    const handleInstUpdated = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next) setSchoolName(next);
    };
    window.addEventListener('institution-name-updated', handleInstUpdated);
    return () => window.removeEventListener('institution-name-updated', handleInstUpdated);
  }, [isOpen, initialStudent?.id, initialStudent?.classId, initialClassId]);

  useEffect(() => {
    setSelectedSectionFilter('all');
  }, [selectedClassId]);

  useEffect(() => {
    if (!isAddOpen) {
      const targetCls = selectedClassId !== 'all' ? selectedClassId : (classes[0]?.id || 'grade-9');
      setNewClassId(targetCls);
      const validSecs = getClassSections(classes.find((c) => c.id === targetCls));
      if (selectedSectionFilter !== 'all' && selectedSectionFilter !== 'none' && validSecs.includes(selectedSectionFilter)) {
        setNewSection(selectedSectionFilter);
      } else {
        setNewSection('');
      }
    }
  }, [selectedClassId, selectedSectionFilter, isAddOpen, classes]);

  if (!isOpen) return null;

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

    const createdClassId = newClassId || classes[0]?.id || '';
    const createdSection = (newSection || '').trim().toUpperCase();
    const cleanName = newName.trim();
    const effectiveRoll = formatRollWithSection(newRollNo.trim() || '1', createdSection);
    const effectiveId = newStudentId.trim() || (effectiveRoll ? `STD-${effectiveRoll}` : `STD-${Date.now().toString().slice(-4)}`);
    const effectivePwd = newPassword.trim() || '1234';

    try {
      const res = await registerStudent({
        studentId: effectiveId,
        rollNo: effectiveRoll,
        section: createdSection,
        name: cleanName,
        classId: createdClassId,
        password: effectivePwd,
      });

      if (res?.student) {
        const createdRecord: StudentUser = {
          ...res.student,
          password: effectivePwd,
        };
        setStudentList((prev) =>
          prev.some((s) => s.id === createdRecord.id)
            ? prev.map((s) => (s.id === createdRecord.id ? createdRecord : s))
            : [...prev, createdRecord]
        );
      }

      if (selectedClassId !== 'all' && selectedClassId !== createdClassId) {
        setSelectedClassId(createdClassId);
      } else if (selectedSectionFilter !== 'all') {
        const targetFilter = createdSection || 'none';
        if (selectedSectionFilter !== targetFilter) {
          setSelectedSectionFilter(targetFilter);
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesCreated =
          cleanName.toLowerCase().includes(q) ||
          effectiveId.toLowerCase().includes(q) ||
          effectiveRoll.toLowerCase().includes(q) ||
          effectivePwd.toLowerCase().includes(q);
        if (!matchesCreated) {
          setSearchQuery('');
        }
      }

      setNewName('');
      setNewRollNo('');
      setNewStudentId('');
      setNewPassword('1234');
      setIsAddOpen(false);
      setActionError(null);
      setActionNotice(`Student account "${cleanName}" (${effectiveId}) created in ${getClassName(createdClassId)}.`);
      setTimeout(() => setActionNotice(null), 4000);
      await loadStudents();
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
    setActionError(null);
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
      await loadStudents();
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
      const targetPwd = customResetPassword.trim() || '1234';
      await resetStudentPassword(resetModalStudent.id, targetPwd);
      setActionError(null);
      setActionNotice(`Password for ${resetModalStudent.name} updated to: ${targetPwd}`);
      setResetModalStudent(null);
      setCustomResetPassword('');
      setTimeout(() => setActionNotice(null), 4000);
      await loadStudents();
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
      await loadStudents();
      onRefreshStudents && onRefreshStudents();
    } catch (err: any) {
      setActionError(err.message || 'Failed to delete student');
    }
  };

  const availableSectionsForFilter = getAvailableSectionsForClass(selectedClassId, classes, studentList);

  const studentsInSelectedClass = studentList.filter(
    (s) => selectedClassId === 'all' || s.classId === selectedClassId
  );

  const unsectionedCountInClass = studentsInSelectedClass.filter((s) => !resolveStudentSection(s)).length;

  const enrolledInScope = studentsInSelectedClass.filter((s) => {
    if (selectedSectionFilter === 'all') return true;
    const sec = resolveStudentSection(s);
    if (selectedSectionFilter === 'none') return !sec;
    return sec === selectedSectionFilter;
  });

  // Filter and sort students strictly by Roll Number
  const filteredStudents = enrolledInScope
    .filter((s) => {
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

  const scopeClassLabel = selectedClassId === 'all' ? 'All Classes' : getClassName(selectedClassId);
  const scopeSectionLabel =
    selectedSectionFilter === 'all'
      ? ''
      : selectedSectionFilter === 'none'
        ? 'No Section'
        : `Section ${selectedSectionFilter}`;
  const scopeDisplayLabel = scopeSectionLabel ? `${scopeClassLabel} · ${scopeSectionLabel}` : scopeClassLabel;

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

  const escapeHtml = (val: unknown): string => {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // High-Craft Print Handler (Supports Cut-Out Student ID & Password Admit Cards with QR Code OR Official Class Register Table)
  const handlePrintCredentials = async (mode: 'cards' | 'table' = printLayout) => {
    // Open standalone tab synchronously during click so popup blockers allow immediate render after async QR generation
    let preOpenedWin: Window | null = null;
    try {
      if (typeof window !== 'undefined' && window.self === window.top) {
        preOpenedWin = window.open('', '_blank');
      }
    } catch {
      preOpenedWin = null;
    }

    const classLabel = selectedClassId === 'all' ? 'All Classes' : getClassName(selectedClassId);
    const sectionLabel =
      selectedSectionFilter === 'all'
        ? 'All Sections'
        : selectedSectionFilter === 'none'
          ? 'No Section'
          : `Section ${selectedSectionFilter}`;
    const resolvedSchool = schoolName.trim() || getCachedInstitutionName();
    const safeSchool = escapeHtml(resolvedSchool);
    const safeSession = escapeHtml(academicSession);
    const safeClassLabel = escapeHtml(classLabel);
    const safeSectionLabel = escapeHtml(sectionLabel);
    const generatedDate = escapeHtml(
      new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    );

    const studentsToPrint = [...filteredStudents].sort((a, b) => {
      if (selectedClassId === 'all') {
        const clsCmp = getClassName(a.classId).localeCompare(getClassName(b.classId), undefined, { numeric: true, sensitivity: 'base' });
        if (clsCmp !== 0) return clsCmp;
      }
      return compareStudentsByRollNo(a, b);
    });

    const emblemSvg = `
      <div style="width: 40px; height: 40px; border-radius: 9px; background: #eef2ff; border: 1.5px solid #c7d2fe; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
        ${getEduNexusCrestSvgHtml(28)}
      </div>
    `;
    const customSchoolSuffix = getCustomSchoolSuffix(resolvedSchool);
    const brandLockupHtml = `<span style="font-weight: 900; color: #0f172a; letter-spacing: -0.025em;">Edu<span style="color: #524ee2;">Nexus</span></span>${customSchoolSuffix ? `<span style="font-size: 0.72em; font-weight: 800; color: #475569; margin-left: 5px; text-transform: uppercase; letter-spacing: 0.04em;">· ${escapeHtml(customSchoolSuffix)}</span>` : ''}`;

    let bodyMarkup = '';
    let customStyles = '';

    if (mode === 'cards') {
      // Pre-generate crisp inline vector QR SVGs for every student card
      const qrSvgList = await Promise.all(
        studentsToPrint.map(async (stu, idx) => {
          const sec = resolveStudentSection(stu);
          const classNameText = getClassName(stu.classId);
          const rollText = stu.rollNo || String(idx + 1);
          const qrPayload = [
            `School: ${resolvedSchool}`,
            `Name: ${stu.name}`,
            `Class: ${classNameText}${sec ? ` (Section ${sec})` : ''}`,
            `Roll No: ${rollText}`,
            `Student ID: ${stu.studentId}`,
            `Password: ${stu.password || '-'}`,
          ].join('\n');
          try {
            return await QRCode.toString(qrPayload, {
              type: 'svg',
              margin: 1,
              width: 46,
              errorCorrectionLevel: 'M',
              color: { dark: '#0f172a', light: '#ffffff' },
            });
          } catch {
            return '';
          }
        })
      );

      const CARDS_PER_PAGE = 12;
      const pages: Array<{ items: StudentUser[]; startIdx: number }> = [];
      for (let i = 0; i < studentsToPrint.length; i += CARDS_PER_PAGE) {
        pages.push({ items: studentsToPrint.slice(i, i + CARDS_PER_PAGE), startIdx: i });
      }

      const pagesHtml =
        pages.length > 0
          ? pages
              .map((pageObj, pageIdx) => {
                const cardsHtml = pageObj.items
                  .map((stu, localIdx) => {
                    const globalIdx = pageObj.startIdx + localIdx;
                    const sec = resolveStudentSection(stu);
                    const rollDisplay = escapeHtml(stu.rollNo || String(globalIdx + 1));
                    const classDisplay = escapeHtml(getClassName(stu.classId));
                    const secDisplay = sec ? `Sec ${escapeHtml(sec)}` : '';
                    const nameDisplay = escapeHtml(stu.name);
                    const idDisplay = escapeHtml(stu.studentId);
                    const passDisplay = escapeHtml(stu.password || '-');
                    const qrSvg = qrSvgList[globalIdx] || '';
                    const idLenClass = (stu.studentId || '').length > 14 ? ' is-long' : '';
                    const passLenClass = (stu.password || '').length > 12 ? ' is-long' : '';

                    return `
                      <div class="id-card">
                        <div class="card-top">
                          <div class="card-brand">
                            <div class="card-emblem">
                              ${getEduNexusCrestSvgHtml(20)}
                            </div>
                            <div class="card-brand-text">
                              <div class="card-school">${brandLockupHtml}</div>
                              <div class="card-doc-type">Exam Login Pass · ${safeSession}</div>
                            </div>
                          </div>
                          <div class="card-roll-box">
                            <span class="roll-lbl">ROLL</span>
                            <span class="roll-val">${rollDisplay}</span>
                          </div>
                        </div>

                        <div class="card-main-row">
                          <div class="card-info-col">
                            <div class="card-student-row">
                              <div class="card-student-name">${nameDisplay}</div>
                              <div class="card-student-meta">${classDisplay}${secDisplay ? ` · ${secDisplay}` : ''}</div>
                            </div>

                            <div class="card-creds-grid">
                              <div class="cred-field">
                                <div class="cred-label">Student / Login ID</div>
                                <div class="cred-value${idLenClass}">${idDisplay}</div>
                              </div>
                              <div class="cred-field">
                                <div class="cred-label">Password</div>
                                <div class="cred-value${passLenClass}">${passDisplay}</div>
                              </div>
                            </div>
                          </div>

                          ${qrSvg ? `
                            <div class="card-qr-box" title="Scan for student ID & password details">
                              <div class="card-qr-svg">${qrSvg}</div>
                              <div class="card-qr-lbl">SCAN PASS</div>
                            </div>
                          ` : ''}
                        </div>

                        <div class="card-footer">
                          <span class="card-note">Keep confidential for exam login.</span>
                          <span class="card-sign">Authorized Signatory</span>
                        </div>
                      </div>
                    `;
                  })
                  .join('');

                return `
                  <section class="cards-page">
                    <div class="cards-page-bar">
                      <span class="cards-page-title">${safeSchool} · Student Passes (${safeClassLabel}${selectedSectionFilter !== 'all' ? ` · ${safeSectionLabel}` : ''})</span>
                      <span class="cards-page-num">Page ${pageIdx + 1} of ${pages.length} · Cut along dashed lines</span>
                    </div>
                    <div class="cards-grid">
                      ${cardsHtml}
                    </div>
                  </section>
                `;
              })
              .join('')
          : `<div class="empty-state">No students match the current class or search filter.</div>`;

      bodyMarkup = pagesHtml;
      customStyles = `
        @page {
          size: A4 portrait;
          margin: 0 !important;
        }
        .cards-page {
          width: 210mm;
          box-sizing: border-box;
          background: #ffffff;
          padding: 6mm 8mm;
          margin: 0 auto 16px auto;
          box-shadow: 0 6px 24px rgba(15, 23, 42, 0.12);
          break-after: page;
          page-break-after: always;
        }
        .cards-page:last-of-type {
          margin-bottom: 0;
          break-after: auto;
          page-break-after: auto;
        }
        .cards-page-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          padding-bottom: 2.5px;
          margin-bottom: 4px;
          border-bottom: 1px solid #cbd5e1;
          font-size: 8.2px;
          color: #475569;
          font-weight: 600;
        }
        .cards-page-title {
          color: #0f172a;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cards-page-num {
          flex-shrink: 0;
          white-space: nowrap;
        }
        .cards-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 2.2mm 3.5mm;
          align-items: stretch;
        }
        .id-card {
          border: 1px dashed #64748b;
          border-radius: 6px;
          padding: 4.5px 7px;
          background: #ffffff;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 2.5px;
          height: 41.5mm;
          min-height: 41.5mm;
          max-height: 41.5mm;
          box-sizing: border-box;
          break-inside: avoid;
          page-break-inside: avoid;
          overflow: hidden;
        }
        .card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding-bottom: 2.5px;
          border-bottom: 1.5px solid #1e3a8a;
          flex-shrink: 0;
        }
        .card-brand {
          display: flex;
          align-items: center;
          gap: 5px;
          min-width: 0;
          flex: 1;
        }
        .card-emblem {
          flex-shrink: 0;
          display: flex;
          align-items: center;
        }
        .card-brand-text {
          min-width: 0;
          flex: 1;
        }
        .card-school {
          font-size: 9px;
          font-weight: 800;
          color: #0f172a;
          letter-spacing: -0.015em;
          line-height: 1.12;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .card-doc-type {
          font-size: 7px;
          font-weight: 600;
          color: #475569;
          margin-top: 1px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .card-roll-box {
          flex-shrink: 0;
          background: #eef2ff;
          border: 1px solid #c7d2fe;
          border-radius: 4px;
          padding: 1.5px 5px;
          text-align: center;
          line-height: 1.08;
        }
        .roll-lbl {
          display: block;
          font-size: 5.8px;
          font-weight: 700;
          color: #4338ca;
          letter-spacing: 0.05em;
        }
        .roll-val {
          display: block;
          font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
          font-variant-numeric: tabular-nums;
          font-size: 9px;
          font-weight: 800;
          color: #1e1b4b;
        }
        .card-main-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          min-width: 0;
          flex: 1;
        }
        .card-info-col {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 3px;
          min-width: 0;
          flex: 1;
        }
        .card-student-row {
          min-width: 0;
          flex-shrink: 0;
        }
        .card-student-name {
          font-size: 10.5px;
          font-weight: 800;
          color: #0f172a;
          line-height: 1.15;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .card-student-meta {
          font-size: 8px;
          font-weight: 600;
          color: #334155;
          margin-top: 1px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .card-creds-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
          gap: 4px;
          min-width: 0;
          flex-shrink: 0;
        }
        .cred-field {
          min-width: 0;
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 4px;
          padding: 2.5px 5px;
          overflow: hidden;
        }
        .cred-label {
          font-size: 5.8px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #64748b;
          margin-bottom: 1px;
          white-space: nowrap;
        }
        .cred-value {
          font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
          font-variant-numeric: tabular-nums;
          font-size: 9px;
          font-weight: 800;
          color: #0f172a;
          line-height: 1.15;
          letter-spacing: 0.01em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .cred-value.is-long {
          font-size: 7.8px;
          letter-spacing: 0;
        }
        .card-qr-box {
          flex-shrink: 0;
          width: 54px;
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          padding: 2px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }
        .card-qr-svg {
          width: 46px;
          height: 46px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .card-qr-svg svg {
          width: 100%;
          height: 100%;
          display: block;
          shape-rendering: crispEdges;
        }
        .card-qr-lbl {
          font-size: 5.2px;
          font-weight: 800;
          letter-spacing: 0.06em;
          color: #334155;
          margin-top: 1px;
          text-align: center;
          line-height: 1;
        }
        .card-footer {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 6px;
          padding-top: 2px;
          border-top: 0.5px solid #e2e8f0;
          flex-shrink: 0;
        }
        .card-note {
          font-size: 6.5px;
          color: #64748b;
          line-height: 1.1;
          min-width: 0;
          flex: 1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .card-sign {
          flex-shrink: 0;
          font-size: 6.5px;
          font-weight: 700;
          color: #334155;
          border-top: 1px solid #475569;
          padding-top: 1px;
          min-width: 64px;
          text-align: center;
          white-space: nowrap;
        }
      `;
    } else {
      const rowEntries = studentsToPrint.map((stu, idx) => {
        const sec = resolveStudentSection(stu);
        const rollDisplay = escapeHtml(stu.rollNo || String(idx + 1));
        const classDisplay = escapeHtml(getClassName(stu.classId));
        const secDisplay = sec ? ` · Sec ${escapeHtml(sec)}` : '';
        const nameDisplay = escapeHtml(stu.name);
        const idDisplay = escapeHtml(stu.studentId);
        const passDisplay = escapeHtml(stu.password || '-');

        const html = `
          <tr>
            <td class="col-idx">${idx + 1}</td>
            <td class="col-roll">${rollDisplay}</td>
            <td class="col-name">${nameDisplay}</td>
            <td class="col-class">${classDisplay}${secDisplay}</td>
            <td class="col-cred"><span class="mono-chip">${idDisplay}</span></td>
            <td class="col-cred"><span class="mono-chip pass">${passDisplay}</span></td>
          </tr>
        `;
        // Conservative height estimate for script-stripped printHtml fallback (at 190mm print width)
        const nameLines = Math.max(1, Math.ceil((stu.name || '').length / 34));
        const idLines = Math.max(1, Math.ceil((stu.studentId || '').length / 18));
        const estLines = Math.max(nameLines, idLines);
        const estH = 14 + estLines * 12;
        return { html, estH };
      });

      const tableColgroupAndHead = `
        <colgroup>
          <col style="width: 5%;" />
          <col style="width: 9%;" />
          <col style="width: 36%;" />
          <col style="width: 16%;" />
          <col style="width: 18%;" />
          <col style="width: 16%;" />
        </colgroup>
        <thead>
          <tr>
            <th style="text-align: center;">#</th>
            <th style="text-align: center;">Roll</th>
            <th style="text-align: left;">Student Full Name</th>
            <th style="text-align: left;">Class &amp; Sec</th>
            <th style="text-align: center;">Student / Login ID</th>
            <th style="text-align: center;">Password</th>
          </tr>
        </thead>
      `;

      const mastheadMarkup = `
        <header class="register-masthead">
          <div class="masthead-top">
            <div class="masthead-brand">
              ${emblemSvg}
              <div style="min-width: 0;">
                <h1 class="school-title">${brandLockupHtml}</h1>
                <div class="sub-title">Student Credentials &amp; Examination Login Register</div>
              </div>
            </div>
            <div class="doc-date-box">
              <div class="meta-kicker">Issued On</div>
              <div class="meta-strong">${generatedDate}</div>
            </div>
          </div>
          <div class="meta-strip">
            <div><span class="meta-lbl">Class:</span> <strong>${safeClassLabel}</strong></div>
            <div><span class="meta-lbl">Section:</span> <strong>${safeSectionLabel}</strong></div>
            <div><span class="meta-lbl">Session:</span> <strong>${safeSession}</strong></div>
            <div><span class="meta-lbl">Total Records:</span> <strong class="tabular">${studentsToPrint.length}</strong></div>
          </div>
        </header>
      `;

      const signatureMarkup = `
        <footer class="signature-footer">
          <div class="sign-block">
            <div class="sign-rule"></div>
            <div class="sign-name">Sudeep Shrestha</div>
            <div class="sign-label">Computer Teacher</div>
          </div>
        </footer>
      `;

      // Pre-paginate cleanly in TypeScript so even script-stripped fallback prints fill every A4 page cleanly
      const EST_USABLE_H = 1044; // ~277mm at 96dpi (297mm - 18mm page padding - 2mm margin)
      const EST_MASTHEAD_H = 106;
      const EST_CONT_BAR_H = 24;
      const EST_THEAD_H = 26;
      const EST_SIG_H = 58;
      const estPages: Array<typeof rowEntries> = [];
      if (rowEntries.length === 0) {
        estPages.push([]);
      } else {
        let cur: typeof rowEntries = [];
        let curH = EST_MASTHEAD_H + EST_THEAD_H;
        for (const item of rowEntries) {
          if (cur.length > 0 && curH + item.estH > EST_USABLE_H) {
            estPages.push(cur);
            cur = [item];
            curH = EST_CONT_BAR_H + EST_THEAD_H + item.estH;
          } else {
            cur.push(item);
            curH += item.estH;
          }
        }
        if (cur.length > 0) estPages.push(cur);
        const lastIdx = estPages.length - 1;
        const lastHdr = lastIdx === 0 ? EST_MASTHEAD_H : EST_CONT_BAR_H;
        const lastRowsH = estPages[lastIdx].reduce((acc, r) => acc + r.estH, 0);
        if (lastHdr + EST_THEAD_H + lastRowsH + EST_SIG_H > EST_USABLE_H && estPages[lastIdx].length > 2) {
          const carry = estPages[lastIdx].splice(estPages[lastIdx].length - 2, 2);
          estPages.push(carry);
        }
      }

      const prePaginatedHtml = estPages
        .map((pageRows, pIdx) => {
          const headerHtml =
            pIdx === 0
              ? mastheadMarkup
              : `
                <div class="register-cont-bar">
                  <span>${safeSchool} · ${safeClassLabel} (${safeSectionLabel})</span>
                  <span>Page ${pIdx + 1} of ${estPages.length}</span>
                </div>
              `;
          const tbodyHtml =
            pageRows.length > 0
              ? pageRows.map((r) => r.html).join('')
              : '<tr><td colspan="6" class="empty-row">No students found matching the selected class filter.</td></tr>';
          const footerHtml = pIdx === estPages.length - 1 ? signatureMarkup : '';
          return `
            <section class="register-page">
              ${headerHtml}
              <table class="register-table">
                ${tableColgroupAndHead}
                <tbody>${tbodyHtml}</tbody>
              </table>
              ${footerHtml}
            </section>
          `;
        })
        .join('');

      bodyMarkup = `
        <div id="register-pages-root" data-school="${safeSchool}" data-class="${safeClassLabel}" data-section="${safeSectionLabel}">
          ${prePaginatedHtml}
        </div>
      `;

      customStyles = `
        @page {
          size: A4 portrait;
          margin: 0 !important;
        }
        .register-page {
          width: 210mm;
          box-sizing: border-box;
          background: #ffffff;
          padding: 9mm 10mm;
          margin: 0 auto 16px auto;
          box-shadow: 0 6px 24px rgba(15, 23, 42, 0.12);
          break-after: page;
          page-break-after: always;
        }
        .register-page:last-of-type {
          margin-bottom: 0;
          break-after: auto;
          page-break-after: auto;
        }
        .register-cont-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding-bottom: 4px;
          margin-bottom: 6px;
          border-bottom: 1px solid #cbd5e1;
          font-size: 9px;
          font-weight: 700;
          color: #475569;
          text-transform: uppercase;
        }
        .register-masthead {
          border-bottom: 1.5px solid #0f172a;
          padding-bottom: 5px;
          margin-bottom: 6px;
        }
        .masthead-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .masthead-brand {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
          flex: 1;
        }
        .school-title {
          font-size: 15.5px;
          font-weight: 900;
          color: #0f172a;
          letter-spacing: -0.02em;
          margin: 0;
          line-height: 1.15;
          overflow-wrap: anywhere;
        }
        .sub-title {
          font-size: 9.8px;
          font-weight: 600;
          color: #334155;
          margin-top: 1px;
        }
        .doc-date-box {
          text-align: right;
          flex-shrink: 0;
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          padding: 3px 8px;
        }
        .meta-kicker {
          font-size: 7.5px;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #64748b;
          font-weight: 700;
        }
        .meta-strong {
          font-size: 9.8px;
          font-weight: 700;
          color: #0f172a;
        }
        .meta-strip {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 4px 12px;
          margin-top: 5px;
          padding: 3.5px 8px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 5px;
          font-size: 9.2px;
          color: #0f172a;
        }
        .meta-lbl {
          color: #64748b;
          font-weight: 600;
        }
        .tabular {
          font-variant-numeric: tabular-nums;
        }
        .register-table {
          width: 100%;
          max-width: 100%;
          table-layout: fixed;
          border-collapse: collapse;
          font-size: 9.8px;
          line-height: 1.25;
          border: 1px solid #94a3b8;
          box-sizing: border-box;
        }
        .register-table thead {
          display: table-header-group;
        }
        .register-table th {
          background: #1e293b;
          color: #ffffff;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          font-size: 8.3px;
          padding: 4.5px 5px;
          border: 1px solid #334155;
        }
        .register-table tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .register-table td {
          border: 1px solid #cbd5e1;
          padding: 3px 5px;
          color: #0f172a;
          vertical-align: middle;
          overflow-wrap: anywhere;
        }
        .register-table tbody tr:nth-child(even) {
          background: #f8fafc;
        }
        .col-idx {
          text-align: center;
          color: #64748b;
          font-size: 8.8px;
          font-variant-numeric: tabular-nums;
        }
        .col-roll {
          text-align: center;
          font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
          font-variant-numeric: tabular-nums;
          font-weight: 700;
          color: #1e3a8a;
        }
        .col-name {
          font-weight: 600;
          color: #0f172a;
        }
        .col-class {
          font-size: 9.2px;
          color: #334155;
          font-weight: 500;
        }
        .col-cred {
          text-align: center;
        }
        .mono-chip {
          display: inline-block;
          max-width: 100%;
          font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
          font-variant-numeric: tabular-nums;
          font-size: 9.2px;
          line-height: 1.2;
          font-weight: 700;
          letter-spacing: 0.015em;
          color: #0f172a;
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 4px;
          padding: 1px 5px;
          overflow-wrap: anywhere;
          word-break: break-word;
        }
        .mono-chip.pass {
          background: #ffffff;
          border-color: #94a3b8;
        }
        .empty-row {
          text-align: center;
          padding: 20px;
          color: #64748b;
        }
        .signature-footer {
          display: flex;
          justify-content: flex-end;
          margin-top: 14px;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .sign-block {
          width: 190px;
          text-align: center;
        }
        .sign-rule {
          border-top: 1px solid #334155;
          margin-bottom: 4px;
          height: 2px;
        }
        .sign-name {
          font-size: 10.2px;
          font-weight: 800;
          color: #0f172a;
        }
        .sign-label {
          font-size: 8.8px;
          font-weight: 600;
          color: #475569;
          margin-top: 1px;
        }
      `;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>${mode === 'cards' ? 'Student ID & Password Cards' : 'Student Credentials Register'} - ${safeSchool}</title>
        <style>
          * { box-sizing: border-box; }
          html, body {
            font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
            color: #0f172a;
            background: #e2e8f0;
            margin: 0;
            padding: 0;
            overflow-x: auto;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print-toolbar {
            position: sticky;
            top: 0;
            z-index: 100;
            background: #0f172a;
            color: #f8fafc;
            padding: 10px 20px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            box-shadow: 0 2px 10px rgba(15, 23, 42, 0.2);
          }
          .toolbar-info {
            font-size: 12.5px;
            font-weight: 600;
          }
          .toolbar-sub {
            font-size: 11px;
            color: #94a3b8;
            font-weight: 500;
            margin-left: 8px;
          }
          .toolbar-btn {
            background: #4f46e5;
            color: #ffffff;
            border: none;
            border-radius: 9999px;
            padding: 7px 16px;
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
          }
          .toolbar-btn:hover {
            background: #4338ca;
          }
          .sheet-wrap {
            width: 210mm;
            min-width: 210mm;
            margin: 14px auto 28px auto;
            background: transparent;
            padding: 0;
          }
          .empty-state {
            text-align: center;
            padding: 40px 20px;
            background: #ffffff;
            color: #64748b;
            font-size: 13px;
            box-shadow: 0 6px 24px rgba(15, 23, 42, 0.12);
          }
          ${customStyles}
          @media print {
            @page {
              size: A4 portrait;
              margin: 0 !important;
            }
            html, body {
              background: #ffffff !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 210mm !important;
              overflow: visible !important;
            }
            .no-print {
              display: none !important;
            }
            .sheet-wrap {
              width: 210mm !important;
              min-width: 210mm !important;
              max-width: none !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
            }
            .cards-page {
              padding: 6mm 8mm !important;
              margin: 0 !important;
              box-shadow: none !important;
            }
            .register-page {
              padding: 9mm 10mm !important;
              margin: 0 !important;
              box-shadow: none !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="no-print no-print-toolbar">
          <div class="toolbar-info">
            ${mode === 'cards' ? 'Cut-Out Student Login Cards' : 'Official Student Credentials Register'}
            <span class="toolbar-sub">${safeClassLabel} · ${studentsToPrint.length} student${studentsToPrint.length === 1 ? '' : 's'}</span>
          </div>
          <button type="button" class="toolbar-btn" onclick="if (window.__paginateRegisterPages) window.__paginateRegisterPages(); window.print();">Print Now</button>
        </div>
        <main class="sheet-wrap">
          ${bodyMarkup}
        </main>
        <script>
          (function() {
            var sourceCache = null;

            function captureSource(root) {
              if (sourceCache) return sourceCache;
              var firstPage = root.querySelector('.register-page');
              if (!firstPage) return null;
              var table = firstPage.querySelector('.register-table');
              var thead = table ? table.querySelector('thead') : null;
              var colgroup = table ? table.querySelector('colgroup') : null;
              var masthead = root.querySelector('.register-masthead');
              var signature = root.querySelector('.signature-footer');
              var allRows = Array.from(root.querySelectorAll('tbody tr'));
              if (!table || !thead || allRows.length === 0) return null;
              sourceCache = {
                masthead: masthead ? masthead.cloneNode(true) : null,
                signature: signature ? signature.cloneNode(true) : null,
                thead: thead.cloneNode(true),
                colgroup: colgroup ? colgroup.cloneNode(true) : null,
                rows: allRows.map(function(r) { return r.cloneNode(true); }),
              };
              return sourceCache;
            }

            function paginateRegisterPages() {
              var root = document.getElementById('register-pages-root');
              if (!root) return;
              var src = captureSource(root);
              if (!src || src.rows.length <= 1) return;

              try {
                // Measure at exact A4 print content dimensions (210mm wide with 9mm 10mm padding -> 190mm x 279mm)
                var probe = document.createElement('div');
                probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:210mm;height:279mm;visibility:hidden;padding:0;margin:0;pointer-events:none;';
                document.body.appendChild(probe);
                var usablePageH = Math.floor((probe.getBoundingClientRect().height || 1054) - 8);

                // Measure masthead, thead, signature, and every row inside an isolated exact 210mm page container
                var measurePage = document.createElement('section');
                measurePage.className = 'register-page';
                measurePage.style.cssText = 'position:absolute;left:-9999px;top:0;width:210mm;padding:9mm 10mm;margin:0;box-sizing:border-box;visibility:hidden;pointer-events:none;';
                if (src.masthead) measurePage.appendChild(src.masthead.cloneNode(true));
                var measureTable = document.createElement('table');
                measureTable.className = 'register-table';
                if (src.colgroup) measureTable.appendChild(src.colgroup.cloneNode(true));
                var measureHead = src.thead.cloneNode(true);
                measureTable.appendChild(measureHead);
                var measureBody = document.createElement('tbody');
                var measuredRows = src.rows.map(function(r) {
                  var c = r.cloneNode(true);
                  measureBody.appendChild(c);
                  return c;
                });
                measureTable.appendChild(measureBody);
                measurePage.appendChild(measureTable);
                if (src.signature) measurePage.appendChild(src.signature.cloneNode(true));
                document.body.appendChild(measurePage);

                var mMast = measurePage.querySelector('.register-masthead');
                var mSig = measurePage.querySelector('.signature-footer');
                var mastheadH = mMast ? (mMast.getBoundingClientRect().height + 7) : 0;
                var theadH = measureHead.getBoundingClientRect().height || 0;
                var signatureH = mSig ? (mSig.getBoundingClientRect().height + 16) : 0;
                var rowHeights = measuredRows.map(function(tr) {
                  return tr.getBoundingClientRect().height || 0;
                });

                document.body.removeChild(measurePage);
                document.body.removeChild(probe);

                if (usablePageH < 400 || theadH <= 0 || rowHeights.some(function(h) { return h <= 0; })) {
                  return;
                }

                var contBarH = 24;
                var totalRowsH = rowHeights.reduce(function(acc, h) { return acc + h; }, 0);
                var pages = [];

                if (mastheadH + theadH + totalRowsH + signatureH <= usablePageH) {
                  pages.push(src.rows);
                } else {
                  var curRows = [];
                  var curH = mastheadH + theadH;
                  for (var i = 0; i < src.rows.length; i++) {
                    var rh = rowHeights[i];
                    if (curRows.length > 0 && curH + rh > usablePageH) {
                      pages.push(curRows);
                      curRows = [src.rows[i]];
                      curH = contBarH + theadH + rh;
                    } else {
                      curRows.push(src.rows[i]);
                      curH += rh;
                    }
                  }
                  if (curRows.length > 0) {
                    pages.push(curRows);
                  }

                  var lastIdx = pages.length - 1;
                  var lastPageRows = pages[lastIdx];
                  var lastHeaderH = lastIdx === 0 ? mastheadH : contBarH;
                  var lastRowsH = lastPageRows.reduce(function(acc, r) {
                    var idx = src.rows.indexOf(r);
                    return acc + (idx >= 0 ? rowHeights[idx] : 22);
                  }, 0);
                  if (lastHeaderH + theadH + lastRowsH + signatureH > usablePageH && lastPageRows.length > 2) {
                    var carryCount = Math.min(2, lastPageRows.length - 1);
                    var movedRows = lastPageRows.splice(lastPageRows.length - carryCount, carryCount);
                    pages.push(movedRows);
                  }
                }

                var schoolStr = root.getAttribute('data-school') || '';
                var classStr = root.getAttribute('data-class') || '';
                var secStr = root.getAttribute('data-section') || '';

                root.innerHTML = '';
                pages.forEach(function(pageRows, pIdx) {
                  var secEl = document.createElement('section');
                  secEl.className = 'register-page';

                  if (pIdx === 0 && src.masthead) {
                    secEl.appendChild(src.masthead.cloneNode(true));
                  } else {
                    var bar = document.createElement('div');
                    bar.className = 'register-cont-bar';
                    var leftSpan = document.createElement('span');
                    leftSpan.textContent = schoolStr + ' · ' + classStr + ' (' + secStr + ')';
                    var rightSpan = document.createElement('span');
                    rightSpan.textContent = 'Page ' + (pIdx + 1) + ' of ' + pages.length;
                    bar.appendChild(leftSpan);
                    bar.appendChild(rightSpan);
                    secEl.appendChild(bar);
                  }

                  var tbl = document.createElement('table');
                  tbl.className = 'register-table';
                  if (src.colgroup) tbl.appendChild(src.colgroup.cloneNode(true));
                  tbl.appendChild(src.thead.cloneNode(true));
                  var tb = document.createElement('tbody');
                  pageRows.forEach(function(r) { tb.appendChild(r.cloneNode(true)); });
                  tbl.appendChild(tb);
                  secEl.appendChild(tbl);

                  if (pIdx === pages.length - 1 && src.signature) {
                    secEl.appendChild(src.signature.cloneNode(true));
                  }
                  root.appendChild(secEl);
                });
              } catch (e) {}
            }

            window.__paginateRegisterPages = paginateRegisterPages;
            if (document.readyState === 'loading') {
              document.addEventListener('DOMContentLoaded', paginateRegisterPages);
            } else {
              paginateRegisterPages();
            }
            if (document.fonts && document.fonts.ready) {
              document.fonts.ready.then(paginateRegisterPages).catch(function() {});
            }
            window.addEventListener('beforeprint', paginateRegisterPages);
            window.addEventListener('load', function() {
              paginateRegisterPages();
              setTimeout(function() {
                paginateRegisterPages();
                try { window.print(); } catch (e) {}
              }, 200);
            });
          })();
        </script>
      </body>
      </html>
    `;

    if (preOpenedWin && !preOpenedWin.closed) {
      try {
        preOpenedWin.document.open();
        preOpenedWin.document.write(htmlContent);
        preOpenedWin.document.close();
        preOpenedWin.focus();
        return;
      } catch {
        try { preOpenedWin.close(); } catch {}
      }
    }

    await printHtml(htmlContent, {
      preferNewTab: true,
      title: `${mode === 'cards' ? 'Student ID Cards' : 'Student Credentials Register'} - ${schoolName}`,
      fallbackFilename: `Student_${mode === 'cards' ? 'ID_Cards' : 'Credentials_Register'}_${(schoolName || 'School').replace(/[^a-zA-Z0-9]/g, '_')}.html`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-5 animate-in fade-in duration-200">
      <div
        id="student-id-directory-modal"
        className="bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] rounded-2xl sm:rounded-3xl w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[92vh] shadow-2xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Left Identity & Active Institution Badge | Right Print Switcher, Print & Close */}
        <div className="bg-[var(--surface-higher)]/75 text-[var(--ink)] px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-[var(--border)] shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-start justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-bold text-sm sm:text-base text-[var(--ink)] truncate">
                    Student ID &amp; Credentials Directory
                  </h2>
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 font-bold shrink-0">
                    {enrolledInScope.length} Enrolled
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--ink-muted)] min-w-0">
                  <School className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="font-semibold text-[var(--ink)] truncate" title="Edit this institution name in My Administrator Profile">
                    {schoolName}
                  </span>
                  <span className="hidden sm:inline text-[var(--ink-muted)] shrink-0">
                    · Changeable in Profile
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile/Tablet Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-2 h-9 w-9 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] rounded-full transition cursor-pointer shrink-0"
              title="Close Dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Right Header Controls: Print Mode Toggle + Print Button + Desktop Close */}
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] shrink-0">
              <button
                type="button"
                onClick={() => setPrintLayout('cards')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  printLayout === 'cards'
                    ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
                title="12 compact cut-out Student ID & Password cards with QR code per page"
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>ID Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintLayout('table')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  printLayout === 'table'
                    ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
                title="Official tabular class credentials register sheet"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Register</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => { void handlePrintCredentials(printLayout); }}
              disabled={filteredStudents.length === 0}
              className="btn btn-primary px-3.5 sm:px-4 h-9 text-xs font-bold rounded-full flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 disabled:opacity-45"
              title={
                printLayout === 'cards'
                  ? 'Print Student ID & Password login cards with QR code (12 per page)'
                  : 'Print official Student Credentials register table'
              }
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>{printLayout === 'cards' ? 'Print ID Cards' : 'Print Register'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden lg:flex p-2 h-9 w-9 items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] rounded-full transition cursor-pointer shrink-0"
              title="Close Dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Notices */}
        {actionNotice && (
          <div className="mx-3.5 sm:mx-6 mt-3 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-2xl text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {actionError && (
          <div className="mx-3.5 sm:mx-6 mt-3 p-3 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-2xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {unsectionedCountInClass > 0 && availableSectionsForFilter.length > 0 && selectedSectionFilter !== 'none' && (
          <div className="mx-3.5 sm:mx-6 mt-3 px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 rounded-2xl text-xs flex flex-col xs:flex-row xs:items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                <strong>{unsectionedCountInClass}</strong> student{unsectionedCountInClass === 1 ? '' : 's'} in{' '}
                <strong>{scopeClassLabel}</strong> {unsectionedCountInClass === 1 ? 'has' : 'have'} no section assigned
                {selectedSectionFilter !== 'all' ? ` (hidden under Section ${selectedSectionFilter})` : ''}.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSectionFilter('none')}
              className="px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-bold text-[11px] whitespace-nowrap cursor-pointer self-start xs:self-auto shrink-0"
            >
              View No Section ({unsectionedCountInClass})
            </button>
          </div>
        )}

        {/* Balanced Search, Filter & Directory Action Bar */}
        <div className="px-3.5 sm:px-6 pt-3 pb-2 space-y-2.5 shrink-0">
          {/* Row 1: Search & Class/Section Filters */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Roll No, Name, Student ID, or Password..."
                className="w-full h-9 pl-10 pr-4 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none rounded-full transition"
              />
            </div>

            <div className="grid grid-cols-[1fr_1fr_auto] sm:flex items-center gap-2 shrink-0">
              <div className="relative flex items-center min-w-0 sm:w-48">
                <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)] absolute left-3 pointer-events-none shrink-0" />
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full h-9 pl-8 pr-7 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs font-semibold text-[var(--ink)] outline-none cursor-pointer transition appearance-none truncate"
                  aria-label="Filter by Class Grade"
                >
                  <option value="all">
                    All Classes ({selectedSectionFilter === 'all'
                      ? studentList.length
                      : studentList.filter((s) => {
                          const sec = resolveStudentSection(s);
                          return selectedSectionFilter === 'none' ? !sec : sec === selectedSectionFilter;
                        }).length})
                  </option>
                  {classes.map((cls) => {
                    const count = studentList.filter((s) => {
                      if (s.classId !== cls.id) return false;
                      if (selectedSectionFilter === 'all') return true;
                      const sec = resolveStudentSection(s);
                      return selectedSectionFilter === 'none' ? !sec : sec === selectedSectionFilter;
                    }).length;
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({count})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute right-2.5 pointer-events-none" />
              </div>

              <div className="relative flex items-center min-w-0 sm:w-44">
                <select
                  value={selectedSectionFilter}
                  onChange={(e) => setSelectedSectionFilter(e.target.value)}
                  className="w-full h-9 pl-3.5 pr-7 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs font-semibold text-[var(--ink)] outline-none cursor-pointer transition appearance-none truncate"
                  aria-label="Filter by Section"
                >
                  <option value="all">All Sections ({studentsInSelectedClass.length})</option>
                  {availableSectionsForFilter.map((sec) => {
                    const countInSec = studentsInSelectedClass.filter(
                      (s) => resolveStudentSection(s) === sec
                    ).length;
                    return (
                      <option key={sec} value={sec}>
                        Section {sec} ({countInSec})
                      </option>
                    );
                  })}
                  {(unsectionedCountInClass > 0 || selectedSectionFilter === 'none') && (
                    <option value="none">No Section ({unsectionedCountInClass})</option>
                  )}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute right-2.5 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={loadStudents}
                className="h-9 w-9 shrink-0 flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--input-bg)] text-[var(--ink)] rounded-full transition cursor-pointer"
                title="Reload Directory"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Row 2: Status Summary + Evenly Aligned Directory Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
            <div className="text-[11px] font-medium text-[var(--ink-muted)] flex items-center gap-1.5 flex-wrap">
              {searchQuery.trim() ? (
                <span>
                  Showing <strong className="text-[var(--ink)]">{filteredStudents.length}</strong> of{' '}
                  <strong className="text-[var(--ink)]">{enrolledInScope.length}</strong> enrolled in{' '}
                  <strong className="text-[var(--accent)]">{scopeDisplayLabel}</strong>
                </span>
              ) : (
                <span>
                  <strong className="text-[var(--ink)]">{enrolledInScope.length}</strong>{' '}
                  student{enrolledInScope.length === 1 ? '' : 's'} enrolled in{' '}
                  <strong className="text-[var(--accent)]">{scopeDisplayLabel}</strong>
                </span>
              )}
              <span className="text-[var(--border)] hidden xs:inline">•</span>
              <span className="hidden xs:inline">
                {printLayout === 'cards' ? 'ID Cards + QR (12 per page)' : 'Class Register Table'}
              </span>
            </div>

            <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleRevealAllPasswords}
                disabled={filteredStudents.length === 0}
                className={`h-9 px-3.5 border text-xs font-bold rounded-full flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition disabled:opacity-40 ${
                  allPasswordsRevealed
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                    : 'border-[var(--border)] bg-[var(--surface-higher)] hover:bg-[var(--input-bg)] text-[var(--ink)]'
                }`}
                title={allPasswordsRevealed ? 'Hide all student passwords' : 'Reveal all student passwords at once'}
              >
                {allPasswordsRevealed ? <EyeOff className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{allPasswordsRevealed ? 'Hide Passwords' : 'Reveal Passwords'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isAddOpen) {
                    const targetCls = selectedClassId !== 'all' ? selectedClassId : (classes[0]?.id || newClassId);
                    setNewClassId(targetCls);
                    const validSecs = getClassSections(classes.find((c) => c.id === targetCls));
                    setNewSection(
                      selectedSectionFilter !== 'all' && selectedSectionFilter !== 'none' && validSecs.includes(selectedSectionFilter)
                        ? selectedSectionFilter
                        : ''
                    );
                    if (!newPassword.trim()) setNewPassword('1234');
                    setActionError(null);
                  }
                  setIsAddOpen(!isAddOpen);
                }}
                className="btn btn-primary h-9 px-4 text-xs font-bold rounded-full flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAddOpen ? 'Close Form' : 'Add Student'}</span>
              </button>
            </div>
          </div>

          {/* Add Student Form (Collapsible) */}
          {isAddOpen && (() => {
            const addClassObj = classes.find((c) => c.id === newClassId);
            const addSections = getClassSections(addClassObj);
            return (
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
                    placeholder="Enter roll number"
                    value={newRollNo}
                    onChange={(e) => setNewRollNo(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none font-mono"
                  />
                  {newRollNo.trim() && (
                    <span className="text-[10px] text-[var(--accent)] font-mono block">
                      Saved as: <strong>{formatRollWithSection(newRollNo, newSection)}</strong>
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">
                    Section (under Class)
                  </label>
                  <select
                    value={newSection}
                    onChange={(e) => setNewSection(e.target.value)}
                    disabled={addSections.length === 0}
                    className="w-full px-3.5 py-2 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-xs text-[var(--ink)] rounded-full outline-none cursor-pointer disabled:opacity-60"
                  >
                    <option value="">
                      {addSections.length === 0 ? 'No sections configured' : 'Select Section'}
                    </option>
                    {addSections.map((sec) => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[var(--ink)] block">
                    Student ID / Username
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter student ID or username"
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
                    placeholder="Enter full name"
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
                    onChange={(e) => {
                      const nextCid = e.target.value;
                      setNewClassId(nextCid);
                      const nextSecs = getClassSections(classes.find((c) => c.id === nextCid));
                      if (newSection && !nextSecs.includes(newSection)) {
                        setNewSection('');
                      }
                    }}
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
                    placeholder="Default: 1234"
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
            );
          })()}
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
                          {(() => {
                            const stuSections = getAvailableSectionsForClass(stu.classId, classes, studentList);
                            return (
                              <select
                                value={currentSec}
                                onChange={(e) => handleQuickChangeSection(stu, e.target.value)}
                                className="px-2.5 py-1 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] text-[11px] font-bold text-[var(--ink)] outline-none cursor-pointer shrink-0 min-h-[30px]"
                                aria-label={`Section for ${stu.name}`}
                              >
                                <option value="">{stuSections.length === 0 ? 'No Section' : 'Select Section'}</option>
                                {stuSections.map((sec) => (
                                  <option key={sec} value={sec}>Sec {sec}</option>
                                ))}
                              </select>
                            );
                          })()}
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
                              {(() => {
                                const stuSections = getAvailableSectionsForClass(stu.classId, classes, studentList);
                                return (
                                  <select
                                    value={currentSec}
                                    onChange={(e) => handleQuickChangeSection(stu, e.target.value)}
                                    className="px-2.5 py-1 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] text-[11px] font-bold text-[var(--ink)] outline-none cursor-pointer focus:border-[var(--accent)]"
                                    aria-label={`Section for ${stu.name}`}
                                  >
                                    <option value="">{stuSections.length === 0 ? 'No Section' : 'Select Section'}</option>
                                    {stuSections.map((sec) => (
                                      <option key={sec} value={sec}>Sec {sec}</option>
                                    ))}
                                  </select>
                                );
                              })()}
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
        <div className="bg-[var(--surface-higher)]/70 px-4 sm:px-6 py-3.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)] shrink-0">
          <div>
            Showing <strong className="text-[var(--ink)]">{filteredStudents.length}</strong> of{' '}
            <strong className="text-[var(--ink)]">{enrolledInScope.length}</strong> enrolled in{' '}
            <strong className="text-[var(--ink)]">{scopeDisplayLabel}</strong>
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
                  onChange={(e) => {
                    const nextCid = e.target.value;
                    setEditClassId(nextCid);
                    const allowedSecs = getAvailableSectionsForClass(nextCid, classes, studentList);
                    if (editSection && !allowedSecs.includes(editSection.toUpperCase())) {
                      setEditSection('');
                    }
                  }}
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
                {(() => {
                  const editSections = getAvailableSectionsForClass(editClassId, classes, studentList);
                  return (
                    <select
                      value={editSection}
                      onChange={(e) => setEditSection(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] rounded-full text-xs text-[var(--ink)] outline-none cursor-pointer"
                    >
                      <option value="">{editSections.length === 0 ? 'No Section' : 'Select Section'}</option>
                      {editSections.map((sec) => (
                        <option key={sec} value={sec}>Section {sec}</option>
                      ))}
                    </select>
                  );
                })()}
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
                placeholder="Enter new password (default: 1234)"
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
