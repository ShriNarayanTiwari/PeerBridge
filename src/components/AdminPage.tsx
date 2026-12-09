import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  RefreshCw,
  Search,
  Shield,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { api, ApiClientError } from '../lib/api.ts';
import type {
  AdminOverviewDTO,
  AdminRatingsDTO,
  AdminTableName,
  AdminTablePageDTO,
} from '../types/api.ts';

interface AdminPageProps {
  onGoHome: () => void;
}

type AdminTab = 'overview' | 'data' | 'ratings';

const TABLE_OPTIONS: Array<{ id: AdminTableName; label: string; keyColumns: string }> = [
  {
    id: 'profiles',
    label: 'profiles',
    keyColumns: 'id (Firebase UID), display_name, bio, is_demo, created_at',
  },
  {
    id: 'skills',
    label: 'skills',
    keyColumns: 'id, tutor_id (FK -> profiles.id), subject, level, is_demo, created_at',
  },
  {
    id: 'slots',
    label: 'slots',
    keyColumns: 'id, tutor_id (FK -> profiles.id), start (UTC), end (UTC), is_demo, created_at',
  },
  {
    id: 'requests',
    label: 'requests',
    keyColumns:
      'id, learner_id (FK -> profiles.id), slot_id (FK -> slots.id), status, topic_note, meeting_details, has_prep_brief, is_demo, created_at',
  },
  {
    id: 'feedback',
    label: 'feedback',
    keyColumns: 'id, request_id (FK -> requests.id), rating (1-5), comment, is_demo, created_at',
  },
];

function formatDateCell(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatTableCell(column: string, value: string | number | boolean | null): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (
    typeof value === 'string' &&
    (column === 'created_at' || column === 'start' || column === 'end')
  ) {
    return formatDateCell(value);
  }
  return String(value);
}

