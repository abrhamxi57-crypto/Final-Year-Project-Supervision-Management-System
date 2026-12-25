import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  departments,
  projects,
  projectTeams,
  proposals,
  students,
  teamInvitations,
  teamMembers,
  users,
} from '../../db/schema.js';
import {
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  getPolicyMap,
  getProjectTeamStudentUserIds,
  notifyUsers,
  recordAuditLog,
} from '../services/auditAndNotify.js';
import { canAccessProject, getAccessibleProjectIds, getHeadDepartmentScope } from '../services/projectAccess.js';
import {
  ensureDefaultMilestonesForProject,
  ensureProposalApprovedMilestones,
  markMilestoneTypeCompletedForProjects,
} from '../services/deadlineService.js';
import { recalculateProjectHealth } from '../services/projectHealthService.js';
import {
  ALL_PROJECT_STATUSES,
  calculateAdvisorWorkload,
  formatDefaultDbuActorId,
  isFormationDeadlinePassed,
  validateDbuActorId,
  validateDbuInstitutionalEmail,
  validateStatusTransition,
  validateTeamSize,
} from '../../utils/domainRules.js';

export const academicRoutes = Router();

// Departments lookup
academicRoutes.get('/departments', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(departments).orderBy(asc(departments.id));
    return res.json({ departments: rows });
  } catch (error) {
    console.error('Departments query failed:', error);
    return res.status(500).json({ error: 'Unable to load departments.' });
  }
});

// SRS FR-92: Department Head sets/updates team formation deadline
const updateDeptDeadlineSchema = z.object({
  formationDeadline: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')
    .nullable(),
});

academicRoutes.put(
  '/departments/:id/deadline',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const deptId = Number(req.params.id);
    if (!Number.isInteger(deptId) || deptId <= 0) {
      return res.status(400).json({ error: 'Invalid department ID.' });
    }
    const parsed = updateDeptDeadlineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid deadline.' });
    }
    const headScope = getHeadDepartmentScope(req.authUser);
    if (headScope && headScope !== deptId) {
      return res.status(403).json({
        error: 'FR-87: You can only manage deadlines for your assigned department.',
      });
    }
    try {
      const existing = await db.select().from(departments).where(eq(departments.id, deptId)).limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Department not found.' });
      }
      const [updated] = await db
        .update(departments)
        .set({ formationDeadline: parsed.data.formationDeadline })
        .where(eq(departments.id, deptId))
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'DEPARTMENT_DEADLINE_UPDATED',
        entityType: 'department',
        entityId: deptId,
        previousValue: existing[0].formationDeadline || 'NONE',
        newValue: parsed.data.formationDeadline || 'NONE',
      });
      return res.json({ department: updated });
    } catch (error) {
      console.error('Department deadline update failed:', error);
      return res.status(500).json({ error: 'Unable to update team formation deadline.' });
    }
  }
);

// ======================== STUDENTS ========================
academicRoutes.get(
  '/students',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    try {
      const u = req.authUser;
      let allowedTeamIds = null;
      if (u.role === 'ADVISOR') {
        const accessibleProjectIds = await getAccessibleProjectIds(u);
        if (!accessibleProjectIds || accessibleProjectIds.length === 0) {
          return res.json({ students: [] });
        }
        const assignedProjects = await db
          .select({ teamId: projects.teamId })
          .from(projects)
          .where(inArray(projects.id, accessibleProjectIds));
        allowedTeamIds = new Set(assignedProjects.map((p) => p.teamId));
      }

      const headDeptScope = getHeadDepartmentScope(u);
      const studentRows = await db
        .select({
          id: students.id,
          userId: students.userId,
          studentNumber: students.studentNumber,
          academicYear: students.academicYear,
          program: students.program,
          gpa: students.gpa,
          academicStatus: students.academicStatus,
          isFinalYearEligible: students.isFinalYearEligible,
          fullName: users.fullName,
          email: users.email,
          avatarUrl: users.avatarUrl,
          departmentId: users.departmentId,
          isActive: users.isActive,
          accountStatus: users.accountStatus,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id));

      const deptRows = await db.select().from(departments);
      const deptMap = new Map(deptRows.map((d) => [d.id, d]));

      const memberships = await db
        .select({
          studentId: teamMembers.studentId,
          teamId: teamMembers.teamId,
          roleInTeam: teamMembers.roleInTeam,
          teamName: projectTeams.name,
          teamCode: projectTeams.teamCode,
        })
        .from(teamMembers)
        .innerJoin(projectTeams, eq(teamMembers.teamId, projectTeams.id));
      const memberMap = new Map(memberships.map((m) => [m.studentId, m]));

      const enriched = studentRows
        .map((s) => {
          const dept = s.departmentId ? deptMap.get(s.departmentId) : null;
          const membership = memberMap.get(s.id);
          return {
            ...s,
            departmentName: dept?.name ?? 'Unassigned',
            departmentCode: dept?.code ?? '—',
            teamId: membership?.teamId ?? null,
            teamCode: membership?.teamCode ?? null,
            teamName: membership?.teamName ?? null,
            roleInTeam: membership?.roleInTeam ?? null,
          };
        })
        .filter((s) => {
          if (headDeptScope && s.departmentId !== headDeptScope) return false;
          if (allowedTeamIds !== null && (s.teamId === null || !allowedTeamIds.has(s.teamId))) {
            return false;
          }
          return true;
        });

      return res.json({ students: enriched });
    } catch (error) {
      console.error('Students query failed:', error);
      return res.status(500).json({ error: 'Unable to load students.' });
    }
  }
);

// Unassigned students directory for student team formation (2.2.1 + BR-01; exposes zero GPA/PII)
academicRoutes.get(
  '/students/available',
  requireAuth,
  requireRole('STUDENT', 'DEPARTMENT_HEAD'),
  async (_req, res) => {
    try {
      const studentRows = await db
        .select({
          id: students.id,
          studentNumber: students.studentNumber,
          academicYear: students.academicYear,
          program: students.program,
          fullName: users.fullName,
          avatarUrl: users.avatarUrl,
          departmentId: users.departmentId,
          isFinalYearEligible: students.isFinalYearEligible,
          accountStatus: users.accountStatus,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(users.isActive, true));

      const memberships = await db.select({ studentId: teamMembers.studentId }).from(teamMembers);
      const assignedSet = new Set(memberships.map((m) => m.studentId));
      const deptRows = await db.select().from(departments);
      const deptMap = new Map(deptRows.map((d) => [d.id, d]));

      const callerDeptId = _req.authUser.role === 'STUDENT' ? _req.authUser.departmentId : null;
      const available = studentRows
        .filter(
          (s) =>
            !assignedSet.has(s.id) &&
            s.accountStatus !== 'INACTIVE' &&
            s.isFinalYearEligible !== false &&
            (!callerDeptId || s.departmentId === callerDeptId)
        )
        .map((s) => {
          const dept = s.departmentId ? deptMap.get(s.departmentId) : null;
          return {
            id: s.id,
            studentNumber: s.studentNumber,
            academicYear: s.academicYear,
            program: s.program,
            fullName: s.fullName,
            departmentId: s.departmentId,
            departmentName: dept?.name ?? 'School of Computing',
            departmentCode: dept?.code ?? '—',
          };
        });

      return res.json({ students: available });
    } catch (error) {
      console.error('Available students query failed:', error);
      return res.status(500).json({ error: 'Unable to load available teammates.' });
    }
  }
);

const createStudentSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  studentNumber: z.string().min(4).max(30),
  academicYear: z.string().min(4).max(20),
  program: z.string().min(3).max(100),
  departmentId: z.number().int().positive(),
  gpa: z.number().min(0).max(4).default(3.2),
  initialPassword: z.string().min(8).optional(),
});

academicRoutes.post(
  '/students',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student data.' });
    }
    try {
      const idCheck = validateDbuActorId(parsed.data.studentNumber);
      if (!idCheck.valid) {
        return res.status(400).json({ error: idCheck.reason });
      }
      const normalizedStudentId = idCheck.normalizedId;
      const emailCheck = validateDbuInstitutionalEmail(parsed.data.email);
      if (!emailCheck.valid) {
        return res.status(400).json({ error: emailCheck.reason });
      }
      const email = emailCheck.normalizedEmail;
      const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'A user with this email already exists.' });
      }
      const existingId = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.institutionalId, normalizedStudentId))
        .limit(1);
      if (existingId.length > 0) {
        return res.status(409).json({ error: `Institutional ID "${normalizedStudentId}" is already registered.` });
      }
      const initialPassword =
        parsed.data.initialPassword || crypto.randomBytes(18).toString('base64url');
      const passwordHash = await bcrypt.hash(initialPassword, 10);
      const [newUser] = await db
        .insert(users)
        .values({
          uid: `local-${crypto.randomUUID()}`,
          institutionalId: normalizedStudentId,
          email,
          passwordHash,
          fullName: parsed.data.fullName.trim(),
          role: 'STUDENT',
          departmentId: parsed.data.departmentId,
          emailVerified: true,
        })
        .returning();

      const [newStudent] = await db
        .insert(students)
        .values({
          userId: newUser.id,
          studentNumber: normalizedStudentId,
          academicYear: parsed.data.academicYear.trim(),
          program: parsed.data.program.trim(),
          gpa: parsed.data.gpa,
        })
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'STUDENT_REGISTERED',
        entityType: 'student',
        entityId: newStudent.id,
        newValue: `${newUser.fullName} (${newStudent.studentNumber})`,
      });

      return res.status(201).json({ student: { ...newStudent, fullName: newUser.fullName, email: newUser.email } });
    } catch (error) {
      console.error('Student creation failed:', error);
      return res.status(500).json({ error: 'Unable to create student record.' });
    }
  }
);

// SRS FR-81, FR-84, FR-85: Activate/deactivate student account & toggle final-year eligibility
const updateStudentStatusSchema = z.object({
  accountStatus: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  isFinalYearEligible: z.boolean().optional(),
  academicStatus: z.enum(['ELIGIBLE', 'INELIGIBLE', 'DEFERRED', 'GRADUATED']).optional(),
});

