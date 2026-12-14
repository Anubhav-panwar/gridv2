/** Greeting based on current IST hour. */
export function greeting(now = new Date()): string {
  // Approximate IST by adding 5.5 hours to UTC
  const istHour = (now.getUTCHours() + 5) % 24 + (now.getUTCMinutes() >= 30 ? 1 : 0);
  if (istHour >= 5 && istHour < 12) return 'Good morning';
  if (istHour >= 12 && istHour < 17) return 'Good afternoon';
  if (istHour >= 17 && istHour < 21) return 'Good evening';
  return 'Good night';
}

/** "Friday, 11 Dec 2026" from "2026-12-11". */
export function formatDashboardDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00+05:30`);
  return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

/** "10:30 AM" from ISO string. */
export function formatTime(isoString: string): string {
  return new Date(isoString).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();
}

/** Human-readable due label for a task. Returns "Overdue", "Today HH:MM", or a date. */
export function taskDueLabel(dueAt: string | null, todayFrom: Date, todayTo: Date): string | null {
  if (!dueAt) return null;
  const due = new Date(dueAt);
  if (due < todayFrom) return 'Overdue';
  if (due < todayTo) return `Today ${formatTime(dueAt)}`;
  return due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** True if the given ISO string is before today's start. */
export function isOverdue(isoString: string, todayFrom: Date): boolean {
  return new Date(isoString) < todayFrom;
}

/** "INDUSTRIAL" → "Industrial", "RETAIL" → "Retail", "TEAAS" → "TEaaS" */
export function leadTypeLabel(leadType: string): string {
  if (leadType === 'INDUSTRIAL') return 'Industrial';
  if (leadType === 'RETAIL') return 'Retail';
  if (leadType === 'TEAAS') return 'TEaaS';
  return leadType;
}

/** "HIGH" → "High", "NORMAL" → "Normal", "LOW" → "Low" */
export function priorityLabel(priority: string): string {
  return priority.charAt(0) + priority.slice(1).toLowerCase();
}

/** Total "due today" count across tasks and follow-ups. */
export function totalDueToday(tasksDueToday: number, followUpsDueToday: number): number {
  return tasksDueToday + followUpsDueToday;
}

/** Total overdue count across tasks and follow-ups. */
export function totalOverdue(overdueTasks: number, overdueFollowUps: number): number {
  return overdueTasks + overdueFollowUps;
}

/** Approximate IST day bounds for use in due-label calculation. */
export function istDayBoundsFromDate(isoDate: string): { from: Date; to: Date } {
  const from = new Date(`${isoDate}T00:00:00+05:30`);
  const to = new Date(from.getTime() + 86_400_000);
  return { from, to };
}
