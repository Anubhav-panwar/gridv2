export type TodaySummary = {
  openTasks: number;
  overdueTasks: number;
  tasksDueToday: number;
  overdueFollowUps: number;
  followUpsDueToday: number;
  siteVisits: number;
};

export type TodayAttendance = {
  available: boolean;
  checkedIn: boolean;
  status: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  officeName: string | null;
};

export type TodayTask = {
  id: string;
  title: string;
  dueAt: string | null;
  priority: string;
  status: string;
  lead: { id: string; companyName: string; leadType: string } | null;
};

export type TodayFollowUp = {
  id: string;
  dueAt: string;
  description: string | null;
  lead: { id: string; companyName: string; leadType: string };
  task: { id: string; title: string } | null;
};

export type TodayReminder = {
  id: string;
  remindAt: string;
  channel: string;
  sentAt: string | null;
  task: { id: string; title: string };
};

export type TodayVisit = {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  outcome: string | null;
  nextStep: string | null;
  lead: { id: string; companyName: string; leadType: string } | null;
};

export type TodayTimelineItem = {
  id: string;
  type: 'TASK' | 'FOLLOW_UP' | 'SITE_VISIT' | 'CHECK_IN';
  at: string;
  title: string;
  taskId?: string | null;
  leadId?: string | null;
  leadType?: string | null;
  completedAt?: string | null;
};

export type TodayFieldActivity = {
  available: boolean;
  activeSession: { id: string; startedAt: string; status: string } | null;
  message: string;
};

export type TodayData = {
  date: string;
  timezone: string;
  summary: TodaySummary;
  attendance: TodayAttendance;
  tasks: TodayTask[];
  followUps: TodayFollowUp[];
  reminders: TodayReminder[];
  visits: TodayVisit[];
  timeline: TodayTimelineItem[];
  fieldActivity: TodayFieldActivity;
};
