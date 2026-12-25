import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../lib/firebase-admin.js';
import { db } from '../../db/index.js';
import { advisors, examiners, students, users } from '../../db/schema.js';
import { getOrCreateFirebaseUser } from '../../db/users.js';
import { validateDbuInstitutionalEmail } from '../../utils/domainRules.js';

// Use configured JWT_SECRET from environment, or fall back to an ephemeral in-memory 256-bit secret.
const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_JWT_SECRET;
}

export function signAppJwt(payload) {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: '12h',
    issuer: 'dbu-projectflow-api',
  });
}

async function hydrateAuthUser(userRow) {
  let studentId = null;
  let advisorId = null;
  let examinerId = null;

  if (userRow.role === 'STUDENT') {
    const s = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.userId, userRow.id))
      .limit(1);
    studentId = s[0]?.id ?? null;
  } else if (userRow.role === 'ADVISOR') {
    const a = await db
      .select({ id: advisors.id })
      .from(advisors)
      .where(eq(advisors.userId, userRow.id))
      .limit(1);
    advisorId = a[0]?.id ?? null;
  } else if (userRow.role === 'EXAMINER') {
    const e = await db
      .select({ id: examiners.id })
      .from(examiners)
      .where(eq(examiners.userId, userRow.id))
      .limit(1);
    examinerId = e[0]?.id ?? null;
  }

  return {
    id: userRow.id,
    uid: userRow.uid,
    institutionalId: userRow.institutionalId ?? null,
    email: userRow.email,
    fullName: userRow.fullName,
    role: userRow.role,
    departmentId: userRow.departmentId,
    phone: userRow.phone,
    officeLocation: userRow.officeLocation,
    avatarUrl: userRow.avatarUrl ?? null,
    emailVerified: Boolean(userRow.emailVerified),
    accountStatus: userRow.accountStatus || (userRow.isActive ? 'ACTIVE' : 'INACTIVE'),
    studentId,
    advisorId,
    examinerId,
  };
}

export const SESSION_COOKIE_NAME = 'dbu_projectflow_session';

function parseCookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function resolveAuthResultFromRequest(req) {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;
  const cookieToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  const token = bearerToken || cookieToken;

  if (!token) {
    return { user: null, error: null };
  }

  // 1. Try verifying as our backend-issued university JWT
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      issuer: 'dbu-projectflow-api',
    });

    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, decoded.userId))
      .limit(1);

    if (rows.length > 0 && rows[0].isActive && rows[0].accountStatus !== 'INACTIVE') {
      return { user: await hydrateAuthUser(rows[0]), error: null };
    }
    return { user: null, error: null };
  } catch {
    // Fall through to Firebase ID Token verification
  }

  // 2. Verify as a Firebase Auth ID token (Google Sign-In — strictly name@dbu.edu.et)
  try {
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    if (!decodedFirebase.email) {
      return { user: null, error: null };
    }
    const emailCheck = validateDbuInstitutionalEmail(decodedFirebase.email);
    if (!emailCheck.valid) {
      return {
        user: null,
        error: {
          status: 403,
          code: 'NON_DBU_EMAIL',
          message:
            'Only institutional email addresses formatted as name@dbu.edu.et are allowed for Google Sign-In.',
        },
      };
    }
    const dbUser = await getOrCreateFirebaseUser(
      decodedFirebase.uid,
      emailCheck.normalizedEmail,
      decodedFirebase.name
    );
    if (!dbUser.isActive || dbUser.accountStatus === 'INACTIVE') {
      return {
        user: null,
        error: { status: 403, code: 'ACCOUNT_INACTIVE', message: 'This account is currently inactive.' },
      };
    }
    return { user: await hydrateAuthUser(dbUser), error: null };
  } catch (err) {
    if (err?.code === 'NON_DBU_EMAIL') {
      return {
        user: null,
        error: {
          status: 403,
          code: 'NON_DBU_EMAIL',
          message: err.message,
        },
      };
    }
    return { user: null, error: null };
  }
}

export async function resolveAuthUserFromRequest(req) {
  const result = await resolveAuthResultFromRequest(req);
  return result.user;
}

export async function requireAuth(req, res, next) {
  const { user, error } = await resolveAuthResultFromRequest(req);
  if (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Invalid or missing session.' });
  }
  req.authUser = user;
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}
