import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { eq, inArray } from 'drizzle-orm';
import { createApp } from '../src/app.ts';
import { db, pool } from '../src/db/index.ts';
import { profiles, skills, slots } from '../src/db/schema.ts';
import { seedDemoData } from '../src/db/seed-data.ts';
import type { AuthenticatedUser } from '../src/middleware/auth.ts';
import { buildSessionIcsContent } from '../src/lib/calendar.ts';
import { generatePrepBrief } from '../src/services/prep-brief.ts';
import { runSmartMatch } from '../src/services/smart-match.ts';

interface TestResult {
  name: string;
  passed: boolean;
  reason: string;
}

const TEST_USERS: Record<string, AuthenticatedUser> = {
  'token-tutor': { uid: 'test_verify_tutor', name: 'Test Tutor', email: 'tutor@test.local', emailVerified: true },
  'token-learner-a': { uid: 'test_verify_learner_a', name: 'Test Learner A', email: 'la@test.local', emailVerified: true },
  'token-learner-b': { uid: 'test_verify_learner_b', name: 'Test Learner B', email: 'lb@test.local', emailVerified: true },
  'token-learner-c': { uid: 'test_verify_learner_c', name: 'Test Learner C', email: 'lc@test.local', emailVerified: true },
  'token-outsider': { uid: 'test_verify_outsider', name: 'Test Outsider', email: 'out@test.local', emailVerified: true },
  'token-nameless': { uid: 'test_verify_nameless', name: '', email: 'nameless@test.local', emailVerified: true },
  'token-admin': { uid: 'test_verify_admin', name: 'Test Admin', email: 'admin.owner@test.local', emailVerified: true },
  'token-unverified-admin': {
    uid: 'test_verify_unverified_admin',
    name: 'Unverified Admin',
    email: 'admin.owner@test.local',
    emailVerified: false,
  },
};

const TEST_UIDS = Object.values(TEST_USERS).map((u) => u.uid);

async function cleanupTestUsers() {
  await db.delete(profiles).where(inArray(profiles.id, TEST_UIDS));
}

