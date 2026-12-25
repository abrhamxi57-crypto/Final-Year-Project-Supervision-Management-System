import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  auditLogs,
  defenseRooms,
  defenses,
  departments,
  evaluations,
  examinerAssignments,
  examiners,
  gradeScales,
  notifications,
  plagiarismChecks,
  projects,
  projectTeams,
  proposals,
  rubricCriteria,
  students,
  systemSettings,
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
  resolveInstitutionConfig,
} from '../services/auditAndNotify.js';
import {
  canAccessProject,
  canUserViewExaminers,
  getAccessibleProjectIds,
  getHeadDepartmentScope,
} from '../services/projectAccess.js';
import { markMilestoneTypeCompletedForProjects } from '../services/deadlineService.js';
import { recalculateProjectHealth } from '../services/projectHealthService.js';
import { buildCsvReport, buildPdfReport } from '../services/reportExportService.js';
import {
  addMinutesToTime,
  calculateAdvisorWorkload,
  computeCompositeProjectScore,
  computeRubricScore,
  computeWeightedEvaluationScore,
  DEFAULT_SRS_GRADE_SCALE,
  DEFAULT_SRS_RUBRIC_CRITERIA,
  formatDefaultDbuActorId,
  resolveLetterGradeFromScale,
  sanitizeDefenseForRole,
  validateDbuActorId,
  validateDbuInstitutionalEmail,
  validateDefenseSchedule,
  validateRubricWeights,
} from '../../utils/domainRules.js';

export const defenseAndAdminRoutes = Router();

// ======================== DASHBOARD SUMMARY ========================
defenseAndAdminRoutes.get('/dashboard/summary', requireAuth, async (req, res) => {
  try {
    const u = req.authUser;
    const accessibleIds = await getAccessibleProjectIds(u);

    const allStudents = await db.select().from(students);
    const allTeams = await db.select().from(projectTeams);
    const allProjects = await db.select().from(projects);
    const allProposals = await db.select().from(proposals);
    const allDefenses = await db.select().from(defenses);
    const allEvaluations = await db.select().from(evaluations);
    const unreadNotifications = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, u.id),
          eq(notifications.isRead, false),
          isNull(notifications.archivedAt)
        )
      );

    const scopedProjects =
      accessibleIds === null
        ? allProjects
        : allProjects.filter((p) => accessibleIds.includes(p.id));

    const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));
    const scopedProposals = allProposals.filter((pr) => scopedProjectIds.has(pr.projectId));
    const scopedDefenses = allDefenses.filter((d) => scopedProjectIds.has(d.projectId));
    const scopedEvals = allEvaluations.filter((e) => scopedProjectIds.has(e.projectId));

    const statusCounts = {};
    for (const p of scopedProjects) {
      statusCounts[p.status] = (statusCounts[p.status] ?? 0) + 1;
    }

    return res.json({
      role: u.role,
      unreadNotificationCount: unreadNotifications.length,
      stats: {
        totalStudents: allStudents.length,
        totalTeams: allTeams.length,
        activeProjects: scopedProjects.filter((p) => !['COMPLETED', 'ARCHIVED'].includes(p.status)).length,
        totalProjects: scopedProjects.length,
        approvedProposals: scopedProposals.filter((p) => p.status === 'APPROVED').length,
        rejectedProposals: scopedProposals.filter((p) => p.status === 'REJECTED').length,
        pendingProposals: scopedProposals.filter((p) => ['SUBMITTED', 'UNDER_REVIEW'].includes(p.status)).length,
        underSupervision: scopedProjects.filter((p) =>
          ['ADVISOR_ASSIGNED', 'IN_PROGRESS', 'REVISION_REQUIRED', 'PLAGIARISM_CHECK', 'AWAITING_DEFENSE_QUALIFICATION'].includes(p.status)
        ).length,
        qualifiedForDefense: scopedProjects.filter((p) => p.defenseQualificationStatus === 'QUALIFIED').length,
        notQualified: scopedProjects.filter((p) => p.defenseQualificationStatus === 'NOT_QUALIFIED').length,
        scheduledDefenses: scopedDefenses.filter((d) => d.status === 'SCHEDULED').length,
        completedDefenses: scopedDefenses.filter((d) => d.status === 'COMPLETED').length,
        evaluationsSubmitted: scopedEvals.length,
      },
      statusBreakdown: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
    });
  } catch (error) {
    console.error('Dashboard summary failed:', error);
    return res.status(500).json({ error: 'Unable to load dashboard statistics.' });
  }
});

// ======================== EXAMINERS (BR-06 CONFIDENTIAL) ========================
defenseAndAdminRoutes.get(
  '/examiners',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'EXAMINER'),
  async (req, res) => {
    try {
      const authUser = req.authUser;
      const rows = await db
        .select({
          id: examiners.id,
          userId: examiners.userId,
          staffNumber: examiners.staffNumber,
          affiliation: examiners.affiliation,
          specialization: examiners.specialization,
          isExternal: examiners.isExternal,
          fullName: users.fullName,
          email: users.email,
          avatarUrl: users.avatarUrl,
        })
        .from(examiners)
        .innerJoin(users, eq(examiners.userId, users.id));

      const assignments = await db
        .select({
          id: examinerAssignments.id,
          projectId: examinerAssignments.projectId,
          examinerId: examinerAssignments.examinerId,
          defenseId: examinerAssignments.defenseId,
          assignedAt: examinerAssignments.assignedAt,
          projectCode: projects.projectCode,
          projectTitle: projects.title,
          projectStatus: projects.status,
        })
        .from(examinerAssignments)
        .innerJoin(projects, eq(examinerAssignments.projectId, projects.id))
        .where(eq(examinerAssignments.isActive, true));

      // Examiners may only inspect their own confidential assignments (CAN_VIEW_OWN_ASSIGNMENT)
      const visibleExaminers =
        authUser.role === 'DEPARTMENT_HEAD'
          ? rows
          : rows.filter((e) => e.id === authUser.examinerId);
      const visibleAssignments =
        authUser.role === 'DEPARTMENT_HEAD'
          ? assignments
          : assignments.filter((a) => a.examinerId === authUser.examinerId);

      return res.json({
        examiners: visibleExaminers.map((e) => ({
          ...e,
          assignedProjects: visibleAssignments.filter((a) => a.examinerId === e.id),
        })),
        assignments: visibleAssignments,
      });
    } catch (error) {
      console.error('Examiners query failed:', error);
      return res.status(500).json({ error: 'Unable to load examiners.' });
    }
  }
);

const createExaminerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  staffNumber: z.string().min(3).max(30),
  affiliation: z.string().min(3).max(140),
  specialization: z.string().min(3).max(140),
  isExternal: z.boolean().default(false),
});

defenseAndAdminRoutes.post(
  '/examiners',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createExaminerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid examiner input.' });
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
        return res.status(409).json({ error: 'A user with this email already exists.' });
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
          role: 'EXAMINER',
          officeLocation: parsed.data.affiliation.trim(),
          emailVerified: true,
        })
        .returning();

      const resolvedExaminerId = idCheck.normalizedId || formatDefaultDbuActorId(u.id);
      if (!idCheck.normalizedId) {
        await db.update(users).set({ institutionalId: resolvedExaminerId }).where(eq(users.id, u.id));
        u.institutionalId = resolvedExaminerId;
      }

      const [ex] = await db
        .insert(examiners)
        .values({
          userId: u.id,
          staffNumber: resolvedExaminerId,
          affiliation: parsed.data.affiliation.trim(),
          specialization: parsed.data.specialization.trim(),
          isExternal: parsed.data.isExternal,
        })
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'EXAMINER_REGISTERED',
        entityType: 'examiner',
        entityId: ex.id,
        newValue: `${u.fullName} (${ex.staffNumber})`,
      });

      return res.status(201).json({ examiner: { ...ex, fullName: u.fullName, email: u.email } });
    } catch (error) {
      console.error('Examiner creation failed:', error);
      return res.status(500).json({ error: 'Unable to create examiner.' });
    }
  }
);

const assignExaminerSchema = z.object({
  projectId: z.number().int().positive(),
  examinerId: z.number().int().positive(),
});

