// Pure domain business rules (decoupled from UI and DB for deterministic unit testing)

export const ALL_PROJECT_STATUSES = [
  'TEAM_FORMATION',
  'PROPOSAL_SUBMITTED',
  'PROPOSAL_UNDER_REVIEW',
  'PROPOSAL_APPROVED',
  'PROPOSAL_REJECTED',
  'ADVISOR_ASSIGNED',
  'IN_PROGRESS',
  'REVISION_REQUIRED',
  'PLAGIARISM_CHECK',
  'AWAITING_DEFENSE_QUALIFICATION',
  'QUALIFIED_FOR_DEFENSE',
  'NOT_QUALIFIED',
  'DEFENSE_SCHEDULED',
  'DEFENSE_COMPLETED',
  'COMPLETED',
  'ARCHIVED',
];

export const PROJECT_STATUS_LABELS = {
  TEAM_FORMATION: 'Team Formation',
  PROPOSAL_SUBMITTED: 'Proposal Submitted',
  PROPOSAL_UNDER_REVIEW: 'Proposal Under Review',
  PROPOSAL_APPROVED: 'Proposal Approved',
  PROPOSAL_REJECTED: 'Proposal Rejected',
  ADVISOR_ASSIGNED: 'Advisor Assigned',
  IN_PROGRESS: 'In Progress',
  REVISION_REQUIRED: 'Revision Required',
  PLAGIARISM_CHECK: 'Plagiarism Check',
  AWAITING_DEFENSE_QUALIFICATION: 'Awaiting Qualification',
  QUALIFIED_FOR_DEFENSE: 'Qualified for Defense',
  NOT_QUALIFIED: 'Not Qualified',
  DEFENSE_SCHEDULED: 'Defense Scheduled',
  DEFENSE_COMPLETED: 'Defense Completed',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
};

// Allowed workflow transitions (Section 8)
export const ALLOWED_STATUS_TRANSITIONS = {
  TEAM_FORMATION: ['PROPOSAL_SUBMITTED', 'ADVISOR_ASSIGNED'],
  PROPOSAL_SUBMITTED: ['PROPOSAL_UNDER_REVIEW', 'PROPOSAL_APPROVED', 'PROPOSAL_REJECTED', 'ADVISOR_ASSIGNED'],
  PROPOSAL_UNDER_REVIEW: ['PROPOSAL_APPROVED', 'PROPOSAL_REJECTED', 'ADVISOR_ASSIGNED'],
  PROPOSAL_REJECTED: ['PROPOSAL_SUBMITTED'],
  PROPOSAL_APPROVED: ['ADVISOR_ASSIGNED'],
  ADVISOR_ASSIGNED: ['IN_PROGRESS', 'PROPOSAL_SUBMITTED'],
  IN_PROGRESS: ['REVISION_REQUIRED', 'PLAGIARISM_CHECK', 'AWAITING_DEFENSE_QUALIFICATION'],
  REVISION_REQUIRED: ['IN_PROGRESS', 'PLAGIARISM_CHECK', 'AWAITING_DEFENSE_QUALIFICATION'],
  PLAGIARISM_CHECK: ['REVISION_REQUIRED', 'AWAITING_DEFENSE_QUALIFICATION', 'IN_PROGRESS'],
  AWAITING_DEFENSE_QUALIFICATION: ['QUALIFIED_FOR_DEFENSE', 'NOT_QUALIFIED'],
  NOT_QUALIFIED: ['REVISION_REQUIRED', 'IN_PROGRESS', 'AWAITING_DEFENSE_QUALIFICATION'],
  QUALIFIED_FOR_DEFENSE: ['DEFENSE_SCHEDULED'],
  DEFENSE_SCHEDULED: ['DEFENSE_COMPLETED', 'QUALIFIED_FOR_DEFENSE'],
  DEFENSE_COMPLETED: ['COMPLETED', 'REVISION_REQUIRED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: [],
};

export function validateStatusTransition(
  current,
  next
) {
  if (current === next) {
    return { valid: true };
  }
  const allowed = ALLOWED_STATUS_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    return {
      valid: false,
      reason: `Invalid project status transition from ${current} to ${next}.`,
    };
  }
  return { valid: true };
}

// BR-01: Team Size (strictly 3–4 undergraduate students)
export function validateTeamSize(studentIds) {
  const uniqueIds = new Set(studentIds);
  if (uniqueIds.size !== studentIds.length) {
    return { valid: false, reason: 'Duplicate students cannot be added to the same team.' };
  }
  if (uniqueIds.size < 3 || uniqueIds.size > 4) {
    return {
      valid: false,
      reason: `BR-01 violation: Every final-year project team must contain 3 to 4 students (received ${uniqueIds.size}).`,
    };
  }
  return { valid: true };
}

// BR-04: Configurable Advisor Workload Calculation
// TODO — Requires stakeholder clarification: exact credit-hour equivalence per supervised team

export const DEFAULT_WORKLOAD_CONFIG = {
  creditHoursPerSupervisedTeam: 1.5,
  maxCombinedCreditHours: 15,
};

