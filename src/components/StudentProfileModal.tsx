import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Lock,
  Eye,
  EyeOff,
  Camera,
  MapPin,
  Phone,
  Users,
  Check,
  AlertCircle,
  BadgeCheck,
  ArrowLeft,
  Trash2,
} from 'lucide-react';
import { ClassItem, StudentProfileOverview, StudentUser } from '../types';
import { fetchMyStudentProfile, updateMyStudentProfile } from '../lib/api';

interface StudentProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: StudentUser | null;
  classes: ClassItem[];
  onStudentUpdated: (updated: StudentUser) => void;
}

function compressAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  isOpen,
  onClose,
  student,
  classes,
  onStudentUpdated,
}) => {
  const [view, setView] = useState<'profile' | 'edit' | 'password'>('profile');

  const [overview, setOverview] = useState<StudentProfileOverview | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);

  // Edit Profile Form State
  const [nameInput, setNameInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [bioInput, setBioInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [fatherInput, setFatherInput] = useState('');
  const [motherInput, setMotherInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Change Password Form State
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [isSavingPwd, setIsSavingPwd] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncFormFromStudent = (stu: StudentUser) => {
    setNameInput(stu.name || '');
    setUsernameInput(stu.studentId || '');
    setBioInput(stu.bio || '');
    setAddressInput(stu.address || '');
    setFatherInput(stu.fatherName || '');
    setMotherInput(stu.motherName || '');
    setPhoneInput(stu.phone || '');
    setAvatarInput(stu.avatarUrl || '');
  };

  useEffect(() => {
    if (!isOpen || !student) return;
    setView('profile');
    setErrorMsg(null);
    setSuccessMsg(null);
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    syncFormFromStudent(student);
    setOverview((prev) => (prev?.student?.id === student.id ? prev : null));

    let cancelled = false;
    setIsLoadingProfile(true);
    fetchMyStudentProfile()
      .then((data) => {
        if (cancelled) return;
        setOverview(data);
        if (data?.student) {
          syncFormFromStudent(data.student);
          onStudentUpdated(data.student);
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setErrorMsg(err?.message || 'Could not load profile stats.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, student?.id]);

  if (!isOpen || !student) return null;

  const profileStu = overview?.student || student;
  const stats = overview?.stats || {
    testsCompleted: 0,
    averagePercentage: 0,
    bestGrade: '—',
    totalMarksEarned: 0,
  };
  const classObj = classes.find((c) => c.id === profileStu.classId);
  const classLabel = classObj ? classObj.name : profileStu.classId;
  const sectionLabel = profileStu.section ? `Section ${profileStu.section}` : '';

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setErrorMsg(null);
      const dataUrl = await compressAvatarToDataUrl(file);
      setAvatarInput(dataUrl);
      if (view === 'profile') {
        setIsSavingProfile(true);
        const res = await updateMyStudentProfile({ avatarUrl: dataUrl });
        if (res.student) {
          setOverview((prev) => (prev ? { ...prev, student: res.student } : prev));
          onStudentUpdated(res.student);
          setSuccessMsg('Profile photo updated.');
          setTimeout(() => setSuccessMsg(null), 3000);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not update profile photo.');
    } finally {
      setIsSavingProfile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = nameInput.trim();
    const cleanUsername = usernameInput.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Full Name must be at least 2 characters.');
      return;
    }
    if (cleanUsername.length < 2) {
      setErrorMsg('Username / Student ID must be at least 2 characters.');
      return;
    }
    if (cleanName.toLowerCase() === cleanUsername.toLowerCase()) {
      setErrorMsg('Username / Student ID and Full Name must be different.');
      return;
    }

    try {
      setIsSavingProfile(true);
      const res = await updateMyStudentProfile({
        name: cleanName,
        studentId: cleanUsername,
        bio: bioInput.trim(),
        address: addressInput.trim(),
        fatherName: fatherInput.trim(),
        motherName: motherInput.trim(),
        phone: phoneInput.trim(),
        avatarUrl: avatarInput,
      });
      if (res.student) {
        setOverview((prev) => (prev ? { ...prev, student: res.student } : prev));
        syncFormFromStudent(res.student);
        onStudentUpdated(res.student);
      }
      setView('profile');
      setSuccessMsg('Profile updated.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentPwd.trim()) {
      setErrorMsg('Please enter your current password.');
      return;
    }
    if (newPwd.trim().length < 3) {
      setErrorMsg('New password must be at least 3 characters.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    try {
      setIsSavingPwd(true);
      const res = await updateMyStudentProfile({
        currentPassword: currentPwd.trim(),
        newPassword: newPwd.trim(),
      });
      if (res.student) {
        onStudentUpdated(res.student);
      }
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setView('profile');
      setSuccessMsg('Password updated.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to change password.');
    } finally {
      setIsSavingPwd(false);
    }
  };

  const initials = (profileStu.name || 'S')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="student-instagram-profile-modal"
        className="bg-[var(--surface)] text-[var(--ink)] border-0 sm:border border-[var(--border)] rounded-none sm:rounded-3xl w-full max-w-lg h-full sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleAvatarSelected}
          className="hidden"
        />

        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-higher)]/60 flex items-center justify-between gap-2 shrink-0">
          {view === 'profile' ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-bold text-sm sm:text-base tracking-tight text-[var(--ink)] truncate">
                @{profileStu.studentId}
              </span>
              <BadgeCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setView('profile');
                setErrorMsg(null);
              }}
              className="flex items-center gap-2 text-sm font-bold text-[var(--ink)] hover:opacity-80 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{view === 'edit' ? 'Edit profile' : 'Change password'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-[var(--input-bg)] text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
            aria-label="Close Profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-500 flex items-center gap-2 font-medium">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* PROFILE VIEW (INSTAGRAM LAYOUT) */}
          {view === 'profile' && (
            <div className="space-y-5">
              {/* Avatar + 3 Stats */}
              <div className="flex items-center gap-5 sm:gap-7">
                <div className="relative shrink-0">
                  <div className="p-[3px] rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[var(--surface)] p-[2.5px] overflow-hidden flex items-center justify-center">
                      {profileStu.avatarUrl ? (
                        <img
                          src={profileStu.avatarUrl}
                          alt={profileStu.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full rounded-full bg-slate-800 text-white flex items-center justify-center text-2xl sm:text-3xl font-bold">
                          {initials}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white border-2 border-[var(--surface)] flex items-center justify-center shadow cursor-pointer transition"
                    title="Change photo"
                    aria-label="Change photo"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-base sm:text-lg font-bold text-[var(--ink)] tabular-nums">
                      {isLoadingProfile ? '…' : stats.testsCompleted}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">Tests</div>
                  </div>
                  <div>
                    <div className="text-base sm:text-lg font-bold text-[var(--ink)] tabular-nums">
                      {isLoadingProfile ? '…' : `${stats.averagePercentage}%`}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">Avg Score</div>
                  </div>
                  <div>
                    <div className="text-base sm:text-lg font-bold text-[var(--ink)] tabular-nums truncate">
                      {profileStu.rollNo || '—'}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">Roll No</div>
                  </div>
                </div>
              </div>

              {/* Name, Class & Bio */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <h2 className="text-sm sm:text-base font-bold text-[var(--ink)]">
                    {profileStu.name}
                  </h2>
                  <span className="text-xs text-[var(--ink-muted)]">
                    {classLabel}
                    {sectionLabel ? ` · ${sectionLabel}` : ''}
                  </span>
                </div>

                {profileStu.bio && (
                  <p className="text-xs sm:text-sm text-[var(--ink)] whitespace-pre-line leading-relaxed">
                    {profileStu.bio}
                  </p>
                )}

                {(profileStu.address || profileStu.phone || profileStu.fatherName || profileStu.motherName) && (
                  <div className="pt-1 space-y-1 text-xs text-[var(--ink-muted)]">
                    {profileStu.address && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span>{profileStu.address}</span>
                      </div>
                    )}
                    {profileStu.phone && (
                      <div className="flex items-center gap-1.5 font-mono">
                        <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{profileStu.phone}</span>
                      </div>
                    )}
                    {(profileStu.fatherName || profileStu.motherName) && (
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>
                          {[
                            profileStu.fatherName ? `Father: ${profileStu.fatherName}` : '',
                            profileStu.motherName ? `Mother: ${profileStu.motherName}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Action 2-Button Row */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    syncFormFromStudent(profileStu);
                    setErrorMsg(null);
                    setView('edit');
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-full bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
                >
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setView('password');
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-full bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-xs font-semibold text-[var(--ink)] transition cursor-pointer"
                >
                  Change password
                </button>
              </div>

              {/* Clean Details List */}
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-2xl bg-[var(--surface-higher)]/40 overflow-hidden">
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-muted)]">Username</span>
                  <span className="text-xs font-mono font-semibold text-[var(--ink)]">@{profileStu.studentId}</span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-muted)]">Father's Name</span>
                  <span className="text-xs text-[var(--ink)]">
                    {profileStu.fatherName || <span className="text-[var(--ink-muted)]">Optional</span>}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-muted)]">Mother's Name</span>
                  <span className="text-xs text-[var(--ink)]">
                    {profileStu.motherName || <span className="text-[var(--ink-muted)]">Optional</span>}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-muted)]">Phone</span>
                  <span className="text-xs font-mono text-[var(--ink)]">
                    {profileStu.phone || <span className="font-sans text-[var(--ink-muted)]">Optional</span>}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-muted)]">Address</span>
                  <span className="text-xs text-[var(--ink)] text-right max-w-[60%] truncate">
                    {profileStu.address || <span className="text-[var(--ink-muted)]">Optional</span>}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* EDIT PROFILE VIEW */}
          {view === 'edit' && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {avatarInput && (
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[var(--input-bg)]">
                  <div className="flex items-center gap-3">
                    <img
                      src={avatarInput}
                      alt="Profile avatar"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <span className="text-xs font-medium text-[var(--ink)]">Current profile photo</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAvatarInput('')}
                    className="px-3 py-1.5 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                    Username / Student ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Enter your Student ID"
                    className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm font-medium text-[var(--ink)] outline-none transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[var(--ink-muted)]">
                    Bio (Optional)
                  </label>
                  <span className="text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
                    {bioInput.length}/300
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="Write a short bio..."
                  className="w-full px-4 py-3 rounded-2xl bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none transition resize-none"
                />
              </div>

              <div className="pt-2 border-t border-[var(--border)] space-y-3">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Optional extra details — not mandatory, fill in whatever you want.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                      Father's Name
                    </label>
                    <input
                      type="text"
                      value={fatherInput}
                      onChange={(e) => setFatherInput(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                      Mother's Name
                    </label>
                    <input
                      type="text"
                      value={motherInput}
                      onChange={(e) => setMotherInput(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] font-mono text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                      Address
                    </label>
                    <input
                      type="text"
                      value={addressInput}
                      onChange={(e) => setAddressInput(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-4 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setView('profile')}
                  className="px-5 py-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-higher)] text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-6 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold cursor-pointer transition disabled:opacity-50"
                >
                  {isSavingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          )}

          {/* CHANGE PASSWORD VIEW */}
          {view === 'password' && (
            <form onSubmit={handleSavePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                  Current Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showCurrentPwd ? 'text' : 'password'}
                    required
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full input-with-left-icon input-with-right-icon !pl-11 !pr-11 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] font-mono text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPwd((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label={showCurrentPwd ? 'Hide current password' : 'View current password'}
                  >
                    {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                  New Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    required
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="At least 3 characters"
                    className="w-full input-with-left-icon input-with-right-icon !pl-11 !pr-11 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] font-mono text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label={showNewPwd ? 'Hide new password' : 'View new password'}
                  >
                    {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                  Confirm New Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--accent)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    required
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full input-with-left-icon input-with-right-icon !pl-11 !pr-11 py-2.5 rounded-full bg-[var(--input-bg)] border border-[var(--input-border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] font-mono text-xs sm:text-sm text-[var(--ink)] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label={showConfirmPwd ? 'Hide confirm password' : 'View confirm password'}
                  >
                    {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setView('profile')}
                  className="px-5 py-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-higher)] text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPwd}
                  className="px-6 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold cursor-pointer transition disabled:opacity-50"
                >
                  {isSavingPwd ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
