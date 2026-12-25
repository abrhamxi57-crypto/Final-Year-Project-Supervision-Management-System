import crypto from 'node:crypto';
import fs from 'node:fs';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { and, asc, count, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  advisors,
  departments,
  emailVerificationTokens,
  examiners,
  passwordResetTokens,
  projects,
  projectTeams,
  students,
  users,
} from '../../db/schema.js';
import {
  requireAuth,
  resolveAuthUserFromRequest,
  SESSION_COOKIE_NAME,
  signAppJwt,
} from '../middleware/auth.js';
import { recordAuditLog, getPolicyMap } from '../services/auditAndNotify.js';
import {
  dispatchPasswordResetEmail,
  dispatchVerificationEmail,
  getEmailDeliveryMode,
} from '../services/emailDeliveryService.js';
import {
  deleteAvatarFileSafely,
  detectImageFormatFromBuffer,
  resolveAvatarFilePath,
  saveAvatarBuffer,
} from '../services/avatarStorageService.js';
import {
  formatDefaultDbuActorId,
  MAX_AVATAR_SIZE_BYTES,
  SELF_REGISTRATION_ROLES,
  validateAvatarFileMeta,
  validateDbuActorId,
  validateDbuInstitutionalEmail,
  validateRegistrationPassword,
} from '../../utils/domainRules.js';

export const authRoutes = Router();

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken).trim()).digest('hex');
}

function resolveAppOrigin(req) {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/$/, '');
  }
  const host = req.get('host');
  if (host) {
    return `${req.protocol || 'http'}://${host}`;
  }
  return 'http://localhost:3000';
}

async function buildRichUserProfile(u) {
  let deptName = null;
  if (u.departmentId) {
    const d = await db
      .select({ name: departments.name, code: departments.code })
      .from(departments)
      .where(eq(departments.id, u.departmentId))
      .limit(1);
    deptName = d[0] ? `${d[0].name} (${d[0].code})` : null;
  }

  let roleDetails = {};
  if (u.role === 'STUDENT' && u.studentId) {
    const s = await db.select().from(students).where(eq(students.id, u.studentId)).limit(1);
    if (s[0]) roleDetails = s[0];
  } else if (u.role === 'ADVISOR' && u.advisorId) {
    const a = await db.select().from(advisors).where(eq(advisors.id, u.advisorId)).limit(1);
    if (a[0]) roleDetails = a[0];
  } else if (u.role === 'EXAMINER' && u.examinerId) {
    const e = await db.select().from(examiners).where(eq(examiners.id, u.examinerId)).limit(1);
    if (e[0]) roleDetails = e[0];
  }

  return {
    ...u,
    departmentName: deptName,
    roleDetails,
  };
}

// Public aggregate statistics for Landing & About pages (zero PII)
authRoutes.get('/public/overview', async (_req, res) => {
  try {
    const [deptCount] = await db.select({ value: count() }).from(departments);
    const [teamCount] = await db.select({ value: count() }).from(projectTeams);
    const [projectCount] = await db.select({ value: count() }).from(projects);
    const [advisorCount] = await db.select({ value: count() }).from(advisors);

    return res.json({
      institution: 'Debre Berhan University',
      faculty: 'School of Computing',
      academicYear: '2026-2027',
      metrics: {
        departments: Number(deptCount?.value ?? 0),
        activeTeams: Number(teamCount?.value ?? 0),
        finalYearProjects: Number(projectCount?.value ?? 0),
        facultyAdvisors: Number(advisorCount?.value ?? 0),
      },
    });
  } catch (error) {
    console.error('Public overview query failed:', error);
    return res.status(500).json({ error: 'Unable to load institutional overview.' });
  }
});