defenseAndAdminRoutes.post(
  '/examiners/assign',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = assignExaminerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid projectId and examinerId are required.' });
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
      if (proj[0].defenseQualificationStatus !== 'QUALIFIED') {
        return res.status(400).json({
          error: 'BR-08 violation: Only qualified projects may be assigned an examiner.',
        });
      }

      const ex = await db
        .select({ id: examiners.id, userId: examiners.userId, fullName: users.fullName })
        .from(examiners)
        .innerJoin(users, eq(examiners.userId, users.id))
        .where(eq(examiners.id, parsed.data.examinerId))
        .limit(1);
      if (ex.length === 0) {
        return res.status(404).json({ error: 'Examiner not found.' });
      }

      // Prevent duplicate active assignment of the same examiner to the same project
      const dup = await db
        .select()
        .from(examinerAssignments)
        .where(
          and(
            eq(examinerAssignments.projectId, parsed.data.projectId),
            eq(examinerAssignments.examinerId, parsed.data.examinerId),
            eq(examinerAssignments.isActive, true)
          )
        );
      if (dup.length > 0) {
        return res.status(409).json({ error: 'This examiner is already assigned to the selected project.' });
      }

      const [created] = await db
        .insert(examinerAssignments)
        .values({
          projectId: parsed.data.projectId,
          examinerId: parsed.data.examinerId,
          assignedByUserId: req.authUser.id,
          isActive: true,
        })
        .returning();

      // Notify ONLY the examiner (never students — BR-06!)
      await notifyUsers({
        userIds: [ex[0].userId],
        title: 'Confidential Examination Assignment',
        message: `You have been assigned to examine ${proj[0].projectCode} ("${proj[0].title}").`,
        category: 'EXAMINER_ASSIGNED',
        relatedEntityType: 'project',
        relatedEntityId: parsed.data.projectId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'EXAMINER_ASSIGNED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `Examiner #${ex[0].id} assigned (confidential per BR-06)`,
      });

      return res.status(201).json({ assignment: created });
    } catch (error) {
      console.error('Examiner assignment failed:', error);
      return res.status(500).json({ error: 'Unable to assign examiner.' });
    }
  }
);

// ======================== DEFENSE ROOMS ========================
defenseAndAdminRoutes.get('/rooms', requireAuth, async (_req, res) => {
  try {
    const rooms = await db.select().from(defenseRooms);
    return res.json({ rooms });
  } catch (error) {
    console.error('Rooms query failed:', error);
    return res.status(500).json({ error: 'Unable to load defense rooms.' });
  }
});

const createRoomSchema = z.object({
  roomCode: z.string().min(2).max(20),
  building: z.string().min(2).max(100),
  capacity: z.number().int().min(4).max(300),
  equipment: z.string().min(2).max(200),
});

defenseAndAdminRoutes.post(
  '/rooms',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid room input.' });
    }
    try {
      const [room] = await db
        .insert(defenseRooms)
        .values({
          roomCode: parsed.data.roomCode.trim().toUpperCase(),
          building: parsed.data.building.trim(),
          capacity: parsed.data.capacity,
          equipment: parsed.data.equipment.trim(),
          isActive: true,
        })
        .returning();
      return res.status(201).json({ room });
    } catch (error) {
      console.error('Room creation failed:', error);
      return res.status(500).json({ error: 'Unable to create defense room (code may already exist).' });
    }
  }
);

// ======================== DEFENSES (BR-06, BR-08, BR-10, SCHEDULING ENGINE) ========================
async function loadDefenseSchedulingContext() {
  const [
    allDefenses,
    rooms,
    teams,
    depts,
    allAdvisorAssigns,
    allExaminerAssigns,
    allExaminers,
  ] = await Promise.all([
    db
      .select({
        id: defenses.id,
        projectId: defenses.projectId,
        defenseDate: defenses.defenseDate,
        startTime: defenses.startTime,
        endTime: defenses.endTime,
        mode: defenses.mode,
        roomId: defenses.roomId,
        onlineMeetingLink: defenses.onlineMeetingLink,
        status: defenses.status,
        notes: defenses.notes,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        teamId: projects.teamId,
        departmentId: projects.departmentId,
      })
      .from(defenses)
      .innerJoin(projects, eq(defenses.projectId, projects.id))
      .orderBy(asc(defenses.defenseDate), asc(defenses.startTime)),
    db.select().from(defenseRooms),
    db.select().from(projectTeams),
    db.select().from(departments),
    db
      .select({
        projectId: advisorAssignments.projectId,
        advisorId: advisors.id,
        advisorUserId: advisors.userId,
        advisorName: users.fullName,
      })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .innerJoin(users, eq(advisors.userId, users.id))
      .where(eq(advisorAssignments.isActive, true)),
    db
      .select({
        id: examinerAssignments.id,
        projectId: examinerAssignments.projectId,
        defenseId: examinerAssignments.defenseId,
        examinerId: examiners.id,
        examinerUserId: examiners.userId,
        fullName: users.fullName,
        email: users.email,
        affiliation: examiners.affiliation,
      })
      .from(examinerAssignments)
      .innerJoin(examiners, eq(examinerAssignments.examinerId, examiners.id))
      .innerJoin(users, eq(examiners.userId, users.id))
      .where(eq(examinerAssignments.isActive, true)),
    db
      .select({
        id: examiners.id,
        userId: examiners.userId,
        fullName: users.fullName,
        email: users.email,
        affiliation: examiners.affiliation,
        specialization: examiners.specialization,
      })
      .from(examiners)
      .innerJoin(users, eq(examiners.userId, users.id)),
  ]);

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const deptMap = new Map(depts.map((d) => [d.id, d]));
  const advisorByProject = new Map(allAdvisorAssigns.map((a) => [a.projectId, a]));

  const examinersByProject = new Map();
  for (const row of allExaminerAssigns) {
    const list = examinersByProject.get(row.projectId) ?? [];
    list.push(row);
    examinersByProject.set(row.projectId, list);
  }

  const existingSlots = allDefenses.map((d) => {
    const adv = advisorByProject.get(d.projectId);
    const room = d.roomId ? roomMap.get(d.roomId) : null;
    const exRows = examinersByProject.get(d.projectId) ?? [];
    return {
      id: d.id,
      projectId: d.projectId,
      projectCode: d.projectCode,
      advisorId: adv?.advisorId ?? null,
      advisorName: adv?.advisorName ?? null,
      defenseDate: d.defenseDate,
      startTime: d.startTime,
      endTime: d.endTime,
      mode: d.mode,
      roomId: d.roomId,
      roomCode: room?.roomCode ?? null,
      onlineMeetingLink: d.onlineMeetingLink,
      status: d.status,
      examinerIds: exRows.map((ea) => ea.examinerId),
      examiners: exRows.map((ea) => ({ examinerId: ea.examinerId, fullName: ea.fullName })),
    };
  });

  return {
    allDefenses,
    rooms,
    roomMap,
    teamMap,
    deptMap,
    advisorByProject,
    examinersByProject,
    allExaminers,
    existingSlots,
  };
}

function buildFilteredDefenseResponses(
  u,
  ctx,
  cfg,
  accessibleIds,
  filters = {}
) {
  const canFilterByExaminer = canUserViewExaminers(u, {
    revealExaminerAfterDefense: cfg.revealExaminerAfterDefense,
    supervisorCanViewExaminer: cfg.supervisorCanViewExaminer,
  });

  const scoped = ctx.allDefenses.filter((d) => {
    if (accessibleIds !== null && !accessibleIds.includes(d.projectId)) return false;
    if (filters.date && d.defenseDate !== filters.date) return false;
    if (filters.departmentId && d.departmentId !== filters.departmentId) return false;
    if (filters.roomId && d.roomId !== filters.roomId) return false;
    if (filters.mode && d.mode !== filters.mode) return false;
    if (filters.status && d.status !== filters.status) return false;
    const adv = ctx.advisorByProject.get(d.projectId);
    if (filters.advisorId && adv?.advisorId !== filters.advisorId) return false;
    // Prevent unprivileged users from probing examiner assignments via URL filter parameter
    if (filters.examinerId && canFilterByExaminer) {
      const assigned = ctx.examinersByProject.get(d.projectId) ?? [];
      if (!assigned.some((e) => e.examinerId === filters.examinerId)) return false;
    }
    return true;
  });

  return scoped.map((d) => {
    const room = d.roomId ? ctx.roomMap.get(d.roomId) : null;
    const team = ctx.teamMap.get(d.teamId);
    const dept = ctx.deptMap.get(d.departmentId);
    const adv = ctx.advisorByProject.get(d.projectId);
    const raw = {
      id: d.id,
      projectId: d.projectId,
      projectCode: d.projectCode,
      projectTitle: d.projectTitle,
      teamName: team?.name ?? 'Unknown Team',
      teamCode: team?.teamCode ?? '—',
      departmentId: d.departmentId,
      departmentName: dept?.name ?? 'Unknown',
      departmentCode: dept?.code ?? '—',
      advisorId: adv?.advisorId ?? null,
      advisorName: adv?.advisorName ?? null,
      defenseDate: d.defenseDate,
      startTime: d.startTime,
      endTime: d.endTime,
      mode: d.mode,
      roomId: d.roomId,
      roomCode: room?.roomCode ?? null,
      building: room?.building ?? null,
      onlineMeetingLink: d.onlineMeetingLink,
      status: d.status,
      notes: d.notes,
      examiners: (ctx.examinersByProject.get(d.projectId) ?? []).map((e) => ({
        examinerId: e.examinerId,
        fullName: e.fullName,
        email: e.email,
        affiliation: e.affiliation,
      })),
    };
    const sanitized = sanitizeDefenseForRole(
      raw,
      u.role,
      cfg.revealExaminerAfterDefense,
      cfg.supervisorCanViewExaminer,
      u.examinerId ?? null
    );
    return {
      ...raw,
      examiners: sanitized.examiners,
      examinerVisibilityNotice: sanitized.examinerVisibilityNotice ?? null,
    };
  });
}