academicRoutes.patch(
  '/students/:id/status',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }
    const parsed = updateStudentStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student status update.' });
    }
    try {
      const rows = await db
        .select({
          studentId: students.id,
          userId: students.userId,
          fullName: users.fullName,
          departmentId: users.departmentId,
          accountStatus: users.accountStatus,
          isFinalYearEligible: students.isFinalYearEligible,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(students.id, studentId))
        .limit(1);
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Student not found.' });
      }
      const target = rows[0];
      const headScope = getHeadDepartmentScope(req.authUser);
      if (headScope && target.departmentId !== headScope) {
        return res.status(403).json({
          error: 'FR-87: You can only manage students in your assigned department.',
        });
      }

      if (parsed.data.accountStatus) {
        await db
          .update(users)
          .set({
            accountStatus: parsed.data.accountStatus,
            isActive: parsed.data.accountStatus === 'ACTIVE',
          })
          .where(eq(users.id, target.userId));
      }
      if (
        parsed.data.isFinalYearEligible !== undefined ||
        parsed.data.academicStatus !== undefined
      ) {
        await db
          .update(students)
          .set({
            ...(parsed.data.isFinalYearEligible !== undefined
              ? { isFinalYearEligible: parsed.data.isFinalYearEligible }
              : {}),
            ...(parsed.data.academicStatus !== undefined
              ? { academicStatus: parsed.data.academicStatus }
              : {}),
          })
          .where(eq(students.id, studentId));
      }

      await recordAuditLog({
        actor: req.authUser,
        action: 'STUDENT_STATUS_UPDATED',
        entityType: 'student',
        entityId: studentId,
        previousValue: `status=${target.accountStatus}, eligible=${target.isFinalYearEligible}`,
        newValue: `status=${parsed.data.accountStatus ?? target.accountStatus}, eligible=${parsed.data.isFinalYearEligible ?? target.isFinalYearEligible}`,
      });

      return res.json({ ok: true, studentId });
    } catch (error) {
      console.error('Student status update failed:', error);
      return res.status(500).json({ error: 'Unable to update student status.' });
    }
  }
);

// SRS FR-78, FR-82, FR-83: Batch import students (JSON array parsed from CSV or payload)
const importStudentsSchema = z.object({
  departmentId: z.number().int().positive().optional(),
  academicYear: z.string().min(4).max(20).default('2026-2027'),
  students: z
    .array(
      z.object({
        fullName: z.string().trim().min(2).max(120),
        email: z.string().trim().min(5).max(160),
        studentNumber: z.string().trim().min(3).max(40),
        program: z.string().trim().min(2).max(120).optional(),
        gpa: z.coerce.number().min(0).max(4).default(3.0),
        isFinalYearEligible: z.boolean().optional(),
      })
    )
    .min(1)
    .max(200),
});

academicRoutes.post(
  '/students/import',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = importStudentsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid import payload.' });
    }
    const targetDeptId = getHeadDepartmentScope(req.authUser) ?? parsed.data.departmentId;
    if (!targetDeptId) {
      return res.status(400).json({ error: 'Department ID is required for bulk student import.' });
    }
    try {
      const [dept] = await db.select().from(departments).where(eq(departments.id, targetDeptId)).limit(1);
      if (!dept) {
        return res.status(404).json({ error: 'Target department not found.' });
      }

      const existingUsers = await db.select({ email: users.email }).from(users);
      const existingEmailSet = new Set(existingUsers.map((u) => u.email.toLowerCase()));
      const existingNums = await db.select({ num: students.studentNumber }).from(students);
      const existingNumSet = new Set(existingNums.map((s) => s.num.toUpperCase()));

      const imported = [];
      const skipped = [];

      for (const row of parsed.data.students) {
        const emailCheck = validateDbuInstitutionalEmail(row.email);
        const idCheck = validateDbuActorId(row.studentNumber);
        const studentNum = idCheck.normalizedId;
        if (!emailCheck.valid) {
          skipped.push({ studentNumber: studentNum, email: row.email, reason: emailCheck.reason });
          continue;
        }
        if (!idCheck.valid) {
          skipped.push({ studentNumber: studentNum, email: emailCheck.normalizedEmail, reason: idCheck.reason });
          continue;
        }
        if (existingEmailSet.has(emailCheck.normalizedEmail)) {
          skipped.push({ studentNumber: studentNum, email: emailCheck.normalizedEmail, reason: 'Duplicate email' });
          continue;
        }
        if (existingNumSet.has(studentNum)) {
          skipped.push({ studentNumber: studentNum, email: emailCheck.normalizedEmail, reason: 'Duplicate student ID' });
          continue;
        }

        const tempPass = crypto.randomBytes(16).toString('base64url');
        const passwordHash = await bcrypt.hash(tempPass, 10);
        const [newUser] = await db
          .insert(users)
          .values({
            uid: `imp-${crypto.randomUUID()}`,
            institutionalId: studentNum,
            email: emailCheck.normalizedEmail,
            passwordHash,
            fullName: row.fullName.trim(),
            role: 'STUDENT',
            departmentId: targetDeptId,
            emailVerified: true,
            isActive: true,
            accountStatus: 'ACTIVE',
          })
          .returning();

        const [newStudent] = await db
          .insert(students)
          .values({
            userId: newUser.id,
            studentNumber: studentNum,
            academicYear: parsed.data.academicYear,
            program: row.program?.trim() || `B.Sc. ${dept.name}`,
            gpa: row.gpa,
            academicStatus: row.isFinalYearEligible === false ? 'INELIGIBLE' : 'ELIGIBLE',
            isFinalYearEligible: row.isFinalYearEligible !== false,
          })
          .returning();

        existingEmailSet.add(emailCheck.normalizedEmail);
        existingNumSet.add(studentNum);
        imported.push({ id: newStudent.id, studentNumber: studentNum, email: newUser.email, fullName: newUser.fullName });
      }

      await recordAuditLog({
        actor: req.authUser,
        action: 'STUDENTS_BULK_IMPORTED',
        entityType: 'department',
        entityId: targetDeptId,
        newValue: `Imported ${imported.length} student(s), skipped ${skipped.length}`,
      });

      return res.status(201).json({
        importedCount: imported.length,
        skippedCount: skipped.length,
        imported,
        skipped,
      });
    } catch (error) {
      console.error('Student bulk import failed:', error);
      return res.status(500).json({ error: 'Unable to complete student bulk import.' });
    }
  }
);

