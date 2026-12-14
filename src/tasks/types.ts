export type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TaskPriority = 'HIGH' | 'NORMAL' | 'LOW';

export type TaskAssignment = {
  userId: string;
  user: { id: string; displayName: string };
};

export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  statusLabel: string;
  priority: TaskPriority;
  dueAt: string | null;
  createdBy: string;
  leadId: string | null;
  createdAt: string;
  updatedAt: string;
  lead: { id: string; companyName: string; leadType: string } | null;
  assignments: TaskAssignment[];
  _count: { comments: number; attachments: number };
  followUp: { id: string; dueAt: string; completedAt: string | null; leadId: string } | null;
};

export type TaskDetail = Task & {
  reminders: Array<{
    id: string;
    remindAt: string;
    channel: string;
    recipientId: string | null;
    sentAt: string | null;
    recurDays: number | null;
  }>;
  activities: Array<{
    id: string;
    actorId: string;
    action: string;
    details: Record<string, unknown>;
    createdAt: string;
    actor: { displayName: string };
  }>;
};

export type Comment = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; displayName: string };
};

export type TaskListResponse = {
  data: Task[];
  total: number;
  page: number;
  limit: number;
};

export type CreateTaskPayload = {
  title: string;
  description?: string;
  priority?: TaskPriority;
  dueAt?: string;
};
