import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMinutesToTime,
  calculateAdvisorWorkload,
  canViewExaminerIdentity,
  computeCompositeProjectScore,
  computeMilestoneDeadlineState,
  computeRubricScore,
  computeWeightedEvaluationScore,
  computeWeightedProgressFromMilestones,
  DEFAULT_10_SRS_MILESTONES,
  DEFAULT_DEADLINE_WARNING_CONFIG,
  DEFAULT_RISK_CONFIG,
  DEFAULT_SRS_GRADE_SCALE,
  DEFAULT_SRS_RUBRIC_CRITERIA,
  evaluatePlagiarismStatus,
  evaluateProjectHealth,
  isExternalPlagiarismProvider,
  isFormationDeadlinePassed,
  resolveLetterGradeFromScale,
  sanitizeDefenseForRole,
  SELF_REGISTRATION_ROLES,
  validateAvatarFileMeta,
  validateDbuActorId,
  formatDefaultDbuActorId,
  validateDbuInstitutionalEmail,
  validateDefenseSchedule,
  validateDocumentUpload,
  validateRegistrationPassword,
  validateRubricWeights,
  validateStatusTransition,
  validateSupervisionMeeting,
  validateTeamSize,
} from './domainRules.js';

test('BR-01: enforces team size strictly between 3 and 4 unique students', () => {
  assert.equal(validateTeamSize([1, 2]).valid, false);
  assert.equal(validateTeamSize([1, 2, 3]).valid, true);
  assert.equal(validateTeamSize([1, 2, 3, 4]).valid, true);
  assert.equal(validateTeamSize([1, 2, 3, 4, 5]).valid, false);
  assert.equal(validateTeamSize([1, 2, 2]).valid, false);
});

test('BR-04: calculates configurable advisor workload from teaching hours and supervised teams', () => {
  const nominal = calculateAdvisorWorkload(9, 2, 4);
  assert.equal(nominal.supervisionCreditHours, 3);
  assert.equal(nominal.totalCreditHours, 12);
  assert.equal(nominal.isOverloaded, false);
  assert.equal(nominal.remainingTeamSlots, 2);

  const overloaded = calculateAdvisorWorkload(12, 3, 4);
  assert.equal(overloaded.totalCreditHours, 16.5);
  assert.equal(overloaded.isOverloaded, true);
});

test('BR-05: restricts supervision meetings to Monday–Friday with configurable 30-min guidance', () => {
  // 2026-11-25 is Wednesday
  const wed30 = validateSupervisionMeeting('2026-11-25', 30);
  assert.equal(wed30.valid, true);
  assert.equal(wed30.warning, undefined);

  // Non-30 min allowed with warning unless strict policy enabled
  const wed45 = validateSupervisionMeeting('2026-11-25', 45, false);
  assert.equal(wed45.valid, true);
  assert.ok(wed45.warning);

  const wed45Strict = validateSupervisionMeeting('2026-11-25', 45, true);
  assert.equal(wed45Strict.valid, false);

  // 2026-11-28 is Saturday
  const sat = validateSupervisionMeeting('2026-11-28', 30);
  assert.equal(sat.valid, false);
});

test('BR-06: strips examiner identities for STUDENT viewers prior to defense', () => {
  const defense = {
    id: 10,
    projectId: 1,
    defenseDate: '2026-12-10',
    startTime: '10:00',
    endTime: '11:00',
    mode: 'IN_PERSON',
    roomCode: 'ENG-301',
    building: 'Engineering Hall',
    status: 'SCHEDULED',
    examiners: [
      { examinerId: 5, fullName: 'Dr. Panel Reviewer', email: 'panel.reviewer@dbu.edu.et' },
    ],
  };

  const forStudent = sanitizeDefenseForRole(defense, 'STUDENT', false);
  assert.deepEqual(forStudent.examiners, []);
  assert.ok(forStudent.examinerVisibilityNotice?.includes('BR-06'));

  const forHead = sanitizeDefenseForRole(defense, 'DEPARTMENT_HEAD', false);
  assert.equal(forHead.examiners?.length, 1);
  assert.equal(forHead.examiners?.[0].fullName, 'Dr. Panel Reviewer');
});