defenseAndAdminRoutes.get('/defenses', requireAuth, async (req, res) => {
  try {
    const u = req.authUser;
    const [accessibleIds, policy, ctx] = await Promise.all([
      getAccessibleProjectIds(u),
      getPolicyMap(),
      loadDefenseSchedulingContext(),
    ]);
    const cfg = resolveInstitutionConfig(policy);
    const dto = buildFilteredDefenseResponses(u, ctx, cfg, accessibleIds);
    return res.json({ defenses: dto });
  } catch (error) {
    console.error('Defenses query failed:', error);
    return res.status(500).json({ error: 'Unable to load defense schedule.' });
  }
});

defenseAndAdminRoutes.get('/defenses/schedule', requireAuth, async (req, res) => {
  try {
    const u = req.authUser;
    const [accessibleIds, policy, ctx] = await Promise.all([
      getAccessibleProjectIds(u),
      getPolicyMap(),
      loadDefenseSchedulingContext(),
    ]);
    const cfg = resolveInstitutionConfig(policy);
    const filters = {
      date: req.query.date ? String(req.query.date) : null,
      departmentId: req.query.departmentId ? Number(req.query.departmentId) : null,
      roomId: req.query.roomId ? Number(req.query.roomId) : null,
      examinerId: req.query.examinerId ? Number(req.query.examinerId) : null,
      advisorId: req.query.advisorId ? Number(req.query.advisorId) : null,
      mode: req.query.mode ? String(req.query.mode).toUpperCase() : null,
      status: req.query.status ? String(req.query.status).toUpperCase() : null,
    };
    const schedule = buildFilteredDefenseResponses(u, ctx, cfg, accessibleIds, filters);
    return res.json({
      schedule,
      config: {
        defaultDefenseDurationMinutes: cfg.defaultDefenseDurationMinutes,
        maxDefensesPerDay: cfg.maxDefensesPerDay,
      },
    });
  } catch (error) {
    console.error('Defense schedule query failed:', error);
    return res.status(500).json({ error: 'Unable to load defense timetable.' });
  }
});

async function evaluateSlotAvailability(params) {
  const [projRows, ctx, policy] = await Promise.all([
    db.select().from(projects).where(eq(projects.id, params.projectId)).limit(1),
    loadDefenseSchedulingContext(),
    getPolicyMap(),
  ]);
  const cfg = resolveInstitutionConfig(policy);

  const proj = projRows[0];
  const adv = ctx.advisorByProject.get(params.projectId);
  const candidateExaminerIds = [
    ...new Set([
      ...params.examinerIds,
      ...(params.excludeDefenseId
        ? []
        : (ctx.examinersByProject.get(params.projectId) ?? []).map((e) => e.examinerId)),
    ]),
  ];

  const candidateSlot = {
    id: params.excludeDefenseId,
    projectId: params.projectId,
    projectCode: proj?.projectCode,
    advisorId: adv?.advisorId ?? null,
    advisorName: adv?.advisorName ?? null,
    defenseDate: params.defenseDate,
    startTime: params.startTime,
    endTime: params.endTime,
    mode: params.mode,
    roomId: params.mode === 'IN_PERSON' ? params.roomId ?? null : null,
    onlineMeetingLink: params.mode === 'ONLINE' ? params.onlineMeetingLink ?? null : null,
    examinerIds: candidateExaminerIds,
  };

  const check = validateDefenseSchedule(
    candidateSlot,
    ctx.existingSlots,
    proj?.defenseQualificationStatus ?? 'PENDING'
  );

  // Per-room availability for this date & time window
  const roomAvailability = ctx.rooms.map((rm) => {
    const conflicting = ctx.existingSlots.find(
      (s) =>
        s.status !== 'CANCELLED' &&
        s.id !== params.excludeDefenseId &&
        s.defenseDate === params.defenseDate &&
        s.mode === 'IN_PERSON' &&
        s.roomId === rm.id &&
        s.startTime < params.endTime &&
        params.startTime < s.endTime
    );
    return {
      roomId: rm.id,
      roomCode: rm.roomCode,
      building: rm.building,
      available: !conflicting,
      conflictReason: conflicting
        ? `Booked by ${conflicting.projectCode ?? 'another team'} (${conflicting.startTime}–${conflicting.endTime})`
        : null,
    };
  });

  // Per-examiner availability
  const examinerAvailability = ctx.allExaminers.map((ex) => {
    const conflicting = ctx.existingSlots.find(
      (s) =>
        s.status !== 'CANCELLED' &&
        s.id !== params.excludeDefenseId &&
        s.defenseDate === params.defenseDate &&
        s.examinerIds.includes(ex.id) &&
        s.startTime < params.endTime &&
        params.startTime < s.endTime
    );
    const samePersonAsAdvisor = Boolean(adv && ex.userId === adv.advisorUserId);
    return {
      examinerId: ex.id,
      fullName: ex.fullName,
      affiliation: ex.affiliation,
      available: !conflicting && !samePersonAsAdvisor,
      conflictReason: samePersonAsAdvisor
        ? 'Serves as project supervisor'
        : conflicting
        ? `Assigned to ${conflicting.projectCode ?? 'another team'} (${conflicting.startTime}–${conflicting.endTime})`
        : null,
    };
  });

  // Supervisor availability
  const supervisorConflict = adv
    ? ctx.existingSlots.find(
        (s) =>
          s.status !== 'CANCELLED' &&
          s.id !== params.excludeDefenseId &&
          s.defenseDate === params.defenseDate &&
          s.advisorId === adv.advisorId &&
          s.startTime < params.endTime &&
          params.startTime < s.endTime
      )
    : undefined;

  return {
    proj,
    adv,
    ctx,
    cfg,
    candidateExaminerIds,
    valid: check.valid,
    conflicts: check.conflicts,
    conflictDetails: check.conflictDetails,
    roomAvailability,
    examinerAvailability,
    supervisorStatus: {
      advisorId: adv?.advisorId ?? null,
      advisorName: adv?.advisorName ?? null,
      available: !supervisorConflict,
      conflictReason: supervisorConflict
        ? `Supervising ${supervisorConflict.projectCode ?? 'another project'} (${supervisorConflict.startTime}–${supervisorConflict.endTime})`
        : null,
    },
  };
}

defenseAndAdminRoutes.get(
  '/defenses/availability',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    try {
      const projectId = Number(req.query.projectId);
      const defenseDate = String(req.query.defenseDate || '');
      const startTime = String(req.query.startTime || '');
      const policy = await getPolicyMap();
      const cfg = resolveInstitutionConfig(policy);
      const endTime = String(
        req.query.endTime || addMinutesToTime(startTime, cfg.defaultDefenseDurationMinutes)
      );
      const mode = String(req.query.mode || 'IN_PERSON').toUpperCase();
      const roomId = req.query.roomId ? Number(req.query.roomId) : null;
      const excludeDefenseId = req.query.excludeDefenseId
        ? Number(req.query.excludeDefenseId)
        : undefined;
      const examinerIds = String(req.query.examinerIds || '')
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);

      if (!Number.isInteger(projectId) || !defenseDate || !startTime) {
        return res.status(400).json({ error: 'projectId, defenseDate, and startTime are required.' });
      }

      const availability = await evaluateSlotAvailability({
        projectId,
        defenseDate,
        startTime,
        endTime,
        mode,
        roomId,
        onlineMeetingLink:
          mode === 'ONLINE' ? String(req.query.onlineMeetingLink || 'https://meet.dbu.edu.et/check') : null,
        examinerIds,
        excludeDefenseId,
      });

      return res.json({
        valid: availability.valid,
        conflicts: availability.conflicts,
        conflictDetails: availability.conflictDetails,
        rooms: availability.roomAvailability,
        examiners: availability.examinerAvailability,
        supervisor: availability.supervisorStatus,
        defaultDefenseDurationMinutes: cfg.defaultDefenseDurationMinutes,
      });
    } catch (error) {
      console.error('Availability check failed:', error);
      return res.status(500).json({ error: 'Unable to check defense availability.' });
    }
  }
);

