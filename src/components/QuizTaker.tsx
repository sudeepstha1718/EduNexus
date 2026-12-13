import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { QuizItem, QuestionItem, QuizEvaluationReport, StudentUser } from '../types';
import {
  evaluateQuizSubmission,
  startQuizAttempt,
  fetchQuizAttemptStatus,
  saveQuizDraft,
  flushQuizDraftBeacon
} from '../lib/api';
import {
  cleanOptionText,
  cleanQuestionPrompt
} from './TeacherGradeModal';
import {
  QuizRandomizationMap,
  buildQuizRandomizationMap,
  parseRandomizationMap,
  applyQuizRandomization,
  validateQuizRandomizationMap,
  validateRandomizedQuiz
} from '../lib/randomization';
import {
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  Send,
  User,
  Hash,
  Clock,
  Award,
  AlertCircle,
  HelpCircle,
  ImageIcon,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  BookOpen,
  Timer,
  AlertTriangle,
  Play,
  Check,
  Layers,
  FileText,
  Bookmark,
  BookmarkCheck,
  Grid,
  ShieldAlert,
  LogIn,
  Eye,
  Download
} from 'lucide-react';

interface LocalDraftEnvelope {
  answers: Record<string, any>;
  optionSelections?: Record<string, string>;
  subOptionSelections?: Record<string, Record<string, string>>;
  updatedAt: number;
}

function splitDraftFields(rawObj: Record<string, any> | null | undefined): {
  cleanAnswers: Record<string, any>;
  optionSelections: Record<string, string>;
  subOptionSelections: Record<string, Record<string, string>>;
} {
  const cleanAnswers: Record<string, any> = {};
  const optionSelections: Record<string, string> = {};
  const subOptionSelections: Record<string, Record<string, string>> = {};
  if (!rawObj || typeof rawObj !== 'object') {
    return { cleanAnswers, optionSelections, subOptionSelections };
  }
  if (rawObj.__optionSelections && typeof rawObj.__optionSelections === 'object') {
    for (const [k, v] of Object.entries(rawObj.__optionSelections)) {
      if (typeof v === 'string') optionSelections[k] = v;
    }
  }
  if (rawObj.__subOptionSelections && typeof rawObj.__subOptionSelections === 'object') {
    for (const [k, v] of Object.entries(rawObj.__subOptionSelections)) {
      if (v && typeof v === 'object') subOptionSelections[k] = { ...(v as Record<string, string>) };
    }
  }
  for (const [k, v] of Object.entries(rawObj)) {
    if (k === '__optionSelections' || k === '__subOptionSelections') continue;
    cleanAnswers[k] = v;
  }
  return { cleanAnswers, optionSelections, subOptionSelections };
}

function buildCombinedDraftPayload(
  answers: Record<string, any>,
  optionSelections: Record<string, string>,
  subOptionSelections: Record<string, Record<string, string>>
): Record<string, any> {
  const payload: Record<string, any> = { ...answers };
  if (Object.keys(optionSelections).length > 0) {
    payload.__optionSelections = optionSelections;
  }
  if (Object.keys(subOptionSelections).length > 0) {
    payload.__subOptionSelections = subOptionSelections;
  }
  return payload;
}

function parseDraftPayload(raw: string | null): LocalDraftEnvelope | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      typeof parsed.updatedAt === 'number' &&
      parsed.answers &&
      typeof parsed.answers === 'object'
    ) {
      const split = splitDraftFields(parsed.answers);
      return {
        answers: split.cleanAnswers,
        optionSelections: parsed.optionSelections || split.optionSelections,
        subOptionSelections: parsed.subOptionSelections || split.subOptionSelections,
        updatedAt: parsed.updatedAt,
      };
    }
    const split = splitDraftFields(parsed);
    return {
      answers: split.cleanAnswers,
      optionSelections: split.optionSelections,
      subOptionSelections: split.subOptionSelections,
      updatedAt: 1,
    };
  } catch {
    return null;
  }
}

function readLocalDraft(key: string): LocalDraftEnvelope {
  try {
    const s = parseDraftPayload(sessionStorage.getItem(key));
    const l = parseDraftPayload(localStorage.getItem(key));
    if (s && l) {
      return l.updatedAt > s.updatedAt ? l : s;
    }
    return l || s || { answers: {}, optionSelections: {}, subOptionSelections: {}, updatedAt: 0 };
  } catch {
    return { answers: {}, optionSelections: {}, subOptionSelections: {}, updatedAt: 0 };
  }
}

function writeLocalDraft(
  key: string,
  answers: Record<string, any>,
  updatedAt: number,
  optionSelections: Record<string, string> = {},
  subOptionSelections: Record<string, Record<string, string>> = {}
): void {
  try {
    const serialized = JSON.stringify({ answers, optionSelections, subOptionSelections, updatedAt });
    sessionStorage.setItem(key, serialized);
    localStorage.setItem(key, serialized);
  } catch {
    // ignore storage quota errors gracefully
  }
}

function readLocalRandMap(key: string): QuizRandomizationMap | null {
  try {
    const sRaw = sessionStorage.getItem(key);
    const lRaw = localStorage.getItem(key);
    return parseRandomizationMap(sRaw) || parseRandomizationMap(lRaw);
  } catch {
    return null;
  }
}

function writeLocalRandMap(key: string, map: QuizRandomizationMap | null | undefined): void {
  if (!map) return;
  try {
    const serialized = JSON.stringify(map);
    sessionStorage.setItem(key, serialized);
    localStorage.setItem(key, serialized);
  } catch {
    // ignore storage quota errors gracefully
  }
}

interface QuizTakerProps {
  quiz: QuizItem;
  onBack: () => void;
  onEvaluationComplete: (report: QuizEvaluationReport) => void;
  onPrintQuiz?: (quiz: QuizItem) => void;
  currentStudent?: StudentUser | null;
  onOpenAuth?: () => void;
  isAdmin?: boolean;
  timerEnabled?: boolean;
}