test('BR-08, BR-10 & Section 18: detects room and examiner scheduling conflicts and enforces qualification', () => {
  const existing = [
    {
      id: 1,
      projectId: 101,
      defenseDate: '2026-12-12',
      startTime: '10:00',
      endTime: '11:00',
      mode: 'IN_PERSON',
      roomId: 1,
      examinerIds: [7],
      status: 'SCHEDULED',
    },
  ];

  // Room conflict: Room 1 overlapping 10:30–11:30
  const roomConflict = validateDefenseSchedule(
    {
      projectId: 102,
      defenseDate: '2026-12-12',
      startTime: '10:30',
      endTime: '11:30',
      mode: 'IN_PERSON',
      roomId: 1,
      examinerIds: [8],
    },
    existing,
    'QUALIFIED'
  );
  assert.equal(roomConflict.valid, false);
  assert.ok(roomConflict.conflicts.some((c) => c.includes('Room scheduling conflict')));

  // Examiner conflict across online defense at overlapping time
  const examinerConflict = validateDefenseSchedule(
    {
      projectId: 103,
      defenseDate: '2026-12-12',
      startTime: '10:15',
      endTime: '11:15',
      mode: 'ONLINE',
      onlineMeetingLink: 'https://meet.dbu.edu.et/defense-103',
      examinerIds: [7],
    },
    existing,
    'QUALIFIED'
  );
  assert.equal(examinerConflict.valid, false);
  assert.ok(examinerConflict.conflicts.some((c) => c.includes('Examiner scheduling conflict')));

  // Unqualified project blocked
  const unqualified = validateDefenseSchedule(
    {
      projectId: 104,
      defenseDate: '2026-12-12',
      startTime: '13:00',
      endTime: '14:00',
      mode: 'IN_PERSON',
      roomId: 1,
      examinerIds: [8],
    },
    existing,
    'NOT_QUALIFIED'
  );
  assert.equal(unqualified.valid, false);
  assert.ok(unqualified.conflicts.some((c) => c.includes('BR-08')));

  // Valid non-overlapping slot passes
  const cleanSlot = validateDefenseSchedule(
    {
      projectId: 105,
      defenseDate: '2026-12-12',
      startTime: '11:00',
      endTime: '12:00',
      mode: 'IN_PERSON',
      roomId: 1,
      examinerIds: [7],
    },
    existing,
    'QUALIFIED'
  );
  assert.equal(cleanSlot.valid, true);
});

test('Section 8: validates legal vs illegal project status workflow transitions', () => {
  assert.equal(validateStatusTransition('PROPOSAL_REJECTED', 'PROPOSAL_SUBMITTED').valid, true);
  assert.equal(validateStatusTransition('TEAM_FORMATION', 'ADVISOR_ASSIGNED').valid, true);
  assert.equal(validateStatusTransition('ADVISOR_ASSIGNED', 'PROPOSAL_SUBMITTED').valid, true);
  assert.equal(validateStatusTransition('TEAM_FORMATION', 'DEFENSE_SCHEDULED').valid, false);
  assert.equal(validateStatusTransition('QUALIFIED_FOR_DEFENSE', 'DEFENSE_SCHEDULED').valid, true);
});

test('BR-09, Section 11 & Evaluation: plagiarism thresholds, file types, and weighted scores', () => {
  assert.equal(evaluatePlagiarismStatus(11, 20), 'PASSED');
  assert.equal(evaluatePlagiarismStatus(18, 20), 'REVIEW_REQUIRED');
  assert.equal(evaluatePlagiarismStatus(28, 20), 'FAILED');

  assert.equal(validateDocumentUpload('Final_Report_v2.pdf', 1024 * 500).valid, true);
  assert.equal(validateDocumentUpload('malware.exe', 1024).valid, false);
  assert.equal(validateDocumentUpload('huge.pdf', 15 * 1024 * 1024).valid, false);

  const score = computeWeightedEvaluationScore(92, 88, 90);
  assert.equal(score.totalScore, 90.3);
  assert.equal(score.letterGrade, 'A');
});