defenseAndAdminRoutes.get(
  '/defenses/:id/availability',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const defenseId = Number(req.params.id);
    if (!Number.isInteger(defenseId) || defenseId <= 0) {
      return res.status(400).json({ error: 'Invalid defense ID.' });
    }
    try {
      const existing = await db.select().from(defenses).where(eq(defenses.id, defenseId)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Defense not found.' });
      const d = existing[0];
      const defenseDate = String(req.query.defenseDate || d.defenseDate);
      const startTime = String(req.query.startTime || d.startTime);
      const endTime = String(req.query.endTime || d.endTime);
      const mode = String(req.query.mode || d.mode).toUpperCase();
      const roomId = req.query.roomId ? Number(req.query.roomId) : d.roomId;

      const availability = await evaluateSlotAvailability({
        projectId: d.projectId,
        defenseDate,
        startTime,
        endTime,
        mode,
        roomId,
        onlineMeetingLink: d.onlineMeetingLink,
        examinerIds: [],
        excludeDefenseId: defenseId,
      });

      return res.json({
        defenseId,
        valid: availability.valid,
        conflicts: availability.conflicts,
        conflictDetails: availability.conflictDetails,
        rooms: availability.roomAvailability,
        examiners: availability.examinerAvailability,
        supervisor: availability.supervisorStatus,
      });
    } catch (error) {
      console.error('Defense ID availability check failed:', error);
      return res.status(500).json({ error: 'Unable to evaluate availability.' });
    }
  }
);

const scheduleDefenseSchema = z.object({
  projectId: z.number().int().positive(),
  defenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm format.'),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm format.')
    .optional(),
  mode: z.enum(['IN_PERSON', 'ONLINE']),
  roomId: z.number().int().positive().optional().nullable(),
  onlineMeetingLink: z.string().max(300).optional().nullable(),
  examinerId: z.number().int().positive().optional().nullable(),
  examinerIds: z.array(z.number().int().positive()).optional(),
  notes: z.string().max(800).optional().nullable(),
});

defenseAndAdminRoutes.post(
  '/defenses',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = scheduleDefenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid defense schedule.' });
    }
    try {
      const policy = await getPolicyMap();
      const cfg = resolveInstitutionConfig(policy);
      const endTime =
        parsed.data.endTime ??
        addMinutesToTime(parsed.data.startTime, cfg.defaultDefenseDurationMinutes);

      const requestedExaminerIds = [
        ...new Set([
          ...(parsed.data.examinerIds ?? []),
          ...(parsed.data.examinerId ? [parsed.data.examinerId] : []),
        ]),
      ];

      const check = await evaluateSlotAvailability({
        projectId: parsed.data.projectId,
        defenseDate: parsed.data.defenseDate,
        startTime: parsed.data.startTime,
        endTime,
        mode: parsed.data.mode,
        roomId: parsed.data.roomId,
        onlineMeetingLink: parsed.data.onlineMeetingLink,
        examinerIds: requestedExaminerIds,
      });

      if (!check.proj) {
        return res.status(404).json({ error: 'Project not found.' });
      }

      if (!check.valid) {
        return res.status(409).json({
          error: check.conflicts[0],
          conflicts: check.conflicts,
          conflictDetails: check.conflictDetails,
        });
      }

      const created = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(defenses)
          .values({
            projectId: parsed.data.projectId,
            defenseDate: parsed.data.defenseDate,
            startTime: parsed.data.startTime,
            endTime,
            mode: parsed.data.mode,
            roomId: parsed.data.mode === 'IN_PERSON' ? parsed.data.roomId ?? null : null,
            onlineMeetingLink:
              parsed.data.mode === 'ONLINE' ? parsed.data.onlineMeetingLink?.trim() ?? null : null,
            status: 'SCHEDULED',
            scheduledByUserId: req.authUser.id,
            notes: parsed.data.notes?.trim() ?? null,
          })
          .returning();

        const existingAssignedIds = new Set(
          (check.ctx.examinersByProject.get(parsed.data.projectId) ?? []).map((e) => e.examinerId)
        );
        for (const exId of requestedExaminerIds) {
          if (!existingAssignedIds.has(exId)) {
            await tx.insert(examinerAssignments).values({
              projectId: parsed.data.projectId,
              defenseId: inserted.id,
              examinerId: exId,
              assignedByUserId: req.authUser.id,
              isActive: true,
            });
          } else {
            await tx
              .update(examinerAssignments)
              .set({ defenseId: inserted.id })
              .where(
                and(
                  eq(examinerAssignments.projectId, parsed.data.projectId),
                  eq(examinerAssignments.examinerId, exId),
                  eq(examinerAssignments.isActive, true)
                )
              );
          }
        }

        await tx
          .update(projects)
          .set({ status: 'DEFENSE_SCHEDULED', updatedAt: new Date() })
          .where(eq(projects.id, parsed.data.projectId));

        return inserted;
      });

      const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
      const room = parsed.data.roomId ? check.ctx.roomMap.get(parsed.data.roomId) : null;
      const locationSummary =
        parsed.data.mode === 'IN_PERSON'
          ? `In-Person (${room ? `${room.roomCode}, ${room.building}` : `Room #${parsed.data.roomId}`})`
          : `Online (${parsed.data.onlineMeetingLink})`;

      // Notify students & advisor with ZERO examiner information (BR-06)
      await notifyUsers({
        userIds: [
          ...studentUserIds,
          ...(check.adv?.advisorUserId ? [check.adv.advisorUserId] : []),
        ],
        title: 'Defense Scheduled',
        message: `Defense for ${check.proj.projectCode} is scheduled on ${parsed.data.defenseDate} from ${parsed.data.startTime} to ${endTime} — ${locationSummary}.`,
        category: 'DEFENSE_SCHEDULED',
        relatedEntityType: 'defense',
        relatedEntityId: created.id,
      });

      // Notify assigned examiners separately
      if (check.candidateExaminerIds.length > 0) {
        const examinerUserRows = check.ctx.allExaminers
          .filter((e) => check.candidateExaminerIds.includes(e.id))
          .map((e) => e.userId);
        await notifyUsers({
          userIds: examinerUserRows,
          title: 'Panel Defense Scheduled',
          message: `You are assigned as examiner for ${check.proj.projectCode} on ${parsed.data.defenseDate} (${parsed.data.startTime}–${endTime}) — ${locationSummary}.`,
          category: 'DEFENSE_SCHEDULED',
          relatedEntityType: 'defense',
          relatedEntityId: created.id,
        });
      }

      await recordAuditLog({
        actor: req.authUser,
        action: 'DEFENSE_SCHEDULED',
        entityType: 'defense',
        entityId: created.id,
        newValue: `${check.proj.projectCode}: ${parsed.data.defenseDate} ${parsed.data.startTime}–${endTime} (${parsed.data.mode})`,
      });

      await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });

      return res.status(201).json({ defense: created });
    } catch (error) {
      console.error('Defense scheduling failed:', error);
      return res.status(500).json({ error: 'Unable to schedule defense.' });
    }
  }
);

const updateDefenseSchema = z.object({
  defenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm format.'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm format.'),
  mode: z.enum(['IN_PERSON', 'ONLINE']),
  roomId: z.number().int().positive().optional().nullable(),
  onlineMeetingLink: z.string().max(300).optional().nullable(),
  examinerIds: z.array(z.number().int().positive()).optional(),
  status: z.enum(['SCHEDULED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED']).default('RESCHEDULED'),
  notes: z.string().max(800).optional().nullable(),
});

