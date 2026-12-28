import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ClassItem } from '../types';
import { AppLogo } from './AppLogo';
import { BackgroundPicker } from './BackgroundPicker';
import {
  verifyClassPassword,
  fetchLockoutStatus,
  subscribePasscodeLockoutSetting,
} from '../lib/api';
import {
  formatLockoutCountdown,
  setCachedLockoutUntil,
} from '../lib/deviceFingerprint';
import portalIllustration from '../assets/images/portal_classroom_illustration.png';
import {
  ShieldCheck,
  ChevronDown,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  Sun,
  Moon,
  GraduationCap,
  Lock,
  RefreshCw,
  Clock,
} from 'lucide-react';

interface ClassPortalProps {
  classes: ClassItem[];
  onUnlockClass: (classId: string) => void;
  onOpenAdminLogin: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isLoadingClasses?: boolean;
  classesError?: string | null;
  onRetryLoadClasses?: () => void;
}

export const ClassPortal: React.FC<ClassPortalProps> = ({
  classes,
  onUnlockClass,
  onOpenAdminLogin,
  theme = 'light',
  onToggleTheme,
  isLoadingClasses = false,
  classesError = null,
  onRetryLoadClasses,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [passcodeLockoutEnabled, setPasscodeLockoutEnabled] = useState<boolean>(true);
  const [lockedUntilMs, setLockedUntilMs] = useState<number>(0);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  // Live real-time SSE listener for Admin ON/OFF toggle (no page refresh needed)
  useEffect(() => {
    const unsubscribe = subscribePasscodeLockoutSetting((enabled) => {
      setPasscodeLockoutEnabled(enabled);
      if (!enabled) {
        setLockedUntilMs(0);
        setLockoutSeconds(0);
        setCachedLockoutUntil('class', 0);
        setError((prev) =>
          prev && /locked|too many failed/i.test(prev) ? '' : prev
        );
      } else {
        fetchLockoutStatus('class', selectedClassId || undefined)
          .then((status) => {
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
      }
    });
    return unsubscribe;
  }, [selectedClassId]);

  useEffect(() => {
    let cancelled = false;
    if (!passcodeLockoutEnabled) {
      setLockedUntilMs(0);
      setLockoutSeconds(0);
      setCachedLockoutUntil('class', 0);
      return;
    }
    fetchLockoutStatus('class', selectedClassId || undefined)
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
    return () => {
      cancelled = true;
    };
  }, [selectedClassId, passcodeLockoutEnabled]);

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
        setCachedLockoutUntil('class', 0);
        setError('');
      } else {
        setLockoutSeconds(remaining);
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [lockedUntilMs]);

  const isLocked = lockoutSeconds > 0;
  const selectedClass = classes.find((c) => c.id === selectedClassId);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked || isVerifying) return;

    if (!selectedClassId) {
      setError('Please select your classroom to proceed.');
      return;
    }

    if (!selectedClass) {
      setError('Selected classroom could not be found. Please choose a valid class.');
      return;
    }

    setIsVerifying(true);
    setError('');
    try {
      await verifyClassPassword(selectedClass.id, passwordInput.trim());
      setPasswordInput('');
      setLockedUntilMs(0);
      setLockoutSeconds(0);
      onUnlockClass(selectedClass.id);
    } catch (err: any) {
      setPasswordInput('');
      if (err?.retryAfterSeconds && Number(err.retryAfterSeconds) > 0) {
        const until = Number(err.lockedUntil) || Date.now() + Number(err.retryAfterSeconds) * 1000;
        setLockedUntilMs(until);
        setLockoutSeconds(Math.max(1, Math.ceil((until - Date.now()) / 1000)));
      }
      setError(err?.message || `Access denied: Invalid passcode for ${selectedClass.name}.`);
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-transparent text-[var(--ink)] flex flex-col relative overflow-x-hidden font-sans transition-colors duration-200">
      {/* Clean Top Website Header */}
      <header className="w-full border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shrink-0 relative z-30">
        <div className="w-full max-w-[1520px] mx-auto px-4 sm:px-8 md:px-10 lg:px-12 xl:px-16 h-16 sm:h-[68px] flex items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <AppLogo size={34} />
            <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-[var(--ink)]">
              Edu<span className="text-[var(--accent)]">Nexus</span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <BackgroundPicker theme={theme} compact />

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                id="portal-theme-toggle-btn"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
                title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                aria-label="Toggle Theme"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--accent)]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAdminLogin}
              id="portal-admin-btn"
              title="Admin Sign In"
              aria-label="Admin Sign In"
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-[var(--accent)] transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* Balanced Responsive Split View */}
      <main className="flex-1 flex items-center justify-center w-full py-5 sm:py-8">
        <div className="w-full max-w-[1360px] 2xl:max-w-[1480px] mx-auto px-4 sm:px-8 md:px-10 lg:px-12 xl:px-16 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 xl:gap-14 items-center">
          {/* Left Column: Clean Brand Wordmark + Compact Transparent Illustration */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 w-full flex justify-center"
          >
            <div className="w-full max-w-[460px] lg:max-w-[480px] flex flex-col items-center text-center space-y-3 sm:space-y-4">
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-2.5">
                  <AppLogo size={32} />
                  <span className="font-display font-extrabold text-2xl sm:text-[28px] tracking-tight text-[var(--ink)]">
                    Edu<span className="text-[var(--accent)]">Nexus</span>
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[var(--ink)] mt-1">
                  &ldquo;Your Integrated Digital Learning Portal&rdquo;
                </p>
              </div>

              <div className="w-full flex items-center justify-center">
                <img
                  src={portalIllustration}
                  alt="EduNexus Learning Illustration"
                  className="w-auto max-w-[230px] xs:max-w-[260px] sm:max-w-[330px] lg:max-w-[360px] max-h-[22vh] sm:max-h-[28vh] lg:max-h-[34vh] object-contain select-none pointer-events-none block mx-auto"
                />
              </div>
            </div>
          </motion.div>

          {/* Right Column: Soft Round-Box Classroom Sign-In Card */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 w-full flex justify-center"
          >
            <div className="w-full max-w-[460px] lg:max-w-[480px] bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] rounded-3xl p-5 sm:p-7 shadow-xl">
              <div className="mb-4 px-1">
                <h1 className="font-display font-bold text-lg sm:text-xl text-[var(--ink)] tracking-tight leading-snug">
                  Classroom Access
                </h1>
                <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5">
                  Select your class and enter your passcode below.
                </p>
              </div>
              <form onSubmit={handleUnlock} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="select-class-dropdown"
                    className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 px-2"
                  >
                    Classroom
                  </label>
                  <div className="relative">
                    <GraduationCap className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--accent)] pointer-events-none z-10" />
                    <select
                      value={selectedClassId}
                      disabled={isLoadingClasses || classes.length === 0}
                      onChange={(e) => {
                        setSelectedClassId(e.target.value);
                        setError('');
                      }}
                      id="select-class-dropdown"
                      aria-label="Choose Class"
                      className="w-full !rounded-full !border-transparent bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-[var(--ink)] !pl-11 !pr-11 !py-2.5 sm:!py-3 text-xs sm:text-sm font-medium outline-none transition appearance-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:!border-[var(--accent)] focus:!bg-[var(--surface)]"
                    >
                      <option value="" disabled>
                        {isLoadingClasses
                          ? 'Loading classes...'
                          : classes.length === 0
                          ? 'No classes available'
                          : 'Choose your class...'}
                      </option>
                      {classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none" />
                  </div>
                  {(classesError || (!isLoadingClasses && classes.length === 0)) && (
                    <div className="mt-2 flex items-start justify-between gap-2 text-[11px] text-amber-700 dark:text-amber-300 px-3.5 py-2 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                      <span className="leading-snug">
                        {classesError || 'Could not load classes from the database yet.'}
                      </span>
                      {onRetryLoadClasses && (
                        <button
                          type="button"
                          onClick={onRetryLoadClasses}
                          className="shrink-0 font-bold underline hover:opacity-80 cursor-pointer flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="class-password-input"
                    className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5 px-2"
                  >
                    Classroom Passcode
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--accent)] pointer-events-none z-10" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      disabled={isLocked || isVerifying}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (!isLocked) setError('');
                      }}
                      placeholder={isLocked ? `Locked (${formatLockoutCountdown(lockoutSeconds)})` : 'Enter classroom passcode'}
                      id="class-password-input"
                      aria-label="Entry Passcode"
                      autoComplete="current-password"
                      className="w-full !rounded-full !border-transparent bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-[var(--ink)] !pl-11 !pr-12 !py-2.5 sm:!py-3 text-xs sm:text-sm font-medium placeholder-[var(--ink-muted)] outline-none transition disabled:opacity-50 focus:!border-[var(--accent)] focus:!bg-[var(--surface)]"
                    />
                    <button
                      type="button"
                      disabled={isLocked || isVerifying}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--accent)] hover:opacity-80 transition cursor-pointer p-1.5 rounded-full disabled:opacity-30"
                      title={showPassword ? 'Hide passcode' : 'Show passcode'}
                      aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isLocked && (
                  <div className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-300 px-4 py-2 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Clock className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                      <span>Access temporarily locked</span>
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatLockoutCountdown(lockoutSeconds)}
                    </span>
                  </div>
                )}

                {error && !isLocked && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300 px-4 py-2 rounded-2xl bg-rose-500/10 border border-rose-500/20 break-words"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{error}</span>
                  </motion.div>
                )}

                <div className="pt-1">
                  <button
                    type="submit"
                    id="enter-class-board-btn"
                    disabled={isLocked || isVerifying}
                    className="w-full py-3 px-6 rounded-full font-bold text-xs sm:text-sm text-white bg-[var(--accent)] hover:bg-[var(--accent-vibrant)] transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isVerifying ? (
                      <>
                        <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : isLocked ? (
                      <>
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>Wait {formatLockoutCountdown(lockoutSeconds)}</span>
                      </>
                    ) : (
                      <>
                        <span>Enter Classroom</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};