test('Deadlines: computes UPCOMING, DUE_SOON, DUE_TODAY, OVERDUE, and COMPLETED states', () => {
  const ref = new Date('2026-12-01T10:00:00Z');

  const upcoming = computeMilestoneDeadlineState('2026-12-15', false, DEFAULT_DEADLINE_WARNING_CONFIG, ref);
  assert.equal(upcoming.daysRemaining, 14);
  assert.equal(upcoming.isOverdue, false);
  assert.equal(upcoming.isDueSoon, false);
  assert.equal(upcoming.deadlineStatus, 'UPCOMING');
  assert.equal(upcoming.warningTier, 'NONE');

  const urgentSoon = computeMilestoneDeadlineState('2026-12-04', false, DEFAULT_DEADLINE_WARNING_CONFIG, ref);
  assert.equal(urgentSoon.daysRemaining, 3);
  assert.equal(urgentSoon.isDueSoon, true);
  assert.equal(urgentSoon.deadlineStatus, 'DUE_SOON');
  assert.equal(urgentSoon.warningTier, 'URGENT');

  const dueToday = computeMilestoneDeadlineState('2026-12-01', false, DEFAULT_DEADLINE_WARNING_CONFIG, ref);
  assert.equal(dueToday.daysRemaining, 0);
  assert.equal(dueToday.isDueSoon, true);
  assert.equal(dueToday.warningTier, 'DUE_TODAY');

  const overdue = computeMilestoneDeadlineState('2026-11-26', false, DEFAULT_DEADLINE_WARNING_CONFIG, ref);
  assert.equal(overdue.daysRemaining, -5);
  assert.equal(overdue.isOverdue, true);
  assert.equal(overdue.deadlineStatus, 'OVERDUE');
  assert.equal(overdue.warningTier, 'OVERDUE');

  const completed = computeMilestoneDeadlineState('2026-11-20', true, DEFAULT_DEADLINE_WARNING_CONFIG, ref);
  assert.equal(completed.isOverdue, false);
  assert.equal(completed.isDueSoon, false);
  assert.equal(completed.deadlineStatus, 'COMPLETED');
});

test('Early Warning: classifies healthy, meeting-stale, overdue, and multi-factor critical risk projects', () => {
  const ref = new Date('2026-12-01T10:00:00Z');

  const healthy = evaluateProjectHealth(
    {
      projectId: 1,
      status: 'IN_PROGRESS',
      progressPercentage: 80,
      defenseQualificationStatus: 'PENDING',
      hasAdvisor: true,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-11-29T00:00:00Z',
      lastMeetingDate: '2026-11-28',
      lastSubmissionAt: '2026-11-25T00:00:00Z',
      lastProgressAt: '2026-11-28T00:00:00Z',
      milestones: [
        { title: 'Methodology', milestoneType: 'METHODOLOGY', dueDate: '2026-11-20', isCompleted: true },
        { title: 'Final Report', milestoneType: 'FINAL_REPORT', dueDate: '2026-12-20', isCompleted: false },
      ],
    },
    DEFAULT_RISK_CONFIG,
    ref
  );
  assert.equal(healthy.riskLevel, 'LOW');
  assert.equal(healthy.riskScore, 0);

  const overdueOnly = evaluateProjectHealth(
    {
      projectId: 2,
      status: 'IN_PROGRESS',
      progressPercentage: 55,
      defenseQualificationStatus: 'PENDING',
      hasAdvisor: true,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-11-29T00:00:00Z',
      lastMeetingDate: '2026-11-27',
      lastSubmissionAt: '2026-11-25T00:00:00Z',
      lastProgressAt: '2026-11-27T00:00:00Z',
      milestones: [
        { title: 'Methodology', milestoneType: 'METHODOLOGY', dueDate: '2026-11-28', isCompleted: false },
      ],
    },
    DEFAULT_RISK_CONFIG,
    ref
  );
  assert.equal(overdueOnly.riskLevel, 'MEDIUM');
  assert.equal(overdueOnly.riskScore, 25);
  assert.ok(overdueOnly.reasons.some((r) => r.includes('overdue by 3 days')));

  const noMeeting = evaluateProjectHealth(
    {
      projectId: 3,
      status: 'IN_PROGRESS',
      progressPercentage: 45,
      defenseQualificationStatus: 'PENDING',
      hasAdvisor: true,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-11-29T00:00:00Z',
      lastMeetingDate: '2026-11-05',
      lastSubmissionAt: '2026-11-25T00:00:00Z',
      lastProgressAt: '2026-11-29T00:00:00Z',
      milestones: [],
    },
    DEFAULT_RISK_CONFIG,
    ref
  );
  assert.equal(noMeeting.riskLevel, 'MEDIUM');
  assert.ok(noMeeting.reasons.some((r) => r.includes('No supervision meeting')));

  const critical = evaluateProjectHealth(
    {
      projectId: 4,
      status: 'REVISION_REQUIRED',
      progressPercentage: 40,
      defenseQualificationStatus: 'NOT_QUALIFIED',
      hasAdvisor: true,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-25T00:00:00Z',
      lastMeetingDate: '2026-10-20',
      lastSubmissionAt: '2026-10-18T00:00:00Z',
      lastProgressAt: '2026-10-20T00:00:00Z',
      milestones: [
        { title: 'Implementation', milestoneType: 'IMPLEMENTATION', dueDate: '2026-11-15', isCompleted: false },
      ],
    },
    DEFAULT_RISK_CONFIG,
    ref
  );
  assert.equal(critical.riskLevel, 'CRITICAL');
  assert.ok(critical.riskScore >= 70);
  assert.ok(critical.reasons.length >= 4);
});

