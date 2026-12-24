import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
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
import { canAccessProject, getAccessibleProjectIds } from '../services/projectAccess.js';
import {
  ensureDefaultMilestonesForProject,
  markMilestoneTypeCompletedForProjects,
} from '../services/deadlineService.js';
import { recalculateProjectHealth } from '../services/projectHealthService.js';
import {
  ALL_PROJECT_STATUSES,
  calculateAdvisorWorkload,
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

      const studentRows = await db
        .select({
          id: students.id,
          userId: students.userId,
          studentNumber: students.studentNumber,
          academicYear: students.academicYear,
          program: students.program,
          gpa: students.gpa,
          fullName: users.fullName,
          email: users.email,
          avatarUrl: users.avatarUrl,
          departmentId: users.departmentId,
          isActive: users.isActive,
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
        .filter((s) => allowedTeamIds === null || (s.teamId !== null && allowedTeamIds.has(s.teamId)));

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
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(users.isActive, true));

      const memberships = await db.select({ studentId: teamMembers.studentId }).from(teamMembers);
      const assignedSet = new Set(memberships.map((m) => m.studentId));
      const deptRows = await db.select().from(departments);
      const deptMap = new Map(deptRows.map((d) => [d.id, d]));

      const available = studentRows
        .filter((s) => !assignedSet.has(s.id))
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
      const email = parsed.data.email.trim().toLowerCase();
      const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'A user with this email already exists.' });
      }
      const initialPassword =
        parsed.data.initialPassword || crypto.randomBytes(18).toString('base64url');
      const passwordHash = await bcrypt.hash(initialPassword, 10);
      const [newUser] = await db
        .insert(users)
        .values({
          uid: `local-${crypto.randomUUID()}`,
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
          studentNumber: parsed.data.studentNumber.trim().toUpperCase(),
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
    if (u.role === 'STUDENT') {
      const myMember = allMembers.find((m) => m.studentId === u.studentId);
      visibleTeams = myMember ? allTeams.filter((t) => t.id === myMember.teamId) : [];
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
          message: `${u.fullName} formed team ${createdTeam.name} (${createdTeam.teamCode}) with ${requestedIds.length} students.`,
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

      await notifyUsers({
        userIds: headUsers.map((h) => h.id),
        title: `Proposal v${nextVersion} Submitted`,
        message: `New project proposal "${created.title}" submitted for departmental review.`,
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
      const email = parsed.data.email.trim().toLowerCase();
      const exists = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (exists.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      const passwordHash = await bcrypt.hash(crypto.randomBytes(18).toString('base64url'), 10);
      const [u] = await db
        .insert(users)
        .values({
          uid: `local-${crypto.randomUUID()}`,
          email,
          passwordHash,
          fullName: parsed.data.fullName.trim(),
          role: 'ADVISOR',
          departmentId: parsed.data.departmentId,
          officeLocation: parsed.data.officeLocation ?? null,
          emailVerified: true,
        })
        .returning();

      const [adv] = await db
        .insert(advisors)
        .values({
          userId: u.id,
          staffNumber: parsed.data.staffNumber.trim().toUpperCase(),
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

      if (['PROPOSAL_APPROVED', 'TEAM_FORMATION', 'PROPOSAL_SUBMITTED'].includes(proj[0].status)) {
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
