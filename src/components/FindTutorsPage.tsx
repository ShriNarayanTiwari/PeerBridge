import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { api, ApiClientError } from '../lib/api.ts';
import {
  capitalizeLevel,
  formatFullSlotLocal,
  formatLocalDateInputValue,
  getUserTimeZone,
} from '../lib/datetime.ts';
import type {
  AvailabilityPreset,
  SkillLevel,
  SmartMatchResponseDTO,
  TutorSummaryDTO,
} from '../types/api.ts';

interface FindTutorsPageProps {
  initialSubject?: string;
  onViewProfile: (tutorId: string) => void;
  onRequestSession: (tutorId: string, slotId?: number) => void;
}

interface DisplayError {
  type: string;
  message: string;
}

const LEVEL_OPTIONS: Array<{ value: SkillLevel | ''; label: string }> = [
  { value: '', label: 'All Levels' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const AVAILABILITY_OPTIONS: Array<{ value: AvailabilityPreset; label: string }> = [
  { value: 'anytime', label: 'Anytime' },
  { value: 'today', label: 'Today' },
  { value: 'next3days', label: 'Next 3 Days' },
  { value: 'week', label: 'This Week' },
];

const SAMPLE_PROMPTS = [
  'Beginner Python help with for loops and while loops',
  'Class 10 maths algebra and trigonometry practice',
  'Spoken English confidence and interview preparation',
];

interface CategoryDefinition {
  id: string;
  label: string;
  keywords: string[];
}

const SUBJECT_CATEGORIES: CategoryDefinition[] = [
  { id: 'all', label: 'All Subjects', keywords: [] },
  {
    id: 'school-stem',
    label: 'Maths & Science',
    keywords: [
      'math',
      'algebra',
      'geometry',
      'trigonometry',
      'calculus',
      'physics',
      'chemistry',
      'biology',
      'science',
      'statistics',
      'probability',
      'geography',
      'fractions',
    ],
  },
  {
    id: 'exams-study',
    label: 'Exam Prep & Study',
    keywords: [
      'upsc',
      'jee',
      'neet',
      'competitive',
      'aptitude',
      'ssc',
      'banking',
      'board exam',
      'study skills',
      'active recall',
      'memory',
      'exam',
      'psychology',
    ],
  },
  {
    id: 'languages',
    label: 'Languages',
    keywords: [
      'english',
      'hindi',
      'sanskrit',
      'french',
      'german',
      'spanish',
      'punjabi',
      'tamil',
      'urdu',
      'sign language',
      'isl',
      'grammar',
      'creative writing',
      'poetry',
    ],
  },
  {
    id: 'commerce-humanities',
    label: 'Commerce & Humanities',
    keywords: [
      'history',
      'civics',
      'economics',
      'accountancy',
      'bookkeeping',
      'commerce',
      'gst',
      'social studies',
    ],
  },
  {
    id: 'arts-music',
    label: 'Music, Dance & Arts',
    keywords: [
      'music',
      'vocal',
      'carnatic',
      'guitar',
      'tabla',
      'keyboard',
      'piano',
      'bharatanatyam',
      'kathak',
      'dance',
      'painting',
      'sketching',
      'folk art',
      'illustration',
      'photography',
    ],
  },
  {
    id: 'career-finance',
    label: 'Career & Finance',
    keywords: [
      'interview',
      'resume',
      'linkedin',
      'career',
      'public speaking',
      'debate',
      'storytelling',
      'personal finance',
      'budgeting',
      'mutual fund',
      'tax',
      'excel',
      'workplace',
    ],
  },
  {
    id: 'lifestyle',
    label: 'Hobbies & Wellness',
    keywords: ['chess', 'yoga', 'pranayama', 'cooking', 'meal prep', 'kitchen'],
  },
  {
    id: 'tech',
    label: 'Tech & Digital',
    keywords: [
      'python',
      'programming',
      'javascript',
      'react',
      'typescript',
      'html',
      'sql',
      'data structures',
      'pandas',
      'figma',
      'ui/ux',
      'digital literacy',
      'smartphone',
    ],
  },
];

const PAGE_SIZE = 18;

function tutorMatchesCategory(tutor: TutorSummaryDTO, category: CategoryDefinition): boolean {
  if (category.id === 'all' || category.keywords.length === 0) return true;
  const haystack = `${tutor.skills.map((s) => s.subject).join(' ')} ${tutor.bio}`.toLowerCase();
  return category.keywords.some((kw) => haystack.includes(kw));
}

export function FindTutorsPage({
  initialSubject = '',
  onViewProfile,
  onRequestSession,
}: FindTutorsPageProps) {
  const [subject, setSubject] = useState(initialSubject);
  const [debouncedSubject, setDebouncedSubject] = useState(initialSubject);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [level, setLevel] = useState<SkillLevel | ''>('');
  const [availability, setAvailability] = useState<AvailabilityPreset>('anytime');
  const [specificDate, setSpecificDate] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [tutors, setTutors] = useState<TutorSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<DisplayError | null>(null);

  // Smart Match state
  const [matchQuery, setMatchQuery] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<DisplayError | null>(null);
  const [matchResult, setMatchResult] = useState<SmartMatchResponseDTO | null>(null);

  const timeZone = getUserTimeZone();
  const minDate = formatLocalDateInputValue(new Date());

  useEffect(() => {
    setSubject(initialSubject);
    setDebouncedSubject(initialSubject);
    if (initialSubject) {
      setSelectedCategory('all');
    }
  }, [initialSubject]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSubject(subject);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [subject]);

  const loadTutors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listTutors({
        subject: debouncedSubject,
        level,
        availability: specificDate ? 'anytime' : availability,
        date: specificDate || undefined,
      });
      setTutors(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ type: err.errorType, message: err.message });
      } else {
        setError({
          type: 'Unexpected Error',
          message: err instanceof Error ? err.message : 'Unable to load tutors right now.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedSubject, level, availability, specificDate]);

  useEffect(() => {
    loadTutors();
  }, [loadTutors]);

  const runSmartMatchRequest = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (trimmed.length < 3) {
      setMatchError({
        type: 'Validation Error',
        message: 'Please describe what you want to learn in at least 3 characters.',
      });
      return;
    }
    setMatchLoading(true);
    setMatchError(null);
    try {
      const response = await api.smartMatch(trimmed);
      setMatchResult(response);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setMatchError({ type: err.errorType, message: err.message });
      } else {
        setMatchError({
          type: 'Unexpected Error',
          message: err instanceof Error ? err.message : 'Smart Match failed. Please try again.',
        });
      }
    } finally {
      setMatchLoading(false);
    }
  };

  const handleSmartMatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSmartMatchRequest(matchQuery);
  };

  const handleResetFilters = () => {
    setSubject('');
    setDebouncedSubject('');
    setSelectedCategory('all');
    setLevel('');
    setAvailability('anytime');
    setSpecificDate('');
    setVisibleCount(PAGE_SIZE);
  };

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [debouncedSubject, selectedCategory, level, availability, specificDate]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of SUBJECT_CATEGORIES) {
      counts[cat.id] =
        cat.id === 'all'
          ? tutors.length
          : tutors.filter((t) => tutorMatchesCategory(t, cat)).length;
    }
    return counts;
  }, [tutors]);

  const filteredTutors = useMemo(() => {
    const activeCat = SUBJECT_CATEGORIES.find((c) => c.id === selectedCategory);
    if (!activeCat || activeCat.id === 'all') return tutors;
    return tutors.filter((t) => tutorMatchesCategory(t, activeCat));
  }, [tutors, selectedCategory]);

  const visibleTutors = useMemo(
    () => filteredTutors.slice(0, visibleCount),
    [filteredTutors, visibleCount]
  );

  const hasActiveFilters =
    subject.trim().length > 0 ||
    selectedCategory !== 'all' ||
    level !== '' ||
    availability !== 'anytime' ||
    specificDate !== '';

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Find Peer Tutors
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Connect with volunteer tutors by subject, experience level, and upcoming availability.
          </p>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Timezone: {timeZone}
        </p>
      </div>

      {/* Smart Match Panel */}
      <section
        aria-labelledby="smart-match-heading"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="smart-match-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              <span>Smart Match</span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Describe what you are working on in plain English to rank real tutors from our database.
            </p>
          </div>

          {matchResult && (
            <div className="flex items-center gap-3">
              {matchResult.mode === 'fallback' && matchResult.badge ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 border border-amber-300 dark:border-amber-700 whitespace-nowrap">
                  {matchResult.badge}
                </span>
              ) : (
                <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                  Ranked by Gemini AI
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setMatchResult(null);
                  setMatchError(null);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 underline whitespace-nowrap"
              >
                Clear results
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSmartMatchSubmit} className="flex flex-col sm:flex-row gap-3">
          <label htmlFor="smart-match-input" className="sr-only">
            Describe what you need help learning
          </label>
          <input
            id="smart-match-input"
            type="text"
            value={matchQuery}
            onChange={(e) => {
              setMatchQuery(e.target.value);
              if (matchError) setMatchError(null);
            }}
            placeholder="e.g., I am a beginner stuck on Python for loops and need a walkthrough"
            maxLength={400}
            className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
          />
          <button
            type="submit"
            disabled={matchLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {matchLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Matching...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Find Best Match</span>
              </>
            )}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Try:</span>
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setMatchQuery(sample)}
              className="text-left underline decoration-slate-300 dark:decoration-slate-700 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              “{sample}”
            </button>
          ))}
        </div>

        {matchError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-xs uppercase tracking-wide">{matchError.type}</p>
                <p className="mt-0.5">{matchError.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => runSmartMatchRequest(matchQuery)}
              className="self-start sm:self-auto px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {matchLoading && (
          <div className="pt-2 space-y-3" aria-label="Loading Smart Match results">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="h-24 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        )}

        {!matchLoading && matchResult && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
            {matchResult.matches.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 py-2">
                No matching tutors are currently listed in the database.
              </p>
            ) : (
              <ol className="divide-y divide-slate-200 dark:divide-slate-800">
                {matchResult.matches.map((item, idx) => (
                  <li key={item.tutor.id} className="py-4 first:pt-2 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                          #{idx + 1}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.tutor.displayName}
                        </h3>
                        {item.tutor.averageRating !== null && (
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            · {item.tutor.averageRating.toFixed(1)}/5 ({item.tutor.reviewCount})
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300">{item.reason}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>{item.matchedSkills.join(' · ')}</span>
                        {item.tutor.nextFreeSlot && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Next open: {formatFullSlotLocal(item.tutor.nextFreeSlot.start, item.tutor.nextFreeSlot.end)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewProfile(item.tutor.id)}
                        className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        View Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestSession(item.tutor.id)}
                        disabled={!item.tutor.nextFreeSlot}
                        className="px-3 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white disabled:opacity-40 whitespace-nowrap"
                      >
                        Request Session
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Filter tutors" className="space-y-4">
        {/* Subject Category Filter Bar */}
        <div
          role="group"
          aria-label="Browse by subject category"
          className="flex flex-wrap items-center gap-2"
        >
          {SUBJECT_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const count = categoryCounts[cat.id] ?? 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                aria-pressed={isSelected}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{cat.label}</span>
                {!loading && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isSelected ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Subject Search */}
          <div className="md:col-span-5 relative">
            <label htmlFor="subject-search" className="sr-only">
              Search by subject or keyword
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="subject-search"
              type="search"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Search subject (e.g., Maths, UPSC, Chess, Tabla, Python)..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500"
            />
          </div>

          {/* Skill Level Segmented Control */}
          <div className="md:col-span-7 flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter by skill level"
              className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 gap-1"
            >
              {LEVEL_OPTIONS.map((opt) => (
                <button
                  key={opt.value || 'all'}
                  type="button"
                  onClick={() => setLevel(opt.value)}
                  aria-pressed={level === opt.value}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                    level === opt.value
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Availability Quick Presets + Date Picker */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter by availability preset"
              className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 gap-1"
            >
              {AVAILABILITY_OPTIONS.map((opt) => {
                const isSelected = !specificDate && availability === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setSpecificDate('');
                      setAvailability(opt.value);
                    }}
                    aria-pressed={isSelected}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                      isSelected
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="availability-date" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Date:</span>
              </label>
              <input
                id="availability-date"
                type="date"
                min={minDate}
                value={specificDate}
                onChange={(e) => setSpecificDate(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500"
              />
              {specificDate && (
                <button
                  type="button"
                  onClick={() => setSpecificDate('')}
                  aria-label="Clear date filter"
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              {loading
                ? 'Loading tutors...'
                : `${filteredTutors.length} ${filteredTutors.length === 1 ? 'tutor' : 'tutors'} found`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">Could not load tutors · {error.type}</p>
              <p className="mt-0.5 text-rose-700 dark:text-rose-300 break-words">{error.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadTutors}
            className="self-start sm:self-auto px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Loading tutor directory">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 animate-pulse"
            >
              <div className="flex justify-between gap-4">
                <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
              <div className="h-4 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded" />
              <div className="h-12 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
              <div className="h-9 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredTutors.length === 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No tutors match these filters
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Try switching to All Subjects, broadening your search keyword, clearing the skill level filter, or switching availability to Anytime.
          </p>
          {hasActiveFilters && (
            <div className="pt-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tutor Directory Grid */}
      {!loading && !error && filteredTutors.length > 0 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleTutors.map((tutor) => (
              <article
                key={tutor.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tutor.displayName}
                        </h2>
                      </div>

                      {/* Zero-pill inline skills metadata */}
                      <p className="mt-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 leading-relaxed">
                        {tutor.skills
                          .map((s) => `${s.subject} (${capitalizeLevel(s.level)})`)
                          .join(' · ')}
                      </p>
                    </div>

                    {/* Rating Summary */}
                    <div className="text-right shrink-0">
                      {tutor.averageRating !== null ? (
                        <div className="inline-flex items-center gap-1 text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                          <span>{tutor.averageRating.toFixed(1)}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            ({tutor.reviewCount})
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">New tutor</span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {tutor.bio || 'Volunteer peer tutor ready to collaborate on study goals.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      {tutor.nextFreeSlot ? (
                        <span className="font-mono tabular-nums truncate text-slate-800 dark:text-slate-200">
                          {formatFullSlotLocal(tutor.nextFreeSlot.start, tutor.nextFreeSlot.end)}
                        </span>
                      ) : (
                        <span>No open slots in this range</span>
                      )}
                    </div>
                    {tutor.freeSlotCount > 0 && (
                      <span className="tabular-nums shrink-0 text-slate-500 dark:text-slate-400">
                        {tutor.freeSlotCount} open
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onViewProfile(tutor.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span>Tutor Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestSession(tutor.id)}
                      disabled={!tutor.nextFreeSlot}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-medium disabled:opacity-40 whitespace-nowrap"
                    >
                      <span>Request Session</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {filteredTutors.length > visibleCount && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Showing {visibleTutors.length} of {filteredTutors.length} tutors
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap"
                >
                  Show {Math.min(PAGE_SIZE, filteredTutors.length - visibleCount)} more
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredTutors.length)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  Show all ({filteredTutors.length})
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