export const QuizTaker: React.FC<QuizTakerProps> = ({
  quiz,
  onBack,
  onEvaluationComplete,
  onPrintQuiz,
  currentStudent,
  onOpenAuth,
  isAdmin = false,
  timerEnabled = true,
}) => {
  // Student Identifiers (Admin defaults to Teacher Admin / ADMIN)
  const [studentName, setStudentName] = useState<string>(
    currentStudent?.name || (isAdmin ? 'Teacher Admin' : '')
  );
  const [studentRoll, setStudentRoll] = useState<string>(
    currentStudent?.rollNo || (isAdmin ? 'ADMIN' : '')
  );
  const [nameError, setNameError] = useState<string | null>(null);

  // Stable fallback guest token if unauthenticated user hasn't typed name/roll yet
  const fallbackGuestTokenRef = useRef<string>(`anon_${Date.now()}`);

  // Compute a distinct, unique student identifier to prevent student mixing
  const effectiveStudentId = useMemo(() => {
    if (isAdmin) return 'admin';
    if (currentStudent?.studentId) return currentStudent.studentId.trim();
    if (currentStudent?.id) return currentStudent.id.trim();
    const roll = studentRoll.trim();
    const nameSlug = studentName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    if (roll && nameSlug) return `guest_${quiz.classId}_${roll}_${nameSlug}`;
    if (roll) return `guest_${quiz.classId}_${roll}`;
    if (nameSlug) return `guest_${quiz.classId}_${nameSlug}`;
    return fallbackGuestTokenRef.current;
  }, [isAdmin, currentStudent, studentRoll, studentName, quiz.classId]);

  const effectiveClassId = useMemo(() => {
    if (isAdmin) return quiz.classId;
    if (currentStudent?.classId && currentStudent.classId !== 'all') return currentStudent.classId;
    return quiz.classId && quiz.classId !== 'all' ? quiz.classId : undefined;
  }, [isAdmin, currentStudent?.classId, quiz.classId]);

  const storageClassScope = effectiveClassId || 'all';

  // Namespaced storage keys for complete class + student isolation
  const draftStorageKey = useMemo(() => `quiz_draft_${quiz.id}_${storageClassScope}_${effectiveStudentId}`, [quiz.id, storageClassScope, effectiveStudentId]);
  const startedStorageKey = useMemo(() => `quiz_started_${quiz.id}_${storageClassScope}_${effectiveStudentId}`, [quiz.id, storageClassScope, effectiveStudentId]);
  const startTimeStorageKey = useMemo(() => `quiz_start_time_${quiz.id}_${storageClassScope}_${effectiveStudentId}`, [quiz.id, storageClassScope, effectiveStudentId]);
  const attemptIdStorageKey = useMemo(() => `quiz_attempt_id_${quiz.id}_${storageClassScope}_${effectiveStudentId}`, [quiz.id, storageClassScope, effectiveStudentId]);
  const randStorageKey = useMemo(() => `quiz_rand_${quiz.id}_${storageClassScope}_${effectiveStudentId}`, [quiz.id, storageClassScope, effectiveStudentId]);

  // Test Start State (Pre-test lobby vs active test - strictly namespaced to current student; admins always start at lobby to view rules/timer)
  const [isTestStarted, setIsTestStarted] = useState<boolean>(() => {
    if (isAdmin) return false;
    try {
      const activeTestFlag =
        sessionStorage.getItem(startedStorageKey) ||
        localStorage.getItem(startedStorageKey);
      return activeTestFlag === 'true';
    } catch {
      return false;
    }
  });
  const [isStartingTest, setIsStartingTest] = useState<boolean>(false);

  // Persistent randomization map (locked per student attempt, restored on refresh/resume, never mutating teacher original quiz)
  const [randomizationMap, setRandomizationMap] = useState<QuizRandomizationMap | null>(() => {
    const localMap = readLocalRandMap(randStorageKey);
    if (!localMap) return null;
    return validateQuizRandomizationMap(quiz.questions, localMap).valid ? localMap : null;
  });

  // Attempt Status State
  const [checkingAttempt, setCheckingAttempt] = useState<boolean>(!isAdmin);
  const [attemptStatus, setAttemptStatus] = useState<{
    hasAttempted: boolean;
    status: string;
    startedAt?: string;
    draftAnswers?: Record<string, any> | null;
    randomizationMap?: QuizRandomizationMap | null;
    randomizationError?: string;
    submission?: any;
  }>({ hasAttempted: false, status: 'none' });

  // Active question index
  const [activeQuestionIndex, setActiveQuestionIndex] = useState<number>(0);
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});

  // Student Answers state map: questionId -> value (strictly namespaced to current student, with timestamped envelope)
  const initialDraftRef = useRef<LocalDraftEnvelope | null>(null);
  if (initialDraftRef.current === null) {
    try {
      sessionStorage.removeItem(`quiz_draft_${quiz.id}`);
      localStorage.removeItem(`quiz_draft_${quiz.id}`);
    } catch {
      // ignore
    }
    initialDraftRef.current = readLocalDraft(draftStorageKey);
  }

  const [answers, setAnswers] = useState<Record<string, any>>(() => initialDraftRef.current?.answers || {});
  const [optionSelections, setOptionSelections] = useState<Record<string, string>>(
    () => initialDraftRef.current?.optionSelections || {}
  );
  const [subOptionSelections, setSubOptionSelections] = useState<Record<string, Record<string, string>>>(
    () => initialDraftRef.current?.subOptionSelections || {}
  );

  // Always keep refs synced for timers, unload beacons, and submission snapshots
  const latestAnswersRef = useRef<Record<string, any>>(answers);
  const latestOptionSelectionsRef = useRef<Record<string, string>>(optionSelections);
  const latestSubOptionSelectionsRef = useRef<Record<string, Record<string, string>>>(subOptionSelections);
  const answersUpdatedAtRef = useRef<number>(initialDraftRef.current?.updatedAt || 0);
  const isDraftDirtyRef = useRef<boolean>(false);
  const hasUserEditedAnswerRef = useRef<boolean>(false);
  const lastEditKindRef = useRef<'selection' | 'text'>('selection');
  const skipNextAutoSaveRef = useRef<boolean>(false);
  const debounceSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedSnapshotTsRef = useRef<number>(0);
  const isFlushingDraftRef = useRef<boolean>(false);
  const pendingResyncAfterFlushRef = useRef<boolean>(false);

  const latestDraftKeyRef = useRef<string>(draftStorageKey);
  const latestStudentIdRef = useRef<string>(effectiveStudentId);
  const latestClassIdRef = useRef<string | undefined>(effectiveClassId);
  const latestIsTestStartedRef = useRef<boolean>(isTestStarted);
  const latestIsAdminRef = useRef<boolean>(isAdmin);

  latestDraftKeyRef.current = draftStorageKey;
  latestStudentIdRef.current = effectiveStudentId;
  latestClassIdRef.current = effectiveClassId;
  latestIsTestStartedRef.current = isTestStarted;
  latestIsAdminRef.current = isAdmin;

  // Submission / Loading / Auto-save status states
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const [submissionStage, setSubmissionStage] = useState<'idle' | 'submitting' | 'retrying' | 'confirmed' | 'error'>('idle');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'offline' | 'error'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [showExitConfirmModal, setShowExitConfirmModal] = useState<boolean>(false);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);

  const clearLocalQuizState = useCallback(() => {
    try {
      sessionStorage.removeItem(startedStorageKey);
      localStorage.removeItem(startedStorageKey);
      sessionStorage.removeItem(startTimeStorageKey);
      localStorage.removeItem(startTimeStorageKey);
      sessionStorage.removeItem(draftStorageKey);
      localStorage.removeItem(draftStorageKey);
      sessionStorage.removeItem(attemptIdStorageKey);
      localStorage.removeItem(attemptIdStorageKey);
      sessionStorage.removeItem(randStorageKey);
      localStorage.removeItem(randStorageKey);
      sessionStorage.removeItem(`quiz_started_${quiz.id}`);
      sessionStorage.removeItem(`quiz_start_time_${quiz.id}`);
      sessionStorage.removeItem(`quiz_draft_${quiz.id}`);
      localStorage.removeItem(`quiz_draft_${quiz.id}`);
      sessionStorage.removeItem('scholarboard_active_quiz_id');
      localStorage.removeItem('scholarboard_active_quiz_id');
    } catch {
      // ignore
    }
  }, [startedStorageKey, startTimeStorageKey, draftStorageKey, attemptIdStorageKey, randStorageKey, quiz.id]);

  // Serialized server draft flush helper with monotonic timestamp protection
  const flushDraftToServer = useCallback(async () => {
    const stuId = latestStudentIdRef.current;
    if (
      !latestIsTestStartedRef.current ||
      latestIsAdminRef.current ||
      !stuId ||
      stuId.startsWith('anon_') ||
      isSubmittingRef.current
    ) {
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSaveStatus('offline');
      return;
    }

    if (isFlushingDraftRef.current) {
      pendingResyncAfterFlushRef.current = true;
      return;
    }

    isFlushingDraftRef.current = true;
    try {
      do {
        pendingResyncAfterFlushRef.current = false;
        const activeStuId = latestStudentIdRef.current;
        if (
          !latestIsTestStartedRef.current ||
          latestIsAdminRef.current ||
          !activeStuId ||
          activeStuId.startsWith('anon_') ||
          isSubmittingRef.current
        ) {
          break;
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setSaveStatus('offline');
          break;
        }

        const snapshot = buildCombinedDraftPayload(
          latestAnswersRef.current,
          latestOptionSelectionsRef.current,
          latestSubOptionSelectionsRef.current
        );
        const snapshotTs = Math.max(Date.now(), answersUpdatedAtRef.current || 0);
        lastSavedSnapshotTsRef.current = snapshotTs;
        setSaveStatus('saving');

        const res = await saveQuizDraft(quiz.id, {
          studentId: activeStuId,
          classId: latestClassIdRef.current,
          answers: snapshot,
          clientUpdatedAt: snapshotTs,
        });
        if (res.saved) {
          // Only clear dirty flag if student did not make newer edits while request was in flight
          if ((answersUpdatedAtRef.current || 0) <= snapshotTs) {
            isDraftDirtyRef.current = false;
            setSaveStatus('saved');
          } else {
            pendingResyncAfterFlushRef.current = true;
          }
        } else if (res.offline) {
          setSaveStatus('offline');
          break;
        } else {
          setSaveStatus('error');
          break;
        }
      } while (pendingResyncAfterFlushRef.current);
    } finally {
      isFlushingDraftRef.current = false;
    }
  }, [quiz.id]);

  useEffect(() => {
    latestAnswersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    latestOptionSelectionsRef.current = optionSelections;
  }, [optionSelections]);

  useEffect(() => {
    latestSubOptionSelectionsRef.current = subOptionSelections;
  }, [subOptionSelections]);

  // Strict session isolation: when student changes, reset or reload their specific draft & randomization map
  const currentStudentIdRef = useRef<string>(effectiveStudentId);
  useEffect(() => {
    if (currentStudentIdRef.current !== effectiveStudentId) {
      currentStudentIdRef.current = effectiveStudentId;
      const loaded = readLocalDraft(draftStorageKey);
      skipNextAutoSaveRef.current = true;
      answersUpdatedAtRef.current = loaded.updatedAt;
      isDraftDirtyRef.current = false;
      latestAnswersRef.current = loaded.answers;
      latestOptionSelectionsRef.current = loaded.optionSelections || {};
      latestSubOptionSelectionsRef.current = loaded.subOptionSelections || {};
      setAnswers(loaded.answers);
      setOptionSelections(loaded.optionSelections || {});
      setSubOptionSelections(loaded.subOptionSelections || {});
      const localMap = readLocalRandMap(randStorageKey);
      if (localMap && validateQuizRandomizationMap(quiz.questions, localMap).valid) {
        setRandomizationMap(localMap);
      } else {
        setRandomizationMap(null);
      }
    }
  }, [effectiveStudentId, draftStorageKey, randStorageKey, quiz.questions]);

  // Save answers draft on change - immediately locally (sessionStorage + localStorage) + fast debounced server sync for live monitoring
  useEffect(() => {
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    if (
      !hasUserEditedAnswerRef.current &&
      Object.keys(answers).length === 0 &&
      Object.keys(optionSelections).length === 0 &&
      Object.keys(subOptionSelections).length === 0 &&
      !isDraftDirtyRef.current
    ) {
      return;
    }

    const now = Date.now();
    answersUpdatedAtRef.current = now;
    isDraftDirtyRef.current = true;
    writeLocalDraft(draftStorageKey, answers, now, optionSelections, subOptionSelections);

    if (!isTestStarted || isAdmin || effectiveStudentId.startsWith('anon_') || isSubmittingRef.current) {
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSaveStatus('offline');
      return;
    }

    setSaveStatus('saving');
    if (debounceSaveTimerRef.current) {
      clearTimeout(debounceSaveTimerRef.current);
    }
    const debounceMs = lastEditKindRef.current === 'selection' ? 150 : 350;
    debounceSaveTimerRef.current = setTimeout(() => {
      flushDraftToServer();
    }, debounceMs);

    return () => {
      if (debounceSaveTimerRef.current) {
        clearTimeout(debounceSaveTimerRef.current);
      }
    };
  }, [answers, optionSelections, subOptionSelections, draftStorageKey, isTestStarted, isAdmin, effectiveStudentId, flushDraftToServer]);

  // Periodic background auto-save (every 15 seconds while active & dirty)
  useEffect(() => {
    if (!isTestStarted || isAdmin || effectiveStudentId.startsWith('anon_')) return;

    const interval = setInterval(() => {
      if (isDraftDirtyRef.current && !isSubmittingRef.current) {
        flushDraftToServer();
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [isTestStarted, isAdmin, effectiveStudentId, flushDraftToServer]);

  // Fast 4-second retry loop whenever draft sync entered error state while dirty
  useEffect(() => {
    if (!isTestStarted || isAdmin || effectiveStudentId.startsWith('anon_') || saveStatus !== 'error') {
      return;
    }

    const retryTimer = setTimeout(() => {
      if (isDraftDirtyRef.current && !isSubmittingRef.current && navigator.onLine !== false) {
        flushDraftToServer();
      }
    }, 4000);

    return () => clearTimeout(retryTimer);
  }, [saveStatus, isTestStarted, isAdmin, effectiveStudentId, flushDraftToServer]);

  // Connectivity recovery ('online'/'offline') + Tab Close / Page Hide / Visibility beacon flush
  useEffect(() => {
    const handleOnline = () => {
      if (isDraftDirtyRef.current) {
        flushDraftToServer();
      } else {
        setSaveStatus('saved');
      }
    };
    const handleOffline = () => {
      setSaveStatus('offline');
    };
    const handleFlushOnLeave = () => {
      const hasAnyAnswers =
        Object.keys(latestAnswersRef.current).length > 0 ||
        Object.keys(latestOptionSelectionsRef.current).length > 0;
      if (hasAnyAnswers || isDraftDirtyRef.current) {
        writeLocalDraft(
          latestDraftKeyRef.current,
          latestAnswersRef.current,
          answersUpdatedAtRef.current || Date.now(),
          latestOptionSelectionsRef.current,
          latestSubOptionSelectionsRef.current
        );
      }
      const stuId = latestStudentIdRef.current;
      if (
        latestIsTestStartedRef.current &&
        !latestIsAdminRef.current &&
        stuId &&
        !stuId.startsWith('anon_') &&
        !isSubmittingRef.current &&
        isDraftDirtyRef.current
      ) {
        flushQuizDraftBeacon(quiz.id, {
          studentId: stuId,
          classId: latestClassIdRef.current,
          answers: buildCombinedDraftPayload(
            latestAnswersRef.current,
            latestOptionSelectionsRef.current,
            latestSubOptionSelectionsRef.current
          ),
          clientUpdatedAt: answersUpdatedAtRef.current || Date.now(),
        });
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleFlushOnLeave();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handleFlushOnLeave);
    window.addEventListener('beforeunload', handleFlushOnLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handleFlushOnLeave);
      window.removeEventListener('beforeunload', handleFlushOnLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [quiz.id, flushDraftToServer]);

  // Timer state (deadline-based so background tab throttling or mobile sleep never drifts)
  const hasTimeLimit = Boolean(timerEnabled && quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0);
  const initialSeconds = hasTimeLimit ? (quiz.timeLimitMinutes || 0) * 60 : 0;

  const endTimeMsRef = useRef<number | null>(null);
  if (hasTimeLimit && endTimeMsRef.current === null) {
    try {
      const storedStart =
        sessionStorage.getItem(startTimeStorageKey) ||
        localStorage.getItem(startTimeStorageKey) ||
        sessionStorage.getItem(`quiz_start_time_${quiz.id}`);
      if (storedStart) {
        const startMs = parseInt(storedStart, 10);
        if (!Number.isNaN(startMs)) {
          endTimeMsRef.current = startMs + initialSeconds * 1000;
        }
      }
    } catch {
      // ignore
    }
  }

  const [secondsRemaining, setSecondsRemaining] = useState<number>(() => {
    if (!hasTimeLimit) return 0;
    if (endTimeMsRef.current !== null) {
      const rem = Math.ceil((endTimeMsRef.current - Date.now()) / 1000);
      return rem > 0 ? rem : 10;
    }
    return initialSeconds;
  });
  const [timeUpNotified, setTimeUpNotified] = useState<boolean>(false);

  // Reference to prevent multiple auto-submits
  const autoSubmittedRef = useRef<boolean>(false);

  // Ensure stale timer values are scrubbed whenever assessment is untimed or timer feature is OFF
  useEffect(() => {
    if (!hasTimeLimit) {
      endTimeMsRef.current = null;
      autoSubmittedRef.current = false;
      setSecondsRemaining(0);
      setTimeUpNotified(false);
      try {
        sessionStorage.removeItem(startTimeStorageKey);
        localStorage.removeItem(startTimeStorageKey);
        sessionStorage.removeItem(`quiz_start_time_${quiz.id}`);
        localStorage.removeItem(`quiz_start_time_${quiz.id}`);
      } catch {
        // ignore
      }
    }
  }, [hasTimeLimit, startTimeStorageKey, quiz.id]);

  // Keep state synced with currentStudent
  useEffect(() => {
    if (currentStudent) {
      setStudentName(currentStudent.name);
      setStudentRoll(currentStudent.rollNo || currentStudent.studentId || '');
    }
  }, [currentStudent]);

  // Check attempt status on mount & enforce rules / restore latest safely saved answers
  useEffect(() => {
    if (isAdmin) {
      setCheckingAttempt(false);
      setAttemptStatus({ hasAttempted: false, status: 'none' });
      return;
    }

    const studentIdToCheck = currentStudent?.studentId || effectiveStudentId;
    if (!studentIdToCheck || studentIdToCheck.startsWith('anon_')) {
      setCheckingAttempt(false);
      return;
    }

    let cancelled = false;
    const delayMs = currentStudent?.studentId ? 0 : 400;

    const timer = setTimeout(async () => {
      if (cancelled) return;
      setCheckingAttempt(true);
      try {
        const res = await fetchQuizAttemptStatus(quiz.id, studentIdToCheck, effectiveClassId);
        if (cancelled) return;

        // Transient server/network error must NEVER wipe an active student exam or kick them out
        if (res.status === 'error') {
          return;
        }

        setAttemptStatus(res);

        // Examination rule enforcement: if already submitted on server, lock out active test immediately
        if (res.status === 'submitted') {
          clearLocalQuizState();
          setIsTestStarted(false);
          return;
        }

        // If teacher explicitly reset attempt on server while student had stale local started flag, reset cleanly
        if (res.status === 'none' && latestIsTestStartedRef.current) {
          clearLocalQuizState();
          skipNextAutoSaveRef.current = true;
          answersUpdatedAtRef.current = 0;
          isDraftDirtyRef.current = false;
          latestAnswersRef.current = {};
          latestOptionSelectionsRef.current = {};
          latestSubOptionSelectionsRef.current = {};
          setAnswers({});
          setOptionSelections({});
          setSubOptionSelections({});
          setRandomizationMap(null);
          setIsTestStarted(false);
          return;
        }

        // Restore latest safely saved answers & persistent randomization map
        if (res.status === 'in_progress') {
          if (res.attemptId) {
            try {
              sessionStorage.setItem(attemptIdStorageKey, res.attemptId);
              localStorage.setItem(attemptIdStorageKey, res.attemptId);
            } catch {}
          }
          const serverMap = parseRandomizationMap(res.randomizationMap);
          if (serverMap && validateQuizRandomizationMap(quiz.questions, serverMap).valid) {
            writeLocalRandMap(randStorageKey, serverMap);
            setRandomizationMap(serverMap);
          } else if (res.randomizationError || (serverMap && !validateQuizRandomizationMap(quiz.questions, serverMap).valid)) {
            setRandomizationMap(null);
          }

          const serverUpdatedMs = res.updatedAt ? new Date(res.updatedAt).getTime() : 0;
          const validServerMs = Number.isFinite(serverUpdatedMs) ? serverUpdatedMs : 0;
          const localDraft = readLocalDraft(draftStorageKey);
          const hasServerDraft = Boolean(res.draftAnswers && Object.keys(res.draftAnswers).length > 0);
          const hasLocalDraft = Object.keys(localDraft.answers).length > 0;

          if (hasServerDraft && (!hasLocalDraft || validServerMs > localDraft.updatedAt)) {
            const split = splitDraftFields(res.draftAnswers);
            const restoredTs = validServerMs || Date.now();
            skipNextAutoSaveRef.current = true;
            writeLocalDraft(draftStorageKey, split.cleanAnswers, restoredTs, split.optionSelections, split.subOptionSelections);
            answersUpdatedAtRef.current = restoredTs;
            isDraftDirtyRef.current = false;
            latestAnswersRef.current = split.cleanAnswers;
            latestOptionSelectionsRef.current = split.optionSelections;
            latestSubOptionSelectionsRef.current = split.subOptionSelections;
            setAnswers(split.cleanAnswers);
            setOptionSelections(split.optionSelections);
            setSubOptionSelections(split.subOptionSelections);
            setSaveStatus('saved');
          } else if (hasLocalDraft && latestIsTestStartedRef.current && localDraft.updatedAt > validServerMs) {
            // Local unsynced edits are newer than server (e.g. offline edit before refresh) — flush them up!
            isDraftDirtyRef.current = true;
            flushDraftToServer();
          }

          // Synchronize authoritative server timer deadline
          if (hasTimeLimit && res.startedAt) {
            const startMs = new Date(res.startedAt).getTime();
            if (!Number.isNaN(startMs)) {
              const deadlineMs = startMs + initialSeconds * 1000;
              endTimeMsRef.current = deadlineMs;
              try {
                sessionStorage.setItem(startTimeStorageKey, String(startMs));
                localStorage.setItem(startTimeStorageKey, String(startMs));
              } catch {
                // ignore
              }
              const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
              setSecondsRemaining(rem);
            }
          }
        }
      } catch (err) {
        console.error('Error checking quiz attempt status:', err);
      } finally {
        if (!cancelled) setCheckingAttempt(false);
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    quiz.id,
    effectiveStudentId,
    currentStudent?.studentId,
    isAdmin,
    draftStorageKey,
    randStorageKey,
    startTimeStorageKey,
    attemptIdStorageKey,
    hasTimeLimit,
    initialSeconds,
    clearLocalQuizState,
    flushDraftToServer,
  ]);

  // Handle setting standard answer (supports clearing back to empty)
  const handleSetAnswer = (questionId: string, value: any) => {
    hasUserEditedAnswerRef.current = true;
    const isClearing = value === '' || value === null || value === undefined;
    lastEditKindRef.current = isClearing ? 'selection' : 'text';
    setAnswers((prev) => {
      if (isClearing) {
        const next = { ...prev };
        delete next[questionId];
        return next;
      }
      return {
        ...prev,
        [questionId]: value,
      };
    });
  };

  // Handle MCQ selection while tracking permanent optionId ('opt_0', 'opt_1'...) alongside canonical text
  const handleSelectMcqOption = (questionId: string, optionId: string, canonicalText: string) => {
    hasUserEditedAnswerRef.current = true;
    lastEditKindRef.current = 'selection';
    if (!optionId) {
      setOptionSelections((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
      setAnswers((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
      return;
    }
    setOptionSelections((prev) => ({
      ...prev,
      [questionId]: optionId,
    }));
    setAnswers((prev) => ({
      ...prev,
      [questionId]: canonicalText,
    }));
  };

  // Handle setting sub-question answer
  const handleSetSubAnswer = (questionId: string, subQuestionId: string, value: string) => {
    hasUserEditedAnswerRef.current = true;
    lastEditKindRef.current = 'text';
    setAnswers((prev) => {
      const current = typeof prev[questionId] === 'object' && prev[questionId] !== null ? prev[questionId] : {};
      return {
        ...prev,
        [questionId]: {
          ...current,
          [subQuestionId]: value,
        },
      };
    });
  };

  // Handle Sub-MCQ selection while tracking permanent optionId alongside canonical text
  const handleSelectSubMcqOption = (questionId: string, subQuestionKey: string, optionId: string, canonicalText: string) => {
    hasUserEditedAnswerRef.current = true;
    lastEditKindRef.current = 'selection';
    setSubOptionSelections((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        [subQuestionKey]: optionId,
      },
    }));
    setAnswers((prev) => {
      const current = typeof prev[questionId] === 'object' && prev[questionId] !== null ? prev[questionId] : {};
      return {
        ...prev,
        [questionId]: {
          ...current,
          [subQuestionKey]: canonicalText,
        },
      };
    });
  };

  // Handle setting multi-blank answer
  const handleSetBlankItemAnswer = (questionId: string, blankId: string, value: string) => {
    hasUserEditedAnswerRef.current = true;
    lastEditKindRef.current = 'text';
    setAnswers((prev) => {
      const current = typeof prev[questionId] === 'object' && prev[questionId] !== null ? prev[questionId] : {};
      return {
        ...prev,
        [questionId]: {
          ...current,
          [blankId]: value,
        },
      };
    });
  };

  // Handle Match the Following answer change
  const handleMatchPair = (questionId: string, leftItem: string, rightItem: string) => {
    hasUserEditedAnswerRef.current = true;
    lastEditKindRef.current = 'selection';
    setAnswers((prev) => {
      const current = typeof prev[questionId] === 'object' && prev[questionId] !== null ? prev[questionId] : {};
      return {
        ...prev,
        [questionId]: {
          ...current,
          [leftItem]: rightItem,
        },
      };
    });
  };

  // Toggle question flag for review
  const toggleFlagQuestion = (qId: string) => {
    setFlaggedQuestions((prev) => ({
      ...prev,
      [qId]: !prev[qId],
    }));
  };

  // Start Assessment Handler (guarded against double-clicks)
  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStartingTest) return;

    // Admins can start tests immediately with zero restrictions or ID passwords
    if (isAdmin) {
      setNameError(null);
      setErrorMessage(null);
      setIsStartingTest(true);
      try {
        let adminMap: QuizRandomizationMap | null = null;
        try {
          const adminStart = await startQuizAttempt(quiz.id, {
            studentId: 'admin',
            studentName: studentName.trim() || 'Teacher Admin',
            isAdmin: true,
          });
          adminMap = parseRandomizationMap(adminStart?.randomizationMap);
        } catch {
          // fallback to local CSPRNG map
        }
        if (!adminMap || !validateQuizRandomizationMap(quiz.questions, adminMap).valid) {
          adminMap = buildQuizRandomizationMap(quiz.questions);
        }
        const adminCheck = validateQuizRandomizationMap(quiz.questions, adminMap);
        if (!adminCheck.valid) {
          setErrorMessage('Unable to prepare a valid question sequence. Please verify that every question has a unique ID.');
          return;
        }
        writeLocalRandMap(randStorageKey, adminMap);
        setRandomizationMap(adminMap);
        const nowMs = Date.now();
        if (hasTimeLimit) {
          endTimeMsRef.current = nowMs + initialSeconds * 1000;
          setSecondsRemaining(initialSeconds);
        }
        try {
          sessionStorage.setItem(startedStorageKey, 'true');
          sessionStorage.setItem(startTimeStorageKey, String(nowMs));
        } catch {}
        setActiveQuestionIndex(0);
        setIsTestStarted(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (adminErr: any) {
        setErrorMessage(adminErr?.message || 'Unable to prepare examination sequence safely.');
      } finally {
        setIsStartingTest(false);
      }
      return;
    }

    if (!studentName.trim()) {
      setNameError('Please enter your full name before starting the assessment.');
      return;
    }
    setNameError(null);
    setErrorMessage(null);
    setIsStartingTest(true);

    // Call startQuizAttempt to lock test, enforce no-retest rule, and obtain persistent per-attempt randomizationMap
    try {
      const startRes = await startQuizAttempt(quiz.id, {
        studentId: effectiveStudentId,
        studentName: studentName.trim(),
        classId: effectiveClassId,
      });

      if (!startRes.allowed) {
        if (startRes.status === 'submitted') {
          clearLocalQuizState();
          const refreshed = await fetchQuizAttemptStatus(quiz.id, effectiveStudentId, effectiveClassId).catch(() => null);
          if (refreshed) setAttemptStatus(refreshed);
        }
        setErrorMessage(startRes.error || 'You have already started or submitted this assessment. Retests are restricted.');
        return;
      }

      // Persist & validate authoritative randomization map (never regenerate when resuming)
      const serverProvidedMap = parseRandomizationMap(startRes.randomizationMap);
      const localCachedMap = readLocalRandMap(randStorageKey);
      const resolvedMap = serverProvidedMap || localCachedMap || buildQuizRandomizationMap(quiz.questions);
      const mapCheck = validateQuizRandomizationMap(quiz.questions, resolvedMap);
      if (!mapCheck.valid) {
        setErrorMessage(
          `Examination integrity validation failed (${mapCheck.errors[0] || 'invalid sequence'}). Please refresh or ask your teacher to reset this attempt.`
        );
        return;
      }
      writeLocalRandMap(randStorageKey, resolvedMap);
      setRandomizationMap(resolvedMap);

      // Restore latest saved draft answers when resuming (server vs local timestamp comparison)
      if (startRes.isResume) {
        const serverUpdatedMs = startRes.updatedAt ? new Date(startRes.updatedAt).getTime() : 0;
        const validServerMs = Number.isFinite(serverUpdatedMs) ? serverUpdatedMs : 0;
        const localDraft = readLocalDraft(draftStorageKey);
        const hasServerDraft = Boolean(startRes.draftAnswers && Object.keys(startRes.draftAnswers).length > 0);
        const hasLocalDraft = Object.keys(localDraft.answers).length > 0;

        if (hasServerDraft && (!hasLocalDraft || validServerMs > localDraft.updatedAt)) {
          const split = splitDraftFields(startRes.draftAnswers);
          const restoredTs = validServerMs || Date.now();
          skipNextAutoSaveRef.current = true;
          writeLocalDraft(draftStorageKey, split.cleanAnswers, restoredTs, split.optionSelections, split.subOptionSelections);
          answersUpdatedAtRef.current = restoredTs;
          isDraftDirtyRef.current = false;
          latestAnswersRef.current = split.cleanAnswers;
          latestOptionSelectionsRef.current = split.optionSelections;
          latestSubOptionSelectionsRef.current = split.subOptionSelections;
          setAnswers(split.cleanAnswers);
          setOptionSelections(split.optionSelections);
          setSubOptionSelections(split.subOptionSelections);
        } else if (hasLocalDraft) {
          isDraftDirtyRef.current = true;
        }
      }

      const authoritativeStartMs = startRes.startedAt ? new Date(startRes.startedAt).getTime() : Date.now();
      const validStartMs = Number.isNaN(authoritativeStartMs) ? Date.now() : authoritativeStartMs;

      try {
        sessionStorage.setItem(startedStorageKey, 'true');
        localStorage.setItem(startedStorageKey, 'true');
        sessionStorage.setItem(`quiz_started_${quiz.id}`, 'true');
        sessionStorage.setItem(startTimeStorageKey, String(validStartMs));
        localStorage.setItem(startTimeStorageKey, String(validStartMs));
        if (startRes.attemptId) {
          sessionStorage.setItem(attemptIdStorageKey, startRes.attemptId);
          localStorage.setItem(attemptIdStorageKey, startRes.attemptId);
        }
      } catch {}

      if (hasTimeLimit) {
        if (startRes.isResume) {
          const elapsedSec = Math.floor((Date.now() - validStartMs) / 1000);
          const remaining = Math.max(30, initialSeconds - elapsedSec);
          endTimeMsRef.current = Date.now() + remaining * 1000;
          setSecondsRemaining(remaining);
        } else {
          endTimeMsRef.current = Date.now() + initialSeconds * 1000;
          setSecondsRemaining(initialSeconds);
        }
      }
      setIsTestStarted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to start assessment. Please check your connection and try again.');
    } finally {
      setIsStartingTest(false);
    }
  };

  // Timer countdown effect - wall-clock deadline synchronized so background tabs never drift
  useEffect(() => {
    if (!isTestStarted || !hasTimeLimit || isSubmitting) return;

    if (endTimeMsRef.current === null) {
      endTimeMsRef.current = Date.now() + secondsRemaining * 1000;
    }

    const syncClock = () => {
      if (endTimeMsRef.current === null) return;
      const rem = Math.max(0, Math.ceil((endTimeMsRef.current - Date.now()) / 1000));
      setSecondsRemaining(rem);
    };

    syncClock();
    const interval = setInterval(syncClock, 1000);
    document.addEventListener('visibilitychange', syncClock);
    window.addEventListener('focus', syncClock);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', syncClock);
      window.removeEventListener('focus', syncClock);
    };
  }, [isTestStarted, hasTimeLimit, isSubmitting]);

  // Handle auto-submission when timer hits 0
  useEffect(() => {
    if (isTestStarted && hasTimeLimit && secondsRemaining === 0 && !autoSubmittedRef.current && !isSubmitting) {
      autoSubmittedRef.current = true;
      setTimeUpNotified(true);
      submitAssessment(true);
    }
  }, [secondsRemaining, isTestStarted, hasTimeLimit, isSubmitting]);

  // Ephemeral randomized quiz view during active examination (never mutates teacher's original quiz)
  const displayQuiz = useMemo(() => {
    if (!isTestStarted || !randomizationMap) return quiz;
    return applyQuizRandomization(quiz, randomizationMap);
  }, [quiz, randomizationMap, isTestStarted]);

  // Mandatory pre-display validation verifying exact 1-to-1 question & option integrity
  const randomizationValidation = useMemo(() => {
    if (!isTestStarted) return { valid: true, errors: [] as string[] };
    if (!randomizationMap) {
      return { valid: false, errors: ['Randomization sequence has not been loaded for this attempt.'] };
    }
    if (attemptStatus.randomizationError) {
      return { valid: false, errors: [attemptStatus.randomizationError] };
    }
    return validateRandomizedQuiz(quiz, randomizationMap, displayQuiz);
  }, [isTestStarted, randomizationMap, attemptStatus.randomizationError, quiz, displayQuiz]);

  // Calculate answered count
  const answeredCount = useMemo(() => {
    return displayQuiz.questions.reduce((count, q) => {
      const val = answers[q.id];
      if (val !== undefined && val !== null && val !== '') {
        if (typeof val === 'object') {
          const hasVal = Object.values(val).some(v => v !== undefined && v !== null && String(v).trim() !== '');
          return hasVal ? count + 1 : count;
        }
        return count + 1;
      }
      return count;
    }, 0);
  }, [displayQuiz.questions, answers]);

  const unansweredCount = displayQuiz.questions.length - answeredCount;

  // Format seconds to mm:ss
  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isTimeCritical = hasTimeLimit && secondsRemaining <= 60 && secondsRemaining > 0;
  const isTimeWarning = hasTimeLimit && secondsRemaining <= 300 && secondsRemaining > 60;

  // Final Assessment Submission (synchronous lock + idempotent retry-safe + confirmed server state before finalizing)
  const submitAssessment = async (_isAutoSubmit = false) => {
    if (isSubmittingRef.current || isSubmitting) return;
    isSubmittingRef.current = true;

    if (debounceSaveTimerRef.current) {
      clearTimeout(debounceSaveTimerRef.current);
      debounceSaveTimerRef.current = null;
    }

    setShowConfirmModal(false);
    setIsSubmitting(true);
    setSubmissionStage('submitting');
    setErrorMessage(null);

    const targetStudentId = isAdmin
      ? `admin_${Date.now()}`
      : effectiveStudentId;

    let stableAttemptId = '';
    try {
      stableAttemptId = sessionStorage.getItem(attemptIdStorageKey) || localStorage.getItem(attemptIdStorageKey) || '';
      if (!stableAttemptId) {
        stableAttemptId = `att-${quiz.id}-${targetStudentId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        sessionStorage.setItem(attemptIdStorageKey, stableAttemptId);
        localStorage.setItem(attemptIdStorageKey, stableAttemptId);
      }
    } catch {
      stableAttemptId = `att-${quiz.id}-${targetStudentId}-${Date.now()}`;
    }

    const answerSnapshot = { ...latestAnswersRef.current };
    const optionSelectionsSnapshot = { ...latestOptionSelectionsRef.current };
    const subOptionSelectionsSnapshot = { ...latestSubOptionSelectionsRef.current };

    try {
      const result = await evaluateQuizSubmission(
        {
          quizId: quiz.id,
          studentName: studentName.trim() || (isAdmin ? 'Teacher Admin' : 'Student'),
          studentRoll: (currentStudent?.rollNo || studentRoll.trim() || (isAdmin ? 'ADMIN' : '1')),
          studentId: targetStudentId,
          attemptId: stableAttemptId,
          classId: effectiveClassId || quiz.classId,
          isAdmin,
          studentAnswers: answerSnapshot,
          studentOptionSelections: optionSelectionsSnapshot,
          studentSubOptionSelections: subOptionSelectionsSnapshot,
        },
        {
          onRetry: () => setSubmissionStage('retrying'),
        }
      );

      // Only mark as submitted and clear local drafts AFTER server confirms save success
      if (result.success && result.evaluation) {
        setSubmissionStage('confirmed');
        clearLocalQuizState();
        skipNextAutoSaveRef.current = true;
        isDraftDirtyRef.current = false;
        latestAnswersRef.current = {};
        latestOptionSelectionsRef.current = {};
        latestSubOptionSelectionsRef.current = {};
        setAnswers({});
        setOptionSelections({});
        setSubOptionSelections({});
        setRandomizationMap(null);

        setTimeout(() => {
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          setSubmissionStage('idle');
          onEvaluationComplete(result.evaluation);
        }, 350);
      } else {
        throw new Error('Submission response was incomplete — please retry safely.');
      }
    } catch (err: any) {
      console.error('Submission error:', err);
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setSubmissionStage('error');
      setErrorMessage(
        err.message || 'Temporary connection issue while submitting. Your answers are safely saved — click Retry Submission below.'
      );
      // Persist latest draft answers to PostgreSQL so teacher monitoring sees/can finalize them even if network retries fail
      isDraftDirtyRef.current = true;
      void flushDraftToServer();
    }
  };

  // =========================================================================
  // VIEW 1: PRE-TEST LOBBY & INSTRUCTIONS (Timer NOT started yet)
  // =========================================================================
  if (!isTestStarted) {
    const isAlreadySubmitted = !isAdmin && attemptStatus.hasAttempted && attemptStatus.status === 'submitted';
    const isAlreadyInProgress = !isAdmin && attemptStatus.hasAttempted && attemptStatus.status === 'in_progress';

    return (
      <div className="max-w-3xl mx-auto px-2 sm:px-6 py-0.5 sm:py-1.5 space-y-3 animate-in fade-in duration-200">

        {/* IN-PROGRESS RESUME BANNER */}
        {isAlreadyInProgress && !isAlreadySubmitted && (
          <div className="bg-[var(--accent-soft)] border border-[var(--accent)]/25 p-4 rounded-2xl flex items-start gap-3 shadow-xs">
            <Clock className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <h4 className="text-xs font-bold text-[var(--ink)]">
                Assessment In Progress
              </h4>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed break-words">
                You have an active examination in progress. Even if your power or internet went out, your previously saved answers and question order are safely preserved. Click <strong className="text-[var(--accent)]">"Resume Assessment"</strong> below to continue and submit (unsubmitted tests auto-submit after 24 hours).
              </p>
            </div>
          </div>
        )}

        {/* ALREADY ATTEMPTED BLOCKING BANNER */}
        {isAlreadySubmitted ? (
          <div className="bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-8 space-y-5 sm:space-y-6 text-center shadow-lg rounded-3xl">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto rounded-2xl">
              <ShieldAlert className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-lg sm:text-2xl font-bold text-[var(--ink)]">
                Assessment Already Completed
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] max-w-md mx-auto break-words">
                Student <strong className="text-[var(--ink)]">{currentStudent?.name || studentName || studentRoll}</strong> has already submitted this examination. Retests are strictly restricted to preserve exam integrity.
              </p>
            </div>

            {attemptStatus.submission && (
              <div className="p-4 bg-[var(--surface-higher)]/70 border border-[var(--border)] max-w-sm mx-auto flex items-center justify-around gap-2 font-mono rounded-2xl">
                <div className="min-w-0">
                  <span className="text-[10px] text-[var(--ink-muted)] uppercase tracking-wider block">Total Marks</span>
                  <div className="text-base sm:text-lg font-bold text-[var(--ink)]">
                    {attemptStatus.submission.totalScore} / {attemptStatus.submission.maxScore}
                  </div>
                </div>
                <div className="h-8 w-px bg-[var(--border)] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] text-[var(--ink-muted)] uppercase tracking-wider block">Percentage</span>
                  <div className="text-base sm:text-lg font-bold text-[var(--accent)]">
                    {attemptStatus.submission.maxScore
                      ? Math.round((attemptStatus.submission.totalScore / attemptStatus.submission.maxScore) * 100)
                      : 0}%
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 pt-2">
              {attemptStatus.submission?.aiEvaluation && (
                <button
                  type="button"
                  onClick={() => onEvaluationComplete(attemptStatus.submission.aiEvaluation)}
                  className="btn btn-primary w-full sm:w-auto py-2.5 px-5 text-xs justify-center rounded-full"
                >
                  <Eye className="w-4 h-4 mr-1.5 shrink-0" />
                  <span>View My Scored Answer Paper</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="btn w-full sm:w-auto py-2.5 px-6 text-xs justify-center rounded-full"
              >
                Exit
              </button>
            </div>
          </div>
        ) : (
          /* PRE-TEST LOBBY CARD */
          <div className="bg-[var(--surface)] border border-[var(--border)] p-3.5 sm:p-5 space-y-3 shadow-lg rounded-2xl sm:rounded-3xl max-w-3xl mx-auto overflow-hidden">
            {/* Header with inline Exit button */}
            <div className="space-y-1 border-b border-[var(--border)] pb-2.5 min-w-0">
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 pt-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 border border-[var(--accent)]/25 rounded-full font-bold">
                    {quiz.subject}
                  </span>
                  <span className="text-[var(--ink-muted)]">•</span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {quiz.questions.length} Questions
                  </span>
                  <span className="text-[var(--ink-muted)]">•</span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {quiz.totalPoints} Total Marks
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onBack}
                  className="btn py-1 px-3 min-h-[30px] text-xs rounded-full cursor-pointer shrink-0"
                  title="Exit to assessments"
                >
                  <ArrowLeft className="w-3.5 h-3.5 mr-1 shrink-0" />
                  <span>Exit</span>
                </button>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-[var(--ink)] tracking-tight break-words">
                {quiz.title}
              </h1>
              {quiz.description && (
                <p className="text-xs text-[var(--ink-muted)] leading-snug line-clamp-2 break-words">
                  {quiz.description}
                </p>
              )}
            </div>

            {/* Assessment Quick Stats */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-3 p-2.5 sm:p-3 bg-[var(--surface-higher)]/70 border border-[var(--border)] rounded-2xl">
              <div className="text-center space-y-0.5 min-w-0 px-0.5">
                <span className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-wider text-[var(--ink-muted)] block truncate">
                  Questions
                </span>
                <div className="text-xs xs:text-sm sm:text-base font-bold text-[var(--ink)] flex items-center justify-center gap-1 sm:gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--accent)] shrink-0" />
                  <span>{quiz.questions.length}</span>
                </div>
              </div>

              <div className="text-center space-y-0.5 border-x border-[var(--border)] min-w-0 px-1">
                <span className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-wider text-[var(--ink-muted)] block truncate">
                  Total Marks
                </span>
                <div className="text-xs xs:text-sm sm:text-base font-bold text-[var(--ink)] flex items-center justify-center gap-1 sm:gap-1.5">
                  <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--accent)] shrink-0" />
                  <span>{quiz.totalPoints}</span>
                </div>
              </div>

              <div className="text-center space-y-0.5 min-w-0 px-0.5">
                <span className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-wider text-[var(--ink-muted)] block truncate">
                  {hasTimeLimit ? 'Time Limit' : 'Exam Mode'}
                </span>
                <div className="text-xs xs:text-sm sm:text-base font-bold text-[var(--ink)] flex items-center justify-center gap-1 sm:gap-1.5 min-w-0">
                  {hasTimeLimit ? (
                    <>
                      <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
                      <span className="truncate">{quiz.timeLimitMinutes}m</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 shrink-0" />
                      <span className="truncate">Self-Paced</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300 rounded-2xl">
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{errorMessage}</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    If you believe this is an error, please ask your teacher to grant a retest permission.
                  </p>
                </div>
              </div>
            )}

            {/* Student Identifier / Account Verification */}
            <form onSubmit={handleStartTest} className="space-y-3">
              {isAdmin ? (
                /* Administrator Preview Banner - No Student ID or Password Needed */
                <div className="p-3 bg-[var(--accent-soft)] border border-[var(--accent)]/25 rounded-2xl">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 flex items-center justify-center font-bold shrink-0">
                      <ShieldAlert className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-xs sm:text-sm text-[var(--ink)]">Teacher Administrator Mode</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/25">
                          Unlimited Retakes
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-[var(--ink-muted)] mt-0.5">
                        You can take, test, and retake this examination as many times as you like. No student ID or password required.
                      </p>
                    </div>
                  </div>
                </div>
              ) : currentStudent ? (
                /* Logged in student card */
                <div className="p-4 bg-[var(--surface-higher)]/70 border border-[var(--accent)]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 flex items-center justify-center font-bold rounded-2xl shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[var(--ink)] text-xs sm:text-sm truncate">{currentStudent.name}</span>
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25 rounded-full shrink-0">
                          Verified Student
                        </span>
                      </div>
                      <p className="font-mono text-xs text-[var(--ink-muted)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>Roll No: <strong className="text-[var(--accent)]">{currentStudent.rollNo || '-'}</strong></span>
                        <span aria-hidden="true">•</span>
                        <span className="truncate">Student ID: <strong className="text-[var(--ink)]">{currentStudent.studentId}</strong></span>
                      </p>
                    </div>
                  </div>

                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer self-start sm:self-center shrink-0"
                    >
                      Switch Account
                    </button>
                  )}
                </div>
              ) : (
                /* Guest Student input form */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] block">
                      Student Full Name <span className="text-amber-500">*</span>
                    </label>
                    {onOpenAuth && (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5 shrink-0" />
                        <span>Have an ID/Password? Sign In</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="relative">
                        <User className="w-4 h-4 text-[var(--ink-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={studentName}
                          onChange={(e) => {
                            setStudentName(e.target.value);
                            if (nameError) setNameError(null);
                          }}
                          placeholder="Your Full Name"
                          className="w-full input-with-left-icon !pl-11 pr-4 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--accent)] text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 outline-none transition rounded-full"
                        />
                      </div>
                      {nameError && <p className="text-[11px] font-medium text-rose-500 mt-1 px-2">{nameError}</p>}
                    </div>

                    <div>
                      <div className="relative">
                        <Hash className="w-4 h-4 text-[var(--ink-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={studentRoll}
                          onChange={(e) => setStudentRoll(e.target.value)}
                          placeholder="Roll Number (e.g. 1A, 2B, 15)"
                          className="w-full input-with-left-icon !pl-11 pr-4 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--accent)] font-mono text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 outline-none transition rounded-full"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Examination Rules & How to Use Guide */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
                {/* Examination Rules */}
                <div className="p-3 bg-amber-500/10 border border-amber-500/25 space-y-1.5 rounded-2xl">
                  <div className="text-[11px] font-bold flex items-center gap-1.5 text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    {hasTimeLimit ? <Clock className="w-3.5 h-3.5 shrink-0" /> : <BookOpen className="w-3.5 h-3.5 shrink-0" />}
                    <span>{hasTimeLimit ? 'Timer & Test Rules' : 'Examination Rules'}</span>
                  </div>
                  <ul className="text-[11.5px] text-[var(--ink-muted)] space-y-1 leading-snug">
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                      <span>
                        {hasTimeLimit ? (
                          <>
                            <strong className="text-[var(--ink)]">Timer ({quiz.timeLimitMinutes} min):</strong> Starts when you click <strong className="text-[var(--ink)]">Start</strong> and auto-submits at <strong className="text-[var(--ink)]">00:00</strong>.
                          </>
                        ) : (
                          <>
                            <strong className="text-[var(--ink)]">No Countdown Limit:</strong> Take your time carefully reviewing all questions before submitting.
                          </>
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                      <span>
                        <strong className="text-[var(--ink)]">Single Attempt:</strong> Student attempts lock once started and cannot be retaken without reset.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                      <span>
                        <strong className="text-[var(--ink)]">Auto-Save:</strong> Answers save automatically as you work.
                      </span>
                    </li>
                  </ul>
                </div>

                {/* How to Use Guide */}
                <div className="p-3 bg-[var(--surface-higher)]/70 border border-[var(--border)] space-y-1.5 rounded-2xl">
                  <div className="text-[11px] font-bold flex items-center gap-1.5 text-[var(--accent)] uppercase tracking-wider">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>How to Use This Test</span>
                  </div>
                  <ul className="text-[11.5px] text-[var(--ink-muted)] space-y-1 leading-snug">
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
                      <span>
                        Use <strong className="text-[var(--ink)]">Previous / Next</strong> or tap any number in the <strong className="text-[var(--ink)]">Question Palette</strong> to jump to a question.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
                      <span>
                        Tap <strong className="text-[var(--ink)]">Flag</strong> on tricky questions to mark them for review later.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
                      <span>
                        Click <strong className="text-[var(--ink)]">Finish &amp; Submit</strong> in the top bar when ready to submit.
                      </span>
                    </li>
                  </ul>
                  <div className="pt-1.5 border-t border-[var(--border)] flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px]">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <span className="w-2.5 h-2.5 rounded bg-emerald-500/25 border border-emerald-500/60 inline-block" />
                      Answered
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                      <span className="w-2.5 h-2.5 rounded bg-amber-500/20 border border-amber-500/50 inline-block" />
                      Flagged
                    </span>
                    <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                      <span className="w-2.5 h-2.5 rounded bg-[var(--input-bg)] border border-[var(--border)] inline-block" />
                      Unanswered
                    </span>
                  </div>
                </div>
              </div>

              {/* Start Button */}
              <div className="pt-0.5">
                <button
                  type="submit"
                  disabled={isStartingTest || (!isAdmin && checkingAttempt)}
                  className="btn btn-primary w-full min-h-[42px] h-auto py-2 px-5 text-xs sm:text-sm justify-center text-center whitespace-normal leading-snug rounded-full disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current mr-1.5 shrink-0" />
                  <span>
                    {isStartingTest
                      ? 'Preparing Examination...'
                      : isAlreadyInProgress
                      ? 'Resume Assessment & Continue Test'
                      : isAdmin
                      ? 'Start Test as Admin (Unlimited Retakes)'
                      : hasTimeLimit
                      ? 'Start Assessment & Begin Timer'
                      : 'Start Assessment'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: ACTIVE ASSESSMENT SCREEN (User-Friendly UI with Question Navigator)
  // =========================================================================
  if (checkingAttempt && !randomizationMap) {
    return (
      <div className="max-w-2xl mx-auto px-3 sm:px-6 py-10 animate-in fade-in duration-200">
        <div className="bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 rounded-3xl text-center space-y-4 shadow-xl">
          <RefreshCw className="w-8 h-8 animate-spin text-[var(--accent)] mx-auto" />
          <div className="space-y-1">
            <h3 className="font-bold text-base text-[var(--ink)]">
              Restoring Your Examination Sequence...
            </h3>
            <p className="font-mono text-xs text-[var(--ink-muted)]">
              Verifying question integrity and saved responses before opening the paper.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!randomizationValidation.valid) {
    return (
      <div className="max-w-2xl mx-auto px-3 sm:px-6 py-10 animate-in fade-in duration-200">
        <div className="bg-[var(--surface)] border border-amber-500/35 p-5 sm:p-8 rounded-3xl space-y-5 shadow-xl text-[var(--ink)]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0 rounded-2xl">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="font-bold text-base text-[var(--ink)]">
                Examination Integrity Check Failed
              </h3>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                To prevent duplicate, missing, or mismatched questions, this examination paper was safely blocked before display. Please re-verify your session or ask your teacher to review or reset this attempt.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-2xl font-mono text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
            {randomizationValidation.errors.slice(0, 3).map((err, idx) => (
              <div key={idx}>• {err}</div>
            ))}
          </div>

          <div className="flex flex-col-reverse xs:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                if (isAdmin) clearLocalQuizState();
                setIsTestStarted(false);
                onBack();
              }}
              className="btn flex-1 py-2.5 text-xs justify-center rounded-full cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" />
              <span>Exit to Tests</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  sessionStorage.removeItem(randStorageKey);
                  localStorage.removeItem(randStorageKey);
                } catch {}
                if (isAdmin) {
                  setIsTestStarted(false);
                  setRandomizationMap(null);
                  return;
                }
                setCheckingAttempt(true);
                try {
                  const res = await fetchQuizAttemptStatus(quiz.id, effectiveStudentId, effectiveClassId);
                  setAttemptStatus(res);
                  const serverMap = parseRandomizationMap(res.randomizationMap);
                  if (serverMap && validateQuizRandomizationMap(quiz.questions, serverMap).valid) {
                    writeLocalRandMap(randStorageKey, serverMap);
                    setRandomizationMap(serverMap);
                  } else {
                    setRandomizationMap(null);
                  }
                } catch {
                  // stay safely in error view
                } finally {
                  setCheckingAttempt(false);
                }
              }}
              className="btn btn-primary flex-1 py-2.5 text-xs justify-center rounded-full cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1" />
              <span>Re-verify Examination</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const safeQuestionIndex = Math.min(
    Math.max(0, activeQuestionIndex),
    Math.max(0, displayQuiz.questions.length - 1)
  );
  const currentQuestion = displayQuiz.questions[safeQuestionIndex] || displayQuiz.questions[0];
  const isLastQuestion = safeQuestionIndex === displayQuiz.questions.length - 1;
  const isFlagged = Boolean(flaggedQuestions[currentQuestion?.id]);
  const totalQuestionsCount = displayQuiz.questions.length;
  const progressPercentage = totalQuestionsCount > 0 ? Math.round((answeredCount / totalQuestionsCount) * 100) : 0;

  return (
    <div className="max-w-5xl xl:max-w-6xl 2xl:max-w-7xl mx-auto px-1.5 xs:px-3 sm:px-6 lg:px-8 py-1 sm:py-2 space-y-2.5 sm:space-y-3 animate-in fade-in duration-200">
      {/* Sticky Countdown & Progress Header */}
      <div className="sticky top-1.5 sm:top-2 z-30 bg-[var(--surface)]/95 backdrop-blur-md px-3.5 sm:px-4 py-2 sm:py-2.5 text-[var(--ink)] border border-[var(--border)] flex flex-col gap-1.5 sm:gap-2 shadow-lg rounded-2xl sm:rounded-3xl">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2 lg:gap-3">
          {/* Student & Quiz info */}
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-[var(--accent)] font-mono tabular-nums flex items-center justify-center font-bold text-xs rounded-full shrink-0 mt-0.5 sm:mt-0">
              Q{safeQuestionIndex + 1}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-bold text-[var(--ink)] leading-snug break-words">
                {quiz.title}
              </div>
              <div className="font-mono tabular-nums text-[9.5px] sm:text-[10px] text-[var(--ink-muted)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                <span className="shrink-0">Step {safeQuestionIndex + 1} of {totalQuestionsCount}</span>
                <span
                  title={
                    isAdmin
                      ? 'Taking assessment as Teacher Admin'
                      : `${studentName || 'Student'}${
                          currentStudent?.studentId
                            ? ` • ID: ${currentStudent.studentId}`
                            : studentRoll
                            ? ` • Roll: ${studentRoll}`
                            : ''
                        }`
                  }
                  className="inline-flex items-center gap-1 min-w-0 max-w-full sm:max-w-[340px] lg:max-w-[380px] px-2 py-0.5 bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25 rounded-full font-semibold"
                >
                  {isAdmin ? (
                    <ShieldAlert className="w-3 h-3 shrink-0" />
                  ) : (
                    <User className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate min-w-0">
                    {isAdmin ? 'Teacher Admin' : studentName || 'Student'}
                  </span>
                  {!isAdmin && (currentStudent?.studentId || studentRoll) && (
                    <span className="shrink-0 opacity-85">
                      · {currentStudent?.studentId || `Roll ${studentRoll}`}
                    </span>
                  )}
                </span>
                {!isAdmin && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[9.5px] shrink-0 ${
                      saveStatus === 'saving'
                        ? 'text-[var(--accent)]'
                        : saveStatus === 'offline' || saveStatus === 'error'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    <span aria-hidden="true">·</span>
                    <span>
                      {saveStatus === 'saving'
                        ? 'Saving...'
                        : saveStatus === 'offline'
                        ? 'Offline (saved locally)'
                        : saveStatus === 'error'
                        ? 'Saved locally'
                        : 'All answers saved'}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Timer & Guide / Exit / Submit buttons */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full lg:w-auto justify-between lg:justify-end shrink-0 pt-1.5 lg:pt-0 border-t border-[var(--border)] lg:border-t-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowExitConfirmModal(true)}
                className="btn min-h-[32px] py-1 px-3 text-xs rounded-full cursor-pointer disabled:opacity-50"
                title="Exit assessment and return to test list"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1 shrink-0" />
                <span>Exit</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGuideModal(true)}
                className="btn min-h-[32px] py-1 px-2.5 text-xs rounded-full cursor-pointer"
                title={hasTimeLimit ? 'Test Rules, Timer & How to Use Guide' : 'Test Rules & How to Use Guide'}
                aria-label="Test Rules & Guide"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="hidden xs:inline ml-1">Guide</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {hasTimeLimit && (
                <div
                  className={`flex items-center gap-1.5 px-3 py-1 min-h-[32px] font-mono tabular-nums font-bold text-xs sm:text-sm border shrink-0 rounded-full ${
                    isTimeCritical
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/35 animate-pulse'
                      : isTimeWarning
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35'
                      : 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/25'
                  }`}
                  title="Remaining test time"
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  <span>{formatTime(secondsRemaining)}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowConfirmModal(true)}
                className="btn btn-primary min-h-[32px] py-1 px-3.5 text-xs shrink-0 rounded-full cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 mr-1 shrink-0" />
                <span className="hidden xs:inline">Finish &amp; </span>
                <span>{isSubmitting ? 'Submitting...' : 'Submit'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Submission Recovery Banner in Active Exam View (if network hiccups during Submit/Time-Up) */}
      {errorMessage && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-[var(--ink)] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[var(--ink)]">Submission Needs Retry (Your Answers Are Saved)</p>
              <p className="text-rose-600 dark:text-rose-300 font-mono text-[11px]">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => submitAssessment(timeUpNotified)}
            className="btn btn-primary py-2 px-4 text-xs font-bold rounded-full shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isSubmitting ? 'animate-spin' : ''}`} />
            <span>Retry Submission Now</span>
          </button>
        </div>
      )}

      {/* Main Test Grid: Left Question Sheet + Right Question Palette */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
        {/* Left Column: Active Question Workspace */}
        <div className="lg:col-span-8 space-y-3 min-w-0">
          <div
            key={currentQuestion.id}
            className="bg-[var(--surface)] border border-[var(--border)] p-3.5 sm:p-4 lg:p-5 space-y-2.5 sm:space-y-3 rounded-2xl sm:rounded-3xl shadow-md overflow-hidden min-w-0"
          >
            {/* Question Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 border border-[var(--accent)]/25 rounded-full font-bold">
                  Question {safeQuestionIndex + 1} of {displayQuiz.questions.length}
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)] bg-[var(--surface-higher)] px-2.5 py-0.5 border border-[var(--border)] rounded-full">
                  {currentQuestion.points || 1} {(currentQuestion.points || 1) === 1 ? 'Mark' : 'Marks'}
                </span>
              </div>

              {/* Bookmark / Flag toggle */}
              <button
                type="button"
                onClick={() => toggleFlagQuestion(currentQuestion.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] text-[11px] font-mono uppercase tracking-wider transition cursor-pointer border rounded-full ${
                  isFlagged
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35 font-bold'
                    : 'bg-[var(--surface-higher)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]'
                }`}
              >
                {isFlagged ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5 text-amber-500" />
                    <span>Flagged</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    <span>Flag</span>
                  </>
                )}
              </button>
            </div>

            {/* Question Prompt */}
            <div className="space-y-2 min-w-0">
              <h3 className="text-sm sm:text-[15px] font-medium text-[var(--ink)] leading-snug break-words">
                {cleanQuestionPrompt(currentQuestion.questionText || (currentQuestion as any).question)}
              </h3>

              {/* Image Preview if provided */}
              {currentQuestion.imageUrl && (
                <div className="border border-[var(--border)] bg-[var(--surface-higher)]/70 max-h-48 sm:max-h-52 flex flex-col items-center justify-center p-2 space-y-1 rounded-2xl overflow-hidden">
                  <img
                    key={currentQuestion.id}
                    src={currentQuestion.imageUrl}
                    alt={`Question ${safeQuestionIndex + 1} reference figure`}
                    loading="eager"
                    decoding="async"
                    className="max-h-36 sm:max-h-40 object-contain border border-[var(--border)] bg-[var(--surface)] rounded-xl"
                  />
                  <span className="font-mono text-[9.5px] text-[var(--ink-muted)] uppercase tracking-wider">
                    Figure: Reference Diagram
                  </span>
                </div>
              )}
            </div>

            {/* Answer Input Render based on question type */}
            <div className="pt-0.5 lg:max-h-[calc(100vh-340px)] lg:overflow-y-auto pr-0.5">
              {renderQuestionInput(
                currentQuestion,
                answers[currentQuestion.id],
                (val) => handleSetAnswer(currentQuestion.id, val),
                (blankId, val) => handleSetBlankItemAnswer(currentQuestion.id, blankId, val),
                (left, right) => handleMatchPair(currentQuestion.id, left, right),
                (subId, val) => handleSetSubAnswer(currentQuestion.id, subId, val),
                optionSelections[currentQuestion.id],
                (optionId, text) => handleSelectMcqOption(currentQuestion.id, optionId, text),
                subOptionSelections[currentQuestion.id],
                (subKey, optionId, text) => handleSelectSubMcqOption(currentQuestion.id, subKey, optionId, text)
              )}
            </div>

            {/* Navigation Buttons: Previous / Next / Submit */}
            <div className="flex items-center justify-between gap-2 sm:gap-3 pt-2.5 sm:pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                disabled={safeQuestionIndex === 0}
                onClick={() => {
                  if (isDraftDirtyRef.current) flushDraftToServer();
                  setActiveQuestionIndex((prev) => Math.max(0, prev - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="btn flex-1 xs:flex-none justify-center min-h-[38px] py-1.5 px-4 text-xs font-semibold rounded-full disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 mr-1 shrink-0" />
                <span>Previous</span>
              </button>

              {isLastQuestion ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (isDraftDirtyRef.current) flushDraftToServer();
                    setShowConfirmModal(true);
                  }}
                  className="btn btn-primary flex-1 xs:flex-none justify-center min-h-[38px] py-1.5 px-4 sm:px-5 text-xs font-bold rounded-full cursor-pointer disabled:opacity-50"
                >
                  <span>Review &amp; Submit</span>
                  <Send className="w-3.5 h-3.5 ml-1.5 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (isDraftDirtyRef.current) flushDraftToServer();
                    setActiveQuestionIndex((prev) => Math.min(displayQuiz.questions.length - 1, prev + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="btn btn-primary flex-1 xs:flex-none justify-center min-h-[38px] py-1.5 px-4 sm:px-5 text-xs font-bold rounded-full cursor-pointer"
                >
                  <span>Next Question</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-1.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Question Palette Navigator */}
        <div className="lg:col-span-4 space-y-3 min-w-0">
          <div className="bg-[var(--surface)] border border-[var(--border)] p-3.5 sm:p-4 space-y-3 rounded-2xl sm:rounded-3xl shadow-md">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
              <h4 className="font-bold text-xs sm:text-sm text-[var(--ink)] flex items-center gap-1.5">
                <Grid className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Question Palette</span>
              </h4>
              <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase tracking-wider">
                {displayQuiz.questions.length} Items
              </span>
            </div>

            {/* Palette Grid */}
            <div className="grid grid-cols-5 xs:grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 max-h-44 overflow-y-auto p-0.5">
              {displayQuiz.questions.map((q, idx) => {
                const isAnswered =
                  answers[q.id] !== undefined &&
                  answers[q.id] !== null &&
                  answers[q.id] !== '' &&
                  (typeof answers[q.id] !== 'object' || Object.values(answers[q.id]).some((v) => v !== undefined && v !== null && String(v).trim() !== ''));
                const isCurrent = idx === safeQuestionIndex;
                const flagged = Boolean(flaggedQuestions[q.id]);

                let cellStyle = 'bg-[var(--input-bg)] text-[var(--ink-muted)] border-[var(--border)] hover:border-[var(--accent)]/40 rounded-xl';
                if (flagged) {
                  cellStyle = 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/45 font-bold rounded-xl';
                } else if (isAnswered) {
                  cellStyle = 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/55 font-bold rounded-xl';
                }

                if (isCurrent) {
                  cellStyle += isAnswered && !flagged
                    ? ' ring-2 ring-emerald-500 border-emerald-500'
                    : ' ring-2 ring-[var(--accent)] border-[var(--accent)]';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      if (isDraftDirtyRef.current) flushDraftToServer();
                      setActiveQuestionIndex(idx);
                    }}
                    className={`h-8 sm:h-9 font-mono text-xs border flex items-center justify-center transition cursor-pointer relative ${cellStyle}`}
                  >
                    <span>{idx + 1}</span>
                    {flagged && (
                      <span className={`w-1.5 h-1.5 absolute top-1 right-1 rounded-full ${isAnswered ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center gap-x-4 gap-y-1.5 lg:flex-col lg:items-start font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 bg-emerald-500/25 border border-emerald-500/60 inline-block rounded shrink-0" />
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 bg-amber-500/15 border border-amber-500/50 inline-block rounded shrink-0" />
                <span className="text-amber-600 dark:text-amber-400 font-semibold">Flagged ({Object.values(flaggedQuestions).filter(Boolean).length})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 bg-[var(--input-bg)] border border-[var(--border)] inline-block rounded shrink-0" />
                <span>Unanswered ({unansweredCount})</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CONFIRMATION MODAL BEFORE FINAL SUBMIT */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl animate-in zoom-in-95 text-[var(--ink)] rounded-3xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 flex items-center justify-center shrink-0 rounded-2xl">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="font-bold text-base text-[var(--ink)]">Submit Assessment Paper?</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Please review your answering progress before finalizing.
                </p>
              </div>
            </div>

            <div className="p-4 bg-[var(--surface-higher)]/70 border border-[var(--border)] space-y-2 font-mono text-xs rounded-2xl">
              <div className="flex justify-between">
                <span className="text-[var(--ink-muted)]">Answered Questions:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">{answeredCount} of {displayQuiz.questions.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-muted)]">Unanswered Questions:</span>
                <span className={unansweredCount > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-[var(--ink-muted)]'}>
                  {unansweredCount}
                </span>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 p-3.5 border border-amber-500/25 rounded-2xl">
                You have <strong>{unansweredCount} unanswered questions</strong>. You can still return to complete them before submitting.
              </p>
            )}

            <div className="flex flex-col-reverse xs:flex-row gap-2.5 sm:gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="btn flex-1 py-2.5 text-xs justify-center rounded-full cursor-pointer"
              >
                Continue Answering
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitAssessment(false)}
                className="btn btn-primary flex-1 py-2.5 text-xs justify-center rounded-full disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? <span>Grading...</span> : <span>Confirm & Submit</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL BEFORE EXITING TEST */}
      {showExitConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl animate-in zoom-in-95 text-[var(--ink)] rounded-3xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-rose-500/15 text-rose-500 border border-rose-500/30 flex items-center justify-center shrink-0 rounded-2xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="font-bold text-base text-[var(--ink)]">Exit This Assessment?</h3>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  If you exit now, your test responses will not be evaluated and you will return to the Tests dashboard.
                </p>
              </div>
            </div>

            <div className="p-4 bg-[var(--surface-higher)]/70 border border-[var(--border)] space-y-1.5 text-xs rounded-2xl">
              <div className="text-[11px] text-[var(--ink-muted)]">
                You will stay logged in as <strong className="text-[var(--accent)]">{currentStudent?.name || studentName || 'Student'}</strong>.
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                You can return to the test dashboard at any time.
              </div>
            </div>

            <div className="flex flex-col-reverse xs:flex-row gap-2.5 sm:gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirmModal(false)}
                className="btn flex-1 py-2.5 text-xs justify-center rounded-full cursor-pointer"
              >
                Stay & Continue
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirmModal(false);
                  if (isAdmin) clearLocalQuizState();
                  onBack();
                }}
                className="btn py-2.5 px-5 text-xs justify-center rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border border-rose-500/30 cursor-pointer"
              >
                Exit Test
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TEST RULES & HOW-TO-USE GUIDE MODAL */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border)] max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-in zoom-in-95 text-[var(--ink)] rounded-3xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 flex items-center justify-center shrink-0 rounded-2xl">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-[var(--ink)]">Test Rules &amp; How to Use</h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    {hasTimeLimit
                      ? `Timed Assessment • ${quiz.timeLimitMinutes} minutes total (${formatTime(secondsRemaining)} left)`
                      : 'Self-Paced Assessment • No countdown limit'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="btn py-1.5 px-3 text-xs rounded-full cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-2xl space-y-1.5">
                <p className="font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider text-[11px]">
                  {hasTimeLimit ? 'Rules & Timer' : 'Examination Rules'}
                </p>
                <ul className="text-[var(--ink-muted)] space-y-1 leading-relaxed list-disc list-inside">
                  <li>
                    {hasTimeLimit
                      ? `Your ${quiz.timeLimitMinutes}-minute timer auto-submits the assessment when it reaches 00:00.`
                      : 'Take your time carefully reviewing every answer before submitting.'}
                  </li>
                  <li>Your selected answers auto-save continuously as you navigate.</li>
                  <li>Only one official attempt is permitted per student unless reset by your teacher.</li>
                </ul>
              </div>

              <div className="p-3.5 bg-[var(--surface-higher)]/70 border border-[var(--border)] rounded-2xl space-y-2">
                <p className="font-bold text-[var(--accent)] uppercase tracking-wider text-[11px]">
                  Navigation &amp; Palette Guide
                </p>
                <ul className="text-[var(--ink-muted)] space-y-1 leading-relaxed list-disc list-inside">
                  <li>Click any question number in the <strong className="text-[var(--ink)]">Question Palette</strong> to jump directly to it.</li>
                  <li>Use <strong className="text-[var(--ink)]">Flag</strong> on any question you want to double-check before submitting.</li>
                  <li>When finished, click <strong className="text-[var(--ink)]">Finish &amp; Submit</strong> in the top bar.</li>
                </ul>
                <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span className="w-2.5 h-2.5 rounded bg-emerald-500/25 border border-emerald-500/60 inline-block" />
                    Green = Answered
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                    <span className="w-2.5 h-2.5 rounded bg-amber-500/20 border border-amber-500/50 inline-block" />
                    Amber = Flagged
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                    <span className="w-2.5 h-2.5 rounded bg-[var(--input-bg)] border border-[var(--border)] inline-block" />
                    Neutral = Unanswered
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="btn btn-primary w-full py-2.5 text-xs justify-center rounded-full cursor-pointer"
            >
              Back to Test
            </button>
          </div>
        </div>
      )}

      {/* SUBMISSION STATUS OVERLAY */}
      {isSubmitting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm text-[var(--ink)]">
          <div className="bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 max-w-sm w-full text-center space-y-4 shadow-2xl rounded-3xl">
            {submissionStage === 'confirmed' ? (
              <CheckCircle2 className="w-11 h-11 text-emerald-500 mx-auto animate-in zoom-in-95" />
            ) : submissionStage === 'retrying' ? (
              <RefreshCw className="w-10 h-10 animate-spin text-amber-500 mx-auto" />
            ) : (
              <RefreshCw className="w-10 h-10 animate-spin text-[var(--accent)] mx-auto" />
            )}
            <div className="space-y-1.5">
              <h3 className="font-bold text-base text-[var(--ink)]">
                {submissionStage === 'confirmed'
                  ? 'Submission Confirmed & Saved!'
                  : submissionStage === 'retrying'
                  ? 'Connection Interrupted — Retrying...'
                  : 'Submitting & Saving Answers...'}
              </h3>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                {submissionStage === 'confirmed'
                  ? 'Your assessment has been verified and saved on the server. Opening your score report...'
                  : submissionStage === 'retrying'
                  ? 'Your answers remain safely protected. Reconnecting automatically to complete submission...'
                  : 'Recording your answers securely on the server and calculating your score report...'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Helper: Render input controls for different question types
function renderQuestionInput(
  q: QuestionItem,
  currentVal: any,
  onChange: (val: any) => void,
  onBlankChange: (blankId: string, val: string) => void,
  onMatchChange: (left: string, right: string) => void,
  onSubChange?: (subId: string, val: string) => void,
  selectedOptionId?: string,
  onMcqSelect?: (optionId: string, canonicalText: string) => void,
  selectedSubOptionMap?: Record<string, string>,
  onSubMcqSelect?: (subKey: string, optionId: string, canonicalText: string) => void
) {
  // If the question has structured sub-questions (e.g. for picture questions or multi-part diagram tasks)
  const effectiveSubQuestions = (Array.isArray(q.subQuestions) && q.subQuestions.length > 0)
    ? q.subQuestions
    : (Array.isArray((q as any).sub_questions) && (q as any).sub_questions.length > 0)
    ? (q as any).sub_questions
    : null;

  if (effectiveSubQuestions && effectiveSubQuestions.length > 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="font-mono text-xs text-[var(--accent)] font-bold uppercase tracking-wider flex items-center gap-1.5">
            <span>Sub-Questions / Multi-Part Tasks ({effectiveSubQuestions.length})</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
            Total {effectiveSubQuestions.reduce((sum: number, s: any) => sum + (Number(s.points) || 1), 0)} Marks
          </span>
        </div>

        <div className="space-y-3.5">
          {effectiveSubQuestions.map((sq: any, sqIdx: number) => {
            const sqKey = sq.id || `sq_${sqIdx}`;
            const subVal =
              typeof currentVal === 'object' && currentVal !== null
                ? currentVal[sqKey] ?? currentVal[sq.label || ''] ?? currentVal[String(sqIdx)] ?? ''
                : sqIdx === 0 && typeof currentVal === 'string'
                ? currentVal
                : '';
            const isSubMcq = sq.type === 'mcq';
            const sqPts = Number(sq.points) || 1;
            const subOpts = (Array.isArray(sq.randomizedOptions) && sq.randomizedOptions.length > 0)
              ? sq.randomizedOptions
              : (sq.options || ['Option A', 'Option B', 'Option C', 'Option D']).map((opt: any, idx: number) => ({
                  optionId: `opt_${idx}`,
                  origIndex: idx,
                  text: typeof opt === 'string' ? opt : String(opt ?? ''),
                }));
            const subSelOptId = selectedSubOptionMap?.[sqKey] || (sq.id ? selectedSubOptionMap?.[sq.id] : undefined);

            return (
              <div
                key={sqKey}
                className="bg-[var(--surface-higher)]/70 border border-[var(--border)] p-4 rounded-2xl space-y-3 shadow-xs hover:border-[var(--accent)]/35 transition"
              >
                {/* Sub-Question Header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25 font-mono font-bold text-xs shrink-0 mt-0.5">
                      {sq.label || `(${String.fromCharCode(97 + sqIdx)})`}
                    </span>
                    <p className="font-medium text-xs sm:text-sm text-[var(--ink)] leading-relaxed break-words flex-1 min-w-0">
                      {sq.questionText}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[var(--ink-muted)] shrink-0 bg-[var(--surface)] px-2.5 py-0.5 rounded-full border border-[var(--border)]">
                    {sqPts} {sqPts === 1 ? 'Mark' : 'Marks'}
                  </span>
                </div>

                {/* Sub-MCQ choices OR short answer text */}
                {isSubMcq ? (
                  <div className="space-y-2 pt-1">
                    <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase tracking-wider block">
                      Choose one option:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {subOpts.map((optObj: { optionId: string; origIndex: number; text: string }, optIdx: number) => {
                        const isSelected = subSelOptId ? subSelOptId === optObj.optionId : subVal === optObj.text;
                        const optLetter = String.fromCharCode(65 + optIdx);
                        return (
                          <button
                            key={optObj.optionId}
                            type="button"
                            onClick={() => {
                              if (onSubMcqSelect) {
                                onSubMcqSelect(sqKey, optObj.optionId, optObj.text);
                              } else if (onSubChange) {
                                onSubChange(sqKey, optObj.text);
                              }
                            }}
                            className={`p-3 border flex items-center gap-2.5 transition cursor-pointer text-xs rounded-2xl text-left ${
                              isSelected
                                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] shadow-xs font-semibold'
                                : 'bg-[var(--surface)] hover:border-[var(--accent)]/40 border-[var(--border)] text-[var(--ink)]'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                  : 'border-[var(--border)] bg-[var(--input-bg)]'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                            <span className="w-5 h-5 bg-[var(--input-bg)] border border-[var(--border)] text-[9.5px] font-mono font-bold text-[var(--ink-muted)] flex items-center justify-center shrink-0 rounded-lg">
                              {optLetter}
                            </span>
                            <span className="flex-1 min-w-0 leading-snug break-words">{cleanOptionText(optObj.text)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <textarea
                      rows={3}
                      value={subVal}
                      onChange={(e) => onSubChange && onSubChange(sqKey, e.target.value)}
                      placeholder={`Type your response for ${sq.label || `Part ${sqIdx + 1}`}...`}
                      className="w-full p-3.5 bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--accent)] text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 outline-none transition rounded-2xl resize-y"
                    />
                    <div className="flex justify-between font-mono text-[9.5px] text-[var(--ink-muted)] px-1">
                      <span>{subVal.trim() ? `${subVal.trim().split(/\s+/).length} words` : 'Empty response'}</span>
                      <span>Part {sqIdx + 1} of {effectiveSubQuestions.length}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (q.type === 'mcq' || (q.type === 'picture_question' && Array.isArray(q.options) && q.options.length > 0)) {
    const optionsList = (Array.isArray(q.randomizedOptions) && q.randomizedOptions.length > 0)
      ? q.randomizedOptions
      : (q.options || []).map((opt, idx) => ({
          optionId: `opt_${idx}`,
          origIndex: idx,
          text: typeof opt === 'string' ? opt : String(opt ?? ''),
        }));
    return (
      <div className="space-y-1.5 sm:space-y-2">
        {optionsList.map((optObj, idx) => {
          const isSelected = selectedOptionId ? selectedOptionId === optObj.optionId : currentVal === optObj.text;
          return (
            <label
              key={optObj.optionId}
              onClick={() => {
                if (onMcqSelect) {
                  onMcqSelect(optObj.optionId, optObj.text);
                } else {
                  onChange(optObj.text);
                }
              }}
              className={`px-3 py-2 sm:py-2.5 min-h-[40px] border flex items-center gap-2.5 transition cursor-pointer text-xs sm:text-sm rounded-2xl min-w-0 overflow-hidden ${
                isSelected
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] shadow-xs font-semibold'
                  : 'bg-[var(--input-bg)]/60 hover:border-[var(--accent)]/40 border-[var(--border)] text-[var(--ink)]'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                  isSelected ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </div>
              <span className="w-5 h-5 bg-[var(--surface)] border border-[var(--border)] text-[10px] font-mono font-bold text-[var(--ink-muted)] flex items-center justify-center shrink-0 rounded-lg">
                {String.fromCharCode(65 + idx)}
              </span>
              <span className="flex-1 min-w-0 leading-snug break-words">{cleanOptionText(optObj.text)}</span>
            </label>
          );
        })}
        {(selectedOptionId || currentVal) && (
          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              onClick={() => {
                if (onMcqSelect) {
                  onMcqSelect('', '');
                } else {
                  onChange('');
                }
              }}
              className="text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer underline-offset-2 hover:underline"
            >
              Clear selection
            </button>
          </div>
        )}
      </div>
    );
  }

  switch (q.type) {

    case 'true_false': {
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            {['True', 'False'].map((val) => {
              const isSelected = String(currentVal).toLowerCase() === val.toLowerCase();
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChange(isSelected ? '' : val)}
                  className={`py-3.5 sm:py-4 px-4 sm:px-6 min-h-[48px] border font-bold text-sm sm:text-base transition cursor-pointer flex items-center justify-center gap-2 rounded-2xl ${
                    isSelected
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-white shadow-sm'
                      : 'bg-[var(--input-bg)]/60 hover:border-[var(--accent)]/40 border-[var(--border)] text-[var(--ink)]'
                  }`}
                >
                  {isSelected && <Check className="w-4 h-4 stroke-[3] shrink-0" />}
                  <span>{val}</span>
                </button>
              );
            })}
          </div>
          {currentVal && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onChange('')}
                className="text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer underline-offset-2 hover:underline"
              >
                Clear selection
              </button>
            </div>
          )}
        </div>
      );
    }

    case 'fill_blanks': {
      // Check if multi-blank array exists
      if (Array.isArray(q.blankItems) && q.blankItems.length > 0) {
        return (
          <div className="space-y-3">
            {q.blankItems.map((bi: any, bIdx: number) => {
              const val = typeof currentVal === 'object' && currentVal !== null ? currentVal[bi.id || `blank_${bIdx}`] || '' : '';
              return (
                <div key={bi.id || bIdx} className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[var(--ink)] block break-words px-1">
                    Blank #{bIdx + 1}: <span className="text-[var(--ink-muted)]">{bi.prefix ? `${bi.prefix} ... ${bi.suffix || ''}` : ''}</span>
                  </label>
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => onBlankChange(bi.id || `blank_${bIdx}`, e.target.value)}
                    placeholder="Enter missing word..."
                    className="w-full px-4 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--accent)] text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 outline-none transition rounded-full"
                  />
                </div>
              );
            })}
          </div>
        );
      }

      return (
        <div className="space-y-2">
          <input
            type="text"
            value={currentVal || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type your answer for the blank..."
            className="w-full px-4 py-3 bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--accent)] text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 outline-none transition rounded-full"
          />
        </div>
      );
    }

    case 'match_following': {
      const matchPairs = q.matchingPairs || [];
      const rightOptions = matchPairs.map((p) => p.right);

      return (
        <div className="space-y-3">
          <p className="font-mono text-xs text-[var(--ink-muted)]">
            Match each item on the left with the correct option on the right:
          </p>
          {matchPairs.map((pair, pIdx) => {
            const currentRight = typeof currentVal === 'object' && currentVal !== null ? currentVal[pair.left] || '' : '';
            return (
              <div
                key={pIdx}
                className="p-3.5 bg-[var(--surface-higher)]/70 border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 rounded-2xl min-w-0"
              >
                <span className="font-medium text-xs sm:text-sm text-[var(--ink)] flex-1 min-w-0 break-words">
                  {pair.left}
                </span>

                <select
                  value={currentRight}
                  onChange={(e) => onMatchChange(pair.left, e.target.value)}
                  className="px-4 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-xs font-mono text-[var(--ink)] focus:border-[var(--accent)] outline-none transition w-full sm:w-auto sm:max-w-[55%] max-w-full min-w-0 truncate rounded-full"
                >
                  <option value="" className="bg-[var(--surface)] text-[var(--ink)]">-- Select Match --</option>
                  {rightOptions.map((opt, oIdx) => (
                    <option key={oIdx} value={opt} className="bg-[var(--surface)] text-[var(--ink)]">
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      );
    }

    case 'picture_question':
    case 'question_answer':
    default: {
      const textVal = typeof currentVal === 'string' ? currentVal : '';
      const wordCount = textVal.trim() ? textVal.trim().split(/\s+/).length : 0;

      return (
        <div className="space-y-2">
          <textarea
            rows={5}
            value={textVal}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type your explanation or response clearly..."
            className="w-full p-4 bg-[var(--input-bg)] border border-[var(--border)] focus:border-[var(--accent)] text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 outline-none transition resize-y leading-relaxed rounded-2xl"
          />
          <div className="flex justify-between font-mono text-[10px] text-[var(--ink-muted)] px-1">
            <span>Auto-saving response</span>
            <span>{wordCount} words • {textVal.length} chars</span>
          </div>
        </div>
      );
    }
  }
}
