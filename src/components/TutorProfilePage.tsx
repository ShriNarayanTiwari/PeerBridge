import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Calendar, Clock, Star } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { api, ApiClientError } from '../lib/api.ts';
import {
  capitalizeLevel,
  formatFullSlotLocal,
  formatShortDate,
  getDurationMinutes,
  getUserTimeZone,
} from '../lib/datetime.ts';
import type { TutorDetailDTO } from '../types/api.ts';

interface TutorProfilePageProps {
  tutorId: string;
  onBack: () => void;
  onRequestSlot: (tutorId: string, slotId?: number) => void;
}

export function TutorProfilePage({ tutorId, onBack, onRequestSlot }: TutorProfilePageProps) {
  const { user, getIdToken } = useAuth();
  const [tutor, setTutor] = useState<TutorDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ type: string; message: string } | null>(null);

  const timeZone = getUserTimeZone();

  const loadTutor = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      const data = await api.getTutor(tutorId, token);
      setTutor(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ type: err.errorType, message: err.message });
      } else {
        setError({
          type: 'Unexpected Error',
          message: err instanceof Error ? err.message : 'Unable to load this tutor profile.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [tutorId, getIdToken]);

  useEffect(() => {
    loadTutor();
  }, [loadTutor, user?.uid]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse" aria-label="Loading tutor profile">
        <div className="h-5 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="h-7 w-56 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
          <div className="h-4 w-2/3 bg-slate-100 dark:bg-slate-800/70 rounded" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-48 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          <div className="h-48 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
      </div>
    );
  }

  if (error || !tutor) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Find Tutors</span>
        </button>

        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">
                Unable to load tutor profile · {error?.type || 'Not Found'}
              </p>
              <p className="mt-0.5 break-words">{error?.message || 'Tutor not found.'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadTutor}
            className="self-start sm:self-auto px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium shrink-0"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isOwnProfile = Boolean(user && user.uid === tutor.id);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Find Tutors</span>
      </button>

      {/* Profile Header Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                {tutor.displayName}
              </h1>
              {isOwnProfile && (
                <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  · Your profile
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              {tutor.averageRating !== null ? (
                <span className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span>{tutor.averageRating.toFixed(1)} average rating</span>
                </span>
              ) : (
                <span>No ratings yet</span>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {tutor.reviewCount} {tutor.reviewCount === 1 ? 'review' : 'reviews'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {tutor.freeSlotCount} upcoming open {tutor.freeSlotCount === 1 ? 'slot' : 'slots'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onRequestSlot(tutor.id)}
            disabled={isOwnProfile || tutor.freeSlots.length === 0}
            className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            {isOwnProfile ? 'Your Own Profile' : 'Request Session'}
          </button>
        </div>

        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
          {tutor.bio || 'No bio provided yet.'}
        </p>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Subjects & Levels
          </h2>
          {tutor.skills.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No subjects listed yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {tutor.skills.map((skill) => (
                <li
                  key={skill.id}
                  className="py-2 flex items-center justify-between gap-4 text-sm"
                >
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {skill.subject}
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {capitalizeLevel(skill.level)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Free Slots Section */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Available Slots</span>
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {timeZone}
            </span>
          </div>

          {tutor.freeSlots.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 py-4">
              This tutor has no upcoming unbooked slots right now. Check back later or browse other tutors.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {tutor.freeSlots.map((slot) => {
                const duration = getDurationMinutes(slot.start, slot.end);
                return (
                  <li
                    key={slot.id}
                    className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-medium font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatFullSlotLocal(slot.start, slot.end)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{duration} minutes</span>
                      </p>
                    </div>

                    {isOwnProfile ? (
                      <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        Your slot
                      </span>
                    ) : slot.alreadyRequestedByMe ? (
                      <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                        Already requested
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRequestSlot(tutor.id, slot.id)}
                        className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-medium whitespace-nowrap shrink-0"
                      >
                        Choose Slot
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Feedback / Reviews Section */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>Learner Feedback</span>
          </h2>

          {tutor.reviews.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 py-4">
              No completed session feedback has been submitted for this tutor yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {tutor.reviews.map((review) => (
                <li key={review.id} className="py-3.5 first:pt-1 last:pb-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {review.learnerName || 'Peer Learner'}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {review.rating}/5
                      </span>
                    </div>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatShortDate(review.createdAt)}
                    </span>
                  </div>
                  {review.comment && (
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {review.comment}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