defenseAndAdminRoutes.put(
  '/defenses/:id',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const defenseId = Number(req.params.id);
    if (!Number.isInteger(defenseId) || defenseId <= 0) {
      return res.status(400).json({ error: 'Invalid defense ID.' });
    }
    const parsed = updateDefenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid defense update.' });
    }

    try {
      const existingRows = await db.select().from(defenses).where(eq(defenses.id, defenseId)).limit(1);
      if (existingRows.length === 0) return res.status(404).json({ error: 'Defense not found.' });
      const prev = existingRows[0];

      const examinerIds = parsed.data.examinerIds ?? [];
      if (parsed.data.status !== 'CANCELLED') {
        const check = await evaluateSlotAvailability({
          projectId: prev.projectId,
          defenseDate: parsed.data.defenseDate,
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          mode: parsed.data.mode,
          roomId: parsed.data.roomId,
          onlineMeetingLink: parsed.data.onlineMeetingLink,
          examinerIds,
          excludeDefenseId: defenseId,
        });

        if (!check.valid) {
          return res.status(409).json({
            error: check.conflicts[0],
            conflicts: check.conflicts,
            conflictDetails: check.conflictDetails,
          });
        }
      }

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(defenses)
          .set({
            defenseDate: parsed.data.defenseDate,
            startTime: parsed.data.startTime,
            endTime: parsed.data.endTime,
            mode: parsed.data.mode,
            roomId: parsed.data.mode === 'IN_PERSON' ? parsed.data.roomId ?? null : null,
            onlineMeetingLink:
              parsed.data.mode === 'ONLINE' ? parsed.data.onlineMeetingLink?.trim() ?? null : null,
            status: parsed.data.status,
            notes: parsed.data.notes?.trim() ?? null,
            updatedAt: new Date(),
          })
          .where(eq(defenses.id, defenseId))
          .returning();

        if (parsed.data.examinerIds) {
          await tx
            .update(examinerAssignments)
            .set({ isActive: false })
            .where(eq(examinerAssignments.projectId, prev.projectId));

          for (const exId of [...new Set(parsed.data.examinerIds)]) {
            await tx.insert(examinerAssignments).values({
              projectId: prev.projectId,
              defenseId,
              examinerId: exId,
              assignedByUserId: req.authUser.id,
              isActive: true,
            });
          }
        }

        if (parsed.data.status === 'COMPLETED') {
          await tx
            .update(projects)
            .set({ status: 'DEFENSE_COMPLETED', updatedAt: new Date() })
            .where(eq(projects.id, prev.projectId));
        }

        return row;
      });

      const [studentUserIds, advRows] = await Promise.all([
        getProjectTeamStudentUserIds(prev.projectId),
        db
          .select({ userId: advisors.userId })
          .from(advisorAssignments)
          .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
          .where(
            and(
              eq(advisorAssignments.projectId, prev.projectId),
              eq(advisorAssignments.isActive, true)
            )
          ),
      ]);

      await notifyUsers({
        userIds: [...studentUserIds, ...advRows.map((a) => a.userId)],
        title: 'Defense Schedule Updated',
        message: `Defense updated: ${parsed.data.defenseDate} ${parsed.data.startTime}–${parsed.data.endTime} (${parsed.data.mode}, status: ${parsed.data.status}).`,
        category: 'DEFENSE_UPDATED',
        relatedEntityType: 'defense',
        relatedEntityId: defenseId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'DEFENSE_SCHEDULE_UPDATED',
        entityType: 'defense',
        entityId: defenseId,
        previousValue: `${prev.defenseDate} ${prev.startTime}–${prev.endTime}`,
        newValue: `${updated.defenseDate} ${updated.startTime}–${updated.endTime} (${updated.status})`,
      });

      return res.json({ defense: updated });
    } catch (error) {
      console.error('Defense update failed:', error);
      return res.status(500).json({ error: 'Unable to update defense schedule.' });
    }
  }
);

defenseAndAdminRoutes.put(
  '/defenses/:id/status',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const defenseId = Number(req.params.id);
    const status = String(req.body.status || '');
    if (!Number.isInteger(defenseId) || !['SCHEDULED', 'COMPLETED', 'RESCHEDULED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid defense status.' });
    }
    try {
      const [updated] = await db
        .update(defenses)
        .set({ status, updatedAt: new Date() })
        .where(eq(defenses.id, defenseId))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Defense not found.' });

      if (status === 'COMPLETED') {
        await db
          .update(projects)
          .set({ status: 'DEFENSE_COMPLETED', updatedAt: new Date() })
          .where(eq(projects.id, updated.projectId));
        await markMilestoneTypeCompletedForProjects([updated.projectId], 'DEFENSE');
      }

      const studentIds = await getProjectTeamStudentUserIds(updated.projectId);
      await notifyUsers({
        userIds: studentIds,
        title: `Defense Status: ${status}`,
        message: `Your defense scheduled on ${updated.defenseDate} (${updated.startTime}–${updated.endTime}) was marked as ${status}.`,
        category: 'DEFENSE_UPDATED',
        relatedEntityType: 'defense',
        relatedEntityId: defenseId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'DEFENSE_STATUS_UPDATED',
        entityType: 'defense',
        entityId: defenseId,
        newValue: status,
      });

      await recalculateProjectHealth({ projectIds: [updated.projectId], emitNotifications: false });

      return res.json({ defense: updated });
    } catch (error) {
      console.error('Defense status update failed:', error);
      return res.status(500).json({ error: 'Unable to update defense status.' });
    }
  }
);

// ======================== CONFIGURABLE RUBRIC & GRADE SCALE (SRS FR-99, FR-101, BR-15) ========================
async function loadActiveRubricAndScale(departmentId = null) {
  const allCriteria = await db
    .select()
    .from(rubricCriteria)
    .orderBy(asc(rubricCriteria.sortOrder), asc(rubricCriteria.id));
  const deptCriteria = departmentId
    ? allCriteria.filter((c) => c.departmentId === departmentId)
    : [];
  const defaultCriteria = allCriteria.filter((c) => c.departmentId === null);
  const activeCriteria =
    deptCriteria.length > 0
      ? deptCriteria
      : defaultCriteria.length > 0
      ? defaultCriteria
      : DEFAULT_SRS_RUBRIC_CRITERIA.map((c, idx) => ({ id: idx + 1, ...c, sortOrder: idx + 1 }));

  const allScales = await db
    .select()
    .from(gradeScales)
    .orderBy(asc(gradeScales.sortOrder), asc(gradeScales.id));
  const deptScales = departmentId
    ? allScales.filter((g) => g.departmentId === departmentId)
    : [];
  const defaultScales = allScales.filter((g) => g.departmentId === null);
  const activeGradeScale =
    deptScales.length > 0
      ? deptScales
      : defaultScales.length > 0
      ? defaultScales
      : DEFAULT_SRS_GRADE_SCALE.map((g, idx) => ({ id: idx + 1, ...g, sortOrder: idx + 1 }));

  return { activeCriteria, activeGradeScale };
}

defenseAndAdminRoutes.get('/rubric', requireAuth, async (req, res) => {
  try {
    const deptScope = getHeadDepartmentScope(req.authUser);
    const { activeCriteria } = await loadActiveRubricAndScale(deptScope);
    const policy = await getPolicyMap();
    return res.json({
      criteria: activeCriteria,
      totalWeight: Number(
        activeCriteria.reduce((acc, c) => acc + Number(c.weightPercent || 0), 0).toFixed(2)
      ),
      advisorSharePercent: Number(policy.advisor_evaluation_share_percent || 40),
      examinerSharePercent: Number(policy.examiner_evaluation_share_percent || 60),
    });
  } catch (error) {
    console.error('Rubric query failed:', error);
    return res.status(500).json({ error: 'Unable to load evaluation rubric.' });
  }
});

const updateRubricSchema = z.object({
  criteria: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(100),
        weightPercent: z.coerce.number().positive().max(100),
      })
    )
    .min(1)
    .max(20),
});

defenseAndAdminRoutes.put(
  '/rubric',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = updateRubricSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid rubric payload.' });
    }
    const validation = validateRubricWeights(parsed.data.criteria);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.reason });
    }
    try {
      const deptScope = getHeadDepartmentScope(req.authUser);
      await db.transaction(async (tx) => {
        if (deptScope) {
          await tx.delete(rubricCriteria).where(eq(rubricCriteria.departmentId, deptScope));
        } else {
          await tx.delete(rubricCriteria).where(isNull(rubricCriteria.departmentId));
        }
        await tx.insert(rubricCriteria).values(
          parsed.data.criteria.map((c, idx) => ({
            departmentId: deptScope ?? null,
            name: c.name.trim(),
            weightPercent: Number(c.weightPercent),
            sortOrder: idx + 1,
          }))
        );
      });
      await recordAuditLog({
        actor: req.authUser,
        action: 'RUBRIC_UPDATED',
        entityType: 'rubric',
        entityId: deptScope ?? 'global',
        newValue: `${parsed.data.criteria.length} criteria (total ${validation.totalWeight}%)`,
      });
      const { activeCriteria } = await loadActiveRubricAndScale(deptScope);
      return res.json({ criteria: activeCriteria, totalWeight: validation.totalWeight });
    } catch (error) {
      console.error('Rubric update failed:', error);
      return res.status(500).json({ error: 'Unable to save evaluation rubric.' });
    }
  }
);

