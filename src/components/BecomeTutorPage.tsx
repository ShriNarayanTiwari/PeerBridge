import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  LogIn,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { api, ApiClientError } from '../lib/api.ts';
import {
  capitalizeLevel,
  formatFullSlotLocal,
  formatLocalDateInputValue,
  getDurationMinutes,
  getUserTimeZone,
} from '../lib/datetime.ts';
import type { MyProfileResponseDTO, SkillLevel } from '../types/api.ts';

interface BecomeTutorPageProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function BecomeTutorPage({ onNotify }: BecomeTutorPageProps) {
  const { user, loading: authLoading, signInWithGoogle, getIdToken } = useAuth();
  const [data, setData] = useState<MyProfileResponseDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ type: string; message: string } | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Skill form state
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState<SkillLevel>('beginner');
  const [addingSkill, setAddingSkill] = useState(false);
  const [skillError, setSkillError] = useState<string | null>(null);

  // Slot form state
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const [slotDate, setSlotDate] = useState(formatLocalDateInputValue(tomorrow));
  const [slotStartTime, setSlotStartTime] = useState('14:00');
  const [slotDuration, setSlotDuration] = useState(60);
  const [addingSlot, setAddingSlot] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);

  const timeZone = getUserTimeZone();
  const minDate = formatLocalDateInputValue(new Date());

  const loadMyData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await api.getMyProfile(token);
      setData(res);
      setDisplayName(res.profile.displayName);
      setBio(res.profile.bio);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ type: err.errorType, message: err.message });
      } else {
        setError({
          type: 'Unexpected Error',
          message: err instanceof Error ? err.message : 'Unable to load your tutor profile.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    if (user) {
      loadMyData();
    } else {
      setData(null);
    }
  }, [user, loadMyData]);

  const savedDisplayName = (data?.profile.displayName ?? '').trim();
  const hasValidSavedDisplayName =
    savedDisplayName.length >= 2 && savedDisplayName.length <= 60;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const trimmedName = displayName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setProfileError('Display name must be between 2 and 60 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      const updated = await api.updateMyProfile(token, { displayName: trimmedName, bio });
      setData((prev) => (prev ? { ...prev, profile: updated } : prev));
      setDisplayName(updated.displayName);
      setBio(updated.bio);
      onNotify('success', 'Profile saved.');
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'Failed to save profile.';
      setProfileError(message);
      onNotify('error', message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSkillError(null);
    if (!hasValidSavedDisplayName) {
      setSkillError('Please set and save a display name (2–60 characters) in Step 1 first.');
      return;
    }
    if (subject.trim().length < 2) {
      setSkillError('Please enter a subject name (at least 2 characters).');
      return;
    }

    setAddingSkill(true);
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      const created = await api.addSkill(token, { subject: subject.trim(), level });
      setData((prev) =>
        prev ? { ...prev, skills: [...prev.skills, created] } : prev
      );
      setSubject('');
      onNotify('success', `Added ${created.subject} (${capitalizeLevel(created.level)}).`);
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'Failed to add skill.';
      setSkillError(message);
    } finally {
      setAddingSkill(false);
    }
  };

  const handleDeleteSkill = async (skillId: number) => {
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      await api.deleteSkill(token, skillId);
      setData((prev) =>
        prev ? { ...prev, skills: prev.skills.filter((s) => s.id !== skillId) } : prev
      );
      onNotify('info', 'Skill removed.');
    } catch (err) {
      onNotify('error', err instanceof ApiClientError ? err.message : 'Failed to remove skill.');
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSlotError(null);

    if (!hasValidSavedDisplayName) {
      setSlotError('Please set and save a display name (2–60 characters) in Step 1 first.');
      return;
    }

    if (!slotDate || !slotStartTime) {
      setSlotError('Please select a date and start time.');
      return;
    }

    const startLocal = new Date(`${slotDate}T${slotStartTime}:00`);
    if (Number.isNaN(startLocal.getTime())) {
      setSlotError('Invalid date or time selected.');
      return;
    }
    if (startLocal.getTime() <= Date.now()) {
      setSlotError('Availability slots must be scheduled in the future.');
      return;
    }
    const endLocal = new Date(startLocal.getTime() + slotDuration * 60 * 1000);

    setAddingSlot(true);
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      const created = await api.addSlot(token, {
        start: startLocal.toISOString(),
        end: endLocal.toISOString(),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              slots: [...prev.slots, created].sort(
                (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
              ),
            }
          : prev
      );
      onNotify('success', 'Availability slot published (stored in UTC).');
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'Failed to add slot.';
      setSlotError(message);
    } finally {
      setAddingSlot(false);
    }
  };

  const handleDeleteSlot = async (slotId: number) => {
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      await api.deleteSlot(token, slotId);
      setData((prev) =>
        prev ? { ...prev, slots: prev.slots.filter((s) => s.id !== slotId) } : prev
      );
      onNotify('info', 'Availability slot removed.');
    } catch (err) {
      onNotify('error', err instanceof ApiClientError ? err.message : 'Failed to remove slot.');
    }
  };

  if (authLoading) {
    return <div className="h-48 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />;
  }

  if (!user) {
    return (
      <div className="max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Become a Tutor</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Every PeerBridge account works as both learner and tutor. Sign in with Google to set up your bio, list subjects you can help with, and open future study slots.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
        >
          <LogIn className="w-4 h-4" aria-hidden="true" />
          <span>Sign in with Google</span>
        </button>
      </div>
    );
  }

  const upcomingSlots = (data?.slots ?? []).filter(
    (s) => new Date(s.start).getTime() > Date.now()
  );

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Become a Tutor
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Add at least one skill and an open time slot to appear in Find Tutors. Your same account can still request sessions with other tutors.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">Could not load your profile · {error.type}</p>
              <p className="mt-0.5 break-words">{error.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadMyData}
            className="self-start sm:self-auto px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
      ) : (
        <>
          {!hasValidSavedDisplayName && (
            <div
              role="status"
              className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div>
                <p className="font-semibold">Set your display name first</p>
                <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                  Add and save a display name (2–60 characters) in Step 1 below before adding skills, opening availability slots, or appearing in Find Tutors.
                </p>
              </div>
            </div>
          )}

          {/* 1. Profile Details */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                1. Your Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Shown on your tutor card and session requests. Only you can edit your profile.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Display Name <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (profileError) setProfileError(null);
                  }}
                  placeholder="Enter your name (2–60 characters)"
                  className="w-full max-w-md rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Required (2–60 characters) to add skills, publish slots, and appear in Find Tutors.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profile-bio"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Bio & Teaching Approach
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  maxLength={600}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your background, topics you enjoy teaching, and how you like to run peer sessions..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
                />
              </div>

              {profileError && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                  {profileError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium disabled:opacity-50"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </form>
          </section>

          {/* 2. Teaching Skills */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                2. Subjects & Skill Levels
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Learners search and filter by these subjects and levels.
              </p>
            </div>

            {!hasValidSavedDisplayName && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                Save a display name (2–60 characters) in Step 1 above to unlock adding subjects.
              </p>
            )}

            <form onSubmit={handleAddSkill}>
              <fieldset
                disabled={!hasValidSavedDisplayName || addingSkill}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end disabled:opacity-60"
              >
                <div className="sm:col-span-6">
                  <label
                    htmlFor="skill-subject"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Subject
                  </label>
                  <input
                    id="skill-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      if (skillError) setSkillError(null);
                    }}
                    placeholder="e.g., Mathematics, Spoken English, Guitar, Python"
                    maxLength={80}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="skill-level"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Level
                  </label>
                  <select
                    id="skill-level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value as SkillLevel)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={!hasValidSavedDisplayName || addingSkill}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>{addingSkill ? 'Adding...' : 'Add Skill'}</span>
                  </button>
                </div>
              </fieldset>
            </form>

            {skillError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {skillError}
              </p>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              {!data || data.skills.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                  No skills added yet. Add your first subject above to be discoverable as a tutor.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.skills.map((item) => (
                    <li
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {item.subject}
                        </span>
                        <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
                        <span className="text-slate-600 dark:text-slate-400">
                          {capitalizeLevel(item.level)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSkill(item.id)}
                        aria-label={`Remove ${item.subject} (${item.level})`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* 3. Availability Slots */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  3. Open Availability Slots
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Enter times in your local timezone ({timeZone}). Slots are saved in UTC automatically.
                </p>
              </div>
            </div>

            {!hasValidSavedDisplayName && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                Save a display name (2–60 characters) in Step 1 above to unlock opening availability slots.
              </p>
            )}

            <form onSubmit={handleAddSlot}>
              <fieldset
                disabled={!hasValidSavedDisplayName || addingSlot}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end disabled:opacity-60"
              >
                <div className="sm:col-span-4">
                  <label
                    htmlFor="slot-date"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Date
                  </label>
                  <input
                    id="slot-date"
                    type="date"
                    min={minDate}
                    required
                    value={slotDate}
                    onChange={(e) => {
                      setSlotDate(e.target.value);
                      if (slotError) setSlotError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="slot-time"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Start Time (Local)
                  </label>
                  <input
                    id="slot-time"
                    type="time"
                    required
                    value={slotStartTime}
                    onChange={(e) => {
                      setSlotStartTime(e.target.value);
                      if (slotError) setSlotError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="slot-duration"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Duration
                  </label>
                  <select
                    id="slot-duration"
                    value={slotDuration}
                    onChange={(e) => setSlotDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500"
                  >
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                    <option value={90}>90 min</option>
                    <option value={120}>120 min</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={!hasValidSavedDisplayName || addingSlot}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium disabled:opacity-50 whitespace-nowrap"
                  >
                    <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                    <span>{addingSlot ? 'Adding...' : 'Add Slot'}</span>
                  </button>
                </div>
              </fieldset>
            </form>

            {slotError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {slotError}
              </p>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              {upcomingSlots.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                  No upcoming availability slots scheduled yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {upcomingSlots.map((slot) => {
                    const duration = getDurationMinutes(slot.start, slot.end);
                    return (
                      <li
                        key={slot.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                      >
                        <div className="space-y-0.5">
                          <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                            {formatFullSlotLocal(slot.start, slot.end)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {duration} min
                            {' · '}
                            {slot.isBooked ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Booked
                              </span>
                            ) : (slot.pendingCount ?? 0) > 0 ? (
                              <span className="text-amber-700 dark:text-amber-300 font-medium">
                                {slot.pendingCount} pending{' '}
                                {slot.pendingCount === 1 ? 'request' : 'requests'}
                              </span>
                            ) : (
                              <span>Open</span>
                            )}
                          </p>
                        </div>

                        {!slot.isBooked && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSlot(slot.id)}
                            aria-label="Remove availability slot"
                            className="inline-flex items-center gap-1 self-start sm:self-auto px-2.5 py-1.5 rounded-md text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