test('Defense Scheduling Engine: detects supervisor conflict, duplicate project slot, and time range errors', () => {
  const existing = [
    {
      id: 1,
      projectId: 101,
      projectCode: 'FYP-2026-101',
      advisorId: 12,
      advisorName: 'Dr. Hana',
      defenseDate: '2026-12-15',
      startTime: '10:00',
      endTime: '10:30',
      mode: 'IN_PERSON',
      roomId: 1,
      roomCode: 'Room 204',
      examinerIds: [7],
      status: 'SCHEDULED',
    },
  ];

  // Supervisor conflict even in a different room and with different examiner
  const supConflict = validateDefenseSchedule(
    {
      projectId: 102,
      advisorId: 12,
      advisorName: 'Dr. Hana',
      defenseDate: '2026-12-15',
      startTime: '10:15',
      endTime: '10:45',
      mode: 'IN_PERSON',
      roomId: 2,
      examinerIds: [8],
    },
    existing,
    'QUALIFIED'
  );
  assert.equal(supConflict.valid, false);
  assert.ok(supConflict.conflictDetails.some((c) => c.type === 'SUPERVISOR'));

  // Invalid time range
  const badRange = validateDefenseSchedule(
    {
      projectId: 103,
      defenseDate: '2026-12-15',
      startTime: '11:00',
      endTime: '10:30',
      mode: 'IN_PERSON',
      roomId: 2,
      examinerIds: [8],
    },
    existing,
    'QUALIFIED'
  );
  assert.equal(badRange.valid, false);

  // Duration calculation helper
  assert.equal(addMinutesToTime('10:00', 30), '10:30');
  assert.equal(addMinutesToTime('09:45', 45), '10:30');
});

