import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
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
import { File as ExpoFile, Paths as ExpoPaths } from 'expo-file-system';
import { useAuthStore } from '../../../src/auth/store';
import { canEditMasters, hasModuleAccess } from '../../../src/auth/roles';
import {
  Colors,
  FontFamily,
  Radius,
  formatDMY,
  formatLakhCrore,
  inr,
} from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import {
  FloatingFab,
  PrimaryButton,
  SearchBar,
  TagPill,
  toneForBand,
  toneForStage,
} from '../../../src/components/v101/V101UI';
import { PickerSheet, type SheetOption } from '../../../src/components/v101/V101Sheets';
import { personForRole, useV101Store, V101_OPTIONS, V101_TODAY } from '../../../src/v101/store';
import { calcRetailLead, calcTeaasLead } from '../../../src/v101/calcs';
import type { LeadSegment } from '../../../src/v101/types';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { getToday } from '../../../src/services/dashboard';
import {
  downloadAuthenticatedAnyFile,
  downloadAuthenticatedRouteFile,
  exportTables,
} from '../../../src/lib/exportTables';
import { uploadUploadedFile } from '../../../src/services/files';
import {
  commitLeadsImport,
  exportLeadsFile,
  formatEquipSummary,
  getLeadReferenceLookups,
  getLeadsImportTemplatePath,
  isClosedStage,
  listAllSegmentLeads,
  previewLeadsImport,
  resolveLeadTypeId,
  toNumber,
} from '../../../src/services/leads';

type SortKey =
  | 'score'
  | 'fu'
  | 'sav'
  | 'kg'
  | 'monthlyL'
  | 'dailyL'
  | 'lph'
  | 'kph'
  | 'cyl'
  | 'dealYr'
  | 'margin'
  | 'kcal'
  | 'steam'
  | 'tBill'
  | 'tSav'
  | 'stage'
  | 'name'
  | 'code'
  | 'city'
  | 'state'
  | 'plant'
  | 'fuel'
  | 'owner';
type PriorityChip = 'All' | 'High' | 'Medium' | 'Low' | 'Won';

const SEGMENTS: Array<{ key: LeadSegment; label: string }> = [
  { key: 'ind', label: 'Industrial' },
  { key: 'retail', label: 'Retail' },
  { key: 'teaas', label: 'TEaaS' },
];

const SORT_PILLS: Array<{ key: SortKey; label: string; segs?: LeadSegment[]; adminOnly?: boolean }> = [
  { key: 'score', label: 'Score' },
  { key: 'fu', label: 'Follow-up' },
  { key: 'name', label: 'Company' },
  { key: 'code', label: 'Code' },
  { key: 'stage', label: 'Stage' },
  { key: 'owner', label: 'Owner' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'plant', label: 'Plant / Biz' },
  { key: 'fuel', label: 'Fuel' },
  { key: 'sav', label: 'Saving / mo', segs: ['ind'] },
  { key: 'kg', label: 'LPG kg/mo', segs: ['ind'] },
  { key: 'kph', label: 'LPG kg/hr', segs: ['ind'] },
  { key: 'dailyL', label: 'Daily L', segs: ['ind'] },
  { key: 'monthlyL', label: 'Monthly L', segs: ['ind'] },
  { key: 'lph', label: 'Use L/hr', segs: ['ind'] },
  { key: 'cyl', label: 'Cyl / mo', segs: ['retail'] },
  { key: 'dealYr', label: 'Deal / yr', segs: ['retail'] },
  { key: 'margin', label: 'Margin / mo', segs: ['retail'], adminOnly: true },
  { key: 'kcal', label: 'Heat kcal/hr', segs: ['teaas'] },
  { key: 'steam', label: 'Steam kg/hr', segs: ['teaas'] },
  { key: 'tBill', label: 'TEaaS bill/mo', segs: ['teaas'] },
  { key: 'tSav', label: 'Saving / mo', segs: ['teaas'] },
];

const STATE_CHIPS_DEFAULT = ['All states', 'Telangana', 'Andhra Pradesh', 'Karnataka', 'Odisha', 'Maharashtra'];

type BoardLead = {
  id: string;
  code: string;
  seg: LeadSegment;
  name: string;
  equip: string;
  city: string;
  state: string;
  plant: string;
  contact: string;
  phone: string;
  notes: string;
  desig: string;
  fuel: string;
  stage: string;
  isClosed: boolean;
  isWon: boolean;
  followUpDate: string;
  owner: string;
  isMine: boolean;
  score: number;
  band: string;
  kgMo: number;
  savMo: number;
  wonKgMo: number;
  dailyL: number;
  monthlyL: number;
  hrs: number;
  lph: number;
  kph: number;
  hasOpenTask: boolean;
  cylMo: number;
  dealMo: number;
  dealYr: number;
  marginMo: number;
  linesSummary: string;
  kcal: number;
  steamKgHr: number;
  tBill: number;
  tSav: number | null;
};

export default function LeadsIndexScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewLeadsIndexScreen /> : <ServerLeadsIndexScreen />;
}

function ServerLeadsIndexScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = roleKey === 'ADMIN';
  const canWrite = hasModuleAccess(permissions, roleKey, 'leads', 'write');
  const canExport = isAdmin || hasModuleAccess(permissions, roleKey, 'leads', 'export');
  const queryClient = useQueryClient();

  const [seg, setSeg] = useState<LeadSegment>('ind');
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('companyName,city,contactName,phone,email,fuelId,dailyConsumption\n');
  const [importPreview, setImportPreview] = useState<{
    id: string;
    rows: Array<Record<string, unknown>>;
    errors: Array<{ row: number; error: string }>;
  } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });

  const lookups = lookupsQuery.data;
  const options = lookups?.options;
  const leadTypeId = resolveLeadTypeId(options, seg);

  const leadsQuery = useQuery({
    queryKey: ['leads-board', user?.id, leadTypeId],
    queryFn: ({ signal }) => listAllSegmentLeads(leadTypeId!, signal),
    enabled: !!user?.id && !!leadTypeId,
  });

  const canReadToday = hasModuleAccess(permissions, roleKey, 'today');
  const todayQuery = useQuery({
    queryKey: ['today', user?.id],
    queryFn: ({ signal }) => getToday(signal),
    enabled: !!user?.id && canReadToday,
  });

  const todayIso = lookups?.todayDate || todayQuery.data?.data?.date || new Date().toISOString().slice(0, 10);

  const maps = useMemo(() => {
    const stateMap = new Map<string, string>();
    for (const s of lookups?.states || []) {
      if (s.name) stateMap.set(s.id, s.name);
    }
    const empMap = new Map<string, string>();
    for (const e of lookups?.employees || []) {
      empMap.set(e.id, e.fullName);
    }
    if (user?.employeeId && user?.displayName && !empMap.has(user.employeeId)) {
      empMap.set(user.employeeId, user.displayName);
    }
    if (user?.id && user?.displayName && !empMap.has(user.id)) {
      empMap.set(user.id, user.displayName);
    }
    const plantMap = new Map<string, string>();
    for (const p of options?.['plant-types'] || []) {
      if (p.name) plantMap.set(p.id, p.name);
    }
    const retailBizMap = new Map<string, string>();
    for (const b of options?.['retail-business-types'] || []) {
      if (b.name) retailBizMap.set(b.id, b.name);
    }
    const fuelMap = new Map<string, string>();
    for (const f of options?.fuels || []) {
      if (f.name) fuelMap.set(f.id, f.name);
    }
    const stageMap = new Map<string, string>();
    for (const st of options?.['lead-stages'] || []) {
      stageMap.set(st.id, st.name || st.code || 'New');
    }
    const unitMap = new Map<string, number>();
    for (const u of options?.units || []) {
      unitMap.set(u.id, Number(u.conversionMultiplier || 1));
    }
    return { stateMap, empMap, plantMap, retailBizMap, fuelMap, stageMap, unitMap };
  }, [lookups, options, user]);

  const openTaskLeadIds = useMemo(() => {
    const set = new Set<string>();
    for (const t of todayQuery.data?.data?.dueTasks || []) {
      if (t.status !== 'done' && t.leadId) set.add(t.leadId);
    }
    return set;
  }, [todayQuery.data]);

  const boardLeads = useMemo<BoardLead[]>(() => {
    const raw = leadsQuery.data?.data || [];
    const actorIds = new Set([user?.id, user?.employeeId].filter(Boolean) as string[]);
    return raw.map(l => {
      const calc = l.calculation || undefined;
      const stageName = (l.stageId ? maps.stageMap.get(l.stageId) : undefined) || 'New';
      const stState = isClosedStage(options, l.stageId);
      const stateName = (l.stateId ? maps.stateMap.get(l.stateId) : undefined) || 'India';
      const plantName =
        seg === 'retail'
          ? (l.retailBusinessTypeId ? maps.retailBizMap.get(l.retailBusinessTypeId) : undefined) || 'Retail'
          : (l.plantTypeId ? maps.plantMap.get(l.plantTypeId) : undefined) || l.otherPlantType || 'Industrial';
      const fuelName =
        (l.fuelId ? maps.fuelMap.get(l.fuelId) : undefined) ||
        l.otherFuel ||
        (l.proposedFuelIds?.length
          ? l.proposedFuelIds.map(id => maps.fuelMap.get(id)).filter(Boolean).join(', ')
          : '') ||
        '—';
      const ownerName = (l.ownerId ? maps.empMap.get(l.ownerId) : undefined) || 'Unassigned';
      const score = Math.round(toNumber(l.score ?? calc?.score, 0));
      const band = l.priorityBand || calc?.priorityBand || 'Low';

      const dailyMult = l.dailyUnitId ? maps.unitMap.get(l.dailyUnitId) || 1 : 1;
      const workDays = toNumber(l.workingDaysPerMonth, 30) || 30;
      const hrs = toNumber(l.operatingHoursPerDay, 10) || 10;
      const dailyL =
        toNumber(calc?.liquidFuelPerDay, 0) ||
        toNumber(l.dailyConsumption, 0) * dailyMult;
      const kgMo = Math.round(toNumber(calc?.lpgKgPerMonth, 0));
      const monthlyL =
        Math.round(toNumber(calc?.monthlyConsumptionBase, 0)) ||
        Math.round(dailyL * workDays) ||
        (l.monthlyConsumption ? Math.round(toNumber(l.monthlyConsumption)) : 0) ||
        (kgMo > 0 ? Math.round(kgMo / 0.68) : 0);
      const lph = monthlyL > 0 ? Math.round(monthlyL / (workDays * hrs)) : 0;
      const kph = kgMo > 0 ? Math.round(kgMo / (workDays * hrs)) : 0;
      const savMo = Math.round(toNumber(calc?.monthlySavings, 0));

      const cylMo = Math.round(
        toNumber(
          calc?.cylinderQuantity,
          (l.cylinderLines || []).reduce((sum, x) => sum + toNumber(x.quantityPerMonth, 0), 0),
        ),
      );
      const dealMo = toNumber(calc?.monthlyRevenue, 0);
      const dealYr = toNumber(calc?.annualRevenue, dealMo * 12);
      const marginMo = isAdmin ? toNumber(calc?.monthlyMargin, 0) : 0;
      const linesSummary = l.cylinderLines?.length
        ? formatEquipSummary(l, options)
        : 'LPG cylinders';

      const kcal = toNumber(calc?.heatKcalPerHour, 0);
      const steamKgHr = (l.thermalEquipment || []).reduce((sum, te) => sum + toNumber(te.steamKgPerHour, 0), 0);
      const tBill = toNumber(calc?.monthlyBill, 0);
      const tSav = calc?.monthlySavings != null ? toNumber(calc.monthlySavings, 0) : null;

      return {
        id: l.id,
        code: l.code || l.id,
        seg,
        name: l.companyName,
        equip: formatEquipSummary(l, options),
        city: l.city || '',
        state: stateName,
        plant: plantName,
        contact: l.contactName || '',
        phone: l.phone || '',
        notes: [l.notes, l.consumptionNotes].filter(Boolean).join(' '),
        desig: l.designation || '',
        fuel: fuelName,
        stage: stageName,
        isClosed: stState.closed,
        isWon: stState.won,
        followUpDate: l.followUpDate || '',
        owner: ownerName,
        isMine: !!l.ownerId && actorIds.has(l.ownerId),
        score,
        band,
        kgMo,
        savMo,
        wonKgMo: stState.won ? kgMo : 0,
        dailyL,
        monthlyL,
        hrs,
        lph,
        kph,
        hasOpenTask: openTaskLeadIds.has(l.id),
        cylMo,
        dealMo,
        dealYr,
        marginMo,
        linesSummary,
        kcal,
        steamKgHr,
        tBill,
        tSav,
      };
    });
  }, [leadsQuery.data, user, maps, options, seg, isAdmin, openTaskLeadIds]);

  const stateOptions = useMemo(() => {
    const names = Array.from(
      new Set([
        ...(lookups?.states || []).map(s => s.name).filter((x): x is string => !!x),
        ...boardLeads.map(l => l.state).filter(s => s && s !== 'India'),
      ]),
    ).sort();
    return ['All states', ...(names.length ? names : STATE_CHIPS_DEFAULT.slice(1))];
  }, [lookups?.states, boardLeads]);

  const stateQuickChips = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const l of boardLeads) {
      if (l.state && l.state !== 'India') counts[l.state] = (counts[l.state] || 0) + 1;
    }
    const topStates = Object.keys(counts).sort((a, b) => (counts[b] || 0) - (counts[a] || 0)).slice(0, 5);
    return ['All states', ...(topStates.length ? topStates : stateOptions.slice(1, 6))];
  }, [boardLeads, stateOptions]);

  const stageOptions = useMemo(() => {
    const names = (options?.['lead-stages'] || []).map(s => s.name || s.code || '').filter(Boolean);
    return ['All stages', ...Array.from(new Set(names))];
  }, [options]);

  const fuelOptions = useMemo(() => {
    const names = (options?.fuels || []).map(f => f.name || f.code || '').filter(Boolean);
    return ['All fuels', ...Array.from(new Set(names))];
  }, [options]);

  const plantOptions = useMemo(() => {
    const list =
      seg === 'retail'
        ? (options?.['retail-business-types'] || []).map(x => x.name || '')
        : (options?.['plant-types'] || []).map(x => x.name || '');
    return ['All plant types', ...Array.from(new Set(list.filter(Boolean)))];
  }, [options, seg]);

  const ownerOptions = useMemo(() => {
    const fromLeads = boardLeads.map(l => l.owner).filter(Boolean);
    const fromEmps = (lookups?.employees || []).map(e => e.fullName).filter(Boolean);
    const merged = Array.from(new Set([...fromEmps, ...fromLeads])).filter(n => n !== 'Unassigned').sort();
    return ['All sales engineers', ...merged, 'Unassigned'];
  }, [boardLeads, lookups?.employees]);

  const isLoading = lookupsQuery.isPending || (!!leadTypeId && leadsQuery.isPending && !leadsQuery.data);
  const errorMsg = lookupsQuery.isError
    ? lookupsQuery.error instanceof Error
      ? lookupsQuery.error.message
      : 'Unable to load lead options.'
    : leadsQuery.isError
    ? leadsQuery.error instanceof Error
      ? leadsQuery.error.message
      : 'Unable to load leads.'
    : !lookupsQuery.isPending && !leadTypeId
    ? `No "${seg}" lead type found in master data.`
    : null;

  const onRefresh = () => {
    void lookupsQuery.refetch();
    if (leadTypeId) void leadsQuery.refetch();
    if (canReadToday) void todayQuery.refetch();
  };

  async function handleExportCsv(rows: BoardLead[], activeSortBy: SortKey, activeSortAsc: boolean) {
    setExportBusy(true);
    try {
      const res = await exportLeadsFile({
        format: 'csv',
        filters: leadTypeId ? { leadTypeId } : undefined,
        sortBy: activeSortBy,
        sortOrder: activeSortAsc ? 'asc' : 'desc',
      });
      const fileId = res?.data?.resultFileId;
      if (fileId) {
        await downloadAuthenticatedAnyFile(
          fileId,
          `leads-${seg}.csv`,
          'text/csv',
          `${seg.toUpperCase()} Leads CSV`,
        );
        return;
      }
      throw new Error('Server export file ID missing');
    } catch {
      await exportTables(
        [
          {
            title: `${seg.toUpperCase()} Leads`,
            columns: [
              'Code',
              'Company',
              'City',
              'State',
              'Plant / Business',
              'Stage',
              'Score',
              'Priority',
              'Follow-up',
              'Owner',
              'Contact',
              'Fuel / Lines',
            ],
            rows: rows.map(r => [
              r.code,
              r.name,
              r.city,
              r.state,
              r.plant,
              r.stage,
              String(r.score),
              r.band,
              r.followUpDate,
              r.owner,
              r.contact,
              seg === 'retail' ? r.linesSummary : r.fuel,
            ]),
          },
        ],
        'csv',
        `leads-${seg}`,
      );
    } finally {
      setExportBusy(false);
    }
  }

  async function handlePreviewCsvText(overrideText?: string, webFile?: File) {
    setImportBusy(true);
    try {
      let uploadedId = '';
      if (webFile) {
        const fd = new FormData();
        fd.append('file', webFile);
        fd.append('purpose', 'import');
        const up = await uploadUploadedFile({
          uri: URL.createObjectURL(webFile),
          name: webFile.name,
          mimeType: webFile.type || 'text/csv',
          purpose: 'import',
        });
        uploadedId = up?.data?.id || '';
      } else {
        const raw = (overrideText ?? csvText).trim();
        if (!raw || raw.split('\n').length < 2) {
          Alert.alert('CSV required', 'Paste CSV header and at least one lead row, or pick an Excel/CSV file.');
          setImportBusy(false);
          return;
        }
        if (Platform.OS === 'web') {
          const blob = new Blob([raw], { type: 'text/csv' });
          const uri = URL.createObjectURL(blob);
          const up = await uploadUploadedFile({
            uri,
            name: `leads-${seg}-import.csv`,
            mimeType: 'text/csv',
            purpose: 'import',
          });
          uploadedId = up?.data?.id || '';
        } else {
          const f = new ExpoFile(ExpoPaths.cache, `leads-${seg}-import.csv`);
          f.create();
          f.write(raw);
          const up = await uploadUploadedFile({
            uri: f.uri,
            name: `leads-${seg}-import.csv`,
            mimeType: 'text/csv',
            purpose: 'import',
          });
          uploadedId = up?.data?.id || '';
        }
      }
      if (!uploadedId) throw new Error('File upload failed');
      const prev = await previewLeadsImport({
        fileId: uploadedId,
        defaultLeadTypeId: leadTypeId || undefined,
      });
      setImportPreview({
        id: prev.data.id,
        rows: prev.data.rows || [],
        errors: prev.data.errors || [],
      });
    } catch (e) {
      Alert.alert('Import preview failed', e instanceof Error ? e.message : 'Check CSV/Excel format.');
    } finally {
      setImportBusy(false);
    }
  }

  async function handleCommitImport(strategy: 'skip' | 'error') {
    if (!importPreview?.id) return;
    setImportBusy(true);
    try {
      const res = await commitLeadsImport({
        previewId: importPreview.id,
        duplicateStrategy: strategy,
      });
      const count = res?.data?.results?.length ?? importPreview.rows.length;
      setImportPreview(null);
      setImportOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['leads-board'] }),
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
        queryClient.invalidateQueries({ queryKey: ['today'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      Alert.alert('Imported', `${count} lead rows processed.`);
    } catch (e) {
      Alert.alert('Commit failed', e instanceof Error ? e.message : 'Resolve duplicate/row errors first.');
    } finally {
      setImportBusy(false);
    }
  }

  return (
    <>
      <LeadsBoard
        seg={seg}
        onChangeSeg={setSeg}
        segLeads={boardLeads}
        todayIso={todayIso}
        isAdmin={isAdmin}
        canCreate={canWrite}
        canExport={canExport}
        exportBusy={exportBusy}
        onExportCsv={handleExportCsv}
        onOpenImport={canWrite ? () => { setImportPreview(null); setImportOpen(true); } : undefined}
        stateOptions={stateOptions}
        stateQuickChips={stateQuickChips}
        ownerOptions={ownerOptions}
        stageOptions={stageOptions}
        fuelOptions={fuelOptions}
        plantOptions={plantOptions}
        isLoading={isLoading}
        errorMsg={errorMsg}
        refreshing={lookupsQuery.isRefetching || leadsQuery.isRefetching}
        onRefresh={onRefresh}
      />

      <Modal visible={importOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setImportOpen(false)}>
        <View style={styles.root}>
          <V101Header title="Import leads (Excel / CSV)" showBack onBack={() => setImportOpen(false)} showBell={false} showAvatar={false} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.equipLine}>
              Download the import template, paste CSV rows (or choose an .xlsx / .csv file on web), preview validation, and commit.
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginVertical: 10 }}>
              <PrimaryButton
                small
                variant="outline"
                icon="download"
                label="Download template CSV"
                onPress={() =>
                  void downloadAuthenticatedRouteFile(
                    getLeadsImportTemplatePath(),
                    'leads-import-template.csv',
                    'text/csv',
                    'Leads Import Template',
                  )
                }
                style={{ flex: 1 }}
              />
              {Platform.OS === 'web' ? (
                <PrimaryButton
                  small
                  variant="outline"
                  icon="upload"
                  label="Pick .xlsx / .csv"
                  onPress={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                    input.onchange = () => {
                      const f = input.files?.[0];
                      if (f) void handlePreviewCsvText(undefined, f);
                    };
                    input.click();
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>

            <Text style={styles.flHdr}>CSV DATA (HEADER + ROWS)</Text>
            <TextInput
              style={{
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: Colors.border,
                borderRadius: Radius.md,
                padding: 10,
                minHeight: 130,
                fontFamily: FontFamily.mono,
                fontSize: 11.5,
                color: Colors.text,
                textAlignVertical: 'top',
              }}
              multiline
              value={csvText}
              onChangeText={setCsvText}
            />

            <PrimaryButton
              icon="check-circle"
              label={importBusy ? 'Checking rows…' : 'Preview import'}
              disabled={importBusy}
              onPress={() => void handlePreviewCsvText()}
              style={{ marginTop: 10 }}
            />

            {importPreview ? (
              <View style={[styles.leadCard, { marginTop: 12 }]}>
                <Text style={styles.leadTitle}>
                  {`${importPreview.rows.length} rows parsed · ${importPreview.errors.length} errors`}
                </Text>
                {importPreview.errors.slice(0, 5).map(err => (
                  <Text key={`${err.row}-${err.error}`} style={[styles.equipLine, { color: Colors.red }]}>
                    {`Row ${err.row}: ${err.error}`}
                  </Text>
                ))}
                {importPreview.errors.length === 0 ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <PrimaryButton
                      small
                      label="Commit (skip duplicates)"
                      disabled={importBusy}
                      onPress={() => void handleCommitImport('skip')}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="outline"
                      label="Fail on duplicates"
                      disabled={importBusy}
                      onPress={() => void handleCommitImport('error')}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function PreviewLeadsIndexScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const me = personForRole(roleKey);

  const leads = useV101Store(s => s.leads);
  const tasks = useV101Store(s => s.tasks);
  const [seg, setSeg] = useState<LeadSegment>('ind');

  const openTaskByLead = useMemo(() => {
    const map: Record<string, boolean> = {};
    tasks.forEach(t => {
      if (!t.del && t.col !== 'done' && t.lead) map[t.lead] = true;
    });
    return map;
  }, [tasks]);

  const boardLeads = useMemo<BoardLead[]>(() => {
    return leads
      .filter(l => l.seg === seg)
      .map(l => {
        const parsedCellHrs = l.cells?.[6] ? parseInt(l.cells[6].replace(/<[^>]+>/g, '').trim(), 10) : 0;
        const hrs = l.hours || (Number.isFinite(parsedCellHrs) && parsedCellHrs > 0 ? parsedCellHrs : 10);
        const parsedQ = l.q ? parseInt(String(l.q).replace(/[^0-9]/g, ''), 10) : 0;
        const monthlyL =
          (l.dailyUse ? l.dailyUse * 30 : 0) ||
          (Number.isFinite(parsedQ) && parsedQ > 0 ? parsedQ : 0) ||
          Math.round((l.kgN || 0) / 0.68);
        const lph = monthlyL ? Math.round(monthlyL / (30 * hrs)) : 0;
        const kph = l.kgN ? Math.round(l.kgN / (30 * hrs)) : 0;
        const rc = l.lines?.length ? calcRetailLead(l.lines) : null;
        const tc = l.teq?.length
          ? calcTeaasLead({
              teq: l.teq,
              cur: l.cur,
              tariff: l.tariff,
              desig: l.desig,
              contact: l.contact,
              email: l.email,
              st: l.st,
            })
          : null;
        const linesSummary = l.lines?.length
          ? l.lines.map(x => `${x.type} ${x.brand === 'Others' ? x.bo || 'Other' : x.brand} × ${x.qty}`).join(' + ')
          : l.q || 'LPG cylinders';

        return {
          id: l.id,
          code: l.id,
          seg: l.seg,
          name: l.n,
          equip: l.equip,
          city: l.city,
          state: l.state,
          plant: l.plant,
          contact: l.contact,
          phone: l.phone || '',
          notes: l.note || '',
          desig: l.desig || '',
          fuel: l.cur?.fuel || l.fuel,
          stage: l.st,
          isClosed: l.st === 'Won' || l.st === 'Lost',
          isWon: l.st === 'Won',
          followUpDate: l.fu,
          owner: l.owner || 'Unassigned',
          isMine: l.owner === me.n,
          score: l.score,
          band: l.band,
          kgMo: l.kgN || 0,
          savMo: l.savN || 0,
          wonKgMo: l.st === 'Won' ? (l.wonT || 0) * 1000 || l.kgN || 0 : 0,
          dailyL: l.dailyUse || 0,
          monthlyL,
          hrs,
          lph,
          kph,
          hasOpenTask: !!(openTaskByLead[l.n] || openTaskByLead[l.id]),
          cylMo: rc?.cyl ?? l.cylMo ?? 0,
          dealMo: rc?.dealMo ?? l.dealMo ?? 0,
          dealYr: rc?.dealYr ?? l.dealYr ?? (l.dealMo ? l.dealMo * 12 : 0),
          marginMo: isAdmin ? rc?.mMo ?? 0 : 0,
          linesSummary,
          kcal: tc?.kcal ?? l.kcal ?? 0,
          steamKgHr: tc?.steam ?? 0,
          tBill: tc?.bill ?? 0,
          tSav: tc?.saving ?? (l.savN > 0 ? l.savN : null),
        };
      });
  }, [leads, seg, me.n, openTaskByLead, isAdmin]);

  return (
    <LeadsBoard
      seg={seg}
      onChangeSeg={setSeg}
      segLeads={boardLeads}
      todayIso={V101_TODAY}
      isAdmin={isAdmin}
      canCreate
      stateOptions={V101_OPTIONS.lists.state.map(o => o.t)}
      stateQuickChips={STATE_CHIPS_DEFAULT}
      ownerOptions={V101_OPTIONS.lists.engineer.map(o => o.t)}
      stageOptions={V101_OPTIONS.lists.stage.map(o => o.t)}
      fuelOptions={V101_OPTIONS.lists.fuelF.map(o => o.t)}
      plantOptions={['All plant types', ...V101_OPTIONS.lists.plantF.map(o => o.t)]}
      isLoading={false}
      errorMsg={null}
      refreshing={false}
    />
  );
}

function LeadsBoard({
  seg,
  onChangeSeg,
  segLeads,
  todayIso,
  isAdmin,
  canCreate,
  canExport = true,
  exportBusy = false,
  onExportCsv,
  onOpenImport,
  stateOptions,
  stateQuickChips,
  ownerOptions,
  stageOptions,
  fuelOptions,
  plantOptions,
  isLoading,
  errorMsg,
  refreshing,
  onRefresh,
}: {
  seg: LeadSegment;
  onChangeSeg: (seg: LeadSegment) => void;
  segLeads: BoardLead[];
  todayIso: string;
  isAdmin: boolean;
  canCreate: boolean;
  canExport?: boolean;
  exportBusy?: boolean;
  onExportCsv?: (rows: BoardLead[], sortBy: SortKey, sortAsc: boolean) => void;
  onOpenImport?: () => void;
  stateOptions: string[];
  stateQuickChips: string[];
  ownerOptions: string[];
  stageOptions: string[];
  fuelOptions: string[];
  plantOptions: string[];
  isLoading: boolean;
  errorMsg: string | null;
  refreshing: boolean;
  onRefresh?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [myLeadsOnly, setMyLeadsOnly] = useState(false);
  const [followupsDueOnly, setFollowupsDueOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [subChip, setSubChip] = useState<'all' | 'due' | 'high'>('all');

  const [stateFilter, setStateFilter] = useState('All states');
  const [ownerFilter, setOwnerFilter] = useState('All sales engineers');
  const [stageFilter, setStageFilter] = useState('All stages');
  const [fuelFilter, setFuelFilter] = useState('All fuels');
  const [plantFilter, setPlantFilter] = useState('All plant types');
  const [priorityFilter, setPriorityFilter] = useState<PriorityChip>('All');

  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [sortAsc, setSortAsc] = useState(false);

  const [stateEngSheetOpen, setStateEngSheetOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pickerKind, setPickerKind] = useState<'state' | 'owner' | 'stage' | 'fuel' | 'plant' | 'priority' | null>(null);

  const scopeBase = useMemo(() => {
    return segLeads.filter(l => {
      if (stateFilter !== 'All states' && l.state !== stateFilter) return false;
      if (ownerFilter !== 'All sales engineers' && l.owner !== ownerFilter.replace(/ · .*$/, '')) return false;
      return true;
    });
  }, [segLeads, stateFilter, ownerFilter]);

  const kpis = useMemo(() => {
    const open = scopeBase.filter(l => !l.isClosed);
    const won = scopeBase.filter(l => l.isWon);
    const high = open.filter(l => l.band === 'High');
    const med = open.filter(l => l.band === 'Medium');
    const low = open.filter(l => l.band === 'Low');
    const overdue = open.filter(l => !!l.followUpDate && l.followUpDate < todayIso);
    const todayDue = open.filter(l => l.followUpDate === todayIso);
    const due = [...overdue, ...todayDue];

    const pipeKg = open.reduce((s, l) => s + l.kgMo, 0);
    const pipeTon = Math.round(pipeKg / 1000);
    const cylPerDay = Math.round(pipeKg / 30 / 425);
    const savMoTotal = open.reduce((s, l) => s + l.savMo, 0);
    const wonTon = Math.round(won.reduce((s, l) => s + l.wonKgMo, 0) / 1000);

    const dealMo = open.reduce((s, l) => s + l.dealMo, 0);
    const dealYr = open.reduce((s, l) => s + (l.dealYr || l.dealMo * 12), 0);
    const mMo = isAdmin ? open.reduce((s, l) => s + l.marginMo, 0) : 0;
    const cylMo = open.reduce((s, l) => s + l.cylMo, 0);
    const wonCyl = won.reduce((s, l) => s + l.cylMo, 0);
    const wonDealMo = won.reduce((s, l) => s + l.dealMo, 0);
    const wonMMo = isAdmin ? won.reduce((s, l) => s + l.marginMo, 0) : 0;

    const tKcal = open.reduce((s, l) => s + l.kcal, 0);
    const tSteam = open.reduce((s, l) => s + l.steamKgHr, 0);
    const tBill = open.reduce((s, l) => s + l.tBill, 0);
    const tSaving = open.reduce((s, l) => s + (l.tSav && l.tSav > 0 ? l.tSav : 0), 0);
    const kcalText = tKcal >= 1e5 ? `${(tKcal / 1e5).toFixed(1)} lakh` : inr(Math.round(tKcal));

    return {
      total: scopeBase.length,
      open: open.length,
      won: won.length,
      high: high.length,
      med: med.length,
      low: low.length,
      due: due.length,
      overdue: overdue.length,
      todayDue: todayDue.length,
      pipeTon,
      cylPerDay,
      savMoText: formatLakhCrore(savMoTotal),
      wonTon,
      dealMoText: formatLakhCrore(dealMo),
      dealYrText: formatLakhCrore(dealYr),
      mMoText: formatLakhCrore(mMo),
      cylMo,
      wonCyl,
      wonDealMoText: formatLakhCrore(wonDealMo),
      wonMMoText: formatLakhCrore(wonMMo),
      kcalText,
      steamTph: (tSteam / 1000).toFixed(1),
      tBillText: formatLakhCrore(tBill),
      tSavText: formatLakhCrore(tSaving),
    };
  }, [scopeBase, todayIso, isAdmin]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scopeBase.filter(l => {
      const isOpen = !l.isClosed;
      if (
        q &&
        !`${l.code} ${l.name} ${l.city} ${l.state} ${l.fuel} ${l.plant} ${l.equip} ${l.contact} ${l.phone} ${l.notes} ${l.owner}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (myLeadsOnly && !l.isMine) return false;
      if (openOnly && !isOpen) return false;
      if ((followupsDueOnly || subChip === 'due') && !(isOpen && !!l.followUpDate && l.followUpDate <= todayIso)) return false;
      if (subChip === 'high' && !(isOpen && l.band === 'High')) return false;

      if (priorityFilter === 'Won' && !l.isWon) return false;
      if (priorityFilter !== 'All' && priorityFilter !== 'Won' && l.band !== priorityFilter) return false;

      if (stageFilter !== 'All stages' && l.stage !== stageFilter) return false;
      if (fuelFilter !== 'All fuels' && !l.fuel.toLowerCase().includes(fuelFilter.toLowerCase())) return false;
      if (plantFilter !== 'All plant types' && !l.plant.toLowerCase().includes(plantFilter.toLowerCase())) return false;
      return true;
    });

    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'score') return (a.score - b.score) * dir;
      if (sortBy === 'sav') return (a.savMo - b.savMo) * dir;
      if (sortBy === 'kg') return (a.kgMo - b.kgMo) * dir;
      if (sortBy === 'kph') return (a.kph - b.kph) * dir;
      if (sortBy === 'dailyL') return (a.dailyL - b.dailyL) * dir;
      if (sortBy === 'monthlyL') return (a.monthlyL - b.monthlyL) * dir;
      if (sortBy === 'lph') return (a.lph - b.lph) * dir;
      if (sortBy === 'cyl') return (a.cylMo - b.cylMo) * dir;
      if (sortBy === 'dealYr') return (a.dealYr - b.dealYr) * dir;
      if (sortBy === 'margin') return (a.marginMo - b.marginMo) * dir;
      if (sortBy === 'kcal') return (a.kcal - b.kcal) * dir;
      if (sortBy === 'steam') return (a.steamKgHr - b.steamKgHr) * dir;
      if (sortBy === 'tBill') return (a.tBill - b.tBill) * dir;
      if (sortBy === 'tSav') return ((a.tSav ?? -1) - (b.tSav ?? -1)) * dir;
      if (sortBy === 'stage') return a.stage.localeCompare(b.stage) * dir;
      if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortBy === 'code') return a.code.localeCompare(b.code) * dir;
      if (sortBy === 'city') return a.city.localeCompare(b.city) * dir;
      if (sortBy === 'state') return a.state.localeCompare(b.state) * dir;
      if (sortBy === 'plant') return a.plant.localeCompare(b.plant) * dir;
      if (sortBy === 'fuel') return a.fuel.localeCompare(b.fuel) * dir;
      if (sortBy === 'owner') return a.owner.localeCompare(b.owner) * dir;
      return (a.followUpDate || '9999').localeCompare(b.followUpDate || '9999') * (sortAsc ? 1 : -1);
    });
  }, [
    scopeBase,
    query,
    myLeadsOnly,
    followupsDueOnly,
    openOnly,
    subChip,
    priorityFilter,
    stageFilter,
    fuelFilter,
    plantFilter,
    todayIso,
    sortBy,
    sortAsc,
  ]);

  const activeFiltersCount =
    (stateFilter !== 'All states' ? 1 : 0) +
    (ownerFilter !== 'All sales engineers' ? 1 : 0) +
    (stageFilter !== 'All stages' ? 1 : 0) +
    (fuelFilter !== 'All fuels' ? 1 : 0) +
    (plantFilter !== 'All plant types' ? 1 : 0) +
    (priorityFilter !== 'All' ? 1 : 0) +
    (myLeadsOnly ? 1 : 0) +
    (followupsDueOnly ? 1 : 0) +
    (openOnly ? 1 : 0);

  function resetAllFilters() {
    setStateFilter('All states');
    setOwnerFilter('All sales engineers');
    setStageFilter('All stages');
    setFuelFilter('All fuels');
    setPlantFilter('All plant types');
    setPriorityFilter('All');
    setMyLeadsOnly(false);
    setFollowupsDueOnly(false);
    setOpenOnly(false);
    setSubChip('all');
    setQuery('');
  }

  const sheetEngineers = useMemo(() => {
    const baseState = stateFilter === 'All states' ? segLeads : segLeads.filter(l => l.state === stateFilter);
    const counts: Record<string, number> = {};
    const stateOfEng: Record<string, string> = {};
    baseState.forEach(l => {
      const ow = l.owner || 'Unassigned';
      counts[ow] = (counts[ow] || 0) + 1;
      if (!stateOfEng[ow] && l.state && l.state !== 'India') stateOfEng[ow] = l.state;
    });
    return [
      { label: 'All sales engineers', sub: '', stateVal: '', count: baseState.length },
      ...Object.keys(counts)
        .filter(n => n !== 'Unassigned')
        .sort()
        .map(n => ({ label: n, sub: stateOfEng[n] ? `${stateOfEng[n]} · ` : '', stateVal: stateOfEng[n] || '', count: counts[n] })),
      { label: 'Unassigned', sub: '', stateVal: '', count: counts.Unassigned || 0 },
    ];
  }, [segLeads, stateFilter]);

  const pickerOpts: SheetOption[] = useMemo(() => {
    if (pickerKind === 'state') return stateOptions.map(o => ({ value: o, label: o }));
    if (pickerKind === 'owner') return ownerOptions.map(o => ({ value: o, label: o }));
    if (pickerKind === 'stage') return stageOptions.map(o => ({ value: o, label: o }));
    if (pickerKind === 'fuel') return fuelOptions.map(o => ({ value: o, label: o }));
    if (pickerKind === 'plant') return plantOptions.map(o => ({ value: o, label: o }));
    if (pickerKind === 'priority') {
      return ['All', 'High', 'Medium', 'Low', 'Won'].map(x => ({
        value: x,
        label: x === 'All' ? 'All priorities' : x,
      }));
    }
    return [];
  }, [pickerKind, stateOptions, ownerOptions, stageOptions, fuelOptions, plantOptions]);

  function openLeadDetail(id: string, segment: LeadSegment) {
    const folder = segment === 'retail' ? 'retail' : segment === 'teaas' ? 'teaas' : 'industrial';
    router.push({ pathname: `/(app)/leads/${folder}/[id]`, params: { id } } as never);
  }

  const visibleSortPills = useMemo(
    () =>
      SORT_PILLS.filter(
        sp =>
          (!sp.segs || sp.segs.includes(seg)) &&
          (!sp.adminOnly || isAdmin),
      ),
    [seg, isAdmin],
  );

  const sortLabelText = useMemo(() => {
    const lab = SORT_PILLS.find(s => s.key === sortBy)?.label || 'Score';
    if (['name', 'owner', 'stage', 'code', 'city', 'state', 'plant', 'fuel'].includes(sortBy)) {
      return `Sorted by ${lab} · ${sortAsc ? 'A to Z' : 'Z to A'}`;
    }
    return `Sorted by ${lab} · ${sortAsc ? 'low to high' : 'high to low'}`;
  }, [sortBy, sortAsc]);

  const showFilterBanner = stateFilter !== 'All states' || ownerFilter !== 'All sales engineers';

  return (
    <View style={styles.root}>
      <V101Header
        title="Leads"
        showBell={false}
        showAvatar={false}
        showSearch
        showFilter
        showMore
        filterActive={activeFiltersCount > 0}
        onFilter={() => setFilterSheetOpen(true)}
        onMore={() => setMoreMenuOpen(true)}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="always"
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} /> : undefined
        }
      >
        {/* 3 Segment Tabs: Industrial | Retail | TEaaS */}
        <View style={styles.segTrack}>
          {SEGMENTS.map(s => {
            const active = seg === s.key;
            return (
              <Pressable
                key={s.key}
                style={[styles.segTab, active && styles.segTabActive]}
                onPress={() => onChangeSeg(s.key)}
              >
                <Text style={[styles.segLabel, active && styles.segLabelActive]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.segExplainer}>
          {seg === 'ind'
            ? 'Industrial LPG conversion · furnace oil, LDO, HSD & solid-fuel plants.'
            : seg === 'retail'
            ? 'Commercial cylinders · hotels, restaurants, canteens, hostels & hospitals.'
            : 'SAAS / TEaaS · turnkey steam & heat billed by tariff with zero client capex.'}
        </Text>

        {showFilterBanner ? (
          <View style={styles.bannerBar}>
            <Text style={styles.bannerText} numberOfLines={1}>
              Showing{' '}
              <Text style={{ fontFamily: FontFamily.bold, color: Colors.primary }}>
                {[
                  stateFilter !== 'All states' ? stateFilter : null,
                  ownerFilter !== 'All sales engineers' ? ownerFilter.replace(/ · .*$/, '') : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </Text>
            <Pressable
              onPress={() => {
                setStateFilter('All states');
                setOwnerFilter('All sales engineers');
              }}
              hitSlop={6}
            >
              <Text style={styles.bannerClear}>Clear</Text>
            </Pressable>
          </View>
        ) : null}

        {/* 6-Tile Rich KPI Grid */}
        <View style={styles.kpiGrid6}>
          <Pressable style={styles.kpiTile} onPress={() => setOpenOnly(v => !v)}>
            <Text style={styles.kpiNum}>{kpis.open}</Text>
            <Text style={styles.kpiHead}>OPEN LEADS</Text>
            <Text style={styles.kpiSub}>{`${kpis.total} total · ${kpis.won} won`}</Text>
          </Pressable>

          <Pressable style={styles.kpiTile} onPress={() => setSubChip(c => (c === 'high' ? 'all' : 'high'))}>
            <Text style={[styles.kpiNum, { color: Colors.primary }]}>{kpis.high}</Text>
            <Text style={styles.kpiHead}>HIGH PRIORITY</Text>
            <Text style={styles.kpiSub}>{`score ≥ 70 · ${kpis.med} medium · ${kpis.low} low`}</Text>
          </Pressable>

          <Pressable style={styles.kpiTile} onPress={() => router.push('/(app)/followups' as never)}>
            <Text style={[styles.kpiNum, { color: Colors.red }]}>{kpis.due}</Text>
            <Text style={styles.kpiHead}>FOLLOW-UPS DUE</Text>
            <Text style={styles.kpiSub}>{`${kpis.overdue} overdue · ${kpis.todayDue} today ›`}</Text>
          </Pressable>

          <View style={styles.kpiTile}>
            <Text style={styles.kpiNum}>
              {seg === 'retail'
                ? inr(kpis.cylMo)
                : seg === 'teaas'
                ? kpis.kcalText
                : `${inr(kpis.pipeTon)} t`}
            </Text>
            <Text style={styles.kpiHead}>
              {seg === 'retail'
                ? 'PIPELINE · CYLINDERS / MONTH'
                : seg === 'teaas'
                ? 'PIPELINE · HEAT LOAD KCAL/HR'
                : 'PIPELINE · LPG / MONTH'}
            </Text>
            <Text style={styles.kpiSub}>
              {seg === 'retail'
                ? `deal ${kpis.dealYrText} / year`
                : seg === 'teaas'
                ? `steam ${kpis.steamTph} TPH`
                : `≈ ${kpis.cylPerDay} × 425 kg cylinders a day`}
            </Text>
          </View>

          <View style={styles.kpiTile}>
            <Text style={[styles.kpiNum, { color: Colors.primary }]}>
              {seg === 'retail'
                ? isAdmin
                  ? kpis.mMoText
                  : kpis.dealMoText
                : seg === 'teaas'
                ? kpis.tBillText
                : kpis.savMoText}
            </Text>
            <Text style={styles.kpiHead}>
              {seg === 'retail'
                ? isAdmin
                  ? 'PIPELINE · MARGIN / MONTH'
                  : 'PIPELINE · DEAL VALUE / MONTH'
                : seg === 'teaas'
                ? 'PIPELINE · TEAAS BILL / MONTH'
                : 'CUSTOMER SAVINGS / MONTH'}
            </Text>
            <Text style={styles.kpiSub}>
              {seg === 'retail'
                ? isAdmin
                  ? 'Admin only'
                  : 'at our price list'
                : seg === 'teaas'
                ? 'at the tariffs on each lead'
                : 'open leads'}
            </Text>
          </View>

          <Pressable style={styles.kpiTile} onPress={() => setPriorityFilter(p => (p === 'Won' ? 'All' : 'Won'))}>
            <Text style={[styles.kpiNum, seg === 'teaas' && { color: Colors.primary }]}>
              {seg === 'retail'
                ? inr(kpis.wonCyl)
                : seg === 'teaas'
                ? kpis.tSavText
                : `${inr(kpis.wonTon)} t`}
            </Text>
            <Text style={styles.kpiHead}>
              {seg === 'retail'
                ? 'SUPPLYING · CYLINDERS / MONTH'
                : seg === 'teaas'
                ? 'CUSTOMER SAVINGS / MONTH'
                : 'WON · LPG / MONTH'}
            </Text>
            <Text style={styles.kpiSub}>
              {seg === 'retail'
                ? `${isAdmin ? `margin ${kpis.wonMMoText}` : `deal ${kpis.wonDealMoText}`} / month`
                : seg === 'teaas'
                ? 'open leads with a saving'
                : `${kpis.won} ${kpis.won === 1 ? 'plant' : 'plants'} supplied`}
            </Text>
          </Pressable>
        </View>

        <View style={{ marginBottom: 8 }}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search company, city, state, contact, phone, notes…"
          />
        </View>

        {!showFilterBanner ? (
          <View style={styles.ddRow}>
            <Pressable style={styles.ddCol} onPress={() => setStateEngSheetOpen(true)}>
              <Text style={styles.ddLabel}>STATE</Text>
              <View style={styles.ddBox}>
                <Text style={styles.ddVal} numberOfLines={1}>{stateFilter}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </View>
            </Pressable>
            <Pressable style={styles.ddCol} onPress={() => setStateEngSheetOpen(true)}>
              <Text style={styles.ddLabel}>SALES ENGINEER</Text>
              <View style={styles.ddBox}>
                <Text style={styles.ddVal} numberOfLines={1}>{ownerFilter.replace(/ · .*$/, '')}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </View>
            </Pressable>
          </View>
        ) : null}

        {showFilterBanner ? (
          <View style={styles.quickRow}>
            <Pressable
              style={[styles.pillBtn, subChip === 'all' && styles.pillBtnOn]}
              onPress={() => setSubChip('all')}
            >
              <Text style={[styles.pillTxt, subChip === 'all' && styles.pillTxtOn]}>All</Text>
              <View style={[styles.chipCountPill, styles.chipCountGrn]}>
                <Text style={[styles.chipCountTxt, { color: Colors.primary }]}>{scopeBase.length}</Text>
              </View>
            </Pressable>
            <Pressable
              style={[styles.pillBtn, subChip === 'due' && styles.pillBtnOn]}
              onPress={() => setSubChip(c => (c === 'due' ? 'all' : 'due'))}
            >
              <Text style={[styles.pillTxt, subChip === 'due' && styles.pillTxtOn]}>Due</Text>
              <View style={[styles.chipCountPill, styles.chipCountRed]}>
                <Text style={[styles.chipCountTxt, { color: Colors.terracotta }]}>{kpis.due}</Text>
              </View>
            </Pressable>
            <Pressable
              style={[styles.pillBtn, subChip === 'high' && styles.pillBtnOn]}
              onPress={() => setSubChip(c => (c === 'high' ? 'all' : 'high'))}
            >
              <Text style={[styles.pillTxt, subChip === 'high' && styles.pillTxtOn]}>High</Text>
              <View style={[styles.chipCountPill, styles.chipCountRed]}>
                <Text style={[styles.chipCountTxt, { color: Colors.terracotta }]}>{kpis.high}</Text>
              </View>
            </Pressable>
          </View>
        ) : (
          <View style={styles.quickRow}>
            <Pressable
              style={[styles.pillBtn, myLeadsOnly && styles.pillBtnOn]}
              onPress={() => setMyLeadsOnly(v => !v)}
            >
              <Text style={[styles.pillTxt, myLeadsOnly && styles.pillTxtOn]}>My leads</Text>
            </Pressable>
            <Pressable
              style={[styles.pillBtn, followupsDueOnly && styles.pillBtnOn]}
              onPress={() => setFollowupsDueOnly(v => !v)}
            >
              <Text style={[styles.pillTxt, followupsDueOnly && styles.pillTxtOn]}>Follow-ups due</Text>
              <View style={[styles.chipCountPill, styles.chipCountRed]}>
                <Text style={[styles.chipCountTxt, { color: Colors.terracotta }]}>{kpis.due}</Text>
              </View>
            </Pressable>
            <Pressable
              style={[styles.pillBtn, openOnly && styles.pillBtnOn]}
              onPress={() => setOpenOnly(v => !v)}
            >
              <Text style={[styles.pillTxt, openOnly && styles.pillTxtOn]}>Open only</Text>
            </Pressable>
            <Text style={styles.ofTotal}>{`${filtered.length} of ${scopeBase.length}`}</Text>
          </View>
        )}

        <Pressable style={styles.sortSummaryRow} onPress={() => setSortAsc(v => !v)}>
          <Text style={styles.sortSummaryTxt}>{sortLabelText}</Text>
          <Feather name="repeat" size={14} color={Colors.textMuted} />
        </Pressable>

        {isLoading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.stateTxt}>Loading leads…</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.stateCard}>
            <Text style={[styles.leadTitle, { textAlign: 'center' }]}>Unable to load leads</Text>
            <Text style={[styles.stateTxt, { textAlign: 'center' }]}>{errorMsg}</Text>
            {onRefresh ? (
              <View style={{ marginTop: 10, width: '100%' }}>
                <PrimaryButton label="Try again" small onPress={onRefresh} />
              </View>
            ) : null}
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTxt}>
              {segLeads.length === 0 ? 'No leads in this segment yet.' : 'No leads match your filters.'}
            </Text>
            {activeFiltersCount > 0 || query ? (
              <View style={{ marginTop: 10, width: '100%' }}>
                <PrimaryButton label="Clear filters" small variant="outline" onPress={resetAllFilters} />
              </View>
            ) : null}
          </View>
        ) : (
          filtered.map((l, idx) => {
            const isOpen = !l.isClosed;
            const over = isOpen && !!l.followUpDate && l.followUpDate < todayIso;
            const todayFu = isOpen && l.followUpDate === todayIso;
            const fuText = l.followUpDate
              ? over
                ? `overdue · ${l.hasOpenTask ? 'task open' : 'no task'} · ${formatDMY(l.followUpDate).slice(0, 6)}`
                : todayFu
                ? `today · ${formatDMY(l.followUpDate).slice(0, 6)}`
                : `follow-up ${formatDMY(l.followUpDate).slice(0, 6)}`
              : l.stage;
            const locText = [l.city, l.state !== 'India' ? l.state : ''].filter(Boolean).join(', ');
            const kcalTxt =
              l.kcal >= 1e5
                ? `${(l.kcal / 1e5).toFixed(1)} lakh kcal/hr`
                : l.kcal > 0
                ? `${inr(Math.round(l.kcal))} kcal/hr`
                : '—';

            return (
              <Pressable
                key={l.id}
                style={({ pressed }) => [styles.leadCard, pressed && { borderColor: Colors.primary }]}
                onPress={() => openLeadDetail(l.id, l.seg)}
              >
                <View style={styles.cardRowBetween}>
                  <Text style={styles.leadTitle} numberOfLines={1}>
                    {`${idx + 1}. ${l.name}`}
                  </Text>
                  <TagPill label={`${l.band} ${l.score}`} tone={toneForBand(l.band)} />
                </View>

                <Text style={styles.equipLine} numberOfLines={2}>
                  {`${l.equip} · ${l.code}`}
                </Text>
                <Text style={styles.locLine} numberOfLines={1}>
                  {[locText, l.plant].filter(Boolean).join(' · ')}
                </Text>

                <View style={[styles.cardRowBetween, { marginTop: 4 }]}>
                  <Text style={styles.contactLine} numberOfLines={1}>
                    {[l.contact, l.desig].filter(Boolean).join(' · ') || '—'}
                  </Text>
                  <TagPill label={l.stage} tone={toneForStage(l.stage)} />
                </View>

                {seg === 'ind' ? (
                  <>
                    <View style={[styles.cardRowBetween, { marginTop: 6 }]}>
                      <Text style={styles.fuelBold} numberOfLines={1}>
                        {l.fuel || '—'}
                      </Text>
                      {l.monthlyL > 0 ? (
                        <Text style={styles.metricRight}>
                          {`${inr(l.monthlyL)} L/mo · ${inr(l.lph)} L/hr`}
                        </Text>
                      ) : null}
                    </View>

                    <View style={[styles.cardRowBetween, { marginTop: 2 }]}>
                      <Text style={styles.mutedMeta}>{`Hrs/day ${l.hrs}`}</Text>
                      {l.kgMo > 0 ? (
                        <Text style={styles.metricRight}>
                          LPG <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{inr(l.kgMo)}</Text>
                          {` kg/mo · ${inr(l.kph)} kg/hr`}
                        </Text>
                      ) : null}
                    </View>

                    <View style={[styles.cardRowBetween, { marginTop: 3 }]}>
                      <Text style={styles.savText}>
                        {l.savMo > 0 ? (
                          <>
                            Saving <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{`₹${inr(l.savMo)}/mo`}</Text>
                          </>
                        ) : (
                          'Estimate pending'
                        )}
                      </Text>
                      <Text style={[styles.fuRight, over && styles.fuOverdue, todayFu && { color: Colors.amber }]} numberOfLines={1}>
                        {fuText}
                      </Text>
                    </View>
                  </>
                ) : seg === 'retail' ? (
                  <>
                    <Text style={[styles.mutedMeta, { marginTop: 6 }]} numberOfLines={1}>
                      <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{inr(l.cylMo)}</Text>
                      {` cyl/month · ${l.linesSummary}`}
                    </Text>
                    <View style={[styles.cardRowBetween, { marginTop: 3 }]}>
                      <Text style={styles.savText} numberOfLines={1}>
                        {isAdmin && l.marginMo > 0 ? (
                          <>
                            Margin <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{`₹${inr(Math.round(l.marginMo))}`}</Text>/mo ·{' '}
                          </>
                        ) : null}
                        Deal <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{formatLakhCrore(l.dealYr)}</Text>/yr
                      </Text>
                      <Text style={[styles.fuRight, over && styles.fuOverdue]} numberOfLines={1}>
                        {fuText}
                      </Text>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={[styles.mutedMeta, { marginTop: 6 }]} numberOfLines={1}>
                      {l.equip || '—'}
                    </Text>
                    <View style={[styles.cardRowBetween, { marginTop: 2 }]}>
                      <Text style={styles.savText}>
                        Heat <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{kcalTxt}</Text>
                      </Text>
                      <Text style={styles.metricRight} numberOfLines={1}>
                        {l.fuel}
                      </Text>
                    </View>
                    <View style={[styles.cardRowBetween, { marginTop: 3 }]}>
                      <Text style={styles.savText}>
                        Saving <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{l.tSav != null ? formatLakhCrore(l.tSav) : '—'}</Text>/mo
                      </Text>
                      <Text style={[styles.fuRight, over && styles.fuOverdue, todayFu && { color: Colors.amber }]} numberOfLines={1}>
                        {fuText}
                      </Text>
                    </View>
                  </>
                )}

                <View style={styles.ownerRow}>
                  <Feather name="user" size={11} color={Colors.textMuted} />
                  <Text style={styles.ownerTxt}>{`${l.owner || 'Unassigned'}${l.state && l.state !== 'India' ? ` · ${l.state}` : ''}`}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {canCreate ? <FloatingFab onPress={() => router.push('/(app)/leads/create' as never)} /> : null}

      <Modal visible={moreMenuOpen} transparent animationType="fade" onRequestClose={() => setMoreMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMoreMenuOpen(false)} />
        <View style={styles.menuPop}>
          {canExport ? (
            <Pressable
              style={styles.menuPopRow}
              onPress={() => {
                setMoreMenuOpen(false);
                if (onExportCsv) {
                  onExportCsv(filtered, sortBy, sortAsc);
                } else {
                  void exportTables(
                    [
                      {
                        title: `${seg.toUpperCase()} Leads`,
                        columns: ['Code', 'Company', 'City', 'State', 'Stage', 'Score', 'Priority', 'Follow-up', 'Owner'],
                        rows: filtered.map(r => [r.code, r.name, r.city, r.state, r.stage, String(r.score), r.band, r.followUpDate, r.owner]),
                      },
                    ],
                    'csv',
                    `leads-${seg}`,
                  );
                }
              }}
            >
              <Feather name="download" size={15} color={Colors.primary} />
              <Text style={styles.menuPopTxt}>{exportBusy ? 'Exporting CSV…' : 'Download CSV'}</Text>
            </Pressable>
          ) : null}
          {onOpenImport ? (
            <Pressable
              style={styles.menuPopRow}
              onPress={() => {
                setMoreMenuOpen(false);
                onOpenImport();
              }}
            >
              <Feather name="upload" size={15} color={Colors.primary} />
              <Text style={styles.menuPopTxt}>Import Excel / CSV</Text>
            </Pressable>
          ) : null}
          {[
            { label: 'Global search', route: '/(app)/search', icon: 'search' as const },
            { label: 'Proposal Builder', route: '/(app)/proposal', icon: 'file-text' as const },
            { label: 'Reports & analytics', route: '/(app)/reports', icon: 'pie-chart' as const },
            { label: 'Follow-ups', route: '/(app)/followups', icon: 'clock' as const },
          ].map(m => (
            <Pressable
              key={m.label}
              style={styles.menuPopRow}
              onPress={() => {
                setMoreMenuOpen(false);
                router.push(m.route as never);
              }}
            >
              <Feather name={m.icon} size={15} color={Colors.primary} />
              <Text style={styles.menuPopTxt}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
      </Modal>

      <Modal
        visible={stateEngSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setStateEngSheetOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setStateEngSheetOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>State &amp; sales engineer</Text>
            <Pressable onPress={() => setStateEngSheetOpen(false)}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.flHdr}>State</Text>
          <View style={styles.flWrap}>
            {stateQuickChips.map(st => {
              const on = stateFilter === st;
              return (
                <Pressable
                  key={st}
                  style={[styles.wrapChip, on && styles.wrapChipMint]}
                  onPress={() => {
                    setStateFilter(st);
                    setOwnerFilter('All sales engineers');
                  }}
                >
                  <Text style={[styles.wrapChipTxt, on && styles.wrapChipTxtMint]}>
                    {st === 'All states' ? 'All' : st}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.flHdr}>
            {stateFilter === 'All states'
              ? 'Sales engineer'
              : `Sales engineer · narrowed to ${stateFilter}`}
          </Text>
          <ScrollView style={{ maxHeight: 210 }}>
            {sheetEngineers.map(row => {
              const on = ownerFilter.replace(/ · .*$/, '') === row.label;
              return (
                <Pressable
                  key={row.label}
                  style={[styles.engPickRow, on && styles.engPickRowOn]}
                  onPress={() => {
                    setOwnerFilter(row.label);
                    if (stateFilter === 'All states' && row.stateVal) {
                      setStateFilter(row.stateVal);
                    }
                  }}
                >
                  <Text style={[styles.engPickName, on && { color: Colors.primary, fontFamily: FontFamily.bold }]}>
                    {row.label}
                  </Text>
                  <Text style={styles.engPickCnt}>{`${row.sub}${row.count} leads`}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.sheetFoot}>
            <PrimaryButton
              label="Clear"
              variant="outline"
              onPress={() => {
                setStateFilter('All states');
                setOwnerFilter('All sales engineers');
              }}
              style={{ flex: 1, borderRadius: 12 }}
            />
            <PrimaryButton
              label={`Show ${filtered.length} leads`}
              onPress={() => setStateEngSheetOpen(false)}
              style={{ flex: 1, borderRadius: 12 }}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setFilterSheetOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Filter &amp; sort</Text>
            <Pressable onPress={() => setFilterSheetOpen(false)}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 450 }}>
            <View style={styles.ddGrid2}>
              <Pressable style={styles.ddCol} onPress={() => setPickerKind('state')}>
                <Text style={styles.ddLabel}>STATE</Text>
                <View style={[styles.ddBox, stateFilter !== 'All states' && styles.ddBoxActive]}>
                  <Text style={[styles.ddVal, stateFilter !== 'All states' && styles.ddValActive]} numberOfLines={1}>{stateFilter}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
              <Pressable style={styles.ddCol} onPress={() => setPickerKind('owner')}>
                <Text style={styles.ddLabel}>SALES ENGINEER</Text>
                <View style={[styles.ddBox, ownerFilter !== 'All sales engineers' && styles.ddBoxActive]}>
                  <Text style={[styles.ddVal, ownerFilter !== 'All sales engineers' && styles.ddValActive]} numberOfLines={1}>{ownerFilter.replace(/ · .*$/, '')}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
              <Pressable style={styles.ddCol} onPress={() => setPickerKind('stage')}>
                <Text style={styles.ddLabel}>STAGE</Text>
                <View style={[styles.ddBox, stageFilter !== 'All stages' && styles.ddBoxActive]}>
                  <Text style={[styles.ddVal, stageFilter !== 'All stages' && styles.ddValActive]} numberOfLines={1}>{stageFilter}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
              <Pressable style={styles.ddCol} onPress={() => setPickerKind('fuel')}>
                <Text style={styles.ddLabel}>FUEL</Text>
                <View style={[styles.ddBox, fuelFilter !== 'All fuels' && styles.ddBoxActive]}>
                  <Text style={[styles.ddVal, fuelFilter !== 'All fuels' && styles.ddValActive]} numberOfLines={1}>{fuelFilter}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
              <Pressable style={styles.ddCol} onPress={() => setPickerKind('plant')}>
                <Text style={styles.ddLabel}>PLANT TYPE</Text>
                <View style={[styles.ddBox, plantFilter !== 'All plant types' && styles.ddBoxActive]}>
                  <Text style={[styles.ddVal, plantFilter !== 'All plant types' && styles.ddValActive]} numberOfLines={1}>{plantFilter}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
              <Pressable style={styles.ddCol} onPress={() => setPickerKind('priority')}>
                <Text style={styles.ddLabel}>PRIORITY</Text>
                <View style={[styles.ddBox, priorityFilter !== 'All' && styles.ddBoxActive]}>
                  <Text style={[styles.ddVal, priorityFilter !== 'All' && styles.ddValActive]} numberOfLines={1}>
                    {priorityFilter === 'All' ? 'All priorities' : priorityFilter}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
            </View>

            <Text style={styles.flHdr}>Priority</Text>
            <View style={styles.flWrap}>
              {(['High', 'Medium', 'Low', 'Won'] as PriorityChip[]).map(p => {
                const on = priorityFilter === p;
                return (
                  <Pressable
                    key={p}
                    style={[styles.wrapChip, on && styles.wrapChipMint]}
                    onPress={() => setPriorityFilter(cur => (cur === p ? 'All' : p))}
                  >
                    <Text style={[styles.wrapChipTxt, on && styles.wrapChipTxtMint]}>{p}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.flHdr}>Show only</Text>
            <View style={styles.flWrap}>
              <Pressable
                style={[styles.wrapChip, myLeadsOnly && styles.wrapChipMint]}
                onPress={() => setMyLeadsOnly(v => !v)}
              >
                <Text style={[styles.wrapChipTxt, myLeadsOnly && styles.wrapChipTxtMint]}>My leads</Text>
              </Pressable>
              <Pressable
                style={[styles.wrapChip, followupsDueOnly && styles.wrapChipMint]}
                onPress={() => setFollowupsDueOnly(v => !v)}
              >
                <Text style={[styles.wrapChipTxt, followupsDueOnly && styles.wrapChipTxtMint]}>Follow-ups due</Text>
              </Pressable>
              <Pressable
                style={[styles.wrapChip, openOnly && styles.wrapChipMint]}
                onPress={() => setOpenOnly(v => !v)}
              >
                <Text style={[styles.wrapChipTxt, openOnly && styles.wrapChipTxtMint]}>Open only</Text>
              </Pressable>
            </View>

            <Text style={styles.flHdr}>Sort by column · tap again to reverse</Text>
            <View style={styles.flWrap}>
              {visibleSortPills.map(sp => {
                const on = sortBy === sp.key;
                return (
                  <Pressable
                    key={sp.key}
                    style={[styles.wrapChip, on && styles.wrapChipMint]}
                    onPress={() => {
                      if (sortBy === sp.key) setSortAsc(v => !v);
                      else {
                        setSortBy(sp.key);
                        setSortAsc(['name', 'owner', 'stage', 'code', 'city', 'state', 'plant', 'fuel', 'fu'].includes(sp.key));
                      }
                    }}
                  >
                    <Text style={[styles.wrapChipTxt, on && styles.wrapChipTxtMint]}>
                      {sp.label}
                      {on ? (sortAsc ? ' ▴' : ' ▾') : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.sheetFoot}>
            <PrimaryButton label="Reset" variant="outline" onPress={resetAllFilters} style={{ flex: 1, borderRadius: 12 }} />
            <PrimaryButton
              label={`Show ${filtered.length} leads`}
              onPress={() => setFilterSheetOpen(false)}
              style={{ flex: 1, borderRadius: 12 }}
            />
          </View>
        </View>
      </Modal>

      <PickerSheet
        visible={!!pickerKind}
        title={
          pickerKind === 'state'
            ? 'State'
            : pickerKind === 'owner'
            ? 'Sales engineer'
            : pickerKind === 'stage'
            ? 'Stage'
            : pickerKind === 'fuel'
            ? 'Fuel'
            : pickerKind === 'plant'
            ? 'Plant type'
            : 'Priority'
        }
        options={pickerOpts}
        selected={
          pickerKind === 'state'
            ? stateFilter
            : pickerKind === 'owner'
            ? ownerFilter
            : pickerKind === 'stage'
            ? stageFilter
            : pickerKind === 'fuel'
            ? fuelFilter
            : pickerKind === 'plant'
            ? plantFilter
            : priorityFilter
        }
        onSelect={v => {
          if (pickerKind === 'state') setStateFilter(v);
          else if (pickerKind === 'owner') setOwnerFilter(v);
          else if (pickerKind === 'stage') setStageFilter(v);
          else if (pickerKind === 'fuel') setFuelFilter(v);
          else if (pickerKind === 'plant') setPlantFilter(v);
          else if (pickerKind === 'priority') setPriorityFilter(v as PriorityChip);
        }}
        onClose={() => setPickerKind(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 12, paddingBottom: 92 },

  segTrack: {
    flexDirection: 'row',
    backgroundColor: '#F1F2EF',
    borderRadius: Radius.md,
    padding: 3,
    gap: 2,
    marginBottom: 10,
  },
  segTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.sm + 1,
    alignItems: 'center',
  },
  segTabActive: { backgroundColor: Colors.primary },
  segLabel: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.textMuted },
  segLabelActive: { color: '#FFFFFF', fontFamily: FontFamily.bold },

  bannerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.goldSoft,
    borderColor: Colors.gold,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  bannerText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.text, flex: 1 },
  bannerClear: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.primary },

  kpiGrid6: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  kpiTile: {
    width: '32%',
    flexGrow: 1,
    backgroundColor: Colors.creamWarm,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  kpiNum: { fontFamily: FontFamily.extraBold, fontSize: 15, color: Colors.text },
  kpiHead: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.4,
    color: Colors.textMuted,
    marginTop: 2,
  },
  kpiSub: { fontFamily: FontFamily.regular, fontSize: 8.5, color: Colors.textMuted, marginTop: 2, lineHeight: 11 },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.text, padding: 0 },
  segExplainer: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
    marginBottom: 8,
    lineHeight: 16,
  },

  ddRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  ddGrid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ddCol: { width: '48%', flexGrow: 1 },
  ddLabel: { fontFamily: FontFamily.bold, fontSize: 9.5, letterSpacing: 0.5, color: Colors.textMuted, marginBottom: 3 },
  ddBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  ddBoxActive: {
    borderColor: Colors.primary,
  },
  ddVal: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, flex: 1 },
  ddValActive: { fontFamily: FontFamily.bold, color: Colors.text },

  quickRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 8 },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  pillBtnOn: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  pillTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.text },
  pillTxtOn: { color: Colors.primary },
  chipCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 99,
  },
  chipCountGrn: {
    backgroundColor: Colors.primarySoft,
  },
  chipCountRed: {
    backgroundColor: Colors.terracottaSoft,
  },
  chipCountTxt: {
    fontFamily: FontFamily.monoMedium,
    fontSize: 10,
    fontWeight: '700',
  },
  ofTotal: { marginLeft: 'auto', fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.textMuted },

  sortSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sortSummaryTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.textMuted },

  stateCard: {
    backgroundColor: Colors.cream,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginTop: 4,
  },
  stateTxt: {
    fontFamily: FontFamily.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 8,
  },

  leadCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    padding: 13,
    marginBottom: 10,
  },
  cardRowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  leadTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  equipLine: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 3 },
  locLine: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  contactLine: { flex: 1, fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  fuelBold: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.text, flex: 1 },
  metricRight: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  mutedMeta: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  savText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  fuRight: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  fuOverdue: { color: Colors.red, fontFamily: FontFamily.bold },
  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  ownerTxt: { fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.textMuted },

  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.42)' },
  menuPop: {
    position: 'absolute',
    top: 78,
    right: 14,
    width: 210,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 6,
    elevation: 8,
  },
  menuPopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 10 },
  menuPopTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },

  sheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
  },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text },
  flHdr: { fontFamily: FontFamily.bold, fontSize: 11.5, color: Colors.textMuted, marginTop: 12, marginBottom: 6 },
  flWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  wrapChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  wrapChipMint: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  wrapChipTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text },
  wrapChipTxtMint: { color: Colors.primary },
  engPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: Radius.md,
    marginBottom: 4,
  },
  engPickRowOn: { backgroundColor: Colors.primarySoft },
  engPickName: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  engPickCnt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  sheetFoot: { flexDirection: 'row', gap: 10, marginTop: 14 },
});
