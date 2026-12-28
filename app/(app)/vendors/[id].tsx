import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerVendorDetailScreen } from '../../../src/components/v101/ServerVendorsScreens';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '../../../src/auth/store';
import { canEditMasters } from '../../../src/auth/roles';
import { Colors, FontFamily, Radius, inr } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { Feather } from '@expo/vector-icons';
import {
  BreadcrumbBar,
  CommunicationBar,
  FoldableCard,
  KpiTile,
  KvRow,
  SegmentedTabs,
  SerifDisplay,
  TagPill,
  WhatsAppIcon,
  openExternalPhone,
  openExternalWhatsApp,
} from '../../../src/components/v101/V101UI';
import { useV101Store } from '../../../src/v101/store';

export default function VendorDetailScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewVendorDetailScreen />;
  return <ServerVendorDetailScreen />;
}

function PreviewVendorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore(s => s.user);
  const isAdmin = canEditMasters(user?.role.key || 'MEMBER');
  const { vendorsDir, toggleVendorHold } = useV101Store();
  const [vendorTab, setVendorTab] = useState<'overview' | 'contacts' | 'items' | 'perf'>('overview');
  const [notesExtra, setNotesExtra] = useState<string[]>([]);

  const v = vendorsDir.find(x => x.id === id) || vendorsDir[0];
  if (!v) return null;

  const primaryContact = v.contacts[0];

  return (
    <View style={styles.root}>
      <V101Header
        title={v.name}
        showBack
        onBack={() => (vendorTab !== 'overview' ? setVendorTab('overview') : router.back())}
        showBell={false}
        showMore
        onMore={() => toggleVendorHold(v.id)}
      />

      <View style={styles.tabWrap}>
        <SegmentedTabs<'overview' | 'contacts' | 'items' | 'perf'>
          small
          value={vendorTab}
          onChange={setVendorTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'contacts', label: 'Contacts & terms' },
            { key: 'items', label: 'Items & docs' },
            { key: 'perf', label: 'Perf & POs' },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {vendorTab === 'overview' ? (
          <>
            <View style={styles.hero}>
              <BreadcrumbBar parts={['Workspace', 'Vendors', v.name]} />
              <SerifDisplay prefix={v.name} size={23} />
              <View style={styles.tagRow}>
                <TagPill label={v.st} tone={v.st === 'Active' ? 'grn' : v.st === 'Blacklisted' ? 'ter' : 'gld'} />
                <TagPill label={v.cat} tone="blue" />
                <TagPill label={v.type} tone="gld" />
              </View>
            </View>

            <CommunicationBar
              phone={primaryContact?.ph}
              email={primaryContact?.mail}
              fourthLabel="Add quote"
              fourthIcon="plus-circle"
              onFourth={() => router.push('/(app)/vendors/quote')}
            />

            <View style={styles.actGridRow}>
              <Pressable
                style={styles.actOutBtn}
                onPress={() =>
                  v.st === 'Blacklisted'
                    ? Alert.alert('Blocked', 'Blacklisted vendors cannot be picked for a PO.')
                    : v.st === 'On Hold'
                    ? Alert.alert('On Hold', 'Vendor is on hold — resume first to raise a PO.')
                    : Alert.alert('Draft PO created', `Draft purchase order raised for ${v.name} — waiting for approval.`)
                }
              >
                <Text style={styles.actOutTxt}>Raise PO</Text>
              </Pressable>
              <Pressable
                style={styles.actOutBtn}
                onPress={() => Alert.alert('Upload document', 'Select document type & expiry date to attach compliance files.')}
              >
                <Text style={styles.actOutTxt}>Upload document</Text>
              </Pressable>
            </View>
            <View style={[styles.actGridRow, { marginBottom: 12 }]}>
              <Pressable style={styles.actOutBtn} onPress={() => router.push('/(app)/vendors/new')}>
                <Text style={styles.actOutTxt}>Edit</Text>
              </Pressable>
              <Pressable
                style={[styles.actOutBtn, v.st === 'Active' && styles.actDangerBtn]}
                onPress={() => toggleVendorHold(v.id)}
              >
                <Text style={[styles.actOutTxt, v.st === 'Active' && { color: Colors.red }]}>
                  {v.st === 'Active' ? 'Put on hold' : 'Resume vendor'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.kpiRow}>
              <KpiTile label="Items quoted" value={v.itemsQuoted} sub="4 at L1 today" tone="default" onPress={() => setVendorTab('items')} />
              <KpiTile label="Business, 12m" value="₹9.4 L" sub={`${v.poCount || 6} POs · 2 open`} tone="green" onPress={() => setVendorTab('perf')} />
              <KpiTile label="On-time" value={v.onTimePct ? `${v.onTimePct} %` : '92 %'} sub="deliveries" tone="green" onPress={() => setVendorTab('perf')} />
            </View>
            <View style={[styles.kpiRow, { marginBottom: 12 }]}>
              <KpiTile label="Quality rejections" value={0} sub="last 12 months" tone="default" style={{ flex: 1 }} />
              <KpiTile
                label="Documents expiring"
                value={v.approvals.filter(a => a.warn).length}
                sub={v.approvals.filter(a => a.warn).map(a => a.name).join(' · ') || 'none'}
                tone={v.approvals.some(a => a.warn) ? 'red' : 'default'}
                style={{ width: '100%' }}
                onPress={() => setVendorTab('items')}
              />
            </View>

            <FoldableCard title="Identity & registration">
          <KvRow label="Vendor ID" value={v.id} mono />
          <KvRow label="Legal name" value={v.name} />
          <KvRow label="Vendor type" value={v.type} />
          <KvRow label="Brands / OEM authorisation" value={v.cat} />
          <KvRow label="Year established" value="2009 · 17 years" />
          <KvRow label="GSTIN" value={`${v.gstin} ✓ verified`} mono />
          <KvRow label="PAN" value={v.pan} mono />
          <KvRow label="MSME / Udyam" value={v.msme || '—'} mono />
          <KvRow label="CIN / LLPIN" value="U29XXXMH2009PTC000000" mono />
          <KvRow label="Registered address" value={`${v.city}, ${v.state}`} />
          <KvRow label="Works / warehouse" value={v.city} />
          <KvRow label="Delivery area" value="Pan-India by transport · ex-stock" />
          <KvRow label="Website" value="www.… (verified)" />
          <KvRow label="Nature of supply" value="Supply only (no installation)" />
          <KvRow label="Payment mode" value="NEFT / RTGS" />
          <KvRow label="Vendor since" value="Mar-2024" />
          <KvRow label="Duplicate check" value="GSTIN unique ✓" last />
        </FoldableCard>
            <Pressable style={styles.nextRow} onPress={() => setVendorTab('contacts')}>
              <Text style={styles.nextTxt}>Next: Contacts &amp; commercial terms ›</Text>
            </Pressable>
          </>
        ) : null}

        {vendorTab === 'contacts' ? (
          <>
            <BreadcrumbBar parts={['Vendors', v.name]} />
            <FoldableCard title="Contacts" rightMeta={`${v.contacts.length}`}>
          {v.contacts.map((c, idx) => (
            <View key={idx} style={[styles.contactRow, idx > 0 && styles.contactSep]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cName}>{c.name} · <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted }}>{c.role}</Text></Text>
                <Text style={styles.cMeta}>{c.ph} · {c.mail || '—'}</Text>
                <Text style={[styles.cMeta, { color: Colors.text }]}>For: {c.scope || 'Quotes, technical selection'}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Pressable onPress={() => openExternalPhone(c.ph)} hitSlop={8}>
                  <Feather name="phone" size={16} color={Colors.primary} />
                </Pressable>
                <Pressable onPress={() => openExternalWhatsApp(c.ph)} hitSlop={8}>
                  <WhatsAppIcon size={16} color="#1E8E5A" />
                </Pressable>
              </View>
            </View>
          ))}
        </FoldableCard>

        <FoldableCard title="Commercial terms">
          <KvRow label="Payment terms" value={v.payTerms} />
          <KvRow label="Credit limit" value={v.creditLimit} />
          <KvRow label="Typical lead time" value={v.leadTime} />
          <KvRow label="MOQ" value={v.moq || '1 No.'} />
          <KvRow label="Price validity" value="30 days from quotation" />
          <KvRow label="Freight" value="Extra at actuals · to-pay" />
          <KvRow label="Warranty" value={v.warranty || '12 months'} />
          <KvRow label="After-sales / service" value="OEM service through dealer" />
          <KvRow label="Returns / rejections" value="Replacement within 7 days" />
          <KvRow label="Rate contract" value="None — quote per item" />
          <KvRow label="Agreement / NDA" value="Vendor agreement signed" />
          <KvRow label="Insurance" value="Transit insurance by Clear Energy" last />
        </FoldableCard>
            <Pressable style={styles.nextRow} onPress={() => setVendorTab('items')}>
              <Text style={styles.nextTxt}>Next: Items &amp; approvals ›</Text>
            </Pressable>
          </>
        ) : null}

        {vendorTab === 'items' ? (
          <>
            <BreadcrumbBar parts={['Vendors', v.name]} />
            <FoldableCard title="Items & current quotes" rightMeta={`${v.itemsQuoted} items`}>
          <View style={styles.quoteRow}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.qItem}>Gas filter Madas FM060000-D20 (DN20)</Text>
              <Text style={styles.qPrice}>₹3,049.65</Text>
            </View>
            <View style={[styles.qMetaRow, { gap: 6 }]}>
              <Text style={[styles.cMeta, { flex: 1 }]}>valid 31-Dec-2026</Text>
              <TagPill label="L1 of 3" tone="grn" />
              <Text style={styles.cMeta}>last PO Aug-2026</Text>
            </View>
          </View>
          <View style={[styles.quoteRow, styles.contactSep]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.qItem}>Bourdon Pressure Gauge 0 – 21 Kg/cm²</Text>
              <Text style={styles.qPrice}>₹1,580.00</Text>
            </View>
            <View style={[styles.qMetaRow, { gap: 6 }]}>
              <Text style={[styles.cMeta, { flex: 1 }]}>valid 15-Jan-2027</Text>
              <TagPill label="L2 · +6.0%" tone="gld" />
              <Text style={styles.cMeta}>last PO —</Text>
            </View>
          </View>
          <View style={[styles.quoteRow, styles.contactSep]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.qItem}>Pressure Gauge 0 – 400 m Bar</Text>
              <Text style={styles.qPrice}>₹1,740.00</Text>
            </View>
            <View style={[styles.qMetaRow, { gap: 6 }]}>
              <Text style={[styles.cMeta, { flex: 1 }]}>valid 31-Dec-2026</Text>
              <TagPill label="L1 of 2" tone="grn" />
              <Text style={styles.cMeta}>last PO Aug-2026</Text>
            </View>
          </View>
        </FoldableCard>

        <FoldableCard title="Approvals & certifications">
          {v.approvals.map((a, idx) => (
            <View key={idx} style={styles.chkRow}>
              <View style={[styles.chkBox, a.ok && styles.chkBoxOn]}>
                {a.ok ? <Feather name="check" size={11} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.chkLbl}>{a.name}</Text>
              <Text style={[styles.cMeta, a.warn && { color: Colors.red, fontFamily: FontFamily.semibold }]}>{a.meta}</Text>
            </View>
          ))}
          <Text style={[styles.cMeta, { marginTop: 8 }]}>
            Expiry dates create a Task 30 days before; a vendor with an expired mandatory document cannot be picked for a PO until renewed.
          </Text>
        </FoldableCard>
            <Pressable style={styles.nextRow} onPress={() => setVendorTab('perf')}>
              <Text style={styles.nextTxt}>Next: Performance, bank &amp; PO history ›</Text>
            </Pressable>
          </>
        ) : null}

        {vendorTab === 'perf' ? (
          <>
            <BreadcrumbBar parts={['Vendors', v.name]} />
            <FoldableCard title="Performance">
          <KvRow label="Rating (PO close-outs)" value={v.rating ? `★★★★★ ${v.rating} / 5` : '—'} valueColor={Colors.amber} />
          <KvRow label="On-time delivery" value={v.onTimePct ? `${v.onTimePct}%` : '—'} />
          <KvRow label="Quality rejections" value="0 in 12 months" />
          <KvRow label="Quote response time" value="avg 1.2 days" />
          <KvRow label="Price competitiveness" value="L1 on 4 of 7 items" />
          <KvRow label="Disputes / claims" value="None" last />
        </FoldableCard>

        {isAdmin && v.bank ? (
          <FoldableCard title="Bank details" rightMeta="Admin only">
            <KvRow label="Bank" value={v.bank.bank} />
            <KvRow label="Account" value={v.bank.account} mono />
            <KvRow label="IFSC" value={v.bank.ifsc} mono />
            <KvRow label="Verified" value={v.bank.verified} last />
          </FoldableCard>
        ) : null}

        <FoldableCard title="PO history" rightMeta={`${v.pos.length || v.poCount} POs`}>
          {v.pos.length === 0 ? (
            <Text style={styles.cMeta}>No recent POs recorded on phone.</Text>
          ) : (
            v.pos.map((po, i) => (
              <View key={po.id} style={[styles.quoteRow, i > 0 && styles.contactSep]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.cName}>{po.id} · {po.customer}</Text>
                  <TagPill label={po.st} tone={po.st === 'Open' ? 'gld' : 'grn'} />
                </View>
                <Text style={styles.cMeta}>{po.desc} · ₹{inr(po.val)} · {po.date}</Text>
              </View>
            ))
          )}
        </FoldableCard>

        <FoldableCard title="Notes & risk">
          <Text style={styles.noteTxt}>{v.notes}</Text>
          {notesExtra.map((n, i) => (
            <Text key={i} style={[styles.noteTxt, { marginTop: 6 }]}>• {n}</Text>
          ))}
          <Text style={[styles.cMeta, { marginTop: 8 }]}>Status changes: {v.st} since Mar-2024</Text>
          <Pressable
            onPress={() => setNotesExtra(cur => [...cur, 'Verified latest compliance certificate on call.'])}
            style={{ marginTop: 8 }}
          >
            <Text style={{ fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary }}>+ Add quick verification note</Text>
          </Pressable>
        </FoldableCard>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  tabWrap: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  nextRow: { paddingVertical: 8, alignItems: 'flex-end' },
  nextTxt: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary },
  content: { padding: 14, paddingBottom: 40 },
  hero: { backgroundColor: Colors.primarySoft, borderRadius: 16, padding: 14, marginBottom: 8 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.6, color: Colors.primary, textTransform: 'uppercase', marginBottom: 2 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  actGridRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  actOutBtn: { flex: 1, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  actDangerBtn: { borderColor: Colors.red },
  actOutTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  chkBox: { width: 17, height: 17, borderRadius: 4, borderWidth: 1.3, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' },
  chkBoxOn: { backgroundColor: Colors.primaryDark, borderColor: Colors.primaryDark },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  contactSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  cName: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  cMeta: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  cScope: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.primary, marginTop: 1 },
  miniBtn: { backgroundColor: Colors.cream, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1, borderColor: Colors.border },
  miniBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.text },
  quoteRow: { paddingVertical: 7 },
  qItem: { flex: 1, fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  qPrice: { fontFamily: FontFamily.monoMedium, fontSize: 13, color: Colors.primary },
  qMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  chkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  chkMark: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.textLight, width: 16 },
  chkLbl: { flex: 1, fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.text },
  noteTxt: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textInk, lineHeight: 18 },
});