test('Examiner Anonymity Authorization: centralizes visibility per role and policy', () => {
  assert.equal(canViewExaminerIdentity({ viewerRole: 'STUDENT', defenseStatus: 'SCHEDULED' }), false);
  assert.equal(
    canViewExaminerIdentity({
      viewerRole: 'STUDENT',
      defenseStatus: 'COMPLETED',
      revealExaminerAfterDefense: false,
    }),
    false
  );
  assert.equal(
    canViewExaminerIdentity({
      viewerRole: 'ADVISOR',
      supervisorCanViewExaminer: false,
    }),
    false
  );
  assert.equal(
    canViewExaminerIdentity({
      viewerRole: 'ADVISOR',
      supervisorCanViewExaminer: true,
    }),
    true
  );
  assert.equal(
    canViewExaminerIdentity({
      viewerRole: 'EXAMINER',
      viewerExaminerId: 5,
      targetExaminerId: 5,
    }),
    true
  );
  assert.equal(
    canViewExaminerIdentity({
      viewerRole: 'EXAMINER',
      viewerExaminerId: 5,
      targetExaminerId: 7,
    }),
    false
  );
  assert.equal(canViewExaminerIdentity({ viewerRole: 'DEPARTMENT_HEAD' }), true);

  const sanitizedForExaminer = sanitizeDefenseForRole(
    {
      id: 1,
      projectId: 1,
      defenseDate: '2026-12-10',
      startTime: '10:00',
      endTime: '10:30',
      mode: 'IN_PERSON',
      status: 'SCHEDULED',
      examiners: [
        { examinerId: 5, fullName: 'Dr. Panel Reviewer' },
        { examinerId: 7, fullName: 'Prof. External Reviewer' },
      ],
    },
    'EXAMINER',
    false,
    false,
    5
  );
  assert.equal(sanitizedForExaminer.examiners?.length, 1);
  assert.equal(sanitizedForExaminer.examiners?.[0].examinerId, 5);
});

test('Constraint 7: requires recognized external plagiarism service provider', () => {
  assert.equal(isExternalPlagiarismProvider('Turnitin API'), true);
  assert.equal(isExternalPlagiarismProvider('iThenticate'), true);
  assert.equal(isExternalPlagiarismProvider('Copyleaks API'), true);
  assert.equal(isExternalPlagiarismProvider('Manual Institutional Check'), false);
  assert.equal(isExternalPlagiarismProvider('Internal Check'), false);
  assert.equal(isExternalPlagiarismProvider(''), false);
});

test('Institutional Auth Rules: validates name@dbu.edu.et email format, passwords, and roles', () => {
  assert.deepEqual(SELF_REGISTRATION_ROLES, [
    'STUDENT',
    'ADVISOR',
    'EXAMINER',
    'DEPARTMENT_HEAD',
  ]);

  const valid = validateDbuInstitutionalEmail('  Abebe.Bikila@DBU.EDU.ET  ');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalizedEmail, 'abebe.bikila@dbu.edu.et');

  assert.equal(validateDbuInstitutionalEmail('abebe@gmail.com').valid, false);
  assert.equal(validateDbuInstitutionalEmail('abebe@sub.dbu.edu.et').valid, false);
  assert.equal(validateDbuInstitutionalEmail('abebe..t@dbu.edu.et').valid, false);
  assert.equal(validateDbuInstitutionalEmail('.abebe@dbu.edu.et').valid, false);
  assert.equal(validateDbuInstitutionalEmail('abebe@dbu.edu.et.org').valid, false);

  assert.equal(validateRegistrationPassword('Weak12', 'Weak12').valid, false);
  assert.equal(validateRegistrationPassword('alllowercase1', 'alllowercase1').valid, false);
  assert.equal(validateRegistrationPassword('ALLUPPERCASE1', 'ALLUPPERCASE1').valid, false);
  assert.equal(validateRegistrationPassword('NoDigitsHere', 'NoDigitsHere').valid, false);
  assert.equal(validateRegistrationPassword('StrongPass1', 'Mismatch1').valid, false);
  assert.equal(validateRegistrationPassword('StrongPass1', 'StrongPass1').valid, true);
});

