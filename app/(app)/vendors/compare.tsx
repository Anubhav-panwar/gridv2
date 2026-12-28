import React, { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerVendorCompareScreen } from '../../../src/components/v101/ServerVendorsScreens';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius, inr } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FoldableCard,
  KvRow,
  PrimaryButton,
  SegmentedTabs,
  SerifDisplay,
  TagPill,
  V101Card,
  WhatsAppIcon,
  openExternalPhone,
  openExternalWhatsApp,
} from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { V101_COMPARE_SEED } from '../../../src/v101/store';

export default function VendorCompareScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewVendorCompareScreen />;
  return <ServerVendorCompareScreen />;
}

const PREVIEW_VENDORS = [
  { value: 'Gas-train dealer – Madas (Mumbai)', label: 'Gas-train dealer – Madas (Mumbai)' },
  { value: 'Valves & instrumentation stockist (Secunderabad)', label: 'Valves & instrumentation stockist (Secunderabad)' },
  { value: 'Pipeline & fittings dealer (Hyderabad)', label: 'Pipeline & fittings dealer (Hyderabad)' },
  { value: 'Burner & gas-train dealer (Pune)', label: 'Burner & gas-train dealer (Pune)' },
  { value: 'Industrial safety supplies (Hyderabad)', label: 'Industrial safety supplies (Hyderabad)' },
];

const PREVIEW_TERMS = [
  { value: 'Against PI', label: 'Against PI' },
  { value: '15 days', label: '15 days' },
  { value: '30 days', label: '30 days' },
];

