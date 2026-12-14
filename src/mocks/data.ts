/**
 * Centralized mock data for UI Preview Mode.
 * Matches backend response types exactly.
 * Only used when preview mode is active (__DEV__ builds).
 */

import type { TodayData } from '../today/types';
import type { TaskListResponse, TaskDetail } from '../tasks/types';
import type { FollowUpListResponse } from '../followups/types';
import type {
  IndustrialLeadListResponse,
  IndustrialLeadDetail,
} from '../leads/industrial/types';
import type {
  RetailLeadListResponse,
  RetailLeadDetail,
} from '../leads/retail/types';

// ─── Shared IDs ───────────────────────────────────────────────────────────────

const NOW = new Date().toISOString();
const TODAY = new Date().toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.now() - 86400000).toISOString();
const TOMORROW = new Date(Date.now() + 86400000).toISOString();
const NEXT_WEEK = new Date(Date.now() + 7 * 86400000).toISOString();

export const MOCK_USERS = {
  admin: {
    id: 'mock_admin_001',
    email: 'admin@gridv2.dev',
    displayName: 'Arjun Sharma (Admin)',
    role: { key: 'ADMIN', name: 'Administrator' },
  },
  manager: {
    id: 'mock_mgr_001',
    email: 'manager@gridv2.dev',
    displayName: 'Priya Mehta (Manager)',
    role: { key: 'MANAGER', name: 'Manager' },
  },
  member: {
    id: 'mock_mbr_001',
    email: 'member@gridv2.dev',
    displayName: 'Rohit Verma (Member)',
    role: { key: 'MEMBER', name: 'Field Member' },
  },
} as const;

// ─── Today ────────────────────────────────────────────────────────────────────

export const MOCK_TODAY: TodayData = {
  date: TODAY,
  timezone: 'Asia/Kolkata',
  summary: {
    openTasks: 7,
    overdueTasks: 2,
    tasksDueToday: 3,
    overdueFollowUps: 1,
    followUpsDueToday: 2,
    siteVisits: 1,
  },
  attendance: {
    available: true,
    checkedIn: true,
    status: 'PRESENT',
    checkInAt: new Date(Date.now() - 3 * 3600000).toISOString(),
    checkOutAt: null,
    officeName: 'Pune HQ',
  },
  tasks: [
    {
      id: 'task_001',
      title: 'Send proposal to Bharat Steel',
      dueAt: TODAY + 'T18:00:00.000Z',
      priority: 'HIGH',
      status: 'OPEN',
      lead: { id: 'ind_001', companyName: 'Bharat Steel Ltd', leadType: 'INDUSTRIAL' },
    },
    {
      id: 'task_002',
      title: 'Follow up: cylinder pricing with StarGas',
      dueAt: TODAY + 'T14:00:00.000Z',
      priority: 'NORMAL',
      status: 'IN_PROGRESS',
      lead: { id: 'ret_001', companyName: 'StarGas Distributors', leadType: 'RETAIL' },
    },
    {
      id: 'task_003',
      title: 'Site visit preparation — Sunrise Textiles',
      dueAt: TOMORROW + 'T10:00:00.000Z',
      priority: 'NORMAL',
      status: 'OPEN',
      lead: { id: 'ind_002', companyName: 'Sunrise Textiles', leadType: 'INDUSTRIAL' },
    },
    {
      id: 'task_004',
      title: 'Review TEaaS contract draft',
      dueAt: YESTERDAY + 'T17:00:00.000Z',
      priority: 'HIGH',
      status: 'OPEN',
      lead: { id: 'tea_001', companyName: 'Prakash Food Processing', leadType: 'TEAAS' },
    },
  ],
  followUps: [
    {
      id: 'fu_001',
      dueAt: TODAY + 'T12:00:00.000Z',
      description: 'Check on fuel consumption data for proposal',
      lead: { id: 'ind_001', companyName: 'Bharat Steel Ltd', leadType: 'INDUSTRIAL' },
      task: null,
    },
    {
      id: 'fu_002',
      dueAt: YESTERDAY + 'T12:00:00.000Z',
      description: 'Confirm order quantities',
      lead: { id: 'ret_001', companyName: 'StarGas Distributors', leadType: 'RETAIL' },
      task: { id: 'task_002', title: 'Follow up: cylinder pricing with StarGas' },
    },
  ],
  reminders: [
    {
      id: 'rem_001',
      remindAt: TODAY + 'T09:00:00.000Z',
      channel: 'APP',
      sentAt: null,
      task: { id: 'task_001', title: 'Send proposal to Bharat Steel' },
    },
  ],
  visits: [
    {
      id: 'visit_001',
      checkInAt: new Date(Date.now() - 5 * 3600000).toISOString(),
      checkOutAt: new Date(Date.now() - 3 * 3600000).toISOString(),
      outcome: 'TECHNICAL_AGREEMENT',
      nextStep: 'Send formal proposal by Friday',
      lead: { id: 'ind_001', companyName: 'Bharat Steel Ltd', leadType: 'INDUSTRIAL' },
    },
  ],
  timeline: [
    {
      id: 'tl_001',
      type: 'CHECK_IN',
      at: new Date(Date.now() - 3 * 3600000).toISOString(),
      title: 'Office check-in — Pune HQ',
    },
    {
      id: 'tl_002',
      type: 'SITE_VISIT',
      at: new Date(Date.now() - 5 * 3600000).toISOString(),
      title: 'Site visit: Bharat Steel Ltd',
      leadId: 'ind_001',
      leadType: 'INDUSTRIAL',
    },
    {
      id: 'tl_003',
      type: 'TASK',
      at: TODAY + 'T14:00:00.000Z',
      title: 'Follow up: cylinder pricing with StarGas',
      taskId: 'task_002',
      leadId: 'ret_001',
      leadType: 'RETAIL',
    },
    {
      id: 'tl_004',
      type: 'FOLLOW_UP',
      at: TODAY + 'T18:00:00.000Z',
      title: 'Follow up — Bharat Steel Ltd',
      leadId: 'ind_001',
      leadType: 'INDUSTRIAL',
    },
  ],
  fieldActivity: {
    available: true,
    activeSession: {
      id: 'sess_001',
      startedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
      status: 'ACTIVE',
    },
    message: 'Field session active',
  },
};