// ======================== TEAMS (BR-01: 3-4 STUDENTS) ========================
academicRoutes.get('/teams', requireAuth, async (req, res) => {
  try {
    const u = req.authUser;
    const accessibleProjectIds = await getAccessibleProjectIds(u);

    const allTeams = await db.select().from(projectTeams).orderBy(desc(projectTeams.createdAt));
    const allDepts = await db.select().from(departments);
    const deptMap = new Map(allDepts.map((d) => [d.id, d]));

    const allProjects = await db.select().from(projects);
    const projByTeam = new Map(allProjects.map((p) => [p.teamId, p]));

    const activeAdvRows = await db
      .select({
        projectId: advisorAssignments.projectId,
        advisorId: advisors.id,
        fullName: users.fullName,
        email: users.email,
        staffNumber: advisors.staffNumber,
        avatarUrl: users.avatarUrl,
      })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .innerJoin(users, eq(advisors.userId, users.id))
      .where(eq(advisorAssignments.isActive, true));
    const advisorByProject = new Map(activeAdvRows.map((a) => [a.projectId, a]));

    const allMembers = await db
      .select({
        teamId: teamMembers.teamId,
        studentId: teamMembers.studentId,
        roleInTeam: teamMembers.roleInTeam,
        studentNumber: students.studentNumber,
        program: students.program,
        gpa: students.gpa,
        fullName: users.fullName,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(teamMembers)
      .innerJoin(students, eq(teamMembers.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id));

    const membersByTeam = new Map();
    for (const m of allMembers) {
      const list = membersByTeam.get(m.teamId) ?? [];
      list.push(m);
      membersByTeam.set(m.teamId, list);
    }

    let visibleTeams = allTeams;
    const headDeptScope = getHeadDepartmentScope(u);
    if (u.role === 'STUDENT') {
      const myMember = allMembers.find((m) => m.studentId === u.studentId);
      visibleTeams = myMember ? allTeams.filter((t) => t.id === myMember.teamId) : [];
    } else if (u.role === 'DEPARTMENT_HEAD' && headDeptScope) {
      visibleTeams = allTeams.filter((t) => t.departmentId === headDeptScope);
    } else if (accessibleProjectIds !== null) {
      const allowedTeamIds = new Set(
        allProjects.filter((p) => accessibleProjectIds.includes(p.id)).map((p) => p.teamId)
      );
      visibleTeams = allTeams.filter((t) => allowedTeamIds.has(t.id));
    }

    const dto = visibleTeams.map((t) => {
      const dept = deptMap.get(t.departmentId);
      const proj = projByTeam.get(t.id);
      const members = membersByTeam.get(t.id) ?? [];
      return {
        ...t,
        departmentName: dept?.name ?? 'Unknown',
        departmentCode: dept?.code ?? '—',
        memberCount: members.length,
        members,
        project: proj
          ? {
              id: proj.id,
              projectCode: proj.projectCode,
              title: proj.title,
              status: proj.status,
              progressPercentage: proj.progressPercentage,
              advisor: advisorByProject.get(proj.id) ?? null,
            }
          : null,
      };
    });

    return res.json({ teams: dto });
  } catch (error) {
    console.error('Teams query failed:', error);
    return res.status(500).json({ error: 'Unable to load project teams.' });
  }
});

const createTeamSchema = z.object({
  name: z.string().min(2).max(80),
  academicYear: z.string().min(4).max(20),
  departmentId: z.number().int().positive(),
  studentIds: z.array(z.number().int().positive()),
  initialProjectTitle: z.string().min(5).max(180).optional(),
  initialProjectDomain: z.string().min(2).max(100).optional(),
  initialProjectAbstract: z.string().min(10).max(1200).optional(),
});

// Joinable open teams for unassigned students (teams with < 4 members per BR-01)
academicRoutes.get(
  '/teams/joinable',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    try {
      const u = req.authUser;
      const allTeams = await db.select().from(projectTeams).orderBy(desc(projectTeams.createdAt));
      const allDepts = await db.select().from(departments);
      const deptMap = new Map(allDepts.map((d) => [d.id, d]));
      const allProjects = await db.select().from(projects);
      const projByTeam = new Map(allProjects.map((p) => [p.teamId, p]));

      const allMembers = await db
        .select({
          teamId: teamMembers.teamId,
          studentId: teamMembers.studentId,
          roleInTeam: teamMembers.roleInTeam,
          fullName: users.fullName,
          avatarUrl: users.avatarUrl,
        })
        .from(teamMembers)
        .innerJoin(students, eq(teamMembers.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id));

      const membersByTeam = new Map();
      for (const m of allMembers) {
        const list = membersByTeam.get(m.teamId) ?? [];
        list.push(m);
        membersByTeam.set(m.teamId, list);
      }

      const joinable = allTeams
        .filter((t) => {
          if (u.departmentId && t.departmentId !== u.departmentId) return false;
          const members = membersByTeam.get(t.id) ?? [];
          const alreadyMember = members.some((m) => m.studentId === u.studentId);
          return !alreadyMember && members.length >= 1 && members.length < 4;
        })
        .map((t) => {
          const dept = deptMap.get(t.departmentId);
          const proj = projByTeam.get(t.id);
          const members = membersByTeam.get(t.id) ?? [];
          return {
            id: t.id,
            teamCode: t.teamCode,
            name: t.name,
            academicYear: t.academicYear,
            departmentId: t.departmentId,
            departmentName: dept?.name ?? 'School of Computing',
            departmentCode: dept?.code ?? '—',
            memberCount: members.length,
            members: members.map((m) => ({ fullName: m.fullName, roleInTeam: m.roleInTeam })),
            projectTitle: proj?.title ?? null,
          };
        });

      return res.json({ teams: joinable });
    } catch (error) {
      console.error('Joinable teams query failed:', error);
      return res.status(500).json({ error: 'Unable to load joinable teams.' });
    }
  }
);

academicRoutes.post(
  '/teams',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'STUDENT'),
  async (req, res) => {
    const parsed = createTeamSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team input.' });
    }

    const u = req.authUser;
    let requestedIds = [...parsed.data.studentIds];

    if (u.role === 'STUDENT') {
      if (!u.studentId) {
        return res.status(400).json({ error: 'Student profile not found for your account.' });
      }
      if (!requestedIds.includes(u.studentId)) {
        requestedIds = [u.studentId, ...requestedIds];
      }
    }

    // BR-01 enforcement (3–4 students)
    const sizeCheck = validateTeamSize(requestedIds);
    if (!sizeCheck.valid) {
      return res.status(400).json({ error: sizeCheck.reason });
    }

    try {
      // SRS FR-92: Enforce team formation deadline for students
      const deptRowsForCheck = await db
        .select()
        .from(departments)
        .where(eq(departments.id, parsed.data.departmentId))
        .limit(1);
      if (deptRowsForCheck.length === 0) {
        return res.status(404).json({ error: 'Department not found.' });
      }
      const targetDept = deptRowsForCheck[0];
      if (u.role === 'STUDENT' && isFormationDeadlinePassed(targetDept.formationDeadline)) {
        return res.status(403).json({
          error: `FR-92: The team formation deadline for ${targetDept.name} (${targetDept.formationDeadline}) has passed.`,
        });
      }

      // SRS FR-90 & FR-81/85: Enforce same department & final-year eligibility
      const studentCheckRows = await db
        .select({
          id: students.id,
          departmentId: users.departmentId,
          fullName: users.fullName,
          accountStatus: users.accountStatus,
          isFinalYearEligible: students.isFinalYearEligible,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(inArray(students.id, requestedIds));

      if (studentCheckRows.length !== requestedIds.length) {
        return res.status(404).json({ error: 'One or more selected students were not found.' });
      }
      for (const s of studentCheckRows) {
        if (s.accountStatus === 'INACTIVE' || s.isFinalYearEligible === false) {
          return res.status(400).json({
            error: `FR-81/85: ${s.fullName} is currently inactive or not eligible for final-year projects.`,
          });
        }
        if (s.departmentId && s.departmentId !== parsed.data.departmentId) {
          return res.status(400).json({
            error: `FR-90 violation: All members of a project team must belong to ${targetDept.name}. ${s.fullName} belongs to another department.`,
          });
        }
      }

      // Check none of the students already belong to another team
      const alreadyAssigned = await db
        .select({ studentId: teamMembers.studentId })
        .from(teamMembers)
        .where(inArray(teamMembers.studentId, requestedIds));

      if (alreadyAssigned.length > 0) {
        return res.status(409).json({
          error: 'One or more selected students are already assigned to another final-year project team.',
        });
      }

      const existingTeams = await db.select({ id: projectTeams.id, teamCode: projectTeams.teamCode }).from(projectTeams);
      let nextSeq = existingTeams.length + 1;
      const existingCodes = new Set(existingTeams.map((t) => t.teamCode));
      while (existingCodes.has(`FY-2026-${String(nextSeq).padStart(2, '0')}`)) {
        nextSeq++;
      }
      const teamCode = `FY-2026-${String(nextSeq).padStart(2, '0')}`;

      const [createdTeam] = await db
        .insert(projectTeams)
        .values({
          teamCode,
          name: parsed.data.name.trim(),
          academicYear: parsed.data.academicYear.trim(),
          departmentId: parsed.data.departmentId,
          status: u.role === 'DEPARTMENT_HEAD' ? 'APPROVED' : 'FORMING',
          ...(u.role === 'DEPARTMENT_HEAD'
            ? { approvedByUserId: u.id, approvedAt: new Date() }
            : {}),
        })
        .returning();

      await db.insert(teamMembers).values(
        requestedIds.map((studentId, index) => ({
          teamId: createdTeam.id,
          studentId,
          roleInTeam: index === 0 ? 'Team Lead' : 'Member',
        }))
      );

      // Automatically initialize the team's Undergraduate Final-Year Project record (BR-02)
      const existingProjects = await db.select({ id: projects.id, projectCode: projects.projectCode }).from(projects);
      let nextProjSeq = existingProjects.length + 1;
      const existingProjCodes = new Set(existingProjects.map((p) => p.projectCode));
      while (existingProjCodes.has(`FYP-2026-${String(nextProjSeq).padStart(3, '0')}`)) {
        nextProjSeq++;
      }
      const projNum = String(nextProjSeq).padStart(3, '0');
      const deptRows = await db
        .select({ name: departments.name })
        .from(departments)
        .where(eq(departments.id, parsed.data.departmentId))
        .limit(1);
      const deptProgram = deptRows[0]?.name
        ? `B.Sc. ${deptRows[0].name}`
        : 'B.Sc. Computer Science';

      const [createdProject] = await db
        .insert(projects)
        .values({
          projectCode: `FYP-2026-${projNum}`,
          teamId: createdTeam.id,
          departmentId: parsed.data.departmentId,
          academicYear: parsed.data.academicYear.trim(),
          semester: 'Semester 1',
          program: deptProgram,
          keywords: parsed.data.initialProjectDomain?.trim() || deptRows[0]?.name || 'Final-Year Project',
          title:
            parsed.data.initialProjectTitle?.trim() ||
            `${parsed.data.name.trim()} — Pending Proposal Title`,
          abstract:
            parsed.data.initialProjectAbstract?.trim() ||
            'Project team formed; awaiting formal proposal submission.',
          domain: parsed.data.initialProjectDomain?.trim() || 'Undergraduate Final-Year Project',
          status: 'TEAM_FORMATION',
          progressPercentage: 5,
        })
        .returning();

      await ensureDefaultMilestonesForProject(createdProject.id);
      await recalculateProjectHealth({ projectIds: [createdProject.id], emitNotifications: false });

      const studentUsers = await db
        .select({ userId: students.userId })
        .from(students)
        .where(inArray(students.id, requestedIds));

      await notifyUsers({
        userIds: studentUsers.map((s) => s.userId),
        title: 'Project Team Formed',
        message: `You are now part of ${createdTeam.name} (${createdTeam.teamCode}). You may submit your project proposal.`,
        category: 'TEAM_FORMED',
        relatedEntityType: 'team',
        relatedEntityId: createdTeam.id,
      });

      if (u.role === 'STUDENT') {
        const heads = await db.select({ id: users.id }).from(users).where(eq(users.role, 'DEPARTMENT_HEAD'));
        await notifyUsers({
          userIds: heads.map((h) => h.id),
          title: 'New Student Team Registered',
          message: `${u.fullName} formed team ${createdTeam.name} (${createdTeam.teamCode}) with ${requestedIds.length} students. Ready for advisor assignment.`,
          category: 'TEAM_FORMED',
          relatedEntityType: 'team',
          relatedEntityId: createdTeam.id,
        });
      }

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_CREATED',
        entityType: 'team',
        entityId: createdTeam.id,
        newValue: `${createdTeam.teamCode} (${requestedIds.length} students)`,
      });

      return res.status(201).json({ team: createdTeam, project: createdProject });
    } catch (error) {
      console.error('Team creation failed:', error);
      return res.status(500).json({ error: 'Unable to create project team.' });
    }
  }
);