export function calculateAdvisorWorkload(
  teachingCreditHours,
  activeTeamCount,
  maxTeamCapacity,
  config = DEFAULT_WORKLOAD_CONFIG
) {
  const supervisionCreditHours = Number(
    (activeTeamCount * config.creditHoursPerSupervisedTeam).toFixed(2)
  );
  const totalCreditHours = Number((teachingCreditHours + supervisionCreditHours).toFixed(2));
  const utilizationPercent = Math.round(
    (totalCreditHours / Math.max(1, config.maxCombinedCreditHours)) * 100
  );
  const isOverloaded =
    activeTeamCount > maxTeamCapacity || totalCreditHours > config.maxCombinedCreditHours;
  const remainingTeamSlots = Math.max(0, maxTeamCapacity - activeTeamCount);

  return {
    teachingCreditHours,
    supervisionCreditHours,
    totalCreditHours,
    utilizationPercent,
    isOverloaded,
    remainingTeamSlots,
  };
}

// BR-05: Supervision Meetings (Monday–Friday, ~30 min configurable)
export function validateSupervisionMeeting(
  meetingDate,
  durationMinutes,
  strict30MinPolicy = false
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meetingDate)) {
    return { valid: false, reason: 'Meeting date must be in YYYY-MM-DD format.' };
  }
  const [year, month, day] = meetingDate.split('-').map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun, 6=Sat
  if (utcDay === 0 || utcDay === 6) {
    return {
      valid: false,
      reason: 'BR-05 violation: Supervision meetings must be scheduled Monday through Friday.',
    };
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 240) {
    return { valid: false, reason: 'Meeting duration must be between 1 and 240 minutes.' };
  }
  if (strict30MinPolicy && durationMinutes !== 30) {
    return {
      valid: false,
      reason: 'Department strict policy requires supervision meetings to be exactly 30 minutes.',
    };
  }
  if (durationMinutes !== 30) {
    return {
      valid: true,
      warning: 'Standard weekly supervision duration is 30 minutes (0.5 hours).',
    };
  }
  return { valid: true };
}

// BR-06: Examiner Anonymity Enforcement & Centralized Authorization

export function canViewExaminerIdentity(ctx) {
  if (ctx.viewerRole === 'DEPARTMENT_HEAD') return true;
  if (ctx.viewerRole === 'EXAMINER') {
    if (ctx.targetExaminerId != null && ctx.viewerExaminerId != null) {
      return ctx.targetExaminerId === ctx.viewerExaminerId;
    }
    return Boolean(ctx.viewerExaminerId);
  }
  if (ctx.viewerRole === 'ADVISOR') {
    return Boolean(ctx.supervisorCanViewExaminer);
  }
  if (ctx.viewerRole === 'STUDENT') {
    return Boolean(ctx.revealExaminerAfterDefense && ctx.defenseStatus === 'COMPLETED');
  }
  return false;
}

export function sanitizeDefenseForRole(
  defense,
  viewerRole,
  revealExaminerAfterDefense = false,
  supervisorCanViewExaminer = false,
  viewerExaminerId = null
) {
  const canSeePanel = canViewExaminerIdentity({
    viewerRole,
    viewerExaminerId,
    revealExaminerAfterDefense,
    supervisorCanViewExaminer,
    defenseStatus: defense.status,
  });

  if (!canSeePanel) {
    const { examiners: _hidden, ...rest } = defense;
    return {
      ...rest,
      examiners: [],
      examinerVisibilityNotice:
        viewerRole === 'ADVISOR'
          ? 'Assigned examiner identity is restricted by departmental policy.'
          : 'Examiner identity is confidential prior to defense per institutional policy (BR-06).',
    };
  }

  if (viewerRole === 'EXAMINER' && viewerExaminerId != null) {
    return {
      ...defense,
      examiners: (defense.examiners ?? []).filter((ex) => ex.examinerId === viewerExaminerId),
    };
  }

  return defense;
}

// Section 18 + BR-10 + Defense Scheduling Engine & Conflict Detection

