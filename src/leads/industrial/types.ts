// ─── Stage / Priority enums ───────────────────────────────────────────────

export type LeadStage =
  | 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY'
  | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'ON_HOLD' | 'WON' | 'LOST';

export type LeadPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export const LEAD_STAGES: LeadStage[] = [
  'NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY',
  'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST',
];

// ─── Shared sub-types ─────────────────────────────────────────────────────

export type LeadOwner = { id: string; displayName: string };

export type LeadContact = {
  id: string;
  name: string;
  designation: string | null;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
};

export type IndustrialData = {
  plantType: { id: string; name: string } | null;
  fuel: { id: string; name: string; unit: string; group: string } | null;
  dailyMin: string | null;       // Decimal → string
  dailyMax: string | null;
  dailyUnit: string | null;
  monthlyQuantity: string | null;
  hoursPerDay: string | null;
  workingDays: number | null;
  currentFuelPrice: string | null;
  contactTitle: string | null;
  fuelNotes: string | null;
  plantMobility: string | null;
  equipmentJson: EquipmentItem[] | null;  // stored JSON array; null when no equipment
};

export type LeadCalculation = {
  id: string;
  score: number | null;
  priority: string | null;
  savingPerMonth: string | null;   // Decimal → string
  fuelKgPerMonth: string | null;
  savingPerYear: string | null;
  co2KgPerMonth: string | null;
  calculatedAt: string;
};

export type LeadFollowUp = {
  id: string;
  dueAt: string;
  completedAt: string | null;
  description: string | null;
  createdAt: string;
};

export type LeadStageHistory = {
  id: string;
  fromStage: LeadStage | null;
  toStage: LeadStage;
  changedAt: string;
};

export type LeadNote = {
  id: string;
  body: string;
  visibility: string;
  createdAt: string;
};

export type LeadActivity = {
  id: string;
  kind: string;
  summary: string;
  createdAt: string;
};

// ─── List item (from listIndustrial) ─────────────────────────────────────

export type IndustrialLeadListItem = {
  id: string;
  companyName: string;
  city: string | null;
  state: string | null;
  stage: LeadStage;
  stageLabel: string;
  source: string | null;
  owner: LeadOwner | null;
  primaryContact: { name: string; phone: string | null } | null;
  plantType: { id: string; name: string } | null;
  fuel: { id: string; name: string; unit: string } | null;
  dailyMin: string | null;
  dailyMax: string | null;
  dailyUnit: string | null;
  monthlyQuantity: string | null;
  workingDays: number | null;
  score: number | null;
  priority: string | null;
  savingPerMonth: string | null;
  lpgKgPerMonth: string | null;
  followUpDue: string | null;
  createdAt: string;
  updatedAt: string;
};

export type IndustrialLeadListResponse = {
  data: IndustrialLeadListItem[];
  total: number;
  page: number;
  limit: number;
};

// ─── Create lead payload (matches CreateIndustrialLeadDto) ───────────────

export type CreateContactPayload = {
  name: string;
  designation?: string;
  phone?: string;
  email?: string;
  isPrimary?: boolean;
};

export type CreateIndustrialLeadPayload = {
  companyName: string;
  city?: string;
  state?: string;
  address?: string;
  gstin?: string;
  source?: string;
  remarks?: string;
  ownerId?: string;
  plantTypeId?: string;
  fuelId?: string;
  plantMobility?: string;
  dailyMin?: number;
  dailyMax?: number;
  dailyUnit?: string;
  hoursPerDay?: number;
  workingDays?: number;
  currentFuelPrice?: number;
  fuelNotes?: string;
  contacts?: CreateContactPayload[];
  equipmentJson?: EquipmentItem[];
};

// ─── Update lead payload (matches UpdateIndustrialLeadDto) ───────────────

export type UpdateIndustrialLeadPayload = {
  companyName?: string;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  gstin?: string | null;
  source?: string | null;
  remarks?: string | null;
  ownerId?: string;              // never sent as null from mobile (avoids accidental disconnect)
  plantTypeId?: string | null;
  fuelId?: string | null;
  plantMobility?: string | null;
  equipmentJson?: EquipmentItem[];
  dailyMin?: number | null;
  dailyMax?: number | null;
  dailyUnit?: string | null;
  hoursPerDay?: number | null;
  workingDays?: number | null;
  currentFuelPrice?: number | null;
  fuelNotes?: string | null;
  contacts?: CreateContactPayload[];
};

// Master data types for dropdowns
export type PlantTypeMaster = { id: string; name: string; enabled: boolean };
export type FuelMaster = { id: string; name: string; unit: string; group: string };
export type UserOption = { id: string; displayName: string };
export type EquipmentMaster = { id: string; name: string; active: boolean };
export type PlantEquipmentMappingItem = {
  id: string;
  plantTypeId: string;
  equipmentId: string;
  sortOrder: number;
  equipment: EquipmentMaster;
};

/** One selected equipment item in the create form. */
export type EquipmentItem = { equipmentId: string; name: string; capacity: string };

// ─── Full detail response (Prisma object from findOneIndustrial) ──────────

export type IndustrialLeadDetail = {
  id: string;
  companyName: string;
  gstin: string | null;
  pan: string | null;
  cin: string | null;
  udyam: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  source: string | null;
  remarks: string | null;
  stage: LeadStage;
  createdAt: string;
  updatedAt: string;
  owner: (LeadOwner & { email: string }) | null;
  contacts: LeadContact[];
  industrial: IndustrialData | null;
  calculations: LeadCalculation[];
  followUps: LeadFollowUp[];
  stages: LeadStageHistory[];
  notes: LeadNote[];
  activities: LeadActivity[];
};
