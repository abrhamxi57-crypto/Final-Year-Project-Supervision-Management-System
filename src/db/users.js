import { eq } from 'drizzle-orm';
import { db } from './index.js';
import { departments, students, users } from './schema.js';
import {
  formatDefaultDbuActorId,
  validateDbuInstitutionalEmail,
} from '../utils/domainRules.js';

export async function getOrCreateFirebaseUser(
  uid,
  email,
  displayName
) {
  const emailCheck = validateDbuInstitutionalEmail(email);
  if (!emailCheck.valid) {
    const err = new Error(
      'Only institutional email addresses formatted as name@dbu.edu.et are allowed for Google Sign-In.'
    );
    err.statusCode = 403;
    err.code = 'NON_DBU_EMAIL';
    throw err;
  }

  try {
    const normalizedEmail = emailCheck.normalizedEmail;

    // Check if an account with this email already exists (e.g., seeded university account)
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingByEmail.length > 0) {
      const existing = existingByEmail[0];
      if (existing.uid !== uid || !existing.emailVerified) {
        const updated = await db
          .update(users)
          .set({ uid, emailVerified: true })
          .where(eq(users.id, existing.id))
          .returning();
        return updated[0];
      }
      return existing;
    }

    const defaultDept = await db.select().from(departments).limit(1);
    const defaultRole = 'STUDENT';

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: displayName || normalizedEmail.split('@')[0],
        role: defaultRole,
        departmentId: defaultDept[0]?.id ?? null,
        emailVerified: true,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
        },
      })
      .returning();

    const createdUser = result[0];
    const resolvedInstitutionalId =
      createdUser.institutionalId && /^DBU170\d{4,6}$/.test(createdUser.institutionalId)
        ? createdUser.institutionalId
        : formatDefaultDbuActorId(createdUser.id);
    if (createdUser.institutionalId !== resolvedInstitutionalId) {
      await db
        .update(users)
        .set({ institutionalId: resolvedInstitutionalId })
        .where(eq(users.id, createdUser.id));
      createdUser.institutionalId = resolvedInstitutionalId;
    }

    if (createdUser.role === 'STUDENT') {
      const existingStudent = await db
        .select({ id: students.id })
        .from(students)
        .where(eq(students.userId, createdUser.id))
        .limit(1);
      if (existingStudent.length === 0) {
        const deptName = defaultDept[0]?.name ?? 'Software Engineering';
        await db.insert(students).values({
          userId: createdUser.id,
          studentNumber: resolvedInstitutionalId,
          academicYear: '2026-2027',
          program: `B.Sc. ${deptName}`,
          gpa: 3.0,
        });
      }
    }

    return createdUser;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Unable to synchronize user account. Please try again later.', {
      cause: error,
    });
  }
}

export async function getUserById(userId) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserByEmail(email) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
