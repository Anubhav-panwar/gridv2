import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam, hasModuleAccess } from '../../src/auth/roles';
import { validateProposalAllSteps, validateProposalStepInput } from '../../src/utils/validation';
import { getLead, getLeadOptions, type ServerLead } from '../../src/services/leads';
import { listPriceBases, priceBasesToProposalRows } from '../../src/services/priceBases';
import {
  canSendProposalToCustomer,
  createProposal,
  createProposalTemplate,
  decideProposalApproval,
  deleteProposal,
  deriveShortName,
  encodeProposalNotesWithMeta,
  formatProposalApiError,
  generateAndDownloadProposalDocument,
  generateProposalRefCode,
  getProposal,
  getProposalLookups,
  listNotes,
  listProposalVersions,
  listProposals,
  mapServerLeadToProposalPrefill,
  parseProposalMeta,
  previewProposalCalculation,
  recordProposalSentToCustomer,
  resolveFuelCodeFromOption,
  resolveIndustryKeyFromPlant,
  resolveManagerApproversForUser,
  saveProposalVersion,
  submitProposalForApproval,
  updateProposal,
  type ProposalApprovalStatus,
  type ProposalWorkflowMeta,
  type ProposalWritePayload,
  type ServerProposal,
  type ServerProposalCalcResult,
} from '../../src/services/proposals';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import {
  Colors,
  FontFamily,
  Radius,
  V101Images,
  inr,
} from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  KvRow,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  SerifDisplay,
  TagPill,
  V101Card,
  openExternalWhatsApp,
  type TagTone,
} from '../../src/components/v101/V101UI';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  PROPOSAL_EQUIPMENT,
  PROPOSAL_INDUSTRIES,
  computeProposal,
  defaultProposalBoq,
  safeNum,
  suggestProposalKit,
  type ProposalInputs,
} from '../../src/v101/calcs';
import { ProposalBrand, SitePhotos } from '../../src/components/v101/ProposalBrand';
import { useV101Store } from '../../src/v101/store';

const STEPS = [
  { key: 'customer', short: 'Customer', prefix: 'Customer & ', em: 'contact' },
  { key: 'plant', short: 'Plant', prefix: 'Plant & ', em: 'equipment' },
  { key: 'fuel', short: 'Fuel', prefix: 'Fuel & ', em: 'consumption' },
  { key: 'commercial', short: 'Commercial', prefix: 'Commercial ', em: 'terms' },
  { key: 'cost', short: 'Cost', prefix: 'Gas bank & ', em: 'cost' },
  { key: 'review', short: 'Review', prefix: 'Review & ', em: 'send' },
];

const FUELS: Array<{ k: 'FO' | 'LDO' | 'HSD' | 'TYRE'; label: string; sub: string }> = [
  { k: 'FO', label: 'Furnace oil', sub: 'FO' },
  { k: 'LDO', label: 'Light diesel oil', sub: 'LDO' },
  { k: 'HSD', label: 'High speed diesel', sub: 'HSD' },
  { k: 'TYRE', label: 'Tyre oil', sub: 'sold as LDO' },
];

function approvalPill(status: ProposalApprovalStatus): { label: string; tone: TagTone } {
  if (status === 'approved') return { label: 'Approved', tone: 'grn' };
  if (status === 'pending_approval') return { label: 'Pending Manager approval', tone: 'gld' };
  if (status === 'rejected') return { label: 'Rejected', tone: 'ter' };
  return { label: 'Draft', tone: 'gry' };
}

export default function ProposalBuilderScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewProposalScreen />;
  return <ServerProposalScreen />;
}

// ─── Live Server Proposal Builder ─────────────────────────────────────────────