async function apiFetch(
  baseUrl: string,
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function main() {
  const app = createApp({
    verifyToken: async (token) => {
      const user = TEST_USERS[token];
      if (!user) throw new Error('Invalid test token');
      return user;
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const results: TestResult[] = [];
  let bookingSlotId = 0;
  let acceptFlowSlotId = 0;
  let bookingRequestId = 0;
  let acceptedRequestId = 0;

  try {
    await cleanupTestUsers();

    // TEST 1: Search, 50-tutor idempotent seed & Smart Match
    try {
      const allRes = await apiFetch(baseUrl, '/api/tutors');
      assert.equal(allRes.status, 200, 'Expected 200 from full tutor directory');
      assert(
        Array.isArray(allRes.data.tutors) && allRes.data.tutors.length >= 50,
        `Expected at least 50 seeded tutors, got ${allRes.data.tutors?.length ?? 0}`
      );

      // Verify idempotent re-seed adds 0 duplicates and preserves non-demo data
      const reseedSummary = await seedDemoData();
      assert.equal(reseedSummary.addedTutors, 0, 'Idempotent re-seed must not duplicate tutors');
      assert.equal(reseedSummary.addedSkills, 0, 'Idempotent re-seed must not duplicate skills');
      const afterReseed = await apiFetch(baseUrl, '/api/tutors');
      assert.equal(
        afterReseed.data.tutors.length,
        allRes.data.tutors.length,
        'Tutor count must remain identical after idempotent re-seed'
      );

      const searchRes = await apiFetch(
        baseUrl,
        '/api/tutors?subject=Python&level=beginner&availability=week'
      );
      assert.equal(searchRes.status, 200, 'Expected 200 from tutor search');
      const tutors = searchRes.data.tutors as Array<{
        id: string;
        displayName: string;
        isDemo: boolean;
        nextFreeSlot: { start: string } | null;
      }>;
      const ananya = tutors.find((t) => t.id === 'demo_tutor_ananya');
      assert(ananya, 'Expected seeded beginner Python tutor Ananya Deshmukh in search results');
      assert.equal(ananya.isDemo, true, 'Seeded tutor must be flagged isDemo=true');
      assert(ananya.nextFreeSlot, 'Seeded tutor must have a future free slot');

      // Also verify Smart Match endpoint returns grounded DB IDs and fallback works cleanly across 50 tutors
      const smartRes = await apiFetch(baseUrl, '/api/smart-match', {
        method: 'POST',
        body: { query: 'I need beginner Python help with for loops' },
      });
      assert.equal(smartRes.status, 200, 'Expected 200 from Smart Match');
      assert(smartRes.data.matches.length > 0, 'Expected at least 1 Smart Match result');

      const fallbackRes = await runSmartMatch('beginner python for loops', {
        forceFallback: true,
      });
      assert.equal(fallbackRes.mode, 'fallback');
      assert.equal(fallbackRes.badge, 'Basic match (AI unavailable)');
      assert.equal(fallbackRes.matches[0]?.tutor.id, 'demo_tutor_ananya');

      results.push({
        name: '1. Search',
        passed: true,
        reason: `Loaded ${allRes.data.tutors.length} seeded tutors, verified idempotent re-seed (0 duplicates), matched beginner Python loops tutor Ananya Deshmukh (is_demo=true), and verified Smart Match (${smartRes.data.mode}) + labelled fallback.`,
      });
    } catch (err) {
      results.push({
        name: '1. Search',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 2: Booking
    try {
      // Tutor sets up profile, skill, and future UTC slot
      const profRes = await apiFetch(baseUrl, '/api/profile/me', {
        method: 'PUT',
        token: 'token-tutor',
        body: { displayName: 'Test Tutor', bio: 'Testing tutor booking flows.' },
      });
      assert.equal(profRes.status, 200);

      const skillRes = await apiFetch(baseUrl, '/api/skills', {
        method: 'POST',
        token: 'token-tutor',
        body: { subject: 'Python', level: 'beginner' },
      });
      assert.equal(skillRes.status, 201);

      const start = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      const slotRes = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: start.toISOString(), end: end.toISOString() },
      });
      assert.equal(slotRes.status, 201);
      bookingSlotId = slotRes.data.slot.id;

      // Learner A books the slot
      const reqRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: bookingSlotId },
      });
      assert.equal(reqRes.status, 201, `Expected 201 creating request, got ${reqRes.status}`);
      assert.equal(reqRes.data.request.status, 'pending');
      bookingRequestId = reqRes.data.request.id;

      // Learner A sees the request in My Sessions
      const listRes = await apiFetch(baseUrl, '/api/requests', { token: 'token-learner-a' });
      assert.equal(listRes.status, 200);
      assert(
        listRes.data.requests.some((r: { id: number }) => r.id === bookingRequestId),
        'Expected created request in learner sessions'
      );

      results.push({
        name: '2. Booking',
        passed: true,
        reason: `Learner successfully requested future UTC slot #${bookingSlotId} (HTTP 201, status=pending) and saw it in My Sessions.`,
      });
    } catch (err) {
      results.push({
        name: '2. Booking',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 3: Double-booking blocked
    try {
      // Duplicate request by same learner for same slot -> 409
      const dupLearnerRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: bookingSlotId },
      });
      assert.equal(
        dupLearnerRes.status,
        409,
        `Expected 409 for duplicate learner/slot request, got ${dupLearnerRes.status}`
      );

      // Tutor accepts Learner A's request
      const acceptRes = await apiFetch(baseUrl, `/api/requests/${bookingRequestId}/accept`, {
        method: 'POST',
        token: 'token-tutor',
      });
      assert.equal(acceptRes.status, 200);

      // Learner C tries to book the already-accepted slot -> 409
      const doubleBookRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-c',
        body: { slotId: bookingSlotId },
      });
      assert.equal(
        doubleBookRes.status,
        409,
        `Expected 409 for booking an accepted slot, got ${doubleBookRes.status}`
      );

      results.push({
        name: '3. Double-booking blocked',
        passed: true,
        reason: 'Blocked duplicate learner request (409) and rejected booking an already-accepted slot (409).',
      });
    } catch (err) {
      results.push({
        name: '3. Double-booking blocked',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 4: Accept flow with transactional auto-decline + completion + feedback
    try {
      const start = new Date(Date.now() + 72 * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      const slotRes = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: start.toISOString(), end: end.toISOString() },
      });
      assert.equal(slotRes.status, 201);
      acceptFlowSlotId = slotRes.data.slot.id;

      // Learner A and Learner B both request the same slot
      const reqA = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: acceptFlowSlotId },
      });
      const reqB = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-b',
        body: { slotId: acceptFlowSlotId },
      });
      assert.equal(reqA.status, 201);
      assert.equal(reqB.status, 201);
      acceptedRequestId = reqA.data.request.id;
      const reqBId = reqB.data.request.id;

      // Tutor accepts Learner A -> Learner B must be auto-declined atomically
      const acceptRes = await apiFetch(baseUrl, `/api/requests/${acceptedRequestId}/accept`, {
        method: 'POST',
        token: 'token-tutor',
      });
      assert.equal(acceptRes.status, 200);
      assert.equal(acceptRes.data.request.status, 'accepted');
      assert.equal(acceptRes.data.autoDeclinedCount, 1);

      const checkB = await apiFetch(baseUrl, `/api/requests/${reqBId}`, {
        token: 'token-learner-b',
      });
      assert.equal(checkB.status, 200);
      assert.equal(
        checkB.data.request.status,
        'declined',
        'Competing pending request must be auto-declined'
      );

      // Move slot into the past so completion is permitted under end-time enforcement
      const endedStart = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const endedEnd = new Date(Date.now() - 60 * 60 * 1000);
      await db
        .update(slots)
        .set({ start: endedStart, end: endedEnd })
        .where(eq(slots.id, acceptFlowSlotId));

      // Mark completed and submit learner feedback
      const compRes = await apiFetch(baseUrl, `/api/requests/${acceptedRequestId}/complete`, {
        method: 'POST',
        token: 'token-learner-a',
      });
      assert.equal(compRes.status, 200);
      assert.equal(compRes.data.request.status, 'completed');

      const fbRes = await apiFetch(baseUrl, `/api/requests/${acceptedRequestId}/feedback`, {
        method: 'POST',
        token: 'token-learner-a',
        body: { rating: 5, comment: 'Clear and helpful peer session.' },
      });
      assert.equal(fbRes.status, 201);
      assert.equal(fbRes.data.feedback.rating, 5);

      results.push({
        name: '4. Accept flow',
        passed: true,
        reason: 'Accepting Learner A atomically auto-declined Learner B in a transaction, then completed session and saved 5-star feedback.',
      });
    } catch (err) {
      results.push({
        name: '4. Accept flow',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 5: Permissions (401/403 enforced on server)
    try {
      // 1) Unauthenticated -> 401
      const unauth = await apiFetch(baseUrl, '/api/requests');
      assert.equal(unauth.status, 401, 'Unauthenticated /api/requests must return 401');

      // 2) Edit another user's profile -> 403
      const editOther = await apiFetch(baseUrl, '/api/profiles/test_verify_tutor', {
        method: 'PUT',
        token: 'token-learner-a',
        body: { displayName: 'Hijacked', bio: 'Nope' },
      });
      assert.equal(editOther.status, 403, 'Editing another profile must return 403');

      // 3) Self-booking own slot -> 403
      const start = new Date(Date.now() + 96 * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      const ownSlotRes = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: start.toISOString(), end: end.toISOString() },
      });
      const ownSlotId = ownSlotRes.data.slot.id;
      const selfBook = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-tutor',
        body: { slotId: ownSlotId },
      });
      assert.equal(selfBook.status, 403, 'Self-booking own slot must return 403');

      // 4) Learner cannot accept a request (only slot's tutor) -> 403
      const pendingReqRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: ownSlotId },
      });
      const pendingReqId = pendingReqRes.data.request.id;
      const learnerAccept = await apiFetch(baseUrl, `/api/requests/${pendingReqId}/accept`, {
        method: 'POST',
        token: 'token-learner-a',
      });
      assert.equal(learnerAccept.status, 403, 'Learner accepting own request must return 403');

      // 5) Outsider cannot view another pair's request -> 403
      const outsiderView = await apiFetch(baseUrl, `/api/requests/${pendingReqId}`, {
        token: 'token-outsider',
      });
      assert.equal(outsiderView.status, 403, 'Non-participant viewing request must return 403');

      // 6) Tutor (non-learner) cannot leave feedback -> 403
      const tutorFeedback = await apiFetch(
        baseUrl,
        `/api/requests/${acceptedRequestId}/feedback`,
        {
          method: 'POST',
          token: 'token-tutor',
          body: { rating: 5, comment: 'Self review' },
        }
      );
      assert.equal(tutorFeedback.status, 403, 'Tutor submitting feedback must return 403');

      results.push({
        name: '5. Permissions',
        passed: true,
        reason: 'Verified 401 unauthenticated and 403 for cross-profile edit, self-booking, non-tutor accept, outsider view, and tutor feedback.',
      });
    } catch (err) {
      results.push({
        name: '5. Permissions',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 6: Validation and error handling
    try {
      // 1) Past slot creation blocked -> 400
      const pastStart = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const pastEnd = new Date(Date.now() - 1 * 60 * 60 * 1000);
      const pastSlotCreate = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: pastStart.toISOString(), end: pastEnd.toISOString() },
      });
      assert.equal(pastSlotCreate.status, 400, 'Creating a past slot must return 400');

      // 2) Booking a past slot blocked -> 400
      const [insertedPastSlot] = await db
        .insert(slots)
        .values({
          tutorId: 'test_verify_tutor',
          start: pastStart,
          end: pastEnd,
          isDemo: false,
        })
        .returning();
      const pastBook = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: insertedPastSlot.id },
      });
      assert.equal(pastBook.status, 400, 'Booking a past slot must return 400');

      // 3) Feedback before completed blocked -> 400
      const earlyFb = await apiFetch(baseUrl, `/api/requests/${bookingRequestId}/feedback`, {
        method: 'POST',
        token: 'token-learner-a',
        body: { rating: 4, comment: 'Too early' },
      });
      assert.equal(earlyFb.status, 400, 'Feedback before completion must return 400');

      // 4) Invalid rating out of 1-5 -> 400
      const badRating = await apiFetch(baseUrl, `/api/requests/${acceptedRequestId}/feedback`, {
        method: 'POST',
        token: 'token-learner-a',
        body: { rating: 6, comment: 'Out of range' },
      });
      assert.equal(badRating.status, 400, 'Rating outside 1-5 must return 400');

      // 5) Duplicate feedback blocked -> 409
      const dupFb = await apiFetch(baseUrl, `/api/requests/${acceptedRequestId}/feedback`, {
        method: 'POST',
        token: 'token-learner-a',
        body: { rating: 4, comment: 'Second review' },
      });
      assert.equal(dupFb.status, 409, 'Duplicate feedback must return 409');

      // 6) Invalid skill level -> 400
      const badLevel = await apiFetch(baseUrl, '/api/skills', {
        method: 'POST',
        token: 'token-tutor',
        body: { subject: 'Physics', level: 'wizard' },
      });
      assert.equal(badLevel.status, 400, 'Invalid skill level must return 400');

      // 7) Display name (2-60 chars) required before adding skills/slots and for appearing in Find Tutors
      const noNameSkill = await apiFetch(baseUrl, '/api/skills', {
        method: 'POST',
        token: 'token-nameless',
        body: { subject: 'Mathematics', level: 'beginner' },
      });
      assert.equal(noNameSkill.status, 400, 'Adding a skill without display name must return 400');

      const futureStart = new Date(Date.now() + 120 * 60 * 60 * 1000);
      const futureEnd = new Date(futureStart.getTime() + 60 * 60 * 1000);
      const noNameSlot = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-nameless',
        body: { start: futureStart.toISOString(), end: futureEnd.toISOString() },
      });
      assert.equal(noNameSlot.status, 400, 'Adding a slot without display name must return 400');

      const tooShortName = await apiFetch(baseUrl, '/api/profile/me', {
        method: 'PUT',
        token: 'token-nameless',
        body: { displayName: 'A', bio: '' },
      });
      assert.equal(tooShortName.status, 400, '1-char display name must return 400');

      const tooLongName = await apiFetch(baseUrl, '/api/profile/me', {
        method: 'PUT',
        token: 'token-nameless',
        body: { displayName: 'A'.repeat(61), bio: '' },
      });
      assert.equal(tooLongName.status, 400, '61-char display name must return 400');

      // Even if a skill row exists directly in DB for a nameless profile, Find Tutors must exclude them
      await db.insert(skills).values({
        tutorId: 'test_verify_nameless',
        subject: 'NamelessCheckSubject',
        level: 'beginner',
        isDemo: false,
      });
      const searchNameless = await apiFetch(baseUrl, '/api/tutors?subject=NamelessCheckSubject');
      assert.equal(searchNameless.status, 200);
      assert.equal(
        searchNameless.data.tutors.some((t: { id: string }) => t.id === 'test_verify_nameless'),
        false,
        'Profiles without a valid display name must be excluded from Find Tutors'
      );

      results.push({
        name: '6. Validation & error handling',
        passed: true,
        reason: 'Blocked past slots (400), pre-completion/out-of-range/duplicate feedback (400/409), invalid skill level (400), missing/out-of-range display names on skills/slots/profile (400), and excluded nameless profiles from search.',
      });
    } catch (err) {
      results.push({
        name: '6. Validation & error handling',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 7: Session Prep Brief (with/without note, accept generates once, fallback, outsider 403)
    try {
      // Create two future slots for the tutor
      const slotWithNoteStart = new Date(Date.now() + 144 * 60 * 60 * 1000);
      const slotWithNoteEnd = new Date(slotWithNoteStart.getTime() + 60 * 60 * 1000);
      const slot1Res = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: slotWithNoteStart.toISOString(), end: slotWithNoteEnd.toISOString() },
      });
      assert.equal(slot1Res.status, 201);
      const slot1Id = slot1Res.data.slot.id;

      const slotNoNoteStart = new Date(Date.now() + 168 * 60 * 60 * 1000);
      const slotNoNoteEnd = new Date(slotNoNoteStart.getTime() + 45 * 60 * 1000);
      const slot2Res = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: slotNoNoteStart.toISOString(), end: slotNoNoteEnd.toISOString() },
      });
      assert.equal(slot2Res.status, 201);
      const slot2Id = slot2Res.data.slot.id;

      // 1) Topic note over 200 chars -> 400
      const tooLongNoteRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: slot1Id, topicNote: 'x'.repeat(201) },
      });
      assert.equal(tooLongNoteRes.status, 400, 'Topic note > 200 chars must return 400');

      // 2) Request WITH topic_note
      const noteText = 'Confused about nested for loops and range() stop values in Python';
      const reqWithNoteRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: slot1Id, topicNote: noteText },
      });
      assert.equal(reqWithNoteRes.status, 201, 'Request with topicNote must succeed');
      assert.equal(reqWithNoteRes.data.request.topicNote, noteText);
      const reqWithNoteId = reqWithNoteRes.data.request.id;

      // Tutor sees topic_note on pending request in My Sessions
      const tutorPendingRes = await apiFetch(baseUrl, '/api/requests', { token: 'token-tutor' });
      assert.equal(tutorPendingRes.status, 200);
      const pendingItem = tutorPendingRes.data.requests.find(
        (r: { id: number }) => r.id === reqWithNoteId
      );
      assert.equal(pendingItem?.topicNote, noteText, 'Tutor must see topic_note on pending request');

      // 3) Request WITHOUT topic_note
      const reqNoNoteRes = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-b',
        body: { slotId: slot2Id },
      });
      assert.equal(reqNoNoteRes.status, 201, 'Request without topicNote must succeed');
      assert.equal(reqNoNoteRes.data.request.topicNote, null);
      const reqNoNoteId = reqNoNoteRes.data.request.id;

      // 4) Accepting request WITH topic_note generates and persists prep_brief once
      const acceptWithNote = await apiFetch(baseUrl, `/api/requests/${reqWithNoteId}/accept`, {
        method: 'POST',
        token: 'token-tutor',
      });
      assert.equal(acceptWithNote.status, 200);
      const generatedBrief = acceptWithNote.data.request.prepBrief;
      assert(generatedBrief, 'Accepting must generate and return prepBrief');
      assert.equal(generatedBrief.agenda.length, 3, 'Prep brief must have a 3-step agenda');
      assert(
        typeof generatedBrief.practiceQuestion === 'string' &&
          generatedBrief.practiceQuestion.length > 0,
        'Prep brief must include one practice question'
      );
      assert(
        generatedBrief.label === 'AI prep brief (Gemini)' ||
          generatedBrief.label === 'Basic brief (AI unavailable)',
        'Prep brief must carry the expected AI or fallback label'
      );

      // Re-fetching as learner returns the exact persisted brief (generated once, not regenerated)
      const learnerBriefRes = await apiFetch(
        baseUrl,
        `/api/requests/${reqWithNoteId}/prep-brief`,
        { token: 'token-learner-a' }
      );
      assert.equal(learnerBriefRes.status, 200);
      assert.deepEqual(learnerBriefRes.data.prepBrief, generatedBrief);

      // 5) Accepting request WITHOUT topic_note uses the labelled fallback template brief
      const acceptNoNote = await apiFetch(baseUrl, `/api/requests/${reqNoNoteId}/accept`, {
        method: 'POST',
        token: 'token-tutor',
      });
      assert.equal(acceptNoNote.status, 200);
      const noNoteBrief = acceptNoNote.data.request.prepBrief;
      assert.equal(noNoteBrief?.mode, 'fallback');
      assert.equal(noNoteBrief?.label, 'Basic brief (AI unavailable)');
      assert.equal(noNoteBrief?.agenda.length, 3);
      assert(noNoteBrief?.practiceQuestion.length > 0);

      // Also verify forced AI-failure fallback directly
      const forcedFallback = await generatePrepBrief(
        { subject: 'Python', level: 'beginner', durationMinutes: 60, topicNote: noteText },
        { forceFallback: true }
      );
      assert.equal(forcedFallback.mode, 'fallback');
      assert.equal(forcedFallback.label, 'Basic brief (AI unavailable)');
      assert.equal(forcedFallback.agenda.length, 3);

      // 6) Outsider is blocked (403) from viewing request or prep brief
      const outsiderBriefRes = await apiFetch(
        baseUrl,
        `/api/requests/${reqWithNoteId}/prep-brief`,
        { token: 'token-outsider' }
      );
      assert.equal(outsiderBriefRes.status, 403, 'Outsider requesting prep-brief must receive 403');

      const outsiderReqRes = await apiFetch(baseUrl, `/api/requests/${reqWithNoteId}`, {
        token: 'token-outsider',
      });
      assert.equal(outsiderReqRes.status, 403, 'Outsider requesting accepted request must receive 403');

      results.push({
        name: '7. Session Prep Brief',
        passed: true,
        reason: `Verified requests with/without topic_note, persisted 3-step agenda + practice question on accept (${generatedBrief.label}), template fallback ("Basic brief (AI unavailable)"), and 403 block for outsiders.`,
      });
    } catch (err) {
      results.push({
        name: '7. Session Prep Brief',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
    // TEST 8: Meeting details, ICS export, participant privacy & completion timing
    try {
      // Create two future slots for the tutor
      const meetSlot1Start = new Date(Date.now() + 192 * 60 * 60 * 1000);
      const meetSlot1End = new Date(meetSlot1Start.getTime() + 60 * 60 * 1000);
      const meetSlot1Res = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: meetSlot1Start.toISOString(), end: meetSlot1End.toISOString() },
      });
      assert.equal(meetSlot1Res.status, 201);
      const meetSlot1Id = meetSlot1Res.data.slot.id;

      const meetSlot2Start = new Date(Date.now() + 216 * 60 * 60 * 1000);
      const meetSlot2End = new Date(meetSlot2Start.getTime() + 60 * 60 * 1000);
      const meetSlot2Res = await apiFetch(baseUrl, '/api/slots', {
        method: 'POST',
        token: 'token-tutor',
        body: { start: meetSlot2Start.toISOString(), end: meetSlot2End.toISOString() },
      });
      assert.equal(meetSlot2Res.status, 201);
      const meetSlot2Id = meetSlot2Res.data.slot.id;

      // Learner A requests slot 1; Learner B requests slot 2
      const req1Res = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-a',
        body: { slotId: meetSlot1Id },
      });
      assert.equal(req1Res.status, 201);
      const req1Id = req1Res.data.request.id;

      const req2Res = await apiFetch(baseUrl, '/api/requests', {
        method: 'POST',
        token: 'token-learner-b',
        body: { slotId: meetSlot2Id },
      });
      assert.equal(req2Res.status, 201);
      const req2Id = req2Res.data.request.id;

      // 1) Invalid domain & non-HTTPS URLs rejected on accept (400)
      const badDomainAccept = await apiFetch(baseUrl, `/api/requests/${req1Id}/accept`, {
        method: 'POST',
        token: 'token-tutor',
        body: { meetingDetails: 'https://evil.example.com/room' },
      });
      assert.equal(badDomainAccept.status, 400, 'Disallowed domain must return 400');

      const httpOnlyAccept = await apiFetch(baseUrl, `/api/requests/${req1Id}/accept`, {
        method: 'POST',
        token: 'token-tutor',
        body: { meetingDetails: 'http://meet.google.com/abc-defg-hij' },
      });
      assert.equal(httpOnlyAccept.status, 400, 'Non-HTTPS meeting link must return 400');

      // 2) Valid Google Meet link accepted (200) and visible to both participants
      const validMeetLink = 'https://meet.google.com/abc-defg-hij';
      const goodLinkAccept = await apiFetch(baseUrl, `/api/requests/${req1Id}/accept`, {
        method: 'POST',
        token: 'token-tutor',
        body: { meetingDetails: validMeetLink },
      });
      assert.equal(goodLinkAccept.status, 200, 'Valid Google Meet link must succeed');
      assert.equal(goodLinkAccept.data.request.meetingDetails, validMeetLink);

      const learnerMeetingView = await apiFetch(
        baseUrl,
        `/api/requests/${req1Id}/meeting-details`,
        { token: 'token-learner-a' }
      );
      assert.equal(learnerMeetingView.status, 200);
      assert.equal(learnerMeetingView.data.meetingDetails, validMeetLink);

      // 3) Tutor edits accepted session: Zoom subdomain, Teams, plain-text location succeed; invalid domain & >300 chars blocked (400)
      const zoomUpdate = await apiFetch(baseUrl, `/api/requests/${req1Id}/meeting-details`, {
        method: 'PUT',
        token: 'token-tutor',
        body: { meetingDetails: 'https://us02web.zoom.us/j/123456789' },
      });
      assert.equal(zoomUpdate.status, 200, 'Zoom subdomain must be allowed');
      assert.equal(zoomUpdate.data.request.meetingDetails, 'https://us02web.zoom.us/j/123456789');

      const teamsUpdate = await apiFetch(baseUrl, `/api/requests/${req1Id}/meeting-details`, {
        method: 'PUT',
        token: 'token-tutor',
        body: { meetingDetails: 'https://teams.microsoft.com/l/meetup-join/sample' },
      });
      assert.equal(teamsUpdate.status, 200, 'Microsoft Teams link must be allowed');

      const spoofDomainUpdate = await apiFetch(
        baseUrl,
        `/api/requests/${req1Id}/meeting-details`,
        {
          method: 'PUT',
          token: 'token-tutor',
          body: { meetingDetails: 'https://notzoom.us/j/123456789' },
        }
      );
      assert.equal(spoofDomainUpdate.status, 400, 'Lookalike domain must return 400');

      const tooLongLocation = await apiFetch(baseUrl, `/api/requests/${req1Id}/meeting-details`, {
        method: 'PUT',
        token: 'token-tutor',
        body: { meetingDetails: 'L'.repeat(301) },
      });
      assert.equal(tooLongLocation.status, 400, 'Meeting details > 300 chars must return 400');

      const plainLocation = 'Central Library, 2nd Floor Study Room B';
      const plainUpdate = await apiFetch(baseUrl, `/api/requests/${req1Id}/meeting-details`, {
        method: 'PUT',
        token: 'token-tutor',
        body: { meetingDetails: plainLocation },
      });
      assert.equal(plainUpdate.status, 200, 'Plain-text campus location must succeed');
      assert.equal(plainUpdate.data.request.meetingDetails, plainLocation);

      // 4) Accepting with empty meeting details succeeds
      const emptyAccept = await apiFetch(baseUrl, `/api/requests/${req2Id}/accept`, {
        method: 'POST',
        token: 'token-tutor',
        body: { meetingDetails: '' },
      });
      assert.equal(emptyAccept.status, 200, 'Accepting with empty meeting details must succeed');
      assert.equal(emptyAccept.data.request.meetingDetails, null);

      // 5) Non-tutor blocked from setting/editing meeting details (403)
      const learnerEdit = await apiFetch(baseUrl, `/api/requests/${req1Id}/meeting-details`, {
        method: 'PUT',
        token: 'token-learner-a',
        body: { meetingDetails: 'https://meet.google.com/xyz-uvwx-yz' },
      });
      assert.equal(learnerEdit.status, 403, 'Learner editing meeting details must return 403');

      const outsiderEdit = await apiFetch(baseUrl, `/api/requests/${req1Id}/meeting-details`, {
        method: 'PUT',
        token: 'token-outsider',
        body: { meetingDetails: 'Library Room 1' },
      });
      assert.equal(outsiderEdit.status, 403, 'Outsider editing meeting details must return 403');

      // 6) Outsider blocked from reading meeting details (403)
      const outsiderRead = await apiFetch(
        baseUrl,
        `/api/requests/${req1Id}/meeting-details`,
        { token: 'token-outsider' }
      );
      assert.equal(outsiderRead.status, 403, 'Outsider viewing meeting details must return 403');

      // 7) Completing before the slot's end time is blocked (400)
      const earlyComplete = await apiFetch(baseUrl, `/api/requests/${req1Id}/complete`, {
        method: 'POST',
        token: 'token-tutor',
      });
      assert.equal(
        earlyComplete.status,
        400,
        'Marking completed before slot end time must return 400'
      );

      // 8) ICS calendar output omits meeting details when empty and includes LOCATION when set
      const icsWithoutMeeting = buildSessionIcsContent({
        requestId: req2Id,
        slotStart: meetSlot2Start.toISOString(),
        slotEnd: meetSlot2End.toISOString(),
        subjects: ['Python'],
        partnerName: 'Test Tutor',
        role: 'learner',
        meetingDetails: null,
      });
      assert.equal(
        icsWithoutMeeting.includes('LOCATION:'),
        false,
        'ICS must omit LOCATION when meetingDetails is empty'
      );
      assert.equal(
        icsWithoutMeeting.includes('Meeting details:'),
        false,
        'ICS description must omit meeting details when empty'
      );

      const icsWithMeeting = buildSessionIcsContent({
        requestId: req1Id,
        slotStart: meetSlot1Start.toISOString(),
        slotEnd: meetSlot1End.toISOString(),
        subjects: ['Python'],
        partnerName: 'Test Tutor',
        role: 'learner',
        meetingDetails: plainLocation,
      });
      assert(
        icsWithMeeting.includes('LOCATION:Central Library\\, 2nd Floor Study Room B'),
        'ICS must include escaped LOCATION when meetingDetails is present'
      );

      results.push({
        name: '8. Meeting details & completion timing',
        passed: true,
        reason: 'Verified valid Meet/Zoom/Teams links and plain campus location, 400 on invalid domains/HTTP/length, empty accept, 403 for non-tutor edits and outsider reads, 400 for pre-end completion, and clean .ics export.',
      });
    } catch (err) {
      results.push({
        name: '8. Meeting details & completion timing',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }

    // TEST 9: Read-only Admin access (401/403, email_verified, unset ADMIN_EMAILS, server cap, no secrets)
    const originalAdminEmails = process.env.ADMIN_EMAILS;
    try {
      const configuredAdminEmails = '  Admin.Owner@Test.Local , second.admin@test.local ';
      process.env.ADMIN_EMAILS = configuredAdminEmails;

      // 1) Unauthenticated -> 401 on all /api/admin routes
      for (const path of [
        '/api/admin/me',
        '/api/admin/overview',
        '/api/admin/tables/profiles',
        '/api/admin/ratings',
      ]) {
        const res = await apiFetch(baseUrl, path);
        assert.equal(res.status, 401, `Unauthenticated ${path} must return 401`);
      }

      // 2) Non-admin verified user -> /api/admin/me isAdmin=false, admin data routes -> 403
      const nonAdminMe = await apiFetch(baseUrl, '/api/admin/me', { token: 'token-learner-a' });
      assert.equal(nonAdminMe.status, 200);
      assert.deepEqual(nonAdminMe.data, { isAdmin: false });
      for (const path of ['/api/admin/overview', '/api/admin/tables/profiles', '/api/admin/ratings']) {
        const res = await apiFetch(baseUrl, path, { token: 'token-learner-a' });
        assert.equal(res.status, 403, `Non-admin ${path} must return 403`);
      }

      // 3) Unverified email even if listed in ADMIN_EMAILS -> isAdmin=false & 403
      const unverifiedMe = await apiFetch(baseUrl, '/api/admin/me', {
        token: 'token-unverified-admin',
      });
      assert.equal(unverifiedMe.status, 200);
      assert.deepEqual(unverifiedMe.data, { isAdmin: false });
      const unverifiedOverview = await apiFetch(baseUrl, '/api/admin/overview', {
        token: 'token-unverified-admin',
      });
      assert.equal(unverifiedOverview.status, 403, 'Unverified admin email must return 403');

      // 4) Verified admin (case-insensitive match) -> allowed
      const adminMe = await apiFetch(baseUrl, '/api/admin/me', { token: 'token-admin' });
      assert.equal(adminMe.status, 200);
      assert.deepEqual(adminMe.data, { isAdmin: true });

      const overviewRes = await apiFetch(baseUrl, '/api/admin/overview', { token: 'token-admin' });
      assert.equal(overviewRes.status, 200);
      assert(overviewRes.data.counts?.profiles?.total >= 50, 'Overview must return profile counts');
      assert(
        typeof overviewRes.data.requestsByStatus?.completed === 'number',
        'Overview must return requests grouped by status'
      );

      const ratingsRes = await apiFetch(baseUrl, '/api/admin/ratings', { token: 'token-admin' });
      assert.equal(ratingsRes.status, 200);
      assert(Array.isArray(ratingsRes.data.reviews), 'Ratings must include feedback rows');
      assert(
        Array.isArray(ratingsRes.data.tutorSummaries),
        'Ratings must include per-tutor rating summaries'
      );

      // 5) Data viewer: all 5 tables, page-size capped at 25, invalid table 400, SQL-safe search
      const tablePayloads: unknown[] = [];
      for (const tableName of ['profiles', 'skills', 'slots', 'requests', 'feedback']) {
        const tableRes = await apiFetch(
          baseUrl,
          `/api/admin/tables/${tableName}?page=1&pageSize=100`,
          { token: 'token-admin' }
        );
        assert.equal(tableRes.status, 200, `Admin table ${tableName} must return 200`);
        assert.equal(tableRes.data.pageSize, 25, 'Server must cap pageSize at 25');
        assert(
          Array.isArray(tableRes.data.rows) && tableRes.data.rows.length <= 25,
          `Table ${tableName} must return at most 25 rows`
        );
        tablePayloads.push(tableRes.data);
      }

      const invalidTableRes = await apiFetch(baseUrl, '/api/admin/tables/users', {
        token: 'token-admin',
      });
      assert.equal(invalidTableRes.status, 400, 'Invalid table name must return 400');

      const sqliSearchRes = await apiFetch(
        baseUrl,
        `/api/admin/tables/profiles?search=${encodeURIComponent("' OR 1=1 --")}`,
        { token: 'token-admin' }
      );
      assert.equal(sqliSearchRes.status, 200, 'SQL-like search input must execute safely');
      assert.equal(
        sqliSearchRes.data.rows.length,
        0,
        'Parameterized search must not evaluate SQL injection payload'
      );

      // 6) Secret safety: no ADMIN_EMAILS, DB credentials, API keys, or tokens in any admin response
      const combinedResponseText = JSON.stringify({
        adminMe: adminMe.data,
        overview: overviewRes.data,
        ratings: ratingsRes.data,
        tables: tablePayloads,
      });
      const forbiddenSecrets = [
        configuredAdminEmails.trim(),
        'admin.owner@test.local',
        'second.admin@test.local',
        process.env.SQL_PASSWORD,
        process.env.SQL_USER,
        process.env.SQL_HOST,
        process.env.GEMINI_API_KEY,
        'Bearer ',
        'token-admin',
      ].filter((s): s is string => typeof s === 'string' && s.trim().length > 0);

      for (const secret of forbiddenSecrets) {
        assert.equal(
          combinedResponseText.toLowerCase().includes(secret.toLowerCase()),
          false,
          'Admin API response must never leak secrets, credentials, or ADMIN_EMAILS'
        );
      }

      // 7) Empty or unset ADMIN_EMAILS -> nobody is an admin (403)
      process.env.ADMIN_EMAILS = '';
      const emptyEnvMe = await apiFetch(baseUrl, '/api/admin/me', { token: 'token-admin' });
      assert.equal(emptyEnvMe.status, 200);
      assert.deepEqual(emptyEnvMe.data, { isAdmin: false });
      const emptyEnvOverview = await apiFetch(baseUrl, '/api/admin/overview', {
        token: 'token-admin',
      });
      assert.equal(emptyEnvOverview.status, 403, 'Empty ADMIN_EMAILS must return 403');

      delete process.env.ADMIN_EMAILS;
      const unsetEnvMe = await apiFetch(baseUrl, '/api/admin/me', { token: 'token-admin' });
      assert.equal(unsetEnvMe.status, 200);
      assert.deepEqual(unsetEnvMe.data, { isAdmin: false });
      const unsetEnvTable = await apiFetch(baseUrl, '/api/admin/tables/profiles', {
        token: 'token-admin',
      });
      assert.equal(unsetEnvTable.status, 403, 'Unset ADMIN_EMAILS must return 403');

      results.push({
        name: '9. Read-only Admin access & secret safety',
        passed: true,
        reason:
          'Verified admin allowed (verified email, case-insensitive), non-admin/unverified 403, unauthenticated 401, empty/unset ADMIN_EMAILS 403, 25-row cap, SQL-safe search, and zero secrets in responses.',
      });
    } catch (err) {
      results.push({
        name: '9. Read-only Admin access & secret safety',
        passed: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (originalAdminEmails === undefined) {
        delete process.env.ADMIN_EMAILS;
      } else {
        process.env.ADMIN_EMAILS = originalAdminEmails;
      }
    }
  } finally {
    await cleanupTestUsers();
    server.close();
    await pool.end();
  }

  console.log('\n=== PeerBridge Verification Report ===');
  let allPassed = true;
  for (const r of results) {
    const status = r.passed ? 'PASS' : 'FAIL';
    if (!r.passed) allPassed = false;
    console.log(`[${status}] ${r.name}: ${r.reason}`);
  }
  console.log('===============================================\n');

  if (!allPassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
