import React, { useMemo, useState } from 'react';
import {
  Modal,
  ActivityIndicator,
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
import { useAuthStore } from '../../../src/auth/store';
import { canEditMasters, canManageTeam } from '../../../src/auth/roles';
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
  TagPill,
  toneForBand,
  toneForStage,
} from '../../../src/components/v101/V101UI';
import { PickerSheet, type SheetOption } from '../../../src/components/v101/V101Sheets';
import { personForRole, useV101Store, V101_OPTIONS, V101_TODAY } from '../../../src/v101/store';
import { calcRetailLead, calcTeaasLead } from '../../../src/v101/calcs';
import type { LeadSegment } from '../../../src/v101/types';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { useQuery } from '@tanstack/react-query';
import { getLeadOptions, getLeadSummary, listLeads } from '../../../src/services/leads';

type SortKey = 'score' | 'fu' | 'sav' | 'kg' | 'monthlyL' | 'stage' | 'name' | 'owner';
type PriorityChip = 'All' | 'High' | 'Medium' | 'Low' | 'Won';

const SEGMENTS: Array<{ key: LeadSegment; label: string }> = [
  { key: 'ind', label: 'Industrial' },
  { key: 'retail', label: 'Retail' },
  { key: 'teaas', label: 'TEaaS' },
];

const SORT_PILLS: Array<{ key: SortKey; label: string }> = [
  { key: 'score', label: 'Score' },
  { key: 'fu', label: 'Follow-up' },
  { key: 'sav', label: 'Saving' },
  { key: 'kg', label: 'LPG kg/mo' },
  { key: 'monthlyL', label: 'Monthly L' },
  { key: 'stage', label: 'Stage' },
  { key: 'name', label: 'Company' },
  { key: 'owner', label: 'Owner' },
];

const STATE_CHIPS = ['All states', 'Telangana', 'Andhra Pradesh', 'Karnataka', 'Odisha', 'Maharashtra'];

export default function LeadsIndexScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewLeadsIndexScreen /> : <ServerLeadsIndexScreen />;
}