// Student self-join an existing open team (< 4 members per BR-01)
academicRoutes.post(
  '/teams/:id/join',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const teamId = Number(req.params.id);
    if (!Number.isInteger(teamId) || teamId <= 0) {
      return res.status(400).json({ error: 'Invalid team ID.' });
    }
    const u = req.authUser;
    if (!u.studentId) {
      return res.status(400).json({ error: 'Student profile not found for your account.' });
    }

    try {
      const existingMembership = await db
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.studentId, u.studentId))
        .limit(1);
      if (existingMembership.length > 0) {
        return res.status(409).json({ error: 'You already belong to a final-year project team.' });
      }

      const targetTeamRows = await db
        .select()
        .from(projectTeams)
        .where(eq(projectTeams.id, teamId))
        .limit(1);
      if (targetTeamRows.length === 0) {
        return res.status(404).json({ error: 'Project team not found.' });
      }
      const targetTeam = targetTeamRows[0];

      const currentMembers = await db
        .select({
          studentId: teamMembers.studentId,
          userId: students.userId,
        })
        .from(teamMembers)
        .innerJoin(students, eq(teamMembers.studentId, students.id))
        .where(eq(teamMembers.teamId, teamId));

      if (currentMembers.length >= 4) {
        return res.status(409).json({
          error: 'BR-01 violation: This team already has the maximum of 4 undergraduate students.',
        });
      }

      // SRS FR-90: Same department required to join team
      if (u.departmentId && targetTeam.departmentId !== u.departmentId) {
        return res.status(400).json({
          error: 'FR-90 violation: You can only join a project team in your own department.',
        });
      }

      // SRS FR-92: Enforce team formation deadline
      const [teamDept] = await db
        .select({ formationDeadline: departments.formationDeadline, name: departments.name })
        .from(departments)
        .where(eq(departments.id, targetTeam.departmentId))
        .limit(1);
      if (teamDept && isFormationDeadlinePassed(teamDept.formationDeadline)) {
        return res.status(403).json({
          error: `FR-92: The team formation deadline for ${teamDept.name} (${teamDept.formationDeadline}) has passed.`,
        });
      }

      const [callerStu] = await db
        .select({ isFinalYearEligible: students.isFinalYearEligible })
        .from(students)
        .where(eq(students.id, u.studentId))
        .limit(1);
      if (callerStu && callerStu.isFinalYearEligible === false) {
        return res.status(403).json({
          error: 'FR-81/85: Your account is not currently marked eligible for final-year project teams.',
        });
      }

      await db.insert(teamMembers).values({
        teamId,
        studentId: u.studentId,
        roleInTeam: 'Member',
      });

      const teamProjRows = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.teamId, teamId))
        .limit(1);

      await notifyUsers({
        userIds: currentMembers.map((m) => m.userId),
        title: 'Teammate Joined Project Team',
        message: `${u.fullName} joined ${targetTeam.name} (${targetTeam.teamCode}). Team size is now ${currentMembers.length + 1}/4.`,
        category: 'TEAM_FORMED',
        relatedEntityType: 'team',
        relatedEntityId: teamId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_MEMBER_JOINED',
        entityType: 'team',
        entityId: teamId,
        newValue: `${u.fullName} joined ${targetTeam.teamCode} (${currentMembers.length + 1}/4)`,
      });

      return res.status(200).json({
        team: targetTeam,
        projectId: teamProjRows[0]?.id ?? null,
        memberCount: currentMembers.length + 1,
      });
    } catch (error) {
      console.error('Joining team failed:', error);
      return res.status(500).json({ error: 'Unable to join project team.' });
    }
  }
);

const transferLeadershipSchema = z.object({
  newLeaderStudentId: z.number().int().positive(),
  reason: z.string().max(300).optional(),
});

// Team Lead transfers leadership to another member of the same team
academicRoutes.post(
  '/teams/:id/transfer-leadership',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const teamId = Number(req.params.id);
    if (!Number.isInteger(teamId) || teamId <= 0) {
      return res.status(400).json({ error: 'Invalid team ID.' });
    }
    const parsed = transferLeadershipSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please select a valid teammate.',
      });
    }

    const u = req.authUser;
    if (!u.studentId) {
      return res.status(400).json({ error: 'Student profile not found for your account.' });
    }

    const { newLeaderStudentId } = parsed.data;
    const reason = parsed.data.reason?.trim() || '';

    try {
      const targetTeamRows = await db
        .select()
        .from(projectTeams)
        .where(eq(projectTeams.id, teamId))
        .limit(1);
      if (targetTeamRows.length === 0) {
        return res.status(404).json({ error: 'Project team not found.' });
      }
      const targetTeam = targetTeamRows[0];

      const members = await db
        .select({
          studentId: teamMembers.studentId,
          roleInTeam: teamMembers.roleInTeam,
          userId: students.userId,
          fullName: users.fullName,
        })
        .from(teamMembers)
        .innerJoin(students, eq(teamMembers.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(teamMembers.teamId, teamId));

      const callerMember = members.find((m) => m.studentId === u.studentId);
      if (!callerMember) {
        return res.status(403).json({ error: 'You do not belong to this project team.' });
      }
      if (callerMember.roleInTeam !== 'Team Lead') {
        return res.status(403).json({
          error: 'Only the current Team Lead can transfer team leadership.',
        });
      }
      if (newLeaderStudentId === u.studentId) {
        return res.status(400).json({ error: 'You are already the Team Lead of this team.' });
      }

      const nextLeader = members.find((m) => m.studentId === newLeaderStudentId);
      if (!nextLeader) {
        return res.status(404).json({
          error: 'Selected student is not a member of this project team.',
        });
      }

      await db.transaction(async (tx) => {
        await tx
          .update(teamMembers)
          .set({ roleInTeam: 'Member' })
          .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.studentId, u.studentId)));
        await tx
          .update(teamMembers)
          .set({ roleInTeam: 'Team Lead' })
          .where(
            and(eq(teamMembers.teamId, teamId), eq(teamMembers.studentId, newLeaderStudentId))
          );
      });

      const projRows = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.teamId, teamId))
        .limit(1);
      const projId = projRows[0]?.id ?? null;

      const advRows = projId
        ? await db
            .select({ userId: advisors.userId })
            .from(advisorAssignments)
            .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
            .where(and(eq(advisorAssignments.projectId, projId), eq(advisorAssignments.isActive, true)))
        : [];
      const headUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'DEPARTMENT_HEAD'));

      await notifyUsers({
        userIds: [
          ...new Set([
            ...members.map((m) => m.userId),
            ...advRows.map((a) => a.userId),
            ...headUsers.map((h) => h.id),
          ]),
        ],
        title: 'Team Leadership Transferred',
        message: `${callerMember.fullName} transferred Team Lead role for ${targetTeam.name} (${targetTeam.teamCode}) to ${nextLeader.fullName}.${reason ? ` Reason: ${reason}` : ''}`,
        category: 'TEAM_LEADERSHIP_TRANSFERRED',
        relatedEntityType: 'team',
        relatedEntityId: teamId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_LEADERSHIP_TRANSFERRED',
        entityType: 'team',
        entityId: teamId,
        previousValue: `${callerMember.fullName} (student #${callerMember.studentId})`,
        newValue: `${nextLeader.fullName} (student #${nextLeader.studentId})${reason ? ` — ${reason}` : ''}`,
      });

      return res.json({
        message: `Leadership transferred to ${nextLeader.fullName}.`,
        teamId,
        previousLeaderStudentId: callerMember.studentId,
        newLeaderStudentId: nextLeader.studentId,
        newLeaderName: nextLeader.fullName,
      });
    } catch (error) {
      console.error('Leadership transfer failed:', error);
      return res.status(500).json({ error: 'Unable to transfer team leadership.' });
    }
  }
);

// SRS FR-93 / UC-20: Team Lead submits a 3–4 student team for Department Head approval
academicRoutes.post(
  '/teams/:id/submit-approval',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const teamId = Number(req.params.id);
    if (!Number.isInteger(teamId) || teamId <= 0) {
      return res.status(400).json({ error: 'Invalid team ID.' });
    }
    const u = req.authUser;
    if (!u.studentId) {
      return res.status(400).json({ error: 'Student profile not found.' });
    }
    try {
      const [team] = await db.select().from(projectTeams).where(eq(projectTeams.id, teamId)).limit(1);
      if (!team) return res.status(404).json({ error: 'Project team not found.' });

      const members = await db.select().from(teamMembers).where(eq(teamMembers.teamId, teamId));
      const caller = members.find((m) => m.studentId === u.studentId);
      if (!caller || caller.roleInTeam !== 'Team Lead') {
        return res.status(403).json({ error: 'Only the Team Lead can submit the team for approval.' });
      }
      if (members.length < 3 || members.length > 4) {
        return res.status(400).json({
          error: `BR-01 violation: Teams must contain 3 to 4 students before submitting for approval (current: ${members.length}).`,
        });
      }
      if (team.status === 'APPROVED') {
        return res.status(409).json({ error: 'This team has already been approved.' });
      }

      const [updated] = await db
        .update(projectTeams)
        .set({ status: 'PENDING_APPROVAL', approvalComments: null })
        .where(eq(projectTeams.id, teamId))
        .returning();

      const heads = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'DEPARTMENT_HEAD'));
      await notifyUsers({
        userIds: heads.map((h) => h.id),
        title: 'Team Submitted for Approval',
        message: `${team.name} (${team.teamCode}) was submitted by ${u.fullName} for Department Head approval (${members.length} members).`,
        category: 'TEAM_FORMED',
        relatedEntityType: 'team',
        relatedEntityId: teamId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_SUBMITTED_FOR_APPROVAL',
        entityType: 'team',
        entityId: teamId,
        previousValue: team.status,
        newValue: 'PENDING_APPROVAL',
      });

      return res.json({ team: updated });
    } catch (error) {
      console.error('Submit team approval failed:', error);
      return res.status(500).json({ error: 'Unable to submit team for approval.' });
    }
  }
);

const teamApprovalDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().max(1000).optional(),
});