export function parseTimeToMinutes(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function addMinutesToTime(hhmm, durationMinutes) {
  const start = parseTimeToMinutes(hhmm);
  if (start < 0) return hhmm;
  const total = Math.min(23 * 60 + 59, Math.max(0, start + durationMinutes));
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function timeRangesOverlap(
  startA,
  endA,
  startB,
  endB
) {
  const sA = parseTimeToMinutes(startA);
  const eA = parseTimeToMinutes(endA);
  const sB = parseTimeToMinutes(startB);
  const eB = parseTimeToMinutes(endB);
  if (sA < 0 || eA < 0 || sB < 0 || eB < 0) return false;
  return sA < eB && sB < eA;
}

export function validateDefenseSchedule(
  candidate,
  existingSlots,
  projectQualificationStatus
) {
  const conflicts = [];
  const conflictDetails = [];

  const pushConflict = (detail) => {
    conflictDetails.push(detail);
    conflicts.push(detail.message);
  };

  if (projectQualificationStatus !== 'QUALIFIED') {
    pushConflict({
      type: 'VALIDATION',
      message:
        'BR-08 violation: Only projects qualified by their advisor may be scheduled for defense.',
    });
  }

  const startMin = parseTimeToMinutes(candidate.startTime);
  const endMin = parseTimeToMinutes(candidate.endTime);
  if (startMin < 0 || endMin < 0 || endMin <= startMin) {
    pushConflict({
      type: 'VALIDATION',
      message: 'Defense end time must be strictly after start time (HH:mm).',
    });
  }

  if (candidate.mode === 'IN_PERSON' && !candidate.roomId) {
    pushConflict({
      type: 'VALIDATION',
      message: 'BR-10 violation: An in-person defense requires an allocated room.',
    });
  }

  if (candidate.mode === 'ONLINE') {
    if (!candidate.onlineMeetingLink || !/^https?:\/\//i.test(candidate.onlineMeetingLink.trim())) {
      pushConflict({
        type: 'VALIDATION',
        message: 'BR-10 violation: An online defense requires a valid https:// meeting URL.',
      });
    }
  }

  for (const existing of existingSlots) {
    if (existing.status === 'CANCELLED') continue;
    if (candidate.id && existing.id === candidate.id) continue;

    // Prevent scheduling duplicate active defense for the same project
    if (existing.projectId === candidate.projectId) {
      pushConflict({
        type: 'PROJECT',
        conflictingProjectCode: existing.projectCode,
        conflictingTime: `${existing.defenseDate} ${existing.startTime}–${existing.endTime}`,
        message: `Project scheduling conflict: This project already has a defense booked on ${existing.defenseDate} (${existing.startTime}–${existing.endTime}).`,
      });
      continue;
    }

    if (existing.defenseDate !== candidate.defenseDate) continue;

    if (
      !timeRangesOverlap(
        candidate.startTime,
        candidate.endTime,
        existing.startTime,
        existing.endTime
      )
    ) {
      continue;
    }

    const existingProjLabel = existing.projectCode ? ` for ${existing.projectCode}` : '';
    const existingTimeRange = `${existing.startTime}–${existing.endTime}`;

    // Room conflict
    if (
      candidate.mode === 'IN_PERSON' &&
      existing.mode === 'IN_PERSON' &&
      candidate.roomId &&
      existing.roomId === candidate.roomId
    ) {
      const roomLabel = existing.roomCode ? `${existing.roomCode}` : `Room #${candidate.roomId}`;
      pushConflict({
        type: 'ROOM',
        roomCode: roomLabel,
        conflictingProjectCode: existing.projectCode,
        conflictingTime: existingTimeRange,
        message: `Room scheduling conflict: ${roomLabel} is already booked${existingProjLabel} on ${existing.defenseDate} (${existingTimeRange}).`,
      });
    }

    // Examiner conflict
    const sharedExaminers = candidate.examinerIds.filter((id) =>
      existing.examinerIds.includes(id)
    );
    if (sharedExaminers.length > 0) {
      const names = (existing.examiners ?? [])
        .filter((e) => sharedExaminers.includes(e.examinerId))
        .map((e) => e.fullName);
      const label =
        names.length > 0
          ? names.join(', ')
          : `Examiner #${sharedExaminers.join(', #')}`;
      pushConflict({
        type: 'EXAMINER',
        conflictingProjectCode: existing.projectCode,
        conflictingTime: existingTimeRange,
        roomCode: existing.roomCode ?? null,
        message: `Examiner scheduling conflict: ${label} is already assigned to another defense${existingProjLabel} on ${existing.defenseDate} (${existingTimeRange}).`,
      });
    }

    // Supervisor conflict
    if (candidate.advisorId && existing.advisorId && candidate.advisorId === existing.advisorId) {
      const advisorLabel = candidate.advisorName || existing.advisorName || `Supervisor #${candidate.advisorId}`;
      pushConflict({
        type: 'SUPERVISOR',
        conflictingProjectCode: existing.projectCode,
        conflictingTime: existingTimeRange,
        message: `Supervisor scheduling conflict: ${advisorLabel} is already supervising a defense${existingProjLabel} during ${existingTimeRange} on ${existing.defenseDate}.`,
      });
    }
  }

  return {
    valid: conflicts.length === 0,
    conflicts,
    conflictDetails,
  };
}

// BR-09: Plagiarism Status Classification (configurable threshold; TODO stakeholder confirmation)
export function evaluatePlagiarismStatus(
  similarityPercent,
  maxAllowedPercent = 20
) {
  if (similarityPercent <= maxAllowedPercent * 0.75) {
    return 'PASSED';
  }
  if (similarityPercent <= maxAllowedPercent) {
    return 'REVIEW_REQUIRED';
  }
  return 'FAILED';
}

// Section 11: Document Upload Validation
export const ALLOWED_DOCUMENT_EXTENSIONS = ['.pdf', '.doc', '.docx', '.ppt', '.pptx'];
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateDocumentUpload(
  filename,
  sizeBytes
) {
  const lower = filename.trim().toLowerCase();
  const ext = lower.slice(lower.lastIndexOf('.'));
  if (!ALLOWED_DOCUMENT_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      reason: `Unsupported file type "${ext || 'unknown'}". Allowed formats: PDF, DOC, DOCX, PPT, PPTX.`,
    };
  }
  if (sizeBytes <= 0) {
    return { valid: false, reason: 'Uploaded file cannot be empty.' };
  }
  if (sizeBytes > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      reason: 'File exceeds the 10 MB maximum upload size limit.',
    };
  }
  return { valid: true };
}