// Public School of Computing departments + email delivery mode indicator for self-registration UI
authRoutes.get('/public/departments', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: departments.id,
        code: departments.code,
        name: departments.name,
        faculty: departments.faculty,
      })
      .from(departments)
      .orderBy(asc(departments.id));

    return res.json({
      departments: rows,
      verificationMode: getEmailDeliveryMode(),
      institution: 'Debre Berhan University',
      faculty: 'School of Computing',
    });
  } catch (error) {
    console.error('Public departments query failed:', error);
    return res.status(500).json({ error: 'Unable to load academic departments.' });
  }
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required (at least 2 characters).').max(120),
  email: z.string().trim().min(5, 'Institutional email address is required.').max(160),
  password: z.string().min(1, 'Password is required.').max(128),
  confirmPassword: z.string().min(1, 'Please confirm your password.').max(128),
  role: z.string().trim(),
  departmentId: z.coerce.number().int().positive().optional(),
  institutionalId: z.string().trim().max(40).optional().nullable(),
  studentNumber: z.string().trim().max(40).optional().nullable(),
  staffNumber: z.string().trim().max(40).optional().nullable(),
  academicRank: z.string().trim().max(80).optional().nullable(),
  specialization: z.string().trim().max(120).optional().nullable(),
  affiliation: z.string().trim().max(120).optional().nullable(),
});

