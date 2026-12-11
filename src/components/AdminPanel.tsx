import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ClassItem, FileItem, FileType, SubjectCategory, StudentUser, QuizItem } from '../types';
import { saveFileBlob } from '../lib/db';
import {
  formatRollWithSection,
  resolveStudentSection,
  compareStudentsByRollNo,
  buildSectionLabels,
  getClassSections,
  MAX_CLASS_SECTIONS,
} from './StudentIdPassModal';
import {
  fetchStudents,
  registerStudent,
  updateStudent,
  resetStudentPassword,
  deleteStudent,
  getAuthenticatedPrintUrl,
  fetchAdminCredentials,
  updateAdminCredentials,
  fetchInstitutionName,
  updateInstitutionName,
  getCachedInstitutionName,
} from '../lib/api';
import { validateAdminPasswordFormat } from '../lib/deviceFingerprint';
import {
  X,
  Upload,
  Plus,
  FileText,
  Link as LinkIcon,
  StickyNote,
  Pin,
  CheckCircle2,
  Trash2,
  Layers,
  Key,
  ShieldAlert,
  AlertCircle,
  BookOpen,
  Tag,
  Edit2,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  School,
  GraduationCap,
  Users,
  Search,
  RotateCcw,
  Check,
  Printer,
  Copy,
  KeyRound,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ShieldCheck,
  FileQuestion,
  Play,
  Award,
  Clock,
  User,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { StudentIdPassModal } from './StudentIdPassModal';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  subjects: SubjectCategory[];
  quizzes?: QuizItem[];
  onSaveFile: (file: FileItem) => void | Promise<void>;
  onAddClass: (newClass: ClassItem) => void;
  onUpdateClass: (updatedClass: ClassItem) => void;
  onDeleteClass: (classId: string) => void;
  onAddSubject: (newSubject: SubjectCategory) => void;
  onDeleteSubject: (subjectId: string) => void;
  onTakeQuiz?: (quiz: QuizItem) => void;
  onPrintQuiz?: (quiz: QuizItem) => void;
  onCreateQuiz?: () => void;
  onEditQuiz?: (quiz: QuizItem) => void;
  onDeleteQuiz?: (quizId: string) => void;
  editingFile?: FileItem | null;
  onOpenSubmissions?: (studentNameOrId?: string, quizId?: string) => void;
  initialTab?: 'upload' | 'classes' | 'subjects' | 'students' | 'tests' | 'settings';
  profileOnly?: boolean;
  defaultClassId?: string;
  defaultSubject?: string;
  adminName?: string;
  institutionName?: string;
  onAdminProfileUpdated?: (name: string, username: string) => void;
  onInstitutionNameUpdated?: (institutionName: string) => void;
  timerEnabled?: boolean;
  onToggleTimerFeature?: () => void;
  onToggleQuizTimer?: (quiz: QuizItem) => void;
  passcodeLockoutEnabled?: boolean;
  onTogglePasscodeLockout?: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  onClose,
  classes,
  subjects,
  quizzes = [],
  onSaveFile,
  onAddClass,
  onUpdateClass,
  onDeleteClass,
  onAddSubject,
  onDeleteSubject,
  onTakeQuiz,
  onPrintQuiz,
  onCreateQuiz,
  onEditQuiz,
  onDeleteQuiz,
  editingFile,
  onOpenSubmissions,
  initialTab = 'upload',
  profileOnly = false,
  defaultClassId,
  defaultSubject,
  adminName = 'Sudeep Shrestha',
  institutionName,
  onAdminProfileUpdated,
  onInstitutionNameUpdated,
  timerEnabled = true,
  onToggleTimerFeature,
  onToggleQuizTimer,
  passcodeLockoutEnabled = true,
  onTogglePasscodeLockout,
}) => {
  const [tab, setTab] = useState<'upload' | 'classes' | 'subjects' | 'students' | 'tests' | 'settings'>(profileOnly ? 'settings' : (initialTab || 'upload'));

  // Tests / Assessment Management state
  const [testSearch, setTestSearch] = useState<string>('');
  const [testFilterClass, setTestFilterClass] = useState<string>('all');
  const [quizToDelete, setQuizToDelete] = useState<QuizItem | null>(null);

  const filteredTests = useMemo(() => {
    return quizzes.filter((q) => {
      const matchSearch =
        !testSearch.trim() ||
        q.title.toLowerCase().includes(testSearch.toLowerCase()) ||
        q.subject.toLowerCase().includes(testSearch.toLowerCase()) ||
        (q.description && q.description.toLowerCase().includes(testSearch.toLowerCase()));
      const matchClass =
        testFilterClass === 'all' || q.classId === testFilterClass;
      return matchSearch && matchClass;
    });
  }, [quizzes, testSearch, testFilterClass]);

  const settingsTabBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(profileOnly ? 'settings' : (initialTab || 'upload'));
    }
  }, [initialTab, profileOnly, isOpen]);

  useEffect(() => {
    if (isOpen && tab === 'settings' && settingsTabBtnRef.current) {
      settingsTabBtnRef.current.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [isOpen, tab]);

  // Student Accounts state
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [studentsLoading, setStudentsLoading] = useState<boolean>(false);
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [studentFilterClass, setStudentFilterClass] = useState<string>('all');
  const [studentActionNotice, setStudentActionNotice] = useState<string | null>(null);
  const [studentActionError, setStudentActionError] = useState<string | null>(null);
  const [isManualAddOpen, setIsManualAddOpen] = useState<boolean>(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // New Student creation state
  const [newStudentRollNo, setNewStudentRollNo] = useState<string>('');
  const [newStudentSection, setNewStudentSection] = useState<string>('');
  const [newStudentId, setNewStudentId] = useState<string>('');
  const [newStudentName, setNewStudentName] = useState<string>('');
  const [newStudentClass, setNewStudentClass] = useState<string>(classes[0]?.id || 'grade-9');
  const [newStudentPassword, setNewStudentPassword] = useState<string>('password');

  // Edit Student state
  const [editingStudent, setEditingStudent] = useState<StudentUser | null>(null);
  const [editStudentRollNo, setEditStudentRollNo] = useState<string>('');
  const [editStudentSection, setEditStudentSection] = useState<string>('');
  const [editStudentName, setEditStudentName] = useState<string>('');
  const [editStudentId, setEditStudentId] = useState<string>('');
  const [editStudentClass, setEditStudentClass] = useState<string>('');
  const [editStudentPassword, setEditStudentPassword] = useState<string>('');

  // Password Reset Modal State
  const [resetModalStudent, setResetModalStudent] = useState<StudentUser | null>(null);
  const [customResetPassword, setCustomResetPassword] = useState<string>('password');

  // Delete Student Modal State
  const [deleteModalStudent, setDeleteModalStudent] = useState<StudentUser | null>(null);

  // Print Student ID Pass Modal State
  const [isIdPassModalOpen, setIsIdPassModalOpen] = useState<boolean>(false);
  const [idPassModalStudent, setIdPassModalStudent] = useState<StudentUser | null>(null);

  const loadStudents = async () => {
    setStudentsLoading(true);
    try {
      const data = await fetchStudents();
      setStudents(data);
    } catch (err) {
      console.error('Error fetching students:', err);
    } finally {
      setStudentsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && (!profileOnly || tab === 'students')) {
      loadStudents();
    }
  }, [isOpen, profileOnly, tab]);

  const filteredStudentsList = useMemo(() => {
    return students
      .filter((s) => {
        if (studentFilterClass !== 'all' && s.classId !== studentFilterClass) return false;
        if (studentSearch.trim()) {
          const q = studentSearch.toLowerCase();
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
  }, [students, studentFilterClass, studentSearch]);

  const allStudentPasswordsRevealed =
    filteredStudentsList.length > 0 && filteredStudentsList.every((s) => !!visiblePasswords[s.id]);

  const toggleAllStudentPasswords = () => {
    if (allStudentPasswordsRevealed) {
      setVisiblePasswords({});
    } else {
      const next: Record<string, boolean> = {};
      students.forEach((s) => {
        next[s.id] = true;
      });
      setVisiblePasswords(next);
    }
  };

  const togglePasswordVisibility = (id: string) => {
    setVisiblePasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyToClipboard = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveRoll = newStudentRollNo.trim()
      ? formatRollWithSection(newStudentRollNo.trim(), newStudentSection)
      : '';
    const effectiveId = newStudentId.trim() || (effectiveRoll ? `STD-${effectiveRoll}` : '');
    if (!effectiveId || !newStudentName.trim() || !newStudentPassword.trim()) {
      setStudentActionError('Please fill in Roll No / Student ID, Name, and Password.');
      return;
    }

    if (effectiveId.toLowerCase() === newStudentName.trim().toLowerCase()) {
      setStudentActionError('Student ID and Full Name must be different.');
      return;
    }

    try {
      await registerStudent({
        studentId: effectiveId,
        rollNo: effectiveRoll,
        section: newStudentSection,
        name: newStudentName.trim(),
        classId: newStudentClass,
        password: newStudentPassword.trim(),
      });
      setNewStudentRollNo('');
      setNewStudentId('');
      setNewStudentName('');
      setNewStudentPassword('password');
      setIsManualAddOpen(false);
      setStudentActionError(null);
      setStudentActionNotice(`Student account "${newStudentName.trim()}" (${effectiveId}) created successfully.`);
      setTimeout(() => setStudentActionNotice(null), 3500);
      loadStudents();
    } catch (err: any) {
      setStudentActionError(err.message || 'Failed to create student account');
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalStudent) return;
    try {
      const targetPwd = customResetPassword.trim() || 'password';
      await resetStudentPassword(resetModalStudent.id, targetPwd);
      setStudentActionError(null);
      setStudentActionNotice(`Password for ${resetModalStudent.name} (${resetModalStudent.studentId}) updated to: ${targetPwd}`);
      setResetModalStudent(null);
      setTimeout(() => setStudentActionNotice(null), 4500);
      loadStudents();
    } catch (err: any) {
      setStudentActionError(err.message || 'Failed to reset password');
    }
  };

  const handleUpdateStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    const cleanId = editStudentId.trim();
    const cleanName = editStudentName.trim();
    if (!cleanId || !cleanName) {
      setStudentActionError('Student ID and Full Name are required.');
      return;
    }

    if (cleanId.toLowerCase() === cleanName.toLowerCase()) {
      setStudentActionError('Student ID and Full Name must be different.');
      return;
    }

    const effectiveRoll = editStudentRollNo.trim()
      ? formatRollWithSection(editStudentRollNo.trim(), editStudentSection)
      : '';

    try {
      const res = await updateStudent(editingStudent.id, {
        studentId: cleanId,
        rollNo: effectiveRoll,
        section: editStudentSection,
        name: cleanName,
        classId: editStudentClass,
        password: editStudentPassword.trim() || undefined,
      });
      if (res?.student) {
        setStudents((prev) =>
          prev.map((s) => (s.id === editingStudent.id ? { ...s, ...res.student } : s))
        );
      }
      setEditingStudent(null);
      setEditStudentPassword('');
      setEditStudentRollNo('');
      setStudentActionError(null);
      setStudentActionNotice(`Student "${cleanName}" (${cleanId}) updated successfully.`);
      setTimeout(() => setStudentActionNotice(null), 3500);
      loadStudents();
    } catch (err: any) {
      setStudentActionError(err.message || 'Failed to update student');
    }
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deleteModalStudent) return;
    try {
      await deleteStudent(deleteModalStudent.id);
      setStudentActionError(null);
      setStudentActionNotice(`Student "${deleteModalStudent.name}" (${deleteModalStudent.studentId}), login credentials, attempts, and answers wiped completely.`);
      setDeleteModalStudent(null);
      setTimeout(() => setStudentActionNotice(null), 4500);
      loadStudents();
    } catch (err: any) {
      setStudentActionError(err.message || 'Failed to delete student');
    }
  };

  const validSubjects = useMemo(
    () => subjects.filter((s) => s.id !== 'all' && s.name.toLowerCase() !== 'all subjects'),
    [subjects]
  );

  // Upload Form states
  const [title, setTitle] = useState(editingFile?.title || '');
  const [description, setDescription] = useState(editingFile?.description || '');
  const [classId, setClassId] = useState(editingFile?.classId || defaultClassId || classes[0]?.id || 'all');
  const [subject, setSubject] = useState(editingFile?.subject || validSubjects[0]?.name || '');
  const [uploadType, setUploadType] = useState<'file' | 'note' | 'link'>('file');
  const [uploaderName, setUploaderName] = useState(editingFile?.uploaderName || adminName || 'Sudeep Shrestha');
  const [isPinned, setIsPinned] = useState(editingFile?.isPinned || false);
  const [isLocked, setIsLocked] = useState(editingFile?.isLocked || false);
  const [filePassword, setFilePassword] = useState(editingFile?.filePassword || '');
  const [externalUrl, setExternalUrl] = useState(editingFile?.externalUrl || '');
  const [noteText, setNoteText] = useState(editingFile?.fileDataUrl || '');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSavingUpload, setIsSavingUpload] = useState<boolean>(false);

  // Auto-generate 4-digit PIN for file
  const generateRandomPin = () => {
    const pin = Math.floor(1000 + Math.random() * 9000).toString();
    setFilePassword(pin);
    setIsLocked(true);
  };

  useEffect(() => {
    setUploadError(null);
    if (editingFile) {
      setTitle(editingFile.title);
      setDescription(editingFile.description);
      setClassId(editingFile.classId);
      setSubject(editingFile.subject);
      setUploaderName(editingFile.uploaderName || adminName || 'Sudeep Shrestha');
      setIsPinned(editingFile.isPinned || false);
      setIsLocked(editingFile.isLocked || false);
      setFilePassword(editingFile.filePassword || '');
      setExternalUrl(editingFile.externalUrl || '');
      setNoteText(editingFile.fileDataUrl || '');
      if (editingFile.fileType === 'note') setUploadType('note');
      else if (editingFile.fileType === 'link') setUploadType('link');
      else setUploadType('file');
    } else {
      setTitle('');
      setDescription('');
      const resolvedClass =
        defaultClassId && defaultClassId !== 'all' && classes.some((c) => c.id === defaultClassId)
          ? defaultClassId
          : classes[0]?.id || 'all';
      setClassId(resolvedClass);

      const matchedSub =
        defaultSubject && defaultSubject !== 'all' && defaultSubject.toLowerCase() !== 'all subjects'
          ? validSubjects.find(
              (s) =>
                s.id.toLowerCase() === defaultSubject.toLowerCase() ||
                s.name.toLowerCase() === defaultSubject.toLowerCase()
            )
          : undefined;
      setSubject(matchedSub?.name || validSubjects[0]?.name || '');
      setUploadType('file');
      setUploaderName(adminName || 'Sudeep Shrestha');
      setIsPinned(false);
      setIsLocked(false);
      setFilePassword('');
      setExternalUrl('');
      setNoteText('');
      setSelectedFile(null);
    }
  }, [editingFile, isOpen, adminName, defaultClassId, defaultSubject]);

  // Keep selected subject synchronized with validSubjects (never leave it stuck on 'All Subjects' or empty)
  useEffect(() => {
    if (!isOpen || editingFile) return;
    if (validSubjects.length === 0) {
      if (subject !== '') setSubject('');
      return;
    }
    const isCurrentValid = validSubjects.some((s) => s.name === subject || s.id === subject);
    if (!subject || subject.toLowerCase() === 'all' || subject.toLowerCase() === 'all subjects' || !isCurrentValid) {
      setSubject(validSubjects[0].name);
    }
  }, [isOpen, editingFile, validSubjects, subject]);

  // Selected binary file state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Class creation state
  const [newClassName, setNewClassName] = useState('');
  const [newClassSectionCount, setNewClassSectionCount] = useState<number>(0);
  const [newClassDesc, setNewClassDesc] = useState('');
  const [newClassPassword, setNewClassPassword] = useState('1234');

  // Editing Class Passcode & Sections inline
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editClassPasswordInput, setEditClassPasswordInput] = useState('');
  const [editClassSectionCount, setEditClassSectionCount] = useState<number>(0);

  // Subject creation state
  const [newSubjectName, setNewSubjectName] = useState('');

  // Admin Profile & Credentials update state
  const [adminDisplayName, setAdminDisplayName] = useState(adminName || 'Sudeep Shrestha');
  const [newAdminDisplayName, setNewAdminDisplayName] = useState(adminName || 'Sudeep Shrestha');
  const [adminUsername, setAdminUsername] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [credMessage, setCredMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [isUpdatingCreds, setIsUpdatingCreds] = useState(false);

  // Global Institution / School Name state (synced across all printouts)
  const [institutionNameState, setInstitutionNameState] = useState<string>(
    () => institutionName || getCachedInstitutionName()
  );
  const [institutionInput, setInstitutionInput] = useState<string>(
    () => institutionName || getCachedInstitutionName()
  );
  const [isEditingInstitution, setIsEditingInstitution] = useState(false);
  const [isSavingInstitution, setIsSavingInstitution] = useState(false);
  const [institutionMessage, setInstitutionMessage] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (institutionName) {
      setInstitutionNameState(institutionName);
      if (!isEditingInstitution) setInstitutionInput(institutionName);
    }
  }, [institutionName, isEditingInstitution]);

  useEffect(() => {
    if (isOpen && tab === 'settings') {
      fetchAdminCredentials()
        .then((data) => {
          const resolvedName = data.name || 'Sudeep Shrestha';
          setAdminDisplayName(resolvedName);
          setNewAdminDisplayName(resolvedName);
          setAdminUsername(data.username || '');
          setNewAdminUsername(data.username || '');
          if (data.institutionName) {
            setInstitutionNameState(data.institutionName);
            setInstitutionInput(data.institutionName);
          }
        })
        .catch(() => {
          fetchInstitutionName()
            .then((inst) => {
              setInstitutionNameState(inst);
              setInstitutionInput(inst);
            })
            .catch(() => {});
        });
      setCredMessage(null);
      setInstitutionMessage(null);
      setIsEditingInstitution(false);
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  // Infer fileType from standard file extension
  const getFileTypeFromExtension = (filename: string): FileType => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return 'pdf';
    if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext)) return 'doc';
    if (['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp'].includes(ext)) return 'image';
    if (['mp4', 'webm', 'mkv', 'avi', 'mov'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'ogg'].includes(ext)) return 'audio';
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'archive';
    return 'other';
  };

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const readFileAsText = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string || '');
      reader.onerror = () => resolve('');
      reader.readAsText(file);
    });
  };

  const handleFileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    if (!title.trim()) {
      setUploadError('Please enter a file or notice title.');
      return;
    }

    const resolvedSubject =
      subject && subject.toLowerCase() !== 'all' && subject.toLowerCase() !== 'all subjects'
        ? subject
        : validSubjects[0]?.name || '';

    if (!resolvedSubject) {
      setUploadError('Please add at least one subject in the Subjects tab before publishing materials.');
      return;
    }

    let fileType: FileType = 'other';
    let fileName = '';
    let fileSize = 0;
    let fileBlobId: string | undefined = editingFile?.fileBlobId;
    let fileDataUrl: string | undefined = editingFile?.fileDataUrl;

    if (uploadType === 'file') {
      if (selectedFile) {
        fileName = selectedFile.name;
        fileSize = selectedFile.size;
        fileType = getFileTypeFromExtension(selectedFile.name);
        fileBlobId = `blob_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

        // Save locally to IndexedDB for fast admin preview
        try {
          await saveFileBlob(fileBlobId, selectedFile);
        } catch (err) {
          console.warn('IndexedDB local cache skipped:', err);
        }

        // Convert PDF, image, text, or files < 20MB to dataURL so students on all devices can open/download from PostgreSQL
        const lowerName = selectedFile.name.toLowerCase();
        const isPdfOrImage =
          selectedFile.type.startsWith('image/') ||
          selectedFile.type.includes('pdf') ||
          lowerName.endsWith('.pdf') ||
          /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(lowerName);

        if (isPdfOrImage || selectedFile.size < 20000000) {
          try {
            if (selectedFile.type.startsWith('text/') || lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
              fileDataUrl = await readFileAsText(selectedFile);
            } else {
              fileDataUrl = await readFileAsDataUrl(selectedFile);
            }
          } catch (err) {
            console.warn('Could not generate dataURL:', err);
          }
        }
      } else if (editingFile) {
        fileName = editingFile.fileName;
        fileSize = editingFile.fileSize || 0;
        fileType = editingFile.fileType;
      } else {
        setUploadError('Please choose a file to upload.');
        return;
      }
    } else if (uploadType === 'note') {
      fileType = 'note';
      fileName = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.txt`;
      fileDataUrl = noteText || description;
      fileSize = new Blob([fileDataUrl]).size;
    } else if (uploadType === 'link') {
      fileType = 'link';
      fileName = title;
      fileSize = 0;
    }

    const newFileItem: FileItem = {
      id: editingFile?.id || `file_${Date.now()}`,
      title: title.trim(),
      description: description.trim(),
      classId,
      subject: resolvedSubject,
      fileType,
      fileName,
      fileSize,
      fileBlobId,
      fileDataUrl,
      externalUrl: uploadType === 'link' ? externalUrl : undefined,
      uploadDate: editingFile?.uploadDate || new Date().toISOString(),
      uploaderName: uploaderName.trim() || adminName || 'Sudeep Shrestha',
      isPinned,
      isLocked,
      filePassword: isLocked ? filePassword.trim() : undefined,
      downloadsCount: editingFile?.downloadsCount || 0,
    };

    setIsSavingUpload(true);
    try {
      await Promise.resolve(onSaveFile(newFileItem));
      onClose();
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to save material to database. Please try again.');
    } finally {
      setIsSavingUpload(false);
    }
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;

    const newClass: ClassItem = {
      id: `class_${Date.now()}`,
      name: newClassName.trim(),
      sectionCount: newClassSectionCount,
      sections: buildSectionLabels(newClassSectionCount),
      description: newClassDesc.trim() || undefined,
      password: newClassPassword.trim() || '1234',
      icon: 'GraduationCap',
      color: 'bg-blue-500/10 text-blue-700 border-blue-200',
    };

    onAddClass(newClass);
    setNewClassName('');
    setNewClassSectionCount(0);
    setNewClassDesc('');
    setNewClassPassword('1234');
  };

  const handleSaveClassPassword = (cls: ClassItem) => {
    if (!editClassPasswordInput.trim()) return;
    onUpdateClass({
      ...cls,
      section: undefined,
      sectionCount: editClassSectionCount,
      sections: buildSectionLabels(editClassSectionCount),
      password: editClassPasswordInput.trim(),
    });
    setEditingClassId(null);
    setEditClassPasswordInput('');
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;

    const newSub: SubjectCategory = {
      id: newSubjectName.trim(),
      name: newSubjectName.trim(),
      color: 'bg-indigo-100 text-indigo-700',
    };

    onAddSubject(newSub);
    setNewSubjectName('');
  };

  const handleChangeCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredMessage(null);

    if (!currentPasswordInput) {
      setCredMessage({ text: 'Please enter your current admin password.', ok: false });
      return;
    }

    const cleanNewName = newAdminDisplayName.trim();
    if (cleanNewName.length < 2 || cleanNewName.length > 80) {
      setCredMessage({ text: 'Admin name must be between 2 and 80 characters.', ok: false });
      return;
    }

    const cleanNewUser = newAdminUsername.trim();
    if (cleanNewUser.length < 3 || cleanNewUser.length > 50) {
      setCredMessage({ text: 'Admin username must be between 3 and 50 characters.', ok: false });
      return;
    }

    if (newPasswordInput) {
      const policy = validateAdminPasswordFormat(newPasswordInput);
      if (!policy.valid) {
        setCredMessage({ text: policy.error || 'Password does not meet security rules.', ok: false });
        return;
      }
      if (newPasswordInput !== confirmPasswordInput) {
        setCredMessage({ text: 'New password and confirmation do not match.', ok: false });
        return;
      }
    }

    setIsUpdatingCreds(true);
    try {
      const updated = await updateAdminCredentials({
        currentPassword: currentPasswordInput,
        newName: cleanNewName,
        newUsername: cleanNewUser,
        newPassword: newPasswordInput || undefined,
      });
      const resolvedName = updated.name || cleanNewName;
      setAdminDisplayName(resolvedName);
      setNewAdminDisplayName(resolvedName);
      setAdminUsername(updated.username);
      setNewAdminUsername(updated.username);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      if (onAdminProfileUpdated) {
        onAdminProfileUpdated(resolvedName, updated.username);
      }
      setCredMessage({ text: 'My Profile updated successfully!', ok: true });
    } catch (err: any) {
      setCredMessage({ text: err?.message || 'Failed to update profile.', ok: false });
    } finally {
      setIsUpdatingCreds(false);
    }
  };

  const handleSaveInstitution = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setInstitutionMessage(null);
    const trimmed = institutionInput.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      setInstitutionMessage({
        text: 'School / Institution name must be between 2 and 100 characters.',
        ok: false,
      });
      return;
    }

    setIsSavingInstitution(true);
    try {
      const saved = await updateInstitutionName(trimmed);
      setInstitutionNameState(saved);
      setInstitutionInput(saved);
      setIsEditingInstitution(false);
      onInstitutionNameUpdated?.(saved);
      setInstitutionMessage({
        text: 'Saved! All ID cards, question papers, answer sheets, and reports now use this name.',
        ok: true,
      });
    } catch (err: any) {
      setInstitutionMessage({
        text: err?.message || 'Failed to update institution name.',
        ok: false,
      });
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const isFocusedMaterialMode = !profileOnly && (Boolean(editingFile) || initialTab === 'upload');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 xs:p-2 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`bg-[var(--surface)] border border-[var(--border)] rounded-3xl shadow-2xl w-full ${
          profileOnly || isFocusedMaterialMode ? 'max-w-2xl' : 'max-w-4xl'
        } max-h-[94vh] sm:max-h-[90vh] flex flex-col overflow-hidden text-[var(--ink)] transition-all duration-200`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3.5 border-b border-[var(--border)] bg-[var(--surface-higher)]/70 shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center shrink-0">
                {profileOnly ? <User className="w-5 h-5" /> : <Upload className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-sm sm:text-base text-[var(--ink)] leading-tight truncate">
                  {profileOnly ? 'My Profile' : editingFile ? 'Edit Class Material' : isFocusedMaterialMode ? 'Upload Class Material' : 'Teacher Admin Portal'}
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--ink-muted)] truncate">
                  {profileOnly
                    ? 'Manage your administrator name, username, and login password'
                    : editingFile
                    ? 'Update study material details, target class, and file attachment'
                    : isFocusedMaterialMode
                    ? 'Publish notes, files, or web links to a classroom'
                    : 'Upload files, manage class materials, and organize content'}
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

          {/* Clean Segmented Button Bar (Hidden in focused My Profile or Upload/Edit Material dialog) */}
          {!profileOnly && !isFocusedMaterialMode && (
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 p-1 rounded-full bg-[var(--input-bg)] w-full sm:w-fit">
              <button
                type="button"
                onClick={() => setTab('upload')}
                id="tab-upload"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === 'upload'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Material</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('classes')}
                id="tab-classes"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === 'classes'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <School className="w-3.5 h-3.5" />
                <span>Classes</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  tab === 'classes' ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}>
                  {classes.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('subjects')}
                id="tab-subjects"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === 'subjects'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Subjects</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  tab === 'subjects' ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}>
                  {subjects.filter(s => s.id !== 'all').length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('students')}
                id="tab-students"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === 'students'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Students</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  tab === 'students' ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}>
                  {students.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('tests')}
                id="tab-tests"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === 'tests'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <FileQuestion className="w-3.5 h-3.5" />
                <span>Tests &amp; Quizzes</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  tab === 'tests' ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}>
                  {quizzes.length}
                </span>
              </button>

              <button
                ref={settingsTabBtnRef}
                type="button"
                onClick={() => setTab('settings')}
                id="tab-settings"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === 'settings'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>My Profile</span>
              </button>
            </div>
          )}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-3.5 xs:p-4 sm:p-6 space-y-4 sm:space-y-5 bg-[var(--bg)]">
          {tab === 'upload' && (
            <form onSubmit={handleFileSubmit} className="space-y-4">
              {/* Material Format Selector */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-2">
                  Material Format
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setUploadType('file')}
                    id="type-file-btn"
                    className={`p-3 rounded-full border flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer ${
                      uploadType === 'file'
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-bold shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)]'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>Upload File</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUploadType('note')}
                    id="type-note-btn"
                    className={`p-3 rounded-full border flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer ${
                      uploadType === 'note'
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-bold shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)]'
                    }`}
                  >
                    <StickyNote className="w-4 h-4" />
                    <span>Write Note / Notice</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUploadType('link')}
                    id="type-link-btn"
                    className={`p-3 rounded-full border flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer ${
                      uploadType === 'link'
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-bold shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)]'
                    }`}
                  >
                    <LinkIcon className="w-4 h-4" />
                    <span>Web / Drive Link</span>
                  </button>
                </div>
              </div>

              {/* Title & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Title / Subject Headline <span className="text-amber-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Chapter 4 Practice Exam & Homework Solutions"
                    id="upload-title-input"
                    className="w-full px-4 py-2.5 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Target Class <span className="text-amber-500">*</span>
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    id="upload-class-select"
                    className="w-full px-4 py-2.5 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] text-xs sm:text-sm font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] cursor-pointer"
                  >
                    <option value="all">📢 All Classes (Global Notice)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Subject / Category <span className="text-amber-500">*</span>
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    id="upload-subject-select"
                    className="w-full px-4 py-2.5 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] text-xs sm:text-sm font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] cursor-pointer"
                  >
                    {validSubjects.length === 0 ? (
                      <option value="" disabled>
                        No subjects added yet (add one in Subjects tab)
                      </option>
                    ) : (
                      validSubjects.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))
                    )}
                    {editingFile &&
                      editingFile.subject &&
                      editingFile.subject.toLowerCase() !== 'all' &&
                      editingFile.subject.toLowerCase() !== 'all subjects' &&
                      !validSubjects.some((s) => s.name === editingFile.subject || s.id === editingFile.subject) && (
                        <option value={editingFile.subject}>{editingFile.subject}</option>
                      )}
                  </select>
                </div>
              </div>

              {/* Specific Input for Format */}
              {uploadType === 'file' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Choose File to Upload
                  </label>
                  <div className="border-2 border-dashed border-[var(--border)] rounded-3xl p-4 sm:p-5 text-center bg-[var(--surface)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-higher)]/60 transition shadow-2xs overflow-hidden">
                    <input
                      type="file"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setSelectedFile(e.target.files[0]);
                        }
                      }}
                      id="binary-file-input"
                      className="hidden"
                    />
                    <label
                      htmlFor="binary-file-input"
                      className="cursor-pointer flex flex-col items-center justify-center gap-2 min-w-0 max-w-full"
                    >
                      <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-xs sm:text-sm font-semibold text-[var(--ink)] break-all max-w-full">
                        {selectedFile
                          ? `Selected: ${selectedFile.name} (${(selectedFile.size / 1024 / 1024).toFixed(2)} MB)`
                          : 'Click here or drag file to attach'}
                      </span>
                      <span className="text-[11px] text-[var(--ink-muted)] break-words">
                        Supports PDF, DOCX, XLSX, PPTX, PNG, JPG, MP4, ZIP, TXT
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {uploadType === 'note' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Note / Announcement Content
                  </label>
                  <textarea
                    rows={4}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Type the full homework, notice, or study guide text here..."
                    id="note-text-textarea"
                    className="w-full px-4 py-3 rounded-2xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                  />
                </div>
              )}

              {uploadType === 'link' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Resource Link URL (Google Drive, YouTube, School Portal) <span className="text-amber-500">*</span>
                  </label>
                  <input
                    type="url"
                    required
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    id="external-link-input"
                    className="w-full px-4 py-2.5 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                  />
                </div>
              )}

              {/* Additional description */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Brief Description / Instructions
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Instructions for students regarding this download..."
                  id="upload-desc-textarea"
                  className="w-full px-4 py-2.5 rounded-2xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
                />
              </div>

              {/* Uploader & Pin toggle */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                    Uploaded By
                  </label>
                  <input
                    type="text"
                    value={uploaderName}
                    onChange={(e) => setUploaderName(e.target.value)}
                    placeholder="e.g. Prof. Smith"
                    className="w-full sm:w-64 px-4 py-2 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] text-xs font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer bg-[var(--surface)] p-2.5 px-4 rounded-full border border-[var(--border)] self-start sm:self-auto shadow-2xs">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    id="pin-checkbox"
                    className="w-4 h-4 text-amber-500 border-[var(--border)] rounded focus:ring-amber-500"
                  />
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    <Pin className="w-3.5 h-3.5 text-amber-500" />
                    <span>Pin to top of class board</span>
                  </div>
                </label>
              </div>

              {/* File Passcode Lock Protection Option */}
              <div className="p-4 sm:p-5 rounded-3xl border border-amber-500/30 bg-amber-500/10 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isLocked}
                      onChange={(e) => {
                        setIsLocked(e.target.checked);
                        if (e.target.checked && !filePassword) {
                          generateRandomPin();
                        }
                      }}
                      id="file-lock-checkbox"
                      className="w-4 h-4 text-amber-500 border-amber-500/30 rounded focus:ring-amber-500"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                      <Lock className="w-4 h-4" />
                      <span>Lock file with 4-Digit Passcode</span>
                    </div>
                  </label>

                  {isLocked && (
                    <button
                      type="button"
                      onClick={generateRandomPin}
                      id="generate-pin-btn"
                      className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/20 hover:bg-amber-500/30 px-3.5 py-1.5 rounded-full border border-amber-500/30 transition cursor-pointer self-start sm:self-auto"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Generate 4-Digit PIN</span>
                    </button>
                  )}
                </div>

                {isLocked && (
                  <div className="pt-2 border-t border-amber-500/25 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <div className="w-full sm:w-64">
                      <label className="block text-[11px] font-bold text-amber-600 dark:text-amber-400 mb-1">
                        4-Digit Passcode to Unlock File *
                      </label>
                      <input
                        type="text"
                        maxLength={8}
                        required={isLocked}
                        value={filePassword}
                        onChange={(e) => setFilePassword(e.target.value)}
                        placeholder="e.g. 8421"
                        id="file-password-input"
                        className="w-full px-4 py-2 rounded-full border border-amber-500/40 bg-[var(--surface)] text-sm font-mono font-bold text-[var(--ink)] tracking-wider focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <p className="text-[11px] text-amber-600/80 dark:text-amber-400/80 italic shrink-1 pt-1 sm:pt-4">
                      Students will need to enter this exact 4-digit PIN to open or download this file.
                    </p>
                  </div>
                )}
              </div>

              {uploadError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-500 dark:text-rose-300 flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-3 border-t border-[var(--border)] flex flex-col-reverse xs:flex-row justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingUpload}
                  onClick={onClose}
                  className="btn btn-secondary w-full xs:w-auto px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingUpload}
                  id="submit-material-btn"
                  className="btn btn-primary w-full xs:w-auto justify-center px-6 py-2 rounded-full text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-60"
                >
                  {isSavingUpload ? 'Publishing...' : editingFile ? 'Save Changes' : 'Publish to Board'}
                </button>
              </div>
            </form>
          )}

          {/* Manage Classes Tab */}
          {tab === 'classes' && (
            <div className="space-y-6 font-sans">
              {onTogglePasscodeLockout && (
                <div className="bg-[var(--surface-higher)]/70 p-4 rounded-3xl border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="font-bold text-xs sm:text-sm text-[var(--ink)]">
                        Passcode Lockout Timer (Class &amp; Student ID)
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                      {passcodeLockoutEnabled
                        ? 'ON: 5 wrong passcodes lock that device for 2 minutes. Changes apply live without refresh.'
                        : 'OFF: No countdown lockout timer on Class or Student ID passcodes. Updates live without refresh.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onTogglePasscodeLockout}
                    className={`px-4 py-2 text-xs rounded-full flex items-center justify-center gap-2 shrink-0 cursor-pointer font-bold border transition ${
                      passcodeLockoutEnabled
                        ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                    }`}
                    title={passcodeLockoutEnabled ? 'Turn OFF passcode lockout timer live' : 'Turn ON passcode lockout timer live'}
                  >
                    {passcodeLockoutEnabled ? (
                      <ToggleRight className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <ToggleLeft className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                    <span>Passcode Timer: {passcodeLockoutEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              )}

              {/* Add New Class Form */}
              <form onSubmit={handleCreateClass} className="bg-[var(--surface-higher)]/70 p-4 sm:p-5 rounded-3xl border border-[var(--border)] space-y-3">
                <h3 className="font-bold text-xs text-[var(--ink)] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[var(--accent)]" /> Add New Class Grade
                </h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                      Class Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Grade 10"
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                      className="input text-xs w-full py-1.5 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                      Student Class Passcode *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Passcode for students..."
                      value={newClassPassword}
                      onChange={(e) => setNewClassPassword(e.target.value)}
                      className="input text-xs w-full py-1.5 font-mono font-bold text-[var(--accent)]"
                    />
                  </div>
                </div>

                {/* Systematic Sections Configuration */}
                <div className="p-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold text-[var(--ink)]">
                        Sections in this Class
                      </span>
                      <p className="text-[10px] text-[var(--ink-muted)]">
                        Used only for Student IDs &amp; test filtering (never needed for class login)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNewClassSectionCount((c) => Math.max(0, c - 1))}
                        disabled={newClassSectionCount <= 0}
                        className="w-7 h-7 rounded-full border border-[var(--border)] bg-[var(--input-bg)] text-xs font-bold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                        aria-label="Decrease sections"
                      >
                        -
                      </button>
                      <span className="min-w-[60px] text-center text-xs font-bold font-mono text-[var(--ink)]">
                        {newClassSectionCount === 0 ? 'None' : `${newClassSectionCount} Sec${newClassSectionCount > 1 ? 's' : ''}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setNewClassSectionCount((c) => Math.min(MAX_CLASS_SECTIONS, c + 1))}
                        disabled={newClassSectionCount >= MAX_CLASS_SECTIONS}
                        className="w-7 h-7 rounded-full border border-[var(--border)] bg-[var(--input-bg)] text-xs font-bold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                        aria-label="Increase sections"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { count: 0, label: 'None (0)' },
                      { count: 2, label: '2 (A–B)' },
                      { count: 3, label: '3 (A–C)' },
                      { count: 4, label: '4 (A–D)' },
                    ].map((preset) => (
                      <button
                        key={preset.count}
                        type="button"
                        onClick={() => setNewClassSectionCount(preset.count)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                          newClassSectionCount === preset.count
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'bg-[var(--input-bg)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    {newClassSectionCount > 0 && (
                      <div className="flex flex-wrap items-center gap-1 ml-auto">
                        {buildSectionLabels(newClassSectionCount).map((sec) => (
                          <span
                            key={sec}
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25"
                          >
                            Sec {sec}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                    Description / Room Notes
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Room 204 • Physics & Higher Math Class"
                    value={newClassDesc}
                    onChange={(e) => setNewClassDesc(e.target.value)}
                    className="input text-xs w-full py-1.5"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="btn btn-primary px-5 py-2 text-xs font-bold transition cursor-pointer"
                  >
                    Create Class
                  </button>
                </div>
              </form>

              {/* Existing Classes List */}
              <div className="space-y-3">
                <h3 className="font-bold text-xs text-[var(--ink)] flex items-center gap-2">
                  <School className="w-4 h-4 text-[var(--accent)]" /> Current Active Classes ({classes.length})
                </h3>

                <div className="space-y-2.5">
                  {classes.map((cls) => {
                    const clsSections = getClassSections(cls);
                    return (
                    <div
                      key={cls.id}
                      className="p-4 border border-[var(--border)] bg-[var(--surface-higher)]/70 rounded-2xl flex flex-col gap-3 hover:border-[var(--accent)]/35 transition"
                    >
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 w-full">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 flex items-center justify-center font-bold text-xs shrink-0">
                            <GraduationCap className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-xs sm:text-sm text-[var(--ink)] flex flex-wrap items-center gap-2">
                              <span>{cls.name}</span>
                              {clsSections.length > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--input-bg)] text-[var(--ink-muted)]">
                                  {clsSections.length === 1
                                    ? `Section ${clsSections[0]}`
                                    : `Sections ${clsSections[0]}–${clsSections[clsSections.length - 1]}`}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                              {cls.description || 'Class board resource section'}
                            </p>
                          </div>
                        </div>

                        {/* Class Passcode & Delete controls */}
                        <div className="flex items-center gap-2 self-end sm:self-auto w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border)]">
                          {editingClassId !== cls.id && (
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--input-bg)] text-xs">
                                <Lock className="w-3 h-3 text-amber-500" />
                                <span className="font-mono font-bold text-[var(--ink)]">
                                  {visiblePasswords[cls.id] ? (cls.password || '1234') : '••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordVisibility(cls.id)}
                                  className="text-[var(--ink-muted)] hover:text-[var(--ink)] ml-1 transition cursor-pointer"
                                  title="Show/Hide Passcode"
                                >
                                  {visiblePasswords[cls.id] ? (
                                    <EyeOff className="w-3 h-3" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingClassId(cls.id);
                                  setEditClassPasswordInput(cls.password || '');
                                  setEditClassSectionCount(
                                    typeof cls.sectionCount === 'number'
                                      ? cls.sectionCount
                                      : getClassSections(cls).length
                                  );
                                }}
                                className="p-2 text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] rounded-full transition cursor-pointer text-xs"
                                title="Edit Class Passcode & Sections"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteClass(cls.id);
                                }}
                                className="p-2 text-[var(--ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 rounded-full transition cursor-pointer text-xs"
                                title="Delete Class"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {editingClassId === cls.id && (
                        <div className="p-3 rounded-2xl bg-[var(--surface)] border border-[var(--accent)]/35 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-[var(--ink-muted)]">Passcode:</span>
                              <input
                                type="text"
                                value={editClassPasswordInput}
                                onChange={(e) => setEditClassPasswordInput(e.target.value)}
                                placeholder="Passcode..."
                                className="input text-xs w-28 py-1 font-mono font-bold"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-bold text-[var(--ink-muted)]">Sections:</span>
                              <button
                                type="button"
                                onClick={() => setEditClassSectionCount((c) => Math.max(0, c - 1))}
                                disabled={editClassSectionCount <= 0}
                                className="w-7 h-7 rounded-full border border-[var(--border)] bg-[var(--input-bg)] text-xs font-bold text-[var(--ink)] disabled:opacity-40 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="min-w-[54px] text-center text-xs font-bold font-mono text-[var(--ink)]">
                                {editClassSectionCount === 0 ? 'None' : `${editClassSectionCount} Sec${editClassSectionCount > 1 ? 's' : ''}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditClassSectionCount((c) => Math.min(MAX_CLASS_SECTIONS, c + 1))}
                                disabled={editClassSectionCount >= MAX_CLASS_SECTIONS}
                                className="w-7 h-7 rounded-full border border-[var(--border)] bg-[var(--input-bg)] text-xs font-bold text-[var(--ink)] disabled:opacity-40 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                { count: 0, label: 'None (0)' },
                                { count: 2, label: '2 (A–B)' },
                                { count: 3, label: '3 (A–C)' },
                                { count: 4, label: '4 (A–D)' },
                              ].map((preset) => (
                                <button
                                  key={preset.count}
                                  type="button"
                                  onClick={() => setEditClassSectionCount(preset.count)}
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                    editClassSectionCount === preset.count
                                      ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                                      : 'bg-[var(--input-bg)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5 ml-auto">
                              <button
                                type="button"
                                onClick={() => handleSaveClassPassword(cls)}
                                className="btn btn-primary px-3.5 py-1.5 text-xs font-bold transition cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingClassId(null)}
                                className="btn btn-secondary px-3 py-1.5 text-xs transition cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Manage Subjects Tab */}
          {tab === 'subjects' && (
            <div className="space-y-6">
              {/* Add Subject Form */}
              <div className="bg-[var(--surface-higher)]/70 p-4 sm:p-5 border border-[var(--border)] rounded-3xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div>
                    <h3 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[var(--accent)]" /> Add New Subject Category
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Create subjects for assignments, syllabus topics, and class quizzes
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const standards = [
                        'Mathematics', 'Science & Technology', 'English', 'Nepali',
                        'Social Studies', 'Computer Science', 'Accountancy', 'Economics',
                        'Health & Physical Education', 'Optional Mathematics'
                      ];
                      for (const sName of standards) {
                        if (!subjects.some(s => s.name.toLowerCase() === sName.toLowerCase())) {
                          await onAddSubject({
                            id: sName,
                            name: sName,
                            color: 'bg-blue-100 text-blue-700',
                          });
                        }
                      }
                    }}
                    className="px-3.5 py-2 rounded-full text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Load Standard Nepali Subjects</span>
                  </button>
                </div>

                <form onSubmit={handleCreateSubject} className="flex flex-col sm:flex-row items-center gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Subject Name (e.g. Mathematics, Science, Social Studies)"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    className="flex-1 input text-xs font-medium py-2.5 w-full"
                  />
                  <button
                    type="submit"
                    className="btn btn-primary px-5 py-2.5 text-xs font-bold transition cursor-pointer shrink-0 w-full sm:w-auto"
                  >
                    Add Subject
                  </button>
                </form>
              </div>

              {/* Subjects List */}
              <div className="bg-[var(--surface-higher)]/70 p-4 sm:p-5 border border-[var(--border)] rounded-3xl space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                  <h3 className="font-bold text-sm text-[var(--ink)]">
                    Current Subject Categories ({subjects.filter(s => s.id !== 'all').length})
                  </h3>
                  <span className="text-xs text-[var(--ink-muted)]">Saved in Database</span>
                </div>

                {subjects.filter(s => s.id !== 'all').length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-4 text-center">
                    No subjects registered yet. Add one above or click "+ Load Standard Nepali Subjects".
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                    {subjects
                      .filter((s) => s.id !== 'all')
                      .map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between p-3 border border-[var(--border)] bg-[var(--surface)] rounded-2xl shadow-2xs hover:border-[var(--accent)]/40 transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] shrink-0" />
                            <span className="font-bold text-xs text-[var(--ink)] truncate">
                              {sub.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteSubject(sub.id)}
                            className="p-1.5 text-[var(--ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 rounded-full transition cursor-pointer shrink-0"
                            title="Delete Subject"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Manage Students & Accounts Tab */}
          {tab === 'students' && (
            <div className="space-y-6">
              {/* Informational Banner */}
              <div className="bg-[var(--surface-higher)]/70 border border-[var(--border)] rounded-3xl p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center font-bold text-sm shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                      <h3 className="font-bold text-sm sm:text-base text-[var(--ink)]">Student Directory &amp; Credentials</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold border border-[var(--accent)]/20 shrink-0">
                        {students.length} Registered
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] max-w-2xl leading-relaxed">
                      Students self-register their own Student ID &amp; Password when taking tests. As an administrator, you have complete visibility over all credentials, can reset passwords, edit student profiles, permanently delete accounts, and inspect or print student answer sheets.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {onTogglePasscodeLockout && (
                      <button
                        type="button"
                        onClick={onTogglePasscodeLockout}
                        className={`px-3.5 py-2 text-xs rounded-full flex items-center gap-1.5 cursor-pointer font-bold border transition ${
                          passcodeLockoutEnabled
                            ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                            : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                        }`}
                        title="Toggle 2-minute passcode lockout timer live for Class & Student ID logins"
                      >
                        {passcodeLockoutEnabled ? (
                          <ToggleRight className="w-4 h-4 text-amber-500 shrink-0" />
                        ) : (
                          <ToggleLeft className="w-4 h-4 text-emerald-500 shrink-0" />
                        )}
                        <span>Passcode Timer: {passcodeLockoutEnabled ? 'ON' : 'OFF'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIdPassModalStudent(null);
                        setIsIdPassModalOpen(true);
                      }}
                      className="btn btn-primary px-4 py-2 rounded-full text-xs flex items-center gap-1.5 transition cursor-pointer"
                      title="Print Official Student ID & Password Examination Passes"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Print Student ID Passes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsManualAddOpen(!isManualAddOpen)}
                      className="btn btn-secondary px-4 py-2 rounded-full text-xs flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>{isManualAddOpen ? 'Hide Manual Form' : 'Register Student Manually'}</span>
                      {isManualAddOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Action Notification Alert */}
              {studentActionNotice && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold animate-in fade-in">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{studentActionNotice}</span>
                </div>
              )}

              {/* Action Error Alert */}
              {studentActionError && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2.5 text-xs text-rose-600 dark:text-rose-400 font-bold animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{studentActionError}</span>
                </div>
              )}

              {/* Collapsible Manual Registration Form */}
              {isManualAddOpen && (
                <form onSubmit={handleAddStudent} className="bg-[var(--surface-higher)]/70 p-4 sm:p-5 border border-[var(--border)] rounded-3xl space-y-4 animate-in fade-in duration-150">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
                    <h4 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[var(--accent)] shrink-0" /> Manual Student Registration (Teacher Override)
                    </h4>
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Note: Students normally create their own account at test start
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--ink)] mb-1.5">
                        Roll No. *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 1 or 15"
                        value={newStudentRollNo}
                        onChange={(e) => {
                          const val = e.target.value;
                          const prevAuto = newStudentRollNo.trim()
                            ? `STD-${formatRollWithSection(newStudentRollNo.trim(), newStudentSection)}`
                            : '';
                          setNewStudentRollNo(val);
                          if (!newStudentId.trim() || newStudentId.trim() === prevAuto) {
                            const nextRoll = formatRollWithSection(val.trim(), newStudentSection);
                            setNewStudentId(nextRoll ? `STD-${nextRoll}` : '');
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-bold text-[var(--ink)] outline-none transition"
                      />
                      <span className="text-[10px] text-[var(--accent)] font-mono mt-1 block px-1">
                        Saved: {formatRollWithSection(newStudentRollNo || '1', newStudentSection)}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--ink)] mb-1.5">
                        Student ID / Code *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. STD-1A or STU101"
                        value={newStudentId}
                        onChange={(e) => setNewStudentId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-mono font-semibold text-[var(--ink)] outline-none transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--ink)] mb-1.5">
                        Student Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Maya Johnson"
                        value={newStudentName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] outline-none transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--ink)] mb-1.5">
                        Class Grade *
                      </label>
                      <select
                        value={newStudentClass}
                        onChange={(e) => {
                          const nextClassId = e.target.value;
                          setNewStudentClass(nextClassId);
                          const allowed = getClassSections(classes.find((c) => c.id === nextClassId));
                          if (newStudentSection && !allowed.includes(newStudentSection.toUpperCase())) {
                            setNewStudentSection('');
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] outline-none transition cursor-pointer"
                      >
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--ink)] mb-1.5">
                        Section (under Class)
                      </label>
                      {(() => {
                        const clsSections = getClassSections(classes.find((c) => c.id === newStudentClass));
                        return (
                          <select
                            value={newStudentSection}
                            disabled={clsSections.length === 0}
                            onChange={(e) => {
                              const nextSec = e.target.value;
                              const prevAuto = newStudentRollNo.trim()
                                ? `STD-${formatRollWithSection(newStudentRollNo.trim(), newStudentSection)}`
                                : '';
                              setNewStudentSection(nextSec);
                              if (!newStudentId.trim() || newStudentId.trim() === prevAuto) {
                                const nextRoll = formatRollWithSection(newStudentRollNo.trim() || '1', nextSec);
                                setNewStudentId(nextRoll ? `STD-${nextRoll}` : '');
                              }
                            }}
                            className="w-full px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] outline-none transition cursor-pointer disabled:opacity-55"
                          >
                            <option value="">
                              {clsSections.length === 0 ? 'No sections configured' : 'Select Section'}
                            </option>
                            {clsSections.map((sec) => (
                              <option key={sec} value={sec}>Section {sec}</option>
                            ))}
                          </select>
                        );
                      })()}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--ink)] mb-1.5">
                        Initial Password *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. password"
                        value={newStudentPassword}
                        onChange={(e) => setNewStudentPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] font-mono outline-none transition"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsManualAddOpen(false)}
                      className="btn btn-secondary px-4 py-2 rounded-full text-xs font-semibold cursor-pointer text-center"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary px-5 py-2 rounded-full text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Student Account</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Student Search & Filters */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="relative w-full sm:w-80 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search by student name, ID, or password..."
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs text-[var(--ink)] outline-none transition"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    value={studentFilterClass}
                    onChange={(e) => setStudentFilterClass(e.target.value)}
                    className="flex-1 sm:flex-none min-w-0 px-3.5 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] outline-none transition cursor-pointer"
                  >
                    <option value="all">All Classes ({students.length})</option>
                    {classes.map((cls) => {
                      const countInClass = students.filter((s) => s.classId === cls.id).length;
                      return (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} ({countInClass})
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={toggleAllStudentPasswords}
                    disabled={filteredStudentsList.length === 0}
                    className={`px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-40 ${
                      allStudentPasswordsRevealed
                        ? 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-higher)] text-[var(--ink)]'
                    }`}
                    title={allStudentPasswordsRevealed ? 'Hide all passwords' : 'Reveal all passwords'}
                  >
                    {allStudentPasswordsRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{allStudentPasswordsRevealed ? 'Hide All Passwords' : 'Reveal All Passwords'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={loadStudents}
                    className="p-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-higher)] text-[var(--ink-muted)] hover:text-[var(--ink)] text-xs transition cursor-pointer shrink-0"
                    title="Reload Student Directory"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Student Accounts Table & Mobile/Tablet Card View */}
              <div className="border border-[var(--border)] rounded-3xl overflow-hidden bg-[var(--surface)]">
                {studentsLoading ? (
                  <div className="p-12 text-center text-xs text-[var(--ink-muted)] space-y-2">
                    <RotateCcw className="w-5 h-5 animate-spin mx-auto text-[var(--accent)]" />
                    <p>Loading student directory...</p>
                  </div>
                ) : (
                  <>
                  {/* Mobile / Portrait Tablet Card View */}
                  <div className="lg:hidden divide-y divide-[var(--border)]">
                    {filteredStudentsList.map((stu) => {
                        const cls = classes.find((c) => c.id === stu.classId);
                        const isEditingThis = editingStudent?.id === stu.id;
                        const isPwdVisible = visiblePasswords[stu.id] || false;
                        const currentPassword = stu.password || '';

                        if (isEditingThis) {
                          return (
                            <div key={stu.id} className="p-4 bg-[var(--accent-soft)]/50 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[var(--accent)]">Editing Student</span>
                              </div>
                              <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold text-[var(--ink-muted)] mb-1">Full Name</label>
                                  <input
                                    type="text"
                                    value={editStudentName}
                                    onChange={(e) => setEditStudentName(e.target.value)}
                                    placeholder="Full Name"
                                    className="w-full px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-semibold text-[var(--ink)] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[var(--ink-muted)] mb-1">Student ID</label>
                                  <input
                                    type="text"
                                    value={editStudentId}
                                    onChange={(e) => setEditStudentId(e.target.value)}
                                    placeholder="Student ID"
                                    className="w-full px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-mono font-bold text-[var(--ink)] outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[var(--ink-muted)] mb-1">Roll No &amp; Section</label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      value={editStudentRollNo}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        const prevAuto = editStudentRollNo.trim()
                                          ? `STD-${formatRollWithSection(editStudentRollNo.trim(), editStudentSection)}`
                                          : '';
                                        setEditStudentRollNo(val);
                                        if (!editStudentId.trim() || editStudentId.trim() === prevAuto) {
                                          const nextRoll = formatRollWithSection(val.trim(), editStudentSection);
                                          setEditStudentId(nextRoll ? `STD-${nextRoll}` : '');
                                        }
                                      }}
                                      placeholder="Roll"
                                      className="flex-1 min-w-0 px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-bold text-[var(--ink)] outline-none"
                                    />
                                    {(() => {
                                      const editSections = getClassSections(classes.find((c) => c.id === editStudentClass));
                                      return (
                                        <select
                                          value={editStudentSection}
                                          onChange={(e) => {
                                            const nextSec = e.target.value;
                                            const prevAuto = editStudentRollNo.trim()
                                              ? `STD-${formatRollWithSection(editStudentRollNo.trim(), editStudentSection)}`
                                              : '';
                                            setEditStudentSection(nextSec);
                                            if (!editStudentId.trim() || editStudentId.trim() === prevAuto) {
                                              const nextRoll = formatRollWithSection(editStudentRollNo.trim() || '1', nextSec);
                                              setEditStudentId(nextRoll ? `STD-${nextRoll}` : '');
                                            }
                                          }}
                                          className="px-2.5 py-2 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-bold text-[var(--ink)] cursor-pointer shrink-0 outline-none"
                                          aria-label="Edit Section"
                                        >
                                          <option value="">
                                            {editSections.length === 0 ? 'None' : 'Select Section'}
                                          </option>
                                          {editSections.map((sec) => (
                                            <option key={sec} value={sec}>Sec {sec}</option>
                                          ))}
                                          {editStudentSection && !editSections.includes(editStudentSection) && (
                                            <option value={editStudentSection}>Sec {editStudentSection}</option>
                                          )}
                                        </select>
                                      );
                                    })()}
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[var(--ink-muted)] mb-1">Class</label>
                                  <select
                                    value={editStudentClass}
                                    onChange={(e) => {
                                      const nextClassId = e.target.value;
                                      setEditStudentClass(nextClassId);
                                      const allowed = getClassSections(classes.find((c) => c.id === nextClassId));
                                      if (editStudentSection && !allowed.includes(editStudentSection.toUpperCase())) {
                                        setEditStudentSection('');
                                      }
                                    }}
                                    className="w-full px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-semibold text-[var(--ink)] outline-none cursor-pointer"
                                  >
                                    {classes.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="xs:col-span-2">
                                  <label className="block text-[10px] font-bold text-[var(--ink-muted)] mb-1">Password</label>
                                  <input
                                    type="text"
                                    value={editStudentPassword}
                                    onChange={(e) => setEditStudentPassword(e.target.value)}
                                    placeholder="New Password (optional)"
                                    className="w-full px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-mono font-semibold text-[var(--ink)] outline-none"
                                  />
                                </div>
                              </div>
                              <div className="flex flex-col-reverse xs:flex-row justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStudent(null);
                                    setEditStudentPassword('');
                                    setEditStudentRollNo('');
                                  }}
                                  className="btn btn-secondary px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={handleUpdateStudentSubmit}
                                  className="btn btn-primary px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer justify-center"
                                >
                                  Save Changes
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div key={stu.id} className="p-4 space-y-2.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-[var(--ink)] truncate">{stu.name}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                                  {stu.rollNo && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 text-[10px] font-bold">
                                      Roll #{stu.rollNo}
                                    </span>
                                  )}
                                  <span className="text-[var(--ink)] font-mono font-bold">{stu.studentId}</span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(stu.studentId, `id-m-${stu.id}`)}
                                    className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                                    title="Copy Student ID"
                                  >
                                    {copiedField === `id-m-${stu.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                </div>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] font-bold text-[var(--accent)] border border-[var(--accent)]/20 text-[10px] shrink-0">
                                {cls ? cls.name : stu.classId}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="inline-flex items-center gap-1.5 bg-[var(--input-bg)] px-3 py-1 rounded-full">
                                <Key className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
                                <span className="font-mono text-xs font-bold text-[var(--ink)]">
                                  {currentPassword ? (isPwdVisible ? currentPassword : '••••••••') : 'Not set'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordVisibility(stu.id)}
                                  className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                                >
                                  {isPwdVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                </button>
                                {currentPassword && (
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(currentPassword, `pwd-m-${stu.id}`)}
                                    className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                                  >
                                    {copiedField === `pwd-m-${stu.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                )}
                              </div>
                              <span className="text-[var(--ink-muted)] text-[10px]">
                                {stu.createdAt ? new Date(stu.createdAt).toLocaleDateString() : 'Active'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {onOpenSubmissions && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenSubmissions(stu.studentId);
                                  }}
                                  className="px-3 py-1.5 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Sheets</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setIdPassModalStudent(stu);
                                  setIsIdPassModalOpen(true);
                                }}
                                className="px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-higher)] text-[var(--ink)] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <CreditCard className="w-3 h-3 text-[var(--accent)]" />
                                <span>ID Pass</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetModalStudent(stu);
                                  setCustomResetPassword('password');
                                }}
                                className="px-3 py-1.5 rounded-full border border-amber-500/25 bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudent(stu);
                                  const sec = resolveStudentSection(stu);
                                  setEditStudentSection(sec);
                                  const rawRoll = (stu.rollNo || '').trim();
                                  setEditStudentRollNo(rawRoll ? (/^\d+[a-zA-Z]+$/.test(rawRoll) ? rawRoll.replace(/[a-zA-Z]+$/, '') : rawRoll) : '');
                                  setEditStudentId(stu.studentId);
                                  setEditStudentName(stu.name);
                                  setEditStudentClass(stu.classId);
                                  setEditStudentPassword(stu.password || '');
                                }}
                                className="p-2 rounded-full text-[var(--ink-muted)] hover:text-[var(--accent)] border border-[var(--border)] bg-[var(--surface-higher)] cursor-pointer ml-auto"
                                title="Edit Student"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteModalStudent(stu)}
                                className="p-2 rounded-full text-rose-500 border border-rose-500/25 bg-rose-500/10 cursor-pointer"
                                title="Delete Student"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    {filteredStudentsList.length === 0 && (
                      <div className="py-12 px-4 text-center text-[var(--ink-muted)] space-y-2">
                        <Users className="w-8 h-8 mx-auto opacity-40" />
                        <p className="font-semibold text-[var(--ink)]">No student accounts found.</p>
                      </div>
                    )}
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[780px]">
                      <thead className="bg-[var(--surface-higher)]/80 border-b border-[var(--border)] text-[var(--ink-muted)] font-bold uppercase text-[10px] tracking-wider">
                        <tr>
                          <th className="py-3.5 px-4 w-52">Student ID / Roll</th>
                          <th className="py-3.5 px-4 min-w-[140px]">Full Name</th>
                          <th className="py-3.5 px-4 w-48">
                            <div className="flex items-center gap-2">
                              <span>Password</span>
                              <button
                                type="button"
                                onClick={toggleAllStudentPasswords}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[9px] normal-case text-[var(--ink)] hover:border-[var(--accent)]/50 cursor-pointer"
                                title={allStudentPasswordsRevealed ? 'Hide all passwords' : 'Reveal all passwords'}
                              >
                                {allStudentPasswordsRevealed ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                                <span>{allStudentPasswordsRevealed ? 'Hide' : 'Reveal All'}</span>
                              </button>
                            </div>
                          </th>
                          <th className="py-3.5 px-4 w-32">Class Grade</th>
                          <th className="py-3.5 px-4 w-28">Registration</th>
                          <th className="py-3.5 px-4 text-right min-w-[200px]">Actions &amp; Answer Sheets</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {filteredStudentsList.map((stu) => {
                            const cls = classes.find((c) => c.id === stu.classId);
                            const isEditingThis = editingStudent?.id === stu.id;
                            const isPwdVisible = visiblePasswords[stu.id] || false;
                            const currentPassword = stu.password || '';

                            if (isEditingThis) {
                              return (
                                <tr key={stu.id} className="bg-[var(--accent-soft)]/40">
                                  <td className="py-3 px-4">
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={editStudentRollNo}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const prevAuto = editStudentRollNo.trim()
                                            ? `STD-${formatRollWithSection(editStudentRollNo.trim(), editStudentSection)}`
                                            : '';
                                          setEditStudentRollNo(val);
                                          if (!editStudentId.trim() || editStudentId.trim() === prevAuto) {
                                            const nextRoll = formatRollWithSection(val.trim(), editStudentSection);
                                            setEditStudentId(nextRoll ? `STD-${nextRoll}` : '');
                                          }
                                        }}
                                        placeholder="Roll"
                                        className="w-14 px-2.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-bold text-[var(--ink)] outline-none"
                                        title="Roll number (e.g. 1)"
                                      />
                                      {(() => {
                                        const editSections = getClassSections(classes.find((c) => c.id === editStudentClass));
                                        return (
                                          <select
                                            value={editStudentSection}
                                            onChange={(e) => {
                                              const nextSec = e.target.value;
                                              const prevAuto = editStudentRollNo.trim()
                                                ? `STD-${formatRollWithSection(editStudentRollNo.trim(), editStudentSection)}`
                                                : '';
                                              setEditStudentSection(nextSec);
                                              if (!editStudentId.trim() || editStudentId.trim() === prevAuto) {
                                                const nextRoll = formatRollWithSection(editStudentRollNo.trim() || '1', nextSec);
                                                setEditStudentId(nextRoll ? `STD-${nextRoll}` : '');
                                              }
                                            }}
                                            className="px-2 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-[11px] font-bold text-[var(--ink)] cursor-pointer outline-none"
                                            aria-label="Edit Section"
                                          >
                                            <option value="">
                                              {editSections.length === 0 ? 'None' : 'Select Section'}
                                            </option>
                                            {editSections.map((sec) => (
                                              <option key={sec} value={sec}>Sec {sec}</option>
                                            ))}
                                            {editStudentSection && !editSections.includes(editStudentSection) && (
                                              <option value={editStudentSection}>Sec {editStudentSection}</option>
                                            )}
                                          </select>
                                        );
                                      })()}
                                      <input
                                        type="text"
                                        value={editStudentId}
                                        onChange={(e) => setEditStudentId(e.target.value)}
                                        placeholder="Student ID"
                                        className="w-full min-w-[95px] px-2.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-mono font-bold text-[var(--ink)] outline-none"
                                      />
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <input
                                      type="text"
                                      value={editStudentName}
                                      onChange={(e) => setEditStudentName(e.target.value)}
                                      placeholder="Full Name"
                                      className="w-full px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-semibold text-[var(--ink)] outline-none"
                                    />
                                  </td>
                                  <td className="py-3 px-4">
                                    <input
                                      type="text"
                                      value={editStudentPassword}
                                      onChange={(e) => setEditStudentPassword(e.target.value)}
                                      placeholder="New Password (optional)"
                                      className="w-full px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-mono font-semibold text-[var(--ink)] outline-none"
                                    />
                                  </td>
                                  <td className="py-3 px-4">
                                    <select
                                      value={editStudentClass}
                                      onChange={(e) => {
                                        const nextClassId = e.target.value;
                                        setEditStudentClass(nextClassId);
                                        const allowed = getClassSections(classes.find((c) => c.id === nextClassId));
                                        if (editStudentSection && !allowed.includes(editStudentSection.toUpperCase())) {
                                          setEditStudentSection('');
                                        }
                                      }}
                                      className="px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--accent)]/40 text-xs font-semibold text-[var(--ink)] outline-none cursor-pointer"
                                    >
                                      {classes.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-3 px-4 text-[var(--ink-muted)] text-[11px]">Editing...</td>
                                  <td className="py-3 px-4 text-right space-x-2">
                                    <button
                                      type="button"
                                      onClick={handleUpdateStudentSubmit}
                                      className="btn btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer"
                                    >
                                      Save Changes
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingStudent(null);
                                        setEditStudentPassword('');
                                        setEditStudentRollNo('');
                                      }}
                                      className="btn btn-secondary px-3.5 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </td>
                                </tr>
                              );
                            }

                            return (
                              <tr key={stu.id} className="hover:bg-[var(--surface-higher)]/50 transition">
                                {/* Student ID & Roll No */}
                                <td className="py-3.5 px-4 font-mono font-bold text-[var(--ink)]">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {stu.rollNo && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 text-[10px] font-bold tracking-tight" title="Roll Number">
                                        Roll #{stu.rollNo}
                                      </span>
                                    )}
                                    <span>{stu.studentId}</span>
                                    <button
                                      type="button"
                                      onClick={() => copyToClipboard(stu.studentId, `id-${stu.id}`)}
                                      className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
                                      title="Copy Student ID"
                                    >
                                      {copiedField === `id-${stu.id}` ? (
                                        <Check className="w-3 h-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                </td>

                                {/* Student Name */}
                                <td className="py-3.5 px-4 font-bold text-[var(--ink)]">
                                  {stu.name}
                                </td>

                                {/* Password with View / Copy */}
                                <td className="py-3.5 px-4">
                                  <div className="inline-flex items-center gap-1.5 bg-[var(--input-bg)] px-3 py-1 rounded-full">
                                    <Key className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
                                    <span className="font-mono text-xs font-bold text-[var(--ink)] tracking-wider">
                                      {currentPassword ? (isPwdVisible ? currentPassword : '••••••••') : 'Not set'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => togglePasswordVisibility(stu.id)}
                                      className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
                                      title={isPwdVisible ? 'Hide Password' : 'Show Password'}
                                    >
                                      {isPwdVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                    </button>
                                    {currentPassword && (
                                      <button
                                        type="button"
                                        onClick={() => copyToClipboard(currentPassword, `pwd-${stu.id}`)}
                                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
                                        title="Copy Password"
                                      >
                                        {copiedField === `pwd-${stu.id}` ? (
                                          <Check className="w-3 h-3 text-emerald-500" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </td>

                                {/* Class Grade */}
                                <td className="py-3.5 px-4">
                                  <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] font-bold text-[var(--accent)] border border-[var(--accent)]/20 text-[11px]">
                                    {cls ? cls.name : stu.classId}
                                  </span>
                                </td>

                                {/* Registration Date */}
                                <td className="py-3.5 px-4 text-[var(--ink-muted)] text-[11px]">
                                  {stu.createdAt ? new Date(stu.createdAt).toLocaleDateString() : 'Active'}
                                </td>

                                {/* Actions & Printing */}
                                <td className="py-3.5 px-4 text-right">
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    {/* View / Print Student Answer Sheets */}
                                    {onOpenSubmissions && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onOpenSubmissions(stu.studentId);
                                        }}
                                        className="px-3 py-1.5 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-soft)] hover:bg-[var(--accent)]/20 text-[var(--accent)] text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                                        title="Inspect & Print Answer Sheets for this student"
                                      >
                                        <Printer className="w-3.5 h-3.5" />
                                        <span>Print Sheets</span>
                                      </button>
                                    )}

                                    {/* Print Student ID & Password Pass */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIdPassModalStudent(stu);
                                        setIsIdPassModalOpen(true);
                                      }}
                                      className="px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-higher)] hover:bg-[var(--surface)] text-[var(--ink)] text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                                      title="Print Official Student ID & Password Admit Pass for this student"
                                    >
                                      <CreditCard className="w-3.5 h-3.5 text-[var(--accent)]" />
                                      <span>Print ID Pass</span>
                                    </button>

                                    {/* Reset Password Button */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetModalStudent(stu);
                                        setCustomResetPassword('password');
                                      }}
                                      className="px-3 py-1.5 rounded-full border border-amber-500/25 bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                                      title="Reset this student's password"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                      <span>Reset Pass</span>
                                    </button>

                                    {/* Edit Student Info */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingStudent(stu);
                                        const sec = resolveStudentSection(stu);
                                        setEditStudentSection(sec);
                                        const rawRoll = (stu.rollNo || '').trim();
                                        setEditStudentRollNo(rawRoll ? (/^\d+[a-zA-Z]+$/.test(rawRoll) ? rawRoll.replace(/[a-zA-Z]+$/, '') : rawRoll) : '');
                                        setEditStudentId(stu.studentId);
                                        setEditStudentName(stu.name);
                                        setEditStudentClass(stu.classId);
                                        setEditStudentPassword(stu.password || '');
                                      }}
                                      className="p-2 rounded-full text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition cursor-pointer"
                                      title="Edit Student Profile & Credentials"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>

                                    {/* Delete Student */}
                                    <button
                                      type="button"
                                      onClick={() => setDeleteModalStudent(stu)}
                                      className="p-2 rounded-full text-[var(--ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                                      title="Permanently Delete Student Account"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        {filteredStudentsList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-[var(--ink-muted)] space-y-2">
                              <Users className="w-8 h-8 mx-auto opacity-40" />
                              <p className="font-semibold text-[var(--ink)]">No student accounts registered yet.</p>
                              <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto">
                                Students will automatically create their Student ID &amp; Password upon taking tests, and they will appear here in real time.
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </div>

              {/* MODAL: Reset Password Dialog */}
              {resetModalStudent && (
                <div className="fixed inset-0 z-60 bg-black/55 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in">
                  <div className="bg-[var(--surface)] p-5 sm:p-6 border border-[var(--border)] rounded-3xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 flex items-center justify-center shrink-0">
                          <KeyRound className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-sm text-[var(--ink)] truncate">Reset Student Password</h3>
                          <p className="text-[11px] text-[var(--ink-muted)] truncate">{resetModalStudent.name} ({resetModalStudent.studentId})</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setResetModalStudent(null)}
                        className="p-2 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] shrink-0 cursor-pointer transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                          Set New Password *
                        </label>
                        <input
                          type="text"
                          required
                          value={customResetPassword}
                          onChange={(e) => setCustomResetPassword(e.target.value)}
                          placeholder="e.g. password"
                          className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] font-mono text-sm font-bold text-[var(--ink)] outline-none transition"
                        />
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => setCustomResetPassword('password')}
                            className="px-3 py-1 rounded-full bg-[var(--surface-higher)] hover:bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] text-[11px] font-semibold transition cursor-pointer"
                          >
                            Use default: "password"
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setResetModalStudent(null)}
                          className="btn btn-secondary px-4 py-2 rounded-full text-xs font-semibold cursor-pointer text-center"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary px-5 py-2 rounded-full text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Update Password</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* MODAL: Delete Student Safety Dialog */}
              {deleteModalStudent && (
                <div className="fixed inset-0 z-60 bg-black/55 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in">
                  <div className="bg-[var(--surface)] p-5 sm:p-6 border border-[var(--border)] rounded-3xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4">
                    <div className="flex items-center gap-3 pb-3 border-b border-[var(--border)]">
                      <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 border border-rose-500/25 flex items-center justify-center shrink-0">
                        <Trash2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-[var(--ink)]">Delete Student Account</h3>
                        <p className="text-xs text-rose-500 font-semibold">Irreversible action</p>
                      </div>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-2 text-xs text-rose-600 dark:text-rose-300">
                      <p className="font-bold break-words">
                        Are you sure you want to permanently delete "{deleteModalStudent.name}" (ID: {deleteModalStudent.studentId})?
                      </p>
                      <p className="text-[11px] opacity-85 leading-relaxed">
                        This student's login ID, password, test attempts, and all evaluated answer sheet records will be completely removed from the database.
                      </p>
                    </div>

                    <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setDeleteModalStudent(null)}
                        className="btn btn-secondary px-4 py-2 rounded-full text-xs font-semibold cursor-pointer text-center"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDeleteStudent}
                        className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Student &amp; Wipe Data</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tests & Assessments Management Tab */}
          {tab === 'tests' && (
            <div className="space-y-5">
              {/* Header and Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--surface-higher)]/70 p-4 sm:p-5 rounded-3xl border border-[var(--border)]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileQuestion className="w-5 h-5 text-[var(--accent)]" />
                    <h3 className="font-bold text-sm sm:text-base text-[var(--ink)]">
                      Tests &amp; Question Paper Management
                    </h3>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20">
                      Teacher Admin Access
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] mt-1 max-w-2xl leading-relaxed">
                    As Administrator, you can take any test directly with <strong>zero ID or password restrictions</strong> and <strong>unlimited retakes</strong>. You can also print official question papers or review student submissions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onToggleTimerFeature && (
                    <button
                      type="button"
                      onClick={onToggleTimerFeature}
                      className={`px-4 py-2.5 text-xs rounded-full flex items-center justify-center gap-2 shrink-0 cursor-pointer font-bold border transition ${
                        timerEnabled
                          ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                          : 'bg-[var(--input-bg)] border-[var(--input-border)] text-[var(--ink-muted)]'
                      }`}
                      title={timerEnabled ? 'Turn OFF countdown timer feature for all tests' : 'Turn ON countdown timer feature'}
                    >
                      {timerEnabled ? (
                        <ToggleRight className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <ToggleLeft className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                      )}
                      <span>Timer Feature: {timerEnabled ? 'ON' : 'OFF'}</span>
                    </button>
                  )}

                  {onCreateQuiz && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateQuiz();
                      }}
                      className="btn btn-primary px-5 py-2.5 text-xs rounded-full flex items-center justify-center gap-2 shrink-0 cursor-pointer font-bold"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create New Test</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-col sm:flex-row items-center gap-2.5">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    placeholder="Search tests by title, subject, or description..."
                    className="w-full pl-9 pr-4 py-2.5 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs text-[var(--ink)] rounded-full outline-none transition"
                  />
                </div>

                <div className="w-full sm:w-56">
                  <select
                    value={testFilterClass}
                    onChange={(e) => setTestFilterClass(e.target.value)}
                    className="w-full py-2.5 px-4 bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] rounded-full outline-none transition cursor-pointer"
                  >
                    <option value="all">All Classes ({quizzes.length})</option>
                    {classes.map((cls) => {
                      const count = quizzes.filter(q => q.classId === cls.id).length;
                      return (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} ({count})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Tests Grid / List */}
              {filteredTests.length === 0 ? (
                <div className="text-center py-12 px-4 bg-[var(--surface-higher)]/50 border border-[var(--border)] rounded-3xl space-y-3">
                  <FileQuestion className="w-10 h-10 text-[var(--ink-muted)] mx-auto opacity-50" />
                  <h4 className="font-bold text-sm text-[var(--ink)]">No tests found</h4>
                  <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto">
                    {testSearch || testFilterClass !== 'all'
                      ? 'No tests matched your search or class filter.'
                      : 'No assessments have been created yet. Click "+ Create New Test" to get started.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredTests.map((quiz) => {
                    const cls = classes.find((c) => c.id === quiz.classId);
                    return (
                      <div
                        key={quiz.id}
                        className="bg-[var(--surface-higher)]/70 border border-[var(--border)] rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-2xs hover:border-[var(--accent)]/40 transition"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20">
                              {cls ? cls.name : 'All Classes'}
                            </span>
                            <span className="text-[10px] font-semibold text-[var(--ink-muted)] bg-[var(--surface)] px-2.5 py-0.5 rounded-full border border-[var(--border)]">
                              {quiz.subject}
                            </span>
                          </div>

                          <h4 className="font-bold text-sm sm:text-base text-[var(--ink)] leading-snug">
                            {quiz.title}
                          </h4>

                          {quiz.description && (
                            <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
                              {quiz.description}
                            </p>
                          )}

                          <div className="flex items-center gap-3.5 text-xs text-[var(--ink-muted)] pt-1 flex-wrap">
                            <span className="flex items-center gap-1.5 font-mono">
                              <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                              {quiz.questions?.length || 0} Questions
                            </span>
                            <span className="flex items-center gap-1.5 font-mono text-amber-500">
                              <Award className="w-3.5 h-3.5" />
                              {quiz.totalPoints} Marks
                            </span>
                            {onToggleQuizTimer ? (
                              <button
                                type="button"
                                onClick={() => onToggleQuizTimer(quiz)}
                                className={`flex items-center gap-1.5 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition cursor-pointer ${
                                  quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0
                                    ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                                title={quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? 'Turn OFF timer for this test' : 'Turn ON timer for this test'}
                              >
                                <Clock className="w-3 h-3" />
                                <span>{quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? `Timer: ON (${quiz.timeLimitMinutes}m)` : 'Timer: OFF'}</span>
                              </button>
                            ) : (quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0 ? (
                              <span className="flex items-center gap-1.5 font-mono">
                                <Clock className="w-3.5 h-3.5" />
                                {quiz.timeLimitMinutes} min limit
                              </span>
                            ) : null)}
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="pt-3 border-t border-[var(--border)] space-y-2">
                          {/* Take Test as Admin */}
                          {onTakeQuiz && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onTakeQuiz(quiz);
                              }}
                              className="btn btn-primary w-full min-h-[38px] h-auto py-2 px-4 rounded-full text-xs font-bold flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 transition cursor-pointer text-center"
                              title="Take this test immediately as Admin (No password, unlimited retakes)"
                            >
                              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                              <span>Take Test (Admin Mode)</span>
                              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-mono font-normal">
                                No ID • Unlimited
                              </span>
                            </button>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                            {/* Print Paper */}
                            {onPrintQuiz && (
                              <a
                                href={getAuthenticatedPrintUrl(`/api/print/quiz/${quiz.id}`)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-w-0 py-2 px-2.5 rounded-full text-[11px] font-semibold bg-[var(--surface)] hover:bg-[var(--surface-highest)] text-[var(--ink)] border border-[var(--border)] flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                                title="Print Question Paper (Questions Only)"
                              >
                                <Printer className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                <span className="truncate">Print Paper</span>
                              </a>
                            )}

                            {/* Submissions */}
                            {onOpenSubmissions && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenSubmissions(undefined, quiz.id);
                                }}
                                className="min-w-0 py-2 px-2.5 rounded-full text-[11px] font-semibold bg-[var(--surface)] hover:bg-[var(--surface-highest)] text-[var(--ink)] border border-[var(--border)] flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                                title="View Student Submissions"
                              >
                                <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                <span className="truncate">Submissions</span>
                              </button>
                            )}

                            {/* Edit */}
                            {onEditQuiz && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onEditQuiz(quiz);
                                }}
                                className="min-w-0 py-2 px-2.5 rounded-full text-[11px] font-semibold bg-[var(--surface)] hover:bg-[var(--surface-highest)] text-[var(--ink)] border border-[var(--border)] flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                                title="Edit Test Details & Questions"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span className="truncate">Edit</span>
                              </button>
                            )}

                            {/* Delete */}
                            {onDeleteQuiz && (
                              <button
                                type="button"
                                onClick={() => setQuizToDelete(quiz)}
                                className="min-w-0 py-2 px-2.5 rounded-full text-[11px] font-semibold bg-[var(--surface)] hover:bg-rose-500/10 text-rose-500 border border-[var(--border)] hover:border-rose-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                                title="Delete Test"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">Delete</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {tab === 'settings' && (() => {
            const pwdCheck = validateAdminPasswordFormat(newPasswordInput);
            return (
              <div className={profileOnly ? 'w-full space-y-4' : 'max-w-xl space-y-5'}>
                {/* Profile Overview Card (Name & Username only — password is never exposed) */}
                <div className="bg-[var(--surface-higher)]/70 p-5 border border-[var(--border)] rounded-3xl space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                    <div className="flex items-center gap-2">
                      <User className="w-5 h-5 text-[var(--accent)]" />
                      <h3 className="font-bold text-sm text-[var(--ink)]">
                        My Administrator Profile
                      </h3>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      Protected Account
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-bold text-[var(--ink-muted)] uppercase tracking-wider block">
                        Admin Name
                      </span>
                      <span className="text-sm sm:text-base font-bold text-[var(--ink)] truncate block">
                        {adminDisplayName || 'Sudeep Shrestha'}
                      </span>
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-bold text-[var(--ink-muted)] uppercase tracking-wider block">
                        Current Username
                      </span>
                      <span className="font-mono text-sm sm:text-base font-bold text-[var(--ink)] truncate block">
                        {adminUsername || 'Loading...'}
                      </span>
                    </div>

                    {/* Global Institution / School Name with dedicated Edit button */}
                    <div className="sm:col-span-2 pt-3 border-t border-[var(--border)] space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-[var(--ink-muted)] uppercase tracking-wider flex items-center gap-1.5">
                            <School className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span>School / Institution Name</span>
                          </span>
                          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            Printed automatically on Student ID Cards, Question Papers, Answer Sheets &amp; Reports.
                          </p>
                        </div>
                        {!isEditingInstitution && (
                          <button
                            type="button"
                            onClick={() => {
                              setInstitutionInput(institutionNameState);
                              setInstitutionMessage(null);
                              setIsEditingInstitution(true);
                            }}
                            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25 hover:opacity-90 transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>

                      {!isEditingInstitution ? (
                        <div className="px-3.5 py-2.5 rounded-xl bg-[var(--surface-higher)]/70 border border-[var(--border)] text-sm font-bold text-[var(--ink)] break-words">
                          {institutionNameState}
                        </div>
                      ) : (
                        <form onSubmit={handleSaveInstitution} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            autoFocus
                            maxLength={100}
                            value={institutionInput}
                            onChange={(e) => setInstitutionInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setIsEditingInstitution(false);
                                setInstitutionInput(institutionNameState);
                                setInstitutionMessage(null);
                              }
                            }}
                            placeholder="Enter your school or institution name..."
                            className="input text-xs flex-1 py-2 px-3.5 rounded-full bg-[var(--input-bg)] font-semibold"
                          />
                          <div className="flex items-center gap-2 shrink-0 justify-end">
                            <button
                              type="submit"
                              disabled={isSavingInstitution}
                              className="btn btn-primary px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{isSavingInstitution ? 'Saving...' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSavingInstitution}
                              onClick={() => {
                                setIsEditingInstitution(false);
                                setInstitutionInput(institutionNameState);
                                setInstitutionMessage(null);
                              }}
                              className="px-3.5 py-2 rounded-full text-xs font-semibold border border-[var(--border)] bg-[var(--surface-higher)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}

                      {institutionMessage && (
                        <p className={`text-[11px] font-semibold px-3 py-2 rounded-xl border ${institutionMessage.ok ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/12 border-rose-500/30 text-rose-600 dark:text-rose-400'}`}>
                          {institutionMessage.text}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {onTogglePasscodeLockout && (
                  <div className="bg-[var(--surface-higher)]/70 p-5 border border-[var(--border)] rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <h3 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>Login Passcode Lockout Timer</span>
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                        {passcodeLockoutEnabled
                          ? 'Currently ON: 5 failed Class or Student ID passcodes pause login on that browser for 2 minutes.'
                          : 'Currently OFF: Students can retry Class and Student ID passcodes without any countdown timer.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onTogglePasscodeLockout}
                      className={`px-4 py-2.5 text-xs rounded-full flex items-center justify-center gap-2 shrink-0 cursor-pointer font-bold border transition ${
                        passcodeLockoutEnabled
                          ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                          : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {passcodeLockoutEnabled ? (
                        <ToggleRight className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <ToggleLeft className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                      <span>Passcode Timer: {passcodeLockoutEnabled ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>
                )}

                {/* Update Admin Name, Username & Password Form */}
                <form onSubmit={handleChangeCredentialsSubmit} className="bg-[var(--surface-higher)]/70 p-5 border border-[var(--border)] rounded-3xl space-y-4">
                  <div className="border-b border-[var(--border)] pb-2.5">
                    <h3 className="font-bold text-sm text-[var(--ink)] flex items-center gap-2">
                      <Key className="w-4 h-4 text-emerald-500" />
                      <span>Edit Profile, Username &amp; Password</span>
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Verify your current password to update your name, administrator username, or password.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                      Current Admin Password *
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      placeholder="Enter current admin password"
                      autoComplete="current-password"
                      className="input text-xs w-full py-2.5 px-4 rounded-full font-mono bg-[var(--input-bg)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newAdminDisplayName}
                        onChange={(e) => setNewAdminDisplayName(e.target.value)}
                        placeholder="e.g. Sudeep Shrestha"
                        autoComplete="name"
                        className="input text-xs w-full py-2.5 px-4 rounded-full bg-[var(--input-bg)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                        Admin Username *
                      </label>
                      <input
                        type="text"
                        required
                        value={newAdminUsername}
                        onChange={(e) => setNewAdminUsername(e.target.value)}
                        placeholder="Enter admin username (3-50 chars)"
                        autoComplete="username"
                        className="input text-xs w-full py-2.5 px-4 rounded-full font-mono bg-[var(--input-bg)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                        New Password (Optional)
                      </label>
                      <div className="relative">
                        <input
                          type={showNewAdminPassword ? 'text' : 'password'}
                          value={newPasswordInput}
                          onChange={(e) => setNewPasswordInput(e.target.value)}
                          placeholder="Leave blank to keep current"
                          autoComplete="new-password"
                          className="input text-xs w-full py-2.5 pl-4 pr-9 rounded-full font-mono bg-[var(--input-bg)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewAdminPassword(!showNewAdminPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer p-0.5"
                          title={showNewAdminPassword ? 'Hide password' : 'Show password'}
                        >
                          {showNewAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--ink)] mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="Re-type new password"
                        autoComplete="new-password"
                        disabled={!newPasswordInput}
                        className="input text-xs w-full py-2.5 px-4 rounded-full font-mono bg-[var(--input-bg)] disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Password Rule Checklist */}
                  <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-1.5 text-[11px]">
                    <span className="font-bold text-[var(--ink)] block">Password Format Requirements:</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[var(--ink-muted)]">
                      <span className={newPasswordInput && pwdCheck.checks.startsUppercase ? 'text-emerald-500 font-semibold' : ''}>
                        • First letter UPPERCASE (A-Z)
                      </span>
                      <span className={newPasswordInput && pwdCheck.checks.restLowercaseOnly ? 'text-emerald-500 font-semibold' : ''}>
                        • Remaining letters lowercase (a-z)
                      </span>
                      <span className={newPasswordInput && pwdCheck.checks.hasNumber ? 'text-emerald-500 font-semibold' : ''}>
                        • At least 1 number (0-9)
                      </span>
                      <span className={newPasswordInput && pwdCheck.checks.hasSymbol ? 'text-emerald-500 font-semibold' : ''}>
                        • At least 1 symbol (@, #, $, !, etc.)
                      </span>
                    </div>
                  </div>

                  {credMessage && (
                    <p className={`text-xs font-bold p-3 rounded-2xl border ${credMessage.ok ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400'}`}>
                      {credMessage.text}
                    </p>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      type="submit"
                      disabled={isUpdatingCreds}
                      className="btn btn-primary px-6 py-2.5 rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {isUpdatingCreds ? 'Updating...' : 'Save My Profile'}
                    </button>
                  </div>
                </form>
              </div>
            );
          })()}
        </div>

        {/* Clean Modal Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-[var(--border)] bg-[var(--surface-higher)]/70 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] font-medium text-[var(--ink-muted)]">
            {profileOnly
              ? 'Administrator profile settings'
              : editingFile
              ? 'Update study material details'
              : isFocusedMaterialMode
              ? 'Publish material to selected classroom'
              : `${classes.length} classes • ${students.length} students`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* Inline Delete Quiz Confirmation Modal */}
      {quizToDelete && onDeleteQuiz && (
        <div className="fixed inset-0 z-60 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl shadow-2xl max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[var(--border)]">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 border border-rose-500/25 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[var(--ink)]">Delete Assessment</h3>
                <p className="text-xs text-rose-500 font-semibold">This action cannot be undone</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300 space-y-1.5">
              <p className="font-bold break-words">
                Are you sure you want to delete &ldquo;{quizToDelete.title}&rdquo;?
              </p>
              <p className="text-[11px] opacity-85 leading-relaxed">
                All questions in this assessment will be removed from the class board.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuizToDelete(null)}
                className="btn btn-secondary px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteQuiz(quizToDelete.id);
                  setQuizToDelete(null);
                }}
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Quiz</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Student ID & Password Examination Pass Printing Modal */}
      {isIdPassModalOpen && (
        <StudentIdPassModal
          isOpen={isIdPassModalOpen}
          onClose={() => {
            setIsIdPassModalOpen(false);
            setIdPassModalStudent(null);
          }}
          students={students}
          classes={classes}
          initialStudent={idPassModalStudent}
          initialClassId={studentFilterClass}
          onRefreshStudents={loadStudents}
          institutionName={institutionNameState}
        />
      )}
    </div>
  );
};
