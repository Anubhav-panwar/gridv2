import React, { useMemo, useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerStockScreen } from '../../../src/components/v101/ServerInventoryScreens';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../../../src/auth/store';
import { canManageTeam } from '../../../src/auth/roles';
import { Colors, FontFamily, Radius, inr } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import {
  KvRow,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../../src/components/v101/V101UI';
import {
  computeInventorySnapshot,
  useV101Store,
  V101_REORDER,
} from '../../../src/v101/store';

export default function StockScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewStockScreen />;
  return <ServerStockScreen />;
}

function PreviewStockScreen() {
  const user = useAuthStore(s => s.user);
  const isMgr = canManageTeam(user?.role.key || 'MEMBER');
  const { invMoves, leads } = useV101Store();

  const [wh, setWh] = useState<'ALL' | 'LBN' | 'DLP'>('ALL');
  const [query, setQuery] = useState('');
  const [serialQuery, setSerialQuery] = useState('');

  const snap = useMemo(() => computeInventorySnapshot(invMoves), [invMoves]);
  const waitCount = invMoves.filter(m => m.st === 'requested' || m.st === 'pending').length;
  const transitCount = invMoves.filter(m => m.st === 'dispatched').length;

  const serialMatches = useMemo(() => {
    const q = serialQuery.trim().toUpperCase();
    if (!q) return [];
    return Object.values(snap.sn)
      .filter(s => s.sn.includes(q))
      .slice(0, 5);
  }, [snap.sn, serialQuery]);

  const stockedList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snap.stocked().filter(name => {
      if (q && !name.toLowerCase().includes(q)) return false;
      if (wh !== 'ALL' && snap.onHand(name, wh) === 0 && snap.reserved(name, wh) === 0) return false;
      return true;
    });
  }, [snap, query, wh]);

  return (
    <View style={styles.root}>
      <V101Header title="Stock & deliveries" showBack showBell={false} />

      <View style={styles.top}>
        <SegmentedTabs
          small
          value={wh}
          onChange={setWh}
          options={[
            { key: 'ALL', label: 'Both warehouses' },
            { key: 'LBN', label: 'LB Nagar' },
            { key: 'DLP', label: 'Dulapally' },
          ]}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <PrimaryButton
            small
            variant="outline"
            icon="package"
            label={`Deliveries${isMgr && waitCount ? ` · ${waitCount}` : transitCount ? ` · ${transitCount}` : ''}`}
            onPress={() => router.push('/(app)/inventory/deliveries')}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            small
            icon="plus"
            label="Request material"
            onPress={() => router.push('/(app)/inventory/request')}
            style={{ flex: 1 }}
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Serial Finder */}
        <V101Card>
          <Text style={styles.secHdr}>Find a serial number</Text>
          <SearchBar
            value={serialQuery}
            onChangeText={setSerialQuery}
            placeholder="Type serial e.g. VR150 or TF439…"
          />
          {serialMatches.map(s => {
            const l = s.lead ? leads.find(x => x.id === s.lead) : null;
            return (
              <View key={s.sn} style={styles.snRow}>
                <Text style={styles.mono}>{s.sn}</Text>
                <Text style={styles.snItem}>{s.item}</Text>
                <Text style={styles.snWhere}>
                  {s.where === 'cust' && l
                    ? `At ${l.n} (${s.dc || 'Delivered'})`
                    : s.where === 'transit'
                    ? `In transit (${s.dc || ''})`
                    : s.where === 'LBN'
                    ? 'LB Nagar warehouse'
                    : s.where === 'DLP'
                    ? 'Dulapally warehouse'
                    : s.where}
                </Text>
              </View>
            );
          })}
        </V101Card>

        <View style={{ marginBottom: 10 }}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search stock items…" />
        </View>

        {stockedList.map(name => {
          const lbn = snap.onHand(name, 'LBN');
          const dlp = snap.onHand(name, 'DLP');
          const resLbn = snap.reserved(name, 'LBN');
          const resDlp = snap.reserved(name, 'DLP');
          const totAvail = lbn - resLbn + (dlp - resDlp);
          const reorder = V101_REORDER[name] || 0;
          const low = totAvail <= reorder && reorder > 0;
          const unitCost = snap.avgCost(name);

          return (
            <V101Card key={name}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={styles.itemName}>{name}</Text>
                <TagPill label={low ? 'Low stock' : `${totAvail} free`} tone={low ? 'ter' : 'grn'} />
              </View>
              <KvRow label="LB Nagar" value={`${lbn} on hand · ${resLbn} reserved`} />
              <KvRow label="Dulapally" value={`${dlp} on hand · ${resDlp} reserved`} />
              <KvRow label="Avg cost / unit" value={`₹${inr(unitCost, 2)}`} mono last />
            </V101Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  top: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 40 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, marginBottom: 8 },
  snRow: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  mono: { fontFamily: FontFamily.monoMedium, fontSize: 12, color: Colors.primary },
  snItem: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, marginTop: 1 },
  snWhere: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.blue, marginTop: 2 },
  itemName: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text, marginBottom: 4 },
});