// Self-registration supporting Student, Advisor, Examiner, and Department Head
authRoutes.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid registration input.',
    });
  }

  const data = parsed.data;
  const role = data.role.toUpperCase();
  if (!SELF_REGISTRATION_ROLES.includes(role)) {
    return res.status(400).json({
      error: 'Unsupported user role. Select Student, Advisor, Examiner, or Department Head.',
    });
  }

  // SRS FR-77 configurable policy gate (default 'true' to preserve demo self-registration)
  const policy = await getPolicyMap();
  if (policy.allow_student_self_registration === 'false') {
    return res.status(403).json({
      error: 'Public self-registration is disabled by departmental policy. Contact your Department Head to provision your account.',
      code: 'SELF_REGISTRATION_DISABLED',
    });
  }

  const emailCheck = validateDbuInstitutionalEmail(data.email);
  if (!emailCheck.valid) {
    return res.status(400).json({ error: emailCheck.reason });
  }
  const email = emailCheck.normalizedEmail;

  const passCheck = validateRegistrationPassword(data.password, data.confirmPassword);
  if (!passCheck.valid) {
    return res.status(400).json({ error: passCheck.reason });
  }

  const rawProvidedId = (
    data.institutionalId ||
    data.studentNumber ||
    data.staffNumber ||
    ''
  )
    .trim()
    .toUpperCase();

  let explicitInstitutionalId = null;
  if (role === 'STUDENT' || rawProvidedId) {
    const idCheck = validateDbuActorId(rawProvidedId);
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.reason });
    }
    explicitInstitutionalId = idCheck.normalizedId;
  }

  const studentNumberNormalized = role === 'STUDENT' ? explicitInstitutionalId : '';
  const staffNumberNormalized =
    role === 'ADVISOR' || role === 'EXAMINER' ? explicitInstitutionalId || '' : '';

  try {
    // Prevent duplicate @dbu.edu.et email registrations
    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingEmail.length > 0) {
      return res.status(409).json({
        error: 'An account with this @dbu.edu.et email address already exists.',
      });
    }

    // Prevent duplicate institutional ID across all 4 roles
    if (explicitInstitutionalId) {
      const existingInst = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.institutionalId, explicitInstitutionalId))
        .limit(1);
      if (existingInst.length > 0) {
        return res.status(409).json({
          error: `Institutional ID "${explicitInstitutionalId}" is already registered.`,
        });
      }
    }

    // Prevent duplicate Student ID or explicit Staff ID
    if (role === 'STUDENT') {
      const existingStu = await db
        .select({ id: students.id })
        .from(students)
        .where(eq(students.studentNumber, studentNumberNormalized))
        .limit(1);
      if (existingStu.length > 0) {
        return res.status(409).json({
          error: `Student ID "${studentNumberNormalized}" is already registered.`,
        });
      }
    } else if (role === 'ADVISOR' && staffNumberNormalized) {
      const existingAdv = await db
        .select({ id: advisors.id })
        .from(advisors)
        .where(eq(advisors.staffNumber, staffNumberNormalized))
        .limit(1);
      if (existingAdv.length > 0) {
        return res.status(409).json({
          error: `Advisor Staff ID "${staffNumberNormalized}" is already registered.`,
        });
      }
    } else if (role === 'EXAMINER' && staffNumberNormalized) {
      const existingEx = await db
        .select({ id: examiners.id })
        .from(examiners)
        .where(eq(examiners.staffNumber, staffNumberNormalized))
        .limit(1);
      if (existingEx.length > 0) {
        return res.status(409).json({
          error: `Examiner Staff ID "${staffNumberNormalized}" is already registered.`,
        });
      }
    }

    // Resolve School of Computing department (must exist if departments seeded)
    const allDepts = await db.select().from(departments).orderBy(asc(departments.id));
    let selectedDept = null;
    if (data.departmentId) {
      selectedDept = allDepts.find((d) => d.id === data.departmentId) ?? null;
      if (!selectedDept) {
        return res.status(400).json({ error: 'Selected academic department was not found.' });
      }
    } else {
      selectedDept = allDepts[0] ?? null;
    }

    const deptId = selectedDept?.id ?? null;
    const deptName = selectedDept?.name ?? 'Software Engineering';

    const passwordHash = await bcrypt.hash(data.password, 10);
    const rawVerifyToken = crypto.randomBytes(32).toString('hex');
    const verifyTokenHash = hashToken(rawVerifyToken);
    const verifyExpiresAt = new Date(Date.now() + 24 * 3600_000);

    const createdUser = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(users)
        .values({
          uid: `reg-${crypto.randomUUID()}`,
          institutionalId: explicitInstitutionalId,
          email,
          passwordHash,
          fullName: data.fullName.trim(),
          role,
          departmentId: deptId,
          emailVerified: false,
          isActive: true,
        })
        .returning();

      const resolvedActorId =
        explicitInstitutionalId || formatDefaultDbuActorId(insertedUser.id);
      if (!explicitInstitutionalId) {
        await tx
          .update(users)
          .set({ institutionalId: resolvedActorId })
          .where(eq(users.id, insertedUser.id));
        insertedUser.institutionalId = resolvedActorId;
      }

      if (role === 'STUDENT') {
        await tx.insert(students).values({
          userId: insertedUser.id,
          studentNumber: resolvedActorId,
          academicYear: '2026-2027',
          program: `B.Sc. ${deptName}`,
          gpa: 3.0,
        });
      } else if (role === 'ADVISOR') {
        await tx.insert(advisors).values({
          userId: insertedUser.id,
          staffNumber: resolvedActorId,
          academicRank: data.academicRank?.trim() || 'Lecturer',
          specialization: data.specialization?.trim() || deptName,
          teachingCreditHours: 9,
          maxTeamCapacity: 4,
        });
      } else if (role === 'EXAMINER') {
        await tx.insert(examiners).values({
          userId: insertedUser.id,
          staffNumber: resolvedActorId,
          affiliation: data.affiliation?.trim() || `Debre Berhan University — ${deptName}`,
          specialization: data.specialization?.trim() || deptName,
          isExternal: false,
        });
      }

      await tx.insert(emailVerificationTokens).values({
        userId: insertedUser.id,
        tokenHash: verifyTokenHash,
        expiresAt: verifyExpiresAt,
      });

      return insertedUser;
    });

    await recordAuditLog({
      actor: { id: createdUser.id, fullName: createdUser.fullName, role: createdUser.role },
      action: 'USER_SELF_REGISTERED',
      entityType: 'user',
      entityId: String(createdUser.id),
      newValue: `Registered as ${role} (${email})`,
    });

    const appOrigin = resolveAppOrigin(req);
    const verificationPath = `/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    const verificationUrl = `${appOrigin}${verificationPath}`;
    const delivery = await dispatchVerificationEmail({
      to: email,
      fullName: createdUser.fullName,
      verificationUrl,
      expiresAt: verifyExpiresAt,
    });

    const safeUser = {
      id: createdUser.id,
      uid: createdUser.uid,
      institutionalId: createdUser.institutionalId ?? null,
      email: createdUser.email,
      fullName: createdUser.fullName,
      role: createdUser.role,
      departmentId: createdUser.departmentId,
      emailVerified: Boolean(createdUser.emailVerified),
    };

    if (delivery.mode === 'EMAIL') {
      return res.status(201).json({
        user: safeUser,
        requiresEmailVerification: true,
        verificationMode: 'EMAIL',
        message: 'Account created. Check your @dbu.edu.et inbox to verify your email address before signing in.',
      });
    }

    return res.status(201).json({
      user: safeUser,
      requiresEmailVerification: true,
      verificationMode: 'DEMO',
      message:
        'Account created. DBU institutional email delivery is unavailable in this environment — complete verification using Demonstration Mode below.',
      demoVerification: {
        notice:
          'Demonstration Mode: No live DBU mail server is configured. Verify your institutional email immediately using the verification link or one-time token below.',
        token: rawVerifyToken,
        verificationPath,
        expiresAt: verifyExpiresAt.toISOString(),
      },
    });
  } catch (error) {
    if (error?.statusCode === 409) {
      return res.status(409).json({ error: error.message });
    }
    const pgCode = error?.code ?? error?.cause?.code;
    if (pgCode === '23505') {
      return res.status(409).json({
        error: 'An account with this email or institutional ID already exists.',
      });
    }
    console.error('Self-registration failed:', error);
    return res.status(500).json({ error: 'Unable to complete registration. Please try again.' });
  }
});

const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is invalid or missing.').max(256),
});

authRoutes.post('/auth/verify-email', async (req, res) => {
  const parsed = verifyEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Verification token is invalid.',
    });
  }

  try {
    const tokenHash = hashToken(parsed.data.token);
    const rows = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.tokenHash, tokenHash))
      .limit(1);

    if (rows.length === 0) {
      return res.status(400).json({ error: 'Invalid email verification link or token.' });
    }

    const tokenRow = rows[0];
    if (tokenRow.usedAt) {
      return res.status(409).json({ error: 'This email verification link has already been used.' });
    }
    if (new Date(tokenRow.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({
        error: 'This email verification link has expired. Request a new verification link.',
      });
    }

    const now = new Date();
    const verifiedUser = await db.transaction(async (tx) => {
      const consumed = await tx
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailVerificationTokens.id, tokenRow.id),
            isNull(emailVerificationTokens.usedAt),
            gt(emailVerificationTokens.expiresAt, now)
          )
        )
        .returning({ id: emailVerificationTokens.id });

      if (consumed.length === 0) {
        const conflictErr = new Error('This email verification link has already been used or expired.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }

      const [updatedUser] = await tx
        .update(users)
        .set({ emailVerified: true })
        .where(eq(users.id, tokenRow.userId))
        .returning();

      return updatedUser;
    });

    await recordAuditLog({
      actor: { id: verifiedUser.id, fullName: verifiedUser.fullName, role: verifiedUser.role },
      action: 'USER_EMAIL_VERIFIED',
      entityType: 'user',
      entityId: String(verifiedUser.id),
      newValue: `Verified email ${verifiedUser.email}`,
    });

    return res.json({
      verified: true,
      user: {
        id: verifiedUser.id,
        email: verifiedUser.email,
        fullName: verifiedUser.fullName,
        role: verifiedUser.role,
        emailVerified: true,
      },
    });
  } catch (error) {
    if (error?.statusCode === 409) {
      return res.status(409).json({ error: error.message });
    }
    console.error('Email verification failed:', error);
    return res.status(500).json({ error: 'Unable to verify email address.' });
  }
});

const emailOnlySchema = z.object({
  email: z.string().trim().min(5, 'Institutional email address is required.').max(160),
});

authRoutes.post('/auth/resend-verification', async (req, res) => {
  const parsed = emailOnlySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid @dbu.edu.et email required.' });
  }

  const emailCheck = validateDbuInstitutionalEmail(parsed.data.email);
  if (!emailCheck.valid) {
    return res.status(400).json({ error: emailCheck.reason });
  }
  const email = emailCheck.normalizedEmail;
  const mode = getEmailDeliveryMode();

  try {
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length === 0 || !existing[0].isActive) {
      if (mode === 'EMAIL') {
        return res.json({
          verificationMode: 'EMAIL',
          message: 'If an unverified @dbu.edu.et account matches that address, a fresh verification email has been sent.',
        });
      }
      return res.status(404).json({ error: 'No active account found for that @dbu.edu.et email.' });
    }

    const user = existing[0];
    if (user.emailVerified) {
      return res.json({
        alreadyVerified: true,
        verificationMode: mode,
        message: 'This institutional email is already verified. You may sign in.',
      });
    }

    const rawVerifyToken = crypto.randomBytes(32).toString('hex');
    const verifyTokenHash = hashToken(rawVerifyToken);
    const verifyExpiresAt = new Date(Date.now() + 24 * 3600_000);
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailVerificationTokens.userId, user.id),
            isNull(emailVerificationTokens.usedAt)
          )
        );
      await tx.insert(emailVerificationTokens).values({
        userId: user.id,
        tokenHash: verifyTokenHash,
        expiresAt: verifyExpiresAt,
      });
    });

    const verificationPath = `/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    const delivery = await dispatchVerificationEmail({
      to: user.email,
      fullName: user.fullName,
      verificationUrl: `${resolveAppOrigin(req)}${verificationPath}`,
      expiresAt: verifyExpiresAt,
    });

    if (delivery.mode === 'EMAIL') {
      return res.json({
        verificationMode: 'EMAIL',
        message: 'A new verification email has been sent to your @dbu.edu.et inbox.',
      });
    }

    return res.json({
      verificationMode: 'DEMO',
      message: 'Demonstration Mode: Fresh email verification token generated.',
      demoVerification: {
        notice: 'Demonstration Mode: Complete verification using the link or token below.',
        token: rawVerifyToken,
        verificationPath,
        expiresAt: verifyExpiresAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Resend verification failed:', error);
    return res.status(500).json({ error: 'Unable to issue verification link.' });
  }
});

