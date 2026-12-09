import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { AppError } from './repository.ts';
import { feedback, profiles, requests, skills, slots } from './schema.ts';
import type {
  AdminOverviewDTO,
  AdminRatingsDTO,
  AdminReviewRowDTO,
  AdminTableCountsDTO,
  AdminTableName,
  AdminTablePageDTO,
  AdminTutorRatingSummaryDTO,
} from '../types/api.ts';

export const ADMIN_MAX_PAGE_SIZE = 25;

export const ADMIN_TABLE_NAMES: readonly AdminTableName[] = [
  'profiles',
  'skills',
  'slots',
  'requests',
  'feedback',
] as const;

export function isAdminTableName(value: string): value is AdminTableName {
  return (ADMIN_TABLE_NAMES as readonly string[]).includes(value);
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function summarizeDemoSplit(rows: Array<{ isDemo: boolean; total: number }>): AdminTableCountsDTO {
  let demo = 0;
  let real = 0;
  for (const row of rows) {
    if (row.isDemo) demo += row.total;
    else real += row.total;
  }
  return { total: demo + real, demo, real };
}

/**
 * Strictly read-only SELECT queries for the Admin Overview tab.
 */
export async function getAdminOverview(): Promise<AdminOverviewDTO> {
  try {
    const [
      profileCounts,
      skillCounts,
      slotCounts,
      requestCounts,
      feedbackCounts,
      statusRows,
      ratingAggRows,
    ] = await Promise.all([
      db
        .select({ isDemo: profiles.isDemo, total: sql<number>`count(*)::int` })
        .from(profiles)
        .groupBy(profiles.isDemo),
      db
        .select({ isDemo: skills.isDemo, total: sql<number>`count(*)::int` })
        .from(skills)
        .groupBy(skills.isDemo),
      db
        .select({ isDemo: slots.isDemo, total: sql<number>`count(*)::int` })
        .from(slots)
        .groupBy(slots.isDemo),
      db
        .select({ isDemo: requests.isDemo, total: sql<number>`count(*)::int` })
        .from(requests)
        .groupBy(requests.isDemo),
      db
        .select({ isDemo: feedback.isDemo, total: sql<number>`count(*)::int` })
        .from(feedback)
        .groupBy(feedback.isDemo),
      db
        .select({ status: requests.status, total: sql<number>`count(*)::int` })
        .from(requests)
        .groupBy(requests.status),
      db
        .select({
          avgRating: sql<string | null>`round(avg(${feedback.rating})::numeric, 2)::text`,
          totalReviews: sql<number>`count(*)::int`,
        })
        .from(feedback),
    ]);

    const requestsByStatus = {
      pending: 0,
      accepted: 0,
      declined: 0,
      completed: 0,
    };
    for (const row of statusRows) {
      if (
        row.status === 'pending' ||
        row.status === 'accepted' ||
        row.status === 'declined' ||
        row.status === 'completed'
      ) {
        requestsByStatus[row.status] = row.total;
      }
    }

    const ratingAgg = ratingAggRows[0];
    const parsedAvg =
      ratingAgg?.avgRating !== null && ratingAgg?.avgRating !== undefined
        ? Number(ratingAgg.avgRating)
        : null;

    return {
      counts: {
        profiles: summarizeDemoSplit(profileCounts),
        skills: summarizeDemoSplit(skillCounts),
        slots: summarizeDemoSplit(slotCounts),
        requests: summarizeDemoSplit(requestCounts),
        feedback: summarizeDemoSplit(feedbackCounts),
      },
      requestsByStatus,
      overallAverageRating: parsedAvg !== null && Number.isFinite(parsedAvg) ? parsedAvg : null,
      totalReviews: ratingAgg?.totalReviews ?? 0,
    };
  } catch (error) {
    console.error('Database error in getAdminOverview:', error);
    throw new AppError(500, 'Failed to load admin overview statistics.', 'DB_ERROR', {
      cause: error,
    });
  }
}

/**
 * Strictly read-only, parameterized, server-paginated table viewer (capped at 25 rows/page).
 */
export async function getAdminTablePage(params: {
  table: AdminTableName;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminTablePageDTO> {
  const cleanSearch = (params.search ?? '').trim().slice(0, 120);
  const pageSize = Math.min(
    ADMIN_MAX_PAGE_SIZE,
    Math.max(1, Number.isInteger(params.pageSize) ? (params.pageSize as number) : ADMIN_MAX_PAGE_SIZE)
  );
  const requestedPage = Math.max(1, Number.isInteger(params.page) ? (params.page as number) : 1);
  const pattern = cleanSearch ? `%${escapeLikePattern(cleanSearch)}%` : null;

  try {
    if (params.table === 'profiles') {
      const whereClause = pattern
        ? or(
            ilike(profiles.id, pattern),
            ilike(profiles.displayName, pattern),
            ilike(profiles.bio, pattern)
          )
        : undefined;

      const [{ totalRows }] = await db
        .select({ totalRows: sql<number>`count(*)::int` })
        .from(profiles)
        .where(whereClause);

      const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const rows = await db
        .select({
          id: profiles.id,
          display_name: profiles.displayName,
          bio: profiles.bio,
          is_demo: profiles.isDemo,
          created_at: profiles.createdAt,
        })
        .from(profiles)
        .where(whereClause)
        .orderBy(desc(profiles.createdAt), profiles.id)
        .limit(pageSize)
        .offset(offset);

      return {
        table: 'profiles',
        columns: ['id', 'display_name', 'bio', 'is_demo', 'created_at'],
        rows: rows.map((r) => ({
          id: r.id,
          display_name: r.display_name,
          bio: r.bio,
          is_demo: r.is_demo,
          created_at: r.created_at.toISOString(),
        })),
        page,
        pageSize,
        totalRows,
        totalPages,
        search: cleanSearch,
      };
    }

    if (params.table === 'skills') {
      const whereClause = pattern
        ? or(
            ilike(skills.tutorId, pattern),
            ilike(skills.subject, pattern),
            ilike(skills.level, pattern),
            ilike(sql`${skills.id}::text`, pattern)
          )
        : undefined;

      const [{ totalRows }] = await db
        .select({ totalRows: sql<number>`count(*)::int` })
        .from(skills)
        .where(whereClause);

      const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const rows = await db
        .select({
          id: skills.id,
          tutor_id: skills.tutorId,
          subject: skills.subject,
          level: skills.level,
          is_demo: skills.isDemo,
          created_at: skills.createdAt,
        })
        .from(skills)
        .where(whereClause)
        .orderBy(desc(skills.id))
        .limit(pageSize)
        .offset(offset);

      return {
        table: 'skills',
        columns: ['id', 'tutor_id', 'subject', 'level', 'is_demo', 'created_at'],
        rows: rows.map((r) => ({
          id: r.id,
          tutor_id: r.tutor_id,
          subject: r.subject,
          level: r.level,
          is_demo: r.is_demo,
          created_at: r.created_at.toISOString(),
        })),
        page,
        pageSize,
        totalRows,
        totalPages,
        search: cleanSearch,
      };
    }

    if (params.table === 'slots') {
      const whereClause = pattern
        ? or(
            ilike(slots.tutorId, pattern),
            ilike(sql`${slots.id}::text`, pattern),
            ilike(sql`${slots.start}::text`, pattern)
          )
        : undefined;

      const [{ totalRows }] = await db
        .select({ totalRows: sql<number>`count(*)::int` })
        .from(slots)
        .where(whereClause);

      const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const rows = await db
        .select({
          id: slots.id,
          tutor_id: slots.tutorId,
          start: slots.start,
          end: slots.end,
          is_demo: slots.isDemo,
          created_at: slots.createdAt,
        })
        .from(slots)
        .where(whereClause)
        .orderBy(desc(slots.start), desc(slots.id))
        .limit(pageSize)
        .offset(offset);

      return {
        table: 'slots',
        columns: ['id', 'tutor_id', 'start', 'end', 'is_demo', 'created_at'],
        rows: rows.map((r) => ({
          id: r.id,
          tutor_id: r.tutor_id,
          start: r.start.toISOString(),
          end: r.end.toISOString(),
          is_demo: r.is_demo,
          created_at: r.created_at.toISOString(),
        })),
        page,
        pageSize,
        totalRows,
        totalPages,
        search: cleanSearch,
      };
    }

    if (params.table === 'requests') {
      const whereClause = pattern
        ? or(
            ilike(requests.learnerId, pattern),
            ilike(requests.status, pattern),
            ilike(requests.topicNote, pattern),
            ilike(requests.meetingDetails, pattern),
            ilike(sql`${requests.id}::text`, pattern),
            ilike(sql`${requests.slotId}::text`, pattern)
          )
        : undefined;

      const [{ totalRows }] = await db
        .select({ totalRows: sql<number>`count(*)::int` })
        .from(requests)
        .where(whereClause);

      const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;

      const rows = await db
        .select({
          id: requests.id,
          learner_id: requests.learnerId,
          slot_id: requests.slotId,
          status: requests.status,
          topic_note: requests.topicNote,
          meeting_details: requests.meetingDetails,
          has_prep_brief: sql<boolean>`(${requests.prepBrief} IS NOT NULL)`,
          is_demo: requests.isDemo,
          created_at: requests.createdAt,
        })
        .from(requests)
        .where(whereClause)
        .orderBy(desc(requests.createdAt), desc(requests.id))
        .limit(pageSize)
        .offset(offset);

      return {
        table: 'requests',
        columns: [
          'id',
          'learner_id',
          'slot_id',
          'status',
          'topic_note',
          'meeting_details',
          'has_prep_brief',
          'is_demo',
          'created_at',
        ],
        rows: rows.map((r) => ({
          id: r.id,
          learner_id: r.learner_id,
          slot_id: r.slot_id,
          status: r.status,
          topic_note: r.topic_note ?? null,
          meeting_details: r.meeting_details ?? null,
          has_prep_brief: Boolean(r.has_prep_brief),
          is_demo: r.is_demo,
          created_at: r.created_at.toISOString(),
        })),
        page,
        pageSize,
        totalRows,
        totalPages,
        search: cleanSearch,
      };
    }

    // feedback
    const whereClause = pattern
      ? or(
          ilike(feedback.comment, pattern),
          ilike(sql`${feedback.id}::text`, pattern),
          ilike(sql`${feedback.requestId}::text`, pattern),
          ilike(sql`${feedback.rating}::text`, pattern)
        )
      : undefined;

    const [{ totalRows }] = await db
      .select({ totalRows: sql<number>`count(*)::int` })
      .from(feedback)
      .where(whereClause);

    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * pageSize;

    const rows = await db
      .select({
        id: feedback.id,
        request_id: feedback.requestId,
        rating: feedback.rating,
        comment: feedback.comment,
        is_demo: feedback.isDemo,
        created_at: feedback.createdAt,
      })
      .from(feedback)
      .where(whereClause)
      .orderBy(desc(feedback.createdAt), desc(feedback.id))
      .limit(pageSize)
      .offset(offset);

    return {
      table: 'feedback',
      columns: ['id', 'request_id', 'rating', 'comment', 'is_demo', 'created_at'],
      rows: rows.map((r) => ({
        id: r.id,
        request_id: r.request_id,
        rating: r.rating,
        comment: r.comment,
        is_demo: r.is_demo,
        created_at: r.created_at.toISOString(),
      })),
      page,
      pageSize,
      totalRows,
      totalPages,
      search: cleanSearch,
    };
  } catch (error) {
    console.error('Database error in getAdminTablePage:', error);
    throw new AppError(500, 'Failed to query table data.', 'DB_ERROR', { cause: error });
  }
}

/**
 * Strictly read-only SELECT queries for the Admin Ratings & Reviews tab.
 */
export async function getAdminRatings(): Promise<AdminRatingsDTO> {
  try {
    const [feedbackRows, allProfiles] = await Promise.all([
      db
        .select({
          id: feedback.id,
          requestId: feedback.requestId,
          rating: feedback.rating,
          comment: feedback.comment,
          isDemo: feedback.isDemo,
          createdAt: feedback.createdAt,
          tutorId: slots.tutorId,
          learnerId: requests.learnerId,
        })
        .from(feedback)
        .innerJoin(requests, eq(feedback.requestId, requests.id))
        .innerJoin(slots, eq(requests.slotId, slots.id))
        .orderBy(desc(feedback.createdAt), desc(feedback.id)),
      db
        .select({
          id: profiles.id,
          displayName: profiles.displayName,
          isDemo: profiles.isDemo,
        })
        .from(profiles),
    ]);

    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const reviews: AdminReviewRowDTO[] = [];
    const byTutor = new Map<string, { sum: number; count: number }>();
    let totalRatingSum = 0;

    for (const row of feedbackRows) {
      const tutor = profileMap.get(row.tutorId);
      const learner = profileMap.get(row.learnerId);

      reviews.push({
        id: row.id,
        requestId: row.requestId,
        tutorId: row.tutorId,
        tutorName: tutor?.displayName || row.tutorId,
        learnerName: learner?.displayName || row.learnerId,
        rating: row.rating,
        comment: row.comment,
        isDemo: row.isDemo,
        createdAt: row.createdAt.toISOString(),
      });

      totalRatingSum += row.rating;
      const stats = byTutor.get(row.tutorId) ?? { sum: 0, count: 0 };
      stats.sum += row.rating;
      stats.count += 1;
      byTutor.set(row.tutorId, stats);
    }

    const tutorSummaries: AdminTutorRatingSummaryDTO[] = Array.from(byTutor.entries())
      .map(([tutorId, stats]) => {
        const tutor = profileMap.get(tutorId);
        return {
          tutorId,
          tutorName: tutor?.displayName || tutorId,
          isDemo: tutor?.isDemo ?? false,
          averageRating: Math.round((stats.sum / stats.count) * 100) / 100,
          reviewCount: stats.count,
        };
      })
      .sort((a, b) => {
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
        return a.tutorName.localeCompare(b.tutorName);
      });

    const overallAverageRating =
      reviews.length > 0 ? Math.round((totalRatingSum / reviews.length) * 100) / 100 : null;

    return {
      overallAverageRating,
      totalReviews: reviews.length,
      reviews,
      tutorSummaries,
    };
  } catch (error) {
    console.error('Database error in getAdminRatings:', error);
    throw new AppError(500, 'Failed to load ratings and reviews.', 'DB_ERROR', { cause: error });
  }
}
