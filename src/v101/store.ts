/**
 * Centralized Grid V101 Reactive Store (Zustand).
 * Holds all seeded data from Grid V101 - Mobile App.html and executes real
 * client-side transitions (leads, tasks, follow-ups, visits, leaves, announcements,
 * timings, vendors, quotations, items, new-item requests, inventory ledger, drafts, trash,
 * notifications, audit trail, and saved proposals).
 */

import { create } from 'zustand';
import gridSeed from './data/gridSeed.json';
import vendorsSeed from './data/vendorsSeed.json';
import invSeed from './data/invSeed.json';
import optionsSeed from './data/optionsSeed.json';
import fieldSeed from './data/fieldSeed.json';
import prioritySeed from './data/prioritySeed.json';
import mastersSeed from './data/mastersSeed.json';
import vendorDetailSeed from './data/vendorDetailSeed.json';
import compareSeed from './data/compareSeed.json';
import {
  cadenceDays,
  calcIndustrialEstimate,
  calcRetailLead,
  calcTeaasLead,
  defaultProposalBoq,
  PROPOSAL_DEFAULT_PRICES,
  type ProposalInputs,
  type ProposalPriceRow,
} from './calcs';
import { formatDM } from '../components/theme';
import type {
  CommentItem,
  LeadStage,
  ReminderRecord,
  TaskPriority,
  TaskStatusCol,
  V101Announcement,
  V101CompOff,
  V101DraftItem,
  V101InventoryMove,
  V101Lead,
  V101Leave,
  V101NewItemRequest,
  V101Person,
  V101PriceRecord,
  V101Task,
  V101TimingChange,
  V101TrashEntry,
  V101UserTiming,
  V101VendorDirectory,
  V101VendorItemGroup,
  V101Visit,
} from './types';

// ─── Static Seeded People, Leaves, Announcements & Timings ────────────────────

export const V101_TODAY = '2026-12-03';

export const V101_PEOPLE: V101Person[] = [
  { n: 'Rajender Reddy', r: 'Admin', t: 'Admin', c: '#F29D1B', o: 'Head office · LB Nagar', phone: '+91 98XXX XXX01', email: 'rajender@clearenergy.in' },
  { n: 'Naveen Kumar S', r: 'Admin', t: 'Admin', c: '#6B5BD6', o: 'Head office · LB Nagar', phone: '+91 98XXX XXX02', email: 'naveen@clearenergy.in' },
  { n: 'Dhiraj', r: 'Manager', t: 'Manager', c: '#E0574F', o: 'Head office · LB Nagar', phone: '+91 98XXX XXX03', email: 'dhiraj@clearenergy.in' },
  { n: 'Priya', r: 'Manager', t: 'Manager', c: '#2F5D8A', o: 'Head office · LB Nagar', phone: '+91 98XXX XXX04', email: 'priya@clearenergy.in' },
  { n: 'Sneha Verma', r: 'Member', t: 'Field Member', c: '#3B82F6', o: 'Head office · LB Nagar', phone: '+91 98XXX XXX05', email: 'sneha@clearenergy.in' },
  { n: 'Akshay', r: 'Member', t: 'Field Member', c: '#A855F7', o: 'Jeedimetla branch', phone: '+91 98XXX XXX06', email: 'akshay@clearenergy.in' },
  { n: 'Ravi Kumar', r: 'Member', t: 'Field Member', c: '#0F766E', o: 'Jeedimetla branch', phone: '+91 98XXX XXX07', email: 'ravi@clearenergy.in' },
  { n: 'Anil', r: 'Member', t: 'Field Member', c: '#C2410C', o: 'Pashamylaram Site Office', phone: '+91 98XXX XXX08', email: 'anil@clearenergy.in' },
  { n: 'Swapnil Rawal', r: 'Member', t: 'Office Member', c: '#2563EB', o: 'Head office · LB Nagar', phone: '+91 98XXX XXX09', email: 'swapnil@clearenergy.in' },
  { n: 'Ravi Teja', r: 'Member', t: 'Field Member', c: '#B45309', o: 'Head office · LB Nagar', to: 'Priya', phone: '+91 98XXX XXX10', email: 'raviteja@clearenergy.in' },
  { n: 'Bijay Nayak', r: 'Member', t: 'Field Member', c: '#0E7490', o: 'Head office · LB Nagar', to: 'Dhiraj', phone: '+91 98XXX XXX11', email: 'bijay@clearenergy.in' },
  { n: 'Amit Patil', r: 'Member', t: 'Field Member', c: '#9D174D', o: 'Head office · LB Nagar', to: 'Dhiraj', phone: '+91 98XXX XXX12', email: 'amit@clearenergy.in' },
];

export const LEAVE_LIMITS = { Casual: 6, Sick: 6, Earned: 12, WFH: 1, Emergency: 0, CompOff: 0 } as const;

