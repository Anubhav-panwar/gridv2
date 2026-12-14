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
  CreateContactPayload,
} from '../industrial/types';
export { LEAD_STAGES } from '../industrial/types';

// ─── Retail-specific sub-types ────────────────────────────────────────────

export type RetailCylinderLine = {
  id: string;
  cylinderType: string;
  brand: string | null;
  quantityPerMonth: string;      // Decimal → string
  priceIncludingGst: string;     // Decimal → string
  discount: string;              // Decimal → string
  ourPrice: string | null;       // Decimal → string
  discountWeOffer: string | null; // Decimal → string
};

export type RetailCalcSnapshot = {
  dealValuePerMonth?: string;
  dealValuePerYear?: string;
  marginPerYear?: string;
  // Backend stores result of Decimal.toFixed(3), e.g. "500.000" — keep as string | number
  // so that both legacy numeric values and current string values deserialise correctly.
  totalCylinders?: string | number;
  priceMapKeys?: string[];
};

export type RetailCalcRecord = {
  id: string;
  score: number | null;
  priority: string | null;
  retailMarginAmount?: string | null; // Admin-only; stripped for non-Admin
  priceBasisSnapshot: RetailCalcSnapshot | null;
  calculatedAt: string;
};

export type RetailData = {
  businessType: string | null;
  vendorName: string | null;
  dealValue: string | null;        // Decimal → string
  marginAmount?: string | null;    // Admin-only; stripped for non-Admin
  cylinders: RetailCylinderLine[];
};

// ─── List item (from listRetail) ─────────────────────────────────────────

export type RetailLeadListItem = {
  id: string;
  companyName: string;
  city: string | null;
  state: string | null;
  stage: import('../industrial/types').LeadStage;
  stageLabel: string;              // "Supplying" for WON
  source: string | null;
  owner: import('../industrial/types').LeadOwner | null;
  primaryContact: { name: string; phone: string | null } | null;
  businessType: string | null;
  vendorName: string | null;
  cylindersPerMonth: number | null; // plain number (sum of Decimal quantities)
  dealValuePerYear: string | null;  // string: (dealValue * 12).toFixed(4)
  score: number | null;
  priority: string | null;
  marginPerMonth?: string | null;   // Admin-only
  followUpDue: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RetailLeadListResponse = {
  data: RetailLeadListItem[];
  total: number;
  page: number;
  limit: number;
};

// ─── Create lead payload (matches CreateRetailLeadDto) ───────────────────

/** Mutable form row for one cylinder line (all string for TextInput binding). */
export type CreateRetailCylinderLineForm = {
  cylinderType: string;
  brand: string;
  quantityPerMonth: string;
  priceIncludingGst: string;
  discount: string;
  ourPrice: string;
  discountWeOffer: string;
};

/** Serialised cylinder line for the POST payload. */
export type CreateRetailCylinderLinePayload = {
  cylinderType: string;
  brand?: string;
  quantityPerMonth: number;
  priceIncludingGst?: number;
  discount?: number;
  ourPrice?: number;
  discountWeOffer?: number;
};

export type CreateRetailLeadPayload = {
  companyName: string;
  city?: string;
  state?: string;
  address?: string;
  source?: string;
  remarks?: string;
  ownerId?: string;
  businessType?: string;
  vendorName?: string;
  cylinders?: CreateRetailCylinderLinePayload[];
  contacts?: import('../industrial/types').CreateContactPayload[];
};

// ─── Full detail response (from findOneRetail) ───────────────────────────

export type RetailLeadDetail = {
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
  retail: RetailData | null;
  calculations: RetailCalcRecord[];
  followUps: import('../industrial/types').LeadFollowUp[];
  stages: import('../industrial/types').LeadStageHistory[];
  notes: import('../industrial/types').LeadNote[];
  activities: import('../industrial/types').LeadActivity[];
};