// SRS FR-93 / UC-20: Department Head approves or rejects a submitted team
academicRoutes.post(
  '/teams/:id/approval',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const teamId = Number(req.params.id);
    if (!Number.isInteger(teamId) || teamId <= 0) {
      return res.status(400).json({ error: 'Invalid team ID.' });
    }
    const parsed = teamApprovalDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Decision status must be APPROVED or REJECTED.' });
    }
    try {
      const [team] = await db.select().from(projectTeams).where(eq(projectTeams.id, teamId)).limit(1);
      if (!team) return res.status(404).json({ error: 'Project team not found.' });

      const headScope = getHeadDepartmentScope(req.authUser);
      if (headScope && team.departmentId !== headScope) {
        return res.status(403).json({
          error: 'FR-87: You can only approve or reject teams in your assigned department.',
        });
      }

      const [updated] = await db
        .update(projectTeams)
        .set({
          status: parsed.data.status,
          approvalComments: parsed.data.comments?.trim() || null,
          approvedByUserId: req.authUser.id,
          approvedAt: new Date(),
        })
        .where(eq(projectTeams.id, teamId))
        .returning();

      const memberUsers = await db
        .select({ userId: students.userId })
        .from(teamMembers)
        .innerJoin(students, eq(teamMembers.studentId, students.id))
        .where(eq(teamMembers.teamId, teamId));

      await notifyUsers({
        userIds: memberUsers.map((m) => m.userId),
        title:
          parsed.data.status === 'APPROVED'
            ? 'Project Team Approved'
            : 'Project Team Rejected — Action Required',
        message: `Team ${team.name} (${team.teamCode}) was ${parsed.data.status.toLowerCase()} by ${req.authUser.fullName}.${parsed.data.comments ? ` Note: ${parsed.data.comments}` : ''}`,
        category: 'TEAM_FORMED',
        relatedEntityType: 'team',
        relatedEntityId: teamId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: parsed.data.status === 'APPROVED' ? 'TEAM_APPROVED' : 'TEAM_REJECTED',
        entityType: 'team',
        entityId: teamId,
        previousValue: team.status,
        newValue: `${parsed.data.status}${parsed.data.comments ? ` — ${parsed.data.comments}` : ''}`,
      });

      return res.json({ team: updated });
    } catch (error) {
      console.error('Team approval decision failed:', error);
      return res.status(500).json({ error: 'Unable to record team approval decision.' });
    }
  }
);

// ======================== TEAM INVITATIONS (APPROVE / DECLINE) ========================
academicRoutes.get(
  '/team-invitations',
  requireAuth,
  requireRole('STUDENT', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    try {
      const u = req.authUser;
      const allInvites = await db
        .select()
        .from(teamInvitations)
        .orderBy(desc(teamInvitations.createdAt));

      const allTeams = await db.select().from(projectTeams);
      const teamMap = new Map(allTeams.map((t) => [t.id, t]));
      const allDepts = await db.select().from(departments);
      const deptMap = new Map(allDepts.map((d) => [d.id, d]));
      const allProjects = await db.select().from(projects);
      const projByTeam = new Map(allProjects.map((p) => [p.teamId, p]));

      const allMembers = await db
        .select({ teamId: teamMembers.teamId, studentId: teamMembers.studentId })
        .from(teamMembers);
      const countByTeam = new Map();
      let myTeamId = null;
      for (const m of allMembers) {
        countByTeam.set(m.teamId, (countByTeam.get(m.teamId) ?? 0) + 1);
        if (u.studentId && m.studentId === u.studentId) myTeamId = m.teamId;
      }

      const stuRows = await db
        .select({
          studentId: students.id,
          studentNumber: students.studentNumber,
          fullName: users.fullName,
          email: users.email,
          avatarUrl: users.avatarUrl,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id));
      const stuMap = new Map(stuRows.map((s) => [s.studentId, s]));

      const userRows = await db
        .select({ id: users.id, fullName: users.fullName, avatarUrl: users.avatarUrl })
        .from(users);
      const userMap = new Map(userRows.map((x) => [x.id, x]));

      const hydrate = (inv) => {
        const team = teamMap.get(inv.teamId);
        const dept = team ? deptMap.get(team.departmentId) : null;
        const proj = team ? projByTeam.get(team.id) : null;
        const invitedStu = stuMap.get(inv.invitedStudentId);
        const inviter = userMap.get(inv.invitedByUserId);
        return {
          ...inv,
          teamCode: team?.teamCode ?? '—',
          teamName: team?.name ?? 'Unknown Team',
          departmentName: dept?.name ?? 'School of Computing',
          departmentCode: dept?.code ?? '—',
          memberCount: countByTeam.get(inv.teamId) ?? 0,
          projectTitle: proj?.title ?? null,
          invitedStudentName: invitedStu?.fullName ?? 'Student',
          invitedStudentNumber: invitedStu?.studentNumber ?? '—',
          invitedStudentEmail: invitedStu?.email ?? '',
          invitedStudentAvatarUrl: invitedStu?.avatarUrl ?? null,
          invitedByName: inviter?.fullName ?? 'Team Lead',
        };
      };

      if (u.role === 'DEPARTMENT_HEAD') {
        return res.json({ incoming: [], outgoing: [], invitations: allInvites.map(hydrate) });
      }

      const incoming = u.studentId
        ? allInvites.filter((i) => i.invitedStudentId === u.studentId).map(hydrate)
        : [];
      const outgoing = myTeamId
        ? allInvites.filter((i) => i.teamId === myTeamId).map(hydrate)
        : [];

      return res.json({ incoming, outgoing });
    } catch (error) {
      console.error('Team invitations query failed:', error);
      return res.status(500).json({ error: 'Unable to load team invitations.' });
    }
  }
);

const createTeamInviteSchema = z.object({
  studentId: z.number().int().positive(),
  message: z.string().max(300).optional(),
});

academicRoutes.post(
  '/teams/:id/invitations',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const teamId = Number(req.params.id);
    if (!Number.isInteger(teamId) || teamId <= 0) {
      return res.status(400).json({ error: 'Invalid team ID.' });
    }
    const parsed = createTeamInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please select a valid student to invite.',
      });
    }

    const u = req.authUser;
    if (!u.studentId) {
      return res.status(400).json({ error: 'Student profile not found for your account.' });
    }

    try {
      const targetTeamRows = await db
        .select()
        .from(projectTeams)
        .where(eq(projectTeams.id, teamId))
        .limit(1);
      if (targetTeamRows.length === 0) {
        return res.status(404).json({ error: 'Project team not found.' });
      }
      const targetTeam = targetTeamRows[0];

      // SRS FR-92: Enforce team formation deadline before sending invites
      const [teamDept] = await db
        .select({ formationDeadline: departments.formationDeadline, name: departments.name })
        .from(departments)
        .where(eq(departments.id, targetTeam.departmentId))
        .limit(1);
      if (teamDept && isFormationDeadlinePassed(teamDept.formationDeadline)) {
        return res.status(403).json({
          error: `FR-92: The team formation deadline for ${teamDept.name} (${teamDept.formationDeadline}) has passed.`,
        });
      }

      const members = await db
        .select({ studentId: teamMembers.studentId, roleInTeam: teamMembers.roleInTeam })
        .from(teamMembers)
        .where(eq(teamMembers.teamId, teamId));

      const callerMember = members.find((m) => m.studentId === u.studentId);
      if (!callerMember || callerMember.roleInTeam !== 'Team Lead') {
        return res.status(403).json({
          error: 'Only the current Team Lead can invite students to this team.',
        });
      }

      if (members.length >= 4) {
        return res.status(409).json({
          error: 'BR-01 violation: This team already has the maximum of 4 undergraduate students.',
        });
      }

      const targetStuRows = await db
        .select({
          id: students.id,
          userId: students.userId,
          fullName: users.fullName,
          departmentId: users.departmentId,
          accountStatus: users.accountStatus,
          isFinalYearEligible: students.isFinalYearEligible,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(students.id, parsed.data.studentId))
        .limit(1);
      if (targetStuRows.length === 0) {
        return res.status(404).json({ error: 'Invited student not found.' });
      }
      const targetStu = targetStuRows[0];

      if (targetStu.accountStatus === 'INACTIVE' || targetStu.isFinalYearEligible === false) {
        return res.status(400).json({
          error: 'FR-81/85: Invited student is currently inactive or not eligible for final-year projects.',
        });
      }
      if (targetStu.departmentId && targetStu.departmentId !== targetTeam.departmentId) {
        return res.status(400).json({
          error: 'FR-90 violation: You can only invite students from the same department.',
        });
      }

      const existingMembership = await db
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(eq(teamMembers.studentId, targetStu.id))
        .limit(1);
      if (existingMembership.length > 0) {
        return res.status(409).json({
          error: 'This student already belongs to a final-year project team.',
        });
      }

      const existingPending = await db
        .select({ id: teamInvitations.id })
        .from(teamInvitations)
        .where(
          and(
            eq(teamInvitations.teamId, teamId),
            eq(teamInvitations.invitedStudentId, targetStu.id),
            eq(teamInvitations.status, 'PENDING')
          )
        )
        .limit(1);
      if (existingPending.length > 0) {
        return res.status(409).json({
          error: 'A pending invitation has already been sent to this student.',
        });
      }

      const message = parsed.data.message?.trim() || null;
      const [created] = await db
        .insert(teamInvitations)
        .values({
          teamId,
          invitedStudentId: targetStu.id,
          invitedByUserId: u.id,
          message,
          status: 'PENDING',
        })
        .returning();

      await notifyUsers({
        userIds: [targetStu.userId],
        title: 'Team Invitation Received',
        message: `${u.fullName} invited you to join ${targetTeam.name} (${targetTeam.teamCode}). Approve or decline from My Team.`,
        category: 'TEAM_INVITATION',
        relatedEntityType: 'team',
        relatedEntityId: teamId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_INVITATION_SENT',
        entityType: 'team',
        entityId: teamId,
        newValue: `Invited ${targetStu.fullName} to ${targetTeam.teamCode}`,
      });

      return res.status(201).json({ invitation: created });
    } catch (error) {
      console.error('Sending team invitation failed:', error);
      return res.status(500).json({ error: 'Unable to send team invitation.' });
    }
  }
);

const respondTeamInviteSchema = z.object({
  decision: z.enum(['APPROVE', 'DECLINE']),
});

