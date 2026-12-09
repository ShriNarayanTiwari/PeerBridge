import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { ensureProfile } from '../db/repository.ts';

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export type TokenVerifier = (token: string) => Promise<AuthenticatedUser>;

export const defaultVerifyToken: TokenVerifier = async (token: string) => {
  const decoded = await adminAuth.verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: decoded.email,
    emailVerified: decoded.email_verified === true,
    name: typeof decoded.name === 'string' ? decoded.name.trim() : '',
  };
};

function parseAdminEmails(raw: string | undefined): Set<string> {
  if (!raw || typeof raw !== 'string') return new Set();
  const emails = raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0 && entry.includes('@'));
  return new Set(emails);
}

/**
 * Checks whether a verified user is in the server-side ADMIN_EMAILS allowlist.
 * Requires emailVerified === true from the verified Firebase ID token.
 * If ADMIN_EMAILS is unset or empty, nobody is an admin.
 */
export function isAdminUser(user: AuthenticatedUser | undefined): boolean {
  if (!user || user.emailVerified !== true || typeof user.email !== 'string') {
    return false;
  }
  const normalizedEmail = user.email.trim().toLowerCase();
  if (!normalizedEmail) return false;
  const allowlist = parseAdminEmails(process.env.ADMIN_EMAILS);
  if (allowlist.size === 0) return false;
  return allowlist.has(normalizedEmail);
}

export function createAuthMiddleware(verifyToken: TokenVerifier = defaultVerifyToken) {
  const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in with Google to continue.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token is missing. Please sign in again.',
      });
    }

    try {
      const user = await verifyToken(token);
      req.user = user;
      await ensureProfile(user.uid, user.name ?? '');
      return next();
    } catch (error) {
      console.error('Auth verification error:', error);
      return res.status(401).json({
        error: 'Your sign-in session is invalid or expired. Please sign in with Google again.',
      });
    }
  };

  const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in with Google to continue.',
      });
    }
    if (!isAdminUser(req.user)) {
      return res.status(403).json({
        error: '403 Forbidden: Administrator access is required.',
        code: 'FORBIDDEN_ADMIN_ONLY',
      });
    }
    return next();
  };

  const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return next();
    }

    try {
      const user = await verifyToken(token);
      req.user = user;
    } catch {
      // Ignore invalid optional tokens for public browse endpoints
    }
    return next();
  };

  return { requireAuth, requireAdmin, optionalAuth };
}
