import type { TaskStatus, TaskPriority } from './types';

// ─── Status helpers ────────────────────────────────────────────────────────

export const STATUS_LABEL: Record<TaskStatus, string> = {
  OPEN: 'To-Do',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Done',
  CANCELLED: 'Cancelled',
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status as TaskStatus] ?? status;
}

// ─── Priority helpers ──────────────────────────────────────────────────────

/** Returns a hex color accent for each priority. */
export function priorityColor(priority: string): string {
  if (priority === 'HIGH') return '#C8183A';
  if (priority === 'LOW') return '#6B746F';
  return '#1B5E3F'; // NORMAL → primary
}

export function priorityLabel(priority: string): string {
  if (priority === 'HIGH') return 'High';
  if (priority === 'LOW') return 'Low';
  return 'Normal';
}

// ─── Status transitions ───────────────────────────────────────────────────

type StatusAction = { label: string; next: TaskStatus; style: 'primary' | 'danger' | 'secondary' };

/** Returns the allowed status transition actions for a task. */
export function statusActions(current: TaskStatus): StatusAction[] {
  switch (current) {
    case 'OPEN':
      return [
        { label: 'Start', next: 'IN_PROGRESS', style: 'primary' },
        { label: 'Complete', next: 'COMPLETED', style: 'secondary' },
        { label: 'Cancel', next: 'CANCELLED', style: 'danger' },
      ];
    case 'IN_PROGRESS':
      return [
        { label: 'Complete', next: 'COMPLETED', style: 'primary' },
        { label: 'Re-open', next: 'OPEN', style: 'secondary' },
        { label: 'Cancel', next: 'CANCELLED', style: 'danger' },
      ];
    case 'COMPLETED':
      return [{ label: 'Re-open', next: 'OPEN', style: 'secondary' }];
    case 'CANCELLED':
      return [{ label: 'Re-open', next: 'OPEN', style: 'secondary' }];
    default:
      return [];
  }
}

// ─── Due date helpers ──────────────────────────────────────────────────────

/** "2026-12-11" or similar from ISO string — compact form for list cards. */
export function shortDueLabel(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const now = new Date();
  const due = new Date(dueAt);
  const diff = due.getTime() - now.getTime();
  if (diff < 0) return 'Overdue';
  if (diff < 86_400_000) {
    return 'Due today';
  }
  if (diff < 2 * 86_400_000) return 'Tomorrow';
  return due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** True when the task is overdue. */
export function isTaskOverdue(dueAt: string | null, status: TaskStatus): boolean {
  if (!dueAt || status === 'COMPLETED' || status === 'CANCELLED') return false;
  return new Date(dueAt) < new Date();
}

// ─── Validation helpers ────────────────────────────────────────────────────

/** Returns an error message or null if title is valid. */
export function validateTitle(title: string): string | null {
  const t = title.trim();
  if (!t) return 'Title is required.';
  if (t.length < 2) return 'Title must be at least 2 characters.';
  if (t.length > 200) return 'Title must be under 200 characters.';
  return null;
}

/** Returns an error message or null if ISO date string is valid. */
export function validateDueDate(value: string): string | null {
  if (!value.trim()) return null; // optional
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return 'Use YYYY-MM-DD format.';
  const d = new Date(value.trim());
  if (isNaN(d.getTime())) return 'Invalid date.';
  return null;
}

// ─── Assignees display ────────────────────────────────────────────────────

/** "John D, Jane S" — comma-joined first names. */
export function assigneesLabel(assignments: Array<{ user: { displayName: string } }>): string {
  if (!assignments.length) return 'Unassigned';
  return assignments
    .map(a => a.user.displayName.split(' ')[0])
    .slice(0, 3)
    .join(', ') + (assignments.length > 3 ? ` +${assignments.length - 3}` : '');
}

// ─── Status badge colors ──────────────────────────────────────────────────

type BadgeStyle = { bg: string; text: string };

export function statusBadgeStyle(status: string): BadgeStyle {
  switch (status) {
    case 'OPEN':        return { bg: '#E0F2FE', text: '#0369A1' };
    case 'IN_PROGRESS': return { bg: '#FEF9C3', text: '#854D0E' };
    case 'COMPLETED':   return { bg: '#DCFCE7', text: '#166534' };
    case 'CANCELLED':   return { bg: '#F3F4F6', text: '#6B7280' };
    default:            return { bg: '#F3F4F6', text: '#6B7280' };
  }
}