// ─── Tasks ────────────────────────────────────────────────────────────────────

export const MOCK_TASKS_LIST: TaskListResponse = {
  data: [
    {
      id: 'task_001',
      title: 'Send proposal to Bharat Steel',
      description: 'Prepare and send the LPG conversion proposal with savings estimate.',
      status: 'OPEN',
      statusLabel: 'Open',
      priority: 'HIGH',
      dueAt: TODAY + 'T18:00:00.000Z',
      createdBy: 'mock_admin_001',
      leadId: 'ind_001',
      createdAt: YESTERDAY,
      updatedAt: NOW,
      lead: { id: 'ind_001', companyName: 'Bharat Steel Ltd', leadType: 'INDUSTRIAL' },
      assignments: [{ userId: 'mock_mbr_001', user: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' } }],
      _count: { comments: 2, attachments: 1 },
      followUp: null,
    },
    {
      id: 'task_002',
      title: 'Follow up: cylinder pricing with StarGas',
      description: null,
      status: 'IN_PROGRESS',
      statusLabel: 'In Progress',
      priority: 'NORMAL',
      dueAt: TODAY + 'T14:00:00.000Z',
      createdBy: 'mock_mbr_001',
      leadId: 'ret_001',
      createdAt: YESTERDAY,
      updatedAt: NOW,
      lead: { id: 'ret_001', companyName: 'StarGas Distributors', leadType: 'RETAIL' },
      assignments: [{ userId: 'mock_mbr_001', user: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' } }],
      _count: { comments: 0, attachments: 0 },
      followUp: { id: 'fu_002', dueAt: YESTERDAY, completedAt: null, leadId: 'ret_001' },
    },
    {
      id: 'task_003',
      title: 'Site visit preparation — Sunrise Textiles',
      description: 'Prepare equipment checklist and site survey form.',
      status: 'OPEN',
      statusLabel: 'Open',
      priority: 'NORMAL',
      dueAt: TOMORROW + 'T10:00:00.000Z',
      createdBy: 'mock_mgr_001',
      leadId: 'ind_002',
      createdAt: YESTERDAY,
      updatedAt: NOW,
      lead: { id: 'ind_002', companyName: 'Sunrise Textiles', leadType: 'INDUSTRIAL' },
      assignments: [{ userId: 'mock_mbr_001', user: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' } }],
      _count: { comments: 1, attachments: 0 },
      followUp: null,
    },
    {
      id: 'task_004',
      title: 'Review TEaaS contract draft',
      description: 'Review and annotate the draft TEaaS supply contract.',
      status: 'OPEN',
      statusLabel: 'Open',
      priority: 'HIGH',
      dueAt: YESTERDAY + 'T17:00:00.000Z',
      createdBy: 'mock_admin_001',
      leadId: 'tea_001',
      createdAt: YESTERDAY,
      updatedAt: NOW,
      lead: { id: 'tea_001', companyName: 'Prakash Food Processing', leadType: 'TEAAS' },
      assignments: [{ userId: 'mock_mgr_001', user: { id: 'mock_mgr_001', displayName: 'Priya Mehta (Manager)' } }],
      _count: { comments: 3, attachments: 2 },
      followUp: null,
    },
    {
      id: 'task_005',
      title: 'Update pricing parameters for Q1',
      description: null,
      status: 'COMPLETED',
      statusLabel: 'Completed',
      priority: 'NORMAL',
      dueAt: YESTERDAY + 'T12:00:00.000Z',
      createdBy: 'mock_admin_001',
      leadId: null,
      createdAt: YESTERDAY,
      updatedAt: NOW,
      lead: null,
      assignments: [{ userId: 'mock_admin_001', user: { id: 'mock_admin_001', displayName: 'Arjun Sharma (Admin)' } }],
      _count: { comments: 0, attachments: 0 },
      followUp: null,
    },
  ],
  total: 5,
  page: 1,
  limit: 20,
};

export const MOCK_TASK_DETAIL: TaskDetail = {
  ...MOCK_TASKS_LIST.data[0],
  reminders: [
    {
      id: 'rem_001',
      remindAt: TODAY + 'T09:00:00.000Z',
      channel: 'APP',
      recipientId: 'mock_mbr_001',
      sentAt: null,
      recurDays: null,
    },
  ],
  activities: [
    {
      id: 'act_001',
      actorId: 'mock_admin_001',
      action: 'TASK_CREATED',
      details: {},
      createdAt: YESTERDAY,
      actor: { displayName: 'Arjun Sharma (Admin)' },
    },
    {
      id: 'act_002',
      actorId: 'mock_mbr_001',
      action: 'TASK_ASSIGNED',
      details: { userId: 'mock_mbr_001' },
      createdAt: YESTERDAY,
      actor: { displayName: 'Rohit Verma (Member)' },
    },
  ],
};

// ─── Follow-ups ───────────────────────────────────────────────────────────────

export const MOCK_FOLLOWUPS: FollowUpListResponse = {
  data: [
    {
      id: 'fu_002',
      dueAt: YESTERDAY + 'T12:00:00.000Z',
      description: 'Confirm order quantities and pricing',
      completedAt: null,
      leadId: 'ret_001',
      lead: {
        id: 'ret_001',
        companyName: 'StarGas Distributors',
        leadType: 'RETAIL',
        stage: 'NEGOTIATION',
        ownerId: 'mock_mbr_001',
        owner: { displayName: 'Rohit Verma (Member)' },
      },
      task: { id: 'task_002', title: 'Follow up: cylinder pricing with StarGas', status: 'IN_PROGRESS' },
    },
    {
      id: 'fu_001',
      dueAt: TODAY + 'T12:00:00.000Z',
      description: 'Check on fuel consumption data for proposal',
      completedAt: null,
      leadId: 'ind_001',
      lead: {
        id: 'ind_001',
        companyName: 'Bharat Steel Ltd',
        leadType: 'INDUSTRIAL',
        stage: 'SITE_SURVEY',
        ownerId: 'mock_mbr_001',
        owner: { displayName: 'Rohit Verma (Member)' },
      },
      task: null,
    },
    {
      id: 'fu_003',
      dueAt: NEXT_WEEK + 'T10:00:00.000Z',
      description: 'Follow up after proposal submission',
      completedAt: null,
      leadId: 'ind_002',
      lead: {
        id: 'ind_002',
        companyName: 'Sunrise Textiles',
        leadType: 'INDUSTRIAL',
        stage: 'QUALIFIED',
        ownerId: 'mock_mbr_001',
        owner: { displayName: 'Rohit Verma (Member)' },
      },
      task: null,
    },
    {
      id: 'fu_004',
      dueAt: YESTERDAY + 'T09:00:00.000Z',
      description: 'Discuss TEaaS contract terms',
      completedAt: YESTERDAY + 'T11:30:00.000Z',
      leadId: 'tea_001',
      lead: {
        id: 'tea_001',
        companyName: 'Prakash Food Processing',
        leadType: 'TEAAS',
        stage: 'PROPOSAL_SENT',
        ownerId: 'mock_mgr_001',
        owner: { displayName: 'Priya Mehta (Manager)' },
      },
      task: null,
    },
  ],
  total: 4,
  page: 1,
  limit: 20,
};

// ─── Industrial Leads ─────────────────────────────────────────────────────────

export const MOCK_INDUSTRIAL_LIST = {
  data: [
    {
      id: 'ind_001',
      companyName: 'Bharat Steel Ltd',
      city: 'Pune',
      state: 'Maharashtra',
      stage: 'SITE_SURVEY' as const,
      stageLabel: 'Site Survey',
      source: 'Field',
      owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' },
      primaryContact: { name: 'Ramesh Gupta', phone: '+91 98765 43210' },
      plantType: 'Steel Rolling Mill',
      fuelName: 'Furnace Oil',
      savingPerMonth: '185000.0000',
      score: 78,
      priority: 'HIGH',
      followUpDue: TODAY + 'T12:00:00.000Z',
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
    {
      id: 'ind_002',
      companyName: 'Sunrise Textiles',
      city: 'Ahmedabad',
      state: 'Gujarat',
      stage: 'QUALIFIED' as const,
      stageLabel: 'Qualified',
      source: 'Referral',
      owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' },
      primaryContact: { name: 'Heena Shah', phone: '+91 87654 32109' },
      plantType: 'Textile Processing',
      fuelName: 'Coal',
      savingPerMonth: '62000.0000',
      score: 52,
      priority: 'MEDIUM',
      followUpDue: NEXT_WEEK + 'T10:00:00.000Z',
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
    {
      id: 'ind_003',
      companyName: 'Deepak Chemicals',
      city: 'Mumbai',
      state: 'Maharashtra',
      stage: 'NEGOTIATION' as const,
      stageLabel: 'Negotiation',
      source: 'Direct',
      owner: { id: 'mock_mgr_001', displayName: 'Priya Mehta (Manager)' },
      primaryContact: { name: 'Suresh Patel', phone: '+91 76543 21098' },
      plantType: 'Chemical Processing',
      fuelName: 'HSD',
      savingPerMonth: '310000.0000',
      score: 85,
      priority: 'HIGH',
      followUpDue: null,
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
    {
      id: 'ind_004',
      companyName: 'Vidya Food Industries',
      city: 'Nasik',
      state: 'Maharashtra',
      stage: 'NEW' as const,
      stageLabel: 'New',
      source: 'Field',
      owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' },
      primaryContact: null,
      plantType: null,
      fuelName: null,
      savingPerMonth: null,
      score: null,
      priority: null,
      followUpDue: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
  total: 4,
  page: 1,
  limit: 20,
};

export const MOCK_INDUSTRIAL_DETAIL: IndustrialLeadDetail = {
  id: 'ind_001',
  companyName: 'Bharat Steel Ltd',
  gstin: '27AABCB1234F1Z5',
  pan: 'AABCB1234F',
  cin: null,
  udyam: 'UDYAM-MH-00-0001234',
  city: 'Pune',
  state: 'Maharashtra',
  address: 'Plot 45, MIDC Bhosari, Pune 411026',
  latitude: 18.6279,
  longitude: 73.8468,
  source: 'Field',
  remarks: 'High-volume furnace oil consumer. Very interested in LPG switch.',
  stage: 'SITE_SURVEY',
  createdAt: YESTERDAY,
  updatedAt: NOW,
  owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)', email: 'member@gridv2.dev' },
  contacts: [
    {
      id: 'con_001',
      name: 'Ramesh Gupta',
      designation: 'Plant Manager',
      phone: '+91 98765 43210',
      email: 'ramesh@bharatsteel.com',
      isPrimary: true,
    },
    {
      id: 'con_002',
      name: 'Anjali Desai',
      designation: 'Purchase Head',
      phone: '+91 87654 32109',
      email: null,
      isPrimary: false,
    },
  ],
  industrial: {
    plantType: { id: 'pt_001', name: 'Steel Rolling Mill' },
    fuel: { id: 'fuel_001', name: 'Furnace Oil', unit: 'KL', group: 'LIQUID' },
    dailyMin: '8.000',
    dailyMax: '12.000',
    dailyUnit: 'KL',
    monthlyQuantity: '300.000',
    hoursPerDay: '20.000',
    workingDays: 25,
    currentFuelPrice: '72.50',
    contactTitle: 'Plant Manager',
    fuelNotes: 'Using furnace oil for reheating furnace. Open to trial run.',
    plantMobility: 'FIXED',
    equipmentJson: [
      { id: 'eq_001', name: 'Reheating Furnace', category: 'Furnace' },
      { id: 'eq_002', name: 'Boiler', category: 'Boiler' },
    ],
  },
  calculations: [
    {
      id: 'calc_001',
      score: 78,
      priority: 'HIGH',
      savingPerMonth: '185000.0000',
      fuelKgPerMonth: '258000.0000',
      savingPerYear: '2220000.0000',
      co2KgPerMonth: '714960.0000',
      calculatedAt: NOW,
    },
  ],
  followUps: [
    {
      id: 'fu_001',
      dueAt: TODAY + 'T12:00:00.000Z',
      completedAt: null,
      description: 'Check on fuel consumption data for proposal',
      createdAt: YESTERDAY,
    },
  ],
  stages: [
    { id: 'sh_001', fromStage: null, toStage: 'NEW', changedAt: YESTERDAY },
    { id: 'sh_002', fromStage: 'NEW', toStage: 'CONTACTED', changedAt: YESTERDAY },
    { id: 'sh_003', fromStage: 'CONTACTED', toStage: 'QUALIFIED', changedAt: YESTERDAY },
    { id: 'sh_004', fromStage: 'QUALIFIED', toStage: 'SITE_SURVEY', changedAt: NOW },
  ],
  notes: [
    {
      id: 'note_001',
      body: 'Site visit completed. Plant is using ~10 KL/day furnace oil. Very interested in switching. Ramesh is the main decision maker.',
      visibility: 'TEAM',
      createdAt: NOW,
    },
  ],
  activities: [
    { id: 'act_001', kind: 'STAGE_CHANGED', summary: 'Stage changed from Qualified to Site Survey by Rohit Verma', createdAt: NOW },
    { id: 'act_002', kind: 'SITE_VISIT', summary: 'Site visit completed: Technical Agreement', createdAt: NOW },
    { id: 'act_003', kind: 'CALCULATED', summary: 'Score recalculated: 78 (HIGH)', createdAt: NOW },
    { id: 'act_004', kind: 'LEAD_CREATED', summary: 'Lead created by Rohit Verma', createdAt: YESTERDAY },
  ],
} as unknown as IndustrialLeadDetail;

// ─── Retail Leads ─────────────────────────────────────────────────────────────

export const MOCK_RETAIL_LIST = {
  data: [
    {
      id: 'ret_001',
      companyName: 'StarGas Distributors',
      city: 'Pune',
      state: 'Maharashtra',
      stage: 'NEGOTIATION' as const,
      stageLabel: 'Negotiation',
      source: 'Direct',
      owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' },
      primaryContact: { name: 'Vikram Joshi', phone: '+91 97654 32109' },
      businessType: 'Commercial',
      vendorName: 'HP Gas',
      cylindersPerMonth: 350,
      dealValuePerYear: '1680000.0000',
      score: 72,
      priority: 'HIGH',
      marginPerMonth: null,
      followUpDue: YESTERDAY + 'T12:00:00.000Z',
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
    {
      id: 'ret_002',
      companyName: 'City Hotels & Resorts',
      city: 'Nashik',
      state: 'Maharashtra',
      stage: 'QUALIFIED' as const,
      stageLabel: 'Qualified',
      source: 'Referral',
      owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)' },
      primaryContact: { name: 'Meena Kulkarni', phone: '+91 86543 21098' },
      businessType: 'Hospitality',
      vendorName: null,
      cylindersPerMonth: 180,
      dealValuePerYear: '864000.0000',
      score: 54,
      priority: 'MEDIUM',
      marginPerMonth: null,
      followUpDue: NEXT_WEEK,
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
  ],
  total: 2,
  page: 1,
  limit: 20,
};

export const MOCK_RETAIL_DETAIL: RetailLeadDetail = {
  id: 'ret_001',
  companyName: 'StarGas Distributors',
  gstin: '27AABCS1234D1Z2',
  pan: 'AABCS1234D',
  cin: null,
  udyam: null,
  city: 'Pune',
  state: 'Maharashtra',
  address: 'Shop 12, Karve Road, Pune 411004',
  latitude: null,
  longitude: null,
  source: 'Direct',
  remarks: 'Looking to switch from HP Gas to our brand. High volume commercial user.',
  stage: 'NEGOTIATION',
  createdAt: YESTERDAY,
  updatedAt: NOW,
  owner: { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)', email: 'member@gridv2.dev' },
  contacts: [
    {
      id: 'rcon_001',
      name: 'Vikram Joshi',
      designation: 'Owner',
      phone: '+91 97654 32109',
      email: 'vikram@stargas.in',
      isPrimary: true,
    },
  ],
  retail: {
    businessType: 'Commercial',
    vendorName: 'HP Gas',
    dealValue: '140000.0000',
    cylinders: [
      {
        id: 'cyl_001',
        cylinderType: '19 kg Commercial',
        brand: 'HP Gas',
        quantityPerMonth: '200.000',
        priceIncludingGst: '400.0000',
        discount: '0.0000',
        ourPrice: '390.0000',
        discountWeOffer: '10.0000',
      },
      {
        id: 'cyl_002',
        cylinderType: '14.2 kg Domestic',
        brand: null,
        quantityPerMonth: '150.000',
        priceIncludingGst: '900.0000',
        discount: '0.0000',
        ourPrice: null,
        discountWeOffer: null,
      },
    ],
  },
  calculations: [
    {
      id: 'rcalc_001',
      score: 72,
      priority: 'HIGH',
      retailMarginAmount: '14500.0000',
      priceBasisSnapshot: {
        dealValuePerMonth: '140000.0000',
        dealValuePerYear: '1680000.0000',
        marginPerYear: '174000.0000',
        totalCylinders: '350.000',
      },
      calculatedAt: NOW,
    },
  ],
  followUps: [
    {
      id: 'fu_002',
      dueAt: YESTERDAY + 'T12:00:00.000Z',
      completedAt: null,
      description: 'Confirm order quantities and pricing',
      createdAt: YESTERDAY,
    },
  ],
  stages: [
    { id: 'rsh_001', fromStage: null, toStage: 'NEW', changedAt: YESTERDAY },
    { id: 'rsh_002', fromStage: 'NEW', toStage: 'CONTACTED', changedAt: YESTERDAY },
    { id: 'rsh_003', fromStage: 'CONTACTED', toStage: 'NEGOTIATION', changedAt: NOW },
  ],
  notes: [
    {
      id: 'rnote_001',
      body: 'Vikram is very responsive. Willing to trial 50 cylinders initially.',
      visibility: 'TEAM',
      createdAt: NOW,
    },
  ],
  activities: [
    { id: 'ract_001', kind: 'STAGE_CHANGED', summary: 'Stage changed to Negotiation', createdAt: NOW },
    { id: 'ract_002', kind: 'CALCULATED', summary: 'Retail score recalculated: 72 (HIGH)', createdAt: NOW },
    { id: 'ract_003', kind: 'LEAD_CREATED', summary: 'Lead created by Rohit Verma', createdAt: YESTERDAY },
  ],
};

// ─── TEaaS Leads ──────────────────────────────────────────────────────────────

export const MOCK_TEAAS_LIST = {
  data: [
    {
      id: 'tea_001',
      companyName: 'Prakash Food Processing',
      city: 'Kolhapur',
      state: 'Maharashtra',
      stage: 'PROPOSAL_SENT' as const,
      stageLabel: 'Proposal Sent',
      source: 'Field',
      owner: { id: 'mock_mgr_001', displayName: 'Priya Mehta (Manager)' },
      primaryContact: { name: 'Prakash Nair', phone: '+91 95432 10987' },
      industryType: 'Food & Beverage',
      currentFuelType: 'Firewood',
      tariffSteam: '1200.00',
      tenureMonths: 60,
      score: 65,
      priority: 'MEDIUM',
      followUpDue: null,
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
  ],
  total: 1,
  page: 1,
  limit: 20,
};

// ─── Leads hub ────────────────────────────────────────────────────────────────

export const MOCK_LEADS_HUB = {
  industrial: { total: 4, open: 3 },
  retail: { total: 2, open: 2 },
  teaas: { total: 1, open: 1 },
};

// ─── Users list (for owner assignment) ────────────────────────────────────────

export const MOCK_USERS_LIST = [
  { id: 'mock_admin_001', displayName: 'Arjun Sharma (Admin)', role: { key: 'ADMIN' } },
  { id: 'mock_mgr_001', displayName: 'Priya Mehta (Manager)', role: { key: 'MANAGER' } },
  { id: 'mock_mbr_001', displayName: 'Rohit Verma (Member)', role: { key: 'MEMBER' } },
  { id: 'mock_mbr_002', displayName: 'Sneha Patil', role: { key: 'MEMBER' } },
  { id: 'mock_mbr_003', displayName: 'Ajay Kumar', role: { key: 'MEMBER' } },
];

// ─── Master data ──────────────────────────────────────────────────────────────

export const MOCK_PLANT_TYPES = [
  { id: 'pt_001', name: 'Steel Rolling Mill', extended: false },
  { id: 'pt_002', name: 'Textile Processing', extended: false },
  { id: 'pt_003', name: 'Chemical Processing', extended: false },
  { id: 'pt_004', name: 'Ceramic & Glass', extended: false },
  { id: 'pt_005', name: 'Food Processing', extended: false },
  { id: 'pt_006', name: 'Foundry', extended: true },
  { id: 'pt_007', name: 'Paper & Pulp', extended: true },
];

export const MOCK_FUELS = [
  { id: 'fuel_001', name: 'Furnace Oil', group: 'LIQUID', unit: 'KL' },
  { id: 'fuel_002', name: 'Coal', group: 'SOLID', unit: 'MT' },
  { id: 'fuel_003', name: 'HSD', group: 'LIQUID', unit: 'KL' },
  { id: 'fuel_004', name: 'Natural Gas', group: 'GASEOUS', unit: 'MMBTU' },
  { id: 'fuel_005', name: 'Firewood', group: 'SOLID', unit: 'MT' },
  { id: 'fuel_006', name: 'Briquettes', group: 'SOLID', unit: 'MT' },
];

export const MOCK_EQUIPMENT = [
  { id: 'eq_001', name: 'Reheating Furnace', category: 'Furnace' },
  { id: 'eq_002', name: 'Boiler', category: 'Boiler' },
  { id: 'eq_003', name: 'Thermic Fluid Heater', category: 'Heater' },
  { id: 'eq_004', name: 'Drying Oven', category: 'Dryer' },
  { id: 'eq_005', name: 'Melting Furnace', category: 'Furnace' },
];

// ─── Checkins ─────────────────────────────────────────────────────────────────

export const MOCK_ATTENDANCE = {
  id: 'att_001',
  workDate: TODAY,
  status: 'PRESENT',
  checkInAt: new Date(Date.now() - 3 * 3600000).toISOString(),
  checkOutAt: null,
  checkInNote: null,
  office: { id: 'off_001', name: 'Pune HQ' },
};

export const MOCK_FIELD_SESSION = {
  active: true,
  session: {
    id: 'sess_001',
    status: 'ACTIVE' as const,
    startedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
    endedAt: null,
  },
};

export const MOCK_PLANNED_VISITS = [
  {
    id: 'pv_001',
    scheduledAt: TOMORROW + 'T10:00:00.000Z',
    status: 'PLANNED' as const,
    notes: 'Bring technical specification sheet',
    lead: { id: 'ind_001', leadType: 'INDUSTRIAL', companyName: 'Bharat Steel Ltd', city: 'Pune' },
    visits: [],
  },
];

export const MOCK_SITE_VISITS = [
  {
    id: 'visit_001',
    sessionId: 'sess_001',
    plannedVisitId: null,
    checkInAt: new Date(Date.now() - 5 * 3600000).toISOString(),
    checkInLat: '18.6279',
    checkInLng: '73.8468',
    checkOutAt: new Date(Date.now() - 3 * 3600000).toISOString(),
    checkOutLat: '18.6279',
    checkOutLng: '73.8468',
    distanceFromPin: '45.20',
    offsiteReason: null,
    outcome: 'TECHNICAL_AGREEMENT' as const,
    nextStep: 'Send formal proposal by Friday',
    followUpAt: TOMORROW + 'T12:00:00.000Z',
    notes: 'Plant inspection completed. Very interested.',
    lead: { id: 'ind_001', leadType: 'INDUSTRIAL', companyName: 'Bharat Steel Ltd', city: 'Pune' },
    attachments: [],
  },
];