academicRoutes.post(
  '/team-invitations/:id/respond',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const inviteId = Number(req.params.id);
    if (!Number.isInteger(inviteId) || inviteId <= 0) {
      return res.status(400).json({ error: 'Invalid invitation ID.' });
    }
    const parsed = respondTeamInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Decision must be APPROVE or DECLINE.' });
    }

    const u = req.authUser;
    if (!u.studentId) {
      return res.status(400).json({ error: 'Student profile not found for your account.' });
    }

    try {
      const inviteRows = await db
        .select()
        .from(teamInvitations)
        .where(eq(teamInvitations.id, inviteId))
        .limit(1);
      if (inviteRows.length === 0) {
        return res.status(404).json({ error: 'Team invitation not found.' });
      }
      const invite = inviteRows[0];

      if (invite.invitedStudentId !== u.studentId) {
        return res.status(403).json({
          error: 'Only the invited student can approve or decline this invitation.',
        });
      }
      if (invite.status !== 'PENDING') {
        return res.status(409).json({
          error: `This invitation is already ${invite.status.toLowerCase()}.`,
        });
      }

      const teamRows = await db
        .select()
        .from(projectTeams)
        .where(eq(projectTeams.id, invite.teamId))
        .limit(1);
      const targetTeam = teamRows[0];
      if (!targetTeam) {
        return res.status(404).json({ error: 'Project team not found.' });
      }

      if (parsed.data.decision === 'APPROVE') {
        if (u.departmentId && targetTeam.departmentId !== u.departmentId) {
          return res.status(400).json({
            error: 'FR-90 violation: You cannot join a project team outside your department.',
          });
        }
        const [teamDept] = await db
          .select({ formationDeadline: departments.formationDeadline, name: departments.name })
          .from(departments)
          .where(eq(departments.id, targetTeam.departmentId))
          .limit(1);
        if (teamDept && isFormationDeadlinePassed(teamDept.formationDeadline)) {
          return res.status(403).json({
            error: `FR-92: The team formation deadline for ${teamDept.name} (${teamDept.formationDeadline}) has passed.`,
          });
        }
      }

      const currentMembers = await db
        .select({ studentId: teamMembers.studentId, userId: students.userId })
        .from(teamMembers)
        .innerJoin(students, eq(teamMembers.studentId, students.id))
        .where(eq(teamMembers.teamId, invite.teamId));

      if (parsed.data.decision === 'DECLINE') {
        const [updated] = await db
          .update(teamInvitations)
          .set({ status: 'DECLINED', respondedAt: new Date() })
          .where(eq(teamInvitations.id, inviteId))
          .returning();

        await notifyUsers({
          userIds: [invite.invitedByUserId],
          title: 'Team Invitation Declined',
          message: `${u.fullName} declined your invitation to join ${targetTeam.name} (${targetTeam.teamCode}).`,
          category: 'TEAM_INVITATION_DECLINED',
          relatedEntityType: 'team',
          relatedEntityId: invite.teamId,
        });

        await recordAuditLog({
          actor: req.authUser,
          action: 'TEAM_INVITATION_DECLINED',
          entityType: 'team',
          entityId: invite.teamId,
          previousValue: 'PENDING',
          newValue: `${u.fullName} declined ${targetTeam.teamCode}`,
        });

        return res.json({ invitation: updated, message: `Declined invitation to ${targetTeam.name}.` });
      }

      // APPROVE flow: atomic check & insert into team_members (BR-01)
      const outcome = await db.transaction(async (tx) => {
        const existingMembership = await tx
          .select({ id: teamMembers.id })
          .from(teamMembers)
          .where(eq(teamMembers.studentId, u.studentId))
          .limit(1);
        if (existingMembership.length > 0) {
          return { errorStatus: 409, error: 'You already belong to a final-year project team.' };
        }

        const txMembers = await tx
          .select({ studentId: teamMembers.studentId })
          .from(teamMembers)
          .where(eq(teamMembers.teamId, invite.teamId));
        if (txMembers.length >= 4) {
          await tx
            .update(teamInvitations)
            .set({ status: 'CANCELLED', respondedAt: new Date() })
            .where(eq(teamInvitations.id, inviteId));
          return {
            errorStatus: 409,
            error: 'BR-01 violation: This team already reached the maximum of 4 students.',
          };
        }

        await tx.insert(teamMembers).values({
          teamId: invite.teamId,
          studentId: u.studentId,
          roleInTeam: 'Member',
        });

        const [updatedInvite] = await tx
          .update(teamInvitations)
          .set({ status: 'APPROVED', respondedAt: new Date() })
          .where(eq(teamInvitations.id, inviteId))
          .returning();

        // Cancel any other pending invitations for this student
        await tx
          .update(teamInvitations)
          .set({ status: 'CANCELLED', respondedAt: new Date() })
          .where(
            and(
              eq(teamInvitations.invitedStudentId, u.studentId),
              eq(teamInvitations.status, 'PENDING'),
              ne(teamInvitations.id, inviteId)
            )
          );

        const newMemberCount = txMembers.length + 1;
        // If team is now full (4/4), cancel remaining pending outgoing invitations
        if (newMemberCount >= 4) {
          await tx
            .update(teamInvitations)
            .set({ status: 'CANCELLED', respondedAt: new Date() })
            .where(
              and(
                eq(teamInvitations.teamId, invite.teamId),
                eq(teamInvitations.status, 'PENDING')
              )
            );
        }

        return { invitation: updatedInvite, memberCount: newMemberCount };
      });

      if (outcome.error) {
        return res.status(outcome.errorStatus).json({ error: outcome.error });
      }

      await notifyUsers({
        userIds: [...new Set([...currentMembers.map((m) => m.userId), invite.invitedByUserId])],
        title: 'Team Invitation Approved',
        message: `${u.fullName} approved the invitation and joined ${targetTeam.name} (${targetTeam.teamCode}). Team size is now ${outcome.memberCount}/4.`,
        category: 'TEAM_FORMED',
        relatedEntityType: 'team',
        relatedEntityId: invite.teamId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_INVITATION_APPROVED',
        entityType: 'team',
        entityId: invite.teamId,
        previousValue: 'PENDING',
        newValue: `${u.fullName} joined ${targetTeam.teamCode} (${outcome.memberCount}/4)`,
      });

      return res.json({
        invitation: outcome.invitation,
        team: targetTeam,
        memberCount: outcome.memberCount,
        message: `You joined ${targetTeam.name}!`,
      });
    } catch (error) {
      console.error('Responding to team invitation failed:', error);
      return res.status(500).json({ error: 'Unable to respond to team invitation.' });
    }
  }
);

academicRoutes.delete(
  '/team-invitations/:id',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const inviteId = Number(req.params.id);
    if (!Number.isInteger(inviteId) || inviteId <= 0) {
      return res.status(400).json({ error: 'Invalid invitation ID.' });
    }
    const u = req.authUser;
    if (!u.studentId) {
      return res.status(400).json({ error: 'Student profile not found for your account.' });
    }

    try {
      const inviteRows = await db
        .select()
        .from(teamInvitations)
        .where(eq(teamInvitations.id, inviteId))
        .limit(1);
      if (inviteRows.length === 0) {
        return res.status(404).json({ error: 'Team invitation not found.' });
      }
      const invite = inviteRows[0];

      const callerMemberRows = await db
        .select({ roleInTeam: teamMembers.roleInTeam })
        .from(teamMembers)
        .where(
          and(eq(teamMembers.teamId, invite.teamId), eq(teamMembers.studentId, u.studentId))
        )
        .limit(1);
      if (callerMemberRows.length === 0 || callerMemberRows[0].roleInTeam !== 'Team Lead') {
        return res.status(403).json({
          error: 'Only the Team Lead can cancel outgoing team invitations.',
        });
      }
      if (invite.status !== 'PENDING') {
        return res.status(409).json({
          error: `Only pending invitations can be cancelled (current: ${invite.status}).`,
        });
      }

      const [updated] = await db
        .update(teamInvitations)
        .set({ status: 'CANCELLED', respondedAt: new Date() })
        .where(eq(teamInvitations.id, inviteId))
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'TEAM_INVITATION_CANCELLED',
        entityType: 'team',
        entityId: invite.teamId,
        previousValue: 'PENDING',
        newValue: `Cancelled invitation #${inviteId}`,
      });

      return res.json({ invitation: updated, message: 'Invitation cancelled.' });
    } catch (error) {
      console.error('Cancelling team invitation failed:', error);
      return res.status(500).json({ error: 'Unable to cancel invitation.' });
    }
  }
);

// ======================== PROJECTS ========================
academicRoutes.get('/projects', requireAuth, async (req, res) => {
  try {
    const u = req.authUser;
    const accessibleIds = await getAccessibleProjectIds(u);

    const allProjects = await db.select().from(projects).orderBy(desc(projects.createdAt));
    const filteredProjects =
      accessibleIds === null
        ? allProjects
        : allProjects.filter((p) => accessibleIds.includes(p.id));

    const allTeams = await db.select().from(projectTeams);
    const teamMap = new Map(allTeams.map((t) => [t.id, t]));
    const allDepts = await db.select().from(departments);
    const deptMap = new Map(allDepts.map((d) => [d.id, d]));

    const activeAdvisorAssigns = await db
      .select({
        projectId: advisorAssignments.projectId,
        advisorId: advisors.id,
        staffNumber: advisors.staffNumber,
        academicRank: advisors.academicRank,
        specialization: advisors.specialization,
        fullName: users.fullName,
        email: users.email,
        avatarUrl: users.avatarUrl,
        officeLocation: users.officeLocation,
      })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .innerJoin(users, eq(advisors.userId, users.id))
      .where(eq(advisorAssignments.isActive, true));
    const advisorByProject = new Map(activeAdvisorAssigns.map((a) => [a.projectId, a]));

    const memberRows = await db
      .select({
        teamId: teamMembers.teamId,
        studentId: students.id,
        studentNumber: students.studentNumber,
        roleInTeam: teamMembers.roleInTeam,
        fullName: users.fullName,
        email: users.email,
        avatarUrl: users.avatarUrl,
      })
      .from(teamMembers)
      .innerJoin(students, eq(teamMembers.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id));

    const membersByTeam = new Map();
    for (const m of memberRows) {
      const list = membersByTeam.get(m.teamId) ?? [];
      list.push(m);
      membersByTeam.set(m.teamId, list);
    }

    const dto = filteredProjects.map((p) => {
      const team = teamMap.get(p.teamId);
      const dept = deptMap.get(p.departmentId);
      const advisor = advisorByProject.get(p.id) ?? null;
      const members = membersByTeam.get(p.teamId) ?? [];
      return {
        ...p,
        teamCode: team?.teamCode ?? '—',
        teamName: team?.name ?? 'Unknown Team',
        departmentName: dept?.name ?? 'Unknown',
        departmentCode: dept?.code ?? '—',
        advisor,
        members,
      };
    });

    return res.json({ projects: dto });
  } catch (error) {
    console.error('Projects query failed:', error);
    return res.status(500).json({ error: 'Unable to load projects.' });
  }
});

