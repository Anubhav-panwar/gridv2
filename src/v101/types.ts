/**
 * Core V101 Mobile Application Domain Types.
 * Covers all sections M-01..M-129 + Inventory + Proposal Builder + Reports.
 */

export type LeadSegment = 'ind' | 'retail' | 'teaas';
export type PriorityBand = 'High' | 'Medium' | 'Low';
export type LeadStage =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Site Survey'
  | 'Proposal Sent'
  | 'Negotiation'
  | 'Won'
  | 'On Hold'
  | 'Lost';

export type TaskStatusCol = 'todo' | 'week' | 'prog' | 'done';
export type TaskPriority = 'Urgent' | 'High' | 'Medium' | 'Low';

export interface CommentItem {
  id: string;
  sys?: boolean;
  by: string;
  at: string;
  ts?: string;
  text: string;
  icon?: string;
  files?: string[];
  re?: Record<string, string[]>;
  rp?: CommentItem[];
  internal?: boolean;
  edited?: boolean;
  del?: boolean;
  tl?: { t: string; d: string };
}

export interface ReminderRecord {
  by: string;
  to: string[];
  ch: Array<'App' | 'Email' | 'WhatsApp'>;
  msg: string;
  when: 'now' | 'sched' | 'daily';
  at: string;
  st: string;
}

export interface RetailCylinderLine {
  brand: string;
  bo?: string;
  type: string;
  qty: number;
  cur?: number;
  cd?: number;
  our?: number | '';
  od?: number;
}

export interface TeaasEquipmentLine {
  t: string;
  name?: string;
  steam?: number;
  peak?: number;
  pres?: number;
  fw?: number;
  cond?: number;
  kcal?: number;
  tmax?: number;
  tret?: number;
  tair?: number;
  hrs?: number;
  dpm?: number;
  dpy?: number;
}

export interface V101Lead {
  id: string;
  seg: LeadSegment;
  n: string;
  equip: string;
  city: string;
  state: string;
  plant: string;
  contact: string;
  desig?: string;
  phone?: string;
  email?: string;
  fuel: string;
  st: LeadStage;
  fu: string;
  lu: string;
  owner: string;
  score: number;
  band: PriorityBand | string;
  kgN: number;
  savN: number;
  wonT: number;
  note?: string;
  last?: string;
  nxt?: string;
    src?: string;
  cd?: string;
  pd?: string;
  wd?: string;
  hours?: number;
  dailyUse?: number;
  unit?: string;
  q?: string;
  cells?: string[];
  mobility?: string;
  area?: string;
  // Retail-specific
  biz?: string;
  vendor?: string;
  lines?: RetailCylinderLine[];
  dealMo?: number;
  dealYr?: number;
  cylMo?: number;
  // TEaaS-specific
  teq?: TeaasEquipmentLine[];
  cur?: { fuel: string; qty: number; unit: string; price: number };
  tariff?: { steam: number; kcal: number };
  tfuel?: { gas: boolean; bio: boolean; bioType?: string };
  tenure?: number;
  kcal?: number;
  // Thread / Reminders
  cm: CommentItem[];
  rm: ReminderRecord[];
  pinned?: string | null;
}

export interface V101Task {
  id: string;
  t: string;
  col: TaskStatusCol;
  p: TaskPriority;
  a: string;
  as?: string[];
  by: string;
  c: string;
  due: string;
  mod: string;
  lead: string;
  d: string;
  fuOf?: string;
  cm: CommentItem[];
  rm: ReminderRecord[];
  pinned?: string | null;
  del?: boolean;
  delBy?: string;
  delTs?: string;
}

export interface V101Visit {
  id?: string;
  who: string;
  lead: string;
  n: string;
  a: string;
  b?: string;
  area?: string;
  mode?: 'onsite' | 'away' | 'manual';
  reason?: string;
  outcome?: string;
  nextStep?: string;
  met?: string;
  notes?: string;
  date?: string;
  distKm?: number;
}

export interface LeaveJournalEntry {
  k: 'applied' | 'approved' | 'rejected' | 'appeal' | 'reapproved' | 'kept';
  by: string;
  at: string;
  txt?: string;
  file?: string;
}

export interface V101Leave {
  id: string;
  who: string;
  ty: 'Casual' | 'Sick' | 'Earned' | 'WFH' | 'Emergency' | 'CompOff';
  a: string;
  b: string;
  days: number;
  why: string;
  applied: string;
  st: 'Pending' | 'Approved' | 'Rejected' | 'Appealed' | 'Re-approved';
  ap: string;
  jr: LeaveJournalEntry[];
  cm: CommentItem[];
  rejAt?: string;
  appeal?: boolean;
}

export interface V101CompOff {
  id: string;
  who: string;
  date: string;
  hrs: number;
  days: number;
  why: string;
  st: 'Pending' | 'Approved' | 'Rejected';
  ap?: string;
  at: string;
  dec?: string;
}

