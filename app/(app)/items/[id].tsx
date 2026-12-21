import React from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerItemDetailScreen } from '../../../src/components/v101/ServerItemsScreens';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors, FontFamily, inr } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { BreadcrumbBar, KvRow, PrimaryButton, TagPill, V101Card } from '../../../src/components/v101/V101UI';
import { computeInventorySnapshot, useV101Store, V101_MASTER_ITEMS } from '../../../src/v101/store';

export default function ItemDetailScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewItemDetailScreen />;
  return <ServerItemDetailScreen />;
}

function PreviewItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vendorItems, invMoves } = useV101Store();

  const row = V101_MASTER_ITEMS.find(r => r[0] === id) || V101_MASTER_ITEMS[0];
  const quotesGroup = vendorItems.find(v => v.item.toLowerCase().includes(row[0].slice(0, 12).toLowerCase()));
  const snap = computeInventorySnapshot(invMoves);
  const lbn = snap.onHand(row[0], 'LBN');
  const dlp = snap.onHand(row[0], 'DLP');

  return (
    <View style={styles.root}>
      <V101Header title="Item details" showBack showBell={false} />
      <ScrollView contentContainerStyle={styles.content}>
        <BreadcrumbBar parts={['Items', row[2], row[0].slice(0, 22)]} />

        <V101Card highlight>
          <Text style={styles.title}>{row[0]}</Text>
          <Text style={styles.sub}>{row[2]} › {row[3]}</Text>
        </V101Card>

        <V101Card>
          <KvRow label="SKU & HSN" value={row[1]} mono />
          <KvRow label="Unit" value={row[4]} />
          <KvRow label="Zoho purchase rate" value={row[5]} mono />
          <KvRow label="Zoho sales rate" value={row[6]} mono />
          <KvRow label="BOQ usage" value={row[7]} last />
        </V101Card>

        <V101Card>
          <Text style={styles.sec}>Stock across warehouses</Text>
          <KvRow label="LB Nagar" value={`${inr(lbn)} on hand · ${inr(snap.avail(row[0], 'LBN'))} free`} />
          <KvRow label="Dulapally" value={`${inr(dlp)} on hand · ${inr(snap.avail(row[0], 'DLP'))} free`} last />
        </V101Card>

        <V101Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.sec}>Vendor quotes ({quotesGroup?.q.length || 0})</Text>
            <PrimaryButton small variant="outline" label="+ Add quote" onPress={() => router.push('/(app)/vendors/quote')} />
          </View>
          {!quotesGroup ? (
            <Text style={styles.sub}>No vendor quotes logged yet for this master item.</Text>
          ) : (
            quotesGroup.q.map((q, qi) => (
              <View key={qi} style={{ paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.vName}>{q.v}</Text>
                  <TagPill label={`₹${inr(q.price, 2)}`} tone={qi === 0 ? 'grn' : 'gld'} />
                </View>
                <Text style={styles.sub}>{q.lead} · {q.pay} · valid {q.valid}</Text>
              </View>
            ))
          )}
        </V101Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  title: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  sec: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text, marginBottom: 4 },
  vName: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.primary, flex: 1 },
});