const statusUpdateSchema = z.object({
  status: z.enum(ALL_PROJECT_STATUSES),
  title: z.string().min(5).max(180).optional(),
  overrideTransition: z.boolean().optional(),
});

academicRoutes.put(
  '/projects/:id/status',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId)) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status.' });
    }

    try {
      const allowed = await canAccessProject(req.authUser, projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'You are not assigned to this project.' });
      }
      const existing = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      const currentStatus = existing[0].status;
      const transition = validateStatusTransition(currentStatus, parsed.data.status);
      if (!transition.valid && !(req.authUser.role === 'DEPARTMENT_HEAD' && parsed.data.overrideTransition)) {
        return res.status(400).json({ error: transition.reason });
      }

      const [updated] = await db
        .update(projects)
        .set({
          status: parsed.data.status,
          ...(parsed.data.title ? { title: parsed.data.title.trim() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId))
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'PROJECT_STATUS_UPDATED',
        entityType: 'project',
        entityId: projectId,
        previousValue: currentStatus,
        newValue: parsed.data.status,
      });

      return res.json({ project: updated });
    } catch (error) {
      console.error('Project status update failed:', error);
      return res.status(500).json({ error: 'Unable to update project status.' });
    }
  }
);

// ======================== PROPOSALS (BR-07) ========================
academicRoutes.get('/proposals', requireAuth, async (req, res) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(req.authUser);
    const rows = await db
      .select({
        id: proposals.id,
        projectId: proposals.projectId,
        versionNumber: proposals.versionNumber,
        title: proposals.title,
        problemStatement: proposals.problemStatement,
        objectives: proposals.objectives,
        methodology: proposals.methodology,
        status: proposals.status,
        reviewComments: proposals.reviewComments,
        submittedAt: proposals.submittedAt,
        reviewedAt: proposals.reviewedAt,
        projectCode: projects.projectCode,
        teamId: projects.teamId,
        submittedByName: users.fullName,
      })
      .from(proposals)
      .innerJoin(projects, eq(proposals.projectId, projects.id))
      .innerJoin(users, eq(proposals.submittedByUserId, users.id))
      .orderBy(desc(proposals.submittedAt));

    const allTeams = await db.select().from(projectTeams);
    const teamMap = new Map(allTeams.map((t) => [t.id, t]));

    const filtered = (
      accessibleIds === null ? rows : rows.filter((r) => accessibleIds.includes(r.projectId))
    ).map((r) => ({
      ...r,
      teamName: teamMap.get(r.teamId)?.name ?? 'Unknown Team',
      teamCode: teamMap.get(r.teamId)?.teamCode ?? '—',
    }));

    return res.json({ proposals: filtered });
  } catch (error) {
    console.error('Proposals query failed:', error);
    return res.status(500).json({ error: 'Unable to load proposals.' });
  }
});

const createProposalSchema = z.object({
  projectId: z.number().int().positive(),
  title: z.string().min(6, 'Project title must be at least 6 characters.').max(180),
  problemStatement: z.string().min(15, 'Problem statement must be at least 15 characters.').max(2000),
  objectives: z.string().min(10, 'Objectives must be at least 10 characters.').max(2000),
  methodology: z.string().min(10, 'Methodology must be at least 10 characters.').max(2000),
});

academicRoutes.post(
  '/proposals',
  requireAuth,
  requireRole('STUDENT', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createProposalSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid proposal.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'You cannot submit a proposal for another team.' });
      }

      const existingProposals = await db
        .select()
        .from(proposals)
        .where(eq(proposals.projectId, parsed.data.projectId));

      const nextVersion = existingProposals.length + 1;

      const [created] = await db
        .insert(proposals)
        .values({
          projectId: parsed.data.projectId,
          versionNumber: nextVersion,
          title: parsed.data.title.trim(),
          problemStatement: parsed.data.problemStatement.trim(),
          objectives: parsed.data.objectives.trim(),
          methodology: parsed.data.methodology.trim(),
          status: 'SUBMITTED',
          submittedByUserId: req.authUser.id,
        })
        .returning();

      await db
        .update(projects)
        .set({
          title: parsed.data.title.trim(),
          abstract: parsed.data.problemStatement.trim(),
          status: 'PROPOSAL_SUBMITTED',
          updatedAt: new Date(),
        })
        .where(eq(projects.id, parsed.data.projectId));

      const headUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'DEPARTMENT_HEAD'));

      const activeAdv = await db
        .select({ userId: advisors.userId })
        .from(advisorAssignments)
        .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
        .where(
          and(
            eq(advisorAssignments.projectId, parsed.data.projectId),
            eq(advisorAssignments.isActive, true)
          )
        );

      await notifyUsers({
        userIds: [...new Set([...headUsers.map((h) => h.id), ...activeAdv.map((a) => a.userId)])],
        title: `Proposal v${nextVersion} Submitted`,
        message: `New project proposal "${created.title}" submitted for review.`,
        category: 'PROPOSAL_SUBMITTED',
        relatedEntityType: 'proposal',
        relatedEntityId: created.id,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'PROPOSAL_SUBMITTED',
        entityType: 'proposal',
        entityId: created.id,
        newValue: `v${nextVersion}: ${created.title}`,
      });

      await markMilestoneTypeCompletedForProjects([parsed.data.projectId], 'PROPOSAL_SUBMISSION');
      await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });

      return res.status(201).json({ proposal: created });
    } catch (error) {
      console.error('Proposal submission failed:', error);
      return res.status(500).json({ error: 'Unable to submit proposal.' });
    }
  }
);

const reviewProposalSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED']),
  reviewComments: z.string().min(5, 'Please provide clear review comments.').max(1500),
});

academicRoutes.put(
  '/proposals/:id/status',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    const proposalId = Number(req.params.id);
    if (!Number.isInteger(proposalId)) {
      return res.status(400).json({ error: 'Invalid proposal ID.' });
    }
    const parsed = reviewProposalSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review input.' });
    }

    try {
      const existing = await db
        .select()
        .from(proposals)
        .where(eq(proposals.id, proposalId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Proposal not found.' });
      }

      const prev = existing[0];
      const allowed = await canAccessProject(req.authUser, prev.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to review this proposal.' });
      }

      // SRS FR-15 / BR-09 (Q-01 resolved): ONLY Department Head may Approve or Reject proposals.
      if (
        req.authUser.role === 'ADVISOR' &&
        (parsed.data.status === 'APPROVED' || parsed.data.status === 'REJECTED')
      ) {
        return res.status(403).json({
          error:
            'FR-15 / BR-09 violation: Only the Department Head can approve or reject project proposals. Advisors may record review comments under UNDER_REVIEW.',
        });
      }

      const [updated] = await db
        .update(proposals)
        .set({
          status: parsed.data.status,
          reviewComments: parsed.data.reviewComments.trim(),
          reviewedByUserId: req.authUser.id,
          reviewedAt: new Date(),
        })
        .where(eq(proposals.id, proposalId))
        .returning();

      const nextProjectStatus =
        parsed.data.status === 'APPROVED'
          ? 'PROPOSAL_APPROVED'
          : parsed.data.status === 'REJECTED'
          ? 'PROPOSAL_REJECTED'
          : 'PROPOSAL_UNDER_REVIEW';

      await db
        .update(projects)
        .set({
          status: nextProjectStatus,
          ...(parsed.data.status === 'APPROVED' ? { title: prev.title } : {}),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, prev.projectId));

      // SRS FR-94 & FR-98: Auto-seed 10 weighted milestones (first 3 completed = 30%) on proposal approval
      if (parsed.data.status === 'APPROVED') {
        await ensureProposalApprovedMilestones(prev.projectId);
      }

      const studentUserIds = await getProjectTeamStudentUserIds(prev.projectId);
      await notifyUsers({
        userIds: studentUserIds,
        title:
          parsed.data.status === 'APPROVED'
            ? 'Proposal Approved'
            : parsed.data.status === 'REJECTED'
            ? 'Proposal Rejected — Action Required'
            : 'Proposal Under Review',
        message:
          parsed.data.status === 'REJECTED'
            ? `Your proposal "${prev.title}" was rejected. Please review comments and submit a revised title (BR-07).`
            : `Proposal "${prev.title}" status updated to ${parsed.data.status}: ${parsed.data.reviewComments}`,
        category:
          parsed.data.status === 'APPROVED'
            ? 'PROPOSAL_APPROVED'
            : parsed.data.status === 'REJECTED'
            ? 'PROPOSAL_REJECTED'
            : 'PROPOSAL_UNDER_REVIEW',
        relatedEntityType: 'proposal',
        relatedEntityId: proposalId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action:
          parsed.data.status === 'APPROVED'
            ? 'PROPOSAL_APPROVED'
            : parsed.data.status === 'REJECTED'
            ? 'PROPOSAL_REJECTED'
            : 'PROPOSAL_REVIEWED',
        entityType: 'proposal',
        entityId: proposalId,
        previousValue: prev.status,
        newValue: `${parsed.data.status} — ${parsed.data.reviewComments.slice(0, 120)}`,
      });

      await recalculateProjectHealth({ projectIds: [prev.projectId], emitNotifications: false });

      return res.json({ proposal: updated });
    } catch (error) {
      console.error('Proposal review failed:', error);
      return res.status(500).json({ error: 'Unable to update proposal status.' });
    }
  }
);

