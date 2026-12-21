import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerVendorCompareScreen } from '../../../src/components/v101/ServerVendorsScreens';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  KvRow,
  PrimaryButton,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../../src/components/v101/V101UI';
import { V101_COMPARE_SEED } from '../../../src/v101/store';

export default function VendorCompareScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewVendorCompareScreen />;
  return <ServerVendorCompareScreen />;
}

function PreviewVendorCompareScreen() {
  const [view, setView] = useState<'item' | 'boq'>('item');

  return (
    <View style={styles.root}>
      <V101Header
        title="Compare"
        showBack
        showBell={false}
        rightText="Download"
        onRightText={() => Alert.alert('PDF saved', 'comparative-statement.pdf downloaded.')}
      />

      <View style={styles.top}>
        <SegmentedTabs
          value={view}
          onChange={setView}
          options={[
            { key: 'item', label: 'Side by side' },
            { key: 'boq', label: 'K2 Gas bank BOQ' },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {view === 'item' ? (
          <>
            <BreadcrumbBar parts={['Vendors', 'Items', 'FM060000-D20', 'Compare']} />
            <V101Card>
              <Text style={styles.title}>Gas filter Madas FM060000-D20 (DN20)</Text>
              <Text style={styles.sub}>Filters & strainers · 3 vendor quotes · Zoho rate ₹3,400.00</Text>
              <View style={styles.spreadNote}>
                <Text style={styles.spreadTxt}>L1–L3 spread ₹350.35 (11.5%)</Text>
              </View>
            </V101Card>

            {[
              {
                v: 'Gas-train dealer – Madas (Mumbai)',
                tag: 'L1',
                tone: 'grn' as const,
                price: '₹3,049.65',
                landed: '₹3,598.59 incl. 18% GST',
                lead: '5 days',
                pay: 'Against PI',
                valid: '31-Dec-2026',
                po: 'Aug-2026',
              },
              {
                v: 'Valves & instrumentation stockist',
                tag: 'L2 · +4.3%',
                tone: 'gld' as const,
                price: '₹3,180.00',
                landed: '₹3,752.40 incl. 18% GST',
                lead: '3 days',
                pay: 'Against PI',
                valid: '15-Jan-2027',
                po: '—',
              },
              {
                v: 'Pipeline & fittings dealer (Hyderabad)',
                tag: 'L3 · +11.5%',
                tone: 'ter' as const,
                price: '₹3,400.00',
                landed: '₹4,012.00 incl. 18% GST',
                lead: 'ex-stock',
                pay: '15 days',
                valid: '31-Dec-2026',
                po: '—',
              },
            ].map((q, idx) => (
              <V101Card key={idx} highlight={idx === 0}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.vTitle}>{q.v}</Text>
                  <TagPill label={q.tag} tone={q.tone} />
                </View>
                <KvRow label="Price / unit" value={q.price} mono valueColor={idx === 0 ? Colors.primary : Colors.text} />
                <KvRow label="Landed incl. GST" value={q.landed} />
                <KvRow label="Lead time · Terms" value={`${q.lead} · ${q.pay}`} />
                <KvRow label="Valid till · Last PO" value={`${q.valid} · ${q.po}`} last />
                <PrimaryButton
                  small
                  variant={idx === 0 ? 'primary' : 'outline'}
                  label="Raise PO"
                  onPress={() => Alert.alert('Draft PO created', `Draft PO raised for ${q.v} at ${q.price}.`)}
                  style={{ marginTop: 8 }}
                />
              </V101Card>
            ))}
          </>
        ) : (
          <>
            <BreadcrumbBar parts={['Vendors', 'Compare', 'K2 Infragen BOQ']} />
            <Text style={styles.sub}>
              Comparative statement — K2 Infragen gas bank BOQ · 7 lines · 3 vendors
            </Text>

            {V101_COMPARE_SEED.boqCards.map((c, idx) => (
              <V101Card key={idx} highlight={idx === V101_COMPARE_SEED.boqCards.length - 1}>
                <Text style={styles.vTitle}>{c.item || 'Total for lines quoted'}</Text>
                {c.meta ? <Text style={styles.sub}>{c.meta}</Text> : null}
                {c.quotes.map((q, qi) => (
                  <KvRow
                    key={qi}
                    label={q[0]}
                    value={q[1]}
                    valueColor={/L1/.test(q[1]) ? Colors.primary : Colors.text}
                    last={qi === c.quotes.length - 1}
                  />
                ))}
              </V101Card>
            ))}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <PrimaryButton
                variant="outline"
                label="Download PDF"
                onPress={() => Alert.alert('Comparative statement', 'comparative-statement.pdf downloaded.')}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Raise POs to L1"
                onPress={() => Alert.alert('Draft POs created', 'Draft POs created for each L1 vendor per line.')}
                style={{ flex: 1 }}
              />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  top: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 40 },
  title: { fontFamily: FontFamily.bold, fontSize: 15.5, color: Colors.text },
  vTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2, marginBottom: 6 },
  spreadNote: { backgroundColor: Colors.primarySoft, borderRadius: Radius.sm, padding: 8, marginTop: 8 },
  spreadTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.primary },
});