authRoutes.post('/auth/forgot-password', async (req, res) => {
  const parsed = emailOnlySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid @dbu.edu.et email required.' });
  }

  const emailCheck = validateDbuInstitutionalEmail(parsed.data.email);
  if (!emailCheck.valid) {
    return res.status(400).json({ error: emailCheck.reason });
  }
  const email = emailCheck.normalizedEmail;
  const mode = getEmailDeliveryMode();

  try {
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length === 0 || !existing[0].isActive) {
      return res.json({
        deliveryMode: mode,
        message:
          'If an active @dbu.edu.et account matches that address, password reset instructions have been prepared.',
      });
    }

    const user = existing[0];
    const rawResetToken = crypto.randomBytes(32).toString('hex');
    const resetHash = hashToken(rawResetToken);
    const resetExpiresAt = new Date(Date.now() + 30 * 60_000);
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokens.userId, user.id),
            isNull(passwordResetTokens.usedAt)
          )
        );
      await tx.insert(passwordResetTokens).values({
        userId: user.id,
        tokenHash: resetHash,
        expiresAt: resetExpiresAt,
      });
    });

    await recordAuditLog({
      actor: { id: user.id, fullName: user.fullName, role: user.role },
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: String(user.id),
      newValue: `Reset issued (${mode} mode)`,
    });

    const resetPath = `/reset-password?token=${encodeURIComponent(rawResetToken)}`;
    const delivery = await dispatchPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl: `${resolveAppOrigin(req)}${resetPath}`,
      expiresAt: resetExpiresAt,
    });

    if (delivery.mode === 'EMAIL') {
      return res.json({
        deliveryMode: 'EMAIL',
        message:
          'If an active @dbu.edu.et account matches that address, a password reset link has been sent.',
      });
    }

    return res.json({
      deliveryMode: 'DEMO',
      message:
        'Demonstration Mode: Email delivery is unavailable. Use the one-time password reset link below within 30 minutes.',
      demoReset: {
        notice:
          'Demonstration Mode: No live SMTP server is configured. Open the link below to set a new password.',
        token: rawResetToken,
        resetPath,
        expiresAt: resetExpiresAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Forgot password failed:', error);
    return res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Reset token is invalid or missing.').max(256),
  password: z.string().min(1, 'New password is required.').max(128),
  confirmPassword: z.string().min(1, 'Confirm password is required.').max(128),
});

authRoutes.post('/auth/reset-password', async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password reset request.' });
  }

  const passCheck = validateRegistrationPassword(parsed.data.password, parsed.data.confirmPassword);
  if (!passCheck.valid) {
    return res.status(400).json({ error: passCheck.reason });
  }

  try {
    const tokenHash = hashToken(parsed.data.token);
    const rows = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, tokenHash))
      .limit(1);

    if (rows.length === 0) {
      return res.status(400).json({ error: 'Invalid password reset link or token.' });
    }
    const tokenRow = rows[0];
    if (tokenRow.usedAt) {
      return res.status(409).json({ error: 'This password reset link has already been used.' });
    }
    if (new Date(tokenRow.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({
        error: 'This password reset link has expired. Request a new password reset.',
      });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const now = new Date();

    const updatedUser = await db.transaction(async (tx) => {
      const consumed = await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokens.id, tokenRow.id),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, now)
          )
        )
        .returning({ id: passwordResetTokens.id });

      if (consumed.length === 0) {
        const conflictErr = new Error('This password reset link has already been used or expired.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }

      const [userRow] = await tx
        .update(users)
        .set({ passwordHash, emailVerified: true })
        .where(eq(users.id, tokenRow.userId))
        .returning();

      return userRow;
    });

    await recordAuditLog({
      actor: { id: updatedUser.id, fullName: updatedUser.fullName, role: updatedUser.role },
      action: 'USER_PASSWORD_RESET',
      entityType: 'user',
      entityId: String(updatedUser.id),
      newValue: 'Password updated via reset token',
    });

    return res.json({
      reset: true,
      message: 'Your password has been updated. You can now sign in with your new password.',
    });
  } catch (error) {
    if (error?.statusCode === 409) {
      return res.status(409).json({ error: error.message });
    }
    console.error('Reset password failed:', error);
    return res.status(500).json({ error: 'Unable to reset password.' });
  }
});