// Configurable Evaluation Score Aggregation (TODO stakeholder confirmation on exact grading weights)
export function computeWeightedEvaluationScore(
  technicalScore,
  documentationScore,
  presentationScore,
  weights = { technical: 0.45, documentation: 0.3, presentation: 0.25 }
) {
  const total = Number(
    (
      technicalScore * weights.technical +
      documentationScore * weights.documentation +
      presentationScore * weights.presentation
    ).toFixed(2)
  );
  let letterGrade = 'F';
  if (total >= 90) letterGrade = 'A';
  else if (total >= 85) letterGrade = 'A-';
  else if (total >= 80) letterGrade = 'B+';
  else if (total >= 75) letterGrade = 'B';
  else if (total >= 70) letterGrade = 'B-';
  else if (total >= 65) letterGrade = 'C+';
  else if (total >= 60) letterGrade = 'C';
  else if (total >= 50) letterGrade = 'D';
  return { totalScore: total, letterGrade };
}

// ==================== AUTOMATED DEADLINE MANAGEMENT ====================
export const MILESTONE_TYPES = [
  'TOPIC_SELECTION',
  'PROPOSAL_SUBMISSION',
  'PROPOSAL_APPROVAL',
  'PROPOSAL_REVISION',
  'REQUIREMENTS_ANALYSIS',
  'LITERATURE_REVIEW',
  'METHODOLOGY',
  'SYSTEM_DESIGN',
  'IMPLEMENTATION',
  'TESTING',
  'DOCUMENTATION',
  'FINAL_REPORT',
  'FINAL_SUBMISSION',
  'DEFENSE',
  'CUSTOM',
];

export const MILESTONE_TYPE_LABELS = {
  TOPIC_SELECTION: 'Topic Selection',
  PROPOSAL_SUBMISSION: 'Proposal Development',
  PROPOSAL_APPROVAL: 'Proposal Approval',
  PROPOSAL_REVISION: 'Proposal Revision',
  REQUIREMENTS_ANALYSIS: 'Requirements Analysis',
  LITERATURE_REVIEW: 'Literature Review',
  METHODOLOGY: 'Methodology',
  SYSTEM_DESIGN: 'System Design',
  IMPLEMENTATION: 'Implementation',
  TESTING: 'Testing',
  DOCUMENTATION: 'Documentation',
  FINAL_REPORT: 'Final Report',
  FINAL_SUBMISSION: 'Final Submission',
  DEFENSE: 'Defense Preparation',
  CUSTOM: 'Custom Milestone',
};

export const MILESTONE_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'SUBMITTED',
  'REVISION_REQUIRED',
  'COMPLETED',
];

export const DEFAULT_DEADLINE_WARNING_CONFIG = {
  warningDays: 7,
  urgentWarningDays: 3,
  finalWarningDays: 1,
};

export function diffCalendarDays(targetYmd, referenceDate = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetYmd.trim());
  if (!match) return 0;
  const targetUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );
  return Math.round((targetUtc - refUtc) / (24 * 60 * 60 * 1000));
}

export function diffDaysSince(dateOrIso, referenceDate = new Date()) {
  if (!dateOrIso) return null;
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return null;
  const targetUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );
  return Math.max(0, Math.round((refUtc - targetUtc) / (24 * 60 * 60 * 1000)));
}

export function computeMilestoneDeadlineState(
  dueDate,
  isCompleted,
  config = DEFAULT_DEADLINE_WARNING_CONFIG,
  referenceDate = new Date()
) {
  const daysRemaining = diffCalendarDays(dueDate, referenceDate);

  if (isCompleted) {
    return {
      daysRemaining,
      isOverdue: false,
      isDueSoon: false,
      deadlineStatus: 'COMPLETED',
      warningTier: 'NONE',
    };
  }

  const isOverdue = daysRemaining < 0;
  const isDueSoon = daysRemaining >= 0 && daysRemaining <= config.warningDays;
  const deadlineStatus = isOverdue
    ? 'OVERDUE'
    : isDueSoon
    ? 'DUE_SOON'
    : 'UPCOMING';

  let warningTier = 'NONE';
  if (daysRemaining < 0) warningTier = 'OVERDUE';
  else if (daysRemaining === 0) warningTier = 'DUE_TODAY';
  else if (daysRemaining <= config.finalWarningDays) warningTier = 'FINAL';
  else if (daysRemaining <= config.urgentWarningDays) warningTier = 'URGENT';
  else if (daysRemaining <= config.warningDays) warningTier = 'WARNING';

  return {
    daysRemaining,
    isOverdue,
    isDueSoon,
    deadlineStatus,
    warningTier,
  };
}

// ==================== EARLY WARNING & PROJECT RISK ENGINE ====================

export const DEFAULT_RISK_CONFIG = {
  weights: {
    overdueMilestone: 25,
    noMeeting: 20,
    noSubmission: 20,
    progressUnchanged: 15,
    approachingDeadline: 10,
    missedMilestone: 20,
    pendingProposalLong: 15,
    revisionRequired: 15,
  },
  thresholds: {
    medium: 20,
    high: 45,
    critical: 70,
  },
  noMeetingWarningDays: 14,
  noSubmissionWarningDays: 21,
  noProgressWarningDays: 14,
  approachingDeadlineDays: 7,
  pendingProposalWarningDays: 10,
};