function PreviewVendorCompareScreen() {
  const [view, setView] = useState<'item' | 'add' | 'boq'>('item');
  const [menuOpen, setMenuOpen] = useState(false);

  // Interactive preview state for Screen 2 (Add vendor quote)
  const [aqVendor, setAqVendor] = useState('');
  const [aqPrice, setAqPrice] = useState('');
  const [aqGst, setAqGst] = useState('18');
  const [aqMoq, setAqMoq] = useState('');
  const [aqLead, setAqLead] = useState('');
  const [aqValid, setAqValid] = useState('');
  const [aqTerms, setAqTerms] = useState('Against PI');
  const [aqFile, setAqFile] = useState<string | null>(null);
  const [aqSheet, setAqSheet] = useState<'vendor' | 'terms' | null>(null);
  const [extraQuotes, setExtraQuotes] = useState<Array<{
    v: string;
    stars: string;
    price: number;
    gst: string;
    moq: string;
    lead: string;
    valid: string;
    pay: string;
    quotedOn: string;
    lastPo: string;
    doc: string;
    phone: string;
  }>>([]);

  const baseQuotes = useMemo(() => {
    const seeded = [
      {
        v: 'Gas-train dealer – Madas (Mumbai)',
        stars: '★★★★★',
        price: 3049.65,
        gst: '18 % → ₹3,598.59',
        moq: '1',
        lead: '5 days',
        valid: '31-Jan-2027',
        pay: 'Against PI',
        quotedOn: '18-Nov-2026',
        lastPo: 'PO-2026-039 · Aug-2026 · ₹3,049.65',
        doc: 'Q-2026-118.pdf',
        phone: '+919000030031',
      },
      {
        v: 'Valves & instrumentation stockist (Secunderabad)',
        stars: '★★★☆☆',
        price: 3180,
        gst: '18 % → ₹3,752.40',
        moq: '5',
        lead: '3 days',
        valid: '31-Dec-2026',
        pay: 'Against PI',
        quotedOn: '26-Nov-2026',
        lastPo: '—',
        doc: 'WhatsApp quote',
        phone: '+919000030024',
      },
      {
        v: 'Pipeline & fittings dealer (Hyderabad)',
        stars: '★★★★☆',
        price: 3400,
        gst: '18 % → ₹4,012.00',
        moq: '2',
        lead: 'ex-stock',
        valid: '15-Jan-2027',
        pay: '15 days',
        quotedOn: '22-Nov-2026',
        lastPo: 'PO-2026-044 · Sep-2026 · ₹3,400.00',
        doc: 'Q-2026-127.pdf',
        phone: '+919000030018',
      },
      ...extraQuotes,
    ];
    return [...seeded].sort((a, b) => a.price - b.price);
  }, [extraQuotes]);

  const l1Price = baseQuotes[0]?.price || 3049.65;
  const highestPrice = baseQuotes[baseQuotes.length - 1]?.price || 3400;
  const spreadAmt = highestPrice - l1Price;
  const spreadPct = l1Price > 0 ? (spreadAmt / l1Price) * 100 : 0;

  // Separate item card, BOQ line cards, and vendor totals from compareSeed cleanly
  const itemMetaCard = V101_COMPARE_SEED.boqCards[0];
  const boqLineCards = useMemo(() => {
    return V101_COMPARE_SEED.boqCards.slice(2).map(c => ({
      ...c,
      quotes: c.quotes.filter(q => !/lines$/i.test(q[0])),
    }));
  }, []);
  const totalLinesQuoted = useMemo(() => {
    const last = V101_COMPARE_SEED.boqCards[V101_COMPARE_SEED.boqCards.length - 1];
    return last.quotes
      .filter(q => /lines$/i.test(q[0]))
      .map(q => {
        const m = q[0].match(/^(.*)\s+(\d+\s+of\s+\d+\s+lines)$/i);
        return {
          vendor: m ? m[1].trim() : q[0],
          coverage: m ? m[2] : '',
          total: q[1],
        };
      });
  }, []);

  return (
    <View style={styles.root}>
      {view === 'boq' ? (
        <V101Header
          title="Compare"
          showBack
          showBell={false}
          rightText="Download"
          onRightText={() => Alert.alert('PDF saved', 'comparative-statement.pdf downloaded.')}
        />
      ) : (
        <V101Header
          title="FM060000-D20"
          showBack
          onBack={() => (view === 'add' ? setView('item') : router.back())}
          showBell={false}
          showMore
          onMore={() => setMenuOpen(true)}
        />
      )}

      <View style={styles.top}>
        <SegmentedTabs<'item' | 'add' | 'boq'>
          small
          value={view}
          onChange={setView}
          options={[
            { key: 'item', label: 'Side by side' },
            { key: 'add', label: 'Item & quote' },
            { key: 'boq', label: 'Comparative' },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {view === 'item' ? (
          <>
            <View style={styles.hero}>
              <BreadcrumbBar parts={['Workspace', 'Vendors', 'Items', 'FM060000-D20']} />
              <SerifDisplay prefix="Gas filter Madas DN20 · 6 bar" size={20} />
              <View style={styles.tagRow}>
                <TagPill label="Filters & strainers" tone="blue" />
                <TagPill label={`${baseQuotes.length} vendor quotes`} tone="gld" />
              </View>
            </View>

            <Text style={styles.secHdr}>
              Vendor quotes — side by side <Text style={styles.secSub}>· lowest first</Text>
            </Text>

            {baseQuotes.map((q, idx) => {
              const isL1 = idx === 0;
              const diff = q.price - l1Price;
              const pct = l1Price > 0 ? (diff / l1Price) * 100 : 0;
              return (
                <V101Card key={`${q.v}-${idx}`} highlight={isL1}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <Text style={styles.vTitle}>{q.v}</Text>
                    {isL1 ? <TagPill label="L1 · lowest" tone="grn" /> : null}
                  </View>
                  <Text style={styles.stars}>{q.stars}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceBig}>₹{inr(q.price, 2)}</Text>
                    <Text style={styles.unitTxt}> / No.</Text>
                  </View>
                  <KvRow label="GST" value={q.gst} />
                  <KvRow label="vs L1" value={isL1 ? '—' : `+₹${inr(diff, 2)} (+${pct.toFixed(1)} %)`} valueColor={isL1 ? undefined : Colors.red} />
                  <KvRow label="MOQ" value={q.moq} />
                  <KvRow label="Lead time" value={q.lead} />
                  <KvRow label="Valid till" value={q.valid} />
                  <KvRow label="Terms" value={q.pay} />
                  <KvRow label="Quoted on" value={q.quotedOn} />
                  <KvRow label="Last PO" value={q.lastPo} />
                  <KvRow label="Document" value={q.doc} valueColor={Colors.primary} last />
                  <View style={styles.cardActRow}>
                    <PrimaryButton
                      small
                      variant={isL1 ? 'primary' : 'outline'}
                      label="Raise PO"
                      onPress={() => Alert.alert('Draft PO created', `Draft PO raised for ${q.v} at ₹${inr(q.price, 2)}.`)}
                      style={{ flex: 1 }}
                    />
                    <Pressable style={styles.iconBtn} onPress={() => openExternalPhone(q.phone)} hitSlop={6}>
                      <Feather name="phone" size={16} color={Colors.primary} />
                    </Pressable>
                    <Pressable style={styles.iconBtn} onPress={() => openExternalWhatsApp(q.phone)} hitSlop={6}>
                      <WhatsAppIcon size={16} color="#1E8E3E" />
                    </Pressable>
                  </View>
                </V101Card>
              );
            })}

            <View style={styles.spreadNote}>
              <Text style={styles.spreadTxt}>
                <Text style={{ fontFamily: FontFamily.extraBold }}>Spread  </Text>
                Spread between L1 and L{baseQuotes.length} is ₹{inr(spreadAmt, 2)} ({spreadPct.toFixed(1)} %). Zoho holds this filter twice — ₹3,049.65 and ₹3,400 — one per vendor; both IDs are linked to this item.
              </Text>
            </View>
          </>
        ) : view === 'add' ? (
          <>
            <BreadcrumbBar parts={['Vendors', 'Items', 'FM060000-D20']} />
            <FoldableCard title="Item">
              <KvRow label="SKU" value="FM060000-D20" mono />
              {itemMetaCard.quotes.map((kv, i) => (
                <KvRow
                  key={kv[0]}
                  label={kv[0]}
                  value={kv[1]}
                  mono={kv[0] === 'HSN' || kv[0] === 'Linked Zoho IDs'}
                  last={i === itemMetaCard.quotes.length - 1}
                />
              ))}
            </FoldableCard>

            <FoldableCard title="Add vendor quote">
              <Text style={[styles.lbl, { marginTop: 2 }]}>Vendor</Text>
              <Pressable style={styles.selectBox} onPress={() => setAqSheet('vendor')}>
                <Text style={styles.selectTxt} numberOfLines={1}>{aqVendor || 'Select vendor…'}</Text>
                <Feather name="chevron-down" size={15} color={Colors.textMuted} />
              </Pressable>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Price (₹ / No.)</Text>
                  <TextInput style={[styles.input, { fontFamily: FontFamily.monoMedium }]} keyboardType="decimal-pad" value={aqPrice} onChangeText={setAqPrice} placeholder="0.00" />
                </View>
                <View style={{ flex: 0.72 }}>
                  <Text style={styles.lbl}>GST %</Text>
                  <TextInput style={[styles.input, { fontFamily: FontFamily.monoMedium }]} keyboardType="numeric" value={aqGst} onChangeText={setAqGst} placeholder="18" />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>MOQ</Text>
                  <TextInput style={[styles.input, { fontFamily: FontFamily.monoMedium }]} keyboardType="numeric" value={aqMoq} onChangeText={setAqMoq} placeholder="1" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Lead time</Text>
                  <TextInput style={styles.input} value={aqLead} onChangeText={setAqLead} placeholder="days / ex-stock" />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Valid till</Text>
                  <TextInput style={[styles.input, { fontFamily: FontFamily.monoMedium }]} value={aqValid} onChangeText={setAqValid} placeholder="dd-mm-yyyy" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Terms</Text>
                  <Pressable style={styles.selectBox} onPress={() => setAqSheet('terms')}>
                    <Text style={styles.selectTxt} numberOfLines={1}>{aqTerms}</Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <Text style={styles.lbl}>Quotation file / photo</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
                <Pressable style={styles.fileBtn} onPress={() => setAqFile('quote-camera-capture.jpg')}>
                  <Feather name="camera" size={15} color={Colors.text} />
                  <Text style={styles.fileBtnTxt}>Camera</Text>
                </Pressable>
                <Pressable style={styles.fileBtn} onPress={() => setAqFile('WhatsApp quote (image) · 412 KB')}>
                  <Feather name="upload" size={15} color={Colors.text} />
                  <Text style={styles.fileBtnTxt}>Files</Text>
                </Pressable>
              </View>
              {aqFile ? (
                <Text style={[styles.sub, { color: Colors.primary, marginTop: 6 }]}>✓ {aqFile}</Text>
              ) : null}

              <PrimaryButton
                label="Save quote"
                onPress={() => {
                  const p = parseFloat(aqPrice);
                  if (!aqVendor) {
                    Alert.alert('Select vendor', 'Please select a vendor first.');
                    return;
                  }
                  if (!Number.isFinite(p) || p <= 0) {
                    Alert.alert('Price required', 'Enter a valid quoted price.');
                    return;
                  }
                  const gstNum = parseFloat(aqGst) || 18;
                  const landed = p * (1 + gstNum / 100);
                  setExtraQuotes(cur => [
                    ...cur,
                    {
                      v: aqVendor,
                      stars: '★★★★☆',
                      price: p,
                      gst: `${gstNum} % → ₹${inr(landed, 2)}`,
                      moq: aqMoq.trim() || '1',
                      lead: aqLead.trim() || '3 days',
                      valid: aqValid.trim() || '31-Dec-2026',
                      pay: aqTerms,
                      quotedOn: '03-Dec-2026',
                      lastPo: '—',
                      doc: aqFile || 'Q-2026-new.pdf',
                      phone: '+919000030099',
                    },
                  ]);
                  setAqPrice('');
                  setAqFile(null);
                  setView('item');
                }}
                style={{ marginTop: 12 }}
              />
            </FoldableCard>
          </>
        ) : (
          <>
            <BreadcrumbBar parts={['Vendors', 'Items', 'FM060000-D20', 'Compare']} />
            <Text style={styles.sub}>
              <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>
                Comparative statement — K2 Infragen gas bank BOQ{' '}
              </Text>
              7 lines · 3 vendors · sample quotes
            </Text>

            {boqLineCards.map((c, idx) => (
              <FoldableCard key={idx} title={c.item}>
                {c.meta ? <Text style={[styles.sub, { marginBottom: 4 }]}>{c.meta}</Text> : null}
                {c.quotes.map((q, qi) => (
                  <KvRow
                    key={qi}
                    label={q[0]}
                    value={q[1]}
                    valueColor={/L1/.test(q[1]) ? Colors.primary : /not quoted/i.test(q[1]) ? Colors.textLight : Colors.text}
                    last={qi === c.quotes.length - 1}
                  />
                ))}
              </FoldableCard>
            ))}

            <V101Card highlight>
              <Text style={[styles.vTitle, { marginBottom: 6 }]}>Total for lines quoted</Text>
              {totalLinesQuoted.map((t, i) => (
                <View
                  key={t.vendor}
                  style={[styles.totalRow, i === totalLinesQuoted.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.vTitle}>{t.vendor}</Text>
                    <Text style={styles.sub}>{t.coverage}</Text>
                  </View>
                  <Text style={styles.totalVal}>{t.total}</Text>
                </View>
              ))}
            </V101Card>

            <Text style={styles.legendTxt}>
              L1 per line highlighted · items not quoted stay blank · totals compare only what each vendor quoted
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <PrimaryButton
                variant="outline"
                label="Download comparative statement"
                onPress={() => Alert.alert('Comparative statement', 'comparative-statement.pdf downloaded.')}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Raise POs to L1 per line"
                onPress={() => Alert.alert('Draft POs created', 'Draft POs created for each L1 vendor per line.')}
                style={{ flex: 1 }}
              />
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>FM060000-D20</Text>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('add'); }}>
            <Text style={styles.mLbl}>Add a quote</Text>
            <Feather name="plus-circle" size={16} color={Colors.primary} />
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('boq'); }}>
            <Text style={styles.mLbl}>Comparative statement</Text>
            <Feather name="columns" size={16} color={Colors.primary} />
          </Pressable>
          <Pressable style={[styles.mRow, { borderBottomWidth: 0 }]} onPress={() => { setMenuOpen(false); router.push({ pathname: '/(app)/vendors/[id]', params: { id: 'V-0031' } } as never); }}>
            <Text style={styles.mLbl}>Open the L1 vendor</Text>
            <Feather name="arrow-up-right" size={16} color={Colors.primary} />
          </Pressable>
        </View>
      </Modal>

      <PickerSheet
        visible={aqSheet === 'vendor'}
        title="Vendor"
        options={PREVIEW_VENDORS}
        selected={aqVendor}
        onSelect={setAqVendor}
        onClose={() => setAqSheet(null)}
      />
      <PickerSheet
        visible={aqSheet === 'terms'}
        title="Terms"
        options={PREVIEW_TERMS}
        selected={aqTerms}
        onSelect={setAqTerms}
        onClose={() => setAqSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  top: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 40 },
  hero: { backgroundColor: Colors.primarySoft, borderRadius: 16, padding: 14, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, marginBottom: 8 },
  secSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  stars: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.amber, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4, marginBottom: 6 },
  priceBig: { fontFamily: FontFamily.serifBold, fontSize: 22, color: Colors.textInk },
  unitTxt: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.textMuted },
  cardActRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  vTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  spreadNote: { backgroundColor: Colors.primarySoft, borderRadius: Radius.sm, padding: 10, marginTop: 4 },
  spreadTxt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textInk, lineHeight: 17 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 10 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text },
  fileBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: '#FFF', paddingVertical: 9 },
  fileBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  totalVal: { fontFamily: FontFamily.monoMedium, fontSize: 14, color: Colors.textInk },
  legendTxt: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, lineHeight: 16, marginBottom: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text, marginBottom: 8 },
  mRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  mLbl: { fontFamily: FontFamily.semibold, fontSize: 14, color: Colors.text },
});
