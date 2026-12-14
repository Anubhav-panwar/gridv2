// Re-export shared enums from industrial module
export type {
  LeadStage,
  LeadPriority,
  LeadOwner,
  LeadContact,
  LeadStageHistory,
  LeadNote,
  LeadActivity,
  LeadFollowUp,
} from '../industrial/types';
export { LEAD_STAGES } from '../industrial/types';

// ─── TEaaS equipment line (stored as JSON array; plain numbers, not Decimal) ─

export type TeaasEquipmentLine = {
  id?: string;
  type: string;          // 'Boiler' | 'Thermic fluid heater / HWG / HAG / Others'
  steam?: number;        // kg/hr (Boiler only)
  kcal?: number;         // kcal/hr (non-Boiler)
  hrsPerDay: number;
  dpm: number;           // days per month
};

// ─── Calculation snapshot (stored in priceBasisSnapshot JSON) ────────────────

export type TeaasCalcSnapshot = {
  gcalPerMonth?: string;
  steamTonnesPerMonth?: string | null;
  tariffSteam?: string | null;
  tariffKcal?: string | null;
};

// ─── Calculation record (from LeadCalculation, last 5 returned) ──────────────

export type TeaasCalcRecord = {
  id: string;
  score: number | null;
  priority: string | null;
  savingPerMonth: string | null;      // Decimal → string
  priceBasisSnapshot: TeaasCalcSnapshot | null;
  calculatedAt: string;
};

// ─── TEaaS data (from TeaasLead, Decimal fields serialised as strings) ────────

export type TeaasData = {
  id: string;
  industryType: { id: string; name: string } | null;
  equipmentJson: TeaasEquipmentLine[] | null;  // Prisma JSON → array | null
  currentFuelType: string | null;
  currentFuelQty: string | null;      // Decimal → string
  currentFuelUnit: string | null;
  currentFuelPrice: string | null;    // Decimal → string
  currentFuelBill: string | null;     // Decimal → string
  tariffSteam: string | null;         // Decimal → string
  tariffKcal: string | null;          // Decimal → string
  suppliesGas: boolean;
  suppliesBio: boolean;
  bioType: string | null;
  tenureMonths: number | null;
  estimateJson: Record<string, unknown> | null;  // Prisma JSON → object | null
};

// ─── List item (from listTeaas) ───────────────────────────────────────────────

export type TeaasLeadListItem = {
  id: string;
  companyName: string;
  city: string | null;
  state: string | null;
  stage: import('../industrial/types').LeadStage;
  stageLabel: string;              // 'Active' for WON
  source: string | null;
  owner: import('../industrial/types').LeadOwner | null;
  primaryContact: { name: string; phone: string | null } | null;
  industryType: { id: string; name: string } | null;
  equipmentCount: number;
  gcalPerMonth: string | null;     // sum computed server-side → toFixed(4)
  currentFuelType: string | null;
  tariffSteam: string | null;      // Decimal → string
  tariffKcal: string | null;       // Decimal → string
  score: number | null;
  priority: string | null;
  savingPerMonth: string | null;   // Decimal → string
  followUpDue: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TeaasLeadListResponse = {
  data: TeaasLeadListItem[];
  total: number;
  page: number;
  limit: number;
};

// ─── Create lead payload types ───────────────────────────────────────────────

/** Mutable form row for one equipment line (all string for TextInput binding). */
export type CreateTeaasEquipmentForm = {
  type: string;        // equipment type name
  steam: string;       // Boiler: kg/hr capacity
  kcal: string;        // non-Boiler: kcal/hr capacity
  hrsPerDay: string;   // 0–24
  dpm: string;         // 1–31, default '26'
};

/** Serialised equipment line for the POST payload. */
export type CreateTeaasEquipmentPayload = {
  type: string;
  steam?: number;      // Boiler only
  kcal?: number;       // non-Boiler only
  hrsPerDay: number;
  dpm: number;
};

export type CreateTeaasLeadPayload = {
  companyName: string;
  city?: string;
  state?: string;
  address?: string;
  source?: string;
  remarks?: string;
  ownerId?: string;
  industryTypeId?: string;
  equipment?: CreateTeaasEquipmentPayload[];
  currentFuelType?: string;
  currentFuelQty?: number;
  currentFuelUnit?: string;
  currentFuelPrice?: number;
  currentFuelBill?: number;
  tariffSteam?: number;
  tariffKcal?: number;
  suppliesGas?: boolean;
  suppliesBio?: boolean;
  bioType?: string;
  tenureMonths?: number;
  contacts?: import('../industrial/types').CreateContactPayload[];
};

// ─── Full detail response (from findOneTeaas) ─────────────────────────────────

export type TeaasLeadDetail = {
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
  stage: import('../industrial/types').LeadStage;
  createdAt: string;
  updatedAt: string;
  owner: (import('../industrial/types').LeadOwner & { email: string }) | null;
  contacts: import('../industrial/types').LeadContact[];
  teaas: TeaasData | null;
  calculations: TeaasCalcRecord[];
  followUps: import('../industrial/types').LeadFollowUp[];
  stages: import('../industrial/types').LeadStageHistory[];
  notes: import('../industrial/types').LeadNote[];
  activities: import('../industrial/types').LeadActivity[];
};
