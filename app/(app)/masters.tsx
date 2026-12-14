/**
 * V101 Masters Reference Screen (`app/(app)/masters.tsx`).
 * Mirrors V101 `SCR.masters` and `mastersSeed.json`:
 * - Plant types (22 primary + 37 extra = 59 industrial sectors with mapped equipment)
 * - Equipment master (40 industrial conversion templates)
 * - Fuel master (32 fuels with NCV, efficiency, LPG equivalence & benchmark ₹/unit)
 * - Summary table of all master picklists
 */

import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FoldableCard,
  KvRow,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_MASTERS_SEED } from '../../src/v101/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useQuery } from '@tanstack/react-query';
import { getMasterRecords, getMasterTypes } from '../../src/services/masters';

type MastersTab = 'plant' | 'equip' | 'fuel' | 'all';

const ALL_LIST_SUMMARY: Array<[string, string]> = [
  ['Plant type → main equipment', '22 + Other'],
  ['More plant types', '37 · Admin-enabled'],
  ['Equipment master', '39 + Other'],
  ['Fuel master', '32 · 27 with an estimate'],
  ['Items (Zoho)', '927 · 17 categories'],
  ['Vendor categories (BOQ heads)', '14'],
  ['Stages', '9 · with cadence'],
  ['Payment terms · units', '6 · L · KL · kg · MT · No.'],
];

export default function MastersScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewMastersScreen /> : <ServerMastersScreen />;
}

function ServerMastersScreen() {
  const user = useAuthStore(s => s.user);
  const [tab, setTab] = useState<MastersTab>('plant');
  const [selectedType, setSelectedType] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const type = tab === 'plant' ? 'plant-types' : tab === 'equip' ? 'equipment-types' : tab === 'fuel' ? 'fuels' : selectedType;
  const types = useQuery({ queryKey: ['master-types', user?.id], queryFn: ({ signal }) => getMasterTypes(signal), enabled: tab === 'all' });
  const records = useQuery({ queryKey: ['master', user?.id, type, query, page], queryFn: ({ signal }) => getMasterRecords(type, query, page, signal), enabled: !!type });
  const changeTab = (next: MastersTab) => { setTab(next); setSelectedType(''); setQuery(''); setPage(1); };
  return <View style={styles.screen}><V101Header title="Masters" showBack showBell={false} showAvatar={false} />
    <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={records.isRefetching || types.isRefetching} onRefresh={() => { if (type) void records.refetch(); if (tab === 'all') void types.refetch(); }} />}>
      <BreadcrumbBar parts={['More', 'Masters']} /><Text style={styles.sub}>Reference lists from the server.</Text>
      <View style={{ marginVertical: 10 }}><SegmentedTabs<MastersTab> small value={tab} onChange={changeTab} options={[{ key: 'plant', label: 'Plants' }, { key: 'equip', label: 'Equipment' }, { key: 'fuel', label: 'Fuels' }, { key: 'all', label: 'All lists' }]} /></View>
      {tab === 'all' && !selectedType ? types.isPending ? <ActivityIndicator color={Colors.primary} /> : types.isError ? <Text style={styles.sub} onPress={() => void types.refetch()}>{types.error.message} · Tap to retry</Text> : Object.keys(types.data.data).sort().map(key => <Pressable key={key} onPress={() => { setSelectedType(key); setPage(1); }}><V101Card><Text style={styles.title}>{key.replace(/-/g, ' ')}</Text></V101Card></Pressable>) : <>
        {tab === 'all' ? <Text style={styles.countMeta} onPress={() => { setSelectedType(''); setPage(1); }}>‹ All lists · {type}</Text> : null}
        <SearchBar value={query} onChangeText={value => { setQuery(value); setPage(1); }} placeholder="Search master items…" />
        {records.isPending ? <ActivityIndicator color={Colors.primary} /> : records.isError ? <Text style={styles.sub} onPress={() => void records.refetch()}>{records.error.message} · Tap to retry</Text> : <>
          <Text style={styles.countMeta}>{records.data.meta.total} records</Text>
          {records.data.data.length ? records.data.data.map(item => <V101Card key={item.id}><View style={styles.rowBetween}><Text style={styles.title}>{item.name || item.code || item.id}</Text><TagPill label={item.active === false ? 'Inactive' : 'Active'} tone="grn" /></View>{item.code ? <Text style={styles.sub}>{item.code}</Text> : null}{Object.entries(item).filter(([key, value]) => ['lpgConversionFactor', 'co2Factor', 'capacityKg', 'dimension'].includes(key) && value != null).map(([key, value]) => <KvRow key={key} label={key} value={String(value)} />)}</V101Card>) : <Text style={styles.sub}>No records found.</Text>}
          <View style={styles.rowBetween}><Text style={styles.countMeta} onPress={() => setPage(Math.max(1, page - 1))}>{page > 1 ? 'Previous' : ''}</Text><Text style={styles.countMeta}>Page {page}</Text><Text style={styles.countMeta} onPress={() => { if (page * records.data.meta.pageSize < records.data.meta.total) setPage(page + 1); }}>{page * records.data.meta.pageSize < records.data.meta.total ? 'Next' : ''}</Text></View>
        </>}
      </>}
    </ScrollView></View>;
}

function PreviewMastersScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';

  const [tab, setTab] = useState<MastersTab>('plant');
  const [query, setQuery] = useState('');

  const plantCards = useMemo(() => {
    const p1 = V101_MASTERS_SEED.phones.find(p => p.idx === 1)?.cards || [];
    const p2 = V101_MASTERS_SEED.phones.find(p => p.idx === 2)?.cards || [];
    const combined = [...p1, ...p2];
    const q = query.trim().toLowerCase();
    return q ? combined.filter(c => c.raw.toLowerCase().includes(q)) : combined;
  }, [query]);

  const equipCards = useMemo(() => {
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
      <V101Header title="Masters" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar parts={['More', 'Masters']} />
        <Text style={styles.sub}>
          {isAdmin
            ? 'Master reference lists · pickers across Leads, Proposals and Vendors read from these tables.'
            : 'Read-only · edited by the admin team. Pickers on the lead form use these lists offline.'}
        </Text>

        <View style={{ marginVertical: 10 }}>
          <SegmentedTabs<MastersTab>
            small
            value={tab}
            onChange={setTab}
            options={[
              { key: 'plant', label: 'Plants' },
              { key: 'equip', label: 'Equipment' },
              { key: 'fuel', label: 'Fuels' },
              { key: 'all', label: 'All lists' },
            ]}
          />
        </View>

        {tab !== 'all' ? (
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search master items…" />
        ) : null}

        {tab === 'plant' ? (
          <View>
            <Text style={styles.countMeta}>{`${plantCards.length} plant types`}</Text>
            {plantCards.map((c, idx) => (
              <FoldableCard
                key={`${c.title}-${idx}`}
                title={c.title || 'Plant type'}
                defaultCollapsed={idx > 3 && !query}
              >
                <Text style={styles.rawText}>{c.raw.replace(c.title, '').trim() || c.ps.join(', ')}</Text>
              </FoldableCard>
            ))}
          </View>
        ) : null}

        {tab === 'equip' ? (
          <View>
            <Text style={styles.countMeta}>{`${equipCards.length} equipment specifications`}</Text>
            {equipCards.map((c, idx) => (
              <V101Card key={idx}>
                <Text style={styles.title}>{c.raw.split('Today')[0]?.trim()}</Text>
                <Text style={styles.sub}>{c.ps[0] || c.raw}</Text>
              </V101Card>
            ))}
          </View>
        ) : null}

        {tab === 'fuel' ? (
          <View>
            <Text style={styles.countMeta}>{`${fuelCards.length} fuels`}</Text>
            {fuelCards.map((c, idx) => (
              <V101Card key={idx}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{c.raw.split('Liquid')[0]?.split('Solid')[0]?.split('Electric')[0]?.split('Gaseous')[0]?.trim()}</Text>
                  {c.tags[0] ? <TagPill label={c.tags[0]} tone="grn" /> : null}
                </View>
                <Text style={styles.sub}>{c.ps[0]}</Text>
                <View style={{ marginTop: 6 }}>
                  {c.kvs.map((kv, ki) => (
                    <KvRow key={kv[0]} label={kv[0]} value={kv[1]} mono last={ki === c.kvs.length - 1} />
                  ))}
                </View>
              </V101Card>
            ))}
          </View>
        ) : null}

        {tab === 'all' ? (
          <V101Card>
            {ALL_LIST_SUMMARY.map((m, idx) => (
              <KvRow key={m[0]} label={m[0]} value={m[1]} mono last={idx === ALL_LIST_SUMMARY.length - 1} />
            ))}
          </V101Card>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  countMeta: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted, marginBottom: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, flex: 1 },
  rawText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.text, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
