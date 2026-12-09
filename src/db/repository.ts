import { and, asc, desc, eq, gt, inArray, ne, or } from 'drizzle-orm';
import { db } from './index.ts';
import { feedback, profiles, requests, skills, slots } from './schema.ts';
import { ensureDatabaseSeeded } from './seed-data.ts';
import {
  generatePrepBrief,
  parsePrepBrief,
  serializePrepBrief,
} from '../services/prep-brief.ts';
import { validateMeetingDetails } from '../lib/meeting-details.ts';
import type {
  AvailabilityPreset,
  FeedbackDTO,
  MyProfileResponseDTO,
  ProfileDTO,
  RequestStatus,
  SessionRequestDTO,
  SkillDTO,
  SkillLevel,
  SlotDTO,
  TutorDetailDTO,
  TutorSummaryDTO,
} from '../types/api.ts';

export class AppError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'APP_ERROR', options?: { cause?: unknown }) {
    super(message, options);
    this.status = status;
    this.code = code;
  }
}

function isPgUniqueViolation(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } };
  return err?.code === '23505' || err?.cause?.code === '23505';
}

function mapProfile(row: typeof profiles.$inferSelect): ProfileDTO {
  return {
    id: row.id,
    displayName: row.displayName,
    bio: row.bio,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapSkill(row: typeof skills.$inferSelect): SkillDTO {
  return {
    id: row.id,
    tutorId: row.tutorId,
    subject: row.subject,
    level: row.level as SkillLevel,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapSlot(
  row: typeof slots.$inferSelect,
  extras?: { isBooked?: boolean; pendingCount?: number; alreadyRequestedByMe?: boolean }
): SlotDTO {
  return {
    id: row.id,
    tutorId: row.tutorId,
    start: row.start.toISOString(),
    end: row.end.toISOString(),
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    ...extras,
  };
}

export function isValidDisplayName(name: string | null | undefined): boolean {
  const trimmed = (name ?? '').trim();
  return trimmed.length >= 2 && trimmed.length <= 60;
}

async function assertValidTutorDisplayName(tutorId: string): Promise<void> {
  const [profile] = await db
    .select({ displayName: profiles.displayName })
    .from(profiles)
    .where(eq(profiles.id, tutorId))
    .limit(1);

  if (!profile || !isValidDisplayName(profile.displayName)) {
    throw new AppError(
      400,
      'Please set a display name (2–60 characters) in your profile before adding skills or availability slots.',
      'DISPLAY_NAME_REQUIRED'
    );
  }
}

export async function ensureProfile(uid: string, defaultDisplayName: string): Promise<ProfileDTO> {
  try {
    const cleanName = defaultDisplayName.trim().slice(0, 60);
    await db
      .insert(profiles)
      .values({
        id: uid,
        displayName: cleanName,
        bio: '',
        isDemo: false,
      })
      .onConflictDoNothing({ target: profiles.id });

    const [row] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
    if (!row) {
      throw new AppError(500, 'Unable to initialize user profile.', 'PROFILE_INIT_FAILED');
    }
    return mapProfile(row);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in ensureProfile:', error);
    throw new AppError(500, 'Failed to access user profile. Please try again later.', 'DB_ERROR', {
      cause: error,
    });
  }
}

export async function getMyProfileData(uid: string): Promise<MyProfileResponseDTO> {
  try {
    const [profileRow] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
    if (!profileRow) {
      throw new AppError(404, 'Profile not found.', 'PROFILE_NOT_FOUND');
    }

    const mySkills = await db
      .select()
      .from(skills)
      .where(eq(skills.tutorId, uid))
      .orderBy(asc(skills.subject));

    const mySlots = await db
      .select()
      .from(slots)
      .where(eq(slots.tutorId, uid))
      .orderBy(asc(slots.start));

    const slotIds = mySlots.map((s) => s.id);
    const slotReqs =
      slotIds.length > 0
        ? await db.select().from(requests).where(inArray(requests.slotId, slotIds))
        : [];

    const bookedSlotIds = new Set<number>();
    const pendingCounts = new Map<number, number>();
    for (const r of slotReqs) {
      if (r.status === 'accepted' || r.status === 'completed') {
        bookedSlotIds.add(r.slotId);
      } else if (r.status === 'pending') {
        pendingCounts.set(r.slotId, (pendingCounts.get(r.slotId) ?? 0) + 1);
      }
    }

    return {
      profile: mapProfile(profileRow),
      skills: mySkills.map(mapSkill),
      slots: mySlots.map((s) =>
        mapSlot(s, {
          isBooked: bookedSlotIds.has(s.id),
          pendingCount: pendingCounts.get(s.id) ?? 0,
        })
      ),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in getMyProfileData:', error);
    throw new AppError(500, 'Failed to load profile data.', 'DB_ERROR', { cause: error });
  }
}

export async function updateOwnProfile(
  callerUid: string,
  targetUid: string,
  data: { displayName: string; bio: string }
): Promise<ProfileDTO> {
  if (callerUid !== targetUid) {
    throw new AppError(403, 'You can only edit your own profile.', 'FORBIDDEN_PROFILE_EDIT');
  }
  if (!isValidDisplayName(data.displayName)) {
    throw new AppError(
      400,
      'Display name must be between 2 and 60 characters.',
      'INVALID_DISPLAY_NAME'
    );
  }

  try {
    const [updated] = await db
      .update(profiles)
      .set({
        displayName: data.displayName.trim(),
        bio: data.bio.trim(),
      })
      .where(eq(profiles.id, callerUid))
      .returning();

    if (!updated) {
      throw new AppError(404, 'Profile not found.', 'PROFILE_NOT_FOUND');
    }
    return mapProfile(updated);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in updateOwnProfile:', error);
    throw new AppError(500, 'Failed to update profile.', 'DB_ERROR', { cause: error });
  }
}

export async function addSkill(
  tutorId: string,
  data: { subject: string; level: SkillLevel }
): Promise<SkillDTO> {
  try {
    await assertValidTutorDisplayName(tutorId);
    const subjectTrimmed = data.subject.trim();
    const existing = await db
      .select()
      .from(skills)
      .where(and(eq(skills.tutorId, tutorId), eq(skills.level, data.level)));

    const duplicate = existing.find(
      (s) => s.subject.toLowerCase() === subjectTrimmed.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(
        409,
        `You already listed "${subjectTrimmed}" at the ${data.level} level.`,
        'DUPLICATE_SKILL'
      );
    }

    const [inserted] = await db
      .insert(skills)
      .values({
        tutorId,
        subject: subjectTrimmed,
        level: data.level,
        isDemo: false,
      })
      .returning();

    return mapSkill(inserted);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in addSkill:', error);
    throw new AppError(500, 'Failed to add skill.', 'DB_ERROR', { cause: error });
  }
}

export async function deleteSkill(callerUid: string, skillId: number): Promise<void> {
  try {
    const [existing] = await db.select().from(skills).where(eq(skills.id, skillId)).limit(1);
    if (!existing) {
      throw new AppError(404, 'Skill not found.', 'SKILL_NOT_FOUND');
    }
    if (existing.tutorId !== callerUid) {
      throw new AppError(403, 'You can only remove skills from your own profile.', 'FORBIDDEN');
    }
    await db.delete(skills).where(eq(skills.id, skillId));
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in deleteSkill:', error);
    throw new AppError(500, 'Failed to remove skill.', 'DB_ERROR', { cause: error });
  }
}

export async function addSlot(
  tutorId: string,
  data: { start: Date; end: Date }
): Promise<SlotDTO> {
  const now = new Date();
  if (data.start.getTime() <= now.getTime()) {
    throw new AppError(400, 'Availability slots must start in the future.', 'PAST_SLOT');
  }
  if (data.end.getTime() <= data.start.getTime()) {
    throw new AppError(400, 'End time must be after start time.', 'INVALID_SLOT_RANGE');
  }
  const durationMinutes = (data.end.getTime() - data.start.getTime()) / (1000 * 60);
  if (durationMinutes < 15 || durationMinutes > 240) {
    throw new AppError(
      400,
      'Slot duration must be between 15 minutes and 4 hours.',
      'INVALID_SLOT_DURATION'
    );
  }

  try {
    await assertValidTutorDisplayName(tutorId);
    const existingSlots = await db
      .select()
      .from(slots)
      .where(and(eq(slots.tutorId, tutorId), gt(slots.end, now)));

    const overlaps = existingSlots.some(
      (s) => data.start < s.end && data.end > s.start
    );
    if (overlaps) {
      throw new AppError(
        409,
        'This time slot overlaps with one of your existing availability slots.',
        'OVERLAPPING_SLOT'
      );
    }

    const [inserted] = await db
      .insert(slots)
      .values({
        tutorId,
        start: data.start,
        end: data.end,
        isDemo: false,
      })
      .returning();

    return mapSlot(inserted, { isBooked: false, pendingCount: 0 });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in addSlot:', error);
    throw new AppError(500, 'Failed to add availability slot.', 'DB_ERROR', { cause: error });
  }
}

export async function deleteSlot(callerUid: string, slotId: number): Promise<void> {
  try {
    const [existing] = await db.select().from(slots).where(eq(slots.id, slotId)).limit(1);
    if (!existing) {
      throw new AppError(404, 'Slot not found.', 'SLOT_NOT_FOUND');
    }
    if (existing.tutorId !== callerUid) {
      throw new AppError(403, 'You can only remove your own availability slots.', 'FORBIDDEN');
    }

    const activeReqs = await db
      .select()
      .from(requests)
      .where(
        and(
          eq(requests.slotId, slotId),
          inArray(requests.status, ['accepted', 'completed'])
        )
      )
      .limit(1);

    if (activeReqs.length > 0) {
      throw new AppError(
        409,
        'Cannot remove a slot that already has an accepted or completed session.',
        'SLOT_BOOKED'
      );
    }

    await db.delete(slots).where(eq(slots.id, slotId));
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in deleteSlot:', error);
    throw new AppError(500, 'Failed to delete slot.', 'DB_ERROR', { cause: error });
  }
}

export interface FindTutorsFilter {
  subject?: string;
  level?: SkillLevel | '';
  availability?: AvailabilityPreset;
  date?: string; // YYYY-MM-DD in viewer's local date
  tzOffsetMinutes?: number; // JS Date.getTimezoneOffset() from viewer
}

function getAvailabilityBounds(filter: FindTutorsFilter): { from: Date; to: Date | null } {
  const now = new Date();
  const tzOffsetMs = (filter.tzOffsetMinutes ?? 0) * 60 * 1000;

  if (filter.date && /^\d{4}-\d{2}-\d{2}$/.test(filter.date)) {
    const [year, month, day] = filter.date.split('-').map(Number);
    // Start of local day converted to UTC: Date.UTC(y, m-1, d) + tzOffsetMs
    const dayStartUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) + tzOffsetMs;
    const dayEndUtcMs = dayStartUtcMs + 24 * 60 * 60 * 1000;
    const from = new Date(Math.max(now.getTime(), dayStartUtcMs));
    const to = new Date(dayEndUtcMs);
    return { from, to };
  }

  const preset = filter.availability || 'anytime';
  if (preset === 'today') {
    const localNow = new Date(now.getTime() - tzOffsetMs);
    const endOfLocalDayUtcMs =
      Date.UTC(
        localNow.getUTCFullYear(),
        localNow.getUTCMonth(),
        localNow.getUTCDate() + 1,
        0,
        0,
        0,
        0
      ) + tzOffsetMs;
    return { from: now, to: new Date(endOfLocalDayUtcMs) };
  }
  if (preset === 'next3days') {
    return { from: now, to: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000) };
  }
  if (preset === 'week') {
    return { from: now, to: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) };
  }

  return { from: now, to: null };
}

export async function findTutors(filter: FindTutorsFilter = {}): Promise<TutorSummaryDTO[]> {
  try {
    await ensureDatabaseSeeded();
    const now = new Date();

    const [allSkills, allProfiles, futureSlots, activeFutureReqs, ratingRows] = await Promise.all([
      db.select().from(skills).orderBy(asc(skills.subject)),
      db.select().from(profiles),
      db.select().from(slots).where(gt(slots.start, now)).orderBy(asc(slots.start)),
      db
        .select({ slotId: requests.slotId })
        .from(requests)
        .innerJoin(slots, eq(requests.slotId, slots.id))
        .where(
          and(
            gt(slots.start, now),
            inArray(requests.status, ['accepted', 'completed'])
          )
        ),
      db
        .select({
          tutorId: slots.tutorId,
          rating: feedback.rating,
        })
        .from(feedback)
        .innerJoin(requests, eq(feedback.requestId, requests.id))
        .innerJoin(slots, eq(requests.slotId, slots.id)),
    ]);

    if (allSkills.length === 0) return [];

    const tutorIdsWithSkills = new Set(allSkills.map((s) => s.tutorId));
    const tutorProfiles = allProfiles.filter((p) => tutorIdsWithSkills.has(p.id));
    const bookedFutureSlotIds = new Set(activeFutureReqs.map((r) => r.slotId));

    const ratingsByTutor = new Map<string, { sum: number; count: number }>();
    for (const row of ratingRows) {
      const current = ratingsByTutor.get(row.tutorId) ?? { sum: 0, count: 0 };
      current.sum += row.rating;
      current.count += 1;
      ratingsByTutor.set(row.tutorId, current);
    }

    const skillsByTutor = new Map<string, SkillDTO[]>();
    for (const s of allSkills) {
      const list = skillsByTutor.get(s.tutorId) ?? [];
      list.push(mapSkill(s));
      skillsByTutor.set(s.tutorId, list);
    }

    const freeSlotsByTutor = new Map<string, SlotDTO[]>();
    for (const slot of futureSlots) {
      if (bookedFutureSlotIds.has(slot.id)) continue;
      const list = freeSlotsByTutor.get(slot.tutorId) ?? [];
      list.push(mapSlot(slot, { isBooked: false }));
      freeSlotsByTutor.set(slot.tutorId, list);
    }

    const subjectQuery = (filter.subject ?? '').trim().toLowerCase();
    const levelFilter = filter.level ?? '';
    const hasAvailabilityConstraint =
      Boolean(filter.date) || (filter.availability && filter.availability !== 'anytime');
    const bounds = getAvailabilityBounds(filter);

    const results: TutorSummaryDTO[] = [];

    for (const profile of tutorProfiles) {
      if (!isValidDisplayName(profile.displayName)) continue;

      const tutorSkills = skillsByTutor.get(profile.id) ?? [];
      if (tutorSkills.length === 0) continue;

      if (subjectQuery) {
        const subjectMatch =
          tutorSkills.some((s) => s.subject.toLowerCase().includes(subjectQuery)) ||
          profile.bio.toLowerCase().includes(subjectQuery) ||
          profile.displayName.toLowerCase().includes(subjectQuery);
        if (!subjectMatch) continue;
      }

      if (levelFilter) {
        const levelMatch = tutorSkills.some((s) => {
          const matchesLevel = s.level === levelFilter;
          if (!subjectQuery) return matchesLevel;
          return matchesLevel && (s.subject.toLowerCase().includes(subjectQuery) || profile.bio.toLowerCase().includes(subjectQuery));
        });
        if (!levelMatch) continue;
      }

      const allFreeSlots = freeSlotsByTutor.get(profile.id) ?? [];
      const matchingFreeSlots = allFreeSlots.filter((slot) => {
        const startDate = new Date(slot.start);
        if (startDate < bounds.from) return false;
        if (bounds.to && startDate >= bounds.to) return false;
        return true;
      });

      if (hasAvailabilityConstraint && matchingFreeSlots.length === 0) {
        continue;
      }

      const ratingStats = ratingsByTutor.get(profile.id);
      const averageRating = ratingStats
        ? Math.round((ratingStats.sum / ratingStats.count) * 10) / 10
        : null;

      results.push({
        id: profile.id,
        displayName: profile.displayName,
        bio: profile.bio,
        isDemo: profile.isDemo,
        skills: tutorSkills,
        averageRating,
        reviewCount: ratingStats?.count ?? 0,
        freeSlotCount: matchingFreeSlots.length,
        nextFreeSlot: matchingFreeSlots[0] ?? null,
      });
    }

    // Sort: tutors with free slots first (soonest slot first), then by average rating
    results.sort((a, b) => {
      if (a.nextFreeSlot && !b.nextFreeSlot) return -1;
      if (!a.nextFreeSlot && b.nextFreeSlot) return 1;
      if (a.nextFreeSlot && b.nextFreeSlot) {
        const diff =
          new Date(a.nextFreeSlot.start).getTime() - new Date(b.nextFreeSlot.start).getTime();
        if (diff !== 0) return diff;
      }
      return (b.averageRating ?? 0) - (a.averageRating ?? 0);
    });

    return results;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in findTutors:', error);
    throw new AppError(500, 'Failed to search tutors. Please try again later.', 'DB_ERROR', {
      cause: error,
    });
  }
}

export async function getTutorById(
  tutorId: string,
  viewerUid?: string
): Promise<TutorDetailDTO> {
  try {
    await ensureDatabaseSeeded();
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, tutorId))
      .limit(1);

    if (!profile) {
      throw new AppError(404, 'Tutor profile not found.', 'TUTOR_NOT_FOUND');
    }

    const tutorSkills = await db
      .select()
      .from(skills)
      .where(eq(skills.tutorId, tutorId))
      .orderBy(asc(skills.subject));

    const now = new Date();
    const futureSlots = await db
      .select()
      .from(slots)
      .where(and(eq(slots.tutorId, tutorId), gt(slots.start, now)))
      .orderBy(asc(slots.start));

    const futureSlotIds = futureSlots.map((s) => s.id);
    const futureReqs =
      futureSlotIds.length > 0
        ? await db.select().from(requests).where(inArray(requests.slotId, futureSlotIds))
        : [];

    const bookedSlotIds = new Set<number>();
    const requestedByViewer = new Set<number>();
    for (const r of futureReqs) {
      if (r.status === 'accepted' || r.status === 'completed') {
        bookedSlotIds.add(r.slotId);
      }
      if (viewerUid && r.learnerId === viewerUid) {
        requestedByViewer.add(r.slotId);
      }
    }

    const freeSlots = futureSlots
      .filter((s) => !bookedSlotIds.has(s.id))
      .map((s) =>
        mapSlot(s, {
          isBooked: false,
          alreadyRequestedByMe: requestedByViewer.has(s.id),
        })
      );

    const reviewRows = await db
      .select({
        id: feedback.id,
        requestId: feedback.requestId,
        rating: feedback.rating,
        comment: feedback.comment,
        isDemo: feedback.isDemo,
        createdAt: feedback.createdAt,
        learnerName: profiles.displayName,
      })
      .from(feedback)
      .innerJoin(requests, eq(feedback.requestId, requests.id))
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .innerJoin(profiles, eq(requests.learnerId, profiles.id))
      .where(eq(slots.tutorId, tutorId))
      .orderBy(desc(feedback.createdAt));

    const reviews: FeedbackDTO[] = reviewRows.map((r) => ({
      id: r.id,
      requestId: r.requestId,
      rating: r.rating,
      comment: r.comment,
      learnerName: r.learnerName,
      isDemo: r.isDemo,
      createdAt: r.createdAt.toISOString(),
    }));

    const averageRating =
      reviews.length > 0
        ? Math.round(
            (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length) * 10
          ) / 10
        : null;

    return {
      id: profile.id,
      displayName: profile.displayName,
      bio: profile.bio,
      isDemo: profile.isDemo,
      skills: tutorSkills.map(mapSkill),
      averageRating,
      reviewCount: reviews.length,
      freeSlotCount: freeSlots.length,
      nextFreeSlot: freeSlots[0] ?? null,
      freeSlots,
      reviews,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in getTutorById:', error);
    throw new AppError(500, 'Failed to load tutor profile.', 'DB_ERROR', { cause: error });
  }
}

export async function createSessionRequest(
  learnerId: string,
  slotId: number,
  topicNote?: string | null
): Promise<SessionRequestDTO> {
  const cleanedNote = typeof topicNote === 'string' ? topicNote.trim() : '';
  if (cleanedNote.length > 200) {
    throw new AppError(400, 'Topic note must be 200 characters or fewer.', 'INVALID_TOPIC_NOTE');
  }
  const normalizedTopicNote = cleanedNote.length > 0 ? cleanedNote : null;

  try {
    const [slot] = await db.select().from(slots).where(eq(slots.id, slotId)).limit(1);
    if (!slot) {
      throw new AppError(404, 'The selected time slot could not be found.', 'SLOT_NOT_FOUND');
    }

    if (slot.tutorId === learnerId) {
      throw new AppError(
        403,
        'You cannot request your own availability slot.',
        'SELF_BOOKING_FORBIDDEN'
      );
    }

    const now = new Date();
    if (slot.start.getTime() <= now.getTime()) {
      throw new AppError(
        400,
        'This time slot is in the past and can no longer be requested.',
        'PAST_SLOT'
      );
    }

    const existingForSlot = await db
      .select()
      .from(requests)
      .where(eq(requests.slotId, slotId));

    const alreadyBooked = existingForSlot.some(
      (r) => r.status === 'accepted' || r.status === 'completed'
    );
    if (alreadyBooked) {
      throw new AppError(
        409,
        'This time slot has already been booked by another learner.',
        'SLOT_ALREADY_BOOKED'
      );
    }

    const alreadyRequested = existingForSlot.some((r) => r.learnerId === learnerId);
    if (alreadyRequested) {
      throw new AppError(
        409,
        'You have already submitted a request for this time slot.',
        'DUPLICATE_REQUEST'
      );
    }

    const [created] = await db
      .insert(requests)
      .values({
        learnerId,
        slotId,
        status: 'pending',
        topicNote: normalizedTopicNote,
        prepBrief: null,
        isDemo: false,
      })
      .returning();

    return await getRequestById(created.id, learnerId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isPgUniqueViolation(error)) {
      throw new AppError(
        409,
        'You have already submitted a request for this time slot.',
        'DUPLICATE_REQUEST',
        { cause: error }
      );
    }
    console.error('Database error in createSessionRequest:', error);
    throw new AppError(500, 'Failed to create session request.', 'DB_ERROR', { cause: error });
  }
}

async function hydrateRequests(
  rows: Array<{
    request: typeof requests.$inferSelect;
    slot: typeof slots.$inferSelect;
  }>,
  viewerUid: string
): Promise<SessionRequestDTO[]> {
  if (rows.length === 0) return [];

  const profileIds = Array.from(
    new Set(rows.flatMap((r) => [r.request.learnerId, r.slot.tutorId]))
  );
  const tutorIds = Array.from(new Set(rows.map((r) => r.slot.tutorId)));
  const requestIds = rows.map((r) => r.request.id);

  const [profileRows, skillRows, feedbackRows] = await Promise.all([
    db.select().from(profiles).where(inArray(profiles.id, profileIds)),
    db.select().from(skills).where(inArray(skills.tutorId, tutorIds)),
    db.select().from(feedback).where(inArray(feedback.requestId, requestIds)),
  ]);

  const profileMap = new Map(profileRows.map((p) => [p.id, p]));
  const subjectsByTutor = new Map<string, string[]>();
  for (const s of skillRows) {
    const list = subjectsByTutor.get(s.tutorId) ?? [];
    if (!list.includes(s.subject)) list.push(s.subject);
    subjectsByTutor.set(s.tutorId, list);
  }
  const feedbackMap = new Map(feedbackRows.map((f) => [f.requestId, f]));

  return rows.map(({ request, slot }) => {
    const learner = profileMap.get(request.learnerId);
    const tutor = profileMap.get(slot.tutorId);
    const fb = feedbackMap.get(request.id);

    return {
      id: request.id,
      learnerId: request.learnerId,
      learnerName: learner?.displayName ?? 'Peer Learner',
      learnerIsDemo: learner?.isDemo ?? false,
      tutorId: slot.tutorId,
      tutorName: tutor?.displayName ?? 'Peer Tutor',
      tutorIsDemo: tutor?.isDemo ?? false,
      slotId: slot.id,
      slotStart: slot.start.toISOString(),
      slotEnd: slot.end.toISOString(),
      status: request.status as RequestStatus,
      role: slot.tutorId === viewerUid ? 'tutor' : 'learner',
      tutorSubjects: subjectsByTutor.get(slot.tutorId) ?? [],
      topicNote: request.topicNote ?? null,
      prepBrief:
        request.status === 'accepted' || request.status === 'completed'
          ? parsePrepBrief(request.prepBrief)
          : null,
      meetingDetails:
        request.status === 'accepted' || request.status === 'completed'
          ? (request.meetingDetails ?? null)
          : null,
      isDemo: request.isDemo || Boolean(tutor?.isDemo) || Boolean(learner?.isDemo),
      createdAt: request.createdAt.toISOString(),
      feedback: fb
        ? {
            id: fb.id,
            requestId: fb.requestId,
            rating: fb.rating,
            comment: fb.comment,
            learnerName: learner?.displayName,
            isDemo: fb.isDemo,
            createdAt: fb.createdAt.toISOString(),
          }
        : null,
    };
  });
}

export async function getMyRequests(viewerUid: string): Promise<SessionRequestDTO[]> {
  try {
    const rows = await db
      .select({
        request: requests,
        slot: slots,
      })
      .from(requests)
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .where(or(eq(requests.learnerId, viewerUid), eq(slots.tutorId, viewerUid)))
      .orderBy(desc(slots.start));

    return await hydrateRequests(rows, viewerUid);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in getMyRequests:', error);
    throw new AppError(500, 'Failed to load your sessions.', 'DB_ERROR', { cause: error });
  }
}

export async function getRequestById(
  requestId: number,
  viewerUid: string
): Promise<SessionRequestDTO> {
  try {
    const [row] = await db
      .select({
        request: requests,
        slot: slots,
      })
      .from(requests)
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .where(eq(requests.id, requestId))
      .limit(1);

    if (!row) {
      throw new AppError(404, 'Session request not found.', 'REQUEST_NOT_FOUND');
    }

    if (row.request.learnerId !== viewerUid && row.slot.tutorId !== viewerUid) {
      throw new AppError(
        403,
        'You do not have permission to view this session request.',
        'FORBIDDEN_REQUEST_ACCESS'
      );
    }

    const hydrated = await hydrateRequests([row], viewerUid);
    return hydrated[0];
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in getRequestById:', error);
    throw new AppError(500, 'Failed to load session request.', 'DB_ERROR', { cause: error });
  }
}

function selectPrimarySkillForBrief(
  tutorSkills: Array<{ subject: string; level: string }>,
  topicNote: string | null
): { subject: string; level: string } {
  if (tutorSkills.length === 0) {
    return { subject: 'General Study', level: 'beginner' };
  }
  const noteLower = (topicNote ?? '').toLowerCase();
  if (noteLower) {
    let best = tutorSkills[0];
    let bestScore = -1;
    for (const skill of tutorSkills) {
      const words = skill.subject
        .toLowerCase()
        .split(/[^a-z0-9+#]+/)
        .filter((w) => w.length >= 2);
      let score = 0;
      for (const word of words) {
        if (noteLower.includes(word)) score += 2;
      }
      if (noteLower.includes(skill.level.toLowerCase())) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = skill;
      }
    }
    if (bestScore > 0) return best;
  }
  return tutorSkills[0];
}

export async function acceptRequest(
  requestId: number,
  callerUid: string,
  options?: { meetingDetails?: string | null; forceFallback?: boolean }
): Promise<{ request: SessionRequestDTO; autoDeclinedCount: number }> {
  const meetingValidation = validateMeetingDetails(options?.meetingDetails ?? null);
  if (!meetingValidation.valid) {
    throw new AppError(400, meetingValidation.error, 'INVALID_MEETING_DETAILS');
  }

  try {
    const txResult = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          request: requests,
          slot: slots,
        })
        .from(requests)
        .innerJoin(slots, eq(requests.slotId, slots.id))
        .where(eq(requests.id, requestId))
        .limit(1);

      if (!row) {
        throw new AppError(404, 'Session request not found.', 'REQUEST_NOT_FOUND');
      }

      if (row.slot.tutorId !== callerUid) {
        throw new AppError(
          403,
          'Only the tutor who owns this time slot can accept or decline requests.',
          'FORBIDDEN_TUTOR_ONLY'
        );
      }

      if (row.request.status !== 'pending') {
        throw new AppError(
          409,
          `This request cannot be accepted because its status is already "${row.request.status}".`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      if (row.slot.start.getTime() <= Date.now()) {
        throw new AppError(
          400,
          'Cannot accept a request for a time slot that has already started or passed.',
          'PAST_SLOT'
        );
      }

      const conflicting = await tx
        .select({ id: requests.id })
        .from(requests)
        .where(
          and(
            eq(requests.slotId, row.slot.id),
            inArray(requests.status, ['accepted', 'completed'])
          )
        )
        .limit(1);

      if (conflicting.length > 0) {
        throw new AppError(
          409,
          'Another request for this time slot has already been accepted.',
          'SLOT_ALREADY_BOOKED'
        );
      }

      await tx
        .update(requests)
        .set({
          status: 'accepted',
          meetingDetails: meetingValidation.normalized,
        })
        .where(eq(requests.id, requestId));

      const declinedOthers = await tx
        .update(requests)
        .set({ status: 'declined' })
        .where(
          and(
            eq(requests.slotId, row.slot.id),
            ne(requests.id, requestId),
            eq(requests.status, 'pending')
          )
        )
        .returning({ id: requests.id });

      return {
        autoDeclinedCount: declinedOthers.length,
        tutorId: row.slot.tutorId,
        slotStart: row.slot.start,
        slotEnd: row.slot.end,
        topicNote: row.request.topicNote ?? null,
        existingPrepBrief: row.request.prepBrief ?? null,
      };
    });

    // Generate and store prep_brief once upon acceptance (outside the DB lock).
    if (!txResult.existingPrepBrief) {
      const tutorSkills = await db
        .select({ subject: skills.subject, level: skills.level })
        .from(skills)
        .where(eq(skills.tutorId, txResult.tutorId))
        .orderBy(asc(skills.id));

      const primarySkill = selectPrimarySkillForBrief(tutorSkills, txResult.topicNote);
      const durationMinutes = Math.max(
        15,
        Math.round((txResult.slotEnd.getTime() - txResult.slotStart.getTime()) / (1000 * 60))
      );

      const brief = await generatePrepBrief(
        {
          subject: primarySkill.subject,
          level: primarySkill.level,
          durationMinutes,
          topicNote: txResult.topicNote,
        },
        { forceFallback: options?.forceFallback }
      );

      await db
        .update(requests)
        .set({ prepBrief: serializePrepBrief(brief) })
        .where(eq(requests.id, requestId));
    }

    const updated = await getRequestById(requestId, callerUid);
    return { request: updated, autoDeclinedCount: txResult.autoDeclinedCount };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isPgUniqueViolation(error)) {
      throw new AppError(
        409,
        'Another request for this time slot has already been accepted.',
        'SLOT_ALREADY_BOOKED',
        { cause: error }
      );
    }
    console.error('Database error in acceptRequest:', error);
    throw new AppError(500, 'Failed to accept session request.', 'DB_ERROR', { cause: error });
  }
}

