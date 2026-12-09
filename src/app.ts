import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  acceptRequest,
  addSkill,
  addSlot,
  AppError,
  completeRequest,
  createSessionRequest,
  declineRequest,
  deleteSkill,
  deleteSlot,
  findTutors,
  getMyProfileData,
  getMyRequests,
  getRequestById,
  getTutorById,
  submitFeedback,
  updateMeetingDetails,
  updateOwnProfile,
} from './db/repository.ts';
import {
  ADMIN_MAX_PAGE_SIZE,
  getAdminOverview,
  getAdminRatings,
  getAdminTablePage,
  isAdminTableName,
} from './db/admin-repository.ts';
import { createAuthMiddleware, isAdminUser } from './middleware/auth.ts';
import type { AuthRequest, TokenVerifier } from './middleware/auth.ts';
import { runSmartMatch } from './services/smart-match.ts';
import type { AvailabilityPreset, SkillLevel } from './types/api.ts';

const SKILL_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
const AVAILABILITY_PRESETS = ['anytime', 'today', 'next3days', 'week'] as const;

const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be between 2 and 60 characters.')
    .max(60, 'Display name must be between 2 and 60 characters.'),
  bio: z
    .string()
    .trim()
    .max(600, 'Bio must be 600 characters or fewer.')
    .default(''),
});

const createSkillSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(2, 'Subject must be at least 2 characters.')
    .max(80, 'Subject must be 80 characters or fewer.'),
  level: z.enum(SKILL_LEVELS, {
    message: 'Level must be beginner, intermediate, or advanced.',
  }),
});

const createSlotSchema = z.object({
  start: z.string().datetime({ message: 'Start time must be a valid ISO-8601 UTC timestamp.' }),
  end: z.string().datetime({ message: 'End time must be a valid ISO-8601 UTC timestamp.' }),
});

const createRequestSchema = z.object({
  slotId: z.coerce.number().int().positive('A valid availability slot must be selected.'),
  topicNote: z
    .string()
    .trim()
    .max(200, 'Topic note must be 200 characters or fewer.')
    .optional()
    .nullable(),
});

const meetingDetailsSchema = z.object({
  meetingDetails: z
    .string()
    .max(300, 'Meeting details must be 300 characters or fewer.')
    .optional()
    .nullable(),
});

const createFeedbackSchema = z.object({
  rating: z.coerce
    .number()
    .int('Rating must be a whole number between 1 and 5.')
    .min(1, 'Rating must be at least 1.')
    .max(5, 'Rating cannot exceed 5.'),
  comment: z
    .string()
    .trim()
    .max(600, 'Feedback comment must be 600 characters or fewer.')
    .default(''),
});

const smartMatchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Please describe what you need help with (at least 3 characters).')
    .max(400, 'Query must be 400 characters or fewer.'),
});

function parsePositiveIntParam(raw: string, label: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, `Invalid ${label}.`, 'INVALID_ID');
  }
  return num;
}

