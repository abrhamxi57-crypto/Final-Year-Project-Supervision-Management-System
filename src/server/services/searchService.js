import { and, eq, ilike, inArray, or } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  defenseRooms,
  defenses,
  departments,
  documentVersions,
  projectDocuments,
  projectMilestones,
  projectTeams,
  projects,
  students,
  supervisionMeetings,
  teamMembers,
  users,
} from '../../db/schema.js';
import { getAccessibleProjectIds } from './projectAccess.js';

function computeRelevanceScore(
  query,
  code,
  title,
  secondary
) {
  const q = query.trim().toLowerCase();
  const c = code.toLowerCase();
  const t = title.toLowerCase();
  const s = secondary.toLowerCase();

  let score = 0;
  if (c === q) score += 120;
  else if (c.startsWith(q)) score += 75;
  else if (c.includes(q)) score += 45;

  if (t === q) score += 100;
  else if (t.startsWith(q)) score += 65;
  else if (t.includes(q)) score += 40;

  if (s.includes(q)) score += 20;
  return score;
}

function resolveEntityRoute(role, entityType) {
  if (role === 'DEPARTMENT_HEAD') {
    switch (entityType) {
      case 'PROJECTS':
        return '/admin/projects';
      case 'STUDENTS':
        return '/admin/students';
      case 'ADVISORS':
        return '/admin/advisors';
      case 'TEAMS':
        return '/admin/teams';
      case 'MILESTONES':
        return '/admin/milestones';
      case 'DOCUMENTS':
        return '/admin/progress';
      case 'MEETINGS':
        return '/admin/progress';
      case 'DEFENSES':
        return '/admin/defenses';
    }
  }
  if (role === 'ADVISOR') {
    switch (entityType) {
      case 'PROJECTS':
      case 'TEAMS':
      case 'STUDENTS':
        return '/advisor/teams';
      case 'MILESTONES':
        return '/advisor/milestones';
      case 'DOCUMENTS':
        return '/advisor/documents';
      case 'MEETINGS':
        return '/advisor/meetings';
      case 'DEFENSES':
        return '/advisor/qualification';
      case 'ADVISORS':
        return '/advisor/profile';
    }
  }
  if (role === 'EXAMINER') {
    switch (entityType) {
      case 'PROJECTS':
      case 'TEAMS':
      case 'STUDENTS':
        return '/examiner/projects';
      case 'DOCUMENTS':
        return '/examiner/documents';
      case 'DEFENSES':
        return '/examiner/defenses';
      default:
        return '/examiner/dashboard';
    }
  }
  // STUDENT
  switch (entityType) {
    case 'PROJECTS':
      return '/student/project';
    case 'STUDENTS':
    case 'TEAMS':
      return '/student/team';
    case 'ADVISORS':
      return '/student/advisor';
    case 'MILESTONES':
      return '/student/milestones';
    case 'DOCUMENTS':
      return '/student/documents';
    case 'MEETINGS':
      return '/student/meetings';
    case 'DEFENSES':
      return '/student/defense';
  }
}

