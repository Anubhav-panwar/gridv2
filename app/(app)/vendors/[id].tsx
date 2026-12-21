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
import {
  BreadcrumbBar,
  CommunicationBar,
  FoldableCard,
  KpiTile,
  KvRow,
  PrimaryButton,
  SerifDisplay,
  TagPill,
  openExternalEmail,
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
  const [notesExtra, setNotesExtra] = useState<string[]>([]);

  const v = vendorsDir.find(x => x.id === id) || vendorsDir[0];
  if (!v) return null;

  const primaryContact = v.contacts[0];

  return (
    <View style={styles.root}>
      <V101Header title={`${v.id} · ${v.shortName}`} showBack showBell={false} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <BreadcrumbBar parts={['Vendors', `${v.id} · ${v.shortName}`]} />
          <Text style={styles.eyebrow}>{v.cat} · {v.type}</Text>
          <SerifDisplay prefix={v.name} size={23} />
          <View style={styles.tagRow}>
            <TagPill label={v.st} tone={v.st === 'Active' ? 'grn' : v.st === 'Blacklisted' ? 'ter' : 'gld'} />
            <TagPill label={v.city} tone="blue" />
            {v.rating ? <TagPill label={`★ ${v.rating} / 5`} tone="gld" /> : null}
          </View>
        </View>

        <CommunicationBar
          phone={primaryContact?.ph}
          email={primaryContact?.mail}
          fourthLabel="Add quote"
          fourthIcon="plus-circle"
          onFourth={() => router.push('/(app)/vendors/quote')}
        />

        <View style={styles.kpiRow}>
          <KpiTile label="Items quoted" value={v.itemsQuoted} tone="green" style={{ flex: 1 }} />
          <KpiTile label="POs placed" value={v.poCount} tone="blue" style={{ flex: 1 }} />
          <KpiTile label="On-time" value={v.onTimePct ? `${v.onTimePct}%` : '—'} tone="default" style={{ flex: 1 }} />
        </View>

        <View style={styles.actRow}>
          <PrimaryButton
            small
            label="Raise PO"
            onPress={() =>
              v.st === 'Blacklisted'
                ? Alert.alert('Blocked', 'Blacklisted vendors cannot be picked for a PO.')
                : v.st === 'On Hold'
                ? Alert.alert('On Hold', 'Vendor is on hold — resume first to raise a PO.')
                : Alert.alert('Draft PO created', `Draft purchase order raised for ${v.name} — waiting for approval.`)
            }
            style={{ flex: 1 }}
          />
          <PrimaryButton
            small
            variant="outline"
            label={v.st === 'Active' ? 'Put on hold' : 'Resume vendor'}
            onPress={() => toggleVendorHold(v.id)}
            style={{ flex: 1 }}
          />
        </View>

        <FoldableCard title="Identity & registration">
          <KvRow label="Vendor ID" value={v.id} mono />
          <KvRow label="Legal name" value={v.name} />
          <KvRow label="Category (BOQ)" value={v.cat} />
          <KvRow label="Type" value={v.type} />
          <KvRow label="GSTIN" value={v.gstin} mono />
          <KvRow label="PAN" value={v.pan} mono />
          <KvRow label="MSME / Udyam" value={v.msme || '—'} />
          <KvRow label="Location" value={`${v.city}, ${v.state}`} last />
        </FoldableCard>

        <FoldableCard title="Contacts" rightMeta={`${v.contacts.length}`}>
          {v.contacts.map((c, idx) => (
            <View key={idx} style={[styles.contactRow, idx > 0 && styles.contactSep]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cName}>{c.name} · <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted }}>{c.role}</Text></Text>
                <Text style={styles.cMeta}>{c.ph} · {c.mail || '—'}</Text>
                {c.scope ? <Text style={styles.cScope}>{c.scope}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable style={styles.miniBtn} onPress={() => openExternalPhone(c.ph)}>
                  <Text style={styles.miniBtnTxt}>Call</Text>
                </Pressable>
                <Pressable style={[styles.miniBtn, { backgroundColor: Colors.primarySoft }]} onPress={() => openExternalWhatsApp(c.ph)}>
                  <Text style={[styles.miniBtnTxt, { color: Colors.primary }]}>WA</Text>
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
          <KvRow label="Warranty" value={v.warranty || '12 months'} last />
        </FoldableCard>

        <FoldableCard title="Items & current quotes" rightMeta={`${v.itemsQuoted} items`}>
          <View style={styles.quoteRow}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.qItem}>Gas filter Madas FM060000-D20 (DN20)</Text>
              <Text style={styles.qPrice}>₹3,049.65</Text>
            </View>
            <View style={styles.qMetaRow}>
              <Text style={styles.cMeta}>valid 31-Dec-2026</Text>
              <TagPill label="L1 of 3" tone="grn" />
            </View>
          </View>
          <View style={[styles.quoteRow, styles.contactSep]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.qItem}>Bourdon Pressure Gauge 0 – 21 Kg/cm²</Text>
              <Text style={styles.qPrice}>₹1,580.00</Text>
            </View>
            <View style={styles.qMetaRow}>
              <Text style={styles.cMeta}>valid 15-Jan-2027</Text>
              <TagPill label="L2 · +6.0%" tone="gld" />
            </View>
          </View>
          <View style={[styles.quoteRow, styles.contactSep]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.qItem}>Pressure Gauge 0 – 400 m Bar</Text>
              <Text style={styles.qPrice}>₹1,740.00</Text>
            </View>
            <View style={styles.qMetaRow}>
              <Text style={styles.cMeta}>valid 31-Dec-2026</Text>
              <TagPill label="L1 of 2" tone="grn" />
            </View>
          </View>
        </FoldableCard>

        <FoldableCard title="Approvals & certifications">
          {v.approvals.map((a, idx) => (
            <View key={idx} style={styles.chkRow}>
              <Text style={[styles.chkMark, a.ok && { color: Colors.primary }]}>{a.ok ? '✓' : '○'}</Text>
              <Text style={styles.chkLbl}>{a.name}</Text>
              <Text style={[styles.cMeta, a.warn && { color: Colors.red, fontFamily: FontFamily.semibold }]}>{a.meta}</Text>
            </View>
          ))}
        </FoldableCard>

        <FoldableCard title="Performance">
          <KvRow label="Rating (PO close-outs)" value={v.rating ? `★ ${v.rating} / 5` : '—'} />
          <KvRow label="On-time delivery" value={v.onTimePct ? `${v.onTimePct}%` : '—'} />
          <KvRow label="Quality rejections" value="0 in 12 months" />
          <KvRow label="Quote response time" value="avg 1.2 days" last />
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
          <Pressable
            onPress={() => setNotesExtra(cur => [...cur, 'Verified latest compliance certificate on call.'])}
            style={{ marginTop: 8 }}
          >
            <Text style={{ fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary }}>+ Add quick verification note</Text>
          </Pressable>
        </FoldableCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  hero: { backgroundColor: '#F6EFE1', borderRadius: Radius.lg, padding: 14, marginBottom: 8 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.6, color: Colors.primary, textTransform: 'uppercase', marginBottom: 2 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  actRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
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