function ServerLeadsIndexScreen() {
  const user = useAuthStore(s => s.user);
  const [seg, setSeg] = useState<LeadSegment>('ind');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const options = useQuery({ queryKey: ['lead-options', user?.id], queryFn: ({ signal }) => getLeadOptions(signal) });
  const leadTypeId = options.data?.data['lead-types'].find(option => option.code === seg)?.id;
  const leads = useQuery({ queryKey: ['leads', user?.id, leadTypeId, query, page], queryFn: ({ signal }) => listLeads(leadTypeId!, query.trim(), page, signal), enabled: !!leadTypeId });
  const summary = useQuery({ queryKey: ['lead-summary', user?.id, leadTypeId, query], queryFn: ({ signal }) => getLeadSummary(leadTypeId!, query.trim(), signal), enabled: !!leadTypeId });
  const refresh = () => { void options.refetch(); if (leadTypeId) { void leads.refetch(); void summary.refetch(); } };
  return <View style={styles.root}><V101Header title="Leads" showSearch showBell={false} showAvatar={false} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={leads.isRefetching || summary.isRefetching || options.isRefetching} onRefresh={refresh} />}>
      <View style={styles.segTrack}>{SEGMENTS.map(item => <Pressable key={item.key} style={[styles.segTab, seg === item.key && styles.segTabActive]} onPress={() => { setSeg(item.key); setPage(1); }}><Text style={[styles.segLabel, seg === item.key && styles.segLabelActive]}>{item.label}</Text></Pressable>)}</View>
      {summary.data ? <View style={styles.kpiGrid6}>{[['OPEN LEADS', summary.data.data.open], ['HIGH PRIORITY', summary.data.data.highPriority], ['FOLLOW-UPS DUE', summary.data.data.followUpsDue]].map(([label, value]) => <View style={styles.kpiTile} key={label}><Text style={styles.kpiNum}>{value}</Text><Text style={styles.kpiHead}>{label}</Text></View>)}</View> : null}
      <View style={styles.searchBox}><Feather name="search" size={14} color={Colors.textLight} /><TextInput style={styles.searchInput} value={query} onChangeText={value => { setQuery(value); setPage(1); }} placeholder="Search company, city, contact…" placeholderTextColor={Colors.textLight} /></View>
      {options.isPending || (!!leadTypeId && leads.isPending) ? <ActivityIndicator color={Colors.primary} /> : options.isError || leads.isError ? <Text style={styles.mutedMeta} onPress={refresh}>{options.error?.message || leads.error?.message} · Tap to retry</Text> : !leadTypeId ? <Text style={styles.mutedMeta}>This lead type is not configured in master data.</Text> : leads.data && leads.data.data.length ? <>
        <Text style={styles.sortSummaryTxt}>{leads.data.meta.total} leads</Text>
        {leads.data.data.map(lead => <Pressable key={lead.id} style={styles.leadCard} onPress={() => router.push({ pathname: `/(app)/leads/${seg === 'ind' ? 'industrial' : seg}/[id]`, params: { id: lead.id } } as never)}>
          <View style={styles.cardRowBetween}><Text style={styles.leadTitle} numberOfLines={2}>{lead.companyName}</Text>{lead.priorityBand ? <TagPill label={`${lead.priorityBand}${lead.score != null ? ` ${lead.score}` : ''}`} tone={toneForBand(lead.priorityBand)} /> : null}</View>
          <Text style={styles.equipLine}>{lead.code || ''}</Text>{lead.city ? <Text style={styles.locLine}>{lead.city}</Text> : null}
          <View style={styles.cardRowBetween}><Text style={styles.contactLine}>{lead.contactName || ''}</Text>{lead.stageId ? <TagPill label={options.data?.data['lead-stages'].find(x => x.id === lead.stageId)?.name || 'Stage'} tone="grn" /> : null}</View>
          {lead.followUpDate ? <Text style={styles.fuRight}>Follow-up · {lead.followUpDate}</Text> : null}
        </Pressable>)}
        <View style={styles.cardRowBetween}><Text style={styles.sortSummaryTxt} onPress={() => setPage(Math.max(1, page - 1))}>{page > 1 ? 'Previous' : ''}</Text><Text style={styles.sortSummaryTxt}>Page {page}</Text><Text style={styles.sortSummaryTxt} onPress={() => { if (page * leads.data.meta.pageSize < leads.data.meta.total) setPage(page + 1); }}>{page * leads.data.meta.pageSize < leads.data.meta.total ? 'Next' : ''}</Text></View>
      </> : <Text style={styles.mutedMeta}>No leads found.</Text>}
    </ScrollView><FloatingFab onPress={() => router.push('/(app)/leads/create' as never)} /></View>;
}

function PreviewLeadsIndexScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const isAdmin = canEditMasters(roleKey);
  const me = personForRole(roleKey);

  const leads = useV101Store(s => s.leads);
  const tasks = useV101Store(s => s.tasks);

  const [seg, setSeg] = useState<LeadSegment>('ind');
  const [query, setQuery] = useState('');

  // Quick toggles matching Phones #5-#8
  const [myLeadsOnly, setMyLeadsOnly] = useState(false);
  const [followupsDueOnly, setFollowupsDueOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [subChip, setSubChip] = useState<'all' | 'due' | 'high'>('all');

  // Filter values
  const [stateFilter, setStateFilter] = useState('All states');
  const [ownerFilter, setOwnerFilter] = useState('All sales engineers');
  const [stageFilter, setStageFilter] = useState('All stages');
  const [fuelFilter, setFuelFilter] = useState('All fuels');
  const [plantFilter, setPlantFilter] = useState('All plant types');
  const [priorityFilter, setPriorityFilter] = useState<PriorityChip>('All');

  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [sortAsc, setSortAsc] = useState(false);

  // Sheets & modals
  const [stateEngSheetOpen, setStateEngSheetOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pickerKind, setPickerKind] = useState<'state' | 'owner' | 'stage' | 'fuel' | 'plant' | 'priority' | null>(null);

  const segLeads = useMemo(
    () => leads.filter(l => l.seg === seg),
    [leads, seg],
  );

  // Narrowed by State & Engineer for top KPI grid & banners
  const scopeBase = useMemo(() => {
    return segLeads.filter(l => {
      if (stateFilter !== 'All states' && l.state !== stateFilter) return false;
      if (ownerFilter !== 'All sales engineers' && l.owner !== ownerFilter.replace(/ · .*$/, '')) return false;
      return true;
    });
  }, [segLeads, stateFilter, ownerFilter]);

  const kpis = useMemo(() => {
    const open = scopeBase.filter(l => l.st !== 'Won' && l.st !== 'Lost');
    const won = scopeBase.filter(l => l.st === 'Won');
    const high = open.filter(l => l.band === 'High');
    const med = open.filter(l => l.band === 'Medium');
    const low = open.filter(l => l.band === 'Low');
    const overdue = open.filter(l => !!l.fu && l.fu < V101_TODAY);
    const todayDue = open.filter(l => l.fu === V101_TODAY);
    const due = [...overdue, ...todayDue];

    const pipeKg = open.reduce((s, l) => s + (l.kgN || 0), 0);
    const pipeTon = Math.round(pipeKg / 1000);
    const cylPerDay = Math.round(pipeKg / 30 / 425);
    const savMoTotal = open.reduce((s, l) => s + (l.savN || 0), 0);
    const wonTon = Math.round(
      won.reduce((s, l) => s + ((l.wonT || 0) * 1000 || l.kgN || 0), 0) / 1000,
    );

    const dealMo = open.reduce((s, l) => {
      if (l.lines?.length) return s + calcRetailLead(l.lines).dealMo;
      return s + (l.dealMo || 0);
    }, 0);
    const dealYr = dealMo * 12;
    const mMo = open.reduce((s, l) => {
      if (l.lines?.length) return s + calcRetailLead(l.lines).mMo;
      return s;
    }, 0);
    const cylMo = open.reduce((s, l) => {
      if (l.lines?.length) return s + calcRetailLead(l.lines).cyl;
      return s + (l.cylMo || 0);
    }, 0);
    const wonCyl = won.reduce((s, l) => {
      if (l.lines?.length) return s + calcRetailLead(l.lines).cyl;
      return s + (l.cylMo || 0);
    }, 0);
    const wonDealMo = won.reduce((s, l) => {
      if (l.lines?.length) return s + calcRetailLead(l.lines).dealMo;
      return s + (l.dealMo || 0);
    }, 0);
    const wonMMo = won.reduce((s, l) => {
      if (l.lines?.length) return s + calcRetailLead(l.lines).mMo;
      return s;
    }, 0);

    let tKcal = 0;
    let tSteam = 0;
    let tBill = 0;
    let tSaving = 0;
    open.forEach(l => {
      if (l.teq?.length) {
        const tc = calcTeaasLead({
          teq: l.teq,
          cur: l.cur,
          tariff: l.tariff,
          desig: l.desig,
          contact: l.contact,
          email: l.email,
          st: l.st,
        });
        tKcal += tc.kcal;
        tSteam += tc.steam;
        tBill += tc.bill;
        if (tc.saving && tc.saving > 0) tSaving += tc.saving;
      } else {
        tKcal += l.kcal || 0;
        if (l.savN && l.savN > 0) tSaving += l.savN;
      }
    });

    const kcalText =
      tKcal >= 1e5 ? `${(tKcal / 1e5).toFixed(1)} lakh` : inr(Math.round(tKcal));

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
  }, [scopeBase]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scopeBase.filter(l => {
      const isOpen = l.st !== 'Won' && l.st !== 'Lost';
      if (
        q &&
        !`${l.id} ${l.n} ${l.city} ${l.state} ${l.fuel} ${l.plant} ${l.equip} ${l.contact} ${l.owner}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (myLeadsOnly && l.owner !== me.n) return false;
      if (openOnly && !isOpen) return false;
      if ((followupsDueOnly || subChip === 'due') && !(isOpen && !!l.fu && l.fu <= V101_TODAY)) return false;
      if (subChip === 'high' && !(isOpen && l.band === 'High')) return false;

      if (priorityFilter === 'Won' && l.st !== 'Won') return false;
      if (priorityFilter !== 'All' && priorityFilter !== 'Won' && l.band !== priorityFilter) return false;

      if (stageFilter !== 'All stages' && l.st !== stageFilter) return false;
      if (fuelFilter !== 'All fuels' && !l.fuel.toLowerCase().includes(fuelFilter.toLowerCase().slice(0, 8))) return false;
      if (plantFilter !== 'All plant types' && !l.plant.toLowerCase().includes(plantFilter.toLowerCase().slice(0, 8))) return false;
      return true;
    });

    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'score') return (a.score - b.score) * dir;
      if (sortBy === 'sav') return ((a.savN || 0) - (b.savN || 0)) * dir;
      if (sortBy === 'kg') return ((a.kgN || 0) - (b.kgN || 0)) * dir;
      if (sortBy === 'monthlyL') {
        const mA = (a.dailyUse || 0) * 30;
        const mB = (b.dailyUse || 0) * 30;
        return (mA - mB) * dir;
      }
      if (sortBy === 'stage') return a.st.localeCompare(b.st) * dir;
      if (sortBy === 'name') return a.n.localeCompare(b.n) * dir;
      if (sortBy === 'owner') return a.owner.localeCompare(b.owner) * dir;
      return (a.fu || '9999').localeCompare(b.fu || '9999') * (sortAsc ? 1 : -1);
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
    me.n,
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

  // Engineers filtered dynamically by selected state (Phone #6 behavior)
  const sheetEngineers = useMemo(() => {
    const baseState = stateFilter === 'All states' ? segLeads : segLeads.filter(l => l.state === stateFilter);
    const counts: Record<string, number> = {};
    const stateOfEng: Record<string, string> = {};
    baseState.forEach(l => {
      const ow = l.owner || 'Unassigned';
      counts[ow] = (counts[ow] || 0) + 1;
      if (!stateOfEng[ow] && l.state) stateOfEng[ow] = l.state;
    });
    const rows = [
      { label: 'All sales engineers', sub: '', stateVal: '', count: baseState.length },
      ...Object.keys(counts)
        .filter(n => n !== 'Unassigned')
        .sort()
        .map(n => ({ label: n, sub: `${stateOfEng[n] || ''} · `, stateVal: stateOfEng[n] || '', count: counts[n] })),
      { label: 'Unassigned', sub: '', stateVal: '', count: counts.Unassigned || 0 },
    ];
    return rows;
  }, [segLeads, stateFilter]);

  const openTaskByLead = useMemo(() => {
    const map: Record<string, boolean> = {};
    tasks.forEach(t => {
      if (!t.del && t.col !== 'done' && t.lead) map[t.lead] = true;
    });
    return map;
  }, [tasks]);

  const pickerOpts: SheetOption[] = useMemo(() => {
    if (pickerKind === 'state') {
      return V101_OPTIONS.lists.state.map(o => ({ value: o.t, label: o.t }));
    }
    if (pickerKind === 'owner') {
      return V101_OPTIONS.lists.engineer.map(o => ({ value: o.t, label: o.t }));
    }
    if (pickerKind === 'stage') {
      return V101_OPTIONS.lists.stage.map(o => ({ value: o.t, label: o.t }));
    }
    if (pickerKind === 'fuel') {
      return V101_OPTIONS.lists.fuelF.map(o => ({ value: o.t, label: o.t }));
    }
    if (pickerKind === 'plant') {
      return [
        { value: 'All plant types', label: 'All plant types' },
        ...V101_OPTIONS.lists.plantF.map(o => ({ value: o.t, label: o.t })),
      ];
    }
    if (pickerKind === 'priority') {
      return ['All', 'High', 'Medium', 'Low', 'Won'].map(x => ({ value: x, label: x === 'All' ? 'All priorities' : x }));
    }
    return [];
  }, [pickerKind]);

  function openLeadDetail(id: string, segment: LeadSegment) {
    if (segment === 'retail') {
      router.push({ pathname: '/(app)/leads/retail/[id]', params: { id } } as never);
    } else if (segment === 'teaas') {
      router.push({ pathname: '/(app)/leads/teaas/[id]', params: { id } } as never);
    } else {
      router.push({ pathname: '/(app)/leads/industrial/[id]', params: { id } } as never);
    }
  }

  const sortLabelText = useMemo(() => {
    const lab = SORT_PILLS.find(s => s.key === sortBy)?.label || 'Score';
    if (sortBy === 'name' || sortBy === 'owner' || sortBy === 'stage') {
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

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* 3 Segment Tabs: Industrial | Retail | TEaaS (matches Phones #5–#8) */}
        <View style={styles.segTrack}>
          {SEGMENTS.map(s => {
            const active = seg === s.key;
            return (
              <Pressable
                key={s.key}
                style={[styles.segTab, active && styles.segTabActive]}
                onPress={() => setSeg(s.key)}
              >
                <Text style={[styles.segLabel, active && styles.segLabelActive]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Filtered Warm-Cream Banner (Phone #7) */}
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

        {/* 6-Tile Rich KPI Grid (3 cols x 2 rows) matching Phones #5 & #7 */}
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

          <Pressable style={styles.kpiTile} onPress={() => setSubChip(c => (c === 'due' ? 'all' : 'due'))}>
            <Text style={[styles.kpiNum, { color: Colors.red }]}>{kpis.due}</Text>
            <Text style={styles.kpiHead}>FOLLOW-UPS DUE</Text>
            <Text style={styles.kpiSub}>{`${kpis.overdue} overdue · ${kpis.todayDue} today`}</Text>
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
                : 'open leads at Dec-2026 prices'}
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

        {/* Search Input (below KPI grid as in Phone #5; collapsed on Phone #7 scoped view) */}
        {!showFilterBanner || query.length > 0 ? (
          <View style={styles.searchBox}>
            <Feather name="search" size={14} color={Colors.textLight} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search company, city, state, contact, phone, notes…"
              placeholderTextColor={Colors.textLight}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Feather name="x-circle" size={14} color={Colors.textLight} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* STATE & SALES ENGINEER Dropdown Selectors (Phone #5) */}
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

        {/* Quick Toggle Pills Row */}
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

        {/* Sorted by status + reverse toggle */}
        <Pressable
          style={styles.sortSummaryRow}
          onPress={() => setSortAsc(v => !v)}
        >
          <Text style={styles.sortSummaryTxt}>{sortLabelText}</Text>
          <Feather name="repeat" size={14} color={Colors.textMuted} />
        </Pressable>

        {/* Lead Cards (Numbered & Rich — matching Phones #5 & #7) */}
        {filtered.map((l, idx) => {
          const isOpen = l.st !== 'Won' && l.st !== 'Lost';
          const over = isOpen && !!l.fu && l.fu < V101_TODAY;
          const todayFu = isOpen && l.fu === V101_TODAY;
          const hasOpenTask = openTaskByLead[l.n] || openTaskByLead[l.id];
          const fuText = l.fu
            ? over
              ? `overdue · ${hasOpenTask ? 'task open' : 'no task'} · ${formatDMY(l.fu).slice(0, 6)}`
              : todayFu
              ? `today · ${formatDMY(l.fu).slice(0, 6)}`
              : `follow-up ${formatDMY(l.fu).slice(0, 6)}`
            : l.st;
          const parsedCellHrs = l.cells?.[6] ? parseInt(l.cells[6].replace(/<[^>]+>/g, '').trim(), 10) : 0;
          const hrs = l.hours || (Number.isFinite(parsedCellHrs) && parsedCellHrs > 0 ? parsedCellHrs : 10);
          const parsedQ = l.q ? parseInt(String(l.q).replace(/[^0-9]/g, ''), 10) : 0;
          const monthlyL =
            (l.dailyUse ? l.dailyUse * 30 : 0) ||
            (Number.isFinite(parsedQ) && parsedQ > 0 ? parsedQ : 0) ||
            Math.round((l.kgN || 0) / 0.68);
          const lph = monthlyL ? Math.round(monthlyL / (30 * hrs)) : 0;
          const kph = l.kgN ? Math.round(l.kgN / (30 * hrs)) : 0;

          return (
            <Pressable
              key={l.id}
              style={({ pressed }) => [styles.leadCard, pressed && { borderColor: Colors.primary }]}
              onPress={() => openLeadDetail(l.id, l.seg)}
            >
              <View style={styles.cardRowBetween}>
                <Text style={styles.leadTitle} numberOfLines={1}>
                  {`${idx + 1}. ${l.n}`}
                </Text>
                <TagPill label={`${l.band} ${l.score}`} tone={toneForBand(l.band)} />
              </View>

              <Text style={styles.equipLine} numberOfLines={2}>
                {`${l.equip} · ${l.id}`}
              </Text>
              <Text style={styles.locLine} numberOfLines={1}>
                {`${l.city}, ${l.state} · ${l.plant}`}
              </Text>

              <View style={[styles.cardRowBetween, { marginTop: 4 }]}>
                <Text style={styles.contactLine} numberOfLines={1}>
                  {`${l.contact}${l.desig ? ` · ${l.desig}` : ''}`}
                </Text>
                <TagPill label={l.st} tone={toneForStage(l.st)} />
              </View>

              {seg === 'ind' ? (
                <>
                  <View style={[styles.cardRowBetween, { marginTop: 6 }]}>
                    <Text style={styles.fuelBold} numberOfLines={1}>
                      {l.fuel || '—'}
                    </Text>
                    {monthlyL > 0 ? (
                      <Text style={styles.metricRight}>
                        {`${inr(monthlyL)} L/mo · ${inr(lph)} L/hr`}
                      </Text>
                    ) : null}
                  </View>

                  <View style={[styles.cardRowBetween, { marginTop: 2 }]}>
                    <Text style={styles.mutedMeta}>{`Hrs/day ${hrs}`}</Text>
                    {l.kgN > 0 ? (
                      <Text style={styles.metricRight}>
                        LPG <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{inr(l.kgN)}</Text>{` kg/mo · ${inr(kph)} kg/hr`}
                      </Text>
                    ) : null}
                  </View>

                  <View style={[styles.cardRowBetween, { marginTop: 3 }]}>
                    <Text style={styles.savText}>
                      {l.savN > 0 ? (
                        <>
                          Saving <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{`₹${inr(l.savN)}/mo`}</Text>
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
                (() => {
                  const rc = l.lines?.length ? calcRetailLead(l.lines) : null;
                  const cyl = rc?.cyl ?? l.cylMo ?? 0;
                  const dealYr = rc?.dealYr ?? l.dealYr ?? (l.dealMo ? l.dealMo * 12 : 0);
                  const mMo = rc?.mMo ?? 0;
                  const linesSummary = l.lines?.length
                    ? l.lines.map(x => `${x.type} ${x.brand === 'Others' ? x.bo || 'Other' : x.brand} × ${x.qty}`).join(' + ')
                    : l.q || 'LPG cylinders';
                  return (
                    <>
                      <Text style={[styles.mutedMeta, { marginTop: 6 }]} numberOfLines={1}>
                        <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{inr(cyl)}</Text>
                        {` cyl/month · ${linesSummary}`}
                      </Text>
                      <View style={[styles.cardRowBetween, { marginTop: 3 }]}>
                        <Text style={styles.savText} numberOfLines={1}>
                          {isAdmin && mMo > 0 ? (
                            <>
                              Margin <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{`₹${inr(Math.round(mMo))}`}</Text>/mo ·{' '}
                            </>
                          ) : null}
                          Deal <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{formatLakhCrore(dealYr)}</Text>/yr
                        </Text>
                        <Text style={[styles.fuRight, over && styles.fuOverdue]} numberOfLines={1}>
                          {fuText}
                        </Text>
                      </View>
                    </>
                  );
                })()
              ) : (
                (() => {
                  const tc = l.teq?.length
                    ? calcTeaasLead({ teq: l.teq, cur: l.cur, tariff: l.tariff, desig: l.desig, contact: l.contact, email: l.email, st: l.st })
                    : null;
                  const kcalVal = tc?.kcal ?? l.kcal ?? 0;
                  const kcalTxt = kcalVal >= 1e5 ? `${(kcalVal / 1e5).toFixed(1)} lakh kcal/hr` : kcalVal > 0 ? `${inr(Math.round(kcalVal))} kcal/hr` : '—';
                  const savVal = tc?.saving ?? (l.savN > 0 ? l.savN : null);
                  return (
                    <>
                      <Text style={[styles.mutedMeta, { marginTop: 6 }]} numberOfLines={1}>
                        {l.equip || '—'}
                      </Text>
                      <View style={[styles.cardRowBetween, { marginTop: 2 }]}>
                        <Text style={styles.savText}>
                          Heat <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{kcalTxt}</Text>
                        </Text>
                        <Text style={styles.metricRight} numberOfLines={1}>
                          {l.cur?.fuel || l.fuel || ''}
                        </Text>
                      </View>
                      <View style={[styles.cardRowBetween, { marginTop: 3 }]}>
                        <Text style={styles.savText}>
                          Saving <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{savVal != null ? formatLakhCrore(savVal) : '—'}</Text>/mo
                        </Text>
                        <Text style={[styles.fuRight, over && styles.fuOverdue, todayFu && { color: Colors.amber }]} numberOfLines={1}>
                          {fuText}
                        </Text>
                      </View>
                    </>
                  );
                })()
              )}

              <View style={styles.ownerRow}>
                <Feather name="user" size={11} color={Colors.textMuted} />
                <Text style={styles.ownerTxt}>{`${l.owner || 'Unassigned'} · ${l.state}`}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <FloatingFab onPress={() => router.push('/(app)/leads/create' as never)} />

      {/* Quick Overflow Menu */}
      <Modal visible={moreMenuOpen} transparent animationType="fade" onRequestClose={() => setMoreMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMoreMenuOpen(false)} />
        <View style={styles.menuPop}>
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

      {/* Phone #6: State & Sales Engineer Sheet */}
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
            {STATE_CHIPS.map(st => {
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

      {/* Phone #8: Full Filter & Sort Bottom Sheet */}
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

            <Text style={styles.flHdr}>Sort by · tap again to reverse</Text>
            <View style={styles.flWrap}>
              {SORT_PILLS.map(sp => {
                const on = sortBy === sp.key;
                return (
                  <Pressable
                    key={sp.key}
                    style={[styles.wrapChip, on && styles.wrapChipMint]}
                    onPress={() => {
                      if (sortBy === sp.key) setSortAsc(v => !v);
                      else {
                        setSortBy(sp.key);
                        setSortAsc(sp.key === 'name' || sp.key === 'owner' || sp.key === 'fu');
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
    backgroundColor: Colors.cream,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  kpiNum: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
  kpiHead: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.4,
    color: Colors.textMuted,
    marginTop: 2,
  },
  kpiSub: { fontFamily: FontFamily.regular, fontSize: 9.5, color: Colors.textMuted, marginTop: 2, lineHeight: 12 },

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

  leadCard: {
    backgroundColor: Colors.cream,
    borderRadius: 16,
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