defenseAndAdminRoutes.get('/grade-scale', requireAuth, async (req, res) => {
  try {
    const deptScope = getHeadDepartmentScope(req.authUser);
    const { activeGradeScale } = await loadActiveRubricAndScale(deptScope);
    return res.json({ gradeScale: activeGradeScale });
  } catch (error) {
    console.error('Grade scale query failed:', error);
    return res.status(500).json({ error: 'Unable to load grade scale.' });
  }
});

// ======================== EVALUATIONS ========================
defenseAndAdminRoutes.get('/evaluations', requireAuth, async (req, res) => {
  try {
    const u = req.authUser;
    const accessibleIds = await getAccessibleProjectIds(u);
    const policy = await getPolicyMap();
    const { activeGradeScale } = await loadActiveRubricAndScale(getHeadDepartmentScope(u));

    const rows = await db
      .select({
        id: evaluations.id,
        projectId: evaluations.projectId,
        defenseId: evaluations.defenseId,
        evaluatorRole: evaluations.evaluatorRole,
        technicalScore: evaluations.technicalScore,
        documentationScore: evaluations.documentationScore,
        presentationScore: evaluations.presentationScore,
        totalScore: evaluations.totalScore,
        criteriaScoresJson: evaluations.criteriaScoresJson,
        recommendation: evaluations.recommendation,
        comments: evaluations.comments,
        isPublished: evaluations.isPublished,
        publishedAt: evaluations.publishedAt,
        submittedAt: evaluations.submittedAt,
        evaluatorName: users.fullName,
        evaluatorAvatarUrl: users.avatarUrl,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        projectStatus: projects.status,
        resultsPublished: projects.resultsPublished,
      })
      .from(evaluations)
      .innerJoin(users, eq(evaluations.evaluatorUserId, users.id))
      .innerJoin(projects, eq(evaluations.projectId, projects.id))
      .orderBy(desc(evaluations.submittedAt));

    const scoped =
      accessibleIds === null ? rows : rows.filter((r) => accessibleIds.includes(r.projectId));

    const cfg = resolveInstitutionConfig(policy);

    // BR-06 & FR-102/103: Mask examiner identity & hide unpublished student scores until released
    const sanitized = scoped.map((r) => {
      let criteriaScores = null;
      if (r.criteriaScoresJson) {
        try {
          criteriaScores = JSON.parse(r.criteriaScoresJson);
        } catch {
          criteriaScores = null;
        }
      }
      const gradeMeta = resolveLetterGradeFromScale(r.totalScore, activeGradeScale);
      const base = {
        ...r,
        criteriaScores,
        letterGrade: gradeMeta.letterGrade,
        gradePoint: gradeMeta.gradePoint,
      };
      if (r.evaluatorRole === 'EXAMINER') {
        const defenseDone = ['DEFENSE_COMPLETED', 'COMPLETED', 'ARCHIVED'].includes(r.projectStatus);
        const visible = canUserViewExaminers(u, {
          revealExaminerAfterDefense: cfg.revealExaminerAfterDefense,
          supervisorCanViewExaminer: cfg.supervisorCanViewExaminer,
          defenseStatus: defenseDone ? 'COMPLETED' : 'SCHEDULED',
        });
        if (!visible) {
          base.evaluatorName = 'Defense Panel Examiner (Confidential)';
          base.evaluatorAvatarUrl = null;
        }
      }
      return base;
    });

    return res.json({ evaluations: sanitized });
  } catch (error) {
    console.error('Evaluations query failed:', error);
    return res.status(500).json({ error: 'Unable to load evaluations.' });
  }
});

const createEvaluationSchema = z.object({
  projectId: z.number().int().positive(),
  defenseId: z.number().int().positive().optional().nullable(),
  technicalScore: z.number().min(0).max(100).optional(),
  documentationScore: z.number().min(0).max(100).optional(),
  presentationScore: z.number().min(0).max(100).optional(),
  criteriaScores: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        score: z.coerce.number().min(0).max(100),
      })
    )
    .optional(),
  recommendation: z.enum([
    'PASS',
    'PASS_WITH_MINOR_REVISIONS',
    'PASS_WITH_MAJOR_REVISIONS',
    'FAIL',
  ]),
  comments: z.string().min(10, 'Please enter at least 10 characters of evaluation feedback.').max(2000),
});

defenseAndAdminRoutes.post(
  '/evaluations',
  requireAuth,
  requireRole('ADVISOR', 'EXAMINER', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createEvaluationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid evaluation.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to evaluate this project.' });
      }

      const [projRow] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, parsed.data.projectId))
        .limit(1);
      if (!projRow) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      // SRS FR-103 / BR-15: Locked results cannot be modified once published
      if (projRow.resultsPublished) {
        return res.status(409).json({
          error: 'FR-103 violation: Final evaluation results for this project have been published and locked.',
        });
      }

      const policy = await getPolicyMap();
      const { activeCriteria, activeGradeScale } = await loadActiveRubricAndScale(projRow.departmentId);

      let totalScore;
      let letterGrade;
      let technicalScore = parsed.data.technicalScore ?? 0;
      let documentationScore = parsed.data.documentationScore ?? 0;
      let presentationScore = parsed.data.presentationScore ?? 0;
      let criteriaScoresJson = null;

      if (parsed.data.criteriaScores && parsed.data.criteriaScores.length > 0) {
        const resRubric = computeRubricScore(
          parsed.data.criteriaScores,
          activeCriteria,
          activeGradeScale
        );
        totalScore = resRubric.totalScore;
        letterGrade = resRubric.letterGrade;
        criteriaScoresJson = JSON.stringify(parsed.data.criteriaScores);
        const avgOf = (keywords) => {
          const matched = parsed.data.criteriaScores.filter((item) =>
            keywords.some((kw) => item.name.toLowerCase().includes(kw))
          );
          if (matched.length === 0) return totalScore;
          return Number(
            (matched.reduce((a, b) => a + Number(b.score || 0), 0) / matched.length).toFixed(2)
          );
        };
        technicalScore = avgOf(['problem', 'requirement', 'design', 'implementation', 'testing']);
        documentationScore = avgOf(['literature', 'documentation']);
        presentationScore = avgOf(['presentation', 'q&a']);
      } else {
        let weights = { technical: 0.45, documentation: 0.3, presentation: 0.25 };
        try {
          if (policy.evaluation_weights_json) {
            weights = JSON.parse(policy.evaluation_weights_json);
          }
        } catch {
          // Fallback to default weights
        }
        const computed = computeWeightedEvaluationScore(
          technicalScore,
          documentationScore,
          presentationScore,
          weights
        );
        totalScore = computed.totalScore;
        letterGrade = resolveLetterGradeFromScale(totalScore, activeGradeScale).letterGrade;
      }

      const [created] = await db
        .insert(evaluations)
        .values({
          projectId: parsed.data.projectId,
          defenseId: parsed.data.defenseId ?? null,
          evaluatorUserId: req.authUser.id,
          evaluatorRole: req.authUser.role,
          technicalScore,
          documentationScore,
          presentationScore,
          totalScore,
          criteriaScoresJson,
          recommendation: parsed.data.recommendation,
          comments: parsed.data.comments.trim(),
        })
        .returning();

      // SRS FR-100: Compute composite score from Advisor share + Examiner share
      const projectEvals = await db
        .select({ evaluatorRole: evaluations.evaluatorRole, totalScore: evaluations.totalScore })
        .from(evaluations)
        .where(eq(evaluations.projectId, parsed.data.projectId));
      const advisorScores = projectEvals
        .filter((e) => e.evaluatorRole === 'ADVISOR')
        .map((e) => e.totalScore);
      const examinerScores = projectEvals
        .filter((e) => e.evaluatorRole === 'EXAMINER' || e.evaluatorRole === 'DEPARTMENT_HEAD')
        .map((e) => e.totalScore);
      const composite = computeCompositeProjectScore(
        advisorScores,
        examinerScores,
        Number(policy.advisor_evaluation_share_percent || 40),
        Number(policy.examiner_evaluation_share_percent || 60),
        activeGradeScale
      );

      // Update project final score & defense completion state
      if (req.authUser.role === 'EXAMINER' || req.authUser.role === 'DEPARTMENT_HEAD' || composite) {
        const nextStatus =
          req.authUser.role === 'ADVISOR'
            ? projRow.status
            : parsed.data.recommendation === 'FAIL'
            ? 'REVISION_REQUIRED'
            : 'DEFENSE_COMPLETED';
        await db
          .update(projects)
          .set({
            finalScore: composite?.totalScore ?? totalScore,
            finalGrade: composite?.letterGrade ?? letterGrade,
            status: nextStatus,
            updatedAt: new Date(),
          })
          .where(eq(projects.id, parsed.data.projectId));

        if (parsed.data.defenseId && req.authUser.role !== 'ADVISOR') {
          await db
            .update(defenses)
            .set({ status: 'COMPLETED', updatedAt: new Date() })
            .where(eq(defenses.id, parsed.data.defenseId));
        }
        if (nextStatus === 'DEFENSE_COMPLETED') {
          await markMilestoneTypeCompletedForProjects([parsed.data.projectId], 'DEFENSE');
        }
        await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });
      }

      const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
      await notifyUsers({
        userIds: studentUserIds,
        title: 'Project Evaluation Submitted',
        message: `A ${req.authUser.role.toLowerCase()} evaluation has been recorded (Recommendation: ${parsed.data.recommendation.replace(/_/g, ' ')}). Final results will be visible once published by the Department Head.`,
        category: 'EVALUATION_SUBMITTED',
        relatedEntityType: 'project',
        relatedEntityId: parsed.data.projectId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'EVALUATION_SUBMITTED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `${totalScore}/100 (${letterGrade}) — ${parsed.data.recommendation}`,
      });

      return res.status(201).json({ evaluation: created, letterGrade, composite });
    } catch (error) {
      console.error('Evaluation submission failed:', error);
      return res.status(500).json({ error: 'Unable to submit evaluation.' });
    }
  }
);