export function evaluateProjectHealth(
  input,
  config = DEFAULT_RISK_CONFIG,
  referenceDate = new Date()
) {
  if (input.status === 'COMPLETED' || input.status === 'ARCHIVED') {
    return {
      riskScore: 0,
      riskLevel: 'LOW',
      summary: 'Project completed and archived.',
      reasons: [],
      recommendedAction: 'No action required.',
      factors: {},
    };
  }

  let score = 0;
  const reasons = [];
  const factors = {};
  const w = config.weights;

  const overdueMilestones = [];
  const approachingMilestones = [];

  for (const m of input.milestones) {
    if (m.isCompleted) continue;
    const daysRemaining = diffCalendarDays(m.dueDate, referenceDate);
    if (daysRemaining < 0) {
      overdueMilestones.push({ title: m.title, daysOverdue: Math.abs(daysRemaining) });
    } else if (daysRemaining <= config.approachingDeadlineDays) {
      approachingMilestones.push({ title: m.title, daysRemaining });
    }
  }

  if (overdueMilestones.length > 0) {
    overdueMilestones.sort((a, b) => b.daysOverdue - a.daysOverdue);
    const worst = overdueMilestones[0];
    score += w.overdueMilestone;
    factors.overdueMilestone = w.overdueMilestone;
    reasons.push(
      `${worst.title} overdue by ${worst.daysOverdue} day${worst.daysOverdue === 1 ? '' : 's'}`
    );

    if (worst.daysOverdue >= 7 || overdueMilestones.length >= 2) {
      score += w.missedMilestone;
      factors.missedMilestone = w.missedMilestone;
      if (overdueMilestones.length >= 2) {
        reasons.push(`${overdueMilestones.length} incomplete milestones past due date`);
      } else {
        reasons.push(`Critical milestone delay (>= 7 days past deadline)`);
      }
    }
  }

  if (approachingMilestones.length > 0 && overdueMilestones.length === 0) {
    approachingMilestones.sort((a, b) => a.daysRemaining - b.daysRemaining);
    const next = approachingMilestones[0];
    score += w.approachingDeadline;
    factors.approachingDeadline = w.approachingDeadline;
    reasons.push(
      next.daysRemaining === 0
        ? `${next.title} deadline is due today`
        : `${next.title} deadline in ${next.daysRemaining} day${next.daysRemaining === 1 ? '' : 's'}`
    );
  }

  const projectAgeDays = diffDaysSince(input.createdAt, referenceDate) ?? 0;

  // Check supervision meeting cadence once advisor assigned or in active phase
  if (input.hasAdvisor) {
    const meetingGap = input.lastMeetingDate
      ? diffDaysSince(input.lastMeetingDate, referenceDate)
      : projectAgeDays;
    if (meetingGap !== null && meetingGap > config.noMeetingWarningDays) {
      score += w.noMeeting;
      factors.noMeeting = w.noMeeting;
      reasons.push(
        input.lastMeetingDate
          ? `No supervision meeting for ${meetingGap} days`
          : `No supervision meeting logged yet (${meetingGap} days since project start)`
      );
    }
  }

  // Check document / deliverable submission activity beyond initial team formation
  if (input.status !== 'TEAM_FORMATION') {
    const subGap = input.lastSubmissionAt
      ? diffDaysSince(input.lastSubmissionAt, referenceDate)
      : projectAgeDays;
    if (subGap !== null && subGap > config.noSubmissionWarningDays) {
      score += w.noSubmission;
      factors.noSubmission = w.noSubmission;
      reasons.push(
        input.lastSubmissionAt
          ? `No document submission for ${subGap} days`
          : `No project documents submitted (${subGap} days elapsed)`
      );
    }
  }

  // Progress stalled
  if (input.progressPercentage < 100) {
    const progressGap = input.lastProgressAt
      ? diffDaysSince(input.lastProgressAt, referenceDate)
      : diffDaysSince(input.updatedAt, referenceDate);
    if (progressGap !== null && progressGap > config.noProgressWarningDays) {
      score += w.progressUnchanged;
      factors.progressUnchanged = w.progressUnchanged;
      reasons.push(`Progress unchanged at ${input.progressPercentage}% for ${progressGap} days`);
    }
  }

  // Proposal stalled in review
  if (
    (input.status === 'PROPOSAL_SUBMITTED' || input.status === 'PROPOSAL_UNDER_REVIEW') &&
    input.proposalSubmittedAt
  ) {
    const waitDays = diffDaysSince(input.proposalSubmittedAt, referenceDate) ?? 0;
    if (waitDays > config.pendingProposalWarningDays) {
      score += w.pendingProposalLong;
      factors.pendingProposalLong = w.pendingProposalLong;
      reasons.push(`Proposal awaiting review for ${waitDays} days`);
    }
  }

  // Unresolved revision / rejection / not-qualified state
  if (
    input.status === 'REVISION_REQUIRED' ||
    input.status === 'PROPOSAL_REJECTED' ||
    input.status === 'NOT_QUALIFIED' ||
    input.hasOpenRevisionDocument
  ) {
    score += w.revisionRequired;
    factors.revisionRequired = w.revisionRequired;
    reasons.push('Required revision has not yet been cleared');
  }

  // Defense approaching while still lacking clearance
  if (input.scheduledDefenseDate && input.defenseQualificationStatus !== 'QUALIFIED') {
    const defDays = diffCalendarDays(input.scheduledDefenseDate, referenceDate);
    if (defDays >= 0 && defDays <= config.approachingDeadlineDays) {
      score += w.approachingDeadline;
      factors.defenseApproaching = w.approachingDeadline;
      reasons.push(`Defense date in ${defDays} day(s) without final qualification clearance`);
    }
  }

  const normalizedScore = Math.min(100, Math.max(0, Math.round(score)));
  const t = config.thresholds;

  let riskLevel = 'LOW';
  let summary = 'Project is progressing normally.';

  if (normalizedScore >= t.critical) {
    riskLevel = 'CRITICAL';
    summary = 'Project requires immediate intervention.';
  } else if (normalizedScore >= t.high) {
    riskLevel = 'HIGH';
    summary = 'Project is significantly behind schedule.';
  } else if (normalizedScore >= t.medium) {
    riskLevel = 'MEDIUM';
    summary = 'Some deadlines or activities require attention.';
  }

  let recommendedAction = 'Continue weekly supervision cadence and milestone tracking.';
  if (factors.revisionRequired) {
    recommendedAction = 'Submit revised deliverable and request advisor re-evaluation.';
  } else if (factors.overdueMilestone || factors.missedMilestone) {
    recommendedAction = input.hasAdvisor
      ? 'Schedule an immediate supervision meeting and submit overdue milestone deliverable.'
      : 'Assign an advisor and submit overdue milestone deliverable.';
  } else if (factors.noMeeting) {
    recommendedAction = 'Schedule a supervision meeting.';
  } else if (factors.pendingProposalLong) {
    recommendedAction = 'Complete proposal review decision and assign faculty advisor.';
  } else if (factors.noSubmission || factors.progressUnchanged) {
    recommendedAction = 'Upload latest deliverable and record an updated progress milestone.';
  } else if (factors.approachingDeadline || factors.defenseApproaching) {
    recommendedAction = 'Review upcoming deadline requirements prior to due date.';
  }

  return {
    riskScore: normalizedScore,
    riskLevel,
    summary,
    reasons,
    recommendedAction,
    factors,
  };
}

