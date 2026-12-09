import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  LogIn,
  MapPin,
  MessageSquare,
  Pencil,
  RefreshCw,
  Sparkles,
  Star,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { api, ApiClientError } from '../lib/api.ts';
import { downloadSessionIcs } from '../lib/calendar.ts';
import {
  formatFullSlotLocal,
  getDurationMinutes,
  getUserTimeZone,
} from '../lib/datetime.ts';
import {
  isAllowedMeetingLink,
  MAX_MEETING_DETAILS_LENGTH,
  validateMeetingDetails,
} from '../lib/meeting-details.ts';
import type { RequestStatus, SessionRequestDTO } from '../types/api.ts';

interface MySessionsPageProps {
  onFindTutors: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type SessionTab = 'pending' | 'accepted' | 'completed' | 'declined';

const STATUS_STYLE: Record<RequestStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className: 'text-amber-700 dark:text-amber-300',
  },
  accepted: {
    label: 'Accepted',
    className: 'text-emerald-700 dark:text-emerald-400',
  },
  completed: {
    label: 'Completed',
    className: 'text-indigo-700 dark:text-indigo-300',
  },
  declined: {
    label: 'Declined',
    className: 'text-rose-700 dark:text-rose-400',
  },
};

export function MySessionsPage({ onFindTutors, onNotify }: MySessionsPageProps) {
  const { user, loading: authLoading, signInWithGoogle, getIdToken } = useAuth();
  const [activeTab, setActiveTab] = useState<SessionTab>('pending');
  const [requests, setRequests] = useState<SessionRequestDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ type: string; message: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Per-request feedback draft state
  const [draftRating, setDraftRating] = useState<Record<number, number>>({});
  const [draftComment, setDraftComment] = useState<Record<number, string>>({});
  const [feedbackError, setFeedbackError] = useState<Record<number, string>>({});
  // Collapsible Session Prep Brief state per request ID (expanded by default on accepted cards)
  const [collapsedBriefs, setCollapsedBriefs] = useState<Record<number, boolean>>({});
  // Per-request meeting details draft/edit state (pending accept & accepted edit)
  const [draftMeetingDetails, setDraftMeetingDetails] = useState<Record<number, string>>({});
  const [meetingError, setMeetingError] = useState<Record<number, string>>({});
  const [editingMeetingId, setEditingMeetingId] = useState<number | null>(null);
  // Track current clock time so "Mark Completed" enables automatically once a slot ends
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const timeZone = getUserTimeZone();

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const data = await api.listMyRequests(token);
      setRequests(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ type: err.errorType, message: err.message });
      } else {
        setError({
          type: 'Unexpected Error',
          message: err instanceof Error ? err.message : 'Unable to load your sessions.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    if (user) {
      loadRequests();
    } else {
      setRequests([]);
    }
  }, [user, loadRequests]);

  const handleAccept = async (req: SessionRequestDTO) => {
    const rawDraft = draftMeetingDetails[req.id] ?? '';
    const validation = validateMeetingDetails(rawDraft);
    if (!validation.valid) {
      setMeetingError((prev) => ({ ...prev, [req.id]: validation.error }));
      return;
    }

    setBusyId(req.id);
    setMeetingError((prev) => {
      const next = { ...prev };
      delete next[req.id];
      return next;
    });

    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      const res = await api.acceptRequest(token, req.id, validation.normalized ?? undefined);
      const extraNote =
        res.autoDeclinedCount > 0
          ? ` ${res.autoDeclinedCount} competing pending ${res.autoDeclinedCount === 1 ? 'request was' : 'requests were'} automatically declined.`
          : '';
      setDraftMeetingDetails((prev) => {
        const next = { ...prev };
        delete next[req.id];
        return next;
      });
      onNotify('success', `Accepted session with ${req.learnerName}.${extraNote}`);
      await loadRequests();
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'Failed to accept request.';
      setMeetingError((prev) => ({ ...prev, [req.id]: message }));
      onNotify('error', message);
    } finally {
      setBusyId(null);
    }
  };

  const handleStartEditMeeting = (req: SessionRequestDTO) => {
    setDraftMeetingDetails((prev) => ({
      ...prev,
      [req.id]: req.meetingDetails ?? '',
    }));
    setMeetingError((prev) => {
      const next = { ...prev };
      delete next[req.id];
      return next;
    });
    setEditingMeetingId(req.id);
  };

  const handleCancelEditMeeting = (requestId: number) => {
    setEditingMeetingId(null);
    setMeetingError((prev) => {
      const next = { ...prev };
      delete next[requestId];
      return next;
    });
  };

  const handleSaveMeetingDetails = async (e: React.FormEvent, req: SessionRequestDTO) => {
    e.preventDefault();
    const rawDraft = draftMeetingDetails[req.id] ?? '';
    const validation = validateMeetingDetails(rawDraft);
    if (!validation.valid) {
      setMeetingError((prev) => ({ ...prev, [req.id]: validation.error }));
      return;
    }

    setBusyId(req.id);
    setMeetingError((prev) => {
      const next = { ...prev };
      delete next[req.id];
      return next;
    });

    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      await api.updateMeetingDetails(token, req.id, validation.normalized ?? '');
      setEditingMeetingId(null);
      onNotify(
        'success',
        validation.normalized ? 'Meeting details updated.' : 'Meeting details cleared.'
      );
      await loadRequests();
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : 'Failed to update meeting details.';
      setMeetingError((prev) => ({ ...prev, [req.id]: message }));
      onNotify('error', message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (req: SessionRequestDTO) => {
    setBusyId(req.id);
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      await api.declineRequest(token, req.id);
      onNotify('info', `Declined request from ${req.learnerName}.`);
      await loadRequests();
    } catch (err) {
      onNotify('error', err instanceof ApiClientError ? err.message : 'Failed to decline request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = async (req: SessionRequestDTO) => {
    setBusyId(req.id);
    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      await api.completeRequest(token, req.id);
      onNotify('success', 'Session marked as completed.');
      await loadRequests();
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Failed to mark session completed.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent, req: SessionRequestDTO) => {
    e.preventDefault();
    const rating = draftRating[req.id] ?? 0;
    const comment = (draftComment[req.id] ?? '').trim();

    if (rating < 1 || rating > 5) {
      setFeedbackError((prev) => ({
        ...prev,
        [req.id]: 'Please select a star rating from 1 to 5.',
      }));
      return;
    }

    setBusyId(req.id);
    setFeedbackError((prev) => {
      const next = { ...prev };
      delete next[req.id];
      return next;
    });

    try {
      const token = await getIdToken();
      if (!token) throw new ApiClientError(401, 'Please sign in again.');
      await api.submitFeedback(token, req.id, { rating, comment });
      onNotify('success', `Feedback submitted for ${req.tutorName}.`);
      await loadRequests();
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : 'Failed to submit feedback.';
      setFeedbackError((prev) => ({ ...prev, [req.id]: message }));
      onNotify('error', message);
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) {
    return <div className="h-48 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />;
  }

  if (!user) {
    return (
      <div className="max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">My Sessions</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Sign in with Google to view your pending, accepted, and completed sessions, manage incoming tutoring requests, and submit feedback.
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

  const counts: Record<SessionTab, number> = {
    pending: requests.filter((r) => r.status === 'pending').length,
    accepted: requests.filter((r) => r.status === 'accepted').length,
    completed: requests.filter((r) => r.status === 'completed').length,
    declined: requests.filter((r) => r.status === 'declined').length,
  };

  const filtered = requests.filter((r) => r.status === activeTab);

  const tabs: Array<{ id: SessionTab; label: string }> = [
    { id: 'pending', label: 'Pending' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'completed', label: 'Completed' },
    { id: 'declined', label: 'Declined' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            My Sessions
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track requests you have sent as a learner and sessions you host as a peer tutor.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{timeZone}</span>
          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Session status tabs"
        className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 gap-1"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap tabular-nums ${
                isActive
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          );
        })}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">Could not load sessions · {error.type}</p>
              <p className="mt-0.5 break-words">{error.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadRequests}
            className="self-start sm:self-auto px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && !error && (
        <div className="space-y-3" aria-label="Loading sessions">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filtered.length === 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <CalendarClock className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No {activeTab} sessions
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {activeTab === 'pending'
              ? 'Request a free slot from a peer tutor, or publish availability slots to receive learner requests.'
              : `Sessions with "${activeTab}" status will appear here.`}
          </p>
          {activeTab === 'pending' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onFindTutors}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
              >
                Browse Tutors
              </button>
            </div>
          )}
        </div>
      )}

      {/* Session List */}
      {!loading && !error && filtered.length > 0 && (
        <div className="space-y-4">
          {filtered.map((req) => {
            const statusInfo = STATUS_STYLE[req.status];
            const isBusy = busyId === req.id;
            const duration = getDurationMinutes(req.slotStart, req.slotEnd);
            const currentRating = draftRating[req.id] ?? 0;

            return (
              <article
                key={req.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {req.role === 'tutor' ? 'Tutoring' : 'Learning'}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className={`font-semibold ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {req.role === 'tutor'
                        ? `Learner: ${req.learnerName}`
                        : `Tutor: ${req.tutorName}`}
                    </h2>

                    {req.tutorSubjects.length > 0 && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {req.tutorSubjects.join(' · ')}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 pt-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>{formatFullSlotLocal(req.slotStart, req.slotEnd)}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span>{duration} min</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.status === 'pending' && req.role === 'tutor' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAccept(req)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecline(req)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}

                    {req.status === 'pending' && req.role === 'learner' && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Waiting for tutor response
                      </span>
                    )}

                    {req.status === 'accepted' && (() => {
                      const hasSlotEnded = nowMs >= new Date(req.slotEnd).getTime();
                      const completeTooltip = !hasSlotEnded
                        ? `Available after the session ends (${formatFullSlotLocal(req.slotStart, req.slotEnd)}).`
                        : 'Mark this session as completed';
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              downloadSessionIcs({
                                requestId: req.id,
                                slotStart: req.slotStart,
                                slotEnd: req.slotEnd,
                                subjects: req.tutorSubjects,
                                partnerName: req.role === 'tutor' ? req.learnerName : req.tutorName,
                                role: req.role,
                                meetingDetails: req.meetingDetails,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add to Calendar</span>
                          </button>
                          <span className="inline-flex" title={completeTooltip}>
                            <button
                              type="button"
                              onClick={() => handleComplete(req)}
                              disabled={isBusy || !hasSlotEnded}
                              title={completeTooltip}
                              aria-disabled={isBusy || !hasSlotEnded}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Mark Completed</span>
                            </button>
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {req.status === 'pending' && req.role === 'tutor' && req.topicNote && (
                  <div className="rounded-lg border border-indigo-200/80 dark:border-indigo-900/70 bg-indigo-50/60 dark:bg-indigo-950/30 px-3.5 py-2.5 text-sm">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>What the learner is stuck on</span>
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-slate-200 break-words">
                      {req.topicNote}
                    </p>
                  </div>
                )}

                {req.status === 'pending' && req.role === 'learner' && req.topicNote && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Your note: </span>
                    {req.topicNote}
                  </p>
                )}

                {req.status === 'pending' && req.role === 'tutor' && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`accept-meeting-${req.id}`}
                        className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Meeting link or campus location{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          (optional)
                        </span>
                      </label>
                      <a
                        href="https://meet.google.com/new"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-indigo-700 dark:text-indigo-300 whitespace-nowrap"
                      >
                        <Video className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Create a Google Meet</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                    <input
                      id={`accept-meeting-${req.id}`}
                      type="text"
                      maxLength={MAX_MEETING_DETAILS_LENGTH}
                      value={draftMeetingDetails[req.id] ?? ''}
                      onChange={(e) => {
                        setDraftMeetingDetails((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }));
                        if (meetingError[req.id]) {
                          setMeetingError((prev) => {
                            const next = { ...prev };
                            delete next[req.id];
                            return next;
                          });
                        }
                      }}
                      placeholder="https://meet.google.com/..., Zoom, Teams, or campus room (leave blank to add later)"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500"
                    />
                    {meetingError[req.id] && (
                      <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                        {meetingError[req.id]}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Accepting this request will automatically decline any other pending requests for this exact time slot and generate a session prep brief.
                    </p>
                  </div>
                )}

                {/* Accepted Session Meeting Details (visible only to the two participants) */}
                {req.status === 'accepted' && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                        Meeting Details
                      </span>
                      {req.role === 'tutor' && editingMeetingId !== req.id && (
                        <button
                          type="button"
                          onClick={() => handleStartEditMeeting(req)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{req.meetingDetails ? 'Edit details' : 'Add meeting details'}</span>
                        </button>
                      )}
                    </div>

                    {req.role === 'tutor' && editingMeetingId === req.id ? (
                      <form
                        onSubmit={(e) => handleSaveMeetingDetails(e, req)}
                        className="space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`edit-meeting-${req.id}`}
                            className="text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Meeting link or campus location
                          </label>
                          <a
                            href="https://meet.google.com/new"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-indigo-700 dark:text-indigo-300 whitespace-nowrap"
                          >
                            <Video className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Create a Google Meet</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        </div>
                        <input
                          id={`edit-meeting-${req.id}`}
                          type="text"
                          maxLength={MAX_MEETING_DETAILS_LENGTH}
                          value={draftMeetingDetails[req.id] ?? ''}
                          onChange={(e) => {
                            setDraftMeetingDetails((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }));
                            if (meetingError[req.id]) {
                              setMeetingError((prev) => {
                                const next = { ...prev };
                                delete next[req.id];
                                return next;
                              });
                            }
                          }}
                          placeholder="https://meet.google.com/..., Zoom, Teams, or campus room"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500"
                        />
                        {meetingError[req.id] && (
                          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                            {meetingError[req.id]}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-50"
                          >
                            {isBusy ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelEditMeeting(req.id)}
                            disabled={isBusy}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : req.meetingDetails && isAllowedMeetingLink(req.meetingDetails) ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <a
                          href={req.meetingDetails}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium whitespace-nowrap"
                        >
                          <Video className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Join session</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all">
                          {req.meetingDetails}
                        </span>
                      </div>
                    ) : req.meetingDetails ? (
                      <div className="flex items-start gap-2 text-sm text-slate-800 dark:text-slate-200">
                        <MapPin
                          className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="break-words">
                          <span className="font-semibold">Meet at: </span>
                          {req.meetingDetails}
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Tutor will share meeting details before the session.
                      </p>
                    )}
                  </div>
                )}

                {/* Collapsible Session Prep Brief (accepted & completed sessions, participant-only) */}
                {(req.status === 'accepted' || req.status === 'completed') && req.prepBrief && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={!collapsedBriefs[req.id]}
                      onClick={() =>
                        setCollapsedBriefs((prev) => ({
                          ...prev,
                          [req.id]: !prev[req.id],
                        }))
                      }
                      className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-100/70 dark:hover:bg-slate-900/60 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {req.prepBrief.mode === 'ai' ? (
                          <Sparkles
                            className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <FileText
                            className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Session Prep Brief
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap ${
                            req.prepBrief.mode === 'ai'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800'
                              : 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {req.prepBrief.label}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        <span>{collapsedBriefs[req.id] ? 'Show' : 'Hide'}</span>
                        {collapsedBriefs[req.id] ? (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                    </button>

                    {!collapsedBriefs[req.id] && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-3 text-sm">
                        {req.topicNote && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Learner&apos;s note:{' '}
                            </span>
                            {req.topicNote}
                          </p>
                        )}

                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            3-Step Agenda
                          </p>
                          <ol className="space-y-1.5 list-decimal list-inside text-slate-700 dark:text-slate-300 leading-relaxed">
                            {req.prepBrief.agenda.map((step, index) => (
                              <li key={index} className="break-words">
                                {step}
                              </li>
                            ))}
                          </ol>
                        </div>

                        {req.prepBrief.practiceQuestion && (
                          <div className="rounded-md border border-indigo-200/70 dark:border-indigo-900/60 bg-white dark:bg-slate-900 px-3.5 py-2.5 space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                              Practice Question
                            </p>
                            <p className="text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                              {req.prepBrief.practiceQuestion}
                            </p>
                          </div>
                        )}

                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Private to you and your session partner.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Completed Feedback Display or Learner Feedback Form */}
                {req.status === 'completed' && req.feedback && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      <span>Learner Feedback: {req.feedback.rating} / 5</span>
                    </div>
                    {req.feedback.comment && (
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {req.feedback.comment}
                      </p>
                    )}
                  </div>
                )}

                {req.status === 'completed' && !req.feedback && req.role === 'learner' && (
                  <form
                    onSubmit={(e) => handleFeedbackSubmit(e, req)}
                    className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
                  >
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Leave Feedback for {req.tutorName}
                    </p>

                    <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Session rating from 1 to 5">
                      {[1, 2, 3, 4, 5].map((value) => {
                        const active = value <= currentRating;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={currentRating === value}
                            aria-label={`Rate ${value} out of 5`}
                            onClick={() => {
                              setDraftRating((prev) => ({ ...prev, [req.id]: value }));
                              if (feedbackError[req.id]) {
                                setFeedbackError((prev) => {
                                  const next = { ...prev };
                                  delete next[req.id];
                                  return next;
                                });
                              }
                            }}
                            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                active
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          </button>
                        );
                      })}
                      {currentRating > 0 && (
                        <span className="ml-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {currentRating} / 5
                        </span>
                      )}
                    </div>

                    <div>
                      <label htmlFor={`comment-${req.id}`} className="sr-only">
                        Optional feedback comment
                      </label>
                      <textarea
                        id={`comment-${req.id}`}
                        rows={2}
                        maxLength={600}
                        value={draftComment[req.id] ?? ''}
                        onChange={(e) =>
                          setDraftComment((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Share what was most helpful about this session (optional)..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
                      />
                    </div>

                    {feedbackError[req.id] && (
                      <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                        {feedbackError[req.id]}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isBusy}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-medium disabled:opacity-50"
                    >
                      {isBusy ? 'Submitting...' : 'Submit Feedback'}
                    </button>
                  </form>
                )}

                {req.status === 'completed' && !req.feedback && req.role === 'tutor' && (
                  <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    Waiting for learner feedback.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
