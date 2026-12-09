import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { ensureProfile } from '../db/repository.ts';

export interface AuthenticatedUser {
  uid: string;
  email?: string;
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
    name: typeof decoded.name === 'string' ? decoded.name.trim() : '',
  };
};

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

  return { requireAuth, optionalAuth };
}