function ServerProposalScreen() {
  const { leadId: paramLeadId, proposalId: paramProposalId, view: paramView } = useLocalSearchParams<{
    leadId?: string;
    proposalId?: string;
    view?: string;
  }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';
  const canApprove =
    canManageTeam(roleKey) || hasModuleAccess(permissions, roleKey, 'proposals', 'approve');

  const lookupsQ = useQuery({
    queryKey: ['proposals', 'lookups', roleKey],
    queryFn: ({ signal }) => getProposalLookups(signal),
    enabled: Boolean(user?.id),
  });
  const savedQ = useQuery({
    queryKey: ['proposals', 'list'],
    queryFn: ({ signal }) => listProposals({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user?.id),
  });
  const initialLeadQ = useQuery({
    queryKey: ['proposals', 'lead', paramLeadId],
    queryFn: ({ signal }) => getLead(paramLeadId!, signal),
    enabled: Boolean(user?.id && paramLeadId),
  });
  const initialPropQ = useQuery({
    queryKey: ['proposals', 'detail', paramProposalId],
    queryFn: ({ signal }) => getProposal(paramProposalId!, signal),
    enabled: Boolean(user?.id && paramProposalId),
  });

  const lookups = lookupsQ.data;
  const savedProposals = savedQ.data?.data || [];

  const mergedPrices = useMemo(() => {
    const bases = lookups?.priceBases || [];
    const fuels = lookups?.leadOptions?.fuels || [];
    const serverRows = priceBasesToProposalRows(bases, fuels);
    if (!serverRows.length) return [];
    return serverRows;
  }, [lookups?.priceBases, lookups?.leadOptions?.fuels]);

  const [step, setStep] = useState(0);
  const [view, setView] = useState<'form' | 'saved' | 'prices'>(
    paramView === 'saved' ? 'saved' : paramView === 'prices' ? 'prices' : 'form',
  );
  const [savedFilter, setSavedFilter] = useState<'all' | ProposalApprovalStatus>('all');
  const [savedSearch, setSavedSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [indSheet, setIndSheet] = useState(false);
  const [eqSheetIdx, setEqSheetIdx] = useState<number | null>(null);
  const [leadPickerOpen, setLeadPickerOpen] = useState(false);
  const [pbPickerOpen, setPbPickerOpen] = useState(false);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const [editBoq, setEditBoq] = useState(false);

  // Active server proposal linkage
  const [activeLeadId, setActiveLeadId] = useState<string | null>(paramLeadId || null);
  const [activeProposal, setActiveProposal] = useState<ServerProposal | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [selectedPlantTypeId, setSelectedPlantTypeId] = useState('');
  const [selectedFuelId, setSelectedFuelId] = useState('');
  const [selectedPriceBasisId, setSelectedPriceBasisId] = useState('');

  // Server calculation & busy flags
  const [serverCalc, setServerCalc] = useState<ServerProposalCalcResult | null>(null);
  const [calcError, setCalcError] = useState('');
  const [calcLoading, setCalcLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<'pdf' | 'docx' | 'xlsx' | 'zip' | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Modals: Reject, Send to Customer, Versions
  const [rejectTarget, setRejectTarget] = useState<ServerProposal | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendPhone, setSendPhone] = useState('');
  const [sendEmail, setSendEmail] = useState('');
  const [versionsForId, setVersionsForId] = useState<string | null>(null);

  const [inp, setInp] = useState<ProposalInputs>({
    company: '',
    customerLogo: null,
    shortName: '',
    address: '',
    attention: '',
    industry: 'asphalt',
    plantType: 'Batch Mix',
    mobile: false,
    fuel: 'LDO',
    hours: 10,
    dailyL: 5000,
    monthlyL: 130000,
    customerPrice: '',
    discount: 12,
    installDays: 45,
    model: 'teaas',
    payTerms: '40% advance, 50% on delivery, 10% on commissioning',
    warranty: '12 months',
    validity: '30 days',
    cylinders: '',
    vaporisers: '',
    burnerText: '',
    area: '25 m × 6 m',
    ref: '',
    date: new Date().toLocaleDateString('sv-SE'),
    siteNote: '',
    items: [{ eq: 'other', qty: 1, cap: '', unit: 'TPH', make: '' }],
    boq: defaultProposalBoq(45),
  });

  const prefilledLeadDone = useRef<string | null>(null);
  const prefilledPropDone = useRef<string | null>(null);
  const autoSeededTplRef = useRef(false);

  const existingRefs = useMemo(
    () =>
      savedProposals.map(p => parseProposalMeta(p.notes, p).meta.ref || p.code || ''),
    [savedProposals],
  );

  const resolvedFallbackTemplateId = useMemo(
    () =>
      selectedTemplateId ||
      lookups?.templates?.find(t => t.active !== false)?.id ||
      lookups?.templates?.[0]?.id ||
      savedProposals.find(p => p.templateId)?.templateId ||
      '',
    [selectedTemplateId, lookups?.templates, savedProposals],
  );

  // Default template / price basis / fuel IDs once lookups arrive (auto-seed default template if Admin & empty)
  useEffect(() => {
    if (!lookups) return;
    if (!selectedTemplateId) {
      const def = lookups.templates.find(t => t.active !== false) || lookups.templates[0];
      const existingTplId = def?.id || savedProposals.find(p => p.templateId)?.templateId;
      if (existingTplId) {
        setSelectedTemplateId(existingTplId);
      } else if (isAdmin && !autoSeededTplRef.current) {
        autoSeededTplRef.current = true;
        const indLt = (lookups.leadOptions?.['lead-types'] || []).find(lt =>
          /ind/i.test(`${lt.code || ''} ${lt.name || ''}`),
        );
        void createProposalTemplate({
          name: 'Standard Industrial LPG Conversion Proposal',
          leadTypeId: indLt?.id,
          active: true,
        })
          .then(res => {
            if (res?.data?.id) {
              setSelectedTemplateId(res.data.id);
              void queryClient.invalidateQueries({ queryKey: ['proposals', 'lookups'] });
            }
          })
          .catch(() => {
            autoSeededTplRef.current = false;
          });
      }
    }
    if (!selectedFuelId && lookups.leadOptions?.fuels?.length) {
      const f =
        lookups.leadOptions.fuels.find(x => resolveFuelCodeFromOption(x) === inp.fuel) ||
        lookups.leadOptions.fuels[0];
      if (f) setSelectedFuelId(f.id);
    }
  }, [lookups, selectedTemplateId, selectedFuelId, inp.fuel, savedProposals, isAdmin, queryClient]);

  const applyLeadToForm = (lead: ServerLead) => {
    if (!lookups) return;
    const mapped = mapServerLeadToProposalPrefill(lead, lookups, existingRefs);
    setActiveLeadId(lead.id);
    setActiveProposal(null);
    setSelectedPlantTypeId(mapped.plantTypeId);
    setSelectedFuelId(mapped.fuelId);
    setInp(cur => ({
      ...cur,
      company: mapped.company,
      shortName: mapped.shortName,
      attention: mapped.attention,
      address: mapped.address,
      industry: mapped.industry,
      fuel: mapped.fuel,
      hours: mapped.hours,
      dailyL: mapped.dailyL || cur.dailyL,
      monthlyL: mapped.monthlyL || cur.monthlyL,
      customerPrice: mapped.customerPrice,
      ref: mapped.ref,
      items: mapped.equipment.map(e => ({
        eq: e.eq,
        qty: e.qty,
        cap: e.cap,
        unit: e.unit,
        make: e.make,
        lpd: '',
      })),
    }));
  };

  const applyServerProposalToForm = (prop: ServerProposal) => {
    const parsed = parseProposalMeta(prop.notes, prop);
    const matchedFuel = lookups?.leadOptions?.fuels?.find(f => f.id === prop.fuelId);
    const pt = (lookups?.leadOptions?.['plant-types'] || lookups?.leadOptions?.plantTypes || []).find(
      p => p.id === prop.plantTypeId,
    );
    setActiveProposal(prop);
    setActiveLeadId(prop.leadId || null);
    setSelectedTemplateId(prop.templateId);
    setSelectedPlantTypeId(prop.plantTypeId || '');
    setSelectedFuelId(prop.fuelId || '');
    setSelectedPriceBasisId(prop.priceBasisId || '');

    setInp({
      company: prop.companyName,
      customerLogo: null,
      shortName: prop.shortName || deriveShortName(prop.companyName),
      address: prop.address || '',
      attention: prop.attention || '',
      industry: resolveIndustryKeyFromPlant(pt?.name),
      plantType: parsed.meta.plantTypeText || 'Batch Mix',
      mobile: Boolean(parsed.meta.mobile),
      fuel: resolveFuelCodeFromOption(matchedFuel),
      hours: prop.operatingHoursPerDay != null ? Number(prop.operatingHoursPerDay) : 10,
      dailyL: prop.dailyConsumption != null ? Number(prop.dailyConsumption) : '',
      monthlyL: prop.monthlyConsumption != null ? Number(prop.monthlyConsumption) : '',
      customerPrice: prop.customerFuelPrice != null ? String(prop.customerFuelPrice) : '',
      discount: prop.discount != null ? Number(prop.discount) : 12,
      installDays: prop.installationDays != null ? Number(prop.installationDays) : 45,
      model: prop.model === 'epc' ? 'epc' : 'teaas',
      payTerms: parsed.meta.payTermsText || '40% advance, 50% on delivery, 10% on commissioning',
      warranty: parsed.meta.warrantyText || '12 months',
      validity: parsed.meta.validityText || '30 days',
      cylinders: prop.cylinderCountOverride != null ? String(prop.cylinderCountOverride) : '',
      vaporisers: prop.vaporiserCountOverride != null ? String(prop.vaporiserCountOverride) : '',
      burnerText: parsed.meta.burnerText || '',
      area: prop.area || '25 m × 6 m',
      ref: parsed.meta.ref || prop.code || generateProposalRefCode(prop.shortName || prop.companyName),
      date: parsed.meta.proposalDate || String(prop.createdAt || '').slice(0, 10) || new Date().toLocaleDateString('sv-SE'),
      siteNote: parsed.siteNote,
      items:
        Array.isArray(prop.equipment) && prop.equipment.length > 0
          ? prop.equipment.map(e => ({
              eq: e.equipmentTypeId || 'other',
              qty: 1,
              cap: e.capacity != null ? String(e.capacity) : '',
              unit: 'TPH',
              make: e.make || '',
              lpd: '',
            }))
          : [{ eq: 'other', qty: 1, cap: '', unit: 'TPH', make: '' }],
      boq: parsed.meta.customBoq?.length ? parsed.meta.customBoq : defaultProposalBoq(Number(prop.installationDays || 45)),
    });
    if (prop.calculation) {
      setServerCalc(prop.calculation);
    }
  };

  // Prefill from initial leadId param
  useEffect(() => {
    const ld = initialLeadQ.data?.data;
    if (ld && lookups && prefilledLeadDone.current !== ld.id) {
      prefilledLeadDone.current = ld.id;
      applyLeadToForm(ld);
    }
  }, [initialLeadQ.data, lookups]);

  // Prefill from initial proposalId param
  useEffect(() => {
    const prop = initialPropQ.data?.data;
    if (prop && lookups && prefilledPropDone.current !== prop.id) {
      prefilledPropDone.current = prop.id;
      applyServerProposalToForm(prop);
      setStep(5);
    }
  }, [initialPropQ.data, lookups]);

  const notesQ = useQuery({
    queryKey: ['proposals', 'notes', activeProposal?.id],
    queryFn: ({ signal }) => listNotes('proposals', activeProposal!.id, 1, signal),
    enabled: Boolean(activeProposal?.id),
  });
  const versionsQ = useQuery({
    queryKey: ['proposals', 'versions', versionsForId],
    queryFn: ({ signal }) => listProposalVersions(versionsForId!, signal),
    enabled: Boolean(versionsForId),
  });

  const activeNotesTrail = notesQ.data?.data || [];
  const activeParsed = useMemo(
    () =>
      parseProposalMeta(
        activeProposal ? activeProposal.notes : undefined,
        activeProposal,
        activeNotesTrail,
      ),
    [activeProposal, activeNotesTrail],
  );
  const effectiveApprovalStatus: ProposalApprovalStatus = activeProposal
    ? activeParsed.status
    : 'draft';
  const effectiveRefCode =
    (inp.ref || '').trim() ||
    activeParsed.meta.ref ||
    activeProposal?.code ||
    (inp.company.trim()
      ? generateProposalRefCode(inp.shortName || inp.company, new Date().getFullYear(), existingRefs)
      : '');
  const sendGate = canSendProposalToCustomer(effectiveApprovalStatus);

  // Strict payload builder matching backend Proposals schema
  const buildWritePayload = (
    overrideMeta?: Partial<ProposalWorkflowMeta>,
    overrideTemplateId?: string,
  ): ProposalWritePayload => {
    const fuels = lookups?.leadOptions?.fuels || [];
    const matchedFuel =
      fuels.find(f => f.id === selectedFuelId) ||
      fuels.find(f => resolveFuelCodeFromOption(f) === inp.fuel) ||
      fuels[0];
    const eqTypes = lookups?.leadOptions?.['equipment-types'] || lookups?.leadOptions?.equipmentTypes || [];
    const units = lookups?.leadOptions?.units || [];
    const litreUnit = units.find(u => String(u.code || '').toUpperCase() === 'L');
    const eqPayload: NonNullable<ProposalWritePayload['equipment']> = [];
    for (const it of inp.items) {
      const matchedEq = eqTypes.find(t => t.id === it.eq || t.code === it.eq);
      const label = matchedEq?.name || PROPOSAL_EQUIPMENT[it.eq]?.label || 'Process heating equipment';
      const capUnit = units.find(u => String(u.code || u.name || '').toLowerCase() === String(it.unit || '').toLowerCase());
      const entry: NonNullable<ProposalWritePayload['equipment']>[number] = matchedEq
        ? { equipmentTypeId: matchedEq.id }
        : { otherName: label };
      if (safeNum(it.cap) > 0) entry.capacity = String(Number(it.cap));
      if (capUnit) entry.capacityUnitId = capUnit.id;
      if (it.make?.trim()) entry.make = String(it.make).trim();
      eqPayload.push(entry);
    }

    const cylVal = inp.cylinders !== '' && Number.isFinite(Number(inp.cylinders)) ? Number(inp.cylinders) : undefined;
    const vapVal = inp.vaporisers !== '' && Number.isFinite(Number(inp.vaporisers)) ? Number(inp.vaporisers) : undefined;

    const meta: ProposalWorkflowMeta = {
      ...(activeProposal ? activeParsed.meta : {}),
      ref: effectiveRefCode || generateProposalRefCode(inp.shortName || inp.company || 'CE', new Date().getFullYear(), existingRefs),
      proposalDate: inp.date || new Date().toLocaleDateString('sv-SE'),
      approvalStatus: effectiveApprovalStatus,
      mobile: inp.mobile,
      plantTypeText: inp.plantType?.trim() || undefined,
      burnerText: inp.burnerText?.trim() || undefined,
      payTermsText: inp.payTerms,
      warrantyText: inp.warranty,
      validityText: inp.validity,
      customBoq: inp.boq || undefined,
      ...overrideMeta,
    };

    const dailyVal = safeNum(inp.dailyL);
    const monthlyVal = safeNum(inp.monthlyL);
    const wDays = dailyVal > 0 && monthlyVal > 0 ? Math.min(31, Math.max(1, Math.round(monthlyVal / dailyVal))) : 26;

    return {
      templateId: overrideTemplateId || resolvedFallbackTemplateId,
      companyName: inp.company.trim(),
      shortName: inp.shortName.trim() || deriveShortName(inp.company),
      leadId: activeLeadId || undefined,
      address: inp.address.trim() || undefined,
      attention: inp.attention.trim() || undefined,
      plantTypeId: selectedPlantTypeId || undefined,
      equipment: eqPayload.length ? eqPayload : undefined,
      fuelId: matchedFuel?.id || undefined,
      dailyConsumption: dailyVal > 0 ? dailyVal : undefined,
      monthlyConsumption: monthlyVal > 0 ? monthlyVal : undefined,
      consumptionUnitId: litreUnit?.id || undefined,
      operatingHoursPerDay: safeNum(inp.hours) > 0 ? Number(inp.hours) : 10,
      workingDaysPerMonth: wDays,
      customerFuelPrice: inp.customerPrice !== '' && safeNum(inp.customerPrice) > 0 ? Number(inp.customerPrice) : undefined,
      priceBasisId: selectedPriceBasisId || undefined,
      cylinderCountOverride:
        cylVal !== undefined && cylVal >= 0 && (cylVal === 0 || cylVal % 2 === 0)
          ? String(Math.round(cylVal))
          : undefined,
      vaporiserCountOverride: vapVal !== undefined && vapVal >= 0 ? String(Math.round(vapVal)) : undefined,
      installationDays: String(safeNum(inp.installDays) > 0 ? Math.round(safeNum(inp.installDays)) : 45),
      area: inp.area?.trim() || undefined,
      discount: String(inp.discount !== '' && Number.isFinite(Number(inp.discount)) ? Number(inp.discount) : 12),
      model: inp.model === 'epc' ? 'epc' : 'teaas',
      notes: encodeProposalNotesWithMeta(inp.siteNote || '', meta),
    };
  };

  // Debounced server calculation preview
  const calcFingerprint = JSON.stringify([
    resolvedFallbackTemplateId,
    selectedFuelId,
    selectedPlantTypeId,
    selectedPriceBasisId,
    inp.company,
    inp.fuel,
    inp.hours,
    inp.dailyL,
    inp.monthlyL,
    inp.customerPrice,
    inp.discount,
    inp.model,
    inp.cylinders,
    inp.vaporisers,
  ]);

  useEffect(() => {
    if (view !== 'form' || !lookups || !resolvedFallbackTemplateId || !inp.company.trim() || !(safeNum(inp.dailyL) > 0)) {
      return;
    }
    const fuelMatched =
      lookups.leadOptions?.fuels?.find(f => f.id === selectedFuelId) ||
      lookups.leadOptions?.fuels?.find(f => resolveFuelCodeFromOption(f) === inp.fuel);
    if (!fuelMatched) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCalcLoading(true);
      setCalcError('');
      try {
        const res = await previewProposalCalculation(buildWritePayload(), controller.signal);
        setServerCalc(res.data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setCalcError(formatProposalApiError(err, ''));
        }
      } finally {
        if (!controller.signal.aborted) setCalcLoading(false);
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [view, calcFingerprint, lookups]);

  const localRes = useMemo(() => computeProposal(inp, mergedPrices), [inp, mergedPrices]);

  const updateInp = <K extends keyof ProposalInputs>(k: K, val: ProposalInputs[K]) =>
    setInp(cur => ({ ...cur, [k]: val }));

  const derivedLph = safeNum(inp.hours) > 0 && safeNum(inp.dailyL) > 0 ? safeNum(inp.dailyL) / safeNum(inp.hours) : 0;
  const derivedFactor = inp.fuel === 'LDO' ? 0.68 : inp.fuel === 'HSD' ? 0.65 : inp.fuel === 'TYRE' ? 0.5 : 0.6;
  const kitSuggestion = suggestProposalKit(inp, derivedLph * derivedFactor, safeNum(inp.dailyL) * derivedFactor);

  const avgSavingMo = serverCalc?.savingsComparison?.avg ?? (localRes.ok ? localRes.tableA.avg : 0);
  const annualSavingYr = serverCalc?.savingsComparison?.annual ?? (localRes.ok ? localRes.tableA.annual : 0);
  const co2YearT = serverCalc?.co2AvoidedTonnesPerYear ?? (localRes.ok ? localRes.emissions.co2YearT : 0);
  const dispCylinders = serverCalc?.cylinders ?? kitSuggestion.cylinders;
  const dispVaporisers = serverCalc?.vaporisers ?? kitSuggestion.vaporisers;
  const trendRows = serverCalc?.savingsComparison?.rows?.length
    ? [...serverCalc.savingsComparison.rows]
    : localRes.ok
      ? [...localRes.tableA.rows].reverse()
      : [];
  const boqTotalRs = serverCalc?.boq?.total ?? localRes.boq.total;
  const lpgDrawKgHr = serverCalc?.sizing?.kgph ?? derivedLph * derivedFactor;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['proposals'] }),
      queryClient.invalidateQueries({ queryKey: ['leads'] }),
      queryClient.invalidateQueries({ queryKey: ['today'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  };

  async function ensureActiveTemplateId(): Promise<string> {
    if (resolvedFallbackTemplateId) return resolvedFallbackTemplateId;
    const indLt = (lookups?.leadOptions?.['lead-types'] || []).find(lt =>
      /ind/i.test(`${lt.code || ''} ${lt.name || ''}`),
    );
    try {
      const created = await createProposalTemplate({
        name: 'Standard Industrial LPG Conversion Proposal',
        leadTypeId: indLt?.id,
        active: true,
      });
      if (created?.data?.id) {
        setSelectedTemplateId(created.data.id);
        await queryClient.invalidateQueries({ queryKey: ['proposals', 'lookups'] });
        return created.data.id;
      }
    } catch {
      // Fallback below if non-admin lacks template create access
    }
    throw new Error(
      isAdmin
        ? 'No proposal template exists on server and auto-creation failed. Please check Admin permissions or network.'
        : 'No proposal template is accessible to your role. Ask your Admin to open Proposal Builder once or enable "proposal-templates" read permission in Users & Permissions.',
    );
  }

  async function saveOrUpdateProposal(overrideMeta?: Partial<ProposalWorkflowMeta>): Promise<ServerProposal> {
    const err = validateProposalAllSteps(inp);
    if (err) {
      setStep(err.step);
      throw new Error(err.message);
    }
    const tplId = await ensureActiveTemplateId();
    const payload = buildWritePayload(overrideMeta, tplId);
    const saved = activeProposal
      ? (await updateProposal(activeProposal.id, { ...payload, version: Number(activeProposal.version) || 1 })).data
      : (await createProposal(payload)).data;
    setActiveProposal(saved);
    const nextMeta = parseProposalMeta(saved.notes, saved).meta;
    if (nextMeta.ref && nextMeta.ref !== inp.ref) {
      updateInp('ref', nextMeta.ref);
    }
    await invalidateAll();
    return saved;
  }

  async function handleSaveDraft() {
    setSaving(true);
    try {
      const saved = await saveOrUpdateProposal();
      const meta = parseProposalMeta(saved.notes, saved).meta;
      Alert.alert('Proposal saved', `${saved.companyName} (${meta.ref || saved.code || saved.id}) saved to server.`);
    } catch (err) {
      Alert.alert('Unable to save proposal', formatProposalApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitApproval() {
    setSaving(true);
    try {
      const saved = await saveOrUpdateProposal();
      const parsed = parseProposalMeta(saved.notes, saved);
      const approvers = resolveManagerApproversForUser({
        employees: lookups?.employees || [],
        currentEmployeeId: user?.employeeId || user?.id,
      });
      const pri = lookups?.taskPriorities?.find(p => /high|urgent/i.test(String(p.name || p.code || '')))?.id || lookups?.taskPriorities?.[0]?.id;
      const updated = await submitProposalForApproval({
        proposal: saved,
        siteNote: parsed.siteNote,
        meta: parsed.meta,
        submitterName: user?.displayName || 'Team member',
        submitterId: user?.employeeId || user?.id,
        approverIds: approvers,
        priorityId: pri,
      });
      setActiveProposal(updated);
      await invalidateAll();
      Alert.alert(
        'Submitted for Manager approval',
        `${parsed.meta.ref || updated.companyName} has been sent to your Manager. Official client PDF send is locked until approved.`,
      );
    } catch (err) {
      Alert.alert('Submission failed', formatProposalApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveProposal(targetProp?: ServerProposal) {
    setSaving(true);
    try {
      const prop = targetProp || (await saveOrUpdateProposal());
      const parsed = parseProposalMeta(prop.notes, prop);
      const updated = await decideProposalApproval({
        proposal: prop,
        decision: 'approve',
        siteNote: parsed.siteNote,
        meta: parsed.meta,
        approverName: user?.displayName || 'Manager',
        approverId: user?.employeeId || user?.id,
      });
      if (!targetProp || activeProposal?.id === updated.id) {
        setActiveProposal(updated);
      }
      await invalidateAll();
      Alert.alert(
        'Proposal approved',
        `${parsed.meta.ref || updated.companyName} is now Approved. You can download Clear Energy's Client PDF and send it to the customer.`,
      );
    } catch (err) {
      Alert.alert('Approval failed', formatProposalApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleRejectConfirm() {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      Alert.alert('Reason required', 'Enter a rejection reason for the proposal owner.');
      return;
    }
    setSaving(true);
    try {
      const parsed = parseProposalMeta(rejectTarget.notes, rejectTarget);
      const updated = await decideProposalApproval({
        proposal: rejectTarget,
        decision: 'reject',
        siteNote: parsed.siteNote,
        meta: parsed.meta,
        approverName: user?.displayName || 'Manager',
        approverId: user?.employeeId || user?.id,
        reason: rejectReason.trim(),
      });
      if (activeProposal?.id === updated.id) {
        setActiveProposal(updated);
      }
      setRejectTarget(null);
      setRejectReason('');
      await invalidateAll();
      Alert.alert('Proposal rejected', 'Owner has been notified to revise.');
    } catch (err) {
      Alert.alert('Rejection failed', formatProposalApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleExportDoc(format: 'pdf' | 'docx' | 'xlsx' | 'zip', overrideProp?: ServerProposal) {
    const prop = overrideProp || activeProposal;
    const status = prop ? parseProposalMeta(prop.notes, prop, prop.id === activeProposal?.id ? activeNotesTrail : []).status : 'draft';
    const gate = canSendProposalToCustomer(status);

    if (!gate.allowed) {
      Alert.alert(
        'Manager approval required',
        gate.reason || 'An unapproved proposal cannot be downloaded for customer delivery or sent. Please get Manager approval first.',
      );
      return;
    }

    setExportingFmt(format);
    try {
      const target = overrideProp || (await saveOrUpdateProposal());
      const ref = parseProposalMeta(target.notes, target).meta.ref || effectiveRefCode || target.code || undefined;
      await generateAndDownloadProposalDocument({
        proposalId: target.id,
        format,
        companyName: target.companyName,
        refCode: ref,
      });
    } catch (err) {
      Alert.alert(`Unable to export ${format.toUpperCase()}`, formatProposalApiError(err));
    } finally {
      setExportingFmt(null);
    }
  }

  function handleOpenSendModal() {
    if (!sendGate.allowed || !activeProposal) {
      Alert.alert(
        'Cannot send unapproved proposal',
        sendGate.reason || 'Submit for Manager approval first. Unapproved proposals cannot be sent to customers.',
      );
      return;
    }
    const matchedLead = (lookups?.leads || []).find(l => l.id === activeLeadId);
    setSendEmail(matchedLead?.email || '');
    setSendPhone(matchedLead?.phone || '');
    setSendModalOpen(true);
  }

  async function handleSendChannel(channel: 'whatsapp' | 'email') {
    if (!activeProposal) return;
    const ref = effectiveRefCode || activeProposal.code || activeProposal.id;
    const savingTxt = avgSavingMo > 0 ? `Est. monthly savings: ₹${inr(Math.round(avgSavingMo))}/month (${dispCylinders} × 425kg manifold, ${dispVaporisers} vaporiser). ` : '';
    const msg = `Dear ${inp.attention || activeProposal.companyName},\n\nPlease find enclosed Clear Energy's LPG conversion proposal (${ref}) for ${activeProposal.companyName}.\n${savingTxt}\nRegards,\nClear Energy Team`;

    try {
      if (channel === 'whatsapp') {
        if (!sendPhone.trim()) {
          Alert.alert('Phone required', 'Enter customer WhatsApp number.');
          return;
        }
        await openExternalWhatsApp(sendPhone.trim(), msg);
      } else {
        if (!sendEmail.trim()) {
          Alert.alert('Email required', 'Enter customer email address.');
          return;
        }
        const url = `mailto:${encodeURIComponent(sendEmail.trim())}?subject=${encodeURIComponent(`Clear Energy Proposal ${ref} - ${activeProposal.companyName}`)}&body=${encodeURIComponent(msg)}`;
        await Linking.openURL(url);
      }
      const updated = await recordProposalSentToCustomer({
        proposal: activeProposal,
        siteNote: activeParsed.siteNote,
        meta: activeParsed.meta,
        recipient: channel === 'whatsapp' ? sendPhone.trim() : sendEmail.trim(),
      });
      setActiveProposal(updated);
      setSendModalOpen(false);
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to send', formatProposalApiError(err));
    }
  }

  const filteredSaved = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    return savedProposals.filter(p => {
      const parsed = parseProposalMeta(p.notes, p);
      if (savedFilter !== 'all' && parsed.status !== savedFilter) return false;
      if (q && !`${p.companyName} ${parsed.meta.ref || ''} ${p.code || ''} ${p.model || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [savedProposals, savedFilter, savedSearch]);

  const pendingApprovalCount = useMemo(
    () => savedProposals.filter(p => parseProposalMeta(p.notes, p).status === 'pending_approval').length,
    [savedProposals],
  );

  const curStatusBadge = approvalPill(effectiveApprovalStatus);

  return (
    <View style={styles.root}>
      <V101Header
        title={
          view === 'saved'
            ? 'Saved proposals'
            : view === 'prices'
              ? 'Monthly prices'
              : inp.company || 'Proposal builder'
        }
        showBack
        onBack={() => {
          if (view !== 'form') {
            setView('form');
            return;
          }
          if (step > 0) {
            setStep(s => s - 1);
            return;
          }
          router.back();
        }}
        showBell={false}
        showMore
        onMore={() => setMenuOpen(true)}
      />

      {view === 'saved' ? (
        <View style={{ flex: 1 }}>
          <View style={styles.savedFilterBar}>
            <Text style={[styles.pSub, { marginBottom: 8 }]}>
              Drafted from leads using active Price Basis · Manager or Admin approval is required before sending to customers.
            </Text>
            <View style={{ marginBottom: 8 }}>
              <SearchBar value={savedSearch} onChangeText={setSavedSearch} placeholder="Search company or proposal ref…" />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <FilterChip label={`All (${savedProposals.length})`} active={savedFilter === 'all'} onPress={() => setSavedFilter('all')} />
              <FilterChip label={`Pending approval (${pendingApprovalCount})`} active={savedFilter === 'pending_approval'} onPress={() => setSavedFilter('pending_approval')} />
              <FilterChip label="Approved" active={savedFilter === 'approved'} onPress={() => setSavedFilter('approved')} />
              <FilterChip label="Draft" active={savedFilter === 'draft'} onPress={() => setSavedFilter('draft')} />
              <FilterChip label="Rejected" active={savedFilter === 'rejected'} onPress={() => setSavedFilter('rejected')} />
            </ScrollView>
          </View>
          <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={async () => {
                  setRefreshing(true);
                  await invalidateAll();
                  setRefreshing(false);
                }}
                tintColor={Colors.primary}
              />
            }
          >
            {savedQ.isLoading ? (
              <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 32 }} />
            ) : filteredSaved.length === 0 ? (
              <V101Card>
                <Text style={styles.cardBold}>No proposals in this view</Text>
                <Text style={styles.pSub}>Create a proposal from a Lead or start a new draft.</Text>
                <PrimaryButton small label="New proposal" onPress={() => setView('form')} style={{ marginTop: 10 }} />
              </V101Card>
            ) : (
              filteredSaved.map(p => {
                const parsed = parseProposalMeta(p.notes, p);
                const pill = approvalPill(parsed.status);
                const ref = parsed.meta.ref || p.code || p.id.slice(0, 10);
                const sav = p.calculation?.savingsComparison?.avg;
                return (
                  <V101Card key={p.id}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.mono}>{ref}</Text>
                      <TagPill label={pill.label} tone={pill.tone} />
                    </View>
                    <Text style={[styles.cardBold, { marginTop: 4 }]}>{p.companyName}</Text>
                    <Text style={styles.pSub}>
                      {p.model === 'epc' ? 'EPC' : 'Zero capex'} · v{p.version}
                      {parsed.meta.approvedBy ? ` · Approved by ${parsed.meta.approvedBy}` : ''}
                      {parsed.meta.sentAt ? ` · Sent ${parsed.meta.sentAt.slice(0, 10)}` : ''}
                    </Text>
                    {sav != null ? (
                      <Text style={styles.savingLine}>Est. saving ₹{(sav / 1e5).toFixed(2)} L / month</Text>
                    ) : null}
                    {parsed.meta.rejectionReason ? (
                      <Text style={[styles.pSub, { color: Colors.red, marginTop: 4 }]}>
                        Rejected: {parsed.meta.rejectionReason}
                      </Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <PrimaryButton
                        small
                        label="Open"
                        onPress={() => {
                          applyServerProposalToForm(p);
                          setView('form');
                          setStep(5);
                        }}
                        style={{ flex: 1 }}
                      />
                      {canApprove && parsed.status === 'pending_approval' ? (
                        <>
                          <PrimaryButton
                            small
                            label="Approve"
                            onPress={() => void handleApproveProposal(p)}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="danger"
                            label="Reject"
                            onPress={() => {
                              setRejectReason('');
                              setRejectTarget(p);
                            }}
                          />
                        </>
                      ) : null}
                      {parsed.status === 'approved' ? (
                        <PrimaryButton
                          small
                          variant="outline"
                          label={exportingFmt === 'pdf' ? 'PDF…' : 'PDF'}
                          onPress={() => void handleExportDoc('pdf', p)}
                        />
                      ) : null}
                      <PrimaryButton
                        small
                        variant="ghost"
                        label="Versions"
                        onPress={() => setVersionsForId(p.id)}
                      />
                      <PrimaryButton
                        small
                        variant="ghost"
                        label="Delete"
                        onPress={() =>
                          Alert.alert('Delete proposal?', `Move ${ref} to trash?`, [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Delete',
                              style: 'destructive',
                              onPress: async () => {
                                try {
                                  await deleteProposal(p.id, p.version);
                                  await invalidateAll();
                                } catch (err) {
                                  Alert.alert('Delete failed', formatProposalApiError(err));
                                }
                              },
                            },
                          ])
                        }
                      />
                    </View>
                  </V101Card>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : view === 'prices' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hpclHdr}>
            <Image source={V101Images.hpclLogo} style={{ width: 52, height: 28 }} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardBold}>HPCL notified monthly prices</Text>
              <Text style={styles.pSub}>{`Live backend price bases · ${mergedPrices.length} period(s)`}</Text>
            </View>
          </View>
          {mergedPrices.map(row => (
            <V101Card key={row.month} style={{ paddingVertical: 10 }}>
              <Text style={styles.cardBold}>{row.month}</Text>
              <View style={styles.priceGrid}>
                <Text style={styles.priceCell}>FO ₹{row.FO ?? '—'}</Text>
                <Text style={styles.priceCell}>LDO ₹{row.LDO ?? '—'}</Text>
                <Text style={styles.priceCell}>HSD ₹{row.HSD ?? '—'}</Text>
                <Text style={styles.priceCell}>LPG ₹{row.LPG ?? '—'}/kg</Text>
              </View>
            </V101Card>
          ))}
        </ScrollView>
      ) : (
        <>
          {/* Progress step segments */}
          <View style={styles.progWrap}>
            <View style={styles.progBarRow}>
              {STEPS.map((s, idx) => (
                <Pressable
                  key={s.key}
                  style={[styles.progSeg, idx < step && styles.progDone, idx === step && styles.progCur]}
                  onPress={() => setStep(idx)}
                />
              ))}
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ color: Colors.textMuted, fontSize: 11.5, fontFamily: FontFamily.semibold, letterSpacing: 0.8 }}>
                {`STEP ${step + 1} OF 6 · ${STEPS[step].short.toUpperCase()}`}
              </Text>
              <TagPill label={curStatusBadge.label} tone={curStatusBadge.tone} />
            </View>
            <SerifDisplay prefix={STEPS[step].prefix} emphasis={STEPS[step].em} size={28} emColor={Colors.goldPb} />

            {/* STEP 0: Customer */}
            {step === 0 ? (
              <View style={styles.form}>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  <PrimaryButton
                    small
                    variant="outline"
                    icon="users"
                    label={activeLeadId ? 'Change linked Lead' : 'Fill from a Lead…'}
                    onPress={() => setLeadPickerOpen(true)}
                    style={{ flex: 1 }}
                  />
                  {effectiveRefCode ? <TagPill label={effectiveRefCode} tone="blue" /> : null}
                </View>

                <Text style={styles.lbl}>Company name *</Text>
                <TextInput
                  style={styles.input}
                  value={inp.company}
                  onChangeText={company => {
                    const nextShort = deriveShortName(company);
                    setInp(old => ({
                      ...old,
                      company,
                      shortName: old.shortName && old.shortName !== deriveShortName(old.company) ? old.shortName : nextShort,
                      ref: old.ref || (company.trim() ? generateProposalRefCode(nextShort, new Date().getFullYear(), existingRefs) : ''),
                    }));
                  }}
                  placeholder="e.g. KNR Constructions Limited"
                />
                <Text style={styles.lbl}>Short name used in document</Text>
                <TextInput style={styles.input} value={inp.shortName} onChangeText={v => updateInp('shortName', v)} placeholder="e.g. KNR" />
                <Text style={styles.lbl}>Kind attention (name, designation)</Text>
                <TextInput style={styles.input} value={inp.attention} onChangeText={v => updateInp('attention', v)} placeholder="Name, designation" />
                <Text style={styles.lbl}>Address</Text>
                <TextInput style={[styles.input, { minHeight: 80 }]} multiline numberOfLines={3} value={inp.address} onChangeText={v => updateInp('address', v)} />
                <Text style={styles.lbl}>Customer logo (optional)</Text>
                <ProposalBrand logo={inp.customerLogo} onChange={logo => updateInp('customerLogo', logo)} />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Reference number (optional)</Text>
                    <TextInput
                      style={styles.input}
                      value={inp.ref}
                      onChangeText={v => updateInp('ref', v)}
                      placeholder="Auto-assigned on save"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Date on cover</Text>
                    <TextInput style={styles.input} value={inp.date} onChangeText={v => updateInp('date', v)} placeholder="YYYY-MM-DD" />
                  </View>
                </View>
              </View>
            ) : null}

            {/* STEP 1: Plant */}
            {step === 1 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Industry (plant type)</Text>
                <Pressable style={styles.selectBox} onPress={() => setIndSheet(true)}>
                  <Text style={styles.selectTxt}>
                    {(lookups?.leadOptions?.['plant-types'] || lookups?.leadOptions?.plantTypes || []).find(
                      p => p.id === selectedPlantTypeId,
                    )?.name ||
                      PROPOSAL_INDUSTRIES[inp.industry]?.label ||
                      inp.industry}
                  </Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>
                <Text style={styles.pSub}>Sets the wording of the proposal.</Text>
                <Text style={styles.lbl}>Plant type (optional)</Text>
                <TextInput
                  style={styles.input}
                  value={inp.plantType || ''}
                  onChangeText={v => updateInp('plantType', v)}
                  placeholder="e.g. Batch Mix"
                />
                <Text style={styles.secHdr}>Equipment being converted</Text>
                {inp.items.map((it, idx) => {
                  const eqLabel =
                    (lookups?.leadOptions?.['equipment-types'] || lookups?.leadOptions?.equipmentTypes || []).find(
                      e => e.id === it.eq || e.code === it.eq,
                    )?.name ||
                    PROPOSAL_EQUIPMENT[it.eq]?.label ||
                    it.eq;
                  return (
                    <V101Card key={idx}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                        <Text style={styles.cardBold}>Equipment {idx + 1}</Text>
                        <Pressable onPress={() => updateInp('items', inp.items.filter((_, j) => j !== idx))}>
                          <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                        </Pressable>
                      </View>
                      <Pressable style={styles.selectBox} onPress={() => setEqSheetIdx(idx)}>
                        <Text style={styles.selectTxt}>{eqLabel}</Text>
                        <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                      </Pressable>
                      <View style={styles.row2}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.lbl}>Qty</Text>
                          <TextInput
                            style={styles.input}
                            keyboardType="numeric"
                            value={String(it.qty)}
                            onChangeText={v => {
                              const next = [...inp.items];
                              next[idx] = { ...it, qty: v };
                              updateInp('items', next);
                            }}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.lbl}>Capacity ({it.unit || 'TPH'})</Text>
                          <TextInput
                            style={styles.input}
                            keyboardType="numeric"
                            value={String(it.cap)}
                            onChangeText={v => {
                              const next = [...inp.items];
                              next[idx] = { ...it, cap: v };
                              updateInp('items', next);
                            }}
                          />
                        </View>
                      </View>
                      <Text style={styles.lbl}>Make (optional)</Text>
                      <TextInput
                        style={styles.input}
                        value={String(it.make || '')}
                        placeholder="e.g. Ammann / Apollo"
                        onChangeText={v => {
                          const next = [...inp.items];
                          next[idx] = { ...it, make: v };
                          updateInp('items', next);
                        }}
                      />
                    </V101Card>
                  );
                })}
                <PrimaryButton
                  label="+ Add equipment"
                  variant="outline"
                  small
                  onPress={() => updateInp('items', [...inp.items, { eq: 'other', qty: 1, cap: '', unit: 'TPH' }])}
                />
                {inp.industry === 'asphalt' && inp.model === 'teaas' ? (
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLbl}>Plant moves between project sites (adds relocation clause)</Text>
                    <Switch value={inp.mobile} onValueChange={v => updateInp('mobile', v)} trackColor={{ true: Colors.primary }} />
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* STEP 2: Fuel */}
            {step === 2 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Fuel the plant runs on today *</Text>
                <View style={styles.fuelGrid2x2}>
                  {FUELS.map(f => {
                    const on = inp.fuel === f.k;
                    return (
                      <Pressable
                        key={f.k}
                        style={[styles.fuelGridCard, on && styles.choiceBoxOn]}
                        onPress={() => {
                          updateInp('fuel', f.k);
                          const matched = (lookups?.leadOptions?.fuels || []).find(lf => resolveFuelCodeFromOption(lf) === f.k);
                          if (matched) setSelectedFuelId(matched.id);
                        }}
                      >
                        <Text style={[styles.choiceTitle, on && { color: Colors.primary }]}>{f.label}</Text>
                        <Text style={[styles.fuelGridSub, on && { color: Colors.primary }]}>{f.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.lbl}>Price basis period</Text>
                <Pressable style={styles.selectBox} onPress={() => setPbPickerOpen(true)}>
                  <Text style={styles.selectTxt}>
                    {selectedPriceBasisId
                      ? (() => {
                          const pb = lookups?.priceBases?.find(p => p.id === selectedPriceBasisId);
                          return pb ? `${pb.priceMonth} · ₹${pb.lpgPricePerKg}/kg` : selectedPriceBasisId;
                        })()
                      : 'Latest effective price basis'}
                  </Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>

                <Text style={styles.lbl}>Operating hours / day *</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.hours)} onChangeText={v => updateInp('hours', v)} />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Daily use (L) *</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.dailyL)} onChangeText={v => updateInp('dailyL', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Monthly use (L) *</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.monthlyL)} onChangeText={v => updateInp('monthlyL', v)} />
                  </View>
                </View>
                <Pressable
                  style={{ marginTop: 6 }}
                  onPress={() => {
                    const d = safeNum(inp.dailyL);
                    if (d > 0) updateInp('monthlyL', String(Math.round(d * 26)));
                  }}
                >
                  <Text style={styles.linkTxt}>Fill monthly use with 26 days × daily</Text>
                </Pressable>

                <V101Card highlight style={{ marginTop: 12 }}>
                  <Text style={styles.derivedTxt}>
                    {serverCalc?.sizing?.kgph
                      ? `${Math.round(serverCalc.sizing.dailyLph || 0)} L/hr · ${Math.round(serverCalc.sizing.kgph)} kg LPG/hr (server)`
                      : derivedLph > 0
                        ? `${derivedLph.toFixed(0)} L/hr · ${(derivedLph * derivedFactor).toFixed(0)} kg LPG/hr draw`
                        : 'Enter fuel, hours, and daily use to see LPG draw'}
                  </Text>
                </V101Card>

                <Text style={styles.lbl}>Customer's own fuel price ₹/L (optional)</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.customerPrice || '')} onChangeText={v => updateInp('customerPrice', v)} placeholder="e.g. 58" />
              </View>
            ) : null}

            {/* STEP 3: Commercial */}
            {step === 3 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Commercial model</Text>
                <View style={{ gap: 8, marginTop: 4 }}>
                  {[
                    { k: 'teaas' as const, title: 'Zero capex', sub: 'Clear Energy funds the system · 7-year LPG offtake' },
                    { k: 'epc' as const, title: 'Customer pays (EPC)', sub: 'Project price with payback' },
                  ].map(m => {
                    const on = inp.model === m.k;
                    return (
                      <Pressable key={m.k} style={[styles.choiceBox, on && styles.choiceBoxOn]} onPress={() => updateInp('model', m.k)}>
                        <Text style={[styles.choiceTitle, on && { color: Colors.primary }]}>{m.title}</Text>
                        <Text style={styles.choiceSub}>{m.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Installation days</Text>
                    <TextInput style={styles.input} keyboardType="numeric" value={String(inp.installDays)} onChangeText={v => updateInp('installDays', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>LPG discount ₹/kg</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.discount)} onChangeText={v => updateInp('discount', v)} />
                  </View>
                </View>
                {inp.model === 'epc' ? (
                  <>
                    <Text style={styles.lbl}>Payment terms</Text>
                    <TextInput style={styles.input} value={inp.payTerms} onChangeText={v => updateInp('payTerms', v)} />
                  </>
                ) : null}
                <Text style={styles.lbl}>Site note for introduction</Text>
                <TextInput style={[styles.input, { minHeight: 72 }]} multiline value={inp.siteNote} onChangeText={v => updateInp('siteNote', v)} placeholder="Site notes or soot/pressure issues…" />
              </View>
            ) : null}

            {/* STEP 4: Gas bank & Cost */}
            {step === 4 ? (
              <View style={styles.form}>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Cylinders (425 kg)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder={String(dispCylinders)} value={String(inp.cylinders || '')} onChangeText={v => updateInp('cylinders', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Vaporisers (250 kg/hr)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder={String(dispVaporisers)} value={String(inp.vaporisers || '')} onChangeText={v => updateInp('vaporisers', v)} />
                  </View>
                </View>
                <Text style={styles.pSub}>
                  Blank uses the standard kit: {dispCylinders} cylinders and {dispVaporisers} vaporisers (must be even for paired manifolds).
                </Text>
                <Text style={styles.lbl}>Gas bank area (optional)</Text>
                <TextInput style={styles.input} value={inp.area} onChangeText={v => updateInp('area', v)} placeholder="25 m × 6 m" />

                <Text style={styles.lbl}>Burner description for the scope (optional)</Text>
                <TextInput
                  style={[styles.input, { minHeight: 74, textAlignVertical: 'top' }]}
                  multiline
                  value={inp.burnerText || ''}
                  onChangeText={v => updateInp('burnerText', v)}
                  placeholder="Optional custom burner scope (blank uses the standard forced-draft kit)"
                />

                <Text style={styles.secHdr}>Cost list (Section 7 of the proposal)</Text>
                <V101Card style={{ marginTop: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardBold}>₹{(boqTotalRs / 1e5).toFixed(2)} lakh</Text>
                      <Text style={styles.pSub}>{localRes.boq.rows.length} BOQ lines · incl. GST</Text>
                    </View>
                    <PrimaryButton small variant="outline" label="+ From Master" onPress={() => setItemPickerOpen(true)} />
                    <PrimaryButton small variant="outline" label={editBoq ? 'Done' : 'Edit'} onPress={() => setEditBoq(v => !v)} />
                  </View>

                  {editBoq ? (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      {(inp.boq || defaultProposalBoq()).map((b, bi) => (
                        <View key={bi} style={styles.boqItem}>
                          <Text style={styles.boqName} numberOfLines={2}>{b.item}</Text>
                          <View style={styles.row2}>
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              value={b.qty}
                              onChangeText={v => {
                                const next = [...(inp.boq || defaultProposalBoq())];
                                next[bi] = { ...b, qty: v };
                                updateInp('boq', next);
                              }}
                            />
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              keyboardType="numeric"
                              value={String(b.amount)}
                              onChangeText={v => {
                                const next = [...(inp.boq || defaultProposalBoq())];
                                next[bi] = { ...b, amount: safeNum(v) };
                                updateInp('boq', next);
                              }}
                            />
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </V101Card>
              </View>
            ) : null}

            {/* STEP 5: Review, Manager Approval & Clear Energy PDF Download */}
            {step === 5 ? (
              <View style={styles.form}>
                {calcLoading ? (
                  <V101Card>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <ActivityIndicator size="small" color={Colors.primary} />
                      <Text style={styles.pSub}>Calculating savings using live server price basis…</Text>
                    </View>
                  </V101Card>
                ) : calcError ? (
                  <V101Card accentLeft={Colors.red}>
                    <Text style={styles.cardBold}>Server calculation notice</Text>
                    <Text style={{ color: Colors.red, marginTop: 4 }}>{calcError}</Text>
                  </V101Card>
                ) : null}

                <V101Card accentLeft={effectiveApprovalStatus === 'approved' ? Colors.primary : effectiveApprovalStatus === 'rejected' ? Colors.red : Colors.goldPb}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.mono}>{effectiveRefCode || 'Ref assigned on save'}</Text>
                    <TagPill label={curStatusBadge.label} tone={curStatusBadge.tone} />
                  </View>
                  <Text style={[styles.pSub, { marginTop: 6 }]}>
                    {effectiveApprovalStatus === 'approved'
                      ? `Approved${activeParsed.meta.approvedBy ? ` by ${activeParsed.meta.approvedBy}` : ''}. Download the official Clear Energy PDF below or send to customer.`
                      : effectiveApprovalStatus === 'pending_approval'
                        ? 'Awaiting Manager approval. Unapproved proposals cannot be sent or released as final client PDF.'
                        : effectiveApprovalStatus === 'rejected'
                          ? `Rejected: ${activeParsed.meta.rejectionReason || 'Revision needed'}`
                          : 'Save and submit for Manager approval before downloading official client PDF or sending to customer.'}
                  </Text>
                </V101Card>

                <View style={styles.kpiRow2}>
                  <V101Card highlight style={{ flex: 1, marginBottom: 0 }}>
                    <Text style={styles.kpiNum}>₹{(avgSavingMo / 1e5).toFixed(2)} L</Text>
                    <Text style={styles.kpiSub}>saved / mo ({trendRows.length || 0}-mo avg)</Text>
                  </V101Card>
                  <V101Card highlight style={{ flex: 1, marginBottom: 0 }}>
                    <Text style={styles.kpiNum}>₹{(annualSavingYr / 1e7).toFixed(2)} Cr</Text>
                    <Text style={styles.kpiSub}>saved / year</Text>
                  </V101Card>
                </View>
                <View style={styles.kpiRow2}>
                  <V101Card style={{ flex: 1, marginBottom: 0 }}>
                    <Text style={styles.kpiNum}>{inr(co2YearT)} t</Text>
                    <Text style={styles.kpiSub}>CO₂ avoided / year</Text>
                  </V101Card>
                  <V101Card style={{ flex: 1, marginBottom: 0 }}>
                    <Text style={styles.kpiNum}>₹{(boqTotalRs / 1e5).toFixed(2)} L</Text>
                    <Text style={styles.kpiSub}>{inp.model === 'epc' ? 'EPC system cost' : 'Funded by Clear Energy'}</Text>
                  </V101Card>
                </View>
                <View style={styles.kpiRow2}>
                  <V101Card style={{ flex: 1, marginBottom: 0 }}>
                    <Text style={styles.kpiNum}>{lpgDrawKgHr > 0 ? `${inr(Math.round(lpgDrawKgHr))} kg/hr` : '—'}</Text>
                    <Text style={styles.kpiSub}>LPG DRAW</Text>
                  </V101Card>
                </View>

                {trendRows.length > 0 ? (
                  <V101Card>
                    <Text style={styles.cardBold}>
                      Monthly saving trend ({trendRows[0]?.month} → {trendRows[trendRows.length - 1]?.month})
                    </Text>
                    <View style={{ height: 94, marginTop: 8 }}>
                      <Svg viewBox="0 0 320 84" width="100%" height="100%">
                        <Line x1="0" x2="320" y1="68" y2="68" stroke={Colors.borderWarm} strokeWidth="1" />
                        {(() => {
                          const max = Math.max(...trendRows.map(r => Math.abs(Number(r.saveMonth || 0))), 1);
                          const bw = 320 / Math.max(trendRows.length, 1);
                          return trendRows.map((r, idx) => {
                            const sm = Number(r.saveMonth || 0);
                            const h = Math.max(3, (Math.abs(sm) / max) * 58);
                            const y = sm >= 0 ? 68 - h : 68;
                            return (
                              <Rect
                                key={r.month || idx}
                                x={idx * bw + 1.5}
                                y={y}
                                width={Math.max(2, bw - 3)}
                                height={h}
                                rx="1.5"
                                fill={sm >= 0 ? Colors.primary : Colors.terracotta}
                              />
                            );
                          });
                        })()}
                        <SvgText x="0" y="81" fontSize="9" fill={Colors.textMuted}>{trendRows[0]?.month || ''}</SvgText>
                        <SvgText x="320" y="81" fontSize="9" fill={Colors.textMuted} textAnchor="end">{trendRows[trendRows.length - 1]?.month || ''}</SvgText>
                      </Svg>
                    </View>
                  </V101Card>
                ) : null}

                {serverCalc?.warnings?.length ? (
                  <V101Card>
                    <Text style={styles.cardBold}>Engineering checks</Text>
                    {serverCalc.warnings.map((w, i) => (
                      <Text key={i} style={[styles.pSub, { color: Colors.terracotta, marginTop: 3 }]}>• {w}</Text>
                    ))}
                  </V101Card>
                ) : null}

                <Text style={styles.secHdr}>Proposal details</Text>
                <V101Card>
                  <ProposalBrand logo={inp.customerLogo} />
                  <KvRow label="Ref code" value={effectiveRefCode || '—'} mono />
                  <KvRow label="Customer" value={inp.company || '—'} />
                  <KvRow label="Kind attention" value={inp.attention || '—'} />
                  <KvRow
                    label="Equipment"
                    value={
                      inp.items
                        .map(it => {
                          const name =
                            (
                              lookups?.leadOptions?.['equipment-types'] ||
                              lookups?.leadOptions?.equipmentTypes ||
                              []
                            ).find(e => e.id === it.eq || e.code === it.eq)?.name ||
                            PROPOSAL_EQUIPMENT[it.eq]?.label ||
                            it.eq;
                          return [it.cap ? `${it.cap} ${it.unit || 'TPH'}` : '', it.make, name].filter(Boolean).join(' ');
                        })
                        .join(', ') || 'Process heating equipment'
                    }
                  />
                  <KvRow label="Fuel use" value={`${inr(safeNum(inp.dailyL))} L/day · ${inp.hours} h`} />
                  <KvRow label="Gas bank" value={`${dispCylinders} cylinders · ${dispVaporisers} vaporisers`} />
                  <KvRow
                    label="Prices"
                    value={
                      trendRows.length
                        ? `live server · ${trendRows[trendRows.length - 1]?.month || 'latest'}`
                        : 'latest price basis'
                    }
                    last
                  />
                </V101Card>

                {/* Workflow Action Buttons */}
                <View style={{ gap: 8, marginTop: 4 }}>
                  <View style={styles.row2}>
                    <PrimaryButton
                      variant="outline"
                      label={saving ? 'Saving…' : activeProposal ? 'Save changes' : 'Save draft'}
                      disabled={saving}
                      onPress={handleSaveDraft}
                      style={{ flex: 1 }}
                    />
                    {!canApprove || effectiveApprovalStatus === 'draft' || effectiveApprovalStatus === 'rejected' ? (
                      <PrimaryButton
                        label={effectiveApprovalStatus === 'pending_approval' ? 'Re-notify Mgr' : 'Submit for approval'}
                        disabled={saving}
                        onPress={handleSubmitApproval}
                        style={{ flex: 1.3 }}
                      />
                    ) : null}
                  </View>

                  {canApprove && effectiveApprovalStatus !== 'approved' ? (
                    <View style={styles.row2}>
                      <PrimaryButton
                        label="Approve proposal"
                        icon="check"
                        disabled={saving}
                        onPress={() => void handleApproveProposal()}
                        style={{ flex: 1.3 }}
                      />
                      <PrimaryButton
                        variant="danger"
                        label="Reject"
                        disabled={saving || !activeProposal}
                        onPress={() => {
                          if (!activeProposal) {
                            Alert.alert('Save first', 'Save the proposal before rejecting.');
                            return;
                          }
                          setRejectReason('');
                          setRejectTarget(activeProposal);
                        }}
                        style={{ flex: 1 }}
                      />
                    </View>
                  ) : null}

                  <View style={styles.row2}>
                    <PrimaryButton
                      variant={sendGate.allowed ? 'primary' : 'outline'}
                      icon={sendGate.allowed ? 'download' : 'lock'}
                      label={exportingFmt === 'pdf' ? 'Generating PDF…' : sendGate.allowed ? 'Download Client PDF' : 'PDF (Approval req)'}
                      disabled={exportingFmt !== null}
                      onPress={() => void handleExportDoc('pdf')}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      variant={sendGate.allowed ? 'outline' : 'ghost'}
                      icon={sendGate.allowed ? 'send' : 'lock'}
                      label={sendGate.allowed ? 'Send to Customer' : 'Send locked'}
                      onPress={handleOpenSendModal}
                      style={{ flex: 1 }}
                    />
                  </View>

                  <View style={styles.row2}>
                    <PrimaryButton
                      small
                      variant="outline"
                      label={exportingFmt === 'docx' ? 'Word…' : 'Word (.docx)'}
                      disabled={exportingFmt !== null}
                      onPress={() => void handleExportDoc('docx')}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="outline"
                      label={exportingFmt === 'xlsx' ? 'Excel…' : 'Excel (.xlsx)'}
                      disabled={exportingFmt !== null}
                      onPress={() => void handleExportDoc('xlsx')}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="outline"
                      label={exportingFmt === 'zip' ? 'ZIP…' : 'Bundle (.zip)'}
                      disabled={exportingFmt !== null}
                      onPress={() => void handleExportDoc('zip')}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>

                <SitePhotos />
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.liveLine}>
            <Text style={styles.liveLabel}>
              {avgSavingMo ? `Saving / month · ${trendRows.length || 0}-mo avg` : 'Enter consumption to calculate savings'}
            </Text>
            {avgSavingMo ? (
              <Text style={[styles.liveVal, avgSavingMo < 0 && { color: Colors.red }]}>
                ₹{(avgSavingMo / 1e5).toFixed(2)} lakh
              </Text>
            ) : null}
          </View>
          <View style={styles.footer}>
            <PrimaryButton
              label={step === 0 ? 'Close' : 'Back'}
              variant="outline"
              onPress={() => (step === 0 ? router.back() : setStep(s => s - 1))}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={step === 5 ? (saving ? 'Saving…' : 'Save proposal') : `Next · ${STEPS[step + 1].short}`}
              disabled={saving}
              onPress={() => {
                if (step === 5) {
                  void handleSaveDraft();
                  return;
                }
                const stepErr = validateProposalStepInput(step, inp);
                if (stepErr) {
                  Alert.alert('Check required fields', stepErr);
                  return;
                }
                setStep(s => s + 1);
              }}
              style={{ flex: 1.5 }}
            />
          </View>
        </>
      )}

      {/* Proposal Options Sheet */}
      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Proposal menu</Text>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setSavedFilter('all'); setView('saved'); }}>
            <Text style={styles.mRowTxt}>Saved proposals ({savedProposals.length})</Text>
          </Pressable>
          {pendingApprovalCount > 0 ? (
            <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setSavedFilter('pending_approval'); setView('saved'); }}>
              <Text style={[styles.mRowTxt, { color: Colors.primary }]}>Pending Manager approvals ({pendingApprovalCount})</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setLeadPickerOpen(true); }}>
            <Text style={styles.mRowTxt}>Load from a Lead…</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('prices'); }}>
            <Text style={styles.mRowTxt}>HPCL monthly prices ({mergedPrices.length} months)</Text>
          </Pressable>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMenuOpen(false);
              setActiveProposal(null);
              setActiveLeadId(null);
              setServerCalc(null);
              setInp(previous => ({
                ...previous,
                company: '',
                shortName: '',
                address: '',
                attention: '',
                customerLogo: null,
                ref: '',
                date: new Date().toLocaleDateString('sv-SE'),
                dailyL: '',
                monthlyL: '',
                hours: 10,
                customerPrice: '',
                siteNote: '',
                items: [{ eq: 'other', qty: 1, cap: '', unit: 'TPH' }],
                boq: defaultProposalBoq(45),
              }));
              setView('form');
              setStep(0);
            }}
          >
            <Text style={styles.mRowTxt}>Start blank</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => setMenuOpen(false)}>
            <Text style={styles.mRowTxt}>Close menu</Text>
          </Pressable>
        </View>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal visible={Boolean(rejectTarget)} transparent animationType="slide" onRequestClose={() => setRejectTarget(null)}>
        <Pressable style={styles.backdrop} onPress={() => setRejectTarget(null)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Reject proposal · {rejectTarget?.companyName}</Text>
          <Text style={styles.lbl}>Rejection reason *</Text>
          <TextInput
            style={[styles.input, { minHeight: 72 }]}
            multiline
            value={rejectReason}
            onChangeText={setRejectReason}
            placeholder="Reason e.g. Revise LPG discount or verify cylinder manifold count"
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <PrimaryButton variant="outline" label="Cancel" onPress={() => setRejectTarget(null)} style={{ flex: 1 }} />
            <PrimaryButton variant="danger" label="Reject proposal" onPress={() => void handleRejectConfirm()} style={{ flex: 1 }} />
          </View>
        </View>
      </Modal>

      {/* Send Approved Proposal to Customer Modal */}
      <Modal visible={sendModalOpen} transparent animationType="slide" onRequestClose={() => setSendModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSendModalOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Send approved proposal · {effectiveRefCode}</Text>
          <Text style={styles.pSub}>Download the Client PDF first to attach, then share via Email or WhatsApp.</Text>
          <Text style={styles.lbl}>Customer email</Text>
          <TextInput style={styles.input} keyboardType="email-address" value={sendEmail} onChangeText={setSendEmail} placeholder="customer@company.com" />
          <Text style={styles.lbl}>Customer WhatsApp</Text>
          <TextInput style={styles.input} keyboardType="phone-pad" value={sendPhone} onChangeText={setSendPhone} placeholder="+91 98..." />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <PrimaryButton variant="outline" label="Send Email" icon="mail" onPress={() => void handleSendChannel('email')} style={{ flex: 1 }} />
            <PrimaryButton label="Send WhatsApp" icon="message-circle" onPress={() => void handleSendChannel('whatsapp')} style={{ flex: 1 }} />
          </View>
        </View>
      </Modal>

      {/* Versions History Modal */}
      <Modal visible={Boolean(versionsForId)} transparent animationType="slide" onRequestClose={() => setVersionsForId(null)}>
        <Pressable style={styles.backdrop} onPress={() => setVersionsForId(null)} />
        <ScrollView style={[styles.sheet, { maxHeight: '75%' }]}>
          <Text style={styles.sheetTitle}>Saved proposal versions</Text>
          {versionsQ.isLoading ? (
            <ActivityIndicator color={Colors.primary} style={{ marginVertical: 18 }} />
          ) : (versionsQ.data?.data || []).length === 0 ? (
            <Text style={styles.pSub}>No version snapshots yet. Approving a proposal creates an immutable version snapshot.</Text>
          ) : (
            (versionsQ.data?.data || []).map(ver => (
              <View key={ver.id} style={styles.mRow}>
                <Text style={styles.cardBold}>{ver.changeNote || 'Snapshot'}</Text>
                <Text style={styles.pSub}>{String(ver.createdAt || '').slice(0, 16)}</Text>
              </View>
            ))
          )}
          <PrimaryButton label="Close" onPress={() => setVersionsForId(null)} style={{ marginTop: 12 }} />
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={leadPickerOpen}
        title="Prefill proposal from Lead"
        options={(lookups?.leads || []).map(l => ({
          value: l.id,
          label: l.companyName,
          sub: [l.code, l.city, l.contactName].filter(Boolean).join(' · ') || undefined,
        }))}
        selected={activeLeadId || ''}
        onSelect={lid => {
          const found = (lookups?.leads || []).find(l => l.id === lid);
          if (found) applyLeadToForm(found);
        }}
        onClose={() => setLeadPickerOpen(false)}
      />

      <PickerSheet
        visible={pbPickerOpen}
        title="Select price basis"
        options={[
          { value: '', label: 'Latest effective price basis' },
          ...(lookups?.priceBases || []).map(pb => ({
            value: pb.id,
            label: `${pb.priceMonth} · LPG ₹${pb.lpgPricePerKg}/kg`,
            sub: `Effective ${pb.effectiveFrom}`,
          })),
        ]}
        selected={selectedPriceBasisId}
        onSelect={setSelectedPriceBasisId}
        onClose={() => setPbPickerOpen(false)}
      />

      <PickerSheet
        visible={itemPickerOpen}
        title="Add BOQ item from Master"
        options={(lookups?.items || []).map(i => ({
          value: i.id,
          label: i.name,
          sub: i.purchaseCost ? `Cost ₹${inr(Number(i.purchaseCost), 2)}` : undefined,
        }))}
        selected=""
        onSelect={id => {
          const it = (lookups?.items || []).find(x => x.id === id);
          if (!it) return;
          const next = [
            ...(inp.boq || defaultProposalBoq()),
            {
              item: it.name,
              qty: '1',
              amount: Number(it.sellingPrice || it.purchaseCost || 0),
              gst: 18 as const,
            },
          ];
          updateInp('boq', next);
        }}
        onClose={() => setItemPickerOpen(false)}
      />

      <PickerSheet
        visible={indSheet}
        title="Industry / plant type"
        options={(
          (lookups?.leadOptions?.['plant-types'] || lookups?.leadOptions?.plantTypes || []).length
            ? (lookups?.leadOptions?.['plant-types'] || lookups?.leadOptions?.plantTypes || []).map(pt => ({
                value: pt.id,
                label: pt.name || pt.code || pt.id,
              }))
            : Object.entries(PROPOSAL_INDUSTRIES).map(([k, v]) => ({ value: k, label: v.label }))
        )}
        selected={selectedPlantTypeId || inp.industry}
        onSelect={v => {
          const pt = (lookups?.leadOptions?.['plant-types'] || lookups?.leadOptions?.plantTypes || []).find(
            p => p.id === v,
          );
          if (pt) {
            setSelectedPlantTypeId(pt.id);
            updateInp('industry', resolveIndustryKeyFromPlant(pt.name));
          } else {
            updateInp('industry', v);
          }
        }}
        onClose={() => setIndSheet(false)}
      />

      <PickerSheet
        visible={eqSheetIdx !== null}
        title="Equipment being converted"
        options={
          (lookups?.leadOptions?.['equipment-types'] || lookups?.leadOptions?.equipmentTypes || []).length
            ? (lookups?.leadOptions?.['equipment-types'] || lookups?.leadOptions?.equipmentTypes || []).map(e => ({
                value: e.id,
                label: e.name || e.code || e.id,
              }))
            : Object.entries(PROPOSAL_EQUIPMENT).map(([k, v]) => ({ value: k, label: v.label, group: v.g }))
        }
        selected={eqSheetIdx !== null ? inp.items[eqSheetIdx]?.eq || '' : ''}
        onSelect={v => {
          if (eqSheetIdx === null) return;
          const next = [...inp.items];
          const matched = (
            lookups?.leadOptions?.['equipment-types'] ||
            lookups?.leadOptions?.equipmentTypes ||
            []
          ).find(e => e.id === v);
          next[eqSheetIdx] = {
            ...next[eqSheetIdx],
            eq: v,
            unit: matched ? next[eqSheetIdx].unit || 'TPH' : PROPOSAL_EQUIPMENT[v]?.unit || 'TPH',
          };
          updateInp('items', next);
        }}
        onClose={() => setEqSheetIdx(null)}
      />
    </View>
  );
}

// ─── Preview Proposal Screen (`__DEV__ && isPreview`) ────────────────────────

function PreviewProposalScreen() {
  const { leadId } = useLocalSearchParams<{ leadId?: string }>();
  const user = useAuthStore(s => s.user);
  const { leads, proposalPrices, savedProposals, saveProposalRecord, deleteProposalRecord } = useV101Store();
  const linkedLead = leads.find(l => l.id === leadId);

  const livePricesQuery = useQuery({
    queryKey: ['proposal-price-bases-preview', user?.id],
    queryFn: async ({ signal }) => {
      const [bases, opts] = await Promise.all([
        listPriceBases({}, signal),
        getLeadOptions(signal).catch(() => ({ data: { fuels: [] } })),
      ]);
      return priceBasesToProposalRows(bases, opts?.data?.fuels || []);
    },
    enabled: false,
  });

  const mergedPrices = useMemo(() => {
    const serverRows = livePricesQuery.data || [];
    if (!serverRows.length) return proposalPrices;
    const byMonth = new Map(proposalPrices.map(r => [r.month, r]));
    for (const r of serverRows) {
      if ((r.LPG ?? 0) > 0) byMonth.set(r.month, r);
    }
    return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [proposalPrices, livePricesQuery.data]);

  const [step, setStep] = useState(0);
  const [view, setView] = useState<'form' | 'saved' | 'prices'>('form');
  const [menuOpen, setMenuOpen] = useState(false);
  const [indSheet, setIndSheet] = useState(false);
  const [eqSheetIdx, setEqSheetIdx] = useState<number | null>(null);
  const [editBoq, setEditBoq] = useState(false);

  const [inp, setInp] = useState<ProposalInputs>(() => ({
    company: linkedLead?.n || 'KNR Constructions Limited',
    customerLogo: linkedLead ? null : 'knr',
    shortName: linkedLead?.n?.split(' ').slice(0, 2).join(' ') || 'KNR',
    address: linkedLead ? `${linkedLead.city}, ${linkedLead.state}` : 'Plot No. 113 & 114, KNR House, Phase-1, Kavuri Hills, Hyderabad 500 033, Telangana',
    attention: linkedLead ? `${linkedLead.contact}${linkedLead.desig ? ', ' + linkedLead.desig : ''}` : 'Mr. A. Sridhar Reddy, DGM – Mechanical',
    industry: /dairy/i.test(linkedLead?.plant || '') ? 'dairy' : 'asphalt',
    plantType: 'Batch Mix',
    mobile: false,
    fuel: /FO/i.test(linkedLead?.fuel || '') ? 'FO' : /HSD/i.test(linkedLead?.fuel || '') ? 'HSD' : /tyre/i.test(linkedLead?.fuel || '') ? 'TYRE' : 'LDO',
    hours: 10,
    dailyL: 7000,
    monthlyL: 210000,
    customerPrice: '',
    discount: 12,
    installDays: 45,
    model: 'teaas',
    payTerms: '40% advance, 50% on delivery, 10% on commissioning',
    warranty: '12 months',
    validity: '30 days',
    cylinders: '',
    vaporisers: '',
    area: '25 m × 6 m',
    ref: 'CE/KNR/LPG/2026-02',
    date: new Date().toLocaleDateString('sv-SE'),
    siteNote: 'Proposed forced-draft flue-gas-recirculation burner resolves pressure differential and soot at firing point.',
    items: [{ eq: 'dryerdrum', qty: 1, cap: 160, unit: 'TPH', make: 'Ammann', lpd: '' }],
    boq: defaultProposalBoq(45),
  }));

  const res = useMemo(() => computeProposal(inp, mergedPrices), [inp, mergedPrices]);

  const updateInp = <K extends keyof ProposalInputs>(k: K, val: ProposalInputs[K]) =>
    setInp(cur => ({ ...cur, [k]: val }));

  const derivedLph = safeNum(inp.hours) > 0 && safeNum(inp.dailyL) > 0 ? safeNum(inp.dailyL) / safeNum(inp.hours) : 0;
  const derivedFactor = inp.fuel === 'LDO' ? 0.68 : inp.fuel === 'HSD' ? 0.65 : inp.fuel === 'TYRE' ? 0.5 : 0.6;
  const kitSuggestion = suggestProposalKit(inp, derivedLph * derivedFactor, safeNum(inp.dailyL) * derivedFactor);

  function loadKnrExample() {
    setInp({
      company: 'KNR Constructions Limited',
      customerLogo: 'knr',
      shortName: 'KNR',
      address: 'Plot No. 113 & 114, KNR House, Phase-1, Kavuri Hills, Hyderabad 500 033, Telangana',
      attention: 'Mr. A. Sridhar Reddy, DGM – Mechanical',
      industry: 'asphalt',
      plantType: 'Batch Mix',
      mobile: false,
      fuel: 'LDO',
      hours: 10,
      dailyL: 7000,
      monthlyL: 210000,
      discount: 12,
      installDays: 45,
      model: 'teaas',
      area: '25 m × 6 m',
      ref: 'CE/KNR/LPG/2026-02',
      date: new Date().toLocaleDateString('sv-SE'),
      items: [{ eq: 'dryerdrum', qty: 1, cap: 160, unit: 'TPH', make: 'Ammann' }],
      boq: defaultProposalBoq(45),
    });
    setView('form');
    setStep(0);
  }

  function handleSaveProposal() {
    const err = validateProposalAllSteps(inp);
    if (err) {
      Alert.alert('Check required fields', err.message);
      setStep(err.step);
      return;
    }
    const rec = saveProposalRecord({
      leadId: leadId || null,
      company: inp.company,
      inp,
      summary: {
        savingPerMonthAvg: res.ok ? res.tableA.avg : 0,
        cylinders: res.cylinders,
        vaporisers: res.vaporisers,
        payback: res.payback,
      },
    });
    Alert.alert('Proposal saved', `Saved ${rec.company} (${rec.id}) to Grid.`);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title={view === 'saved' ? 'Saved proposals' : view === 'prices' ? 'Monthly prices' : inp.company || 'New proposal'}
        showBack
        onBack={() => {
          if (view !== 'form') { setView('form'); return; }
          if (step > 0) { setStep(s => s - 1); return; }
          router.back();
        }}
        showBell={false}
        showMore
        onMore={() => setMenuOpen(true)}
      />

      {view === 'saved' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.pNote}>Proposals saved in Grid ({savedProposals.length}).</Text>
          {savedProposals.map(p => (
            <V101Card key={p.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.cardBold}>{p.company}</Text>
                <Text style={styles.mono}>{p.id}</Text>
              </View>
              <Text style={styles.pSub}>
                {p.inp.fuel} · {p.inp.model === 'epc' ? 'EPC' : 'Zero capex'} · Saved {p.savedAt}
              </Text>
              {p.summary.savingPerMonthAvg ? (
                <Text style={styles.savingLine}>
                  Est. saving ₹{(p.summary.savingPerMonthAvg / 1e5).toFixed(2)} L / month
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <PrimaryButton
                  small
                  label="Open"
                  onPress={() => { setInp(p.inp); setView('form'); setStep(5); }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  small
                  variant="outline"
                  label="Delete"
                  onPress={() => deleteProposalRecord(p.id)}
                />
              </View>
            </V101Card>
          ))}
        </ScrollView>
      ) : view === 'prices' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hpclHdr}>
            <Image source={V101Images.hpclLogo} style={{ width: 52, height: 28 }} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardBold}>HPCL notified monthly prices</Text>
              <Text style={styles.pSub}>{`Before GST · ${mergedPrices.length} monthly price-basis periods`}</Text>
            </View>
          </View>
          {mergedPrices.map(row => (
            <V101Card key={row.month} style={{ paddingVertical: 10 }}>
              <Text style={styles.cardBold}>{row.month}</Text>
              <View style={styles.priceGrid}>
                <Text style={styles.priceCell}>FO ₹{row.FO ?? '—'}</Text>
                <Text style={styles.priceCell}>LDO ₹{row.LDO ?? '—'}</Text>
                <Text style={styles.priceCell}>HSD ₹{row.HSD ?? '—'}</Text>
                <Text style={styles.priceCell}>LPG ₹{row.LPG ?? '—'}/kg</Text>
              </View>
            </V101Card>
          ))}
        </ScrollView>
      ) : (
        <>
          <View style={styles.progWrap}>
            <View style={styles.progBarRow}>
              {STEPS.map((s, idx) => (
                <Pressable
                  key={s.key}
                  style={[styles.progSeg, idx < step && styles.progDone, idx === step && styles.progCur]}
                  onPress={() => setStep(idx)}
                />
              ))}
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={{color:Colors.textMuted,fontSize:11.5,fontFamily:FontFamily.semibold,letterSpacing:0.8}}>
              {`STEP ${step + 1} OF 6 · ${STEPS[step].short.toUpperCase()}`}
            </Text>
            <SerifDisplay prefix={STEPS[step].prefix} emphasis={STEPS[step].em} size={28} emColor={Colors.goldPb} />

            {step === 0 ? (
              <View style={styles.form}>
                {inp.company === 'KNR Constructions Limited' && <Text style={[styles.pNote,{backgroundColor:"#fff3d9",color:"#805a12",padding:10,borderRadius:12,fontSize:13,lineHeight:18}]}>Example filled in. Replace with your customer’s details, or start blank from the ⋯ menu.</Text>}
                <Text style={styles.lbl}>Company name *</Text>
                <TextInput style={styles.input} value={inp.company} onChangeText={company => setInp(old => ({
                  ...old, company, customerLogo: old.customerLogo === 'knr' && !/^KNR\b/i.test(company) ? null : old.customerLogo
                }))} placeholder="e.g. KNR Constructions Limited" />
                <Text style={styles.lbl}>Short name used in the text</Text>
                <TextInput style={styles.input} value={inp.shortName} onChangeText={v => updateInp('shortName', v)} placeholder="e.g. KNR" />
                <Text style={styles.lbl}>Kind attention (name, designation) · optional</Text>
                <TextInput style={styles.input} value={inp.attention} onChangeText={v => updateInp('attention', v)} placeholder="Name, designation" />
                <Text style={styles.lbl}>Address (optional)</Text>
                <TextInput style={[styles.input, { minHeight: 84 }]} multiline numberOfLines={3} value={inp.address} onChangeText={v => updateInp('address', v)} />
                <Text style={styles.lbl}>Customer logo <Text style={styles.pSub}>(optional · photo)</Text></Text>
                <ProposalBrand logo={inp.customerLogo} onChange={logo => updateInp('customerLogo',logo)} />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Reference number</Text>
                    <TextInput style={styles.input} value={inp.ref} onChangeText={v => updateInp('ref', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Date on the cover</Text>
                    <TextInput style={styles.input} value={inp.date} onChangeText={v => updateInp('date', v)} />
                  </View>
                </View>
              </View>
            ) : null}

            {step === 1 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Industry (plant type)</Text>
                <Pressable style={styles.selectBox} onPress={() => setIndSheet(true)}>
                  <Text style={styles.selectTxt}>{PROPOSAL_INDUSTRIES[inp.industry]?.label || inp.industry}</Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>
                <Text style={styles.secHdr}>Equipment being converted</Text>
                {inp.items.map((it, idx) => (
                  <V101Card key={idx}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={styles.cardBold}>Equipment {idx + 1}</Text>
                      <Pressable onPress={() => updateInp('items', inp.items.filter((_, j) => j !== idx))}>
                        <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                      </Pressable>
                    </View>
                    <Pressable style={styles.selectBox} onPress={() => setEqSheetIdx(idx)}>
                      <Text style={styles.selectTxt}>{PROPOSAL_EQUIPMENT[it.eq]?.label || it.eq}</Text>
                      <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                    </Pressable>
                    <View style={styles.row2}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lbl}>Qty</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="numeric"
                          value={String(it.qty)}
                          onChangeText={v => {
                            const next = [...inp.items];
                            next[idx] = { ...it, qty: v };
                            updateInp('items', next);
                          }}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lbl}>Capacity ({it.unit || 'TPH'})</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="numeric"
                          value={String(it.cap)}
                          onChangeText={v => {
                            const next = [...inp.items];
                            next[idx] = { ...it, cap: v };
                            updateInp('items', next);
                          }}
                        />
                      </View>
                    </View>
                  </V101Card>
                ))}
                <PrimaryButton
                  label="+ Add equipment"
                  variant="outline"
                  small
                  onPress={() => updateInp('items', [...inp.items, { eq: 'boiler', qty: 1, cap: '', unit: 'TPH' }])}
                />
                {inp.industry === 'asphalt' && inp.model === 'teaas' ? (
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLbl}>Plant moves between project sites (adds relocation clause)</Text>
                    <Switch value={inp.mobile} onValueChange={v => updateInp('mobile', v)} trackColor={{ true: Colors.primary }} />
                  </View>
                ) : null}
              </View>
            ) : null}

            {step === 2 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Fuel the plant runs on today *</Text>
                <View style={styles.fuelGrid2x2}>
                  {FUELS.map(f => {
                    const on = inp.fuel === f.k;
                    return (
                      <Pressable
                        key={f.k}
                        style={[styles.fuelGridCard, on && styles.choiceBoxOn]}
                        onPress={() => updateInp('fuel', f.k)}
                      >
                        <Text style={[styles.choiceTitle, on && { color: Colors.primary }]}>{f.label}</Text>
                        <Text style={[styles.fuelGridSub, on && { color: Colors.primary }]}>{f.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.lbl}>Operating hours / day *</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.hours)} onChangeText={v => updateInp('hours', v)} />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Daily use (L) *</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.dailyL)} onChangeText={v => updateInp('dailyL', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Monthly use (L) *</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.monthlyL)} onChangeText={v => updateInp('monthlyL', v)} />
                  </View>
                </View>
                <Pressable
                  style={{ marginTop: 6 }}
                  onPress={() => {
                    const d = safeNum(inp.dailyL);
                    if (d > 0) updateInp('monthlyL', String(Math.round(d * 30)));
                  }}
                >
                  <Text style={styles.linkTxt}>Fill monthly use with 30 days × daily</Text>
                </Pressable>

                <V101Card highlight style={{ marginTop: 12 }}>
                  <Text style={styles.derivedTxt}>
                    {derivedLph > 0
                      ? `${derivedLph.toFixed(0)} L/hr · ${(derivedLph * derivedFactor).toFixed(0)} kg LPG/hr draw`
                      : 'Enter fuel, hours, and daily use to see LPG draw'}
                  </Text>
                </V101Card>

                <Text style={styles.lbl}>Customer's own fuel price ₹/L (optional)</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.customerPrice || '')} onChangeText={v => updateInp('customerPrice', v)} placeholder="e.g. 58" />
              </View>
            ) : null}

            {step === 3 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Commercial model</Text>
                <View style={{ gap: 8, marginTop: 4 }}>
                  {[
                    { k: 'teaas' as const, title: 'Zero capex', sub: 'Clear Energy funds the system · 7-year LPG offtake' },
                    { k: 'epc' as const, title: 'Customer pays (EPC)', sub: 'Project price with payback' },
                  ].map(m => {
                    const on = inp.model === m.k;
                    return (
                      <Pressable key={m.k} style={[styles.choiceBox, on && styles.choiceBoxOn]} onPress={() => updateInp('model', m.k)}>
                        <Text style={[styles.choiceTitle, on && { color: Colors.primary }]}>{m.title}</Text>
                        <Text style={styles.choiceSub}>{m.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Installation days</Text>
                    <TextInput style={styles.input} keyboardType="numeric" value={String(inp.installDays)} onChangeText={v => updateInp('installDays', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>LPG discount ₹/kg</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.discount)} onChangeText={v => updateInp('discount', v)} />
                  </View>
                </View>
                {inp.model === 'epc' ? (
                  <>
                    <Text style={styles.lbl}>Payment terms</Text>
                    <TextInput style={styles.input} value={inp.payTerms} onChangeText={v => updateInp('payTerms', v)} />
                  </>
                ) : null}
                <Text style={styles.lbl}>Site note for introduction</Text>
                <TextInput style={[styles.input, { minHeight: 72 }]} multiline value={inp.siteNote} onChangeText={v => updateInp('siteNote', v)} />
              </View>
            ) : null}

            {step === 4 ? (
              <View style={styles.form}>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Cylinders (425 kg)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder={String(kitSuggestion.cylinders)} value={String(inp.cylinders || '')} onChangeText={v => updateInp('cylinders', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Vaporisers (250 kg/hr)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder={String(kitSuggestion.vaporisers)} value={String(inp.vaporisers || '')} onChangeText={v => updateInp('vaporisers', v)} />
                  </View>
                </View>
                <Text style={styles.pSub}>
                  Blank uses the standard kit: {kitSuggestion.cylinders} cylinders and {kitSuggestion.vaporisers} vaporisers
                </Text>
                <Text style={styles.lbl}>Gas bank area (optional)</Text>
                <TextInput style={styles.input} value={inp.area} onChangeText={v => updateInp('area', v)} placeholder="25 m × 6 m" />

                <Text style={styles.lbl}>Burner description for the scope (optional)</Text>
                <TextInput
                  style={[styles.input, { minHeight: 74, textAlignVertical: 'top' }]}
                  multiline
                  value={inp.burnerText || ''}
                  onChangeText={v => updateInp('burnerText', v)}
                  placeholder="Optional custom burner scope (blank uses the standard kit)"
                />

                <Text style={styles.secHdr}>Cost list (Section 7 of the proposal)</Text>
                <V101Card style={{ marginTop: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={styles.cardBold}>₹{(res.boq.total / 1e5).toFixed(2)} lakh</Text>
                      <Text style={styles.pSub}>{res.boq.rows.length} BOQ lines · incl. GST</Text>
                    </View>
                    <PrimaryButton small variant="outline" label={editBoq ? 'Done' : 'Edit list'} onPress={() => setEditBoq(v => !v)} />
                  </View>

                  {editBoq ? (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      {(inp.boq || defaultProposalBoq()).map((b, bi) => (
                        <View key={bi} style={styles.boqItem}>
                          <Text style={styles.boqName} numberOfLines={2}>{b.item}</Text>
                          <View style={styles.row2}>
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              value={b.qty}
                              onChangeText={v => {
                                const next = [...(inp.boq || defaultProposalBoq())];
                                next[bi] = { ...b, qty: v };
                                updateInp('boq', next);
                              }}
                            />
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              keyboardType="numeric"
                              value={String(b.amount)}
                              onChangeText={v => {
                                const next = [...(inp.boq || defaultProposalBoq())];
                                next[bi] = { ...b, amount: safeNum(v) };
                                updateInp('boq', next);
                              }}
                            />
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </V101Card>
              </View>
            ) : null}

            {step === 5 ? (
              <View style={styles.form}>
                {!res.ok ? (
                  <V101Card accentLeft={Colors.red}>
                    <Text style={styles.cardBold}>Missing required inputs</Text>
                    {res.errors.map((e, i) => <Text key={i} style={{ color: Colors.red, marginTop: 4 }}>• {e}</Text>)}
                  </V101Card>
                ) : (
                  <>
                    <View style={styles.kpiRow2}>
                      <V101Card highlight style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>₹{(res.tableA.avg / 1e5).toFixed(2)} L</Text>
                        <Text style={styles.kpiSub}>saved / mo ({res.tableA.n}-mo avg)</Text>
                      </V101Card>
                      <V101Card highlight style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>₹{(res.tableA.annual / 1e7).toFixed(2)} Cr</Text>
                        <Text style={styles.kpiSub}>saved / year</Text>
                      </V101Card>
                    </View>
                    <View style={styles.kpiRow2}>
                      <V101Card style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>{inr(res.emissions.co2YearT)} t</Text>
                        <Text style={styles.kpiSub}>CO₂ avoided / year</Text>
                      </V101Card>
                      <V101Card style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>₹{(res.boq.total / 1e5).toFixed(2)} L</Text>
                        <Text style={styles.kpiSub}>{res.epc ? `EPC · ${res.payback?.toFixed(1) || '—'} mo payback` : 'Funded by Clear Energy'}</Text>
                      </V101Card>
                    </View>
                    <View style={styles.kpiRow2}>
                      <V101Card style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>{inr(Math.round(res.base.kgph))} kg/hr</Text>
                        <Text style={styles.kpiSub}>LPG DRAW</Text>
                      </V101Card>
                    </View>

                    <V101Card>
                      <Text style={styles.cardBold}>Monthly saving trend ({res.tableA.start} → {res.tableA.end})</Text>
                      <View style={{ height: 94, marginTop: 8 }}>
                        <Svg viewBox="0 0 320 84" width="100%" height="100%">
                          <Line x1="0" x2="320" y1="68" y2="68" stroke={Colors.borderWarm} strokeWidth="1" />
                          {(() => {
                            const rows = [...res.tableA.rows].reverse();
                            const max = Math.max(...rows.map(r => Math.abs(r.saveMonth)), 1);
                            const bw = 320 / Math.max(rows.length, 1);
                            return rows.map((r, idx) => {
                              const h = Math.max(3, (Math.abs(r.saveMonth) / max) * 58);
                              const y = r.saveMonth >= 0 ? 68 - h : 68;
                              return (
                                <Rect
                                  key={r.month}
                                  x={idx * bw + 1.5}
                                  y={y}
                                  width={Math.max(2, bw - 3)}
                                  height={h}
                                  rx="1.5"
                                  fill={r.saveMonth >= 0 ? Colors.primary : Colors.terracotta}
                                />
                              );
                            });
                          })()}
                          <SvgText x="0" y="81" fontSize="9" fill={Colors.textMuted}>{res.tableA.start}</SvgText>
                          <SvgText x="320" y="81" fontSize="9" fill={Colors.textMuted} textAnchor="end">{res.tableA.end}</SvgText>
                        </Svg>
                      </View>
                    </V101Card>

                    <V101Card>
                      <ProposalBrand logo={inp.customerLogo} />
                      <KvRow label="Customer" value={inp.company} />
                      <KvRow label="Kind attention" value={inp.attention || '—'} />
                      <KvRow label="Fuel use" value={`${inr(safeNum(inp.dailyL))} L/day · ${inp.hours} h`} />
                      <KvRow label="Gas bank" value={`${res.cylinders} cylinders · ${res.vaporisers} vaporisers`} last />
                    </V101Card>

                    <View style={styles.row2}>
                      <PrimaryButton
                        variant="outline"
                        label="Export PDF"
                        onPress={() => Alert.alert('PDF generated', `${inp.shortName || 'Proposal'}-LPG-Conversion.pdf ready to share.`)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        variant="outline"
                        label="Word & Excel"
                        onPress={() => Alert.alert('Package ready', 'DOCX + XLSX BOQ + PDF bundled for customer share.')}
                        style={{ flex: 1 }}
                      />
                    </View>
                    <SitePhotos />
                  </>
                )}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.liveLine}>
            <Text style={styles.liveLabel}>
              {res.ok ? `Saving a month · ${res.tableA.n}-month avg` : res.errors[0]}
            </Text>
            {res.ok ? (
              <Text style={[styles.liveVal, res.tableA.avg < 0 && { color: Colors.red }]}>
                ₹{(res.tableA.avg / 1e5).toFixed(2)} lakh
              </Text>
            ) : null}
          </View>
          <View style={styles.footer}>
            <PrimaryButton
              label={step === 0 ? 'Close' : 'Back'}
              variant="outline"
              onPress={() => (step === 0 ? router.back() : setStep(s => s - 1))}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={step === 5 ? 'Save proposal' : `Next · ${STEPS[step + 1].short}`}
              onPress={() => {
                if (step === 5) {
                  handleSaveProposal();
                  return;
                }
                const stepErr = validateProposalStepInput(step, inp);
                if (stepErr) {
                  Alert.alert('Check required fields', stepErr);
                  return;
                }
                setStep(s => s + 1);
              }}
              style={{ flex: 1.5 }}
            />
          </View>
        </>
      )}

      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Proposal menu</Text>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('saved'); }}>
            <Text style={styles.mRowTxt}>Saved proposals ({savedProposals.length})</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('prices'); }}>
            <Text style={styles.mRowTxt}>HPCL monthly prices ({proposalPrices.length} months)</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => {
            setMenuOpen(false);
            setInp(previous => ({
              ...previous, company:'', shortName:'', address:'', attention:'', customerLogo:null,
              ref:'', date:new Date().toLocaleDateString('sv-SE'), dailyL:'', monthlyL:'',
              hours:'', fuel:'', customerPrice:'', siteNote:'', items:[], boq:defaultProposalBoq(45),
            }));
            setView('form');
            setStep(0);
          }}>
            <Text style={styles.mRowTxt}>Start blank</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); loadKnrExample(); }}>
            <Text style={styles.mRowTxt}>Load example · KNR Constructions (LDO)</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => setMenuOpen(false)}>
            <Text style={styles.mRowTxt}>Close menu</Text>
          </Pressable>
        </View>
      </Modal>

      <PickerSheet
        visible={indSheet}
        title="Industry (plant type)"
        options={Object.entries(PROPOSAL_INDUSTRIES).map(([k, v]) => ({ value: k, label: v.label }))}
        selected={inp.industry}
        onSelect={v => updateInp('industry', v)}
        onClose={() => setIndSheet(false)}
      />

      <PickerSheet
        visible={eqSheetIdx !== null}
        title="Equipment being converted"
        options={Object.entries(PROPOSAL_EQUIPMENT).map(([k, v]) => ({ value: k, label: v.label, group: v.g }))}
        selected={eqSheetIdx !== null ? inp.items[eqSheetIdx]?.eq || '' : ''}
        onSelect={v => {
          if (eqSheetIdx === null) return;
          const next = [...inp.items];
          next[eqSheetIdx] = { ...next[eqSheetIdx], eq: v, unit: PROPOSAL_EQUIPMENT[v]?.unit || 'TPH' };
          updateInp('items', next);
        }}
        onClose={() => setEqSheetIdx(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.creamWarm },
  progWrap: { backgroundColor: Colors.creamWarm, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderWarm },
  progBarRow: { flexDirection: 'row', gap: 5 },
  progSeg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: Colors.borderWarm },
  progDone: { backgroundColor: Colors.primary },
  progCur: { backgroundColor: Colors.goldPb },
  savedFilterBar: { padding: 12, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderWarm },
  liveLine: { backgroundColor: '#FFF', borderTopColor: Colors.borderWarm, borderTopWidth: 1, paddingHorizontal: 14, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  liveLabel: { flex: 1, fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  liveVal: { fontFamily: FontFamily.extraBold, fontSize: 20, color: Colors.primary },
  content: { padding: 14, paddingBottom: 32 },
  form: { marginTop: 12, gap: 4 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 13, textTransform: 'uppercase', color: Colors.primary, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.borderWarm, borderRadius: Radius.md, paddingHorizontal: 11, minHeight: 46, paddingVertical: 10, fontFamily: FontFamily.medium, fontSize: 16, color: Colors.textInk },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.borderWarm, borderRadius: Radius.md, padding: 11 },
  selectTxt: { fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: '#FFF', padding: 12, borderRadius: Radius.md },
  switchLbl: { flex: 1, fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.text },
  choiceBox: { backgroundColor: '#FFF', borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.borderWarm, padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  choiceBoxOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  choiceTitle: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  choiceSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, maxWidth: '58%', textAlign: 'right' },
  fuelGrid2x2: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  fuelGridCard: {
    width: '48.5%',
    backgroundColor: '#FFF',
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.borderWarm,
    padding: 12,
  },
  fuelGridSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  linkTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary },
  derivedTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.primary },
  cardBold: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  pNote: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted, marginBottom: 10 },
  pSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  savingLine: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.primary, marginTop: 5 },
  hpclHdr: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  priceGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  priceCell: { fontFamily: FontFamily.monoMedium, fontSize: 11.5, color: Colors.textInk },
  boqItem: { paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  boqName: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, marginBottom: 4 },
  kpiRow2: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  kpiNum: { fontFamily: FontFamily.extraBold, fontSize: 20, color: Colors.primary },
  kpiSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  mono: { fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.textMuted },
  footer: { flexDirection: 'row', gap: 10, padding: 12, backgroundColor: '#FFF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderWarm },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 6 },
  mRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  mRowTxt: { fontFamily: FontFamily.semibold, fontSize: 14.5, color: Colors.text },
});