// Constraint 7 / BR-09: Approved external plagiarism checking providers
export const EXTERNAL_PLAGIARISM_PROVIDERS = [
  'Turnitin API',
  'iThenticate',
  'Copyleaks API',
  'Ouriginal (Urkund)',
  'CrossRef Similarity Check',
  'PlagScan API',
];

export function isExternalPlagiarismProvider(providerName) {
  const normalized = providerName.trim().toLowerCase();
  if (!normalized || normalized.length < 3) {
    return false;
  }
  const blockedPlaceholders = ['manual', 'internal', 'self check', 'self-check', 'none', 'local'];
  if (blockedPlaceholders.some((term) => normalized.includes(term))) {
    return false;
  }
  const recognizedPrefixes = [
    'turnitin',
    'ithenticate',
    'copyleaks',
    'ouriginal',
    'urkund',
    'crossref',
    'plagscan',
    'external',
  ];
  return recognizedPrefixes.some((prefix) => normalized.includes(prefix));
}

// Institutional Self-Registration & Account Validation Rules
export const SELF_REGISTRATION_ROLES = [
  'STUDENT',
  'ADVISOR',
  'EXAMINER',
  'DEPARTMENT_HEAD',
];

export const DBU_EMAIL_DOMAIN = '@dbu.edu.et';
export const DBU_INSTITUTIONAL_EMAIL_REGEX =
  /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?@dbu\.edu\.et$/;

// Universal DBU170xxxx Institutional ID for ALL 4 actor roles (Student, Advisor, Examiner, Department Head)
export const DBU_ACTOR_ID_REGEX = /^DBU170\d{4,6}$/;

export function formatDefaultDbuActorId(userId) {
  return `DBU170${String(userId).padStart(4, '0')}`;
}

export function validateDbuActorId(rawId) {
  const normalized = String(rawId ?? '').trim().toUpperCase();
  if (!normalized) {
    return {
      valid: false,
      normalizedId: '',
      reason: 'Institutional ID is required (format: DBU170xxxx, e.g., DBU1700610).',
    };
  }
  if (!DBU_ACTOR_ID_REGEX.test(normalized)) {
    return {
      valid: false,
      normalizedId: normalized,
      reason: 'Institutional ID must follow the format DBU170xxxx (e.g., DBU1700610).',
    };
  }
  return { valid: true, normalizedId: normalized };
}

export function normalizeDbuEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function validateDbuInstitutionalEmail(email) {
  const normalized = normalizeDbuEmail(email);
  if (!normalized) {
    return { valid: false, normalizedEmail: '', reason: 'Institutional email address is required.' };
  }
  if (normalized.includes('..')) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason: 'Email address cannot contain consecutive dots.',
    };
  }
  if (!DBU_INSTITUTIONAL_EMAIL_REGEX.test(normalized)) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason: 'Only institutional email addresses formatted as name@dbu.edu.et are accepted.',
    };
  }
  return { valid: true, normalizedEmail: normalized };
}

export function validateRegistrationPassword(password, confirmPassword) {
  const value = String(password ?? '');
  if (value.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
    return {
      valid: false,
      reason: 'Password must include uppercase, lowercase, and numeric characters.',
    };
  }
  if (confirmPassword !== undefined && value !== String(confirmPassword)) {
    return { valid: false, reason: 'Password and confirm password do not match.' };
  }
  return { valid: true };
}

