import { runDeadlineAlertSweep } from './deadlineService.js';
import { recalculateProjectHealth } from './projectHealthService.js';

export async function runDailyGovernanceSweep() {
  const [deadlineRes, healthRes] = await Promise.all([
    runDeadlineAlertSweep(),
    recalculateProjectHealth({ emitNotifications: true }),
  ]);

  return {
    deadlinesProcessed: deadlineRes.processed,
    deadlineNotificationsSent: deadlineRes.notificationsSent,
    projectsAssessed: healthRes.assessed,
    highOrCriticalProjects: healthRes.highOrCritical,
  };
}

export function startDailyGovernanceScheduler() {
  if (global._dbuGovernanceSchedulerTimer) return;

  // Daily recurring sweep every 24 hours (idempotent dedupe prevents duplicate alerts)
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  global._dbuGovernanceSchedulerTimer = setInterval(() => {
    runDailyGovernanceSweep().catch((err) => {
      console.error('Daily governance background sweep failed:', err);
    });
  }, ONE_DAY_MS);

  // Do not block Node process teardown
  global._dbuGovernanceSchedulerTimer.unref();
}