export async function declineRequest(
  requestId: number,
  callerUid: string
): Promise<SessionRequestDTO> {
  try {
    const [row] = await db
      .select({
        request: requests,
        slot: slots,
      })
      .from(requests)
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .where(eq(requests.id, requestId))
      .limit(1);

    if (!row) {
      throw new AppError(404, 'Session request not found.', 'REQUEST_NOT_FOUND');
    }

    if (row.slot.tutorId !== callerUid) {
      throw new AppError(
        403,
        'Only the tutor who owns this time slot can accept or decline requests.',
        'FORBIDDEN_TUTOR_ONLY'
      );
    }

    if (row.request.status !== 'pending') {
      throw new AppError(
        409,
        `Only pending requests can be declined (current status: "${row.request.status}").`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    await db
      .update(requests)
      .set({ status: 'declined' })
      .where(eq(requests.id, requestId));

    return await getRequestById(requestId, callerUid);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in declineRequest:', error);
    throw new AppError(500, 'Failed to decline session request.', 'DB_ERROR', { cause: error });
  }
}

export async function updateMeetingDetails(
  requestId: number,
  callerUid: string,
  meetingDetails: string | null | undefined
): Promise<SessionRequestDTO> {
  const validation = validateMeetingDetails(meetingDetails);
  if (!validation.valid) {
    throw new AppError(400, validation.error, 'INVALID_MEETING_DETAILS');
  }

  try {
    const [row] = await db
      .select({
        request: requests,
        slot: slots,
      })
      .from(requests)
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .where(eq(requests.id, requestId))
      .limit(1);

    if (!row) {
      throw new AppError(404, 'Session request not found.', 'REQUEST_NOT_FOUND');
    }

    if (row.slot.tutorId !== callerUid) {
      throw new AppError(
        403,
        'Only the tutor who owns this time slot can set or edit meeting details.',
        'FORBIDDEN_TUTOR_ONLY'
      );
    }

    if (row.request.status !== 'accepted') {
      throw new AppError(
        409,
        `Meeting details can only be updated on accepted sessions (current status: "${row.request.status}").`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    await db
      .update(requests)
      .set({ meetingDetails: validation.normalized })
      .where(eq(requests.id, requestId));

    return await getRequestById(requestId, callerUid);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in updateMeetingDetails:', error);
    throw new AppError(500, 'Failed to update meeting details.', 'DB_ERROR', { cause: error });
  }
}

export async function completeRequest(
  requestId: number,
  callerUid: string
): Promise<SessionRequestDTO> {
  try {
    const [row] = await db
      .select({
        request: requests,
        slot: slots,
      })
      .from(requests)
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .where(eq(requests.id, requestId))
      .limit(1);

    if (!row) {
      throw new AppError(404, 'Session request not found.', 'REQUEST_NOT_FOUND');
    }

    if (row.request.learnerId !== callerUid && row.slot.tutorId !== callerUid) {
      throw new AppError(
        403,
        'Only the learner or tutor participating in this session can mark it completed.',
        'FORBIDDEN_PARTICIPANT_ONLY'
      );
    }

    if (row.request.status !== 'accepted') {
      throw new AppError(
        409,
        `Only accepted sessions can be marked completed (current status: "${row.request.status}").`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (Date.now() < row.slot.end.getTime()) {
      throw new AppError(
        400,
        'Sessions can only be marked completed after the scheduled end time has passed.',
        'SESSION_NOT_ENDED'
      );
    }

    await db
      .update(requests)
      .set({ status: 'completed' })
      .where(eq(requests.id, requestId));

    return await getRequestById(requestId, callerUid);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database error in completeRequest:', error);
    throw new AppError(500, 'Failed to mark session as completed.', 'DB_ERROR', { cause: error });
  }
}

export async function submitFeedback(
  requestId: number,
  callerUid: string,
  data: { rating: number; comment: string }
): Promise<FeedbackDTO> {
  if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) {
    throw new AppError(400, 'Rating must be a whole number between 1 and 5.', 'INVALID_RATING');
  }

  try {
    const [row] = await db
      .select({
        request: requests,
        slot: slots,
      })
      .from(requests)
      .innerJoin(slots, eq(requests.slotId, slots.id))
      .where(eq(requests.id, requestId))
      .limit(1);

    if (!row) {
      throw new AppError(404, 'Session request not found.', 'REQUEST_NOT_FOUND');
    }

    if (row.request.learnerId !== callerUid) {
      throw new AppError(
        403,
        'Only the learner who attended this session can leave feedback.',
        'FORBIDDEN_LEARNER_ONLY'
      );
    }

    if (row.request.status !== 'completed') {
      throw new AppError(
        400,
        'Feedback can only be submitted after the session is marked completed.',
        'SESSION_NOT_COMPLETED'
      );
    }

    const existing = await db
      .select({ id: feedback.id })
      .from(feedback)
      .where(eq(feedback.requestId, requestId))
      .limit(1);

    if (existing.length > 0) {
      throw new AppError(
        409,
        'Feedback has already been submitted for this session.',
        'DUPLICATE_FEEDBACK'
      );
    }

    const [created] = await db
      .insert(feedback)
      .values({
        requestId,
        rating: data.rating,
        comment: data.comment.trim(),
        isDemo: false,
      })
      .returning();

    return {
      id: created.id,
      requestId: created.requestId,
      rating: created.rating,
      comment: created.comment,
      isDemo: created.isDemo,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isPgUniqueViolation(error)) {
      throw new AppError(
        409,
        'Feedback has already been submitted for this session.',
        'DUPLICATE_FEEDBACK',
        { cause: error }
      );
    }
    console.error('Database error in submitFeedback:', error);
    throw new AppError(500, 'Failed to submit feedback.', 'DB_ERROR', { cause: error });
  }
}