export async function performGlobalSearch(params) {
  const q = params.query.trim();
  const page = Math.max(1, Number(params.page || 1));
  const limit = Math.min(50, Math.max(1, Number(params.limit || 15)));
  const requestedType = params.type ? String(params.type).toUpperCase() : 'ALL';

  if (!q) {
    return {
      query: '',
      results: [],
      groupedCounts: {},
      pagination: { page, limit, total: 0, totalPages: 0 },
    };
  }

  const pattern = `%${q}%`;
  const accessibleIds = await getAccessibleProjectIds(params.user);

  // When a non-admin user has 0 accessible projects, check if STUDENT has an unassigned profile match only
  let allowedTeamIds = null;
  let allowedStudentIds = null;
  let allowedAdvisorIds = null;

  if (accessibleIds !== null) {
    if (accessibleIds.length === 0) {
      allowedTeamIds = [];
      allowedStudentIds = params.user.studentId ? [params.user.studentId] : [];
      allowedAdvisorIds = params.user.advisorId ? [params.user.advisorId] : [];
    } else {
      const [projRows, advRows] = await Promise.all([
        db
          .select({ teamId: projects.teamId })
          .from(projects)
          .where(inArray(projects.id, accessibleIds)),
        db
          .select({ advisorId: advisorAssignments.advisorId })
          .from(advisorAssignments)
          .where(
            and(
              inArray(advisorAssignments.projectId, accessibleIds),
              eq(advisorAssignments.isActive, true)
            )
          ),
      ]);
      allowedTeamIds = [...new Set(projRows.map((p) => p.teamId))];
      allowedAdvisorIds = [
        ...new Set([
          ...advRows.map((a) => a.advisorId),
          ...(params.user.advisorId ? [params.user.advisorId] : []),
        ]),
      ];

      if (allowedTeamIds.length > 0) {
        const tmRows = await db
          .select({ studentId: teamMembers.studentId })
          .from(teamMembers)
          .where(inArray(teamMembers.teamId, allowedTeamIds));
        allowedStudentIds = [...new Set(tmRows.map((t) => t.studentId))];
      } else {
        allowedStudentIds = [];
      }
    }
  }

  const items = [];

  // 1. Projects
  if (accessibleIds === null || accessibleIds.length > 0) {
    const projectMatches = await db
      .select({
        id: projects.id,
        projectCode: projects.projectCode,
        title: projects.title,
        abstract: projects.abstract,
        domain: projects.domain,
        keywords: projects.keywords,
        status: projects.status,
        departmentCode: departments.code,
      })
      .from(projects)
      .innerJoin(departments, eq(projects.departmentId, departments.id))
      .where(
        and(
          accessibleIds !== null ? inArray(projects.id, accessibleIds) : undefined,
          or(
            ilike(projects.projectCode, pattern),
            ilike(projects.title, pattern),
            ilike(projects.abstract, pattern),
            ilike(projects.domain, pattern),
            ilike(projects.keywords, pattern)
          )
        )
      )
      .limit(40);

    for (const p of projectMatches) {
      items.push({
        id: p.id,
        entityType: 'PROJECTS',
        codeOrIdentifier: p.projectCode,
        title: p.title,
        subtitle: `${p.departmentCode} · ${p.domain}`,
        snippet: p.abstract.slice(0, 120),
        route: resolveEntityRoute(params.user.role, 'PROJECTS'),
        relevanceScore: computeRelevanceScore(
          q,
          p.projectCode,
          p.title,
          `${p.keywords} ${p.domain} ${p.abstract}`
        ),
      });
    }
  }

  // 2. Students (permission-scoped: Students only see own/team, Advisors only their teams, Examiners only assigned teams)
  if (allowedStudentIds === null || allowedStudentIds.length > 0) {
    const stuMatches = await db
      .select({
        id: students.id,
        studentNumber: students.studentNumber,
        program: students.program,
        fullName: users.fullName,
        email: users.email,
      })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .where(
        and(
          allowedStudentIds !== null ? inArray(students.id, allowedStudentIds) : undefined,
          or(
            ilike(users.fullName, pattern),
            ilike(students.studentNumber, pattern),
            ilike(users.email, pattern)
          )
        )
      )
      .limit(30);

    for (const s of stuMatches) {
      items.push({
        id: s.id,
        entityType: 'STUDENTS',
        codeOrIdentifier: s.studentNumber,
        title: s.fullName,
        subtitle: `${s.program} · ${s.email}`,
        snippet: null,
        route: resolveEntityRoute(params.user.role, 'STUDENTS'),
        relevanceScore: computeRelevanceScore(q, s.studentNumber, s.fullName, s.email),
      });
    }
  }

  // 3. Advisors / Supervisors
  if (allowedAdvisorIds === null || allowedAdvisorIds.length > 0) {
    const advMatches = await db
      .select({
        id: advisors.id,
        staffNumber: advisors.staffNumber,
        academicRank: advisors.academicRank,
        specialization: advisors.specialization,
        fullName: users.fullName,
        email: users.email,
      })
      .from(advisors)
      .innerJoin(users, eq(advisors.userId, users.id))
      .where(
        and(
          allowedAdvisorIds !== null ? inArray(advisors.id, allowedAdvisorIds) : undefined,
          or(
            ilike(users.fullName, pattern),
            ilike(users.email, pattern),
            ilike(advisors.specialization, pattern),
            ilike(advisors.staffNumber, pattern)
          )
        )
      )
      .limit(30);

    for (const a of advMatches) {
      items.push({
        id: a.id,
        entityType: 'ADVISORS',
        codeOrIdentifier: a.staffNumber,
        title: a.fullName,
        subtitle: `${a.academicRank} · ${a.specialization}`,
        snippet: a.email,
        route: resolveEntityRoute(params.user.role, 'ADVISORS'),
        relevanceScore: computeRelevanceScore(
          q,
          a.staffNumber,
          a.fullName,
          `${a.specialization} ${a.email}`
        ),
      });
    }
  }

  // 4. Teams (including member name search)
  if (allowedTeamIds === null || allowedTeamIds.length > 0) {
    const teamMatches = await db
      .select({
        id: projectTeams.id,
        teamCode: projectTeams.teamCode,
        name: projectTeams.name,
        academicYear: projectTeams.academicYear,
      })
      .from(projectTeams)
      .where(
        and(
          allowedTeamIds !== null ? inArray(projectTeams.id, allowedTeamIds) : undefined,
          or(ilike(projectTeams.teamCode, pattern), ilike(projectTeams.name, pattern))
        )
      )
      .limit(20);

    for (const t of teamMatches) {
      items.push({
        id: t.id,
        entityType: 'TEAMS',
        codeOrIdentifier: t.teamCode,
        title: t.name,
        subtitle: `Project Team · ${t.academicYear}`,
        snippet: null,
        route: resolveEntityRoute(params.user.role, 'TEAMS'),
        relevanceScore: computeRelevanceScore(q, t.teamCode, t.name, t.academicYear),
      });
    }
  }

  // 5. Milestones, Documents, Meetings, Defenses (strictly project-scoped; zero examiner PII leaked!)
  if (accessibleIds === null || accessibleIds.length > 0) {
    const [milestoneMatches, docMatches, meetingMatches, defenseMatches] = await Promise.all([
      db
        .select({
          id: projectMilestones.id,
          title: projectMilestones.title,
          milestoneType: projectMilestones.milestoneType,
          dueDate: projectMilestones.dueDate,
          projectCode: projects.projectCode,
        })
        .from(projectMilestones)
        .innerJoin(projects, eq(projectMilestones.projectId, projects.id))
        .where(
          and(
            accessibleIds !== null ? inArray(projectMilestones.projectId, accessibleIds) : undefined,
            or(
              ilike(projectMilestones.title, pattern),
              ilike(projectMilestones.milestoneType, pattern),
              ilike(projects.projectCode, pattern)
            )
          )
        )
        .limit(25),
      db
        .select({
          id: projectDocuments.id,
          title: projectDocuments.title,
          category: projectDocuments.category,
          projectCode: projects.projectCode,
          filename: documentVersions.originalFilename,
        })
        .from(projectDocuments)
        .innerJoin(projects, eq(projectDocuments.projectId, projects.id))
        .leftJoin(documentVersions, eq(documentVersions.documentId, projectDocuments.id))
        .where(
          and(
            accessibleIds !== null ? inArray(projectDocuments.projectId, accessibleIds) : undefined,
            or(
              ilike(projectDocuments.title, pattern),
              ilike(projectDocuments.category, pattern),
              ilike(documentVersions.originalFilename, pattern)
            )
          )
        )
        .limit(25),
      db
        .select({
          id: supervisionMeetings.id,
          meetingDate: supervisionMeetings.meetingDate,
          notes: supervisionMeetings.notes,
          followUpActions: supervisionMeetings.followUpActions,
          locationOrLink: supervisionMeetings.locationOrLink,
          projectCode: projects.projectCode,
        })
        .from(supervisionMeetings)
        .innerJoin(projects, eq(supervisionMeetings.projectId, projects.id))
        .where(
          and(
            accessibleIds !== null
              ? inArray(supervisionMeetings.projectId, accessibleIds)
              : undefined,
            or(
              ilike(supervisionMeetings.notes, pattern),
              ilike(supervisionMeetings.followUpActions, pattern),
              ilike(supervisionMeetings.locationOrLink, pattern)
            )
          )
        )
        .limit(20),
      db
        .select({
          id: defenses.id,
          defenseDate: defenses.defenseDate,
          startTime: defenses.startTime,
          mode: defenses.mode,
          projectCode: projects.projectCode,
          projectTitle: projects.title,
          roomCode: defenseRooms.roomCode,
        })
        .from(defenses)
        .innerJoin(projects, eq(defenses.projectId, projects.id))
        .leftJoin(defenseRooms, eq(defenses.roomId, defenseRooms.id))
        .where(
          and(
            accessibleIds !== null ? inArray(defenses.projectId, accessibleIds) : undefined,
            or(
              ilike(defenses.defenseDate, pattern),
              ilike(projects.projectCode, pattern),
              ilike(projects.title, pattern),
              ilike(defenseRooms.roomCode, pattern)
            )
          )
        )
        .limit(20),
    ]);

    for (const m of milestoneMatches) {
      items.push({
        id: m.id,
        entityType: 'MILESTONES',
        codeOrIdentifier: m.projectCode,
        title: m.title,
        subtitle: `Due ${m.dueDate} · ${m.milestoneType.replace(/_/g, ' ')}`,
        snippet: null,
        route: resolveEntityRoute(params.user.role, 'MILESTONES'),
        relevanceScore: computeRelevanceScore(q, m.projectCode, m.title, m.milestoneType),
      });
    }

    const seenDocs = new Set();
    for (const d of docMatches) {
      if (seenDocs.has(d.id)) continue;
      seenDocs.add(d.id);
      items.push({
        id: d.id,
        entityType: 'DOCUMENTS',
        codeOrIdentifier: d.projectCode,
        title: d.title,
        subtitle: `${d.category.replace(/_/g, ' ')}${d.filename ? ` · ${d.filename}` : ''}`,
        snippet: null,
        route: resolveEntityRoute(params.user.role, 'DOCUMENTS'),
        relevanceScore: computeRelevanceScore(q, d.projectCode, d.title, d.filename ?? ''),
      });
    }

    for (const mt of meetingMatches) {
      items.push({
        id: mt.id,
        entityType: 'MEETINGS',
        codeOrIdentifier: mt.projectCode,
        title: `Supervision Meeting (${mt.meetingDate})`,
        subtitle: mt.locationOrLink,
        snippet: mt.notes.slice(0, 100),
        route: resolveEntityRoute(params.user.role, 'MEETINGS'),
        relevanceScore: computeRelevanceScore(q, mt.projectCode, mt.meetingDate, mt.notes),
      });
    }

    // Notice: Defenses search never surfaces examiner identity (BR-06)
    for (const df of defenseMatches) {
      items.push({
        id: df.id,
        entityType: 'DEFENSES',
        codeOrIdentifier: df.projectCode,
        title: `Defense: ${df.projectTitle}`,
        subtitle: `${df.defenseDate} ${df.startTime} · ${df.roomCode ?? df.mode}`,
        snippet: null,
        route: resolveEntityRoute(params.user.role, 'DEFENSES'),
        relevanceScore: computeRelevanceScore(
          q,
          df.projectCode,
          df.projectTitle,
          `${df.defenseDate} ${df.roomCode ?? ''}`
        ),
      });
    }
  }

  // Compute grouped counts before applying entityType filter
  const groupedCounts = {};
  for (const item of items) {
    groupedCounts[item.entityType] = (groupedCounts[item.entityType] ?? 0) + 1;
  }

  const filteredByType =
    requestedType === 'ALL'
      ? items
      : items.filter((item) => item.entityType === requestedType);

  filteredByType.sort((a, b) => b.relevanceScore - a.relevanceScore || a.title.localeCompare(b.title));

  const total = filteredByType.length;
  const totalPages = Math.ceil(total / limit);
  const start = (page - 1) * limit;
  const pagedResults = filteredByType.slice(start, start + limit);

  return {
    query: q,
    type: requestedType,
    results: pagedResults,
    groupedCounts,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}