const loginSchema = z.object({
  email: z.string().email('Please provide a valid university email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

// Email/password login backed by bcrypt password hashing + JWT + HttpOnly session cookie
authRoutes.post('/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }

  try {
    const email = parsed.data.email.trim().toLowerCase();
    const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (userRows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = userRows[0];
    if (!user.isActive || user.accountStatus === 'INACTIVE') {
      return res.status(403).json({ error: 'This account is currently inactive. Contact your Department Head.' });
    }
    if (!user.passwordHash) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }

    const passwordValid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        error: 'Please verify your @dbu.edu.et email address before signing in.',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
        verificationMode: getEmailDeliveryMode(),
      });
    }

    const token = signAppJwt({
      userId: user.id,
      uid: user.uid,
      role: user.role,
      email: user.email,
    });

    const isSecure =
      req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';

    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: isSecure ? 'none' : 'lax',
      path: '/',
      maxAge: 12 * 60 * 60 * 1000,
    });

    await recordAuditLog({
      actor: { id: user.id, fullName: user.fullName, role: user.role },
      action: 'USER_LOGIN',
      entityType: 'user',
      entityId: user.id,
      newValue: 'Authenticated via JWT',
    });

    return res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        departmentId: user.departmentId,
        phone: user.phone,
        officeLocation: user.officeLocation,
        avatarUrl: user.avatarUrl ?? null,
        emailVerified: Boolean(user.emailVerified),
      },
    });
  } catch (error) {
    console.error('Login failed:', error);
    return res.status(500).json({ error: 'Authentication service unavailable.' });
  }
});

