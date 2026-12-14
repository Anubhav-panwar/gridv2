// ─── Field Session ─────────────────────────────────────────────────────────

export type FieldSession = {
  id: string;
  status: 'ACTIVE' | 'ENDED';
  startedAt: string;
  endedAt: string | null;
};

export type SessionStatus = {
  active: boolean;
  session: FieldSession | null;
};

// ─── Attendance ────────────────────────────────────────────────────────────

export type AttendanceRecord = {
  id: string;
  workDate: string;
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'HALF_DAY' | string;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInNote: string | null;
  office: { id: string; name: string } | null;
};

// ─── Planned visits ────────────────────────────────────────────────────────

export type PlannedVisitStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type PlannedVisit = {
  id: string;
  scheduledAt: string;
  status: PlannedVisitStatus;
  notes: string | null;
  lead: { id: string; leadType: string; companyName: string; city: string | null };
  visits: { id: string; checkInAt: string; checkOutAt: string | null }[];
};

// ─── Site visits ───────────────────────────────────────────────────────────

export const VISIT_OUTCOMES = [
  'TECHNICAL_AGREEMENT',
  'READY_FOR_PROPOSAL',
  'NEUTRAL',
  'CUSTOMER_UNAVAILABLE',
  'NEGATIVE',
  'OTHER',
] as const;

export type VisitOutcome = (typeof VISIT_OUTCOMES)[number];

export type SiteVisit = {
  id: string;
  sessionId: string;
  plannedVisitId: string | null;
  checkInAt: string;
  checkInLat: string | null;
  checkInLng: string | null;
  checkOutAt: string | null;
  checkOutLat: string | null;
  checkOutLng: string | null;
  distanceFromPin: string | null;
  offsiteReason: string | null;
  outcome: VisitOutcome | null;
  nextStep: string | null;
  followUpAt: string | null;
  notes: string | null;
  lead: { id: string; leadType: string; companyName: string; city: string | null } | null;
  attachments: { id: string; fileName: string; mimeType: string; sizeBytes: number }[];
};

// ─── Lead search ───────────────────────────────────────────────────────────

export type LeadSearchResult = {
  id: string;
  companyName: string;
  leadType: string;
  city: string | null;
};

// ─── GPS location capture ──────────────────────────────────────────────────

export type CapturedLocation = {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
};
