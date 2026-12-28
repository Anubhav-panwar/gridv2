/**
 * V101 Masters Reference & Admin Screen (`app/(app)/masters.tsx`).
 * Live server-driven implementation of all Masters mockup screens:
 *  1. Masters Hub (8 dynamic picklist summaries + Changed-on-web refresh + Sync link + Admin Other-queue)
 *  2. Plant type → main equipment (searchable plant cards with equipment pills + Admin map/unmap)
 *  3. More plant types (extended Admin-enabled plant types with equipment pills)
 *  4. Equipment master (grouped conversion matrix: Today's fuel & Gas-side change + Queued "Other" from leads)
 *  5. Fuel master (all 9 KV specs + live Benchmark ₹/unit & Adder ₹/unit from effective Price Basis)
 *  6. Vendor categories (BOQ heads) · Stages & cadence · Payment terms & units · All 37 master types
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { canEditMasters, hasModuleAccess } from '../../src/auth/roles';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius, inr } from '../../src/components/theme';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  FoldableCard,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { listAllSegmentLeads } from '../../src/services/leads';
import {
  acknowledgeRevisionHash,
  classifyPlantTypes,
  extractPendingOtherEntries,
  formatRelativeSyncAge,
  isOtherPlantRecord,
  syncMastersSnapshot,
  type PendingCustomMasterItem,
} from '../../src/services/masterSync';
import {
  MASTER_TYPE_CATALOG,
  createMasterRecord,
  createPlantEquipmentMapping,
  getMasterRecordHistory,
  getMasterRecordUsage,
  getMasterRecords,
  getMasterTypes,
  reorderMasterRecords,
  resolveFuelDisplayRow,
  setMasterRecordStatus,
  updateMasterRecord,
  type MasterHistoryEntry,
  type MasterRecord,
} from '../../src/services/masters';
import { V101_MASTERS_SEED, V101_MASTER_ITEMS } from '../../src/v101/store';

type MastersView =
  | 'hub'
  | 'plantEquip'
  | 'morePlants'
  | 'equipMaster'
  | 'fuelMaster'
  | 'vendorCats'
  | 'stages'
  | 'paymentUnits'
  | 'allTypes'
  | 'allTypeList';

const EQUIP_GROUPS = [
  'Steam, hot water & thermal fluid',
  'Dryers & ovens',
  'Furnaces & melting',
  'Process heat & utilities',
  'Plant-specific',
] as const;

const PREVIEW_VENDOR_CATS = [
  'Burner',
  'Vaporiser',
  'Cylinder manifold / LOT',
  'Gas train & controls',
  'Filters & strainers',
  'Regulators',
  'Valves & instrumentation',
  'Pipeline & fittings',
  'Gauges & instruments',
  'Fire protection',
  'Civil & shed',
  'Electrical',
  'Scissor lift',
  'PESO consultant',
];

const PREVIEW_STAGES: Array<[string, string, number, boolean]> = [
  ['New', '2 days', 2, false],
  ['Contacted', '3 days', 5, false],
  ['Qualified', '7 days', 8, false],
  ['Site Survey', '7 days', 12, false],
  ['Proposal Sent', '3 days', 15, false],
  ['Negotiation', '2 days', 18, false],
  ['On Hold', '30 days', 3, false],
  ['Won', 'Closed', 20, true],
  ['Lost', 'Closed', 0, true],
];

const PREVIEW_PAYMENT_TERMS: Array<[string, string]> = [
  ['100% advance', 'Full payment before dispatch'],
  ['Against PI', 'Proforma invoice settlement'],
  ['15 days from delivery', 'Credit period 15 days'],
  ['30 days credit', 'Approved vendor credit limit'],
  ['50% advance, 50% dispatch', 'Custom skid & manifold orders'],
  ['Stage milestone', 'Engineering / PESO project milestones'],
];

const PREVIEW_UNITS: Array<[string, string]> = [
  ['L', 'Litre · volume'],
  ['KL', 'Kilolitre · 1,000 L'],
  ['kg', 'Kilogram · mass'],
  ['MT', 'Metric tonne · 1,000 kg'],
  ['No.', 'Number · item count'],
  ['kWh', 'Kilowatt-hour · electrical'],
  ['SCM', 'Standard cubic metre · gas'],
];

export default function MastersScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewMastersScreen /> : <ServerMastersScreen />;
}

function ServerMastersScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const canReadLeads = isAdmin || hasModuleAccess(permissions, roleKey, 'leads');
  const queryClient = useQueryClient();

  const [view, setView] = useState<MastersView>('hub');
  const [selectedType, setSelectedType] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [showInactive, setShowInactive] = useState(false);

  // Mapping equipment modal/picker per plant
  const [mapPlantTarget, setMapPlantTarget] = useState<MasterRecord | null>(null);
  // Queue modal for Admin reviewing "Other" entries submitted from Leads
  const [otherModalOpen, setOtherModalOpen] = useState(false);

  // Schema-driven create / edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorType, setEditorType] = useState('');
  const [editingItem, setEditingItem] = useState<MasterRecord | null>(null);
  const [fName, setFName] = useState('');
  const [fCode, setFCode] = useState('');
  const [fSpecGroup, setFSpecGroup] = useState<string>(EQUIP_GROUPS[0]);
  const [fTypicalFuel, setFTypicalFuel] = useState('');
  const [fGasChange, setFGasChange] = useState('');
  const [fFuelGroupId, setFFuelGroupId] = useState('');
  const [fUnitId, setFUnitId] = useState('');
  const [fNcv, setFNcv] = useState('');
  const [fDensity, setFDensity] = useState('');
  const [fEffPct, setFEffPct] = useState('');
  const [fLpgFactor, setFLpgFactor] = useState('');
  const [fCo2Factor, setFCo2Factor] = useState('');
  const [fScorePoints, setFScorePoints] = useState('');
  const [fCapacityKg, setFCapacityKg] = useState('');
  const [fFollowUpDays, setFFollowUpDays] = useState('');
  const [fPoints, setFPoints] = useState('');
  const [fDays, setFDays] = useState('');
  const [fText, setFText] = useState('');
  const [fDimension, setFDimension] = useState('count');
  const [fBaseUnitCode, setFBaseUnitCode] = useState('');
  const [fMultiplier, setFMultiplier] = useState('1');
  const [fPercent, setFPercent] = useState('');
  const [fRank, setFRank] = useState('');
  const [fSymbol, setFSymbol] = useState('');
  const [fDecimalPlaces, setFDecimalPlaces] = useState('2');
  const [fSortOrder, setFSortOrder] = useState('');
  const [pickerKind, setPickerKind] = useState<'specGroup' | 'fuelGroup' | 'fuelUnit' | null>(null);
  const [pendingSuggestedPlantId, setPendingSuggestedPlantId] = useState('');
  const [saving, setSaving] = useState(false);

  // Usage & history inspector modal
  const [inspector, setInspector] = useState<{
    type: string;
    record: MasterRecord;
    loading: boolean;
    error: string;
    references: Array<{ id: string; kind: string; label: string }>;
    history: MasterHistoryEntry[];
  } | null>(null);

  const syncQuery = useQuery({
    queryKey: ['masters-sync', user?.id, roleKey],
    queryFn: ({ signal }) => syncMastersSnapshot({ signal, permissions, roleKey }),
    enabled: !!user?.id,
  });

  const typesQuery = useQuery({
    queryKey: ['master-types', user?.id],
    queryFn: ({ signal }) => getMasterTypes(signal),
    enabled: !!user?.id && view === 'allTypes',
  });

  const dirQuery = useQuery({
    queryKey: ['master', user?.id, selectedType, query, page],
    queryFn: ({ signal }) => getMasterRecords(selectedType, query, page, signal, 30),
    enabled: !!user?.id && view === 'allTypeList' && !!selectedType,
  });

  const pendingOtherQuery = useQuery({
    queryKey: ['master-other-queue', user?.id],
    queryFn: async ({ signal }) => {
      const snap = syncQuery.data?.snapshot;
      if (!snap || !isAdmin || !canReadLeads) return [] as PendingCustomMasterItem[];
      const res = await listAllSegmentLeads('', signal, 8);
      return extractPendingOtherEntries(res.data, snap.plantTypes, snap.equipmentTypes);
    },
    enabled: !!user?.id && isAdmin && canReadLeads && !!syncQuery.data?.snapshot,
  });

  const snap = syncQuery.data?.snapshot;
  const plantGroups = useMemo(
    () => classifyPlantTypes(snap?.plantTypes || []),
    [snap?.plantTypes],
  );
  const equipById = useMemo(
    () => new Map((snap?.equipmentTypes || []).map(e => [e.id, e])),
    [snap?.equipmentTypes],
  );
  const pendingOther = pendingOtherQuery.data || [];
  const pendingOtherEquip = useMemo(
    () => pendingOther.filter(x => x.kind === 'equipment'),
    [pendingOther],
  );

  const mappingsByPlant = useMemo(() => {
    const grouped = new Map<string, Array<{ mapping: MasterRecord; equip: MasterRecord }>>();
    for (const m of snap?.plantEquipmentMappings || []) {
      if (m.active === false || !m.plantTypeId || !m.equipmentTypeId) continue;
      const equip = equipById.get(m.equipmentTypeId);
      if (!equip || equip.active === false) continue;
      const arr = grouped.get(m.plantTypeId) || [];
      arr.push({ mapping: m, equip });
      grouped.set(m.plantTypeId, arr);
    }
    return grouped;
  }, [snap?.plantEquipmentMappings, equipById]);

  const qNorm = query.trim().toLowerCase();

  const filteredPrimaryPlants = useMemo(() => {
    const list = [
      ...plantGroups.primaryActive,
      ...plantGroups.enabledMorePlants,
    ];
    if (!qNorm) return list;
    return list.filter(p => {
      const pName = String(p.name || '').toLowerCase();
      if (pName.includes(qNorm)) return true;
      return (mappingsByPlant.get(p.id) || []).some(entry =>
        String(entry.equip.name || '').toLowerCase().includes(qNorm),
      );
    });
  }, [plantGroups.primaryActive, plantGroups.enabledMorePlants, qNorm, mappingsByPlant]);

  const filteredMorePlants = useMemo(() => {
    const list = plantGroups.morePlants;
    if (!qNorm) return list;
    return list.filter(p => {
      const pName = String(p.name || '').toLowerCase();
      if (pName.includes(qNorm)) return true;
      return (mappingsByPlant.get(p.id) || []).some(entry =>
        String(entry.equip.name || '').toLowerCase().includes(qNorm),
      );
    });
  }, [plantGroups.morePlants, qNorm, mappingsByPlant]);

  const groupedEquipment = useMemo(() => {
    const rows = (snap?.equipmentTypes || []).filter(e => {
      if (!showInactive && e.active === false) return false;
      if (!qNorm) return true;
      const spec = e.specificationFields || {};
      return `${e.name || ''} ${e.code || ''} ${spec.group || ''} ${spec.typicalFuel || ''} ${spec.gasSideChange || ''}`
        .toLowerCase()
        .includes(qNorm);
    });
    const buckets = new Map<string, MasterRecord[]>();
    for (const g of EQUIP_GROUPS) buckets.set(g, []);
    for (const item of rows) {
      const rawGrp = String(item.specificationFields?.group || '').trim();
      const target =
        EQUIP_GROUPS.find(g => g.toLowerCase() === rawGrp.toLowerCase()) ||
        (rawGrp || 'Process heat & utilities');
      const cur = buckets.get(target) || [];
      cur.push(item);
      buckets.set(target, cur);
    }
    return [...buckets.entries()].filter(([, list]) => list.length > 0);
  }, [snap?.equipmentTypes, showInactive, qNorm]);

  const fuelRows = useMemo(() => {
    const fg = snap?.fuelGroups || [];
    const un = snap?.units || [];
    const pb = snap?.effectivePriceBasis;
    return (snap?.fuels || [])
      .filter(f => (showInactive ? true : f.active !== false))
      .map(f => ({
        raw: f,
        display: resolveFuelDisplayRow(f, fg, un, pb),
      }))
      .filter(
        ({ display }) =>
          !qNorm ||
          `${display.name} ${display.groupName} ${display.unitCode} ${display.note}`
            .toLowerCase()
            .includes(qNorm),
      );
  }, [snap?.fuels, snap?.fuelGroups, snap?.units, snap?.effectivePriceBasis, showInactive, qNorm]);

  const followUpDaysByStage = useMemo(() => {
    const map = new Map<string, number | string>();
    for (const r of snap?.followUpRules || []) {
      map.set(r.stageId, r.intervalDays);
    }
    return map;
  }, [snap?.followUpRules]);

  const unitCodeSummary = useMemo(() => {
    const codes = (snap?.units || [])
      .filter(u => u.active !== false && u.code)
      .slice(0, 5)
      .map(u => String(u.code));
    return codes.length ? codes.join(' · ') : 'L · KL · kg · MT · No.';
  }, [snap?.units]);

  function openSubView(next: MastersView) {
    setQuery('');
    setPage(1);
    setShowInactive(false);
    setView(next);
  }

  function handleBack() {
    if (view === 'allTypeList') {
      setSelectedType('');
      setQuery('');
      setPage(1);
      setView('allTypes');
      return;
    }
    if (view !== 'hub') {
      setQuery('');
      setPage(1);
      setView('hub');
      return;
    }
    router.back();
  }

  async function refreshAllPickers(acknowledgeCurrent = false) {
    if (acknowledgeCurrent && snap?.revisionHash) {
      await acknowledgeRevisionHash(snap.revisionHash);
    }
    const res = await syncQuery.refetch();
    const latestHash = res.data?.snapshot?.revisionHash;
    if (acknowledgeCurrent && latestHash) {
      await acknowledgeRevisionHash(latestHash);
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['masters-sync'] }),
      queryClient.invalidateQueries({ queryKey: ['master'] }),
      queryClient.invalidateQueries({ queryKey: ['master-types'] }),
      queryClient.invalidateQueries({ queryKey: ['master-other-queue'] }),
      queryClient.invalidateQueries({ queryKey: ['lead-lookups'] }),
      queryClient.invalidateQueries({ queryKey: ['lead-options'] }),
      queryClient.invalidateQueries({ queryKey: ['priority-pricing'] }),
      queryClient.invalidateQueries({ queryKey: ['proposals'] }),
    ]);
  }

  async function syncAndAcknowledgeLocalEdit() {
    await refreshAllPickers(true);
  }

  function openEditorModal(
    type: string,
    item?: MasterRecord | null,
    prefill?: { name?: string; suggestedPlantTypeId?: string },
  ) {
    setEditorType(type);
    setEditingItem(item || null);
    setPendingSuggestedPlantId(prefill?.suggestedPlantTypeId || '');
    setFName(item?.name || prefill?.name || '');
    setFCode(item?.code || '');
    setFSpecGroup(String(item?.specificationFields?.group || EQUIP_GROUPS[0]));
    setFTypicalFuel(String(item?.specificationFields?.typicalFuel || ''));
    setFGasChange(String(item?.specificationFields?.gasSideChange || ''));
    setFFuelGroupId(String(item?.fuelGroupId || snap?.fuelGroups?.[0]?.id || ''));
    setFUnitId(String(item?.unitId || snap?.units?.[0]?.id || ''));
    setFNcv(item?.netCalorificValue != null ? String(item.netCalorificValue) : '');
    setFDensity(item?.density != null ? String(item.density) : '');
    setFEffPct(item?.efficiencyPercent != null ? String(item.efficiencyPercent) : '');
    setFLpgFactor(item?.lpgConversionFactor != null ? String(item.lpgConversionFactor) : '');
    setFCo2Factor(item?.co2Factor != null ? String(item.co2Factor) : '');
    setFScorePoints(item?.scorePoints != null ? String(item.scorePoints) : '');
    setFCapacityKg(item?.capacityKg != null ? String(item.capacityKg) : '');
    setFFollowUpDays(item?.followUpDays != null ? String(item.followUpDays) : '');
    setFPoints(item?.points != null ? String(item.points) : '');
    setFDays(item?.days != null ? String(item.days) : '');
    setFText(item?.text != null ? String(item.text) : '');
    setFDimension(item?.dimension != null ? String(item.dimension) : 'count');
    setFBaseUnitCode(item?.baseUnitCode != null ? String(item.baseUnitCode) : '');
    setFMultiplier(item?.conversionMultiplier != null ? String(item.conversionMultiplier) : '1');
    setFPercent(item?.percent != null ? String(item.percent) : '');
    setFRank(item?.rank != null ? String(item.rank) : '');
    setFSymbol(item?.symbol != null ? String(item.symbol) : '');
    setFDecimalPlaces(item?.decimalPlaces != null ? String(item.decimalPlaces) : '2');
    setFSortOrder(item?.sortOrder != null ? String(item.sortOrder) : '');
    setEditorOpen(true);
  }

  async function handleSaveEditor() {
    if (!editorType || !fName.trim()) {
      Alert.alert('Missing name', 'Display name is required.');
      return;
    }
    const autoCode =
      fCode.trim() ||
      fName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      'item';
    const payload: Record<string, unknown> = {
      name: fName.trim(),
      ...(editingItem ? (fCode.trim() ? { code: fCode.trim() } : {}) : { code: autoCode, active: true }),
    };
    if (fSortOrder.trim() && Number.isFinite(Number(fSortOrder))) {
      payload.sortOrder = Number(fSortOrder);
    }

    if (editorType === 'equipment-types') {
      payload.specificationFields = {
        group: fSpecGroup,
        typicalFuel: fTypicalFuel.trim(),
        gasSideChange: fGasChange.trim(),
      };
    } else if (editorType === 'fuels') {
      if (!fFuelGroupId || !fUnitId) {
        Alert.alert('Missing fields', 'Fuel group and Unit are required.');
        return;
      }
      payload.fuelGroupId = fFuelGroupId;
      payload.unitId = fUnitId;
      if (fNcv.trim()) payload.netCalorificValue = Number(fNcv);
      if (fDensity.trim()) payload.density = Number(fDensity);
      if (fEffPct.trim()) payload.efficiencyPercent = Number(fEffPct);
      if (fLpgFactor.trim()) payload.lpgConversionFactor = Number(fLpgFactor);
      if (fCo2Factor.trim()) {
        payload.co2Factor = Number.isFinite(Number(fCo2Factor)) ? Number(fCo2Factor) : fCo2Factor.trim();
      }
    } else if (editorType === 'cylinder-types') {
      if (!fCapacityKg.trim() || Number(fCapacityKg) <= 0) {
        Alert.alert('Invalid capacity', 'Capacity in kg must be greater than zero.');
        return;
      }
      payload.capacityKg = Number(fCapacityKg);
    } else if (editorType === 'lead-stages') {
      if (!editingItem) payload.closesLead = false;
    } else if (editorType === 'payment-terms') {
      if (fDays.trim()) payload.days = String(fDays.trim());
      if (fText.trim()) payload.text = fText.trim();
    } else if (editorType === 'units') {
      payload.dimension = fDimension.trim() || 'count';
      if (fBaseUnitCode.trim()) payload.baseUnitCode = fBaseUnitCode.trim();
      if (fMultiplier.trim()) payload.conversionMultiplier = Number(fMultiplier);
    } else if (editorType === 'tax-rates') {
      if (fPercent.trim()) payload.percent = Number(fPercent);
      if (!editingItem) payload.effectiveFrom = new Date().toISOString().slice(0, 10);
    } else if (editorType === 'task-priorities') {
      if (fRank.trim()) payload.rank = Number(fRank);
    } else if (editorType === 'currencies') {
      payload.symbol = fSymbol.trim() || '₹';
      payload.decimalPlaces = String(fDecimalPlaces.trim() || '2');
    } else if (editorType === 'warranty-terms' || editorType === 'contract-terms') {
      if (!fText.trim()) {
        Alert.alert('Missing text', 'Terms wording is required.');
        return;
      }
      payload.text = fText.trim();
    }

    setSaving(true);
    try {
      const saved = editingItem
        ? await updateMasterRecord(editorType, editingItem.id, Number(editingItem.version ?? 1), payload)
        : await createMasterRecord(editorType, payload);
      if (!editingItem && editorType === 'equipment-types' && pendingSuggestedPlantId && saved?.id) {
        await createPlantEquipmentMapping({
          plantTypeId: pendingSuggestedPlantId,
          equipmentTypeId: saved.id,
          sortOrder: (mappingsByPlant.get(pendingSuggestedPlantId)?.length || 0) + 1,
        }).catch(() => undefined);
      }
      await syncAndAcknowledgeLocalEdit();
      setEditorOpen(false);
      setOtherModalOpen(false);
      Alert.alert(
        'Saved',
        editingItem
          ? 'Master record updated and synced across pickers.'
          : 'Master record added and immediately available in Lead pickers.',
      );
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save master record.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(type: string, item: MasterRecord) {
    try {
      await setMasterRecordStatus(type, item.id, item.active === false, Number(item.version ?? 1));
      await syncAndAcknowledgeLocalEdit();
    } catch (e) {
      Alert.alert('Status change failed', e instanceof Error ? e.message : 'Unable to update status.');
    }
  }

  async function handleReorder(type: string, list: MasterRecord[], index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    const copy = [...list];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    try {
      await reorderMasterRecords(type, copy.map(r => r.id));
      await syncAndAcknowledgeLocalEdit();
    } catch (e) {
      Alert.alert('Reorder failed', e instanceof Error ? e.message : 'Unable to update order.');
    }
  }

  async function handleMapEquipment(plant: MasterRecord, equipmentId: string) {
    try {
      await createPlantEquipmentMapping({
        plantTypeId: plant.id,
        equipmentTypeId: equipmentId,
        sortOrder: (mappingsByPlant.get(plant.id)?.length || 0) + 1,
      });
      await syncAndAcknowledgeLocalEdit();
    } catch (e) {
      Alert.alert('Mapping failed', e instanceof Error ? e.message : 'Could not add equipment mapping.');
    }
  }

  async function openInspector(type: string, record: MasterRecord) {
    setInspector({ type, record, loading: true, error: '', references: [], history: [] });
    try {
      const [usage, history] = await Promise.all([
        getMasterRecordUsage(type, record.id),
        isAdmin ? getMasterRecordHistory(type, record.id).catch(() => []) : Promise.resolve([]),
      ]);
      setInspector({
        type,
        record,
        loading: false,
        error: '',
        references: usage?.references || [],
        history,
      });
    } catch (e) {
      setInspector(cur =>
        cur
          ? {
              ...cur,
              loading: false,
              error: e instanceof Error ? e.message : 'Unable to inspect record usage.',
            }
          : null,
      );
    }
  }

  const viewTitleMap: Record<MastersView, string> = {
    hub: 'Masters',
    plantEquip: 'Plant type → equipment',
    morePlants: 'More plant types',
    equipMaster: 'Equipment master',
    fuelMaster: 'Fuel master',
    vendorCats: 'Vendor categories',
    stages: 'Stages',
    paymentUnits: 'Payment terms · units',
    allTypes: 'All master lists',
    allTypeList: selectedType.replace(/-/g, ' ') || 'Master list',
  };

  const breadcrumbParts = useMemo(() => {
    const base = isAdmin ? ['More', 'Admin', 'Masters'] : ['More', 'Masters'];
    if (view === 'hub') return base;
    if (view === 'allTypeList') return [...base, 'All lists', selectedType.replace(/-/g, ' ')];
    return [...base, viewTitleMap[view]];
  }, [isAdmin, view, selectedType]);

  const activeFabType =
    view === 'plantEquip' || view === 'morePlants'
      ? 'plant-types'
      : view === 'equipMaster'
        ? 'equipment-types'
        : view === 'fuelMaster'
          ? 'fuels'
          : view === 'vendorCats'
            ? 'vendor-categories'
            : view === 'stages'
              ? 'lead-stages'
              : view === 'allTypeList'
                ? selectedType
                : '';

  return (
    <View style={styles.screen}>
      <V101Header
        title={viewTitleMap[view]}
        showBack
        onBack={handleBack}
        showBell={false}
        showAvatar={false}
      />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: isAdmin && activeFabType ? 88 : 36 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={syncQuery.isRefetching || dirQuery.isRefetching}
            onRefresh={() => void refreshAllPickers(false)}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={breadcrumbParts} />

        {syncQuery.data?.changed && syncQuery.data?.changeSummary ? (
          <Pressable onPress={() => void refreshAllPickers(true)}>
            <View style={styles.warnBanner}>
              <Text style={styles.warnTitle}>Changed on web · refresh</Text>
              <Text style={styles.warnBody}>{syncQuery.data.changeSummary}</Text>
            </View>
          </Pressable>
        ) : null}

        {syncQuery.isPending && !snap ? (
          <V101Card style={{ alignItems: 'center', paddingVertical: 24 }}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.sub, { marginTop: 8 }]}>Syncing masters from server…</Text>
          </V101Card>
        ) : syncQuery.isError && !snap ? (
          <V101Card>
            <Text style={styles.title}>Unable to load masters</Text>
            <Text style={styles.sub}>
              {syncQuery.error instanceof Error ? syncQuery.error.message : 'Check your connection and retry.'}
            </Text>
            <PrimaryButton small label="Retry" onPress={() => void refreshAllPickers(false)} style={{ marginTop: 10 }} />
          </V101Card>
        ) : null}

        {/* ── VIEW 1: MASTERS HUB (Image 1 Screen 1) ─────────────────────── */}
        {view === 'hub' && snap ? (
          <View>
            <Text style={styles.eyebrow}>
              {isAdmin
                ? 'ADMIN · LIVE PICKLISTS SYNCED TO LEAD FORMS & PROPOSALS'
                : 'READ-ONLY · EDITED BY ADMIN ON THE WEB'}
            </Text>

            <View style={styles.hubList}>
              <HubRow
                icon="trending-up"
                title="Plant type — main equipment"
                meta={`${snap.primaryPlantsCount} plant types${plantGroups.otherPlant ? ' + Other' : ''}`}
                onPress={() => openSubView('plantEquip')}
              />
              <HubRow
                icon="layers"
                title="More plant types"
                meta={`${snap.morePlantsCount} · ${snap.activeMorePlantsCount > 0 ? `${snap.activeMorePlantsCount} enabled` : 'Admin-enabled'}`}
                onPress={() => openSubView('morePlants')}
              />
              <HubRow
                icon="check-square"
                title="Equipment master"
                meta={`${Math.max(0, snap.equipmentCount - 1)} items + Other`}
                onPress={() => openSubView('equipMaster')}
              />
              <HubRow
                icon="file-text"
                title="Fuel master"
                meta={`${snap.fuelCount} fuels · ${snap.fuelEstimateCount} with an estimate`}
                onPress={() => openSubView('fuelMaster')}
              />
              <HubRow
                icon="truck"
                title="Items (Zoho)"
                meta={`${inr(snap.itemsTotal)} · ${snap.itemCategoriesCount} categories`}
                onPress={() => router.push('/(app)/items')}
              />
              <HubRow
                icon="package"
                title="Vendor categories (BOQ heads)"
                meta={String(snap.vendorCategoriesCount)}
                onPress={() => openSubView('vendorCats')}
              />
              <HubRow
                icon="calendar"
                title="Stages"
                meta={`${snap.stagesCount} · with cadence`}
                onPress={() => openSubView('stages')}
              />
              <HubRow
                icon="sliders"
                title="Payment terms · units"
                meta={`${snap.paymentTermsCount} · ${unitCodeSummary}`}
                onPress={() => openSubView('paymentUnits')}
              />
            </View>

            {isAdmin && pendingOther.length > 0 ? (
              <Pressable onPress={() => setOtherModalOpen(true)}>
                <V101Card accentLeft={Colors.amber}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title}>Queued &quot;Other&quot; entries from leads</Text>
                      <Text style={styles.sub}>
                        Reps typed custom equipment or plant types on leads — tap to add to master picklists.
                      </Text>
                    </View>
                    <TagPill label={`${pendingOther.length} queued`} tone="gld" />
                  </View>
                </V101Card>
              </Pressable>
            ) : null}

            <Pressable onPress={() => router.push('/(app)/sync')}>
              <V101Card highlight>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>Sync &amp; offline cache</Text>
                    <Text style={styles.sub}>
                      {`${formatRelativeSyncAge(snap.syncedAt)} · ${snap.leadsTotal} leads · ${snap.vendorsTotal} vendors · ${snap.itemsTotal} items`}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={Colors.textMuted} />
                </View>
              </V101Card>
            </Pressable>

            <Pressable onPress={() => openSubView('allTypes')}>
              <V101Card>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>All 37 master types</Text>
                    <Text style={styles.sub}>
                      Browse departments, designations, leave types, tax rates, currencies, usage &amp; audit history
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={Colors.textMuted} />
                </View>
              </V101Card>
            </Pressable>
          </View>
        ) : null}

        {/* ── VIEW 2: PLANT TYPE → EQUIPMENT (Images 1 & 2 Screens 2 & 6) ─── */}
        {view === 'plantEquip' && snap ? (
          <View>
            <Text style={styles.eyebrow}>
              {`${filteredPrimaryPlants.length} PLANT TYPES · ${snap.mappingCount} EQUIPMENT ENTRIES · ${formatRelativeSyncAge(snap.syncedAt).toUpperCase()}`}
            </Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="Search plant type…"
              />
            </View>
            {filteredPrimaryPlants.map((plant, idx) => {
              const eqRows = mappingsByPlant.get(plant.id) || [];
              const isExtendedEnabled = Number(plant.sortOrder ?? 0) >= 23;
              return (
                <FoldableCard
                  key={plant.id}
                  title={plant.name || plant.code || plant.id}
                  rightMeta={isExtendedEnabled ? `${eqRows.length} · extended` : `${eqRows.length}`}
                  defaultCollapsed={false}
                >
                  <View style={styles.pillWrap}>
                    {eqRows.map(({ mapping, equip }) => (
                      <View key={mapping.id} style={styles.eqPill}>
                        <Text style={styles.eqPillTxt}>{equip.name || equip.code}</Text>
                        {isAdmin ? (
                          <Pressable
                            hitSlop={6}
                            onPress={() => void handleToggleActive('plant-equipment-mappings', mapping)}
                          >
                            <Text style={styles.eqPillX}>×</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                    {eqRows.length === 0 ? (
                      <Text style={styles.sub}>No equipment mapped yet.</Text>
                    ) : null}
                    {isAdmin ? (
                      <Pressable
                        style={styles.addPill}
                        onPress={() => setMapPlantTarget(plant)}
                      >
                        <Text style={styles.addPillTxt}>+ Add</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {isAdmin ? (
                    <View style={styles.actionRow}>
                      <PrimaryButton
                        small
                        variant="outline"
                        label="Edit"
                        onPress={() => openEditorModal('plant-types', plant)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="Usage"
                        onPress={() => void openInspector('plant-types', plant)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="↑"
                        disabled={!!qNorm || idx === 0}
                        onPress={() => void handleReorder('plant-types', filteredPrimaryPlants, idx, -1)}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="↓"
                        disabled={!!qNorm || idx === filteredPrimaryPlants.length - 1}
                        onPress={() => void handleReorder('plant-types', filteredPrimaryPlants, idx, 1)}
                      />
                    </View>
                  ) : null}
                </FoldableCard>
              );
            })}
            {!qNorm || 'other'.includes(qNorm) ? (
              <V101Card>
                <Text style={styles.title}>{plantGroups.otherPlant?.name || 'Other'}</Text>
                <Text style={styles.sub}>
                  You type the industry and equipment on the lead form; custom entries are queued for Admin to add to the master.
                </Text>
              </V101Card>
            ) : null}
          </View>
        ) : null}

        {/* ── VIEW 3: MORE PLANT TYPES (Image 1 Screen 3) ─────────────────── */}
        {view === 'morePlants' && snap ? (
          <View>
            <Text style={styles.eyebrow}>
              {`${snap.morePlantsCount} EXTENDED — ${snap.activeMorePlantsCount > 0 ? `${snap.activeMorePlantsCount} ENABLED` : 'ADMIN CAN ENABLE'}`}
            </Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="Search extended plant types…"
              />
            </View>
            {filteredMorePlants.length === 0 ? (
              <V101Card>
                <Text style={styles.sub}>No extended plant types match your search.</Text>
              </V101Card>
            ) : (
              filteredMorePlants.map(plant => {
                const eqRows = mappingsByPlant.get(plant.id) || [];
                const enabled = plant.active !== false;
                return (
                  <FoldableCard
                    key={plant.id}
                    title={plant.name || plant.code || plant.id}
                    rightMeta={enabled ? 'Enabled' : 'Disabled'}
                    defaultCollapsed={false}
                  >
                    <View style={styles.pillWrap}>
                      {eqRows.map(({ mapping, equip }) => (
                        <View key={mapping.id} style={styles.eqPill}>
                          <Text style={styles.eqPillTxt}>{equip.name || equip.code}</Text>
                          {isAdmin ? (
                            <Pressable
                              hitSlop={6}
                              onPress={() => void handleToggleActive('plant-equipment-mappings', mapping)}
                            >
                              <Text style={styles.eqPillX}>×</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ))}
                      {isAdmin ? (
                        <Pressable
                          style={styles.addPill}
                          onPress={() => setMapPlantTarget(plant)}
                        >
                          <Text style={styles.addPillTxt}>+ Add</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {isAdmin ? (
                      <View style={styles.actionRow}>
                        <PrimaryButton
                          small
                          variant={enabled ? 'outline' : 'primary'}
                          label={enabled ? 'Disable in picker' : 'Enable in Lead picker'}
                          onPress={() => void handleToggleActive('plant-types', plant)}
                          style={{ flex: 2 }}
                        />
                        <PrimaryButton
                          small
                          variant="outline"
                          label="Edit"
                          onPress={() => openEditorModal('plant-types', plant)}
                          style={{ flex: 1 }}
                        />
                      </View>
                    ) : null}
                  </FoldableCard>
                );
              })
            )}
          </View>
        ) : null}

        {/* ── VIEW 4: EQUIPMENT MASTER (Image 1 Screen 4) ────────────────── */}
        {view === 'equipMaster' && snap ? (
          <View>
            <Text style={styles.eyebrow}>{`${snap.equipmentCount} ITEMS + OTHER`}</Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="Search equipment, fuel or gas-side change…"
              />
            </View>
            {isAdmin ? (
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                <FilterChip
                  label={showInactive ? 'Showing inactive' : 'Hide inactive'}
                  active={showInactive}
                  onPress={() => setShowInactive(v => !v)}
                />
              </View>
            ) : null}

            {isAdmin && pendingOtherEquip.length > 0 ? (
              <V101Card accentLeft={Colors.amber}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{`Queued from leads ("Other") · ${pendingOtherEquip.length}`}</Text>
                  <TagPill label="Action needed" tone="gld" />
                </View>
                {pendingOtherEquip.slice(0, 5).map(item => (
                  <View key={item.name} style={styles.queueItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.barTitle}>{item.name}</Text>
                      <Text style={styles.sub}>
                        {`${item.leadCount} lead(s)${item.sampleCompanyName ? ` · e.g. ${item.sampleCompanyName}` : ''}`}
                      </Text>
                    </View>
                    <PrimaryButton
                      small
                      variant="outline"
                      label="+ Add to master"
                      onPress={() =>
                        openEditorModal('equipment-types', null, {
                          name: item.name,
                          suggestedPlantTypeId: item.suggestedPlantTypeId,
                        })
                      }
                    />
                  </View>
                ))}
              </V101Card>
            ) : null}

            {groupedEquipment.map(([groupName, rows]) => (
              <View key={groupName}>
                <Text style={styles.greenGroupHdr}>{groupName}</Text>
                {rows.map((item, idx) => {
                  const spec = item.specificationFields || {};
                  const inactive = item.active === false;
                  return (
                    <FoldableCard
                      key={item.id}
                      title={item.name || item.code || item.id}
                      rightMeta={inactive ? 'Inactive' : undefined}
                      defaultCollapsed={false}
                      accentLeft={inactive ? Colors.textLight : undefined}
                    >
                      <Text style={styles.monoSub}>{`Today's fuel: ${spec.typicalFuel || '—'}`}</Text>
                      <Text style={styles.sub}>{`Gas-side change: ${spec.gasSideChange || '—'}`}</Text>
                      {isAdmin ? (
                        <View style={styles.actionRow}>
                          <PrimaryButton
                            small
                            variant="outline"
                            label="Edit"
                            onPress={() => openEditorModal('equipment-types', item)}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="outline"
                            label="Usage"
                            onPress={() => void openInspector('equipment-types', item)}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="outline"
                            label={inactive ? 'Enable' : 'Disable'}
                            onPress={() => void handleToggleActive('equipment-types', item)}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="outline"
                            label="↑"
                            disabled={!!qNorm || idx === 0}
                            onPress={() => void handleReorder('equipment-types', rows, idx, -1)}
                          />
                          <PrimaryButton
                            small
                            variant="outline"
                            label="↓"
                            disabled={!!qNorm || idx === rows.length - 1}
                            onPress={() => void handleReorder('equipment-types', rows, idx, 1)}
                          />
                        </View>
                      ) : null}
                    </FoldableCard>
                  );
                })}
              </View>
            ))}
          </View>
        ) : null}

        {/* ── VIEW 5: FUEL MASTER (Image 2 Screen 5) ─────────────────────── */}
        {view === 'fuelMaster' && snap ? (
          <View>
            <Text style={styles.eyebrow}>
              {`${snap.fuelCount} FUELS · ${snap.fuelEstimateCount} WITH AN ESTIMATE`}
            </Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search fuel or group…" />
            </View>
            {isAdmin ? (
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                <FilterChip
                  label={showInactive ? 'Showing inactive' : 'Hide inactive'}
                  active={showInactive}
                  onPress={() => setShowInactive(v => !v)}
                />
              </View>
            ) : null}

            {fuelRows.map(({ raw, display }, idx) => {
              const tone = display.groupCode.includes('solid')
                ? 'gld'
                : display.groupCode.includes('liquid')
                  ? 'blue'
                  : 'gry';
              return (
                <V101Card key={raw.id}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>{display.name}</Text>
                    <TagPill label={display.groupName} tone={tone} />
                  </View>
                  {display.note ? <Text style={[styles.sub, { marginBottom: 4 }]}>{display.note}</Text> : null}
                  <View style={{ marginTop: 4 }}>
                    <CompactKvRow label="Unit" value={display.unitCode} />
                    <CompactKvRow label="NCV kcal/kg" value={display.ncv} mono />
                    <CompactKvRow label="Density" value={display.density} mono />
                    <CompactKvRow label="Comb. eff." value={display.effPct} mono />
                    <CompactKvRow label="kg LPG / unit" value={display.lpgPerUnit} mono />
                    <CompactKvRow label="Benchmark ₹/unit" value={display.benchmarkPrice} mono />
                    <CompactKvRow label="Adder ₹/unit" value={display.adderPerUnit} mono />
                    <CompactKvRow label="CO₂ kg/unit" value={display.co2PerUnit} mono />
                    <CompactKvRow label="Basis" value={display.basisLabel} />
                  </View>
                  {isAdmin ? (
                    <View style={styles.actionRow}>
                      <PrimaryButton
                        small
                        variant="outline"
                        label="Edit"
                        onPress={() => openEditorModal('fuels', raw)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="Usage"
                        onPress={() => void openInspector('fuels', raw)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label={raw.active === false ? 'Enable' : 'Disable'}
                        onPress={() => void handleToggleActive('fuels', raw)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="↑"
                        disabled={!!qNorm || idx === 0}
                        onPress={() => void handleReorder('fuels', fuelRows.map(x => x.raw), idx, -1)}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="↓"
                        disabled={!!qNorm || idx === fuelRows.length - 1}
                        onPress={() => void handleReorder('fuels', fuelRows.map(x => x.raw), idx, 1)}
                      />
                    </View>
                  ) : null}
                </V101Card>
              );
            })}
          </View>
        ) : null}

        {/* ── VIEW 6: VENDOR CATEGORIES (BOQ HEADS) ──────────────────────── */}
        {view === 'vendorCats' && snap ? (
          <View>
            <Text style={styles.eyebrow}>{`${snap.vendorCategoriesCount} VENDOR CATEGORIES (BOQ HEADS)`}</Text>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Search BOQ heads…" />
            {snap.vendorCategories
              .filter(c => !qNorm || `${c.name || ''} ${c.code || ''}`.toLowerCase().includes(qNorm))
              .map(cat => (
                <V101Card key={cat.id}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>{cat.name || cat.code || cat.id}</Text>
                    <TagPill label={cat.active === false ? 'Inactive' : 'Active'} tone={cat.active === false ? 'gry' : 'grn'} />
                  </View>
                  {cat.code ? <Text style={styles.sub}>{cat.code}</Text> : null}
                  {isAdmin ? (
                    <View style={styles.actionRow}>
                      <PrimaryButton small variant="outline" label="Edit" onPress={() => openEditorModal('vendor-categories', cat)} style={{ flex: 1 }} />
                      <PrimaryButton small variant="outline" label="Usage" onPress={() => void openInspector('vendor-categories', cat)} style={{ flex: 1 }} />
                      <PrimaryButton small variant="outline" label={cat.active === false ? 'Enable' : 'Disable'} onPress={() => void handleToggleActive('vendor-categories', cat)} style={{ flex: 1 }} />
                    </View>
                  ) : null}
                </V101Card>
              ))}
            <PrimaryButton variant="outline" label="Open Vendors ›" onPress={() => router.push('/(app)/vendors')} />
          </View>
        ) : null}

        {/* ── VIEW 7: STAGES & FOLLOW-UP CADENCE ─────────────────────────── */}
        {view === 'stages' && snap ? (
          <View>
            <Text style={styles.eyebrow}>{`${snap.stagesCount} STAGES · WITH CADENCE`}</Text>
            {snap.leadStages.map((st, idx) => {
              const days = followUpDaysByStage.get(st.id) ?? st.followUpDays;
              return (
                <V101Card key={st.id}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>{st.name || st.code || st.id}</Text>
                    <TagPill label={st.closesLead ? 'Closing' : 'Active stage'} tone={st.closesLead ? 'gry' : 'grn'} />
                  </View>
                  <KvRow label="Follow-up cadence" value={st.closesLead ? 'Closed (stops follow-ups)' : `${days ?? '—'} days`} mono />
                  <KvRow label="Stage points" value={st.points != null ? `${st.points} pts` : '—'} mono last />
                  {isAdmin ? (
                    <View style={styles.actionRow}>
                      <PrimaryButton small variant="outline" label="Edit" onPress={() => openEditorModal('lead-stages', st)} style={{ flex: 1 }} />
                      <PrimaryButton small variant="outline" label="Usage" onPress={() => void openInspector('lead-stages', st)} style={{ flex: 1 }} />
                      <PrimaryButton small variant="outline" label="↑" disabled={idx === 0} onPress={() => void handleReorder('lead-stages', snap.leadStages, idx, -1)} />
                      <PrimaryButton small variant="outline" label="↓" disabled={idx === snap.leadStages.length - 1} onPress={() => void handleReorder('lead-stages', snap.leadStages, idx, 1)} />
                    </View>
                  ) : null}
                </V101Card>
              );
            })}
            <PrimaryButton variant="outline" label="Edit cadence in Priority parameters ›" onPress={() => router.push('/(app)/priority')} />
          </View>
        ) : null}

        {/* ── VIEW 8: PAYMENT TERMS & UNITS ──────────────────────────────── */}
        {view === 'paymentUnits' && snap ? (
          <View>
            <SectionLabel>{`Payment terms · ${snap.paymentTerms.length}`}</SectionLabel>
            {snap.paymentTerms.map(pt => (
              <V101Card key={pt.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{pt.name || pt.code || pt.id}</Text>
                  <TagPill label={pt.days != null ? `${pt.days} d` : 'Term'} tone="blue" />
                </View>
                {pt.text ? <Text style={styles.sub}>{pt.text}</Text> : null}
                {isAdmin ? (
                  <View style={styles.actionRow}>
                    <PrimaryButton small variant="outline" label="Edit" onPress={() => openEditorModal('payment-terms', pt)} style={{ flex: 1 }} />
                    <PrimaryButton small variant="outline" label={pt.active === false ? 'Enable' : 'Disable'} onPress={() => void handleToggleActive('payment-terms', pt)} style={{ flex: 1 }} />
                  </View>
                ) : null}
              </V101Card>
            ))}
            {isAdmin ? (
              <PrimaryButton small variant="outline" icon="plus" label="Add payment term" onPress={() => openEditorModal('payment-terms')} style={{ marginBottom: 12 }} />
            ) : null}

            <SectionLabel>{`Measurement units · ${snap.units.length}`}</SectionLabel>
            {snap.units.map(u => (
              <V101Card key={u.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{`${u.name || u.code} (${u.code || ''})`}</Text>
                  <TagPill label={String(u.dimension || 'unit')} tone="grn" />
                </View>
                <KvRow label="Base / multiplier" value={u.baseUnitCode ? `${u.conversionMultiplier ?? 1} × ${u.baseUnitCode}` : String(u.conversionMultiplier ?? 1)} mono last />
                {isAdmin ? (
                  <View style={styles.actionRow}>
                    <PrimaryButton small variant="outline" label="Edit" onPress={() => openEditorModal('units', u)} style={{ flex: 1 }} />
                    <PrimaryButton small variant="outline" label="Usage" onPress={() => void openInspector('units', u)} style={{ flex: 1 }} />
                  </View>
                ) : null}
              </V101Card>
            ))}
            {isAdmin ? (
              <PrimaryButton small variant="outline" icon="plus" label="Add unit" onPress={() => openEditorModal('units')} />
            ) : null}
          </View>
        ) : null}

        {/* ── VIEW 9: ALL 37 MASTER TYPES DIRECTORY ──────────────────────── */}
        {view === 'allTypes' ? (
          <View>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Search all 37 master types…" />
            {typesQuery.isPending ? (
              <ActivityIndicator color={Colors.primary} />
            ) : (
              MASTER_TYPE_CATALOG.filter(
                item => !qNorm || `${item.label} ${item.type} ${item.group}`.toLowerCase().includes(qNorm),
              ).map(item => (
                <Pressable
                  key={item.type}
                  onPress={() => {
                    setSelectedType(item.type);
                    setQuery('');
                    setPage(1);
                    setView('allTypeList');
                  }}
                >
                  <V101Card>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.title}>{item.label}</Text>
                        <Text style={styles.sub}>{`${item.group} · /masters/${item.type}`}</Text>
                      </View>
                      <Feather name="chevron-right" size={16} color={Colors.textMuted} />
                    </View>
                  </V101Card>
                </Pressable>
              ))
            )}
          </View>
        ) : null}

        {view === 'allTypeList' && selectedType ? (
          <View>
            <SearchBar
              value={query}
              onChangeText={val => {
                setQuery(val);
                setPage(1);
              }}
              placeholder={`Search ${selectedType}…`}
            />
            {dirQuery.isPending ? (
              <ActivityIndicator color={Colors.primary} />
            ) : dirQuery.isError ? (
              <V101Card>
                <Text style={styles.sub}>
                  {dirQuery.error instanceof Error ? dirQuery.error.message : 'Unable to load records.'}
                </Text>
                <PrimaryButton small label="Retry" onPress={() => void dirQuery.refetch()} style={{ marginTop: 8 }} />
              </V101Card>
            ) : (
              <>
                <Text style={styles.countMeta}>{`${dirQuery.data.meta.total} record(s)`}</Text>
                {dirQuery.data.data.map(item => (
                  <V101Card key={item.id}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.title}>{item.name || item.text || item.code || item.id}</Text>
                      <TagPill label={item.active === false ? 'Inactive' : 'Active'} tone={item.active === false ? 'gry' : 'grn'} />
                    </View>
                    {item.code ? <Text style={styles.sub}>{item.code}</Text> : null}
                    {isAdmin ? (
                      <View style={styles.actionRow}>
                        <PrimaryButton small variant="outline" label="Edit" onPress={() => openEditorModal(selectedType, item)} style={{ flex: 1 }} />
                        <PrimaryButton small variant="outline" label="Usage & History" onPress={() => void openInspector(selectedType, item)} style={{ flex: 1 }} />
                        <PrimaryButton small variant="outline" label={item.active === false ? 'Enable' : 'Disable'} onPress={() => void handleToggleActive(selectedType, item)} style={{ flex: 1 }} />
                      </View>
                    ) : null}
                  </V101Card>
                ))}
                <View style={styles.rowBetween}>
                  <Text style={styles.linkTxt} onPress={() => page > 1 && setPage(p => p - 1)}>
                    {page > 1 ? '‹ Previous' : ''}
                  </Text>
                  <Text style={styles.countMeta}>{`Page ${page}`}</Text>
                  <Text
                    style={styles.linkTxt}
                    onPress={() => {
                      if (page * dirQuery.data.meta.pageSize < dirQuery.data.meta.total) setPage(p => p + 1);
                    }}
                  >
                    {page * dirQuery.data.meta.pageSize < dirQuery.data.meta.total ? 'Next ›' : ''}
                  </Text>
                </View>
              </>
            )}
          </View>
        ) : null}
      </ScrollView>

      {isAdmin && activeFabType ? (
        <FloatingFab onPress={() => openEditorModal(activeFabType)} />
      ) : null}

      {/* Equipment Mapping Picker for Plant Types */}
      <PickerSheet
        visible={!!mapPlantTarget}
        title={mapPlantTarget ? `Add equipment · ${mapPlantTarget.name}` : 'Map equipment'}
        selected=""
        options={(snap?.equipmentTypes || [])
          .filter(e => {
            if (e.active === false) return false;
            const mappedIds = new Set((mappingsByPlant.get(mapPlantTarget?.id || '') || []).map(x => x.equip.id));
            return !mappedIds.has(e.id);
          })
          .map(e => ({ value: e.id, label: e.name || e.code || e.id }))}
        onSelect={eqId => {
          const target = mapPlantTarget;
          setMapPlantTarget(null);
          if (target) void handleMapEquipment(target, eqId);
        }}
        onClose={() => setMapPlantTarget(null)}
      />

      {/* Group / FuelGroup / Unit Pickers for Create/Edit Modal */}
      <PickerSheet
        visible={pickerKind === 'specGroup'}
        title="Equipment group"
        selected={fSpecGroup}
        options={EQUIP_GROUPS.map(g => ({ value: g, label: g }))}
        onSelect={v => {
          setFSpecGroup(v);
          setPickerKind(null);
        }}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'fuelGroup'}
        title="Fuel group"
        selected={fFuelGroupId}
        options={(snap?.fuelGroups || []).map(g => ({ value: g.id, label: g.name || g.code || g.id }))}
        onSelect={v => {
          setFFuelGroupId(v);
          setPickerKind(null);
        }}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'fuelUnit'}
        title="Fuel measurement unit"
        selected={fUnitId}
        options={(snap?.units || []).map(u => ({ value: u.id, label: `${u.name || u.code} (${u.code || ''})` }))}
        onSelect={v => {
          setFUnitId(v);
          setPickerKind(null);
        }}
        onClose={() => setPickerKind(null)}
      />

      {/* Schema-Driven Admin Add/Edit Modal */}
      <Modal visible={editorOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditorOpen(false)}>
        <View style={styles.screen}>
          <V101Header
            title={editingItem ? `Edit · ${editingItem.name || editorType}` : `Add · ${editorType}`}
            showBack
            onBack={() => setEditorOpen(false)}
            showBell={false}
            showAvatar={false}
          />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.lbl}>NAME *</Text>
            <TextInput style={styles.input} value={fName} onChangeText={setFName} placeholder="Display name" />

            <Text style={styles.lbl}>CODE</Text>
            <TextInput style={styles.input} value={fCode} onChangeText={setFCode} placeholder="Auto-generated if blank" />

            {editorType === 'equipment-types' ? (
              <>
                <Text style={styles.lbl}>EQUIPMENT GROUP</Text>
                <Pressable style={styles.selectBox} onPress={() => setPickerKind('specGroup')}>
                  <Text style={styles.selectTxt}>{fSpecGroup}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
                <Text style={styles.lbl}>TODAY&apos;S FUEL (TYPICAL)</Text>
                <TextInput style={styles.input} value={fTypicalFuel} onChangeText={setFTypicalFuel} placeholder="e.g. FO · LDO · HSD" />
                <Text style={styles.lbl}>GAS-SIDE CHANGE</Text>
                <TextInput
                  style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                  multiline
                  value={fGasChange}
                  onChangeText={setFGasChange}
                  placeholder="Gas burner + gas train; pre-heater removed"
                />
              </>
            ) : null}

            {editorType === 'fuels' ? (
              <>
                <Text style={styles.lbl}>FUEL GROUP *</Text>
                <Pressable style={styles.selectBox} onPress={() => setPickerKind('fuelGroup')}>
                  <Text style={styles.selectTxt}>
                    {snap?.fuelGroups.find(g => g.id === fFuelGroupId)?.name || 'Choose fuel group'}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
                <Text style={styles.lbl}>UNIT *</Text>
                <Pressable style={styles.selectBox} onPress={() => setPickerKind('fuelUnit')}>
                  <Text style={styles.selectTxt}>
                    {snap?.units.find(u => u.id === fUnitId)?.code || snap?.units.find(u => u.id === fUnitId)?.name || 'Choose unit'}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
                <Text style={styles.lbl}>NCV (KCAL / KG)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fNcv} onChangeText={setFNcv} placeholder="9000" />
                <Text style={styles.lbl}>DENSITY</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fDensity} onChangeText={setFDensity} placeholder="1.00" />
                <Text style={styles.lbl}>COMBUSTION EFFICIENCY (%)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fEffPct} onChangeText={setFEffPct} placeholder="78" />
                <Text style={styles.lbl}>KG LPG / UNIT</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fLpgFactor} onChangeText={setFLpgFactor} placeholder="0.600" />
                <Text style={styles.lbl}>CO2 KG / UNIT</Text>
                <TextInput style={styles.input} value={fCo2Factor} onChangeText={setFCo2Factor} placeholder="3.100" />
                <Text style={styles.lbl}>FIT SCORE POINTS</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fScorePoints} onChangeText={setFScorePoints} placeholder="13" />
              </>
            ) : null}

            {editorType === 'lead-stages' ? (
              <>
                <Text style={styles.lbl}>FOLLOW-UP CADENCE (DAYS)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fFollowUpDays} onChangeText={setFFollowUpDays} placeholder="3" />
                <Text style={styles.lbl}>STAGE POINTS</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fPoints} onChangeText={setFPoints} placeholder="10" />
              </>
            ) : null}

            {editorType === 'payment-terms' ? (
              <>
                <Text style={styles.lbl}>DAYS</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fDays} onChangeText={setFDays} placeholder="15" />
                <Text style={styles.lbl}>WORDING</Text>
                <TextInput style={styles.input} value={fText} onChangeText={setFText} placeholder="15 days credit from delivery" />
              </>
            ) : null}

            {editorType === 'units' ? (
              <>
                <Text style={styles.lbl}>DIMENSION *</Text>
                <TextInput style={styles.input} value={fDimension} onChangeText={setFDimension} placeholder="volume / mass / energy / count" />
                <Text style={styles.lbl}>BASE UNIT CODE</Text>
                <TextInput style={styles.input} value={fBaseUnitCode} onChangeText={setFBaseUnitCode} placeholder="L" />
                <Text style={styles.lbl}>CONVERSION MULTIPLIER</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fMultiplier} onChangeText={setFMultiplier} placeholder="1" />
              </>
            ) : null}

            {editorType === 'cylinder-types' ? (
              <>
                <Text style={styles.lbl}>CAPACITY (KG) *</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fCapacityKg} onChangeText={setFCapacityKg} placeholder="19 or 47.5" />
              </>
            ) : null}

            {editorType === 'tax-rates' ? (
              <>
                <Text style={styles.lbl}>PERCENT (%) *</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fPercent} onChangeText={setFPercent} placeholder="18" />
              </>
            ) : null}

            {editorType === 'task-priorities' ? (
              <>
                <Text style={styles.lbl}>RANK *</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fRank} onChangeText={setFRank} placeholder="1" />
              </>
            ) : null}

            {editorType === 'currencies' ? (
              <>
                <Text style={styles.lbl}>SYMBOL *</Text>
                <TextInput style={styles.input} value={fSymbol} onChangeText={setFSymbol} placeholder="₹" />
                <Text style={styles.lbl}>DECIMAL PLACES *</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fDecimalPlaces} onChangeText={setFDecimalPlaces} placeholder="2" />
              </>
            ) : null}

            {editorType === 'warranty-terms' || editorType === 'contract-terms' ? (
              <>
                <Text style={styles.lbl}>TERMS TEXT *</Text>
                <TextInput style={[styles.input, { minHeight: 72 }]} multiline value={fText} onChangeText={setFText} placeholder="Contract or warranty clause" />
              </>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <PrimaryButton variant="outline" label="Cancel" onPress={() => setEditorOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton label={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={() => void handleSaveEditor()} style={{ flex: 2 }} />
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Admin Queue Modal for Rep-Submitted "Other" Equipment / Plant Types */}
      <Modal visible={otherModalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOtherModalOpen(false)}>
        <View style={styles.screen}>
          <V101Header
            title='Queued "Other" entries'
            showBack
            onBack={() => setOtherModalOpen(false)}
            showBell={false}
            showAvatar={false}
          />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <BreadcrumbBar parts={['More', 'Admin', 'Masters', 'Queued Other']} />
            <Text style={[styles.sub, { marginBottom: 10 }]}>
              Custom plant types or equipment typed under &quot;Other&quot; on Leads appear here so Admin can promote them to master picklists.
            </Text>
            {pendingOther.length === 0 ? (
              <V101Card>
                <Text style={styles.sub}>No unmapped &quot;Other&quot; entries pending.</Text>
              </V101Card>
            ) : (
              pendingOther.map(item => (
                <V101Card key={`${item.kind}-${item.name}`}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>{item.name}</Text>
                    <TagPill label={item.kind === 'plant' ? 'Plant type' : 'Equipment'} tone={item.kind === 'plant' ? 'blue' : 'grn'} />
                  </View>
                  <Text style={styles.sub}>
                    {`${item.leadCount} lead(s)${item.sampleCompanyName ? ` · e.g. ${item.sampleCompanyName}` : ''}${item.suggestedPlantName ? ` · ${item.suggestedPlantName}` : ''}`}
                  </Text>
                  <PrimaryButton
                    small
                    label={item.kind === 'plant' ? '+ Add to Plant types' : '+ Add & map equipment'}
                    onPress={() =>
                      openEditorModal(item.kind === 'plant' ? 'plant-types' : 'equipment-types', null, {
                        name: item.name,
                        suggestedPlantTypeId: item.kind === 'equipment' ? item.suggestedPlantTypeId : undefined,
                      })
                    }
                    style={{ marginTop: 10 }}
                  />
                </V101Card>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Usage & History Inspector Modal */}
      <Modal visible={!!inspector} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setInspector(null)}>
        <View style={styles.screen}>
          <V101Header
            title={`Usage · ${inspector?.record?.name || inspector?.record?.code || ''}`}
            showBack
            onBack={() => setInspector(null)}
            showBell={false}
            showAvatar={false}
          />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {inspector?.loading ? (
              <ActivityIndicator color={Colors.primary} />
            ) : inspector?.error ? (
              <V101Card>
                <Text style={styles.sub}>{inspector.error}</Text>
              </V101Card>
            ) : inspector ? (
              <>
                <SectionLabel>{`Referenced by (${inspector.references.length})`}</SectionLabel>
                <V101Card>
                  {inspector.references.length === 0 ? (
                    <Text style={styles.sub}>No active records reference this item.</Text>
                  ) : (
                    inspector.references.slice(0, 20).map((r, i) => (
                      <KvRow key={`${r.kind}-${r.id}-${i}`} label={r.kind} value={r.label} last={i === Math.min(19, inspector.references.length - 1)} />
                    ))
                  )}
                </V101Card>

                <SectionLabel>{`Audit history (${inspector.history.length})`}</SectionLabel>
                <V101Card>
                  {inspector.history.length === 0 ? (
                    <Text style={styles.sub}>No audit events recorded yet.</Text>
                  ) : (
                    inspector.history.slice(0, 20).map((h, i) => (
                      <KvRow
                        key={h.id || String(i)}
                        label={`${h.actionCode || 'change'}${h.actorName ? ` · ${h.actorName}` : ''}`}
                        value={h.createdAt ? h.createdAt.slice(0, 16).replace('T', ' ') : '—'}
                        last={i === Math.min(19, inspector.history.length - 1)}
                      />
                    ))
                  )}
                </V101Card>
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function CompactKvRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={styles.compactKv}>
      <Text style={styles.compactKvLbl}>{label}</Text>
      <Text style={[styles.compactKvVal, mono && { fontFamily: FontFamily.monoMedium }]}>
        {value}
      </Text>
    </View>
  );
}

function HubRow({
  icon,
  title,
  meta,
  last,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  meta: string;
  last?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.hubRow, last && { borderBottomWidth: 0 }]} onPress={onPress}>
      <Feather name={icon} size={14} color={Colors.text} style={{ marginRight: 9 }} />
      <Text style={styles.hubLabel}>{title}</Text>
      <Text style={styles.hubMeta} numberOfLines={1}>{meta}</Text>
      <Feather name="chevron-right" size={13} color={Colors.textMuted} />
    </Pressable>
  );
}

function PreviewMastersScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';
  const [view, setView] = useState<MastersView>('hub');
  const [query, setQuery] = useState('');

  const p1Cards = useMemo(() => {
    const cards = V101_MASTERS_SEED.phones.find(p => p.idx === 1)?.cards || [];
    const q = query.trim().toLowerCase();
    return q ? cards.filter(c => c.raw.toLowerCase().includes(q)) : cards;
  }, [query]);

  const p2Cards = useMemo(() => {
    const cards = V101_MASTERS_SEED.phones.find(p => p.idx === 2)?.cards || [];
    const q = query.trim().toLowerCase();
    return q ? cards.filter(c => c.raw.toLowerCase().includes(q)) : cards;
  }, [query]);

  const eqCards = useMemo(() => {
    const cards = V101_MASTERS_SEED.phones.find(p => p.idx === 3)?.cards || [];
    const q = query.trim().toLowerCase();
    return q ? cards.filter(c => c.raw.toLowerCase().includes(q)) : cards;
  }, [query]);

  const fuelCards = useMemo(() => {
    const cards = V101_MASTERS_SEED.phones.find(p => p.idx === 4)?.cards || [];
    const q = query.trim().toLowerCase();
    return q ? cards.filter(c => c.raw.toLowerCase().includes(q)) : cards;
  }, [query]);

  return (
    <View style={styles.screen}>
      <V101Header
        title={
          view === 'plantEquip'
            ? 'Plant type → equipment'
            : view === 'morePlants'
              ? 'More plant types'
              : view === 'equipMaster'
                ? 'Equipment master'
                : view === 'fuelMaster'
                  ? 'Fuel master'
                  : view === 'vendorCats'
                    ? 'Vendor categories'
                    : view === 'stages'
                      ? 'Stages'
                      : view === 'paymentUnits'
                        ? 'Payment terms · units'
                        : 'Masters'
        }
        showBack
        onBack={() => (view === 'hub' ? router.back() : setView('hub'))}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar
          parts={isAdmin ? ['More', 'Admin', 'Masters'] : ['More', 'Masters']}
        />

        {view === 'hub' ? (
          <>
            <Text style={styles.eyebrow}>READ-ONLY · EDITED BY ADMIN ON THE WEB</Text>
            <View style={styles.hubList}>
              <HubRow icon="trending-up" title="Plant type — main equipment" meta="22 plant types + Other" onPress={() => setView('plantEquip')} />
              <HubRow icon="layers" title="More plant types" meta="37 · Admin-enabled" onPress={() => setView('morePlants')} />
              <HubRow icon="check-square" title="Equipment master" meta="39 items + Other" onPress={() => setView('equipMaster')} />
              <HubRow icon="file-text" title="Fuel master" meta="32 fuels · 27 with an estimate" onPress={() => setView('fuelMaster')} />
              <HubRow icon="truck" title="Items (Zoho)" meta={`${V101_MASTER_ITEMS.length} · 17 categories`} onPress={() => router.push('/(app)/items')} />
              <HubRow icon="package" title="Vendor categories (BOQ heads)" meta="14" onPress={() => setView('vendorCats')} />
              <HubRow icon="calendar" title="Stages" meta="9 · with cadence" onPress={() => setView('stages')} />
              <HubRow icon="sliders" title="Payment terms · units" meta="6 · L · KL · kg · MT · No." onPress={() => setView('paymentUnits')} />
            </View>
            <Pressable style={{ marginTop: 12 }} onPress={() => router.push('/(app)/sync')}>
              <V101Card highlight>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>Sync &amp; offline</Text>
                    <Text style={styles.sub}>Synced 2 min ago · queue &amp; storage</Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={Colors.textMuted} />
                </View>
              </V101Card>
            </Pressable>
          </>
        ) : null}

        {view === 'plantEquip' ? (
          <>
            <Text style={styles.eyebrow}>22 PLANT TYPES · 304 EQUIPMENT ENTRIES · SYNCED 2 MIN AGO</Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search plant type…" />
            </View>
            {p1Cards.map((c, idx) => (
              <FoldableCard key={idx} title={c.title || 'Other'} defaultCollapsed={false}>
                <Text style={styles.sub}>{c.raw.replace(c.title, '').trim() || c.ps.join(', ')}</Text>
              </FoldableCard>
            ))}
          </>
        ) : null}

        {view === 'morePlants' ? (
          <>
            <Text style={styles.eyebrow}>37 EXTENDED — ADMIN CAN ENABLE</Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search more plant types…" />
            </View>
            {p2Cards.map((c, idx) => (
              <FoldableCard key={idx} title={c.title} defaultCollapsed={false}>
                <Text style={styles.sub}>{c.raw.replace(c.title, '').trim()}</Text>
              </FoldableCard>
            ))}
          </>
        ) : null}

        {view === 'equipMaster' ? (
          <>
            <Text style={styles.eyebrow}>39 ITEMS + OTHER</Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search equipment…" />
            </View>
            {eqCards.map((c, idx) => (
              <FoldableCard key={idx} title={c.raw.split('Today')[0]?.trim() || 'Equipment'} defaultCollapsed={false}>
                <Text style={styles.sub}>{c.ps[0] || c.raw}</Text>
              </FoldableCard>
            ))}
          </>
        ) : null}

        {view === 'fuelMaster' ? (
          <>
            <Text style={styles.eyebrow}>32 FUELS · 27 WITH AN ESTIMATE</Text>
            <View style={{ marginBottom: 10 }}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search fuel…" />
            </View>
            {fuelCards.map((c, idx) => {
              const gTag = c.tags[0] || 'Liquid';
              const gTone = /solid/i.test(gTag) ? 'gld' : /liquid/i.test(gTag) ? 'blue' : 'gry';
              return (
                <V101Card key={idx}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>
                      {c.raw.split('Liquid')[0]?.split('Solid')[0]?.split('Electric')[0]?.split('Gaseous')[0]?.trim()}
                    </Text>
                    <TagPill label={gTag} tone={gTone} />
                  </View>
                  <Text style={styles.sub}>{c.ps[0]}</Text>
                  <View style={{ marginTop: 4 }}>
                    {c.kvs.map(kv => (
                      <CompactKvRow key={kv[0]} label={kv[0]} value={kv[1]} mono />
                    ))}
                  </View>
                </V101Card>
              );
            })}
          </>
        ) : null}

        {view === 'vendorCats' ? (
          <V101Card>
            {PREVIEW_VENDOR_CATS.map((cat, i) => (
              <KvRow key={cat} label={cat} value="BOQ head" last={i === PREVIEW_VENDOR_CATS.length - 1} />
            ))}
          </V101Card>
        ) : null}

        {view === 'stages' ? (
          <V101Card>
            {PREVIEW_STAGES.map(([name, cad, pts], i) => (
              <KvRow key={name} label={name} value={`${cad} · ${pts} pts`} mono last={i === PREVIEW_STAGES.length - 1} />
            ))}
          </V101Card>
        ) : null}

        {view === 'paymentUnits' ? (
          <>
            <SectionLabel>Payment terms · 6</SectionLabel>
            <V101Card>
              {PREVIEW_PAYMENT_TERMS.map(([k, v], i) => (
                <KvRow key={k} label={k} value={v} last={i === PREVIEW_PAYMENT_TERMS.length - 1} />
              ))}
            </V101Card>
            <SectionLabel>Units</SectionLabel>
            <V101Card>
              {PREVIEW_UNITS.map(([k, v], i) => (
                <KvRow key={k} label={k} value={v} last={i === PREVIEW_UNITS.length - 1} />
              ))}
            </V101Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  eyebrow: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 8,
    marginTop: 2,
  },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  monoSub: { fontFamily: FontFamily.monoMedium, fontSize: 10.5, color: Colors.textMuted, marginTop: 3 },
  warnBanner: {
    backgroundColor: Colors.goldSoft,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  warnTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.amber },
  warnBody: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.amber, marginTop: 2 },
  greenGroupHdr: {
    fontFamily: FontFamily.semibold,
    fontSize: 12.5,
    color: Colors.primary,
    marginTop: 8,
    marginBottom: 6,
  },
  compactKv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
    gap: 10,
  },
  compactKvLbl: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  compactKvVal: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.text, textAlign: 'right' },
  countMeta: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted, marginBottom: 8 },
  linkTxt: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.primary },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, flex: 1 },
  barTitle: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  hubList: { marginBottom: 14 },
  hubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  hubLabel: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.textInk, flex: 1 },
  hubMeta: {
    fontFamily: FontFamily.medium,
    fontSize: 11.5,
    color: Colors.textMuted,
    maxWidth: '46%',
    textAlign: 'right',
    marginRight: 4,
  },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  eqPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#4A5E54',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  eqPillTxt: { fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.text },
  eqPillX: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.red, paddingLeft: 2 },
  addPill: {
    borderWidth: 1,
    borderColor: Colors.primary,
    borderStyle: 'dashed',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: Colors.primarySoft,
  },
  addPillTxt: { fontFamily: FontFamily.bold, fontSize: 11.5, color: Colors.primary },
  actionRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  queueItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  lbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.medium,
    fontSize: 13,
    color: Colors.text,
    marginBottom: 8,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  selectTxt: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text, flex: 1 },
});