// Profile Photo Upload Validation Rules (all 4 roles)
export const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_AVATAR_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const ALLOWED_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function validateAvatarFileMeta(filename, mimeType, fileSizeBytes) {
  const cleanName = String(filename ?? '').trim().toLowerCase();
  const hasAllowedExt = ALLOWED_AVATAR_EXTENSIONS.some((ext) => cleanName.endsWith(ext));
  if (!hasAllowedExt) {
    return {
      valid: false,
      reason: 'Only JPG, JPEG, PNG, and WebP profile photos are supported.',
    };
  }
  const cleanMime = String(mimeType ?? '').trim().toLowerCase();
  if (cleanMime && !ALLOWED_AVATAR_MIME_TYPES.includes(cleanMime)) {
    return {
      valid: false,
      reason: 'Invalid image content type. Upload a JPG, JPEG, PNG, or WebP image.',
    };
  }
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { valid: false, reason: 'Selected image file is empty.' };
  }
  if (fileSizeBytes > MAX_AVATAR_SIZE_BYTES) {
    return { valid: false, reason: 'Profile photo must not exceed 5 MB.' };
  }
  return { valid: true };
}

// ==================== SRS COMPLIANCE: RUBRIC, GRADING, MILESTONES & TEAM RULES ====================

// SRS FR-94: Default 10 weighted milestones (10% each); first 3 marked Completed upon proposal approval
export const DEFAULT_10_SRS_MILESTONES = [
  { milestoneType: 'TOPIC_SELECTION', title: 'Topic Selection', weightPercent: 10, offsetDays: 0, completedOnApproval: true },
  { milestoneType: 'PROPOSAL_SUBMISSION', title: 'Proposal Development', weightPercent: 10, offsetDays: 0, completedOnApproval: true },
  { milestoneType: 'PROPOSAL_APPROVAL', title: 'Proposal Approval', weightPercent: 10, offsetDays: 0, completedOnApproval: true },
  { milestoneType: 'REQUIREMENTS_ANALYSIS', title: 'Requirements Analysis', weightPercent: 10, offsetDays: 14, completedOnApproval: false },
  { milestoneType: 'SYSTEM_DESIGN', title: 'System Design', weightPercent: 10, offsetDays: 28, completedOnApproval: false },
  { milestoneType: 'IMPLEMENTATION', title: 'Implementation', weightPercent: 10, offsetDays: 56, completedOnApproval: false },
  { milestoneType: 'TESTING', title: 'Testing', weightPercent: 10, offsetDays: 70, completedOnApproval: false },
  { milestoneType: 'DOCUMENTATION', title: 'Documentation', weightPercent: 10, offsetDays: 80, completedOnApproval: false },
  { milestoneType: 'FINAL_SUBMISSION', title: 'Final Submission', weightPercent: 10, offsetDays: 88, completedOnApproval: false },
  { milestoneType: 'DEFENSE', title: 'Defense Preparation', weightPercent: 10, offsetDays: 98, completedOnApproval: false },
];

// SRS FR-98: Auto-calculate project completion from completed milestone weights (capped 0–100)
export function computeWeightedProgressFromMilestones(milestones = []) {
  if (!Array.isArray(milestones) || milestones.length === 0) return 0;
  const totalWeight = milestones.reduce((acc, m) => acc + Math.max(0, Number(m.weightPercent ?? 0)), 0);
  if (totalWeight <= 0) {
    const doneCount = milestones.filter((m) => m.isCompleted || m.status === 'COMPLETED').length;
    return Math.round((doneCount / milestones.length) * 100);
  }
  const completedWeight = milestones
    .filter((m) => m.isCompleted || m.status === 'COMPLETED')
    .reduce((acc, m) => acc + Math.max(0, Number(m.weightPercent ?? 0)), 0);
  return Math.min(100, Math.max(0, Math.round((completedWeight / totalWeight) * 100)));
}

// SRS Table 4.1 / FR-99: Default 9-criterion evaluation rubric summing to 100%
export const DEFAULT_SRS_RUBRIC_CRITERIA = [
  { name: 'Problem Identification', weightPercent: 10 },
  { name: 'Literature Review', weightPercent: 10 },
  { name: 'Requirements Analysis', weightPercent: 10 },
  { name: 'System Design', weightPercent: 15 },
  { name: 'Implementation', weightPercent: 20 },
  { name: 'Testing', weightPercent: 10 },
  { name: 'Documentation', weightPercent: 10 },
  { name: 'Presentation', weightPercent: 10 },
  { name: 'Q&A', weightPercent: 5 },
];

// SRS Table 4.2 / FR-101: Default institutional grade scale
export const DEFAULT_SRS_GRADE_SCALE = [
  { letterGrade: 'A+', minScore: 90, maxScore: 100, gradePoint: 4.0, description: 'Excellent' },
  { letterGrade: 'A', minScore: 85, maxScore: 89.99, gradePoint: 4.0, description: 'Very Good' },
  { letterGrade: 'A-', minScore: 80, maxScore: 84.99, gradePoint: 3.75, description: 'Good' },
  { letterGrade: 'B+', minScore: 75, maxScore: 79.99, gradePoint: 3.5, description: 'Above Average' },
  { letterGrade: 'B', minScore: 70, maxScore: 74.99, gradePoint: 3.0, description: 'Satisfactory' },
  { letterGrade: 'B-', minScore: 65, maxScore: 69.99, gradePoint: 2.75, description: 'Fair' },
  { letterGrade: 'C+', minScore: 60, maxScore: 64.99, gradePoint: 2.5, description: 'Average' },
  { letterGrade: 'C', minScore: 50, maxScore: 59.99, gradePoint: 2.0, description: 'Pass' },
  { letterGrade: 'D', minScore: 40, maxScore: 49.99, gradePoint: 1.0, description: 'Marginal Fail' },
  { letterGrade: 'F', minScore: 0, maxScore: 39.99, gradePoint: 0.0, description: 'Fail' },
];

