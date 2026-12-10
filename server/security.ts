import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const SESSION_COOKIE_NAME = 'edutrack_session';
const SESSION_SECRET = process.env.EDUTRACK_SESSION_SECRET || 'edutrack-institutional-dev-signing-key-2026';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'teacher' | 'student';
  isActive: boolean;
  canAccessAllClasses: boolean;
  studentId?: string;
  teacherId?: string;
  adminId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  const keyBuf = Buffer.from(hexKey, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface SessionPayload {
  uid: string;
  role: string;
  exp: number;
}

export function signSessionToken(userId: string, role: string): string {
  const payload: SessionPayload = {
    uid: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    result[k] = decodeURIComponent(v);
  }
  return result;
}

export function setSessionCookie(res: Response, token: string, req?: Request): void {
  const isHttps = Boolean(req?.secure || req?.headers['x-forwarded-proto'] === 'https');
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
}

export function loadAuthUser(userId: string): AuthUser | null {
  const userRow = db
    .prepare(
      `SELECT id, email, full_name, role, is_active, can_access_all_classes FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        email: string;
        full_name: string;
        role: 'admin' | 'teacher' | 'student';
        is_active: number;
        can_access_all_classes: number;
      }
    | undefined;

  if (!userRow || userRow.is_active !== 1) return null;

  const authUser: AuthUser = {
    id: userRow.id,
    email: userRow.email,
    fullName: userRow.full_name,
    role: userRow.role,
    isActive: userRow.is_active === 1,
    canAccessAllClasses: userRow.can_access_all_classes === 1,
  };

  if (userRow.role === 'student') {
    const st = db.prepare('SELECT id FROM students WHERE user_id = ?').get(userRow.id) as { id: string } | undefined;
    authUser.studentId = st?.id;
  } else if (userRow.role === 'teacher') {
    const tr = db.prepare('SELECT id FROM teachers WHERE user_id = ?').get(userRow.id) as { id: string } | undefined;
    authUser.teacherId = tr?.id;
  } else if (userRow.role === 'admin') {
    const ad = db.prepare('SELECT id FROM administrators WHERE user_id = ?').get(userRow.id) as { id: string } | undefined;
    authUser.adminId = ad?.id;
  }

  return authUser;
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const token = cookies[SESSION_COOKIE_NAME] || bearer;
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  const user = loadAuthUser(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Account inactive or not found.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: Array<'admin' | 'teacher' | 'student'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function teacherHasAssignment(teacherId: string, subjectId: string, sectionId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 FROM faculty_assignments WHERE teacher_id = ? AND subject_id = ? AND section_id = ? LIMIT 1`
    )
    .get(teacherId, subjectId, sectionId);
  return Boolean(row);
}

export function teacherHasStudentAccess(teacherId: string, studentId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 FROM enrollments e
       JOIN faculty_assignments fa ON fa.subject_id = e.subject_id AND fa.section_id = e.section_id
       WHERE e.student_id = ? AND fa.teacher_id = ? LIMIT 1`
    )
    .get(studentId, teacherId);
  return Boolean(row);
}

export function writeAuditLog(params: {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string;
}): void {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, old_value, new_value, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.actorUserId,
    params.action,
    params.entityType,
    params.entityId,
    params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null,
    params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
    params.reason || null,
    new Date().toISOString()
  );
}