export function AdminPage({ onGoHome }: AdminPageProps) {
  const { user, loading: authLoading, isAdmin, adminLoading, getIdToken } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [serverForbidden, setServerForbidden] = useState(false);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Data viewer state
  const [selectedTable, setSelectedTable] = useState<AdminTableName>('profiles');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [tableData, setTableData] = useState<AdminTablePageDTO | null>(null);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);

  // Ratings & Reviews state
  const [ratings, setRatings] = useState<AdminRatingsDTO | null>(null);
  const [ratingsLoading, setRatingsLoading] = useState(false);
  const [ratingsError, setRatingsError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setServerForbidden(false);
  }, [user]);

  const loadOverview = useCallback(async () => {
    const token = await getIdToken();
    if (!token) return;
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const data = await api.getAdminOverview(token);
      setOverview(data);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setServerForbidden(true);
        return;
      }
      setOverviewError(
        err instanceof Error ? err.message : 'Failed to load admin overview statistics.'
      );
    } finally {
      setOverviewLoading(false);
    }
  }, [getIdToken]);

  const loadTable = useCallback(async () => {
    const token = await getIdToken();
    if (!token) return;
    setTableLoading(true);
    setTableError(null);
    try {
      const data = await api.getAdminTable(token, {
        table: selectedTable,
        search: debouncedSearch,
        page,
        pageSize: 25,
      });
      setTableData(data);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setServerForbidden(true);
        return;
      }
      setTableError(err instanceof Error ? err.message : 'Failed to load table rows.');
    } finally {
      setTableLoading(false);
    }
  }, [getIdToken, selectedTable, debouncedSearch, page]);

  const loadRatings = useCallback(async () => {
    const token = await getIdToken();
    if (!token) return;
    setRatingsLoading(true);
    setRatingsError(null);
    try {
      const data = await api.getAdminRatings(token);
      setRatings(data);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setServerForbidden(true);
        return;
      }
      setRatingsError(err instanceof Error ? err.message : 'Failed to load ratings and reviews.');
    } finally {
      setRatingsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    if (!user || !isAdmin || serverForbidden) return;
    if (activeTab === 'overview') {
      void loadOverview();
    } else if (activeTab === 'data') {
      void loadTable();
    } else if (activeTab === 'ratings') {
      void loadRatings();
    }
  }, [user, isAdmin, serverForbidden, activeTab, loadOverview, loadTable, loadRatings]);

  if (authLoading || adminLoading) {
    return (
      <div className="py-12 space-y-4">
        <div className="h-7 w-48 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-32 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  if (!user || !isAdmin || serverForbidden) {
    return (
      <section className="max-w-lg mx-auto py-16 text-center space-y-4">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          403 Forbidden
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          You do not have permission to view this page.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Back to Home
          </button>
        </div>
      </section>
    );
  }

  const totalRealRows = overview
    ? overview.counts.profiles.real +
      overview.counts.skills.real +
      overview.counts.slots.real +
      overview.counts.requests.real +
      overview.counts.feedback.real
    : 0;

  const totalDemoRows = overview
    ? overview.counts.profiles.demo +
      overview.counts.skills.demo +
      overview.counts.slots.demo +
      overview.counts.requests.demo +
      overview.counts.feedback.demo
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold uppercase tracking-wider">
            <Shield className="w-4 h-4" aria-hidden="true" />
            <span>Read-only Admin Console</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect PeerBridge records, session counts, and ratings. All views are strictly read-only.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          onClick={() => setActiveTab('overview')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'overview'
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" aria-hidden="true" />
          <span>Overview</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'data'}
          onClick={() => setActiveTab('data')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'data'
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Database className="w-4 h-4" aria-hidden="true" />
          <span>Data viewer</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ratings'}
          onClick={() => setActiveTab('ratings')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'ratings'
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Star className="w-4 h-4" aria-hidden="true" />
          <span>Ratings & Reviews</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {overviewError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{overviewError}</span>
              </div>
              <button
                type="button"
                onClick={loadOverview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {overviewLoading && !overview ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : overview ? (
            <>
              {/* Top Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Overall Average Rating
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {overview.overallAverageRating !== null
                      ? `${overview.overallAverageRating.toFixed(2)} / 5`
                      : 'No ratings yet'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Across {overview.totalReviews} feedback{' '}
                    {overview.totalReviews === 1 ? 'row' : 'rows'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total Profiles
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {overview.counts.profiles.total}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {overview.counts.profiles.real} real · {overview.counts.profiles.demo} demo
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total Session Requests
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {overview.counts.requests.total}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {overview.counts.requests.real} real · {overview.counts.requests.demo} demo
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    All Tables Split (Real vs Demo)
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {totalRealRows} / {totalDemoRows}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Real rows vs seeded demo rows
                  </p>
                </div>
              </div>

              {/* Requests Grouped by Status */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Requests by Status
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(
                    [
                      ['Pending', overview.requestsByStatus.pending],
                      ['Accepted', overview.requestsByStatus.accepted],
                      ['Declined', overview.requestsByStatus.declined],
                      ['Completed', overview.requestsByStatus.completed],
                    ] as const
                  ).map(([label, count]) => (
                    <div
                      key={label}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4"
                    >
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {label}
                      </p>
                      <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {count}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Table Row Counts (Real vs Demo) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Row Counts by Table (Demo vs Real)
                  </h2>
                  <button
                    type="button"
                    onClick={loadOverview}
                    disabled={overviewLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-950/70 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-medium">Table</th>
                        <th className="px-5 py-3 font-medium text-right">Total Rows</th>
                        <th className="px-5 py-3 font-medium text-right">Real (is_demo = false)</th>
                        <th className="px-5 py-3 font-medium text-right">Demo (is_demo = true)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {(
                        ['profiles', 'skills', 'slots', 'requests', 'feedback'] as AdminTableName[]
                      ).map((tbl) => {
                        const counts = overview.counts[tbl];
                        return (
                          <tr
                            key={tbl}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-5 py-3 font-mono text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                              {tbl}
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums">
                              {counts.total}
                            </td>
                            <td className="px-5 py-3 text-right text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                              {counts.real}
                            </td>
                            <td className="px-5 py-3 text-right text-slate-600 dark:text-slate-400 tabular-nums">
                              {counts.demo}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: DATA VIEWER */}
      {activeTab === 'data' && (
        <div className="space-y-5">
          {/* Schema Note */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Schema Reference (Read-Only)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              PeerBridge stores five PostgreSQL tables. Queries are strictly read-only,
              parameterized, and capped at 25 rows per page on the server. Tokens, API keys,
              database credentials, and environment variables are never stored or exposed here.
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-1 text-xs text-slate-600 dark:text-slate-400">
              {TABLE_OPTIONS.map((t) => (
                <li key={t.id}>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {t.label}
                  </span>
                  : {t.keyColumns}
                </li>
              ))}
            </ul>
          </div>

          {/* Table Selector & Search */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select table">
              {TABLE_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTable(t.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-mono text-xs font-medium border transition-colors ${
                    selectedTable === t.id
                      ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-80">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={`Search ${selectedTable}...`}
                aria-label={`Search ${selectedTable} table`}
                maxLength={120}
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {tableError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tableError}</span>
              </div>
              <button
                type="button"
                onClick={loadTable}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Table Output */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950/70 text-xs font-mono text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    {(tableData?.columns ?? []).map((col) => (
                      <th key={col} className="px-4 py-3 font-medium whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {tableLoading ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, tableData?.columns.length ?? 5)}
                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        Loading rows...
                      </td>
                    </tr>
                  ) : tableData && tableData.rows.length > 0 ? (
                    tableData.rows.map((row, rowIdx) => (
                      <tr
                        key={`${tableData.table}-${String(row.id ?? rowIdx)}`}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                      >
                        {tableData.columns.map((col) => {
                          const display = formatTableCell(col, row[col] ?? null);
                          return (
                            <td
                              key={col}
                              title={display}
                              className="px-4 py-2.5 text-slate-700 dark:text-slate-300 max-w-xs truncate whitespace-nowrap"
                            >
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={Math.max(1, tableData?.columns.length ?? 5)}
                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        No matching rows found in <span className="font-mono">{selectedTable}</span>.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {tableData && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  Page {tableData.page} of {tableData.totalPages} · {tableData.totalRows}{' '}
                  {tableData.totalRows === 1 ? 'row' : 'rows'} (max {tableData.pageSize} per page)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={tableLoading || tableData.page <= 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(tableData.totalPages, p + 1))}
                    disabled={tableLoading || tableData.page >= tableData.totalPages}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RATINGS & REVIEWS */}
      {activeTab === 'ratings' && (
        <div className="space-y-6">
          {ratingsError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{ratingsError}</span>
              </div>
              <button
                type="button"
                onClick={loadRatings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {ratingsLoading && !ratings ? (
            <div className="h-40 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ) : ratings ? (
            <>
              {/* Summary Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Platform Average Rating
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {ratings.overallAverageRating !== null
                      ? `${ratings.overallAverageRating.toFixed(2)} / 5`
                      : 'No ratings yet'}
                  </p>
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                  {ratings.totalReviews} {ratings.totalReviews === 1 ? 'review' : 'reviews'} across{' '}
                  {ratings.tutorSummaries.length}{' '}
                  {ratings.tutorSummaries.length === 1 ? 'tutor' : 'tutors'}
                </div>
              </div>

              {/* Per-Tutor Rating Summary */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Tutor Rating Averages
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-950/70 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-medium">Tutor</th>
                        <th className="px-5 py-3 font-medium text-right">Average Rating</th>
                        <th className="px-5 py-3 font-medium text-right">Review Count</th>
                        <th className="px-5 py-3 font-medium text-right">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {ratings.tutorSummaries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-5 py-8 text-center text-slate-500 dark:text-slate-400"
                          >
                            No tutor ratings recorded yet.
                          </td>
                        </tr>
                      ) : (
                        ratings.tutorSummaries.map((tutor) => (
                          <tr
                            key={tutor.tutorId}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                              {tutor.tutorName}
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                              {tutor.averageRating.toFixed(2)} / 5
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                              {tutor.reviewCount}
                            </td>
                            <td className="px-5 py-3 text-right text-xs text-slate-500 dark:text-slate-400">
                              {tutor.isDemo ? 'Demo' : 'Real'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Every Feedback Row */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    All Feedback Rows ({ratings.reviews.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-950/70 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-medium">Tutor</th>
                        <th className="px-5 py-3 font-medium">Rating</th>
                        <th className="px-5 py-3 font-medium">Comment</th>
                        <th className="px-5 py-3 font-medium whitespace-nowrap">Date</th>
                        <th className="px-5 py-3 font-medium">Learner</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {ratings.reviews.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-5 py-8 text-center text-slate-500 dark:text-slate-400"
                          >
                            No feedback rows found.
                          </td>
                        </tr>
                      ) : (
                        ratings.reviews.map((review) => (
                          <tr
                            key={review.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                          >
                            <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {review.tutorName}
                            </td>
                            <td className="px-5 py-3 font-semibold tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
                              {review.rating} / 5
                            </td>
                            <td className="px-5 py-3 text-slate-700 dark:text-slate-300 max-w-md">
                              {review.comment || '—'}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                              {formatDateCell(review.createdAt)}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {review.learnerName}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