// ======================== ADVISORS & WORKLOAD (BR-03, BR-04) ========================
academicRoutes.get('/advisors/workload', requireAuth, async (_req, res) => {
  try {
    const policy = await getPolicyMap();
    const creditHoursPerSupervisedTeam = Number(policy.workload_credit_hours_per_team || 1.5);
    const maxCombinedCreditHours = Number(policy.workload_max_combined_credits || 15);

    const advisorRows = await db
      .select({
        id: advisors.id,
        userId: advisors.userId,
        staffNumber: advisors.staffNumber,
        academicRank: advisors.academicRank,
        specialization: advisors.specialization,
        teachingCreditHours: advisors.teachingCreditHours,
        maxTeamCapacity: advisors.maxTeamCapacity,
        fullName: users.fullName,
        email: users.email,
        avatarUrl: users.avatarUrl,
        officeLocation: users.officeLocation,
        departmentId: users.departmentId,
      })
      .from(advisors)
      .innerJoin(users, eq(advisors.userId, users.id));

    const deptRows = await db.select().from(departments);
    const deptMap = new Map(deptRows.map((d) => [d.id, d]));

    const activeAssignments = await db
      .select({
        advisorId: advisorAssignments.advisorId,
        projectId: projects.id,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        projectStatus: projects.status,
        teamName: projectTeams.name,
      })
      .from(advisorAssignments)
      .innerJoin(projects, eq(advisorAssignments.projectId, projects.id))
      .innerJoin(projectTeams, eq(projects.teamId, projectTeams.id))
      .where(eq(advisorAssignments.isActive, true));

    const dto = advisorRows.map((a) => {
      const assignedProjects = activeAssignments.filter((x) => x.advisorId === a.id);
      const workload = calculateAdvisorWorkload(
        a.teachingCreditHours,
        assignedProjects.length,
        a.maxTeamCapacity,
        { creditHoursPerSupervisedTeam, maxCombinedCreditHours }
      );
      const dept = a.departmentId ? deptMap.get(a.departmentId) : null;
      return {
        ...a,
        departmentName: dept?.name ?? 'Unknown',
        departmentCode: dept?.code ?? '—',
        activeTeamCount: assignedProjects.length,
        assignedProjects,
        workload,
      };
    });

    return res.json({
      advisors: dto,
      workloadFormulaConfig: {
        creditHoursPerSupervisedTeam,
        maxCombinedCreditHours,
        stakeholderNote: 'TODO — Requires stakeholder clarification: exact advisor workload calculation.',
      },
    });
  } catch (error) {
    console.error('Advisor workload query failed:', error);
    return res.status(500).json({ error: 'Unable to calculate advisor workload.' });
  }
});

const createAdvisorSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  staffNumber: z.string().min(3).max(30),
  academicRank: z.string().min(2).max(60),
  specialization: z.string().min(3).max(140),
  departmentId: z.number().int().positive(),
  teachingCreditHours: z.number().min(0).max(24).default(9),
  maxTeamCapacity: z.number().int().min(1).max(10).default(4),
  officeLocation: z.string().max(100).optional(),
});

academicRoutes.post(
  '/advisors',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createAdvisorSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid advisor data.' });
    }
    try {
      const emailCheck = validateDbuInstitutionalEmail(parsed.data.email);
      if (!emailCheck.valid) {
        return res.status(400).json({ error: emailCheck.reason });
      }
      const email = emailCheck.normalizedEmail;
      const idCheck = parsed.data.staffNumber
        ? validateDbuActorId(parsed.data.staffNumber)
        : { valid: true, normalizedId: '' };
      if (!idCheck.valid) {
        return res.status(400).json({ error: idCheck.reason });
      }
      const exists = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (exists.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      if (idCheck.normalizedId) {
        const existingId = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.institutionalId, idCheck.normalizedId))
          .limit(1);
        if (existingId.length > 0) {
          return res.status(409).json({ error: `Institutional ID "${idCheck.normalizedId}" is already registered.` });
        }
      }
      const passwordHash = await bcrypt.hash(crypto.randomBytes(18).toString('base64url'), 10);
      const [u] = await db
        .insert(users)
        .values({
          uid: `local-${crypto.randomUUID()}`,
          institutionalId: idCheck.normalizedId || null,
          email,
          passwordHash,
          fullName: parsed.data.fullName.trim(),
          role: 'ADVISOR',
          departmentId: parsed.data.departmentId,
          officeLocation: parsed.data.officeLocation ?? null,
          emailVerified: true,
        })
        .returning();

      const resolvedAdvisorId = idCheck.normalizedId || formatDefaultDbuActorId(u.id);
      if (!idCheck.normalizedId) {
        await db.update(users).set({ institutionalId: resolvedAdvisorId }).where(eq(users.id, u.id));
        u.institutionalId = resolvedAdvisorId;
      }

      const [adv] = await db
        .insert(advisors)
        .values({
          userId: u.id,
          staffNumber: resolvedAdvisorId,
          academicRank: parsed.data.academicRank.trim(),
          specialization: parsed.data.specialization.trim(),
          teachingCreditHours: parsed.data.teachingCreditHours,
          maxTeamCapacity: parsed.data.maxTeamCapacity,
        })
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'ADVISOR_CREATED',
        entityType: 'advisor',
        entityId: adv.id,
        newValue: `${u.fullName} (${adv.staffNumber})`,
      });

      return res.status(201).json({ advisor: { ...adv, fullName: u.fullName, email: u.email } });
    } catch (error) {
      console.error('Advisor creation failed:', error);
      return res.status(500).json({ error: 'Unable to create advisor.' });
    }
  }
);

const assignAdvisorSchema = z.object({
  projectId: z.number().int().positive(),
  advisorId: z.number().int().positive(),
  notes: z.string().max(400).optional(),
  overrideWorkload: z.boolean().optional(),
});

// BR-03 & BR-04: Only DEPARTMENT_HEAD can assign advisors; considers advisor workload
academicRoutes.post(
  '/advisor-assignments',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = assignAdvisorSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assignment.' });
    }
    try {
      const proj = await db
        .select()
        .from(projects)
        .where(eq(projects.id, parsed.data.projectId))
        .limit(1);
      if (proj.length === 0) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      const adv = await db
        .select({
          id: advisors.id,
          userId: advisors.userId,
          fullName: users.fullName,
          staffNumber: advisors.staffNumber,
          teachingCreditHours: advisors.teachingCreditHours,
          maxTeamCapacity: advisors.maxTeamCapacity,
        })
        .from(advisors)
        .innerJoin(users, eq(advisors.userId, users.id))
        .where(eq(advisors.id, parsed.data.advisorId))
        .limit(1);
      if (adv.length === 0) {
        return res.status(404).json({ error: 'Advisor not found.' });
      }

      // BR-04 / Constraint 5: Compute projected advisor workload before assigning
      const policy = await getPolicyMap();
      const creditHoursPerSupervisedTeam = Number(policy.workload_credit_hours_per_team || 1.5);
      const maxCombinedCreditHours = Number(policy.workload_max_combined_credits || 15);
      const advActiveAssigns = await db
        .select({ projectId: advisorAssignments.projectId })
        .from(advisorAssignments)
        .where(
          and(
            eq(advisorAssignments.advisorId, parsed.data.advisorId),
            eq(advisorAssignments.isActive, true)
          )
        );
      const otherActiveCount = advActiveAssigns.filter(
        (a) => a.projectId !== parsed.data.projectId
      ).length;
      const projectedWorkload = calculateAdvisorWorkload(
        adv[0].teachingCreditHours,
        otherActiveCount + 1,
        adv[0].maxTeamCapacity,
        { creditHoursPerSupervisedTeam, maxCombinedCreditHours }
      );

      if (projectedWorkload.isOverloaded && !parsed.data.overrideWorkload) {
        return res.status(409).json({
          error: `BR-04 workload limit exceeded: Assigning ${proj[0].projectCode} would put ${adv[0].fullName} at ${otherActiveCount + 1}/${adv[0].maxTeamCapacity} teams (${projectedWorkload.totalCreditHours}/${maxCombinedCreditHours} credit hrs). Confirm workload override with justification to proceed.`,
          requiresOverride: true,
          workload: projectedWorkload,
        });
      }

      if (projectedWorkload.isOverloaded && parsed.data.overrideWorkload && (!parsed.data.notes || parsed.data.notes.trim().length < 5)) {
        return res.status(400).json({
          error: 'Please enter assignment rationale (at least 5 characters) when overriding advisor workload capacity.',
        });
      }

      const previousActive = await db
        .select()
        .from(advisorAssignments)
        .where(
          and(
            eq(advisorAssignments.projectId, parsed.data.projectId),
            eq(advisorAssignments.isActive, true)
          )
        );

      if (previousActive.length > 0) {
        await db
          .update(advisorAssignments)
          .set({ isActive: false })
          .where(eq(advisorAssignments.projectId, parsed.data.projectId));
      }

      const [assignment] = await db
        .insert(advisorAssignments)
        .values({
          projectId: parsed.data.projectId,
          advisorId: parsed.data.advisorId,
          assignedByUserId: req.authUser.id,
          isActive: true,
          notes: parsed.data.notes ?? null,
        })
        .returning();

      if (['PROPOSAL_APPROVED', 'PROPOSAL_UNDER_REVIEW', 'TEAM_FORMATION', 'PROPOSAL_SUBMITTED'].includes(proj[0].status)) {
        await db
          .update(projects)
          .set({ status: 'ADVISOR_ASSIGNED', updatedAt: new Date() })
          .where(eq(projects.id, parsed.data.projectId));
      }

      const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
      await notifyUsers({
        userIds: [...studentUserIds, adv[0].userId],
        title: previousActive.length > 0 ? 'Advisor Reassigned' : 'Advisor Assigned',
        message: `${adv[0].fullName} has been assigned as project advisor for ${proj[0].projectCode} ("${proj[0].title}").`,
        category: 'ADVISOR_ASSIGNED',
        relatedEntityType: 'project',
        relatedEntityId: parsed.data.projectId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: previousActive.length > 0 ? 'ADVISOR_CHANGED' : 'ADVISOR_ASSIGNED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        previousValue: previousActive[0] ? `Advisor #${previousActive[0].advisorId}` : 'UNASSIGNED',
        newValue: `${adv[0].fullName} (${adv[0].staffNumber})${projectedWorkload.isOverloaded ? ' [WORKLOAD OVERRIDE]' : ''}`,
      });

      await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });

      return res.status(201).json({
        assignment,
        workload: projectedWorkload,
        workloadWarning: projectedWorkload.isOverloaded
          ? `Assigned with Department Head overload override (${projectedWorkload.totalCreditHours}/${maxCombinedCreditHours} cr).`
          : null,
      });
    } catch (error) {
      console.error('Advisor assignment failed:', error);
      return res.status(500).json({ error: 'Unable to assign advisor.' });
    }
  }
);