test('Profile Photo Validation: permits JPG/JPEG/PNG/WebP up to 5 MB and rejects invalid or oversized files', () => {
  assert.equal(validateAvatarFileMeta('photo.jpg', 'image/jpeg', 1024).valid, true);
  assert.equal(validateAvatarFileMeta('photo.JPEG', 'image/jpeg', 1024).valid, true);
  assert.equal(validateAvatarFileMeta('avatar.png', 'image/png', 1024).valid, true);
  assert.equal(validateAvatarFileMeta('portrait.webp', 'image/webp', 5 * 1024 * 1024).valid, true);

  assert.equal(validateAvatarFileMeta('anim.gif', 'image/gif', 1024).valid, false);
  assert.equal(validateAvatarFileMeta('xss.svg', 'image/svg+xml', 1024).valid, false);
  assert.equal(validateAvatarFileMeta('doc.pdf', 'application/pdf', 1024).valid, false);
  assert.equal(validateAvatarFileMeta('photo.jpg', 'text/html', 1024).valid, false);
  assert.equal(validateAvatarFileMeta('empty.png', 'image/png', 0).valid, false);
  assert.equal(validateAvatarFileMeta('huge.png', 'image/png', 5 * 1024 * 1024 + 1).valid, false);
});

test('SRS Compliance: 10 weighted milestones, rubric validation (sum=100%), grade scale, composite score, and team deadline', () => {
  assert.equal(DEFAULT_10_SRS_MILESTONES.length, 10);
  const approvalSeed = DEFAULT_10_SRS_MILESTONES.map((m) => ({
    ...m,
    isCompleted: m.completedOnApproval,
  }));
  assert.equal(computeWeightedProgressFromMilestones(approvalSeed), 30);

  const partial = [
    { weightPercent: 10, isCompleted: true },
    { weightPercent: 10, isCompleted: true },
    { weightPercent: 10, isCompleted: true },
    { weightPercent: 10, isCompleted: true },
    { weightPercent: 60, isCompleted: false },
  ];
  assert.equal(computeWeightedProgressFromMilestones(partial), 40);

  assert.equal(validateRubricWeights(DEFAULT_SRS_RUBRIC_CRITERIA).valid, true);
  assert.equal(validateRubricWeights([{ name: 'Only One', weightPercent: 80 }]).valid, false);

  const scores = DEFAULT_SRS_RUBRIC_CRITERIA.map((c) => ({ name: c.name, score: 90 }));
  const rubricResult = computeRubricScore(scores, DEFAULT_SRS_RUBRIC_CRITERIA, DEFAULT_SRS_GRADE_SCALE);
  assert.equal(rubricResult.totalScore, 90);
  assert.equal(rubricResult.letterGrade, 'A+');
  assert.equal(rubricResult.gradePoint, 4.0);

  assert.equal(resolveLetterGradeFromScale(86).letterGrade, 'A');
  assert.equal(resolveLetterGradeFromScale(82).letterGrade, 'A-');
  assert.equal(resolveLetterGradeFromScale(55).letterGrade, 'C');
  assert.equal(resolveLetterGradeFromScale(35).letterGrade, 'F');

  const composite = computeCompositeProjectScore([80], [90], 40, 60);
  assert.equal(composite.totalScore, 86);
  assert.equal(composite.letterGrade, 'A');

  const ref = new Date('2026-12-25T10:00:00Z');
  assert.equal(isFormationDeadlinePassed('2026-12-24', ref), true);
  assert.equal(isFormationDeadlinePassed('2026-12-25', ref), false);
  assert.equal(isFormationDeadlinePassed('2026-12-30', ref), false);
  assert.equal(isFormationDeadlinePassed(null, ref), false);
});

test('Universal DBU170 Actor IDs: accepts DBU170xxxx format and rejects non-standard IDs', () => {
  assert.equal(formatDefaultDbuActorId(25), 'DBU1700025');
  assert.equal(formatDefaultDbuActorId(1042), 'DBU1701042');
  assert.equal(validateDbuActorId('dbu1700610').valid, true);
  assert.equal(validateDbuActorId('DBU1700610').normalizedId, 'DBU1700610');
  assert.equal(validateDbuActorId('DBU170123456').valid, true);
  assert.equal(validateDbuActorId('UG-2026-017').valid, false);
  assert.equal(validateDbuActorId('FAC-1221').valid, false);
  assert.equal(validateDbuActorId('DBU1800001').valid, false);
  assert.equal(validateDbuActorId('DBU17012').valid, false);
  assert.equal(validateDbuActorId('').valid, false);
});