function handleRouteError(error: unknown, res: Response) {
  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: error.message,
      code: error.code,
    });
  }
  if (error instanceof z.ZodError) {
    const firstIssue = error.issues[0];
    return res.status(400).json({
      error: firstIssue?.message || 'Invalid request input.',
      code: 'VALIDATION_ERROR',
      details: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  console.error('Unhandled API error:', error);
  return res.status(500).json({
    error: 'An unexpected server error occurred. Please try again.',
    code: 'INTERNAL_ERROR',
  });
}

export interface CreateAppOptions {
  verifyToken?: TokenVerifier;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const { requireAuth, requireAdmin, optionalAuth } = createAuthMiddleware(options.verifyToken);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Public Tutor Discovery & Search
  app.get('/api/tutors', async (req: Request, res: Response) => {
    try {
      const subject = typeof req.query.subject === 'string' ? req.query.subject.slice(0, 120) : '';
      const rawLevel = typeof req.query.level === 'string' ? req.query.level : '';
      let level: SkillLevel | '' = '';
      if (rawLevel) {
        if (!SKILL_LEVELS.includes(rawLevel as SkillLevel)) {
          throw new AppError(400, 'Level filter must be beginner, intermediate, or advanced.', 'INVALID_FILTER');
        }
        level = rawLevel as SkillLevel;
      }

      const rawAvailability = typeof req.query.availability === 'string' ? req.query.availability : 'anytime';
      if (!AVAILABILITY_PRESETS.includes(rawAvailability as AvailabilityPreset)) {
        throw new AppError(400, 'Invalid availability preset.', 'INVALID_FILTER');
      }
      const availability = rawAvailability as AvailabilityPreset;

      const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new AppError(400, 'Date filter must use YYYY-MM-DD format.', 'INVALID_FILTER');
      }

      const rawOffset = typeof req.query.tzOffset === 'string' ? Number(req.query.tzOffset) : 0;
      const tzOffsetMinutes = Number.isFinite(rawOffset) && Math.abs(rawOffset) <= 840 ? rawOffset : 0;

      const tutors = await findTutors({ subject, level, availability, date, tzOffsetMinutes });
      res.json({ tutors });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Public Tutor Profile Detail (optional auth adds alreadyRequestedByMe flags)
  app.get('/api/tutors/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const tutorId = String(req.params.id || '').trim();
      if (!tutorId) {
        throw new AppError(400, 'Tutor ID is required.', 'INVALID_ID');
      }
      const tutor = await getTutorById(tutorId, req.user?.uid);
      res.json({ tutor });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Server-side AI Smart Match (grounded in DB records, with deterministic keyword fallback)
  app.post('/api/smart-match', async (req: Request, res: Response) => {
    try {
      const parsed = smartMatchSchema.parse(req.body);
      const result = await runSmartMatch(parsed.query);
      res.json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Authenticated User Profile & Tutor Setup
  app.get('/api/profile/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const data = await getMyProfileData(req.user!.uid);
      res.json(data);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.put('/api/profile/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = updateProfileSchema.parse(req.body);
      const profile = await updateOwnProfile(req.user!.uid, req.user!.uid, parsed);
      res.json({ profile });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Explicit profile-by-ID update route so unauthorized cross-user edits are cleanly rejected with 403
  app.put('/api/profiles/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const parsed = updateProfileSchema.parse(req.body);
      const profile = await updateOwnProfile(req.user!.uid, targetId, parsed);
      res.json({ profile });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Skills Management
  app.post('/api/skills', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createSkillSchema.parse(req.body);
      const skill = await addSkill(req.user!.uid, parsed);
      res.status(201).json({ skill });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.delete('/api/skills/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const skillId = parsePositiveIntParam(String(req.params.id), 'skill ID');
      await deleteSkill(req.user!.uid, skillId);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Availability Slots Management (UTC timestamps)
  app.post('/api/slots', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createSlotSchema.parse(req.body);
      const slot = await addSlot(req.user!.uid, {
        start: new Date(parsed.start),
        end: new Date(parsed.end),
      });
      res.status(201).json({ slot });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.delete('/api/slots/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const slotId = parsePositiveIntParam(String(req.params.id), 'slot ID');
      await deleteSlot(req.user!.uid, slotId);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Session Requests (participant-only access)
  app.get('/api/requests', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const list = await getMyRequests(req.user!.uid);
      res.json({ requests: list });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.get('/api/requests/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const request = await getRequestById(requestId, req.user!.uid);
      res.json({ request });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.get('/api/requests/:id/prep-brief', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const request = await getRequestById(requestId, req.user!.uid);
      res.json({ prepBrief: request.prepBrief });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.post('/api/requests', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createRequestSchema.parse(req.body);
      const request = await createSessionRequest(
        req.user!.uid,
        parsed.slotId,
        parsed.topicNote ?? null
      );
      res.status(201).json({ request });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.get(
    '/api/requests/:id/meeting-details',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
        const request = await getRequestById(requestId, req.user!.uid);
        res.json({ meetingDetails: request.meetingDetails });
      } catch (error) {
        handleRouteError(error, res);
      }
    }
  );

  const handleUpdateMeetingDetails = async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const parsed = meetingDetailsSchema.parse(req.body ?? {});
      const request = await updateMeetingDetails(
        requestId,
        req.user!.uid,
        parsed.meetingDetails ?? null
      );
      res.json({ request });
    } catch (error) {
      handleRouteError(error, res);
    }
  };

  app.put('/api/requests/:id/meeting-details', requireAuth, handleUpdateMeetingDetails);
  app.patch('/api/requests/:id/meeting-details', requireAuth, handleUpdateMeetingDetails);

  app.post('/api/requests/:id/accept', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const parsed = meetingDetailsSchema.parse(req.body ?? {});
      const result = await acceptRequest(requestId, req.user!.uid, {
        meetingDetails: parsed.meetingDetails ?? null,
      });
      res.json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.post('/api/requests/:id/decline', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const request = await declineRequest(requestId, req.user!.uid);
      res.json({ request });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.post('/api/requests/:id/complete', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const request = await completeRequest(requestId, req.user!.uid);
      res.json({ request });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.post('/api/requests/:id/feedback', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const requestId = parsePositiveIntParam(String(req.params.id), 'request ID');
      const parsed = createFeedbackSchema.parse(req.body);
      const createdFeedback = await submitFeedback(requestId, req.user!.uid, parsed);
      res.status(201).json({ feedback: createdFeedback });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Read-only Admin Routes (server-side verified Firebase email + ADMIN_EMAILS allowlist)
  app.get('/api/admin/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ isAdmin: isAdminUser(req.user) });
  });

  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const overview = await getAdminOverview();
      res.json(overview);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  app.get(
    '/api/admin/tables/:table',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const rawTable = String(req.params.table || '').trim().toLowerCase();
        if (!isAdminTableName(rawTable)) {
          throw new AppError(
            400,
            'Table must be one of: profiles, skills, slots, requests, feedback.',
            'INVALID_ADMIN_TABLE'
          );
        }

        const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
        const rawPage = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
        const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

        const rawPageSize =
          typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : ADMIN_MAX_PAGE_SIZE;
        const pageSize =
          Number.isInteger(rawPageSize) && rawPageSize >= 1
            ? Math.min(ADMIN_MAX_PAGE_SIZE, rawPageSize)
            : ADMIN_MAX_PAGE_SIZE;

        const result = await getAdminTablePage({
          table: rawTable,
          search,
          page,
          pageSize,
        });
        res.json(result);
      } catch (error) {
        handleRouteError(error, res);
      }
    }
  );

  app.get('/api/admin/ratings', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const ratings = await getAdminRatings();
      res.json(ratings);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // Return JSON 404 for unknown /api routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  // Error middleware for malformed JSON bodies
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.', code: 'INVALID_JSON' });
    }
    return next(err);
  });

  return app;
}