authRoutes.post('/auth/logout', async (req, res) => {
  try {
    const authUser = await resolveAuthUserFromRequest(req);
    if (authUser) {
      await recordAuditLog({
        actor: authUser,
        action: 'USER_LOGOUT',
        entityType: 'user',
        entityId: authUser.id,
        newValue: 'Signed out',
      });
    }
  } catch {
    // Do not block logout on audit errors
  }

  const isSecure =
    req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    path: '/',
  });
  return res.json({ ok: true });
});

// Silent session check on initial page load (always returns 200 to prevent unauthenticated console 401s)
authRoutes.get('/auth/session', async (req, res) => {
  try {
    const authUser = await resolveAuthUserFromRequest(req);
    if (!authUser) {
      return res.json({ authenticated: false, user: null });
    }
    const profile = await buildRichUserProfile(authUser);
    return res.json({ authenticated: true, user: profile });
  } catch (error) {
    console.error('Session check failed:', error);
    return res.json({ authenticated: false, user: null });
  }
});

// Authenticated user profile + role metadata (works with both Firebase ID Token and JWT)
authRoutes.get('/auth/me', requireAuth, async (req, res) => {
  try {
    const profile = await buildRichUserProfile(req.authUser);
    return res.json({ user: profile });
  } catch (error) {
    console.error('Profile fetch failed:', error);
    return res.status(500).json({ error: 'Unable to fetch user profile.' });
  }
});