// SRS FR-102 & FR-103 / UC-24: Publish and permanently lock final project evaluation results
defenseAndAdminRoutes.post(
  '/projects/:id/publish-results',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }
    try {
      const [proj] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
      if (!proj) return res.status(404).json({ error: 'Project not found.' });
      const headScope = getHeadDepartmentScope(req.authUser);
      if (headScope && proj.departmentId !== headScope) {
        return res.status(403).json({
          error: 'FR-87: You can only publish results for projects in your assigned department.',
        });
      }
      if (proj.resultsPublished) {
        return res.status(409).json({ error: 'Final results for this project are already published and locked.' });
      }
      const projEvals = await db.select().from(evaluations).where(eq(evaluations.projectId, projectId));
      if (projEvals.length === 0) {
        return res.status(400).json({ error: 'Cannot publish results before at least one evaluation is recorded.' });
      }

      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(evaluations)
          .set({ isPublished: true, publishedAt: now, publishedByUserId: req.authUser.id })
          .where(eq(evaluations.projectId, projectId));
        await tx
          .update(projects)
          .set({
            resultsPublished: true,
            resultsPublishedAt: now,
            status: 'COMPLETED',
            updatedAt: now,
          })
          .where(eq(projects.id, projectId));
      });

      const studentUserIds = await getProjectTeamStudentUserIds(projectId);
      const advRows = await db
        .select({ userId: advisors.userId })
        .from(advisorAssignments)
        .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
        .where(and(eq(advisorAssignments.projectId, projectId), eq(advisorAssignments.isActive, true)));

      await notifyUsers({
        userIds: [...new Set([...studentUserIds, ...advRows.map((a) => a.userId)])],
        title: 'Final Project Results Published',
        message: `Final evaluation results for ${proj.projectCode} have been officially published and locked (${proj.finalScore ?? '—'}/100, Grade ${proj.finalGrade ?? '—'}).`,
        category: 'EVALUATION_SUBMITTED',
        relatedEntityType: 'project',
        relatedEntityId: projectId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'RESULTS_PUBLISHED_AND_LOCKED',
        entityType: 'project',
        entityId: projectId,
        previousValue: proj.status,
        newValue: `COMPLETED — Published ${proj.finalScore ?? '—'}/100 (${proj.finalGrade ?? '—'})`,
      });

      return res.json({
        ok: true,
        projectId,
        resultsPublished: true,
        finalScore: proj.finalScore,
        finalGrade: proj.finalGrade,
      });
    } catch (error) {
      console.error('Publish results failed:', error);
      return res.status(500).json({ error: 'Unable to publish and lock final results.' });
    }
  }
);

// ======================== NOTIFICATIONS ========================
defenseAndAdminRoutes.get('/notifications', requireAuth, async (req, res) => {
  try {
    const filter = String(req.query.filter || 'all').toLowerCase();
    const limitParam = Math.min(100, Math.max(5, Number(req.query.limit || 60)));

    const rows = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, req.authUser.id), isNull(notifications.archivedAt)))
      .orderBy(desc(notifications.createdAt))
      .limit(limitParam);

    const unreadCount = rows.filter((r) => !r.isRead).length;
    const filtered = filter === 'unread' ? rows.filter((r) => !r.isRead) : rows;
    return res.json({ notifications: filtered, unreadCount });
  } catch (error) {
    console.error('Notifications query failed:', error);
    return res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

async function handleMarkNotificationRead(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid ID.' });
  try {
    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser.id)));
    return res.json({ ok: true });
  } catch (error) {
    console.error('Notification mark read failed:', error);
    return res.status(500).json({ error: 'Unable to update notification.' });
  }
}

async function handleMarkAllNotificationsRead(req, res) {
  try {
    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.userId, req.authUser.id), eq(notifications.isRead, false)));
    return res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications failed:', error);
    return res.status(500).json({ error: 'Unable to update notifications.' });
  }
}

defenseAndAdminRoutes.put('/notifications/:id/read', requireAuth, handleMarkNotificationRead);
defenseAndAdminRoutes.patch('/notifications/:id/read', requireAuth, handleMarkNotificationRead);
defenseAndAdminRoutes.put('/notifications/read-all', requireAuth, handleMarkAllNotificationsRead);
defenseAndAdminRoutes.patch('/notifications/read-all', requireAuth, handleMarkAllNotificationsRead);

defenseAndAdminRoutes.patch('/notifications/:id/archive', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid ID.' });
  try {
    await db
      .update(notifications)
      .set({ archivedAt: new Date(), isRead: true, readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser.id)));
    return res.json({ ok: true });
  } catch (error) {
    console.error('Archive notification failed:', error);
    return res.status(500).json({ error: 'Unable to archive notification.' });
  }
});

defenseAndAdminRoutes.delete('/notifications/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid ID.' });
  try {
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser.id)));
    return res.json({ ok: true });
  } catch (error) {
    console.error('Delete notification failed:', error);
    return res.status(500).json({ error: 'Unable to delete notification.' });
  }
});

