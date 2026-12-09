import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  Code2,
  FlaskConical,
  Globe2,
  Languages,
  LogIn,
  Menu,
  Moon,
  Music,
  Palette,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { getUserTimeZone } from '../lib/datetime.ts';

interface WelcomePageProps {
  onNavigate: (path: string) => void;
}

const SUBJECT_CATEGORIES = [
  {
    title: 'Mathematics',
    query: 'Math',
    summary: 'School algebra, geometry, board exam prep, calculus, and linear algebra.',
    icon: Calculator,
  },
  {
    title: 'English Speaking & Writing',
    query: 'English',
    summary: 'Spoken fluency, workplace communication, grammar, and structured essays.',
    icon: Languages,
  },
  {
    title: 'Hindi & Regional Languages',
    query: 'Hindi',
    summary: 'Everyday spoken Hindi, Devanagari reading, Punjabi, Tamil basics, and French.',
    icon: Globe2,
  },
  {
    title: 'Science',
    query: 'Science',
    summary: 'Conceptual physics, general and organic chemistry, and foundational biology.',
    icon: FlaskConical,
  },
  {
    title: 'Music',
    query: 'Music',
    summary: 'Indian classical vocals, rhythm and music theory, and acoustic guitar.',
    icon: Music,
  },
  {
    title: 'Art & Sketching',
    query: 'Art',
    summary: 'Pencil drawing, perspective basics, watercolour painting, and illustration.',
    icon: Palette,
  },
  {
    title: 'Careers & Interview Prep',
    query: 'Interview',
    summary: 'Resume reviews, mock interviews, workplace spreadsheets, and career planning.',
    icon: Briefcase,
  },
  {
    title: 'Coding & Python',
    query: 'Python',
    summary: 'Beginner Python loops and fundamentals, web development, SQL, and algorithms.',
    icon: Code2,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Find the right peer tutor',
    body: 'Browse tutors across school subjects, languages, arts, careers, and coding—or describe your goal in plain English with Smart Match.',
  },
  {
    number: '02',
    title: 'Request an open time slot',
    body: 'Pick a future slot displayed in your local timezone. Double-booking is blocked automatically on the server once a tutor accepts.',
  },
  {
    number: '03',
    title: 'Learn, review, or volunteer',
    body: 'Track pending, accepted, and completed sessions in My Sessions, leave 1–5 star feedback, and share your own skills on the same account.',
  },
];

const LEARNER_GROUPS = [
  {
    stage: 'School Students (Classes 6–12)',
    description:
      'Build steady clarity in algebra, geometry, physics, chemistry, English writing, and beginner Python without rushing through tough chapters.',
    examples: 'Algebra · Board Exam Maths · Science · English Grammar · Beginner Python',
  },
  {
    stage: 'College Students & Job Seekers',
    description:
      'Prepare for technical and behavioural interviews, refine resumes, practise spoken English, or review calculus, React, and SQL with peers.',
    examples: 'Mock Interviews · Spoken English · Calculus · React · Data Structures',
  },
  {
    stage: 'Working Adults & Lifelong Learners',
    description:
      'Pick up conversational Hindi or French, learn acoustic guitar or classical vocals, paint with watercolours, or strengthen Excel and personal finance.',
    examples: 'Conversational Hindi · Guitar · Classical Vocals · Watercolours · Excel',
  },
];