const PROTECTED_IDENTITY_FIELDS = new Set([
  'role',
  'uid',
  'id',
  'email',
  'password',
  'passwordHash',
  'isActive',
  'emailVerified',
  'departmentId',
  'studentId',
  'advisorId',
  'examinerId',
  'avatarUrl',
  'avatarStorageKey',
]);

const updateProfileSchema = z
  .object({
    phone: z.string().max(40).optional().nullable(),
    officeLocation: z.string().max(120).optional().nullable(),
  })
  .strict();

authRoutes.put('/auth/profile', requireAuth, async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const attemptedProtected = Object.keys(body).filter((k) => PROTECTED_IDENTITY_FIELDS.has(k));

  if (attemptedProtected.length > 0) {
    if (attemptedProtected.includes('role')) {
      await recordAuditLog({
        actor: req.authUser,
        action: 'UNAUTHORIZED_ROLE_CHANGE_BLOCKED',
        entityType: 'user',
        entityId: String(req.authUser.id),
        previousValue: req.authUser.role,
        newValue: `Blocked profile update attempting to set role=${String(body.role)}`,
      });
    }
    return res.status(403).json({
      error: 'Role changes and institutional identity fields cannot be modified through profile updates.',
    });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
  }

  try {
    const u = req.authUser;
    const updated = await db
      .update(users)
      .set({
        phone: parsed.data.phone ?? null,
        officeLocation: parsed.data.officeLocation ?? null,
      })
      .where(eq(users.id, u.id))
      .returning();

    return res.json({
      user: {
        ...u,
        phone: updated[0]?.phone ?? null,
        officeLocation: updated[0]?.officeLocation ?? null,
      },
    });
  } catch (error) {
    console.error('Profile update failed:', error);
    return res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// ======================== PROFILE PHOTO UPLOAD & MANAGEMENT ========================
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_SIZE_BYTES,
  },
});

function parseAvatarUpload(req, res, next) {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Profile photo must not exceed 5 MB.' });
      }
      return res.status(400).json({ error: err.message || 'Unable to process image upload.' });
    }
    return next();
  });
}

function guardOwnUserParam(req, res, next) {
  const targetUserId = Number(req.params.userId);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }
  if (targetUserId !== req.authUser.id) {
    return res.status(403).json({
      error: 'You are not authorized to modify another user’s profile photo.',
    });
  }
  return next();
}

