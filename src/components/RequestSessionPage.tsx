import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { api, ApiClientError } from '../lib/api.ts';
import {
  capitalizeLevel,
  formatFullSlotLocal,
  getDurationMinutes,
  getUserTimeZone,
} from '../lib/datetime.ts';
import type { SessionRequestDTO, TutorDetailDTO } from '../types/api.ts';

interface RequestSessionPageProps {
  tutorId: string;
  initialSlotId?: number;
  onBack: () => void;
  onGoToSessions: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RequestSessionPage({
  tutorId,
  initialSlotId,
  onBack,
  onGoToSessions,
  onNotify,
}: RequestSessionPageProps) {
  const { user, signInWithGoogle, getIdToken } = useAuth();
  const [tutor, setTutor] = useState<TutorDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ type: string; message: string } | null>(null);

  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(initialSlotId ?? null);
  const [topicNote, setTopicNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdRequest, setCreatedRequest] = useState<SessionRequestDTO | null>(null);

  const timeZone = getUserTimeZone();

  const loadTutor = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const token = await getIdToken();
      const data = await api.getTutor(tutorId, token);
      setTutor(data);

      // Preselect a slot ONLY if the learner arrived by clicking a specific slot
      if (initialSlotId) {
        const match = data.freeSlots.find(
          (s) => s.id === initialSlotId && !s.alreadyRequestedByMe
        );
        setSelectedSlotId(match ? match.id : null);
      } else {
        setSelectedSlotId(null);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLoadError({ type: err.errorType, message: err.message });
      } else {
        setLoadError({
          type: 'Unexpected Error',
          message: err instanceof Error ? err.message : 'Unable to load available slots.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [tutorId, initialSlotId, getIdToken]);

  useEffect(() => {
    loadTutor();
  }, [loadTutor, user?.uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user) {
      setFormError('Please sign in with Google before requesting a session.');
      return;
    }

    if (tutor && user.uid === tutor.id) {
      setFormError('You cannot request your own availability slot.');
      return;
    }

    if (!selectedSlotId) {
      setFormError('Please choose an available time slot before submitting.');
      return;
    }

    if (topicNote.trim().length > 200) {
      setFormError('Your note must be 200 characters or fewer.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setFormError('Your sign-in session expired. Please sign in with Google again.');
        return;
      }
      const req = await api.createRequest(token, selectedSlotId, topicNote);
      setCreatedRequest(req);
      onNotify('success', `Session request sent to ${tutor?.displayName || 'the tutor'}.`);
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : 'Failed to submit session request.';
      setFormError(message);
      onNotify('error', message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl space-y-4 animate-pulse" aria-label="Loading booking form">
        <div className="h-5 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
      </div>
    );
  }

  if (loadError || !tutor) {
    return (
      <div className="max-w-2xl space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back</span>
        </button>
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-5 text-sm text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">
                Could not load available slots · {loadError?.type || 'Not Found'}
              </p>
              <p className="mt-0.5 break-words">{loadError?.message || 'Tutor not found.'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadTutor}
            className="self-start sm:self-auto px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium shrink-0"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (createdRequest) {
    return (
      <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Session Request Sent
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Your request with <span className="font-medium text-slate-900 dark:text-slate-100">{tutor.displayName}</span> is now pending tutor approval.
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-sm">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Selected Slot ({timeZone})</p>
          <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
            {formatFullSlotLocal(createdRequest.slotStart, createdRequest.slotEnd)}
          </p>
          {createdRequest.topicNote && (
            <p className="text-xs text-slate-700 dark:text-slate-300 pt-1">
              <span className="font-medium text-slate-500 dark:text-slate-400">Topic note: </span>
              {createdRequest.topicNote}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Status: Pending tutor review
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onGoToSessions}
            className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium"
          >
            View My Sessions
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Back to Tutor
          </button>
        </div>
      </div>
    );
  }

  const isOwnProfile = Boolean(user && user.uid === tutor.id);

  return (
    <div className="max-w-2xl space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back</span>
      </button>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Request Session with {tutor.displayName}
            </h1>
          </div>
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
            {tutor.skills
              .map((s) => `${s.subject} (${capitalizeLevel(s.level)})`)
              .join(' · ')}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Slots are stored in UTC and displayed in your local timezone ({timeZone}).
          </p>
        </div>

        {!user && (
          <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-indigo-950 dark:text-indigo-200">
              Sign in with Google to reserve a slot and track your session in My Sessions.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {isOwnProfile && (
          <div
            role="alert"
            className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200"
          >
            You cannot request your own availability slot. Visit Become a Tutor to manage your schedule.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <fieldset className="space-y-3" disabled={isOwnProfile || submitting}>
            <legend className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Choose a Free Slot</span>
            </legend>

            {tutor.freeSlots.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 py-2">
                No upcoming free slots are available for this tutor right now.
              </p>
            ) : (
              <div className="space-y-2">
                {tutor.freeSlots.map((slot) => {
                  const duration = getDurationMinutes(slot.start, slot.end);
                  const disabled = Boolean(slot.alreadyRequestedByMe);
                  const checked = selectedSlotId === slot.id;
                  return (
                    <label
                      key={slot.id}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                        disabled
                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 opacity-60 cursor-not-allowed'
                          : checked
                            ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="radio"
                          name="slotId"
                          value={slot.id}
                          checked={checked}
                          disabled={disabled}
                          onChange={() => {
                            setSelectedSlotId(slot.id);
                            if (formError) setFormError(null);
                          }}
                          className="h-4 w-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatFullSlotLocal(slot.start, slot.end)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>{duration} min session</span>
                          </p>
                        </div>
                      </div>
                      {disabled && (
                        <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          Already requested
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          {/* Optional single-line topic note */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="request-topic-note"
                className="text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                What are you stuck on? (one line){' '}
                <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                  Optional
                </span>
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {topicNote.length}/200
              </span>
            </div>
            <input
              id="request-topic-note"
              type="text"
              maxLength={200}
              disabled={isOwnProfile || submitting}
              value={topicNote}
              onChange={(e) => {
                setTopicNote(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g., Confused about nested for loops and range() stop values"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 disabled:opacity-60"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Shared with your tutor on the request and used to prepare a short session brief if accepted.
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedSlotId === null && tutor.freeSlots.length > 0 && !isOwnProfile
                ? 'Choose a time slot above to continue.'
                : ''}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  !user ||
                  isOwnProfile ||
                  submitting ||
                  tutor.freeSlots.length === 0 ||
                  selectedSlotId === null
                }
                className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium disabled:opacity-40 whitespace-nowrap"
              >
                {submitting ? 'Submitting Request...' : 'Send Session Request'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
