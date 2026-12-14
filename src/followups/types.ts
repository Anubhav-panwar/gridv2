export type FollowUp = {
  id: string;
  dueAt: string;
  description: string | null;
  completedAt: string | null;
  leadId: string;
  lead: {
    id: string;
    companyName: string;
    leadType: string;
    stage: string;
    ownerId: string;
    owner: { displayName: string };
  };
  task: { id: string; title: string; status: string } | null;
};

export type FollowUpListResponse = {
  data: FollowUp[];
  total: number;
  page: number;
  limit: number;
};

export type FollowUpStatusFilter = 'all' | 'overdue' | 'today' | 'pending' | 'completed';
export type FollowUpLeadTypeFilter = 'all' | 'INDUSTRIAL' | 'RETAIL' | 'TEAAS';