// ======================== REPORTS (9 TYPES + FILTERS + CSV/PDF EXPORT — SRS FR-108) ========================
async function generateReportRows(query, authUser) {
  const reportType = String(query.type || 'PROJECT_PROGRESS');
  const academicYear = String(query.academicYear || '');
  const departmentId = query.departmentId
    ? Number(query.departmentId)
    : getHeadDepartmentScope(authUser);
  const projectStatus = String(query.projectStatus || '');
  const defenseStatus = String(query.defenseStatus || '');

  const allDepts = await db.select().from(departments);
  const deptMap = new Map(allDepts.map((d) => [d.id, d.name]));

  if (reportType === 'STUDENT_REPORT') {
    const rows = await db
      .select({
        studentNumber: students.studentNumber,
        fullName: users.fullName,
        email: users.email,
        program: students.program,
        academicYear: students.academicYear,
        gpa: students.gpa,
        departmentId: users.departmentId,
      })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id));

    return {
      reportType,
      rows: rows
        .filter((r) => (!academicYear || r.academicYear === academicYear) && (!departmentId || r.departmentId === departmentId))
        .map((r) => ({
          StudentID: r.studentNumber,
          Name: r.fullName,
          Email: r.email,
          Department: r.departmentId ? deptMap.get(r.departmentId) : '—',
          Program: r.program,
          AcademicYear: r.academicYear,
          GPA: r.gpa.toFixed(2),
        })),
    };
  }

  if (reportType === 'ADVISOR_WORKLOAD') {
    const policy = await getPolicyMap();
    const advRows = await db
      .select({
        id: advisors.id,
        staffNumber: advisors.staffNumber,
        fullName: users.fullName,
        academicRank: advisors.academicRank,
        teachingCreditHours: advisors.teachingCreditHours,
        maxTeamCapacity: advisors.maxTeamCapacity,
        departmentId: users.departmentId,
      })
      .from(advisors)
      .innerJoin(users, eq(advisors.userId, users.id));
    const assigns = await db.select().from(advisorAssignments).where(eq(advisorAssignments.isActive, true));

    return {
      reportType,
      rows: advRows
        .filter((a) => !departmentId || a.departmentId === departmentId)
        .map((a) => {
          const count = assigns.filter((x) => x.advisorId === a.id).length;
          const w = calculateAdvisorWorkload(a.teachingCreditHours, count, a.maxTeamCapacity, {
            creditHoursPerSupervisedTeam: Number(policy.workload_credit_hours_per_team || 1.5),
            maxCombinedCreditHours: Number(policy.workload_max_combined_credits || 15),
          });
          return {
            StaffNumber: a.staffNumber,
            Advisor: a.fullName,
            Department: a.departmentId ? deptMap.get(a.departmentId) : '—',
            Rank: a.academicRank,
            SupervisedTeams: count,
            MaxCapacity: a.maxTeamCapacity,
            TeachingCredits: a.teachingCreditHours,
            TotalCredits: w.totalCreditHours,
            Status: w.isOverloaded ? 'Overloaded' : 'Nominal',
          };
        }),
    };
  }

  if (reportType === 'PLAGIARISM_REPORT') {
    const rows = await db
      .select({
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        departmentId: projects.departmentId,
        academicYear: projects.academicYear,
        documentLabel: plagiarismChecks.documentLabel,
        checkDate: plagiarismChecks.checkDate,
        similarityPercent: plagiarismChecks.similarityPercent,
        status: plagiarismChecks.status,
        entryMethod: plagiarismChecks.entryMethod,
        reportReference: plagiarismChecks.reportReference,
      })
      .from(plagiarismChecks)
      .innerJoin(projects, eq(plagiarismChecks.projectId, projects.id));

    return {
      reportType,
      rows: rows
        .filter((r) => (!academicYear || r.academicYear === academicYear) && (!departmentId || r.departmentId === departmentId))
        .map((r) => ({
          ProjectCode: r.projectCode,
          Project: r.projectTitle,
          Document: r.documentLabel,
          CheckDate: r.checkDate,
          SimilarityPct: `${r.similarityPercent}%`,
          Status: r.status,
          EntryMethod: r.entryMethod,
          Reference: r.reportReference,
        })),
    };
  }

  if (reportType === 'DEFENSE_SCHEDULE') {
    const rows = await db
      .select({
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        departmentId: projects.departmentId,
        academicYear: projects.academicYear,
        defenseDate: defenses.defenseDate,
        startTime: defenses.startTime,
        endTime: defenses.endTime,
        mode: defenses.mode,
        roomId: defenses.roomId,
        onlineMeetingLink: defenses.onlineMeetingLink,
        status: defenses.status,
      })
      .from(defenses)
      .innerJoin(projects, eq(defenses.projectId, projects.id));
    const rooms = await db.select().from(defenseRooms);
    const roomMap = new Map(rooms.map((rm) => [rm.id, `${rm.roomCode} (${rm.building})`]));

    return {
      reportType,
      rows: rows
        .filter(
          (r) =>
            (!academicYear || r.academicYear === academicYear) &&
            (!departmentId || r.departmentId === departmentId) &&
            (!defenseStatus || r.status === defenseStatus)
        )
        .map((r) => ({
          ProjectCode: r.projectCode,
          Project: r.projectTitle,
          Date: r.defenseDate,
          Time: `${r.startTime}–${r.endTime}`,
          Mode: r.mode,
          VenueOrLink: r.mode === 'IN_PERSON' ? (r.roomId ? roomMap.get(r.roomId) : 'TBA') : r.onlineMeetingLink || 'Online',
          Status: r.status,
        })),
    };
  }

  if (reportType === 'PROPOSAL_STATUS') {
    const rows = await db
      .select({
        projectCode: projects.projectCode,
        academicYear: projects.academicYear,
        departmentId: projects.departmentId,
        versionNumber: proposals.versionNumber,
        title: proposals.title,
        status: proposals.status,
        submittedAt: proposals.submittedAt,
      })
      .from(proposals)
      .innerJoin(projects, eq(proposals.projectId, projects.id));

    return {
      reportType,
      rows: rows
        .filter((r) => (!academicYear || r.academicYear === academicYear) && (!departmentId || r.departmentId === departmentId))
        .map((r) => ({
          ProjectCode: r.projectCode,
          Version: `v${r.versionNumber}`,
          ProposedTitle: r.title,
          Department: deptMap.get(r.departmentId) ?? '—',
          Status: r.status,
          SubmittedDate: r.submittedAt.toISOString().slice(0, 10),
        })),
    };
  }

  const projRows = await db
    .select({
      projectCode: projects.projectCode,
      title: projects.title,
      academicYear: projects.academicYear,
      departmentId: projects.departmentId,
      status: projects.status,
      progressPercentage: projects.progressPercentage,
      qualification: projects.defenseQualificationStatus,
      finalScore: projects.finalScore,
      finalGrade: projects.finalGrade,
      resultsPublished: projects.resultsPublished,
      teamCode: projectTeams.teamCode,
      teamName: projectTeams.name,
    })
    .from(projects)
    .innerJoin(projectTeams, eq(projects.teamId, projectTeams.id));

  return {
    reportType,
    rows: projRows
      .filter(
        (r) =>
          (!academicYear || r.academicYear === academicYear) &&
          (!departmentId || r.departmentId === departmentId) &&
          (!projectStatus || r.status === projectStatus)
      )
      .map((r) => ({
        ProjectCode: r.projectCode,
        Team: `${r.teamCode} (${r.teamName})`,
        ProjectTitle: r.title,
        Department: deptMap.get(r.departmentId) ?? '—',
        Status: r.status,
        Progress: `${r.progressPercentage}%`,
        DefenseQualification: r.qualification,
        FinalResult: r.finalScore != null ? `${r.finalScore} (${r.finalGrade})${r.resultsPublished ? ' [Locked]' : ''}` : 'Pending',
      })),
  };
}

defenseAndAdminRoutes.get(
  '/reports',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    try {
      const result = await generateReportRows(req.query, req.authUser);
      return res.json(result);
    } catch (error) {
      console.error('Report generation failed:', error);
      return res.status(500).json({ error: 'Unable to generate report.' });
    }
  }
);

defenseAndAdminRoutes.get(
  '/reports/export',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    try {
      const format = String(req.query.format || 'csv').toLowerCase();
      const { reportType, rows } = await generateReportRows(req.query, req.authUser);
      const safeName = reportType.toLowerCase().replace(/[^a-z0-9_]+/g, '_');

      if (format === 'pdf') {
        const pdfBuffer = buildPdfReport({
          title: `DBU ProjectFlow — ${reportType.replace(/_/g, ' ')}`,
          subtitle: `Academic Year: ${req.query.academicYear || 'All'} | Records: ${rows.length}`,
          rows,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
        return res.send(pdfBuffer);
      }

      const csvText = buildCsvReport(rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.csv"`);
      return res.send(csvText);
    } catch (error) {
      console.error('Report export failed:', error);
      return res.status(500).json({ error: 'Unable to export report.' });
    }
  }
);

// ======================== AUDIT LOGS & CONFIGURABLE SETTINGS ========================
defenseAndAdminRoutes.get(
  '/audit-logs',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (_req, res) => {
    try {
      const logs = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      return res.json({ auditLogs: logs });
    } catch (error) {
      console.error('Audit logs query failed:', error);
      return res.status(500).json({ error: 'Unable to load audit logs.' });
    }
  }
);

defenseAndAdminRoutes.get('/settings', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(systemSettings);
    return res.json({ settings: rows });
  } catch (error) {
    console.error('Settings query failed:', error);
    return res.status(500).json({ error: 'Unable to load system settings.' });
  }
});

const updateSettingSchema = z.object({
  settingValue: z.string().min(1).max(400),
});

defenseAndAdminRoutes.put(
  '/settings/:key',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = updateSettingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Setting value cannot be empty.' });
    }
    try {
      const existing = await db
        .select()
        .from(systemSettings)
        .where(eq(systemSettings.settingKey, req.params.key))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Setting key not found.' });
      }
      const [updated] = await db
        .update(systemSettings)
        .set({
          settingValue: parsed.data.settingValue.trim(),
          updatedAt: new Date(),
        })
        .where(eq(systemSettings.settingKey, req.params.key))
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'POLICY_SETTING_UPDATED',
        entityType: 'system_setting',
        entityId: req.params.key,
        previousValue: existing[0].settingValue,
        newValue: parsed.data.settingValue.trim(),
      });

      return res.json({ setting: updated });
    } catch (error) {
      console.error('Setting update failed:', error);
      return res.status(500).json({ error: 'Unable to update policy setting.' });
    }
  }
);