export function WelcomePage({ onNavigate }: WelcomePageProps) {
  const { user, loading: authLoading, isAdmin, signInWithGoogle, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const timeZone = getUserTimeZone();

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Zone */}
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-md"
          >
            <span className="w-7 h-7 rounded-md bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              PeerBridge
            </span>
          </a>

          {/* Desktop Navigation Links */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="/tutors"
              onClick={(e) => handleLinkClick(e, '/tutors')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Find Tutors
            </a>
            <a
              href="/sessions"
              onClick={(e) => handleLinkClick(e, '/sessions')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              My Sessions
            </a>
            <a
              href="/become-a-tutor"
              onClick={(e) => handleLinkClick(e, '/become-a-tutor')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Become a Tutor
            </a>
            <a
              href="#about"
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              About
            </a>
            {isAdmin && (
              <a
                href="/admin"
                onClick={(e) => handleLinkClick(e, '/admin')}
                className="text-indigo-700 dark:text-indigo-300 hover:text-indigo-900 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
              >
                Admin
              </a>
            )}
          </nav>

          {/* Actions & Mobile Menu Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {user ? (
              <a
                href="/sessions"
                onClick={(e) => handleLinkClick(e, '/sessions')}
                className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                My Sessions
              </a>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={authLoading}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                PeerBridge
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 p-4 space-y-1">
              <a
                href="/"
                onClick={(e) => handleLinkClick(e, '/')}
                className="block px-3 py-3 rounded-lg text-sm font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
              >
                Home
              </a>
              <a
                href="/tutors"
                onClick={(e) => handleLinkClick(e, '/tutors')}
                className="block px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Find Tutors
              </a>
              <a
                href="/sessions"
                onClick={(e) => handleLinkClick(e, '/sessions')}
                className="block px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                My Sessions
              </a>
              <a
                href="/become-a-tutor"
                onClick={(e) => handleLinkClick(e, '/become-a-tutor')}
                className="block px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Become a Tutor
              </a>
              {isAdmin && (
                <a
                  href="/admin"
                  onClick={(e) => handleLinkClick(e, '/admin')}
                  className="block px-3 py-3 rounded-lg text-sm font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15"
                >
                  Admin
                </a>
              )}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              {user ? (
                <div className="space-y-2.5">
                  <p className="text-sm font-medium truncate">{user.displayName || 'Peer Learner'}</p>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await signInWithGoogle();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-indigo-600 text-white text-sm font-medium"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Sign in with Google</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="max-w-3xl space-y-6">
              <p className="text-xs sm:text-sm font-medium text-indigo-700 dark:text-indigo-300">
                Volunteer peer-to-peer learning · Times shown in {timeZone}
              </p>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.12]">
                Learn any subject 1-on-1 with volunteer peer tutors.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Connect with approachable peers for school maths, spoken English, Hindi, science, music, art, career interview prep, and coding. Pick an open slot that matches your schedule, or offer your own skills from the same account.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <a
                  href="/tutors"
                  onClick={(e) => handleLinkClick(e, '/tutors')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-sm font-semibold whitespace-nowrap"
                >
                  <span>Explore Tutors</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>

                {user ? (
                  <a
                    href="/become-a-tutor"
                    onClick={(e) => handleLinkClick(e, '/become-a-tutor')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold whitespace-nowrap"
                  >
                    <span>Become a Tutor</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    disabled={authLoading}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold disabled:opacity-50 whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <span>16+ active subjects</span>
                <span aria-hidden="true">·</span>
                <span>One account for learning and tutoring</span>
                <span aria-hidden="true">·</span>
                <span>UTC scheduling with local time display</span>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works (3 steps) */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              How it works
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Three simple steps from finding a peer tutor to completing your study session.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
              >
                <p className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {step.number}.
                </p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Subject Category Cards */}
        <section id="subjects" className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div className="max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  Explore by subject
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                  From school board exams and spoken languages to music, art, career interviews, and programming.
                </p>
              </div>
              <a
                href="/tutors"
                onClick={(e) => handleLinkClick(e, '/tutors')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>View all tutors</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {SUBJECT_CATEGORIES.map((category) => {
                const Icon = category.icon;
                const href = `/tutors?subject=${encodeURIComponent(category.query)}`;
                return (
                  <a
                    key={category.title}
                    href={href}
                    onClick={(e) => handleLinkClick(e, href)}
                    className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-white dark:hover:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 p-5 flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <Icon
                        className="w-5 h-5 text-indigo-600 dark:text-indigo-400"
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                        {category.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {category.summary}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      <span>Browse tutors</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        {/* Learners From School Students to Adults */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Built for every stage of learning
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Whether you are preparing for Class 10 board exams, practising for your first job interview, or picking up a creative skill after work.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            {LEARNER_GROUPS.map((group) => (
              <div
                key={group.stage}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {group.stage}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {group.description}
                  </p>
                </div>
                <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-medium text-indigo-700 dark:text-indigo-300 leading-relaxed">
                  {group.examples}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* About, Trust & Safety + Sample Data Note */}
        <section id="about" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-6 space-y-3">
                <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                  <h2 className="text-lg font-semibold">Trust & Safety</h2>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every booking and profile update requires verified Google Sign-In, enforced on the server. Session requests are private to the learner and tutor participating, slots cannot be double-booked, and feedback is restricted to learners who have completed a session.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-6 space-y-3">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  About PeerBridge & Sample Data
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  PeerBridge is an open peer-learning directory where anyone can both learn and volunteer as a tutor on a single account. Note: the initial catalogue of 16 tutors, upcoming slots, and past reviews is seeded sample data (flagged <code className="font-mono text-xs">is_demo</code> in the database) provided for exploration alongside real community profiles as volunteers join.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center shrink-0">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                PeerBridge
              </span>
            </div>

            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <a href="/" onClick={(e) => handleLinkClick(e, '/')} className="hover:text-slate-900 dark:hover:text-slate-100">
                Home
              </a>
              <a href="/tutors" onClick={(e) => handleLinkClick(e, '/tutors')} className="hover:text-slate-900 dark:hover:text-slate-100">
                Find Tutors
              </a>
              <a href="/sessions" onClick={(e) => handleLinkClick(e, '/sessions')} className="hover:text-slate-900 dark:hover:text-slate-100">
                My Sessions
              </a>
              <a href="/become-a-tutor" onClick={(e) => handleLinkClick(e, '/become-a-tutor')} className="hover:text-slate-900 dark:hover:text-slate-100">
                Become a Tutor
              </a>
            </nav>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-4">
            Sample data notice: Starter tutor profiles, schedules, and reviews on PeerBridge are demo records seeded for exploration (tracked via <code className="font-mono">is_demo</code> in PostgreSQL) and sit alongside real user accounts created via Google Sign-In.
          </p>
        </div>
      </footer>
    </div>
  );
}