async function handleAvatarUpload(req, res) {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'Please select a JPG, JPEG, PNG, or WebP image file.' });
  }

  const metaCheck = validateAvatarFileMeta(file.originalname, file.mimetype, file.size);
  if (!metaCheck.valid) {
    return res.status(400).json({ error: metaCheck.reason });
  }

  const detectedFormat = detectImageFormatFromBuffer(file.buffer);
  if (!detectedFormat) {
    return res.status(400).json({
      error: 'Uploaded file content is not a valid JPG, JPEG, PNG, or WebP image.',
    });
  }

  let saved = null;
  try {
    const [existingUser] = await db
      .select({ id: users.id, avatarStorageKey: users.avatarStorageKey })
      .from(users)
      .where(eq(users.id, req.authUser.id))
      .limit(1);

    if (!existingUser) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const oldStorageKey = existingUser.avatarStorageKey;
    saved = await saveAvatarBuffer(file.buffer, detectedFormat);

    const [updated] = await db
      .update(users)
      .set({
        avatarUrl: saved.avatarUrl,
        avatarStorageKey: saved.storageKey,
      })
      .where(eq(users.id, req.authUser.id))
      .returning();

    if (oldStorageKey && oldStorageKey !== saved.storageKey) {
      await deleteAvatarFileSafely(oldStorageKey);
    }

    await recordAuditLog({
      actor: req.authUser,
      action: 'USER_AVATAR_UPDATED',
      entityType: 'user',
      entityId: String(req.authUser.id),
      newValue: `Updated profile photo (${detectedFormat.mimeType}, ${file.size} bytes)`,
    });

    return res.json({
      avatarUrl: updated.avatarUrl,
      user: {
        ...req.authUser,
        avatarUrl: updated.avatarUrl,
      },
    });
  } catch (error) {
    if (saved?.storageKey) {
      await deleteAvatarFileSafely(saved.storageKey);
    }
    console.error('Avatar upload failed:', error);
    return res.status(500).json({ error: 'Unable to save profile photo.' });
  }
}

async function handleAvatarDelete(req, res) {
  try {
    const [existingUser] = await db
      .select({ id: users.id, avatarStorageKey: users.avatarStorageKey })
      .from(users)
      .where(eq(users.id, req.authUser.id))
      .limit(1);

    if (!existingUser) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const oldStorageKey = existingUser.avatarStorageKey;

    await db
      .update(users)
      .set({
        avatarUrl: null,
        avatarStorageKey: null,
      })
      .where(eq(users.id, req.authUser.id));

    if (oldStorageKey) {
      await deleteAvatarFileSafely(oldStorageKey);
    }

    await recordAuditLog({
      actor: req.authUser,
      action: 'USER_AVATAR_REMOVED',
      entityType: 'user',
      entityId: String(req.authUser.id),
      previousValue: oldStorageKey ? 'CUSTOM_PHOTO' : 'DEFAULT_AVATAR',
      newValue: 'DEFAULT_AVATAR',
    });

    return res.json({
      avatarUrl: null,
      user: {
        ...req.authUser,
        avatarUrl: null,
      },
    });
  } catch (error) {
    console.error('Avatar removal failed:', error);
    return res.status(500).json({ error: 'Unable to remove profile photo.' });
  }
}

authRoutes.post('/auth/avatar', requireAuth, parseAvatarUpload, handleAvatarUpload);
authRoutes.delete('/auth/avatar', requireAuth, handleAvatarDelete);

authRoutes.post(
  '/users/:userId/avatar',
  requireAuth,
  guardOwnUserParam,
  parseAvatarUpload,
  handleAvatarUpload
);
authRoutes.delete('/users/:userId/avatar', requireAuth, guardOwnUserParam, handleAvatarDelete);

// Serve stored avatars strictly from confined uploads/avatars directory with UUID key validation
authRoutes.get('/avatars/:filename', (req, res) => {
  const resolved = resolveAvatarFilePath(req.params.filename);
  if (!resolved) {
    return res.status(404).json({ error: 'Avatar not found.' });
  }
  if (!fs.existsSync(resolved.filePath)) {
    return res.status(404).json({ error: 'Avatar not found.' });
  }
  res.setHeader('Content-Type', resolved.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  return res.sendFile(resolved.filePath);
});