export interface V101Announcement {
  id: string;
  title: string;
  body: string;
  aud: { mode: 'all' | 'roles' | 'offices' | 'people'; v: string[] };
  ch: Array<'App' | 'Email' | 'WhatsApp'>;
  st: 'Sent' | 'Scheduled' | 'Draft';
  at: string;
  by: string;
  ack: boolean;
  pin: boolean;
  acks: Record<string, boolean>;
  noack?: string[];
  nudged?: string[];
  fresh?: boolean;
}

export interface V101Person {
  n: string;
  r: 'Admin' | 'Manager' | 'Member';
  t: string;
  c: string;
  o: string;
  to?: string;
  phone?: string;
  email?: string;
}

export interface V101UserTiming {
  s: string;
  e: string;
  g: number;
  d: number[];
  from?: string;
}

export interface V101TimingChange {
  by: string;
  who: string;
  at: string;
  txt: string;
  eff: string;
}

export interface V101PriceRecord {
  id: string;
  eff: string;
  to?: string;
  month: string;
  lpg: number;
  netoff: number;
  transport: number;
  maint: number;
  fuels: Record<string, number>;
  why: string;
  by: string;
  at: string;
  edits?: Array<{ by: string; at: string; why: string }>;
}

export interface V101VendorQuoteLine {
  v: string;
  city: string;
  role: string;
  ph: string;
  mail: string;
  lead: string;
  pay: string;
  price: number;
  gst?: number;
  moq?: string;
  qno?: string;
  qdt?: string;
  note?: string;
  valid: string;
  st: 'Active' | 'On Hold' | 'Blacklisted';
  lpo?: string;
  gstin?: string;
}

export interface V101VendorItemGroup {
  item: string;
  sub: string;
  cat: string;
  sku?: string;
  hsn?: string;
  uom?: string;
  zohoRate?: number;
  note?: string;
  q: V101VendorQuoteLine[];
}

export interface V101VendorDirectory {
  id: string;
  name: string;
  shortName: string;
  type: string;
  cat: string;
  city: string;
  state: string;
  st: 'Active' | 'On Hold' | 'Blacklisted';
  gstin: string;
  pan: string;
  msme?: string;
  leadTime: string;
  payTerms: string;
  creditLimit: string;
  moq?: string;
  warranty?: string;
  itemsQuoted: number;
  rating?: number;
  onTimePct?: number;
  poCount: number;
  contacts: Array<{ name: string; role: string; ph: string; mail: string; scope?: string }>;
  approvals: Array<{ name: string; ok: boolean; meta: string; warn?: boolean }>;
  bank?: { bank: string; account: string; ifsc: string; verified: string };
  pos: Array<{ id: string; customer: string; desc: string; val: number; st: string; date: string; rated?: number }>;
  notes: string;
}

export interface V101NewItemRequest {
  id: string;
  name: string;
  cat: string;
  sub: string;
  cost: number;
  sell: number;
  desc: string;
  hsn: string;
  uom: string;
  pack: number;
  gst: number;
  spec: string;
  docs: string[];
  by: string;
  at: string;
  st: 'pending' | 'approved' | 'rejected';
  from: string;
  quotes: Array<{ v: string; price: number; by: string; at: string }>;
  trail: Array<{ a: string; by: string; at: string; why: string; chg: string[] }>;
}

export interface V101MoveLine {
  item: string;
  qty: number;
  cost: number;
  sn?: string[];
}

export interface V101InventoryMove {
  id: string;
  type: 'open' | 'grn' | 'issue' | 'ret' | 'xfer' | 'adj';
  wh: 'LBN' | 'DLP';
  wh2?: 'LBN' | 'DLP';
  date: string;
  st: 'posted' | 'requested' | 'approved' | 'dispatched' | 'delivered' | 'rejected' | 'cancelled' | 'pending';
  by: string;
  at: string;
  ap?: string;
  apAt?: string;
  why?: string;
  lead?: string;
  party?: string;
  ref?: string;
  purpose?: string;
  note?: string;
  lines: V101MoveLine[];
  dc?: { no: string; at: string; by: string; veh: string; drv: string; ph?: string; ewb?: string };
  pod?: { at: string; by: string; name: string; ph?: string; photo?: string; sign?: boolean; gps?: string };
}

export interface V101DraftItem {
  id: string;
  kind: 'Lead' | 'Quote' | 'Visit' | 'Material' | 'Proposal';
  title: string;
  sub: string;
  savedAt: string;
  status: 'queued' | 'synced' | 'error';
  err?: string;
  payload?: unknown;
}

export interface V101TrashEntry {
  kind: string;
  id: string;
  name: string;
  by: string;
  ts: string;
  from: string;
  sub: string;
  obj?: unknown;
  pos?: number;
  tasks?: string[];
}