export function validateRubricWeights(criteria = []) {
  if (!Array.isArray(criteria) || criteria.length === 0) {
    return { valid: false, totalWeight: 0, reason: 'At least one rubric criterion is required.' };
  }
  let totalWeight = 0;
  const seenNames = new Set();
  for (const c of criteria) {
    const name = String(c?.name ?? '').trim();
    const weight = Number(c?.weightPercent);
    if (name.length < 2) {
      return { valid: false, totalWeight, reason: 'Each rubric criterion must have a descriptive name.' };
    }
    if (seenNames.has(name.toLowerCase())) {
      return { valid: false, totalWeight, reason: `Duplicate rubric criterion "${name}".` };
    }
    seenNames.add(name.toLowerCase());
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100) {
      return { valid: false, totalWeight, reason: `Weight for "${name}" must be between 1 and 100.` };
    }
    totalWeight += weight;
  }
  const rounded = Number(totalWeight.toFixed(2));
  if (Math.abs(rounded - 100) > 0.01) {
    return {
      valid: false,
      totalWeight: rounded,
      reason: `BR-15 violation: Evaluation rubric weights must total exactly 100% (currently ${rounded}%).`,
    };
  }
  return { valid: true, totalWeight: rounded };
}

export function resolveLetterGradeFromScale(score, gradeScale = DEFAULT_SRS_GRADE_SCALE) {
  const numeric = Math.min(100, Math.max(0, Number(score) || 0));
  const sorted = [...gradeScale].sort((a, b) => Number(b.minScore) - Number(a.minScore));
  for (const row of sorted) {
    if (numeric >= Number(row.minScore) && numeric <= Number(row.maxScore) + 0.009) {
      return {
        letterGrade: row.letterGrade,
        gradePoint: Number(row.gradePoint),
        description: row.description,
      };
    }
  }
  return { letterGrade: 'F', gradePoint: 0.0, description: 'Fail' };
}

export function computeRubricScore(
  criteriaScores = [],
  rubricCriteria = DEFAULT_SRS_RUBRIC_CRITERIA,
  gradeScale = DEFAULT_SRS_GRADE_SCALE
) {
  const weightMap = new Map(
    rubricCriteria.map((c) => [String(c.name).trim().toLowerCase(), Number(c.weightPercent)])
  );
  const totalWeight = rubricCriteria.reduce((acc, c) => acc + Number(c.weightPercent || 0), 0) || 100;
  let weightedSum = 0;

  for (const item of criteriaScores) {
    const key = String(item?.name ?? '').trim().toLowerCase();
    const weight = weightMap.get(key);
    if (!weight) continue;
    const rawScore = Math.min(100, Math.max(0, Number(item.score) || 0));
    weightedSum += rawScore * (weight / totalWeight);
  }

  const totalScore = Number(weightedSum.toFixed(2));
  const grade = resolveLetterGradeFromScale(totalScore, gradeScale);
  return {
    totalScore,
    ...grade,
  };
}

// SRS FR-92: Check whether a department team formation deadline has passed (YYYY-MM-DD)
export function isFormationDeadlinePassed(formationDeadline, referenceDate = new Date()) {
  if (!formationDeadline || !/^\d{4}-\d{2}-\d{2}$/.test(String(formationDeadline).trim())) {
    return false;
  }
  return diffCalendarDays(String(formationDeadline).trim(), referenceDate) < 0;
}

// SRS FR-100: Compute composite final score from Advisor and Examiner averages
export function computeCompositeProjectScore(
  advisorScores = [],
  examinerScores = [],
  advisorSharePercent = 40,
  examinerSharePercent = 60,
  gradeScale = DEFAULT_SRS_GRADE_SCALE
) {
  const avg = (arr) =>
    arr.length === 0 ? null : arr.reduce((a, b) => a + Number(b || 0), 0) / arr.length;
  const advAvg = avg(advisorScores);
  const exAvg = avg(examinerScores);
  let totalScore = 0;
  if (advAvg !== null && exAvg !== null) {
    const sumShare = advisorSharePercent + examinerSharePercent || 100;
    totalScore = (advAvg * advisorSharePercent + exAvg * examinerSharePercent) / sumShare;
  } else if (exAvg !== null) {
    totalScore = exAvg;
  } else if (advAvg !== null) {
    totalScore = advAvg;
  } else {
    return null;
  }
  const rounded = Number(totalScore.toFixed(2));
  return {
    totalScore: rounded,
    advisorAverage: advAvg !== null ? Number(advAvg.toFixed(2)) : null,
    examinerAverage: exAvg !== null ? Number(exAvg.toFixed(2)) : null,
    ...resolveLetterGradeFromScale(rounded, gradeScale),
  };
}
