import React, { useState, useEffect } from 'react';
import { ClassItem, StudentUser } from '../types';
import {
  loginStudent,
  registerStudent,
  fetchLockoutStatus,
  subscribePasscodeLockoutSetting,
} from '../lib/api';
import {
  formatLockoutCountdown,
  setCachedLockoutUntil,
} from '../lib/deviceFingerprint';
import { formatRollWithSection, getClassSections } from './StudentIdPassModal';
import {
  X,
  User,
  Lock,
  GraduationCap,
  Sparkles,
  LogIn,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Hash,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  Clock
} from 'lucide-react';

interface StudentAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  currentStudent?: StudentUser | null;
  onLoginSuccess: (student: StudentUser) => void;
  onRegisterSuccess?: (student: StudentUser) => void;
  onLogout?: () => void;
  onOpenProfile?: () => void;
  initialMode?: 'login' | 'register';
  defaultClassId?: string;
}

export const StudentAuthModal: React.FC<StudentAuthModalProps> = ({
  isOpen,
  onClose,
  classes,
  currentStudent = null,
  onLoginSuccess,
  onRegisterSuccess,
  onLogout,
  onOpenProfile,
  initialMode = 'login',
  defaultClassId,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Form Fields
  const [studentId, setStudentId] = useState<string>('');
  const [rollNo, setRollNo] = useState<string>('');
  const [section, setSection] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [classId, setClassId] = useState<string>(() => {
    if (defaultClassId && classes.some(c => c.id === defaultClassId)) {
      return defaultClassId;
    }
    return classes[0]?.id || 'grade-9';
  });
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');

  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [passcodeLockoutEnabled, setPasscodeLockoutEnabled] = useState<boolean>(true);
  const [lockedUntilMs, setLockedUntilMs] = useState<number>(0);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);
  const [matchingClasses, setMatchingClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [loginClassId, setLoginClassId] = useState<string>('');

  const selectedClassObj = React.useMemo(
    () => classes.find((c) => c.id === classId),
    [classes, classId]
  );
  const availableSections = React.useMemo(
    () => getClassSections(selectedClassObj),
    [selectedClassObj]
  );

  const [formResetKey, setFormResetKey] = useState<number>(0);

  const resetFormFields = React.useCallback(() => {
    setStudentId('');
    setRollNo('');
    setSection('');
    setName('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setMatchingClasses([]);
    setError(null);
    setSuccessMsg(null);
    setFormResetKey((k) => k + 1);
  }, []);

  React.useEffect(() => {
    resetFormFields();
    if (defaultClassId && classes.some(c => c.id === defaultClassId)) {
      setClassId(defaultClassId);
      setLoginClassId(defaultClassId);
    } else {
      setLoginClassId('');
    }
    if (initialMode) {
      setMode(initialMode);
    }
  }, [isOpen, defaultClassId, initialMode, classes, resetFormFields]);

  React.useEffect(() => {
    if (!currentStudent) {
      resetFormFields();
    }
  }, [currentStudent, resetFormFields]);

  React.useEffect(() => {
    if (section && !availableSections.includes(section.toUpperCase())) {
      setSection('');
    }
  }, [availableSections, section]);

  // Live real-time SSE listener for Admin ON/OFF toggle (no page refresh needed)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const syncStatus = () => {
      fetchLockoutStatus('student')
        .then((status) => {
          if (cancelled) return;
          if (typeof status.lockoutEnabled === 'boolean') {
            setPasscodeLockoutEnabled(status.lockoutEnabled);
          }
          if (status.lockoutEnabled !== false && status.locked && status.retryAfterSeconds > 0) {
            const until = status.lockedUntil || Date.now() + status.retryAfterSeconds * 1000;
            setLockedUntilMs(until);
            setLockoutSeconds(Math.max(1, Math.ceil((until - Date.now()) / 1000)));
          } else {
            setLockedUntilMs(0);
            setLockoutSeconds(0);
          }
        })
        .catch(() => {});
    };

    const unsubscribe = subscribePasscodeLockoutSetting((enabled) => {
      if (cancelled) return;
      setPasscodeLockoutEnabled(enabled);
      if (!enabled) {
        setLockedUntilMs(0);
        setLockoutSeconds(0);
        setCachedLockoutUntil('student', 0);
        setError((prev) =>
          prev && /locked|too many failed/i.test(prev) ? null : prev
        );
      } else {
        syncStatus();
      }
    });

    syncStatus();
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!lockedUntilMs || lockedUntilMs <= Date.now()) {
      setLockoutSeconds(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((lockedUntilMs - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockedUntilMs(0);
        setLockoutSeconds(0);
        setCachedLockoutUntil('student', 0);
        setError(null);
      } else {
        setLockoutSeconds(remaining);
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [lockedUntilMs]);

  if (!isOpen) return null;

  const isLoginLocked = lockoutSeconds > 0;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoginLocked || isLoading) return;
    if (!studentId.trim() || !password.trim()) {
      setError('Please enter your Student ID or username and password.');
      return;
    }

    const targetClassId =
      defaultClassId && defaultClassId !== 'all'
        ? defaultClassId
        : loginClassId || undefined;

    setIsLoading(true);
    setError(null);
    try {
      const res = await loginStudent({
        studentId: studentId.trim(),
        password: password.trim(),
        classId: targetClassId,
      });
      if (res.success && res.student) {
        if (defaultClassId && defaultClassId !== 'all' && res.student.classId && res.student.classId !== defaultClassId) {
          setError('The account does not exist in this class.');
          return;
        }
        setLockedUntilMs(0);
        setLockoutSeconds(0);
        resetFormFields();
        onLoginSuccess(res.student);
        onClose();
      }
    } catch (err: any) {
      if (err?.retryAfterSeconds && Number(err.retryAfterSeconds) > 0) {
        const until = Number(err.lockedUntil) || Date.now() + Number(err.retryAfterSeconds) * 1000;
        setLockedUntilMs(until);
        setLockoutSeconds(Math.max(1, Math.ceil((until - Date.now()) / 1000)));
      }
      if (err?.requiresClassSelection) {
        const options = Array.isArray(err.matchingClasses) && err.matchingClasses.length > 0
          ? err.matchingClasses
          : classes.map((c) => ({ id: c.id, name: c.name }));
        setMatchingClasses(options);
        if (!loginClassId && options[0]?.id) {
          setLoginClassId(options[0].id);
        }
      }
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRollInput = rollNo.trim();
    const effectiveRollNo = cleanRollInput ? formatRollWithSection(cleanRollInput, section) : '';
    const cleanStudentId = studentId.trim();

    if (!cleanStudentId || !cleanRollInput || !name.trim() || !password.trim()) {
      setError('Please fill in your Full Name, Roll No, Student ID / Username, and Password.');
      return;
    }

    if (availableSections.length > 0 && !section.trim()) {
      setError('Please select your Section for this class.');
      return;
    }

    if (
      cleanStudentId.toLowerCase() === name.trim().toLowerCase() ||
      (effectiveRollNo && effectiveRollNo.toLowerCase() === name.trim().toLowerCase())
    ) {
      setError('Student ID / Username, Roll No, and Full Name must be different.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please verify.');
      return;
    }

    if (password.length < 3) {
      setError('Password must be at least 3 characters.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await registerStudent({
        studentId: cleanStudentId,
        rollNo: effectiveRollNo,
        section,
        name: name.trim(),
        classId,
        password: password.trim(),
      });
      if (res.success && res.student) {
        setSuccessMsg('Account created successfully! Taking you in...');
        setTimeout(() => {
          const callback = onRegisterSuccess || onLoginSuccess;
          resetFormFields();
          callback(res.student);
          onClose();
        }, 1000);
      }
    } catch (err: any) {
      setError(err.message || 'Registration failed. That Roll No or Student ID may already be registered.');
    } finally {
      setIsLoading(false);
    }
  };

  const currentStudentClass = classes.find((c) => c.id === currentStudent?.classId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div
        className="bg-[var(--surface)] border border-[var(--border)] max-w-md w-full my-auto text-[var(--ink)] animate-in zoom-in-95 duration-200 rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-higher)]/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center rounded-2xl shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-display font-bold text-[var(--ink)] tracking-tight truncate">Student Assessment Portal</h2>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">Sign in or register to record test scores</p>
            </div>
          </div>
          <button
            onClick={() => {
              resetFormFields();
              onClose();
            }}
            className="p-2 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] rounded-full transition cursor-pointer shrink-0 ml-2"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* If Already Logged In */}
        {currentStudent ? (
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            <div className="p-4 bg-[var(--surface-higher)]/70 border border-[var(--border)] flex items-start gap-3 rounded-3xl">
              <div className="p-2.5 bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-[var(--accent)] font-bold text-xs rounded-2xl">
                <User className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-bold text-[var(--ink)] text-sm truncate">{currentStudent.name}</h3>
                  <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 bg-[var(--accent-soft)] text-[var(--accent)] rounded-full font-semibold">
                    Signed In
                  </span>
                </div>
                <div className="text-xs text-[var(--ink-muted)] mt-2 space-y-1">
                  <p className="flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Student ID: <strong className="text-[var(--ink)] font-mono">{currentStudent.studentId}</strong>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Enrolled Class: <strong className="text-[var(--ink)]">{currentStudentClass?.name || currentStudent.classId}</strong>
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-[var(--surface-higher)]/70 p-3.5 border border-[var(--border)] flex items-center gap-2.5 text-xs text-[var(--ink-muted)] rounded-2xl">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Your assessment attempts and scores are automatically saved to this account.</span>
            </div>

            <div className="flex flex-col-reverse xs:flex-row gap-2.5 pt-1">
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="btn btn-secondary py-2.5 px-4 justify-center rounded-full text-xs font-semibold cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>My Profile</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="btn btn-primary flex-1 py-2.5 px-4 justify-center rounded-full text-xs font-semibold cursor-pointer"
              >
                Continue as {currentStudent.name.split(' ')[0]}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetFormFields();
                  onLogout && onLogout();
                  setMode('login');
                }}
                className="btn py-2.5 px-4 justify-center text-rose-500 border-rose-500/25 hover:bg-rose-500/10 rounded-full text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        ) : (
          /* Login / Register Forms */
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            {/* Web Mode Switcher Tabs */}
            <div className="flex p-1 bg-[var(--input-bg)] rounded-full">
              <button
                type="button"
                onClick={() => {
                  resetFormFields();
                  setMode('login');
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-full transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs font-bold'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetFormFields();
                  setMode('register');
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-full transition cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs font-bold'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Create ID &amp; Password</span>
              </button>
            </div>

            {/* Error / Success Messages */}
            {error && (
              <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-400 rounded-2xl">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2.5 text-xs text-emerald-600 dark:text-emerald-400 rounded-2xl">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === 'login' ? (
              /* SIGN IN FORM */
              <form key={`student-login-${formResetKey}`} onSubmit={handleLogin} autoComplete="off" className="space-y-4">
                {defaultClassId && defaultClassId !== 'all' && (
                  <div className="flex items-center gap-2 px-4 py-2.5 bg-[var(--accent-soft)] rounded-2xl text-xs text-[var(--accent)]">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>Active Classroom: <strong>{classes.find(c => c.id === defaultClassId)?.name || 'Current Class'}</strong></span>
                  </div>
                )}

                {isLoginLocked && (
                  <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-2.5 text-xs text-rose-500 dark:text-rose-300">
                    <div className="flex items-center gap-2 font-semibold min-w-0">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>Too many failed attempts. Wait 2 minutes.</span>
                    </div>
                    <span className="font-mono font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 shrink-0">
                      {formatLockoutCountdown(lockoutSeconds)}
                    </span>
                  </div>
                )}

                {(!defaultClassId || defaultClassId === 'all') && matchingClasses.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                      Select Your Class <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={loginClassId}
                      onChange={(e) => {
                        setLoginClassId(e.target.value);
                        setError(null);
                      }}
                      className="w-full !rounded-full !border-[var(--accent)] px-4 py-2.5 bg-[var(--input-bg)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-semibold text-[var(--ink)] outline-none transition cursor-pointer"
                    >
                      {matchingClasses.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                    Student ID or Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      name={`edu_sid_${formResetKey}`}
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-form-type="other"
                      required
                      disabled={isLoginLocked || isLoading}
                      value={studentId}
                      onChange={(e) => {
                        setStudentId(e.target.value);
                        if (matchingClasses.length > 0) {
                          setMatchingClasses([]);
                          setLoginClassId('');
                        }
                      }}
                      placeholder={isLoginLocked ? `Locked (${formatLockoutCountdown(lockoutSeconds)})` : 'Enter your Student ID or username'}
                      className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon !pl-11 pr-4 !py-3 bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] focus:ring-2 focus:ring-[var(--accent-soft)] text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name={`edu_spw_${formResetKey}`}
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-form-type="other"
                      required
                      disabled={isLoginLocked || isLoading}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isLoginLocked ? `Locked (${formatLockoutCountdown(lockoutSeconds)})` : 'Enter your password'}
                      className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon input-with-right-icon !pl-11 !pr-11 !py-3 bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] focus:ring-2 focus:ring-[var(--accent-soft)] text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={isLoginLocked || isLoading}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--accent)] hover:opacity-80 transition cursor-pointer p-1 rounded-full disabled:opacity-30"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-2 pl-1">
                    Sign in with your registered Student ID or username and password.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoginLocked || isLoading}
                  className="btn btn-primary w-full py-3 justify-center mt-2 rounded-full text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isLoading ? (
                    <span>Verifying...</span>
                  ) : isLoginLocked ? (
                    <>
                      <Clock className="w-4 h-4" />
                      <span>Locked — Wait {formatLockoutCountdown(lockoutSeconds)}</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>Sign In &amp; Continue</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              /* SELF REGISTRATION FORM */
              <form key={`student-register-${formResetKey}`} onSubmit={handleRegister} autoComplete="off" className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon !pl-11 pr-4 !py-2.5 bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                      Roll No <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Hash className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={rollNo}
                        onChange={(e) => setRollNo(e.target.value)}
                        placeholder="Enter roll number"
                        className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon !pl-11 pr-4 !py-2.5 bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                      Student ID / Username <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        name={`edu_reg_id_${formResetKey}`}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        required
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        placeholder="Create Student ID / username"
                        className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon !pl-11 pr-4 !py-2.5 bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5 pl-1">
                    <label className="block text-xs font-semibold text-[var(--ink-muted)]">
                      Enrolled Class <span className="text-rose-500">*</span>
                    </label>
                    {defaultClassId && defaultClassId !== 'all' && (
                      <span className="text-[10px] text-[var(--accent)] font-semibold">Locked to current class</span>
                    )}
                  </div>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    disabled={Boolean(defaultClassId && defaultClassId !== 'all')}
                    className="w-full !rounded-full !border-[var(--input-border)] px-4 py-2.5 bg-[var(--input-bg)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-medium text-[var(--ink)] outline-none transition cursor-pointer disabled:opacity-80 disabled:cursor-not-allowed"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Section Selection Dropdown (shown only when class has configured sections) */}
                {availableSections.length > 0 && (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5 pl-1">
                      <label className="block text-xs font-semibold text-[var(--ink-muted)]">
                        Section <span className="text-rose-500">*</span>
                      </label>
                      {rollNo.trim() && (
                        <span className="text-[11px] font-semibold text-[var(--accent)]">
                          Roll #{formatRollWithSection(rollNo.trim(), section)}
                        </span>
                      )}
                    </div>
                    <select
                      required
                      value={section}
                      onChange={(e) => setSection(e.target.value)}
                      className="w-full !rounded-full !border-[var(--input-border)] px-4 py-2.5 bg-[var(--input-bg)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs font-medium text-[var(--ink)] outline-none transition cursor-pointer"
                    >
                      <option value="">Select your section</option>
                      {availableSections.map((sec) => (
                        <option key={sec} value={sec}>
                          Section {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name={`edu_reg_pw_${formResetKey}`}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a password"
                        className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon input-with-right-icon !pl-11 !pr-10 !py-2.5 bg-[var(--input-bg)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--accent)] hover:opacity-80 transition cursor-pointer p-1 rounded-full"
                        title={showPassword ? 'Hide password' : 'Show password'}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 pl-1">
                      Confirm Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        name={`edu_reg_cpw_${formResetKey}`}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm your password"
                        className="w-full !rounded-full !border-[var(--input-border)] input-with-left-icon input-with-right-icon !pl-11 !pr-10 !py-2.5 bg-[var(--input-bg)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm font-medium text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--accent)] hover:opacity-80 transition cursor-pointer p-1 rounded-full"
                        title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn btn-primary w-full py-3 justify-center mt-2 rounded-full text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isLoading ? (
                    <span>Registering Account...</span>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Create Account &amp; Register</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