const SEED_LEAVES: V101Leave[] = [
  { id: 'LV-0397', who: 'Akshay', ty: 'WFH', a: '2026-12-10', b: '2026-12-10', days: 1, why: 'Waiting at home for the gas connection inspection', applied: '2026-12-03', st: 'Pending', ap: 'Dhiraj', jr: [{ k: 'applied', by: 'Akshay', at: '03 Dec, 07:40 pm' }], cm: [] },
  { id: 'LV-0396', who: 'Naveen Kumar S', ty: 'Casual', a: '2026-12-03', b: '2026-12-04', days: 2, why: 'Family emergency', applied: '2026-12-02', st: 'Approved', ap: 'Rajender Reddy', jr: [{ k: 'applied', by: 'Naveen Kumar S', at: '02 Dec, 08:10 pm' }, { k: 'approved', by: 'Rajender Reddy', at: '02 Dec, 08:30 pm' }], cm: [] },
  {
    id: 'LV-0388', who: 'Ravi Kumar', ty: 'Casual', a: '2026-12-08', b: '2026-12-09', days: 2, why: "Sister's wedding", applied: '2026-11-28', st: 'Appealed', ap: 'Dhiraj', rejAt: '2026-11-30', appeal: true,
    jr: [
      { k: 'applied', by: 'Ravi Kumar', at: '28 Nov, 09:15 am' },
      { k: 'rejected', by: 'Dhiraj', at: '30 Nov, 11:00 am', txt: 'Kakatiya Foods and Bharat Polymers site visits are planned for those days.' },
      { k: 'appeal', by: 'Ravi Kumar', at: '01 Dec, 08:20 am', txt: 'The wedding date was fixed only last week. Anil has agreed to cover both site visits and I have updated the tasks.', file: 'wedding_invitation.jpg' },
    ],
    cm: [
      { id: 'c_lv_1', by: 'Ravi Kumar', at: '01 Dec, 08:22 am', text: '@Dhiraj I have attached the invitation. Anil confirmed he can do both visits on 8th.', files: ['wedding_invitation.jpg'], re: {} },
      { id: 'c_lv_2', by: 'Anil', at: '01 Dec, 09:05 am', text: 'Confirmed, I will cover Kakatiya Foods and Bharat Polymers on the 8th.', re: { '🙏': ['Ravi Kumar'] } },
    ],
  },
  { id: 'LV-0386', who: 'Anil', ty: 'Earned', a: '2026-12-15', b: '2026-12-19', days: 5, why: 'Visiting native place', applied: '2026-11-26', st: 'Rejected', ap: 'Priya', rejAt: '2026-11-27', jr: [{ k: 'applied', by: 'Anil', at: '26 Nov, 06:40 pm' }, { k: 'rejected', by: 'Priya', at: '27 Nov, 10:05 am', txt: 'Year-end targets — three people are already on leave that week.' }], cm: [] },
  { id: 'LV-0395', who: 'Sneha Verma', ty: 'Casual', a: '2026-12-12', b: '2026-12-12', days: 1, why: 'Personal work', applied: '2026-12-01', st: 'Rejected', ap: 'Dhiraj', rejAt: '2026-12-02', jr: [{ k: 'applied', by: 'Sneha Verma', at: '01 Dec, 09:30 pm' }, { k: 'rejected', by: 'Dhiraj', at: '02 Dec, 10:15 am', txt: 'The Deccan Alloys site audit is fixed for 12 Dec.' }], cm: [] },
  { id: 'LV-0384', who: 'Priya', ty: 'Earned', a: '2026-12-22', b: '2026-12-23', days: 2, why: 'Family function in Vizag', applied: '2026-12-03', st: 'Approved', ap: 'Rajender Reddy', jr: [{ k: 'applied', by: 'Priya', at: '03 Dec, 11:50 am' }, { k: 'approved', by: 'Rajender Reddy', at: '03 Dec, 12:17 pm' }], cm: [] },
  { id: 'LV-0381', who: 'Akshay', ty: 'Casual', a: '2026-12-05', b: '2026-12-05', days: 1, why: 'Personal work', applied: '2026-12-01', st: 'Approved', ap: 'Dhiraj', jr: [{ k: 'applied', by: 'Akshay', at: '01 Dec, 06:00 pm' }, { k: 'approved', by: 'Dhiraj', at: '03 Dec, 08:45 am' }], cm: [] },
  { id: 'LV-0379', who: 'Swapnil Rawal', ty: 'Casual', a: '2026-11-20', b: '2026-11-20', days: 1, why: 'Bank work', applied: '2026-11-17', st: 'Re-approved', ap: 'Priya', rejAt: '2026-11-18', appeal: true, jr: [{ k: 'applied', by: 'Swapnil Rawal', at: '17 Nov, 10:00 am' }, { k: 'rejected', by: 'Priya', at: '18 Nov, 09:40 am', txt: 'Month-end closing is pending.' }, { k: 'appeal', by: 'Swapnil Rawal', at: '18 Nov, 05:30 pm', txt: 'Closing entries are done and the vendor KYC files are handed over to Priya.' }, { k: 'reapproved', by: 'Rajender Reddy', at: '19 Nov, 10:10 am', txt: 'Closing is complete — approved.' }], cm: [] },
  { id: 'LV-0370', who: 'Swapnil Rawal', ty: 'Sick', a: '2026-11-13', b: '2026-11-13', days: 1, why: 'Not feeling well', applied: '2026-11-13', st: 'Approved', ap: 'Priya', jr: [{ k: 'applied', by: 'Swapnil Rawal', at: '13 Nov, 08:05 am' }, { k: 'approved', by: 'Priya', at: '13 Nov, 09:00 am' }], cm: [] },
  { id: 'LV-0360', who: 'Sneha Verma', ty: 'Casual', a: '2026-10-05', b: '2026-10-05', days: 1, why: 'Personal work', applied: '2026-10-04', st: 'Approved', ap: 'Dhiraj', jr: [{ k: 'applied', by: 'Sneha Verma', at: '04 Oct, 07:00 pm' }, { k: 'approved', by: 'Dhiraj', at: '04 Oct, 08:20 pm' }], cm: [] },
];

const SEED_ANNS: V101Announcement[] = [
  { id: 'ANN-017', title: 'Year-end sales review on 20 Dec', body: 'Managers and admins: the year-end sales review is on **20 Dec at 11:00 am** in the LB Nagar conference room. Bring your Q4 pipeline numbers.', aud: { mode: 'roles', v: ['Admin', 'Manager'] }, ch: ['App', 'Email'], st: 'Scheduled', at: '05 Dec 2026, 09:00 am', by: 'Rajender Reddy', ack: false, pin: false, acks: {} },
  { id: 'ANN-016', title: 'Office closed on 25 Dec – Christmas', body: 'The head office and both branches will be closed on Friday, 25 Dec. Emergency cylinder deliveries continue as per the on-call roster shared by Priya.', aud: { mode: 'all', v: [] }, ch: ['App', 'Email'], st: 'Sent', at: '01 Dec 2026, 10:00 am', by: 'Naveen Kumar S', ack: false, pin: true, acks: {} },
  { id: 'ANN-015', title: 'Your reporting time is now set individually', body: 'From 01 Dec, everyone has their own reporting time, end time and grace period in Grid — see yours in My Profile. Sneha Verma and Akshay now report at **09:00 am** with a 10-minute grace period; check-ins after the grace period are marked Late in Attendance.', aud: { mode: 'all', v: [] }, ch: ['App', 'Email', 'WhatsApp'], st: 'Sent', at: '30 Nov 2026, 06:00 pm', by: 'Rajender Reddy', ack: true, pin: false, acks: {} },
  { id: 'ANN-014', title: 'PESO checklist before every manifold handover', body: 'Before handing over any LPG manifold or vaporiser installation, complete the 12-point PESO checklist in Grid and upload the signed copy. Handovers without the checklist will not be closed.', aud: { mode: 'roles', v: ['Manager', 'Member'] }, ch: ['App', 'WhatsApp'], st: 'Sent', at: '28 Nov 2026, 11:30 am', by: 'Rajender Reddy', ack: true, pin: false, acks: {}, noack: ['Sneha Verma', 'Akshay'] },
];

const SEED_TIMINGS: Record<string, V101UserTiming> = {
  'Rajender Reddy': { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] },
  'Naveen Kumar S': { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] },
  Dhiraj: { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] },
  Priya: { s: '10:00', e: '19:00', g: 15, d: [1, 1, 1, 1, 1, 1, 0] },
  'Sneha Verma': { s: '09:00', e: '18:00', g: 10, d: [1, 1, 1, 1, 1, 1, 0], from: '2026-12-01' },
  Akshay: { s: '09:00', e: '18:00', g: 10, d: [1, 1, 1, 1, 1, 1, 0], from: '2026-12-01' },
  'Ravi Kumar': { s: '08:30', e: '17:30', g: 10, d: [1, 1, 1, 1, 1, 1, 0] },
  Anil: { s: '08:00', e: '17:00', g: 10, d: [1, 1, 1, 1, 1, 1, 0] },
  'Swapnil Rawal': { s: '10:00', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 0, 0] },
  'Ravi Teja': { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] },
  'Bijay Nayak': { s: '09:00', e: '18:00', g: 10, d: [1, 1, 1, 1, 1, 1, 0] },
  'Amit Patil': { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] },
};

const SEED_THIST: V101TimingChange[] = [
  { by: 'Rajender Reddy', who: 'Sneha Verma', at: '30 Nov 2026, 05:40 pm', txt: 'reporting time 09:30 am → 09:00 am · grace period 15 → 10 min', eff: '01 Dec 2026' },
  { by: 'Rajender Reddy', who: 'Akshay', at: '30 Nov 2026, 05:40 pm', txt: 'reporting time 09:30 am → 09:00 am · grace period 15 → 10 min', eff: '01 Dec 2026' },
  { by: 'Priya', who: 'Anil', at: '15 Nov 2026, 06:10 pm', txt: 'reporting time 09:00 am → 08:00 am · end time 06:00 pm → 05:00 pm (Pashamylaram site shift)', eff: '17 Nov 2026' },
  { by: 'Naveen Kumar S', who: 'Swapnil Rawal', at: '02 Oct 2026, 11:05 am', txt: 'end time 06:00 pm → 06:30 pm', eff: '05 Oct 2026' },
];

