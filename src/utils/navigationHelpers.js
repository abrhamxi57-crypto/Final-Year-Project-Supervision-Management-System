export function resolveNotificationEntityRoute(
  role,
  entityType
) {
  const t = (entityType || '').toLowerCase();

  if (role === 'DEPARTMENT_HEAD') {
    switch (t) {
      case 'proposal':
        return '/admin/proposals';
      case 'milestone':
        return '/admin/milestones';
      case 'document':
        return '/admin/progress';
      case 'meeting':
        return '/admin/progress';
      case 'defense':
        return '/admin/defenses';
      case 'team':
        return '/admin/teams';
      case 'project':
        return '/admin/projects';
      default:
        return '/admin/dashboard';
    }
  }

  if (role === 'ADVISOR') {
    switch (t) {
      case 'proposal':
        return '/advisor/proposals';
      case 'milestone':
        return '/advisor/milestones';
      case 'document':
        return '/advisor/documents';
      case 'meeting':
        return '/advisor/meetings';
      case 'defense':
        return '/advisor/qualification';
      case 'project':
        return '/advisor/teams';
      default:
        return '/advisor/dashboard';
    }
  }

  if (role === 'EXAMINER') {
    switch (t) {
      case 'defense':
        return '/examiner/defenses';
      case 'document':
        return '/examiner/documents';
      case 'project':
        return '/examiner/projects';
      default:
        return '/examiner/dashboard';
    }
  }

  // STUDENT
  switch (t) {
    case 'proposal':
      return '/student/proposal';
    case 'milestone':
      return '/student/milestones';
    case 'document':
      return '/student/documents';
    case 'meeting':
      return '/student/meetings';
    case 'defense':
      return '/student/defense';
    case 'team':
      return '/student/team';
    case 'project':
      return '/student/project';
    default:
      return '/student/dashboard';
  }
}

export function formatRelativeTime(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function dispatchNotificationRefresh() {
  window.dispatchEvent(new Event('dbu:notifications-updated'));
}
