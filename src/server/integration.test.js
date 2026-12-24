import 'dotenv/config';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import express from 'express';
import { asc, eq, inArray, like } from 'drizzle-orm';
import { createPool, db } from '../db/index.js';
import {
  advisorAssignments,
  advisors,
  auditLogs,
  defenseRooms,
  defenses,
  departments,
  emailVerificationTokens,
  evaluations,
  examinerAssignments,
  examiners,
  notifications,
  passwordResetTokens,
  projectMilestones,
  projectRiskAssessments,
  projectTeams,
  projects,
  students,
  supervisionMeetings,
  teamMembers,
  users,
} from '../db/schema.js';
import { ensureDatabaseSeeded } from '../db/seed.js';
import { getOrCreateFirebaseUser } from '../db/users.js';
import { apiRouter } from './routes/index.js';
import { notifyUsers } from './services/auditAndNotify.js';
import { runDeadlineAlertSweep } from './services/deadlineService.js';

let server;
let baseUrl = '';
const runTag = `${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
const fixtures = {};

async function loginAs(email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const data = await res.json();
  assert.ok(data.token);
  return data.token;
}

async function apiJson(path, token, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  await ensureDatabaseSeeded();

  const allDepts = await db.select().from(departments).orderBy(asc(departments.id));
  const csDept = allDepts.find((d) => d.code === 'CS') ?? allDepts[0];
  const seDept = allDepts.find((d) => d.code === 'SE') ?? allDepts[0];
  const [room] = await db.select().from(defenseRooms).limit(1);

  const testPass = 'TestPass2026!';
  const passHash = await bcrypt.hash(testPass, 10);

  // Create isolated ephemeral test accounts & academic fixtures (zero dependency on seeded accounts)
  const [headUser] = await db
    .insert(users)
    .values({
      uid: `it-head-${runTag}`,
      email: `it.head.${runTag}@dbu.edu.et`,
      passwordHash: passHash,
      fullName: 'Integration Head',
      role: 'DEPARTMENT_HEAD',
      departmentId: csDept.id,
      emailVerified: true,
    })
    .returning();

  const [adv1User, adv2User] = await db
    .insert(users)
    .values([
      {
        uid: `it-adv1-${runTag}`,
        email: `it.adv1.${runTag}@dbu.edu.et`,
        passwordHash: passHash,
        fullName: 'Dr. Test Advisor One',
        role: 'ADVISOR',
        departmentId: csDept.id,
        emailVerified: true,
      },
      {
        uid: `it-adv2-${runTag}`,
        email: `it.adv2.${runTag}@dbu.edu.et`,
        passwordHash: passHash,
        fullName: 'Dr. Test Advisor Two',
        role: 'ADVISOR',
        departmentId: seDept.id,
        emailVerified: true,
      },
    ])
    .returning();

  const [adv1, adv2] = await db
    .insert(advisors)
    .values([
      {
        userId: adv1User.id,
        staffNumber: `IT-ADV1-${runTag}`,
        academicRank: 'Associate Professor',
        specialization: 'Distributed Systems',
        teachingCreditHours: 9,
        maxTeamCapacity: 4,
      },
      {
        userId: adv2User.id,
        staffNumber: `IT-ADV2-${runTag}`,
        academicRank: 'Lecturer',
        specialization: 'Software Testing',
        teachingCreditHours: 6,
        maxTeamCapacity: 4,
      },
    ])
    .returning();

  const [exUser] = await db
    .insert(users)
    .values({
      uid: `it-ex1-${runTag}`,
      email: `it.ex1.${runTag}@dbu.edu.et`,
      passwordHash: passHash,
      fullName: 'Dr. Confidential Panelist',
      role: 'EXAMINER',
      departmentId: csDept.id,
      emailVerified: true,
    })
    .returning();

  const [ex1] = await db
    .insert(examiners)
    .values({
      userId: exUser.id,
      staffNumber: `IT-EX1-${runTag}`,
      affiliation: 'Debre Berhan University',
      specialization: 'Systems Security',
      isExternal: false,
    })
    .returning();

  const stuUsers = await db
    .insert(users)
    .values([1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      uid: `it-stu${n}-${runTag}`,
      email: `it.stu${n}.${runTag}@dbu.edu.et`,
      passwordHash: passHash,
      fullName: `Integration Student ${n}`,
      role: 'STUDENT',
      departmentId: n <= 4 ? csDept.id : seDept.id,
      emailVerified: true,
    })))
    .returning();

  const stuRows = await db
    .insert(students)
    .values(stuUsers.map((u, idx) => ({
      userId: u.id,
      studentNumber: `IT-STU-${runTag}-${idx + 1}`,
      academicYear: '2026-2027',
      program: idx < 4 ? 'B.Sc. Computer Science' : 'B.Sc. Software Engineering',
      gpa: 3.5,
    })))
    .returning();

  const [team1, team2] = await db
    .insert(projectTeams)
    .values([
      { teamCode: `IT-T1-${runTag}`, name: 'IT Alpha Team', academicYear: '2026-2027', departmentId: csDept.id },
      { teamCode: `IT-T2-${runTag}`, name: 'IT Beta Team', academicYear: '2026-2027', departmentId: seDept.id },
    ])
    .returning();

  await db.insert(teamMembers).values([
    { teamId: team1.id, studentId: stuRows[0].id, roleInTeam: 'Team Lead' },
    { teamId: team1.id, studentId: stuRows[1].id, roleInTeam: 'Member' },
    { teamId: team1.id, studentId: stuRows[2].id, roleInTeam: 'Member' },
    { teamId: team1.id, studentId: stuRows[3].id, roleInTeam: 'Member' },
    { teamId: team2.id, studentId: stuRows[4].id, roleInTeam: 'Team Lead' },
    { teamId: team2.id, studentId: stuRows[5].id, roleInTeam: 'Member' },
    { teamId: team2.id, studentId: stuRows[6].id, roleInTeam: 'Member' },
  ]);

  const [proj1, proj2] = await db
    .insert(projects)
    .values([
      {
        projectCode: `IT-P1-${runTag}`,
        teamId: team1.id,
        departmentId: csDept.id,
        academicYear: '2026-2027',
        title: 'IT Microgrid Analytics Project',
        abstract: 'Test project 1 for isolated integration testing.',
        domain: 'Distributed Systems',
        status: 'DEFENSE_SCHEDULED',
        progressPercentage: 90,
        defenseQualificationStatus: 'QUALIFIED',
        qualifiedByAdvisorId: adv1.id,
        qualifiedAt: new Date(),
      },
      {
        projectCode: `IT-P2-${runTag}`,
        teamId: team2.id,
        departmentId: seDept.id,
        academicYear: '2026-2027',
        title: 'IT Clinical Triage Project',
        abstract: 'Test project 2 (unqualified) for isolated integration testing.',
        domain: 'Health Informatics',
        status: 'PROPOSAL_UNDER_REVIEW',
        progressPercentage: 25,
        defenseQualificationStatus: 'PENDING',
      },
    ])
    .returning();

  await db.insert(advisorAssignments).values([
    { projectId: proj1.id, advisorId: adv1.id, assignedByUserId: headUser.id, isActive: true },
    { projectId: proj2.id, advisorId: adv2.id, assignedByUserId: headUser.id, isActive: true },
  ]);

  const [def1] = await db
    .insert(defenses)
    .values({
      projectId: proj1.id,
      defenseDate: '2026-12-10',
      startTime: '10:00',
      endTime: '11:00',
      mode: 'IN_PERSON',
      roomId: room.id,
      status: 'SCHEDULED',
      scheduledByUserId: headUser.id,
    })
    .returning();

  await db.insert(examinerAssignments).values({
    projectId: proj1.id,
    defenseId: def1.id,
    examinerId: ex1.id,
    assignedByUserId: headUser.id,
    isActive: true,
  });

  await db.insert(evaluations).values({
    projectId: proj1.id,
    defenseId: def1.id,
    evaluatorUserId: exUser.id,
    evaluatorRole: 'EXAMINER',
    technicalScore: 90,
    documentationScore: 88,
    presentationScore: 92,
    totalScore: 89.9,
    recommendation: 'PASS',
    comments: 'Solid integration test evaluation.',
  });

  Object.assign(fixtures, {
    pass: testPass,
    csDept,
    seDept,
    room,
    headUser,
    adv1User,
    adv2User,
    adv1,
    adv2,
    exUser,
    ex1,
    stuUsers,
    stuRows,
    team1,
    team2,
    proj1,
    proj2,
    def1,
    allUserIds: [headUser.id, adv1User.id, adv2User.id, exUser.id, ...stuUsers.map((u) => u.id)],
    allProjectIds: [proj1.id, proj2.id],
    allTeamIds: [team1.id, team2.id],
  });

  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (fixtures.allProjectIds?.length) {
    await db.delete(evaluations).where(inArray(evaluations.projectId, fixtures.allProjectIds));
    await db.delete(examinerAssignments).where(inArray(examinerAssignments.projectId, fixtures.allProjectIds));
    await db.delete(defenses).where(inArray(defenses.projectId, fixtures.allProjectIds));
    await db.delete(supervisionMeetings).where(inArray(supervisionMeetings.projectId, fixtures.allProjectIds));
    await db.delete(advisorAssignments).where(inArray(advisorAssignments.projectId, fixtures.allProjectIds));
    await db.delete(projectRiskAssessments).where(inArray(projectRiskAssessments.projectId, fixtures.allProjectIds));
    await db.delete(projectMilestones).where(inArray(projectMilestones.projectId, fixtures.allProjectIds));
    await db.delete(teamMembers).where(inArray(teamMembers.teamId, fixtures.allTeamIds));
    await db.delete(projects).where(inArray(projects.id, fixtures.allProjectIds));
    await db.delete(projectTeams).where(inArray(projectTeams.id, fixtures.allTeamIds));
  }
  if (fixtures.allUserIds?.length) {
    await db.delete(notifications).where(inArray(notifications.userId, fixtures.allUserIds));
    await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, fixtures.allUserIds));
    await db.delete(students).where(inArray(students.userId, fixtures.allUserIds));
    await db.delete(advisors).where(inArray(advisors.userId, fixtures.allUserIds));
    await db.delete(examiners).where(inArray(examiners.userId, fixtures.allUserIds));
    await db.delete(users).where(inArray(users.id, fixtures.allUserIds));
  }
  await db.delete(notifications).where(like(notifications.dedupeKey, 'test-%'));
  await new Promise((resolve) => {
    server.close(() => resolve());
  });
  await createPool().end();
});

test('API Notifications: create, dedupe duplicate prevention, read, mark-all-read, and recipient isolation', async () => {
  const studentToken = await loginAs(fixtures.stuUsers[0].email, fixtures.pass);
  const headToken = await loginAs(fixtures.headUser.email, fixtures.pass);

  const key = `test-notif-${Date.now()}`;
  await notifyUsers({
    userIds: [fixtures.stuUsers[0].id],
    title: 'Test Milestone Due',
    message: 'Deduplicated test notification.',
    category: 'MILESTONE_DUE',
    relatedEntityType: 'milestone',
    relatedEntityId: 1,
    dedupeKey: key,
  });
  await notifyUsers({
    userIds: [fixtures.stuUsers[0].id],
    title: 'Test Milestone Due',
    message: 'Should be ignored by dedupe.',
    category: 'MILESTONE_DUE',
    relatedEntityType: 'milestone',
    relatedEntityId: 1,
    dedupeKey: key,
  });

  const matchingRows = await db.select().from(notifications).where(eq(notifications.dedupeKey, key));
  assert.equal(matchingRows.length, 1);
  const createdId = matchingRows[0].id;

  const headList = await apiJson('/api/notifications', headToken);
  assert.equal(headList.data.notifications.some((n) => n.id === createdId), false);

  const stuBefore = await apiJson('/api/notifications', studentToken);
  assert.equal(stuBefore.status, 200);
  const createdRow = stuBefore.data.notifications.find((n) => n.id === createdId);
  assert.ok(createdRow);
  assert.equal(createdRow.isRead, false);

  const markOne = await apiJson(`/api/notifications/${createdId}/read`, studentToken, {
    method: 'PATCH',
  });
  assert.equal(markOne.status, 200);

  const markAll = await apiJson('/api/notifications/read-all', studentToken, {
    method: 'PATCH',
  });
  assert.equal(markAll.status, 200);

  const stuAfter = await apiJson('/api/notifications?filter=unread', studentToken);
  assert.equal(stuAfter.data.unreadCount, 0);
  assert.equal(stuAfter.data.notifications.length, 0);

  const beforeSweep = await db.select().from(notifications);
  await runDeadlineAlertSweep();
  const afterSweep = await db.select().from(notifications);
  assert.equal(afterSweep.length, beforeSweep.length);
});

test('API Examiner Anonymity (BR-06): prevents student access to examiner identities across all endpoints', async () => {
  const studentToken = await loginAs(fixtures.stuUsers[0].email, fixtures.pass);

  const defensesRes = await apiJson('/api/defenses', studentToken);
  assert.equal(defensesRes.status, 200);
  assert.ok(defensesRes.data.defenses.length >= 1);
  assert.deepEqual(defensesRes.data.defenses[0].examiners, []);
  assert.ok(!JSON.stringify(defensesRes.data).toLowerCase().includes('confidential panelist'));

  const schedRes = await apiJson(`/api/defenses/schedule?examinerId=${fixtures.ex1.id}`, studentToken);
  assert.equal(schedRes.status, 200);
  assert.ok(!JSON.stringify(schedRes.data).toLowerCase().includes('confidential panelist'));

  const exRes = await apiJson('/api/examiners', studentToken);
  assert.equal(exRes.status, 403);

  const evalRes = await apiJson('/api/evaluations', studentToken);
  assert.equal(evalRes.status, 200);
  assert.ok(!JSON.stringify(evalRes.data).toLowerCase().includes('confidential panelist'));

  const searchRes = await apiJson('/api/search?q=panelist', studentToken);
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.data.results.length, 0);
});

test('API Defense Scheduling Engine: detects room, examiner, and supervisor conflicts on live DB', async () => {
  const headToken = await loginAs(fixtures.headUser.email, fixtures.pass);

  const [tmpTeam] = await db
    .insert(projectTeams)
    .values({
      teamCode: `FY-TST-${Date.now().toString().slice(-4)}`,
      name: 'Temp Defense Test Team',
      academicYear: '2026-2027',
      departmentId: fixtures.csDept.id,
    })
    .returning();

  const [tmpProj] = await db
    .insert(projects)
    .values({
      projectCode: `FYP-TST-${Date.now().toString().slice(-4)}`,
      teamId: tmpTeam.id,
      departmentId: fixtures.csDept.id,
      academicYear: '2026-2027',
      title: 'Temporary Conflict Test Project',
      abstract: 'Temporary qualified project for conflict detection verification.',
      domain: 'Testing',
      status: 'QUALIFIED_FOR_DEFENSE',
      defenseQualificationStatus: 'QUALIFIED',
    })
    .returning();

  await db.insert(advisorAssignments).values({
    projectId: tmpProj.id,
    advisorId: fixtures.adv1.id,
    assignedByUserId: fixtures.headUser.id,
    isActive: true,
  });

  try {
    const conflictRes = await apiJson('/api/defenses', headToken, {
      method: 'POST',
      body: {
        projectId: tmpProj.id,
        defenseDate: fixtures.def1.defenseDate,
        startTime: '10:15',
        endTime: '10:45',
        mode: 'IN_PERSON',
        roomId: fixtures.def1.roomId,
      },
    });
    assert.equal(conflictRes.status, 409);
    assert.ok(conflictRes.data.conflicts.some((c) => c.includes('Room scheduling conflict')));
    assert.ok(conflictRes.data.conflicts.some((c) => c.includes('Supervisor scheduling conflict')));

    const availRes = await apiJson(
      `/api/defenses/availability?projectId=${tmpProj.id}&defenseDate=${fixtures.def1.defenseDate}&startTime=14:00&endTime=14:30&mode=IN_PERSON&roomId=${fixtures.def1.roomId}`,
      headToken
    );
    assert.equal(availRes.status, 200);
    assert.equal(availRes.data.valid, true);
    assert.equal(availRes.data.conflicts.length, 0);
  } finally {
    await db.delete(projectRiskAssessments).where(eq(projectRiskAssessments.projectId, tmpProj.id));
    await db.delete(projectMilestones).where(eq(projectMilestones.projectId, tmpProj.id));
    await db.delete(advisorAssignments).where(eq(advisorAssignments.projectId, tmpProj.id));
    await db.delete(projects).where(eq(projects.id, tmpProj.id));
    await db.delete(projectTeams).where(eq(projectTeams.id, tmpTeam.id));
  }
});

test('API Department Analytics & Global Search: counts, filters, ranking, pagination, and role scoping', async () => {
  const headToken = await loginAs(fixtures.headUser.email, fixtures.pass);
  const studentToken = await loginAs(fixtures.stuUsers[0].email, fixtures.pass);
  const advisorToken = await loginAs(fixtures.adv1User.email, fixtures.pass);

  const stuAnalytics = await apiJson('/api/analytics/department', studentToken);
  assert.equal(stuAnalytics.status, 403);

  const analytics = await apiJson('/api/analytics/department', headToken);
  assert.equal(analytics.status, 200);
  const allDbProjects = await db.select().from(projects);
  assert.equal(analytics.data.kpis.totalProjects, allDbProjects.length);
  assert.ok(analytics.data.departmentComparison.some((d) => d.code === 'CS'));

  const deptsRes = await apiJson('/api/departments', headToken);
  assert.equal(deptsRes.status, 200);
  assert.equal(deptsRes.data.departments.length, 5);
  assert.deepEqual(
    deptsRes.data.departments.map((d) => d.code).sort(),
    ['CS', 'DS', 'IS', 'IT', 'SE']
  );
  assert.ok(deptsRes.data.departments.every((d) => d.faculty === 'School of Computing'));

  const overviewRes = await apiJson('/api/public/overview', headToken);
  assert.equal(overviewRes.status, 200);
  assert.equal(overviewRes.data.faculty, 'School of Computing');
  assert.equal(overviewRes.data.metrics.departments, 5);

  const headSearch = await apiJson('/api/search?q=Microgrid&page=1&limit=2', headToken);
  assert.equal(headSearch.status, 200);
  assert.ok(headSearch.data.results.some((r) => r.title.includes('Microgrid')));

  const stuForbiddenSearch = await apiJson('/api/search?q=Clinical', studentToken);
  assert.equal(stuForbiddenSearch.status, 200);
  assert.equal(stuForbiddenSearch.data.results.length, 0);

  const stuOwnSearch = await apiJson('/api/search?q=Student+1', studentToken);
  assert.equal(stuOwnSearch.status, 200);
  assert.ok(stuOwnSearch.data.results.some((r) => r.title === 'Integration Student 1'));

  const advSearchOwn = await apiJson('/api/search?q=Microgrid', advisorToken);
  assert.ok(advSearchOwn.data.results.length >= 1);
  const advSearchOther = await apiJson('/api/search?q=Clinical', advisorToken);
  assert.equal(advSearchOther.data.results.length, 0);
});

test('User Roles & Constraints: student team/meeting requests, advisor isolation, workload, external plagiarism & qualification', async () => {
  const headToken = await loginAs(fixtures.headUser.email, fixtures.pass);
  const stu1Token = await loginAs(fixtures.stuUsers[0].email, fixtures.pass);
  const freeStuToken = await loginAs(fixtures.stuUsers[7].email, fixtures.pass);
  const adv1Token = await loginAs(fixtures.adv1User.email, fixtures.pass);
  const adv2Token = await loginAs(fixtures.adv2User.email, fixtures.pass);

  const availRes = await apiJson('/api/students/available', freeStuToken);
  assert.equal(availRes.status, 200);
  const allStudentsDb = await db.select({ id: students.id }).from(students);
  const assignedDb = await db.select({ studentId: teamMembers.studentId }).from(teamMembers);
  const assignedIdSet = new Set(assignedDb.map((r) => r.studentId));
  assert.equal(
    availRes.data.students.length,
    allStudentsDb.filter((s) => !assignedIdSet.has(s.id)).length
  );

  const joinableRes = await apiJson('/api/teams/joinable', freeStuToken);
  assert.equal(joinableRes.status, 200);
  assert.ok(joinableRes.data.teams.every((t) => t.memberCount < 4));

  const joinFullRes = await apiJson(`/api/teams/${fixtures.team1.id}/join`, freeStuToken, {
    method: 'POST',
  });
  assert.equal(joinFullRes.status, 409);

  const adv2Students = await apiJson('/api/students', adv2Token);
  assert.equal(adv2Students.status, 200);
  assert.equal(
    adv2Students.data.students.some((s) => s.email === fixtures.stuUsers[0].email),
    false
  );

  const reqMeeting = await apiJson('/api/meetings', stu1Token, {
    method: 'POST',
    body: {
      projectId: fixtures.proj1.id,
      meetingDate: '2026-12-21',
      startTime: '11:00',
      durationMinutes: 30,
      locationOrLink: 'Turing Commons Room 312',
      attendees: 'Integration Student 1, Integration Student 2',
      notes: 'Requesting review of benchmarks.',
      followUpActions: 'Awaiting advisor confirmation.',
    },
  });
  assert.equal(reqMeeting.status, 201);
  assert.equal(reqMeeting.data.meeting.status, 'REQUESTED');
  const createdMeetingId = reqMeeting.data.meeting.id;

  try {
    const confirmRes = await apiJson(`/api/meetings/${createdMeetingId}/status`, adv1Token, {
      method: 'PATCH',
      body: { status: 'SCHEDULED' },
    });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.data.meeting.status, 'SCHEDULED');
  } finally {
    await db.delete(notifications).where(eq(notifications.relatedEntityId, createdMeetingId));
    await db.delete(supervisionMeetings).where(eq(supervisionMeetings.id, createdMeetingId));
  }

  const headQualRes = await apiJson('/api/defense-qualification', headToken, {
    method: 'POST',
    body: {
      projectId: fixtures.proj1.id,
      status: 'QUALIFIED',
      notes: 'Department head attempt should be blocked.',
    },
  });
  assert.equal(headQualRes.status, 403);

  const unqualifiedDefenseRes = await apiJson('/api/defenses', headToken, {
    method: 'POST',
    body: {
      projectId: fixtures.proj2.id,
      defenseDate: '2026-12-22',
      startTime: '14:00',
      mode: 'ONLINE',
      onlineMeetingLink: 'https://meet.dbu.edu.et/test-unqualified',
    },
  });
  assert.equal(unqualifiedDefenseRes.status, 409);

  const manualPlagRes = await apiJson('/api/plagiarism-checks', adv1Token, {
    method: 'POST',
    body: {
      projectId: fixtures.proj1.id,
      documentLabel: 'Test_Draft.pdf',
      checkDate: '2026-12-18',
      similarityPercent: 11.2,
      reportReference: 'EXT-TEST-001',
      providerName: 'Manual Institutional Check',
    },
  });
  assert.equal(manualPlagRes.status, 400);
});

test('Self-Registration, Institutional Validation, Email Verification, Password Reset & RBAC (All 4 Roles)', async () => {
  const stamp = Date.now();
  const createdUserIds = [];

  async function publicPost(path, body) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  try {
    const deptsRes = await fetch(`${baseUrl}/api/public/departments`);
    assert.equal(deptsRes.status, 200);
    const deptsData = await deptsRes.json();
    assert.equal(deptsData.departments.length, 5);
    const firstDeptId = deptsData.departments[0].id;

    const badEmailRes = await publicPost('/api/auth/register', {
      fullName: 'External User',
      email: `user.${stamp}@gmail.com`,
      password: 'ValidPass123!',
      confirmPassword: 'ValidPass123!',
      role: 'STUDENT',
      studentNumber: `DBU-TST-${stamp}`,
      departmentId: firstDeptId,
    });
    assert.equal(badEmailRes.status, 400);

    const mismatchRes = await publicPost('/api/auth/register', {
      fullName: 'Bad Pass Student',
      email: `badpass.${stamp}@dbu.edu.et`,
      password: 'ValidPass123!',
      confirmPassword: 'DifferentPass123!',
      role: 'STUDENT',
      studentNumber: `DBU-TST-${stamp}`,
      departmentId: firstDeptId,
    });
    assert.equal(mismatchRes.status, 400);

    const noStudentIdRes = await publicPost('/api/auth/register', {
      fullName: 'No ID Student',
      email: `nostuid.${stamp}@dbu.edu.et`,
      password: 'ValidPass123!',
      confirmPassword: 'ValidPass123!',
      role: 'STUDENT',
      departmentId: firstDeptId,
    });
    assert.equal(noStudentIdRes.status, 400);

    // Department Head self-registers directly without any invitation code
    const headEmail = `new.head.${stamp}@dbu.edu.et`;
    const headRegRes = await publicPost('/api/auth/register', {
      fullName: 'Dr. Direct Head',
      email: headEmail,
      password: 'ValidPass123!',
      confirmPassword: 'ValidPass123!',
      role: 'DEPARTMENT_HEAD',
      departmentId: firstDeptId,
    });
    assert.equal(headRegRes.status, 201);
    assert.equal(headRegRes.data.user.role, 'DEPARTMENT_HEAD');
    createdUserIds.push(headRegRes.data.user.id);

    const stuEmail = `stu.reg.${stamp}@dbu.edu.et`;
    const stuReg = await publicPost('/api/auth/register', {
      fullName: 'Selamawit Bekele',
      email: stuEmail,
      password: 'StuPass123!',
      confirmPassword: 'StuPass123!',
      role: 'STUDENT',
      studentNumber: `DBU-STU-${stamp}`,
      departmentId: firstDeptId,
    });
    assert.equal(stuReg.status, 201);
    assert.equal(stuReg.data.verificationMode, 'DEMO');
    createdUserIds.push(stuReg.data.user.id);

    const dupStuReg = await publicPost('/api/auth/register', {
      fullName: 'Duplicate Selamawit',
      email: stuEmail,
      password: 'StuPass123!',
      confirmPassword: 'StuPass123!',
      role: 'STUDENT',
      studentNumber: `DBU-STU-DUP-${stamp}`,
      departmentId: firstDeptId,
    });
    assert.equal(dupStuReg.status, 409);

    const advEmail = `adv.reg.${stamp}@dbu.edu.et`;
    const advReg = await publicPost('/api/auth/register', {
      fullName: 'Dr. Dawit Mekonnen',
      email: advEmail,
      password: 'AdvPass123!',
      confirmPassword: 'AdvPass123!',
      role: 'ADVISOR',
      departmentId: firstDeptId,
    });
    assert.equal(advReg.status, 201);
    createdUserIds.push(advReg.data.user.id);

    const exEmail = `exm.reg.${stamp}@dbu.edu.et`;
    const exReg = await publicPost('/api/auth/register', {
      fullName: 'Dr. Tigist Haile',
      email: exEmail,
      password: 'ExmPass123!',
      confirmPassword: 'ExmPass123!',
      role: 'EXAMINER',
      staffNumber: `DBU-EX-${stamp}`,
      departmentId: firstDeptId,
    });
    assert.equal(exReg.status, 201);
    createdUserIds.push(exReg.data.user.id);

    const preVerifyLogin = await publicPost('/api/auth/login', {
      email: stuEmail,
      password: 'StuPass123!',
    });
    assert.equal(preVerifyLogin.status, 403);
    assert.equal(preVerifyLogin.data.code, 'EMAIL_NOT_VERIFIED');

    const verifyStuRes = await publicPost('/api/auth/verify-email', {
      token: stuReg.data.demoVerification.token,
    });
    assert.equal(verifyStuRes.status, 200);

    const reuseVerifyRes = await publicPost('/api/auth/verify-email', {
      token: stuReg.data.demoVerification.token,
    });
    assert.equal(reuseVerifyRes.status, 409);

    const verifyHeadRes = await publicPost('/api/auth/verify-email', {
      token: headRegRes.data.demoVerification.token,
    });
    assert.equal(verifyHeadRes.status, 200);

    const stuToken = await loginAs(stuEmail, 'StuPass123!');
    const roleEscalationRes = await apiJson('/api/auth/profile', stuToken, {
      method: 'PUT',
      body: { role: 'DEPARTMENT_HEAD', phone: '+251911223344' },
    });
    assert.equal(roleEscalationRes.status, 403);

    const stuMe = await apiJson('/api/auth/me', stuToken);
    assert.equal(stuMe.data.user.role, 'STUDENT');

    const stuAdminCheck = await apiJson('/api/analytics/department', stuToken);
    assert.equal(stuAdminCheck.status, 403);

    const forgotRes = await publicPost('/api/auth/forgot-password', { email: stuEmail });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.data.demoReset?.token);

    const resetRes = await publicPost('/api/auth/reset-password', {
      token: forgotRes.data.demoReset.token,
      password: 'NewStuPass456!',
      confirmPassword: 'NewStuPass456!',
    });
    assert.equal(resetRes.status, 200);

    const oldPassLogin = await publicPost('/api/auth/login', {
      email: stuEmail,
      password: 'StuPass123!',
    });
    assert.equal(oldPassLogin.status, 401);
    await loginAs(stuEmail, 'NewStuPass456!');

    const newHeadToken = await loginAs(headEmail, 'ValidPass123!');
    const headAnalyticsRes = await apiJson('/api/analytics/department', newHeadToken);
    assert.equal(headAnalyticsRes.status, 200);
  } finally {
    if (createdUserIds.length > 0) {
      await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, createdUserIds));
      await db.delete(emailVerificationTokens).where(inArray(emailVerificationTokens.userId, createdUserIds));
      await db.delete(passwordResetTokens).where(inArray(passwordResetTokens.userId, createdUserIds));
      await db.delete(students).where(inArray(students.userId, createdUserIds));
      await db.delete(advisors).where(inArray(advisors.userId, createdUserIds));
      await db.delete(examiners).where(inArray(examiners.userId, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
  }
});

test('Google SSO Restriction: allows only name@dbu.edu.et and blocks external domains', async () => {
  const ssoEmail = `google.sso.${runTag}@dbu.edu.et`;
  let createdSsoUser = null;

  try {
    await assert.rejects(
      () => getOrCreateFirebaseUser(`fb-ext-${runTag}`, 'student@gmail.com', 'External User'),
      (err) => err?.code === 'NON_DBU_EMAIL' && err?.statusCode === 403
    );

    await assert.rejects(
      () => getOrCreateFirebaseUser(`fb-old-${runTag}`, 'abrhamxi57@gmail.com', 'Old Bypass'),
      (err) => err?.code === 'NON_DBU_EMAIL' && err?.statusCode === 403
    );

    await assert.rejects(
      () => getOrCreateFirebaseUser(`fb-sub-${runTag}`, 'user@sub.dbu.edu.et', 'Subdomain'),
      (err) => err?.code === 'NON_DBU_EMAIL' && err?.statusCode === 403
    );

    createdSsoUser = await getOrCreateFirebaseUser(`fb-ok-${runTag}`, ssoEmail, 'DBU SSO Student');
    assert.equal(createdSsoUser.email, ssoEmail);
    assert.equal(createdSsoUser.role, 'STUDENT');
    assert.equal(createdSsoUser.emailVerified, true);
  } finally {
    if (createdSsoUser) {
      await db.delete(students).where(eq(students.userId, createdSsoUser.id));
      await db.delete(users).where(eq(users.id, createdSsoUser.id));
    }
  }
});

test('Profile Photos: upload, preview/serve, replace cleanup, remove, invalid/spoofed/oversized/unauthorized checks across all 4 roles', async () => {
  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const validJpeg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  ]);
  const validWebp = Buffer.from([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  ]);

  const roleTargets = [
    { user: fixtures.headUser, role: 'DEPARTMENT_HEAD' },
    { user: fixtures.adv1User, role: 'ADVISOR' },
    { user: fixtures.exUser, role: 'EXAMINER' },
    { user: fixtures.stuUsers[0], role: 'STUDENT' },
  ];

  async function uploadAvatar(pathUrl, token, buffer, filename, mimeType) {
    const form = new FormData();
    form.append('avatar', new Blob([buffer], { type: mimeType }), filename);
    const res = await fetch(`${baseUrl}${pathUrl}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  for (const target of roleTargets) {
    const token = await loginAs(target.user.email, fixtures.pass);

    // 1. Upload valid PNG photo
    const up1 = await uploadAvatar('/api/auth/avatar', token, validPng, 'avatar.png', 'image/png');
    assert.equal(up1.status, 200, `${target.role} PNG upload failed`);
    assert.ok(up1.data.avatarUrl?.startsWith('/api/avatars/'));
    assert.equal(up1.data.user.avatarStorageKey, undefined);

    const file1 = path.resolve(process.cwd(), 'uploads', 'avatars', path.basename(up1.data.avatarUrl));
    assert.equal(fs.existsSync(file1), true);

    // 2. Serve photo with proper MIME & nosniff header
    const serveRes = await fetch(`${baseUrl}${up1.data.avatarUrl}`);
    assert.equal(serveRes.status, 200);
    assert.equal(serveRes.headers.get('content-type'), 'image/png');
    assert.equal(serveRes.headers.get('x-content-type-options'), 'nosniff');

    // 3. Replace with valid JPEG (and confirm old PNG is cleaned up from disk)
    const up2 = await uploadAvatar('/api/auth/avatar', token, validJpeg, 'replace.jpg', 'image/jpeg');
    assert.equal(up2.status, 200);
    assert.notEqual(up2.data.avatarUrl, up1.data.avatarUrl);
    assert.equal(fs.existsSync(file1), false, 'Old avatar file should be deleted after replacement');

    const file2 = path.resolve(process.cwd(), 'uploads', 'avatars', path.basename(up2.data.avatarUrl));
    assert.equal(fs.existsSync(file2), true);

    // 4. Confirm GET /api/auth/me reflects avatarUrl and hides storageKey
    const meRes = await apiJson('/api/auth/me', token);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.avatarUrl, up2.data.avatarUrl);
    assert.equal(meRes.data.user.avatarStorageKey, undefined);

    // 5. Remove photo & verify disk cleanup
    const delRes = await apiJson('/api/auth/avatar', token, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.avatarUrl, null);
    assert.equal(fs.existsSync(file2), false, 'Avatar file should be deleted upon removal');
  }

  // Test WebP + invalid format + spoofed bytes + oversized + unauthorized cross-user modification
  const stuToken = await loginAs(fixtures.stuUsers[0].email, fixtures.pass);

  const webpRes = await uploadAvatar('/api/auth/avatar', stuToken, validWebp, 'modern.webp', 'image/webp');
  assert.equal(webpRes.status, 200);
  await apiJson('/api/auth/avatar', stuToken, { method: 'DELETE' });

  const badExtRes = await uploadAvatar(
    '/api/auth/avatar',
    stuToken,
    Buffer.from('<svg></svg>'),
    'vector.svg',
    'image/svg+xml'
  );
  assert.equal(badExtRes.status, 400);

  const spoofedRes = await uploadAvatar(
    '/api/auth/avatar',
    stuToken,
    Buffer.from('<html><script>alert(1)</script></html>'),
    'spoofed.jpg',
    'image/jpeg'
  );
  assert.equal(spoofedRes.status, 400);

  const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 10, 0x01);
  validPng.copy(oversizedBuffer, 0);
  const bigRes = await uploadAvatar('/api/auth/avatar', stuToken, oversizedBuffer, 'huge.png', 'image/png');
  assert.equal(bigRes.status, 400);

  // Student cannot modify or delete Department Head's photo
  const unauthUpload = await uploadAvatar(
    `/api/users/${fixtures.headUser.id}/avatar`,
    stuToken,
    validPng,
    'hack.png',
    'image/png'
  );
  assert.equal(unauthUpload.status, 403);

  const unauthDelete = await apiJson(`/api/users/${fixtures.headUser.id}/avatar`, stuToken, {
    method: 'DELETE',
  });
  assert.equal(unauthDelete.status, 403);

  // Cannot spoof avatarUrl directly via JSON profile update
  const spoofUrlRes = await apiJson('/api/auth/profile', stuToken, {
    method: 'PUT',
    body: { avatarUrl: '/api/avatars/spoofed.png' },
  });
  assert.equal(spoofUrlRes.status, 403);

  // Directory projection reflects student avatarUrl when set
  const headToken = await loginAs(fixtures.headUser.email, fixtures.pass);
  const upStu = await uploadAvatar('/api/auth/avatar', stuToken, validPng, 'dir.png', 'image/png');
  assert.equal(upStu.status, 200);
  const stuDir = await apiJson('/api/students', headToken);
  const stuRow = stuDir.data.students.find((s) => s.email === fixtures.stuUsers[0].email);
  assert.equal(stuRow?.avatarUrl, upStu.data.avatarUrl);
  await apiJson('/api/auth/avatar', stuToken, { method: 'DELETE' });
});