const SEED_VENDORS_DIR: V101VendorDirectory[] = [
  {
    id: 'V-0031',
    name: 'Gas-train dealer – Madas (Mumbai)',
    shortName: 'Madas',
    type: 'Authorised dealer',
    cat: 'Filters & strainers',
    city: 'Mumbai',
    state: 'Maharashtra',
    st: 'Active',
    gstin: '27XXXXX0031A1Z5',
    pan: 'AAACM0031A',
    msme: 'UDYAM-MH-19-0018412 · Micro',
    leadTime: '5 days',
    payTerms: 'Against PI',
    creditLimit: '₹5,00,000',
    moq: '1 No.',
    warranty: '12 months against manufacturing defects',
    itemsQuoted: 7,
    rating: 4.8,
    onTimePct: 92,
    poCount: 6,
    contacts: [
      { name: 'Rohan Deshmukh', role: 'Sales engineer', ph: '+91 98XXX XXX31', mail: 'sales@madasdealer.example', scope: 'Quotes & stock check' },
      { name: 'Meera Joshi', role: 'Accounts / dispatch', ph: '+91 98XXX XXX32', mail: 'dispatch@madasdealer.example', scope: 'PI, invoices & LR' },
    ],
    approvals: [
      { name: 'GST registration certificate', ok: true, meta: 'verified 12-Mar-2024' },
      { name: 'PAN card', ok: true, meta: 'verified' },
      { name: 'MSME / Udyam certificate', ok: true, meta: 'verified' },
      { name: 'Cancelled cheque / bank letter', ok: true, meta: 'Admin view' },
      { name: 'OEM authorisation letter (Madas)', ok: true, meta: 'expires 31-Dec-2026', warn: true },
      { name: 'PESO / CCOE approval (flameproof items)', ok: true, meta: 'expires 15-Nov-2026', warn: true },
      { name: 'ISO 9001', ok: false, meta: 'not provided' },
      { name: 'Test certificates with each supply', ok: true, meta: 'per PO' },
      { name: 'Vendor agreement / NDA', ok: true, meta: '12-Mar-2024' },
    ],
    bank: { bank: 'HDFC Bank, Andheri East', account: 'XXXXXX4421', ifsc: 'HDFC0000XXX', verified: 'penny-drop ✓ 12-Mar-2024' },
    pos: [
      { id: 'PO-2026-044', customer: 'KNR', desc: '2 × DN20 filters, gauges', val: 9140, st: 'Open', date: 'due 08-Dec-2026' },
      { id: 'PO-2026-039', customer: 'K2 Infragen', desc: 'gas train items · delivered 4 days', val: 184300, st: 'Closed', date: 'Aug-2026', rated: 5 },
      { id: 'PO-2026-021', customer: 'Tripura Bio-Tech', desc: 'solenoid valve, filters · delivered 6 days', val: 62900, st: 'Closed', date: 'Jun-2026', rated: 4 },
    ],
    notes: 'Reliable for Madas / Dungs items; keep as primary for gas-train spares. Ask for renewed OEM authorisation before Dec. Do not use for site work.',
  },
  { id: 'V-0018', name: 'Pipeline & fittings dealer (Hyderabad)', shortName: 'Pipeline & fittings', type: 'Stockist', cat: 'Filters & strainers · Valves', city: 'Cherlapally', state: 'Telangana', st: 'Active', gstin: '36XXXXX0018B1Z2', pan: 'AAACP0018B', leadTime: 'ex-stock', payTerms: '15 days', creditLimit: '₹3,00,000', itemsQuoted: 2, rating: 4.5, onTimePct: 88, poCount: 9, contacts: [{ name: 'Owner', role: 'Proprietor', ph: '+91 98XXX XXX18', mail: 'sales@pipefittings.example' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'Quick Cherlapally pickup.' },
  { id: 'V-0024', name: 'Valves & instrumentation stockist (Secunderabad)', shortName: 'Valves & inst.', type: 'Stockist', cat: 'Filters & strainers · Valves', city: 'Secunderabad', state: 'Telangana', st: 'Active', gstin: '36XXXXX0024C1Z8', pan: 'AAACV0024C', leadTime: '3 days', payTerms: 'Against PI', creditLimit: '₹2,50,000', itemsQuoted: 2, rating: 4.6, onTimePct: 90, poCount: 4, contacts: [{ name: 'Partner', role: 'Partner', ph: '+91 98XXX XXX24', mail: 'stock@valvesinst.example' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'Strong stock on Bourdon gauges and ball valves.' },
  { id: 'V-0011', name: 'Manifold fabricator (Hyderabad)', shortName: 'Manifold fab.', type: 'Fabricator', cat: 'Manifolds & LOT', city: 'Jeedimetla', state: 'Telangana', st: 'Active', gstin: '36XXXXX0011D1Z3', pan: 'AAACM0011D', leadTime: '2 wks', payTerms: '15 days', creditLimit: '₹4,00,000', itemsQuoted: 1, rating: 4.4, onTimePct: 85, poCount: 11, contacts: [{ name: 'Partner', role: 'Partner', ph: '+91 98XXX XXX11', mail: '' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'PESO hydro-test docs included.' },
  { id: 'V-0015', name: 'Vaporiser OEM (forced draft)', shortName: 'Vaporiser OEM', type: 'OEM', cat: 'Vaporisers', city: 'Ahmedabad', state: 'Gujarat', st: 'Active', gstin: '24XXXXX0015E1Z9', pan: 'AAACV0015E', leadTime: '4 wks', payTerms: '30 days', creditLimit: '₹12,00,000', itemsQuoted: 1, rating: 4.9, onTimePct: 95, poCount: 7, contacts: [{ name: 'Proprietor', role: 'Proprietor', ph: '+91 98XXX XXX15', mail: 'info@vaporiseroem.example' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'Standard 250 kg/hr forced-draft supplier.' },
  { id: 'V-0019', name: 'Burner OEM – TBR', shortName: 'Burner OEM TBR', type: 'OEM', cat: 'Burners', city: 'Pune', state: 'Maharashtra', st: 'Active', gstin: '27XXXXX0019F1Z4', pan: 'AAACB0019F', leadTime: '6–8 wks', payTerms: '50% adv · 50% dispatch', creditLimit: '₹15,00,000', itemsQuoted: 1, rating: 4.7, onTimePct: 86, poCount: 3, contacts: [{ name: 'Sales engineer', role: 'Sales engineer', ph: '+91 98XXX XXX19', mail: 'sales@tbrburners.example' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'FGR dual-fuel asphalt burners.' },
  { id: 'V-0022', name: 'Gas detection – Detect Right', shortName: 'Detect Right', type: 'Dealer', cat: 'Detection & safety', city: 'Bengaluru', state: 'Karnataka', st: 'Active', gstin: '29XXXXX0022G1Z1', pan: 'AAACD0022G', leadTime: '3 wks', payTerms: 'Against PI', creditLimit: '₹4,00,000', itemsQuoted: 1, rating: 4.6, onTimePct: 91, poCount: 5, contacts: [{ name: 'Dealer', role: 'Dealer', ph: '+91 98XXX XXX22', mail: 'orders@detectright.example' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'Calibration certificates provided.' },
  { id: 'V-0027', name: 'Civil & shed contractor', shortName: 'Civil & shed', type: 'Contractor', cat: 'Civil & fabrication', city: 'L B Nagar', state: 'Telangana', st: 'Active', gstin: '36XXXXX0027H1Z7', pan: 'AAACC0027H', leadTime: 'site', payTerms: 'RA bills', creditLimit: '₹2,00,000', itemsQuoted: 1, rating: 4.2, onTimePct: 80, poCount: 8, contacts: [{ name: 'Owner', role: 'Owner', ph: '+91 98XXX XXX27', mail: '' }], approvals: [{ name: 'GST registration certificate', ok: true, meta: 'verified' }], pos: [], notes: 'Telangana gas bank civil sheds.' },
  { id: 'V-0029', name: 'Cylinder transporter', shortName: 'Cylinder trans.', type: 'Transporter', cat: 'Services & labour', city: 'Hyderabad', state: 'Telangana', st: 'Blacklisted', gstin: '36XXXXX0029J1Z6', pan: 'AAACT0029J', leadTime: '—', payTerms: '—', creditLimit: '₹0', itemsQuoted: 1, rating: 1.8, onTimePct: 45, poCount: 2, contacts: [{ name: 'Fleet manager', role: 'Fleet manager', ph: '+91 98XXX XXX29', mail: '' }], approvals: [{ name: 'GST registration certificate', ok: false, meta: 'expired' }], pos: [], notes: 'Blacklisted due to delayed hazardous cargo delivery.' },
];

const SEED_DRAFTS: V101DraftItem[] = [
  { id: 'DRF-1', kind: 'Lead', title: 'Sri Balaji Solvents · Kakinada', sub: 'Industrial lead · FO · step 2 of 3', savedAt: '12:48 pm', status: 'queued' },
  { id: 'DRF-2', kind: 'Quote', title: 'Quotation photo · Madas FM25', sub: '1.8 MB · captured offline at Jeedimetla', savedAt: '11:20 am', status: 'queued' },
  { id: 'DRF-3', kind: 'Visit', title: 'Site visit notes · Deccan Alloys', sub: 'Survey photos & voice note · offline', savedAt: 'Yesterday', status: 'synced' },
];

// ─── Store Helpers ────────────────────────────────────────────────────────────

export function personForRole(roleInput?: string | { key?: string } | null): V101Person {
  const roleKey = typeof roleInput === 'string' ? roleInput : roleInput?.key;
  if (roleKey === 'ADMIN') return V101_PEOPLE[0]; // Rajender Reddy
  if (roleKey === 'MANAGER') return V101_PEOPLE[2]; // Dhiraj
  return V101_PEOPLE[4]; // Sneha Verma (MEMBER)
}

export function personByName(name: string): V101Person {
  return V101_PEOPLE.find(p => p.n === name) || V101_PEOPLE[4];
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

// ─── Static Exported Seed References ──────────────────────────────────────────

export const V101_OPTIONS = optionsSeed;
export const V101_MASTER_ITEMS = vendorsSeed.items as Array<[string, string, string, string, string, string, string, string]>;
export const V101_REORDER = invSeed.reorder as Record<string, number>;
export const V101_FIELD_SEED = fieldSeed;
export const V101_PRIORITY_SEED = prioritySeed;
export const V101_MASTERS_SEED = mastersSeed;
export const V101_VENDOR_DETAIL_SEED = vendorDetailSeed;
export const V101_COMPARE_SEED = compareSeed;
export const V101_WAREHOUSES = [
  { id: 'LBN' as const, n: 'LB Nagar', full: 'LB Nagar warehouse', addr: 'LB Nagar, Hyderabad, Telangana' },
  { id: 'DLP' as const, n: 'Dulapally', full: 'Dulapally warehouse', addr: 'Dulapally, Hyderabad, Telangana' },
];

export interface SavedProposalRecord {
  id: string;
  leadId?: string | null;
  company: string;
  savedAt: string;
  inp: ProposalInputs;
  summary: { savingPerMonthAvg: number; cylinders: number; vaporisers: number; payback: number | null };
}

export interface V101State {
  today: string;
  leads: V101Lead[];
  tasks: V101Task[];
  visits: V101Visit[];
  leaves: V101Leave[];
  compOffs: V101CompOff[];
  anns: V101Announcement[];
  timings: Record<string, V101UserTiming>;
  timingHistory: V101TimingChange[];
  prices: V101PriceRecord[];
  proposalPrices: ProposalPriceRow[];
  savedProposals: SavedProposalRecord[];
  trash: V101TrashEntry[];
  newItemRequests: V101NewItemRequest[];
  vendorItems: V101VendorItemGroup[];
  vendorsDir: V101VendorDirectory[];
  invMoves: V101InventoryMove[];
  invSeq: { GRN: number; ISS: number; DC: number; XFR: number; ADJ: number; RET: number };
  drafts: V101DraftItem[];
  absentUsers: Record<string, boolean>;
  fieldDuty: boolean;
  fieldCheckInAt: string;
  readNotifs: Record<string, boolean>;
  lastSyncAt: string;
  activeVisit: { leadId: string; startedAt: string; mode: 'onsite' | 'away' | 'manual'; reason?: string } | null;

  // Actions
  createLead: (lead: Partial<V101Lead>, by: string) => V101Lead;
  updateLeadStage: (leadId: string, stage: LeadStage, by: string, note?: string) => void;
  updateLeadOwner: (leadId: string, owner: string, by: string) => void;
  addLeadComment: (leadId: string, by: string, text: string, opts?: { files?: string[]; internal?: boolean; parentId?: string }) => void;
  addLeadReminder: (leadId: string, rem: ReminderRecord) => void;
  trashLead: (leadId: string, by: string) => void;

  createTask: (t: Partial<V101Task>, by: string) => V101Task;
  setTaskCol: (taskId: string, col: TaskStatusCol, by: string) => void;
  updateTask: (taskId: string, patch: Partial<V101Task>, by: string) => void;
  trashTask: (taskId: string, by: string) => void;
  addTaskComment: (taskId: string, by: string, text: string, opts?: { files?: string[]; internal?: boolean; parentId?: string }) => void;
  addTaskReminder: (taskId: string, rem: ReminderRecord) => void;
  addLeaveComment: (leaveId: string, by: string, text: string, opts?: { files?: string[]; internal?: boolean; parentId?: string }) => void;
  toggleCommentReaction: (kind: 'task' | 'lead' | 'leave', itemId: string, commentId: string, emoji: string, user: string) => void;

  startFieldVisit: (leadId: string, mode: 'onsite' | 'away' | 'manual', reason?: string) => void;
  completeFieldVisit: (data: { outcome: string; nextStep: string; met: string; notes: string; fuDays: number }, by: string) => void;
  toggleFieldDuty: (on: boolean) => void;

  applyLeave: (l: { who: string; ty: V101Leave['ty']; a: string; b: string; days: number; why: string }) => V101Leave;
  decideLeave: (id: string, decision: 'Approved' | 'Rejected' | 'Re-approved', by: string, note?: string) => void;
  appealLeave: (id: string, by: string, txt: string, file?: string) => void;
  requestCompOff: (c: { who: string; date: string; hrs: number; why: string }) => V101CompOff;
  decideCompOff: (id: string, decision: 'Approved' | 'Rejected', by: string) => void;

  createAnnouncement: (a: Omit<V101Announcement, 'id' | 'acks'>) => V101Announcement;
  ackAnnouncement: (id: string, user: string) => void;
  setUserTiming: (who: string, patch: Partial<V101UserTiming>, by: string, eff: string) => void;

  addNewItemRequest: (req: Omit<V101NewItemRequest, 'id' | 'at' | 'st' | 'trail'>, by: string, isAdmin: boolean) => V101NewItemRequest;
  decideNewItemRequest: (id: string, act: 'approve' | 'reject', by: string, why: string) => void;
  addVendor: (v: Omit<V101VendorDirectory, 'id' | 'pos'>) => V101VendorDirectory;
  toggleVendorHold: (id: string) => void;
  addVendorQuote: (item: string, q: V101VendorDirectory['contacts'][number] extends never ? never : V101VendorItemGroup['q'][number]) => void;

  // Inventory actions
  createInventoryIssue: (o: { lead: string; wh: 'LBN' | 'DLP'; purpose: string; note: string; lines: Array<{ item: string; qty: number; cost?: number }> }, by: string, canApprove: boolean) => V101InventoryMove;
  approveInventoryMove: (id: string, by: string) => string | V101InventoryMove;
  rejectInventoryMove: (id: string, by: string, why: string) => string | V101InventoryMove;
  dispatchInventoryMove: (id: string, by: string, d: { veh: string; drv: string; ph?: string; ewb?: string; sn?: Record<number, string[]> }) => string | V101InventoryMove;
  deliverInventoryMove: (id: string, by: string, p: { name: string; ph?: string; photo?: string; sign?: boolean; gps?: string }) => string | V101InventoryMove;

  // Operations
  addPriceRecord: (rec: Omit<V101PriceRecord, 'id' | 'at'>) => void;
  saveProposalRecord: (p: Omit<SavedProposalRecord, 'id' | 'savedAt'> & { id?: string }) => SavedProposalRecord;
  deleteProposalRecord: (id: string) => void;
  syncAllDrafts: () => void;
  restoreTrash: (kind: string, id: string, by: string) => void;
  purgeTrash: (kind: string, id: string) => void;
  markAllNotifsRead: () => void;
  markAbsent: (who: string, absent: boolean) => void;
}

// Compute live inventory stock snapshot from movement ledger
export function computeInventorySnapshot(moves: V101InventoryMove[]) {
  const on: Record<string, Record<'LBN' | 'DLP', number>> = {};
  const res: Record<string, Record<'LBN' | 'DLP', number>> = {};
  const tr: Record<string, number> = {};
  const sn: Record<string, { sn: string; item: string; where: string; lead?: string; dc?: string }> = {};
  const avgN: Record<string, number> = {};
  const avgQ: Record<string, number> = {};

  const add = (map: Record<string, Record<'LBN' | 'DLP', number>>, it: string, w: 'LBN' | 'DLP', q: number) => {
    if (!map[it]) map[it] = { LBN: 0, DLP: 0 };
    map[it][w] = (map[it][w] || 0) + q;
  };

  for (const m of moves) {
    for (const l of m.lines) {
      const q = Number(l.qty) || 0;
      const serials = l.sn || [];
      if (m.type === 'open' || m.type === 'grn') {
        if (m.st !== 'posted') continue;
        add(on, l.item, m.wh, q);
        avgN[l.item] = (avgN[l.item] || 0) + q * (l.cost || 0);
        avgQ[l.item] = (avgQ[l.item] || 0) + q;
        serials.forEach(s => { sn[s] = { sn: s, item: l.item, where: m.wh }; });
      } else if (m.type === 'xfer') {
        if (m.st !== 'posted') continue;
        add(on, l.item, m.wh, -q);
        if (m.wh2) add(on, l.item, m.wh2, q);
        serials.forEach(s => { sn[s] = { sn: s, item: l.item, where: m.wh2 || m.wh }; });
      } else if (m.type === 'adj') {
        if (m.st !== 'posted') continue;
        add(on, l.item, m.wh, q);
        serials.forEach(s => { sn[s] = { sn: s, item: l.item, where: q < 0 ? 'gone' : m.wh }; });
      } else if (m.type === 'ret') {
        if (m.st !== 'posted') continue;
        add(on, l.item, m.wh, q);
        serials.forEach(s => { sn[s] = { sn: s, item: l.item, where: m.wh }; });
      } else if (m.type === 'issue') {
        if (m.st === 'approved') add(res, l.item, m.wh, q);
        if (m.st === 'dispatched' || m.st === 'delivered') {
          add(on, l.item, m.wh, -q);
          serials.forEach(s => {
            sn[s] = {
              sn: s,
              item: l.item,
              where: m.st === 'delivered' ? 'cust' : 'transit',
              lead: m.lead,
              dc: m.dc?.no,
            };
          });
        }
        if (m.st === 'dispatched') tr[l.item] = (tr[l.item] || 0) + q;
      }
    }
  }

  const itemCostMap: Record<string, number> = {};
  for (const r of V101_MASTER_ITEMS) {
    itemCostMap[r[0]] = parseFloat(String(r[5] || '').replace(/[₹,]/g, '')) || 0;
  }
  const avgCost = (it: string) => (avgQ[it] ? avgN[it] / avgQ[it] : itemCostMap[it] || 0);
  const onHand = (it: string, w: 'LBN' | 'DLP') => on[it]?.[w] || 0;
  const reserved = (it: string, w: 'LBN' | 'DLP') => res[it]?.[w] || 0;
  const avail = (it: string, w: 'LBN' | 'DLP') => onHand(it, w) - reserved(it, w);
  const stocked = () => {
    const keys = new Set([
      ...Object.keys(on),
      ...Object.keys(res),
      ...Object.keys(tr),
      ...Object.keys(V101_REORDER),
    ]);
    return Array.from(keys).sort();
  };
  const serialsAt = (it: string, w: 'LBN' | 'DLP') =>
    Object.values(sn)
      .filter(x => x.item === it && x.where === w)
      .map(x => x.sn)
      .sort();

  return { on, res, tr, sn, onHand, reserved, avail, avgCost, stocked, serialsAt };
}

let uidSeq = 900;
const nextUid = (p: string) => `${p}-${++uidSeq}`;

export const useV101Store = create<V101State>((set, get) => ({
  today: V101_TODAY,
  leads: (gridSeed.leads as V101Lead[]).map(l => ({ ...l, cm: l.cm || [], rm: l.rm || [] })),
  tasks: (gridSeed.tasks as V101Task[]).map(t => ({ ...t, cm: t.cm || [], rm: t.rm || [] })),
  visits: gridSeed.visits as V101Visit[],
  leaves: SEED_LEAVES,
  compOffs: gridSeed.comp as V101CompOff[],
  anns: SEED_ANNS,
  timings: SEED_TIMINGS,
  timingHistory: SEED_THIST,
  prices: gridSeed.price as V101PriceRecord[],
  proposalPrices: PROPOSAL_DEFAULT_PRICES,
  savedProposals: [
    {
      id: 'PROP-001',
      leadId: 'L-0412',
      company: 'K2 Infragen Ltd',
      savedAt: '2026-12-01',
      inp: {
        company: 'K2 Infragen Ltd',
        shortName: 'K2 Infragen',
        address: 'Bhongir Industrial Area, Yadadri Bhuvanagiri, Telangana',
        attention: 'Mr. D. K. Raju, Senior Vice President',
        industry: 'asphalt',
        plantType: 'Batch Mix',
        mobile: false,
        fuel: 'LDO',
        hours: 10,
        dailyL: 9000,
        monthlyL: 270000,
        discount: 12,
        installDays: 45,
        model: 'teaas',
        area: '25 m × 6 m',
        ref: 'CE/K2/LPG/2026-04',
        date: V101_TODAY,
        items: [{ eq: 'dryerdrum', qty: 1, cap: 160, unit: 'TPH', make: 'Ammann', lpd: 9000 }],
        boq: defaultProposalBoq(45),
      },
      summary: { savingPerMonthAvg: 8031204, cylinders: 18, vaporisers: 3, payback: null },
    },
  ],
  trash: gridSeed.trash as V101TrashEntry[],
  newItemRequests: gridSeed.ni as V101NewItemRequest[],
  vendorItems: vendorsSeed.vend as unknown as V101VendorItemGroup[],
  vendorsDir: SEED_VENDORS_DIR,
  invMoves: invSeed.mv as V101InventoryMove[],
  invSeq: { ...invSeed.seq },
  drafts: SEED_DRAFTS,
  absentUsers: {},
  fieldDuty: true,
  fieldCheckInAt: '09:12',
  readNotifs: {},
  lastSyncAt: '13:14',
  activeVisit: null,

  createLead: (partial, by) => {
    const id = `L-0${460 + get().leads.length}`;
    const seg = partial.seg || 'ind';
    const st: LeadStage = (partial.st as LeadStage) || 'New';
    const fu = addDaysISO(V101_TODAY, cadenceDays(st));

    let score = partial.score || 40;
    let band = partial.band || 'Medium';
    let kgN = partial.kgN || 0;
    let savN = partial.savN || 0;

    if (seg === 'retail' && partial.lines) {
      const r = calcRetailLead(partial.lines);
      score = r.score;
      band = r.band;
    } else if (seg === 'teaas' && partial.teq) {
      const r = calcTeaasLead({
        teq: partial.teq,
        cur: partial.cur,
        tariff: partial.tariff,
        desig: partial.desig,
        contact: partial.contact,
        email: partial.email,
        st,
      });
      score = r.score;
      band = r.band;
      savN = r.saving && r.saving > 0 ? Math.round(r.saving) : 0;
    } else if (seg === 'ind' && partial.dailyUse) {
      const r = calcIndustrialEstimate({
        fuel: partial.fuel || 'Furnace oil (FO)',
        dailyUse: partial.dailyUse,
        unit: partial.unit || 'L/day',
        hours: partial.hours || 10,
        desig: partial.desig,
        contact: partial.contact,
        email: partial.email,
        stage: st,
      });
      score = r.score;
      band = r.band;
      kgN = r.kgMo;
      savN = r.savMo;
    }

    const newLead: V101Lead = {
      id,
      seg,
      n: partial.n || 'New Prospect',
      equip: partial.equip || 'Process heating',
      city: partial.city || 'Hyderabad',
      state: partial.state || 'Telangana',
      plant: partial.plant || 'Asphalt / hot mix plants',
      contact: partial.contact || 'Primary Contact',
      desig: partial.desig || '',
      phone: partial.phone || '+91 98XXX XXXXX',
      email: partial.email || '',
      fuel: partial.fuel || 'Furnace oil (FO)',
      st,
      fu,
      lu: V101_TODAY,
      owner: partial.owner || by,
      score,
      band,
      kgN,
      savN,
      wonT: 0,
      note: partial.note || '',
      src: partial.src || 'Field visit',
      cd: V101_TODAY,
      lines: partial.lines,
      teq: partial.teq,
      cm: [{ id: nextUid('c'), sys: true, by, at: 'Just now', text: `created the ${seg === 'retail' ? 'Retail' : seg === 'teaas' ? 'TEaaS' : 'Industrial'} lead`, icon: 'plus' }],
      rm: [],
    };

    const fuTask: V101Task = {
      id: nextUid('TSK'),
      t: `${newLead.n} – First contact & qualify`,
      col: 'todo',
      p: band === 'High' ? 'High' : 'Medium',
      a: newLead.owner,
      by,
      c: V101_TODAY,
      due: fu,
      mod: V101_TODAY,
      lead: newLead.n,
      d: `Auto follow-up (+${cadenceDays(st)}d) created on lead creation.`,
      fuOf: id,
      cm: [],
      rm: [],
    };

    set(s => ({ leads: [newLead, ...s.leads], tasks: [fuTask, ...s.tasks] }));
    return newLead;
  },

  updateLeadStage: (leadId, stage, by, note) => {
    const isClosed = stage === 'Won' || stage === 'Lost';
    const nextFu = isClosed ? '' : addDaysISO(V101_TODAY, cadenceDays(stage));
    set(s => ({
      leads: s.leads.map(l => {
        if (l.id !== leadId) return l;
        const msg = isClosed
          ? `moved to ${stage}${note ? ` · ${note}` : ''}`
          : `moved to ${stage} · next follow-up ${formatDM(nextFu)} (+${cadenceDays(stage)} d)`;
        return {
          ...l,
          st: stage,
          fu: nextFu,
          lu: V101_TODAY,
          cm: [...l.cm, { id: nextUid('c'), sys: true, by, at: 'Just now', text: msg, icon: 'flag' }],
        };
      }),
      tasks: s.tasks.map(t => {
        if (t.fuOf !== leadId || t.col === 'done') return t;
        if (isClosed) return { ...t, col: 'done', mod: V101_TODAY };
        return { ...t, due: nextFu, mod: V101_TODAY };
      }),
    }));
  },

  updateLeadOwner: (leadId, owner, by) => {
    set(s => ({
      leads: s.leads.map(l =>
        l.id === leadId
          ? { ...l, owner, cm: [...l.cm, { id: nextUid('c'), sys: true, by, at: 'Just now', text: `reassigned to ${owner}`, icon: 'user' }] }
          : l,
      ),
      tasks: s.tasks.map(t => (t.fuOf === leadId ? { ...t, a: owner, as: [owner] } : t)),
    }));
  },

  addLeadComment: (leadId, by, text, opts) => {
    const newC: CommentItem = { id: nextUid('c'), by, at: 'Just now', text, files: opts?.files || [], re: {}, rp: [], internal: !!opts?.internal };
    set(s => ({
      leads: s.leads.map(l => {
        if (l.id !== leadId) return l;
        if (opts?.parentId) {
          return { ...l, cm: l.cm.map(c => (c.id === opts.parentId ? { ...c, rp: [...(c.rp || []), newC] } : c)) };
        }
        return { ...l, cm: [...l.cm, newC] };
      }),
    }));
  },

  addLeadReminder: (leadId, rem) => {
    set(s => ({ leads: s.leads.map(l => (l.id === leadId ? { ...l, rm: [...l.rm, rem] } : l)) }));
  },

  trashLead: (leadId, by) => {
    const l = get().leads.find(x => x.id === leadId);
    if (!l) return;
    set(s => ({
      leads: s.leads.filter(x => x.id !== leadId),
      trash: [{ kind: 'Lead', id: l.id, name: l.n, by, ts: `${V101_TODAY}T13:15`, from: 'Leads', sub: `${l.city} · ${l.st}`, obj: l }, ...s.trash],
    }));
  },

  createTask: (t, by) => {
    const newT: V101Task = {
      id: nextUid('TSK'),
      t: t.t || 'Follow up with lead',
      col: t.col || 'todo',
      p: (t.p as TaskPriority) || 'Medium',
      a: t.a || by,
      as: t.as || [t.a || by],
      by,
      c: V101_TODAY,
      due: t.due || addDaysISO(V101_TODAY, 2),
      mod: V101_TODAY,
      lead: t.lead || '',
      d: t.d || '',
      cm: [],
      rm: [],
    };
    set(s => ({ tasks: [newT, ...s.tasks] }));
    return newT;
  },

  setTaskCol: (taskId, col, by) => {
    const t = get().tasks.find(x => x.id === taskId);
    if (!t) return;
    set(s => ({
      tasks: s.tasks.map(x =>
        x.id === taskId
          ? { ...x, col, mod: V101_TODAY, cm: [...x.cm, { id: nextUid('c'), sys: true, by, at: 'Just now', text: `moved task to ${col}`, icon: 'check' }] }
          : x,
      ),
      // If a follow-up task is marked done, advance the linked lead's follow-up date per cadence
      leads:
        col === 'done' && t.fuOf
          ? s.leads.map(l => {
              if (l.id !== t.fuOf || l.st === 'Won' || l.st === 'Lost') return l;
              const nx = addDaysISO(V101_TODAY, cadenceDays(l.st));
              return {
                ...l,
                fu: nx,
                lu: V101_TODAY,
                cm: [...l.cm, { id: nextUid('c'), sys: true, by, at: 'Just now', text: `completed follow-up task · next follow-up ${formatDM(nx)}`, icon: 'check' }],
              };
            })
          : s.leads,
    }));
  },

  updateTask: (taskId, patch, by) => {
    set(s => ({
      tasks: s.tasks.map(t =>
        t.id === taskId
          ? { ...t, ...patch, mod: V101_TODAY, cm: [...t.cm, { id: nextUid('c'), sys: true, by, at: 'Just now', text: 'edited the task', icon: 'edit' }] }
          : t,
      ),
    }));
  },

  trashTask: (taskId, by) => {
    set(s => ({
      tasks: s.tasks.map(t => (t.id === taskId ? { ...t, del: true, delBy: by, delTs: `${V101_TODAY}T13:15` } : t)),
    }));
  },

  addTaskComment: (taskId, by, text, opts) => {
    const newC: CommentItem = { id: nextUid('c'), by, at: 'Just now', text, files: opts?.files || [], re: {}, rp: [], internal: !!opts?.internal };
    set(s => ({
      tasks: s.tasks.map(t => {
        if (t.id !== taskId) return t;
        if (opts?.parentId) {
          return { ...t, cm: t.cm.map(c => (c.id === opts.parentId ? { ...c, rp: [...(c.rp || []), newC] } : c)) };
        }
        return { ...t, cm: [...t.cm, newC] };
      }),
    }));
  },

  addTaskReminder: (taskId, rem) => {
    set(s => ({ tasks: s.tasks.map(t => (t.id === taskId ? { ...t, rm: [...t.rm, rem] } : t)) }));
  },

  addLeaveComment: (leaveId, by, text, opts) => {
    const newC: CommentItem = {
      id: nextUid('c'),
      by,
      at: 'Just now',
      text,
      files: opts?.files,
      internal: opts?.internal,
      re: {},
      rp: [],
    };
    set(s => ({
      leaves: s.leaves.map(l => {
        if (l.id !== leaveId) return l;
        if (opts?.parentId) {
          return { ...l, cm: l.cm.map(c => (c.id === opts.parentId ? { ...c, rp: [...(c.rp || []), newC] } : c)) };
        }
        return { ...l, cm: [...l.cm, newC] };
      }),
    }));
  },

  toggleCommentReaction: (kind, itemId, commentId, emoji, user) => {
    const toggleList = (list: CommentItem[]): CommentItem[] =>
      list.map(c => {
        if (c.id === commentId) {
          const cur = c.re?.[emoji] || [];
          const next = cur.includes(user) ? cur.filter(u => u !== user) : [...cur, user];
          return { ...c, re: { ...(c.re || {}), [emoji]: next } };
        }
        if (c.rp?.length) return { ...c, rp: toggleList(c.rp) };
        return c;
      });
    set(s => {
      if (kind === 'task') return { tasks: s.tasks.map(t => (t.id === itemId ? { ...t, cm: toggleList(t.cm) } : t)) };
      if (kind === 'lead') return { leads: s.leads.map(l => (l.id === itemId ? { ...l, cm: toggleList(l.cm) } : l)) };
      return { leaves: s.leaves.map(l => (l.id === itemId ? { ...l, cm: toggleList(l.cm) } : l)) };
    });
  },

  startFieldVisit: (leadId, mode, reason) => {
    set({ activeVisit: { leadId, startedAt: '13:15', mode, reason } });
  },

  completeFieldVisit: (data, by) => {
    const av = get().activeVisit;
    const lead = get().leads.find(l => l.id === av?.leadId);
    const fuDate = data.fuDays > 0 ? addDaysISO(V101_TODAY, data.fuDays) : '';
    const v: V101Visit = {
      id: nextUid('V'),
      who: by,
      lead: lead?.id || '',
      n: lead?.n || 'Site visit',
      a: av?.startedAt || '12:41',
      b: '13:16',
      area: lead?.city || '',
      mode: av?.mode || 'onsite',
      reason: av?.reason,
      outcome: data.outcome,
      nextStep: data.nextStep,
      met: data.met,
      notes: data.notes,
    };
    set(s => ({
      activeVisit: null,
      visits: [v, ...s.visits],
      leads: lead
        ? s.leads.map(l =>
            l.id === lead.id
              ? {
                  ...l,
                  fu: fuDate || l.fu,
                  lu: V101_TODAY,
                  cm: [
                    ...l.cm,
                    { id: nextUid('c'), sys: true, by, at: 'Just now', text: `logged site visit (${data.outcome}) · Next: ${data.nextStep}`, icon: 'pin' },
                  ],
                }
              : l,
          )
        : s.leads,
    }));
  },

  toggleFieldDuty: on => set({ fieldDuty: on }),

  applyLeave: l => {
    const entry: V101Leave = {
      id: `LV-0${398 + get().leaves.length}`,
      who: l.who,
      ty: l.ty,
      a: l.a,
      b: l.b,
      days: l.days,
      why: l.why,
      applied: V101_TODAY,
      st: 'Pending',
      ap: 'Dhiraj',
      jr: [{ k: 'applied', by: l.who, at: 'Just now' }],
      cm: [],
    };
    set(s => ({ leaves: [entry, ...s.leaves] }));
    return entry;
  },

  decideLeave: (id, decision, by, note) => {
    const k = decision === 'Approved' ? 'approved' : decision === 'Re-approved' ? 'reapproved' : 'rejected';
    set(s => ({
      leaves: s.leaves.map(l =>
        l.id === id
          ? {
              ...l,
              st: decision,
              ap: by,
              rejAt: decision === 'Rejected' ? V101_TODAY : l.rejAt,
              jr: [...l.jr, { k, by, at: 'Just now', txt: note }],
            }
          : l,
      ),
    }));
  },

  appealLeave: (id, by, txt, file) => {
    set(s => ({
      leaves: s.leaves.map(l =>
        l.id === id
          ? {
              ...l,
              st: 'Appealed',
              appeal: true,
              jr: [...l.jr, { k: 'appeal', by, at: 'Just now', txt, file }],
            }
          : l,
      ),
    }));
  },

  requestCompOff: c => {
    const co: V101CompOff = {
      id: `CO-0${35 + get().compOffs.length}`,
      who: c.who,
      date: c.date,
      hrs: c.hrs,
      days: c.hrs >= 7 ? 1 : 0.5,
      why: c.why,
      st: 'Pending',
      at: `${V101_TODAY}T13:15`,
    };
    set(s => ({ compOffs: [co, ...s.compOffs] }));
    return co;
  },

  decideCompOff: (id, decision, by) => {
    set(s => ({
      compOffs: s.compOffs.map(c => (c.id === id ? { ...c, st: decision, ap: by, dec: `${V101_TODAY}T13:15` } : c)),
    }));
  },

  createAnnouncement: a => {
    const ann: V101Announcement = { ...a, id: `ANN-0${18 + get().anns.length}`, acks: {} };
    set(s => ({ anns: [ann, ...s.anns] }));
    return ann;
  },

  ackAnnouncement: (id, user) => {
    set(s => ({
      anns: s.anns.map(a =>
        a.id === id
          ? { ...a, acks: { ...a.acks, [user]: true }, noack: (a.noack || []).filter(n => n !== user) }
          : a,
      ),
    }));
  },

  setUserTiming: (who, patch, by, eff) => {
    const prev = get().timings[who] || { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] };
    const next = { ...prev, ...patch };
    set(s => ({
      timings: { ...s.timings, [who]: next },
      timingHistory: [
        { by, who, at: 'Just now', txt: `reporting ${next.s} · end ${next.e} · grace ${next.g} min`, eff },
        ...s.timingHistory,
      ],
    }));
  },

  addNewItemRequest: (req, by, isAdmin) => {
    const item: V101NewItemRequest = {
      ...req,
      id: `NI-00${9 + get().newItemRequests.length}`,
      by,
      at: `${V101_TODAY}T13:15`,
      st: isAdmin ? 'approved' : 'pending',
      trail: isAdmin ? [{ a: 'approved', by, at: `${V101_TODAY}T13:15`, why: 'Created by Admin · live straight away', chg: [] }] : [],
    };
    set(s => ({ newItemRequests: [item, ...s.newItemRequests] }));
    return item;
  },

  decideNewItemRequest: (id, act, by, why) => {
    set(s => ({
      newItemRequests: s.newItemRequests.map(x =>
        x.id === id
          ? {
              ...x,
              st: act === 'approve' ? 'approved' : 'rejected',
              trail: [...x.trail, { a: act === 'approve' ? 'approved' : 'rejected', by, at: `${V101_TODAY}T13:15`, why, chg: [] }],
            }
          : x,
      ),
    }));
  },

  addVendor: v => {
    const nv: V101VendorDirectory = { ...v, id: `V-00${32 + get().vendorsDir.length}`, pos: [] };
    set(s => ({ vendorsDir: [nv, ...s.vendorsDir] }));
    return nv;
  },

  toggleVendorHold: id => {
    set(s => ({
      vendorsDir: s.vendorsDir.map(v =>
        v.id === id ? { ...v, st: v.st === 'Active' ? 'On Hold' : 'Active' } : v,
      ),
    }));
  },

  addVendorQuote: (item, q) => {
    set(s => {
      const idx = s.vendorItems.findIndex(x => x.item === item);
      if (idx >= 0) {
        const next = [...s.vendorItems];
        next[idx] = { ...next[idx], q: [...next[idx].q, q] };
        return { vendorItems: next };
      }
      return { vendorItems: [{ item, sub: 'Custom quote', cat: 'Filters & strainers', q: [q] }, ...s.vendorItems] };
    });
  },

  createInventoryIssue: (o, by, canApprove) => {
    const seq = get().invSeq.ISS + 1;
    const mv: V101InventoryMove = {
      id: `ISS-${String(seq).padStart(4, '0')}`,
      type: 'issue',
      wh: o.wh,
      date: V101_TODAY,
      st: canApprove ? 'approved' : 'requested',
      by,
      at: `${V101_TODAY}T13:15`,
      ap: canApprove ? by : undefined,
      apAt: canApprove ? `${V101_TODAY}T13:15` : undefined,
      lead: o.lead,
      purpose: o.purpose,
      note: o.note,
      lines: o.lines.map(l => ({ item: l.item, qty: l.qty, cost: l.cost || 0, sn: [] })),
    };
    set(s => ({ invMoves: [mv, ...s.invMoves], invSeq: { ...s.invSeq, ISS: seq } }));
    return mv;
  },

  approveInventoryMove: (id, by) => {
    const m = get().invMoves.find(x => x.id === id);
    if (!m) return 'Not found';
    const nextSt = m.type === 'issue' ? 'approved' : 'posted';
    const upd: V101InventoryMove = { ...m, st: nextSt, ap: by, apAt: `${V101_TODAY}T13:15` };
    set(s => ({ invMoves: s.invMoves.map(x => (x.id === id ? upd : x)) }));
    return upd;
  },

  rejectInventoryMove: (id, by, why) => {
    if (!why.trim()) return 'Enter a reason for rejection';
    const m = get().invMoves.find(x => x.id === id);
    if (!m) return 'Not found';
    const upd: V101InventoryMove = { ...m, st: 'rejected', ap: by, apAt: `${V101_TODAY}T13:15`, why };
    set(s => ({ invMoves: s.invMoves.map(x => (x.id === id ? upd : x)) }));
    return upd;
  },

  dispatchInventoryMove: (id, by, d) => {
    if (!d.veh.trim()) return 'Enter the vehicle number';
    if (!d.drv.trim()) return 'Enter the driver name';
    const m = get().invMoves.find(x => x.id === id);
    if (!m) return 'Not found';
    const dcSeq = get().invSeq.DC + 1;
    const upd: V101InventoryMove = {
      ...m,
      st: 'dispatched',
      lines: m.lines.map((l, i) => ({ ...l, sn: d.sn?.[i] || l.sn || [] })),
      dc: { no: `DC-${String(dcSeq).padStart(4, '0')}`, at: `${V101_TODAY}T13:15`, by, veh: d.veh.trim().toUpperCase(), drv: d.drv.trim(), ph: d.ph, ewb: d.ewb },
    };
    set(s => ({ invMoves: s.invMoves.map(x => (x.id === id ? upd : x)), invSeq: { ...s.invSeq, DC: dcSeq } }));
    return upd;
  },

  deliverInventoryMove: (id, by, p) => {
    if (!p.name.trim()) return 'Enter receiver name';
    const m = get().invMoves.find(x => x.id === id);
    if (!m) return 'Not found';
    const upd: V101InventoryMove = {
      ...m,
      st: 'delivered',
      pod: { at: `${V101_TODAY}T13:15`, by, name: p.name.trim(), ph: p.ph, photo: p.photo || 'site_pod.jpg', sign: !!p.sign, gps: p.gps || '17.4239, 78.4738 · ±8 m' },
    };
    set(s => ({ invMoves: s.invMoves.map(x => (x.id === id ? upd : x)) }));
    return upd;
  },

  addPriceRecord: rec => {
    const item: V101PriceRecord = { ...rec, id: `PB-0${8 + get().prices.length}`, at: `${V101_TODAY}T13:15` };
    set(s => ({ prices: [item, ...s.prices] }));
  },

  saveProposalRecord: p => {
    const id = p.id || `PROP-${String(get().savedProposals.length + 1).padStart(3, '0')}`;
    const rec: SavedProposalRecord = { ...p, id, savedAt: V101_TODAY };
    set(s => {
      const exists = s.savedProposals.some(x => x.id === id);
      return {
        savedProposals: exists
          ? s.savedProposals.map(x => (x.id === id ? rec : x))
          : [rec, ...s.savedProposals],
      };
    });
    return rec;
  },

  deleteProposalRecord: id => set(s => ({ savedProposals: s.savedProposals.filter(x => x.id !== id) })),

  syncAllDrafts: () => set(s => ({
    drafts: s.drafts.map(d => ({ ...d, status: 'synced' })),
    lastSyncAt: '13:16',
  })),

  restoreTrash: (kind, id, by) => {
    if (kind === 'Task') {
      set(s => ({ tasks: s.tasks.map(t => (t.id === id ? { ...t, del: false } : t)) }));
      return;
    }
    const tr = get().trash.find(x => x.kind === kind && x.id === id);
    set(s => ({
      trash: s.trash.filter(x => !(x.kind === kind && x.id === id)),
      leads: kind === 'Lead' && tr?.obj ? [{ ...(tr.obj as V101Lead), cm: [...((tr.obj as V101Lead).cm || []), { id: nextUid('c'), sys: true, by, at: 'Just now', text: 'restored from Trash', icon: 'refresh' }] }, ...s.leads] : s.leads,
    }));
  },

  purgeTrash: (kind, id) => {
    if (kind === 'Task') set(s => ({ tasks: s.tasks.filter(t => t.id !== id) }));
    else set(s => ({ trash: s.trash.filter(x => !(x.kind === kind && x.id === id)) }));
  },

  markAllNotifsRead: () => set({ readNotifs: { __all: true } }),
  markAbsent: (who, absent) => set(s => ({ absentUsers: { ...s.absentUsers, [who]: absent } })),
}));
