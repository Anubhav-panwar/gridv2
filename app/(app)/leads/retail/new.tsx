import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../../../src/auth/store';
import { canEditMasters } from '../../../../src/auth/roles';
import { isValidEmail, isValidPhone } from '../../../../src/utils/validation';
import {
  Colors,
  FontFamily,
  Radius,
  formatLakhCrore,
  inr,
} from '../../../../src/components/theme';
import { V101Header } from '../../../../src/components/v101/V101Header';
import {
  KvRow,
  PrimaryButton,
  SerifDisplay,
  TagPill,
  V101Card,
  toneForBand,
} from '../../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../../src/components/v101/V101Sheets';
import {
  RETAIL_BIZ_TYPES,
  RETAIL_BRANDS,
  RETAIL_CYLINDER_SIZES,
  RETAIL_PRICE_LIST,
  calcRetailLead,
} from '../../../../src/v101/calcs';
import { personForRole, useV101Store, V101_OPTIONS } from '../../../../src/v101/store';
import { usePreviewStore } from '../../../../src/mocks/preview-store';
import type { RetailCylinderLine } from '../../../../src/v101/types';
import {
  checkDuplicateLead,
  createLead,
  getLeadReferenceLookups,
  previewLeadEstimate,
  resolveLeadTypeId,
  toNumber,
  updateLead,
  type LeadCalculation,
  type ServerLead,
} from '../../../../src/services/leads';
import { notifyLeadAssigned } from '../../../../src/services/notificationEvents';

type ServerCylLineState = {
  brandId: string;
  otherBrandName: string;
  cylinderTypeId: string;
  quantityPerMonth: string;
  customerPrice: string;
  customerDiscount: string;
  ourPrice: string;
  ourDiscount: string;
};

export default function NewRetailLeadScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  const { src, sourceId, leadTypeId } = useLocalSearchParams<{
    src?: string;
    sourceId?: string;
    leadTypeId?: string;
  }>();
  return __DEV__ && preview ? (
    <PreviewNewRetailLeadScreen src={src} />
  ) : (
    <ServerRetailLeadForm
      initialSrc={src}
      initialSourceId={sourceId}
      initialLeadTypeId={leadTypeId}
    />
  );
}

export function ServerRetailLeadForm({
  initialSrc,
  initialSourceId,
  initialLeadTypeId,
  editLead,
}: {
  initialSrc?: string;
  initialSourceId?: string;
  initialLeadTypeId?: string;
  editLead?: ServerLead;
}) {
  const isEdit = !!editLead;
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = roleKey === 'ADMIN';
  const client = useQueryClient();

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });
  const lookups = lookupsQuery.data;
  const options = lookups?.options;

  const resolvedLeadTypeId =
    editLead?.leadTypeId || initialLeadTypeId || resolveLeadTypeId(options, 'retail') || '';
  const defaultSourceId =
    editLead?.sourceId || initialSourceId || options?.['lead-sources']?.[0]?.id || '';

  const [company, setCompany] = useState(editLead?.companyName || '');
  const [city, setCity] = useState(editLead?.city || '');
  const [stateId, setStateId] = useState(editLead?.stateId || '');
  const [contact, setContact] = useState(editLead?.contactName || '');
  const [desig, setDesig] = useState(editLead?.designation || '');
  const [phone, setPhone] = useState(editLead?.phone || '');
  const [email, setEmail] = useState(editLead?.email || '');
  const [bizTypeId, setBizTypeId] = useState(editLead?.retailBusinessTypeId || '');
  const [vendorNotes, setVendorNotes] = useState(editLead?.notes || '');
  const [saving, setSaving] = useState(false);

  const [lines, setLines] = useState<ServerCylLineState[]>(() =>
    editLead?.cylinderLines?.length
      ? editLead.cylinderLines.map(ln => ({
          brandId: ln.brandId || '',
          otherBrandName: ln.otherBrandName || '',
          cylinderTypeId: ln.cylinderTypeId || '',
          quantityPerMonth: ln.quantityPerMonth != null ? String(ln.quantityPerMonth) : '',
          customerPrice: ln.customerPrice != null ? String(ln.customerPrice) : '',
          customerDiscount: ln.customerDiscount != null ? String(ln.customerDiscount) : '',
          ourPrice: ln.ourPrice != null ? String(ln.ourPrice) : '',
          ourDiscount: ln.ourDiscount != null ? String(ln.ourDiscount) : '',
        }))
      : [
          {
            brandId: '',
            otherBrandName: '',
            cylinderTypeId: '',
            quantityPerMonth: '',
            customerPrice: '',
            customerDiscount: '',
            ourPrice: '',
            ourDiscount: '',
          },
        ],
  );

  const [picker, setPicker] = useState<{
    kind: 'state' | 'biz' | 'brand' | 'cyl';
    lineIdx?: number;
  } | null>(null);

  useEffect(() => {
    if (!options) return;
    if (!isEdit && !stateId && lookups?.states?.length) {
      const ts = lookups.states.find(s => /telangana/i.test(s.name || '')) || lookups.states[0];
      if (ts) setStateId(ts.id);
    }
    if (!bizTypeId && options['retail-business-types']?.length) {
      setBizTypeId(options['retail-business-types'][0].id);
    }
    const defBrand =
      options.brands?.find(b => /indane/i.test(b.name || b.code || '')) || options.brands?.[0];
    const defCyl =
      options['cylinder-types']?.find(c => /19/.test(c.name || c.code || '')) ||
      options['cylinder-types']?.[0];
    if (defBrand || defCyl) {
      setLines(cur =>
        cur.map(ln => ({
          ...ln,
          brandId: ln.brandId || defBrand?.id || '',
          cylinderTypeId: ln.cylinderTypeId || defCyl?.id || '',
        })),
      );
    }
  }, [options, lookups?.states, isEdit, stateId, bizTypeId]);

  const brands = options?.brands || [];
  const cylTypes = options?.['cylinder-types'] || [];
  const bizTypes = options?.['retail-business-types'] || [];
  const stateName = lookups?.states.find(s => s.id === stateId)?.name || 'Select state';
  const bizName = bizTypes.find(b => b.id === bizTypeId)?.name || 'Select business type';

  const payloadForLines = useMemo(() => {
    return lines
      .filter(ln => ln.brandId && ln.cylinderTypeId && toNumber(ln.quantityPerMonth, 0) > 0)
      .map(ln => ({
        brandId: ln.brandId,
        otherBrandName: ln.otherBrandName.trim() || undefined,
        cylinderTypeId: ln.cylinderTypeId,
        quantityPerMonth: ln.quantityPerMonth.trim(),
        customerPrice: toNumber(ln.customerPrice, 0) > 0 ? ln.customerPrice.trim() : undefined,
        customerDiscount: toNumber(ln.customerDiscount, 0) > 0 ? ln.customerDiscount.trim() : undefined,
        ourPrice: toNumber(ln.ourPrice, 0) > 0 ? ln.ourPrice.trim() : undefined,
        ourDiscount: toNumber(ln.ourDiscount, 0) > 0 ? ln.ourDiscount.trim() : undefined,
      }));
  }, [lines]);

  const [previewCalc, setPreviewCalc] = useState<LeadCalculation | null>(editLead?.calculation || null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedLeadTypeId || !payloadForLines.length) {
      setPreviewCalc(editLead?.calculation || null);
      setPreviewErr(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      previewLeadEstimate(
        {
          companyName: company.trim() || 'Draft Retail Lead',
          leadTypeId: resolvedLeadTypeId,
          sourceId: defaultSourceId,
          retailBusinessTypeId: bizTypeId || undefined,
          cylinderLines: payloadForLines,
        },
        undefined,
        controller.signal,
      )
        .then(res => {
          setPreviewCalc(res.data);
          setPreviewErr(null);
        })
        .catch(err => {
          if (err?.name === 'AbortError') return;
          setPreviewErr(err instanceof Error ? err.message : null);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [resolvedLeadTypeId, defaultSourceId, bizTypeId, payloadForLines, company]);

  const totalCylFallback = useMemo(
    () => lines.reduce((sum, x) => sum + toNumber(x.quantityPerMonth, 0), 0),
    [lines],
  );
  const cylCount = toNumber(previewCalc?.cylinderQuantity, totalCylFallback);
  const dealMo = toNumber(previewCalc?.monthlyRevenue, 0);
  const dealYr = toNumber(previewCalc?.annualRevenue, dealMo * 12);
  const marginMo = isAdmin ? toNumber(previewCalc?.monthlyMargin, 0) : 0;
  const band = previewCalc?.priorityBand || 'Low';
  const score = Math.round(toNumber(previewCalc?.score, 0));

  async function handleSave() {
    if (!company.trim()) {
      Alert.alert('Required', 'Company / business name is required.');
      return;
    }
    if (!isEdit && !phone.trim() && !email.trim()) {
      Alert.alert('Required', 'Mobile number or email is required.');
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      Alert.alert('Invalid mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (email.trim() && !isValidEmail(email)) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    if (!bizTypeId) {
      Alert.alert('Required', 'Business type is required.');
      return;
    }
    if (!lines.length || lines.some(l => !(toNumber(l.quantityPerMonth, 0) > 0) || !l.brandId || !l.cylinderTypeId)) {
      Alert.alert('Check quantities', 'Each cylinder line needs brand, size, and quantity > 0.');
      return;
    }
    const missingCustomBrand = lines.some(l => {
      const b = brands.find(x => x.id === l.brandId);
      const label = b?.name || b?.code || '';
      return /other/i.test(label) && !l.otherBrandName.trim();
    });
    if (missingCustomBrand) {
      Alert.alert('Required', 'Write the brand name for "Other" cylinder brand.');
      return;
    }
    if (!resolvedLeadTypeId || !defaultSourceId) {
      Alert.alert('Master data missing', 'Lead type or source options are not loaded yet.');
      return;
    }

    setSaving(true);
    try {
      if (!isEdit) {
        try {
          const dup = await checkDuplicateLead(company.trim());
          if (dup.data.duplicate && dup.data.lead) {
            setSaving(false);
            Alert.alert('Duplicate company', `${dup.data.lead.companyName} already exists.`);
            return;
          }
        } catch {
          // Server still guards uniqueness
        }
      }

      const payload: Record<string, unknown> = {
        companyName: company.trim(),
        leadTypeId: resolvedLeadTypeId,
        sourceId: defaultSourceId,
        city: city.trim() || undefined,
        stateId: stateId || undefined,
        contactName: contact.trim() || undefined,
        designation: desig.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        ownerId: editLead?.ownerId || user?.employeeId || undefined,
        retailBusinessTypeId: bizTypeId || undefined,
        notes: vendorNotes.trim() || undefined,
        cylinderLines: payloadForLines,
      };

      const savedRes = isEdit && editLead
        ? await updateLead(editLead.id, { ...payload, version: editLead.version })
        : await createLead(payload);
      const saved = savedRes.data;
      if (!isEdit && saved.ownerId) {
        void notifyLeadAssigned({
          leadId: saved.id,
          companyName: saved.companyName || company.trim(),
          ownerId: saved.ownerId,
          actorName: user?.displayName || 'Teammate',
          actorUserId: user?.id,
          actorEmployeeId: user?.employeeId,
          version: saved.version,
        });
      }

      await Promise.all([
        client.invalidateQueries({ queryKey: ['leads-board'] }),
        client.invalidateQueries({ queryKey: ['lead', saved.id] }),
        client.invalidateQueries({ queryKey: ['today'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);

      if (isEdit) {
        router.back();
        return;
      }
      const dealText = toNumber(saved.calculation?.annualRevenue, dealYr);
      Alert.alert(
        'Saved',
        `${saved.code || saved.id} saved${dealText > 0 ? ` · Deal ${formatLakhCrore(dealText)}/yr` : ''} · Score ${saved.score ?? score}`,
      );
      router.replace({ pathname: '/(app)/leads/retail/[id]', params: { id: saved.id } } as never);
    } catch (err) {
      Alert.alert('Unable to save lead', err instanceof Error ? err.message : 'Please check inputs and try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <V101Header
        title={isEdit ? 'Edit retail lead' : 'New lead'}
        showBack
        showBell={false}
        rightText={saving ? 'Saving…' : 'Save'}
        onRightText={saving ? undefined : () => void handleSave()}
      />

      {lookupsQuery.isPending ? (
        <View style={{ padding: 28, alignItems: 'center' }}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={[styles.lbl, { color: Colors.textMuted }]}>Loading retail options…</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.eyebrow}>RETAIL BUSINESS</Text>
          <SerifDisplay prefix="Retail " emphasis="lead" size={24} />

          <Text style={styles.lbl}>Company / business name *</Text>
          <TextInput style={styles.input} value={company} onChangeText={setCompany} placeholder="e.g. Minerva Grand" />

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>City / area</Text>
              <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. Kompally" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>State</Text>
              <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'state' })}>
                <Text style={styles.selectTxt} numberOfLines={1}>{stateName}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </Pressable>
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Contact</Text>
              <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Name" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Designation</Text>
              <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="Owner, Chef…" />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Mobile</Text>
              <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="98XXX XXXXX" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Email</Text>
              <TextInput
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                placeholder="optional"
              />
            </View>
          </View>

          <Text style={styles.lbl}>Business type *</Text>
          <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'biz' })}>
            <Text style={styles.selectTxt}>{bizName}</Text>
            <Feather name="chevron-down" size={14} color={Colors.textMuted} />
          </Pressable>

          <Text style={styles.lbl}>Existing vendor / notes</Text>
          <TextInput
            style={styles.input}
            value={vendorNotes}
            onChangeText={setVendorNotes}
            placeholder="Vendor name or 'New connection'"
          />

          <Text style={styles.secHdr}>Cylinders — one line per brand and type</Text>
          {lines.map((ln, idx) => {
            const brandObj = brands.find(b => b.id === ln.brandId);
            const cylObj = cylTypes.find(c => c.id === ln.cylinderTypeId);
            const brandLabel = brandObj?.name || brandObj?.code || 'Select brand';
            const cylLabel = cylObj?.name || cylObj?.code || 'Select size';
            const isOtherBrand = /other/i.test(brandLabel);
            return (
              <V101Card key={idx}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={styles.lineHdr}>Line {idx + 1}</Text>
                  {lines.length > 1 ? (
                    <Pressable onPress={() => setLines(cur => cur.filter((_, k) => k !== idx))}>
                      <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Existing brand</Text>
                    <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'brand', lineIdx: idx })}>
                      <Text style={styles.selectTxt} numberOfLines={1}>{brandLabel}</Text>
                      <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                    </Pressable>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Cylinder</Text>
                    <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'cyl', lineIdx: idx })}>
                      <Text style={styles.selectTxt} numberOfLines={1}>{cylLabel}</Text>
                      <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                    </Pressable>
                  </View>
                </View>

                {isOtherBrand ? (
                  <TextInput
                    style={[styles.input, { marginTop: 6 }]}
                    value={ln.otherBrandName}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, otherBrandName: v } : x)))}
                    placeholder="Write brand name"
                  />
                ) : null}

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Qty / month</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={ln.quantityPerMonth}
                      onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, quantityPerMonth: v } : x)))}
                      placeholder="0"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Their price ₹ (incl. GST)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={ln.customerPrice}
                      onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, customerPrice: v } : x)))}
                      placeholder="incl. GST"
                    />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Their discount ₹</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={ln.customerDiscount}
                      onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, customerDiscount: v } : x)))}
                      placeholder="0"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Our price ₹</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={ln.ourPrice}
                      onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, ourPrice: v } : x)))}
                      placeholder="from price basis"
                    />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Discount we offer ₹</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={ln.ourDiscount}
                      onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, ourDiscount: v } : x)))}
                      placeholder="0"
                    />
                  </View>
                  <View style={{ flex: 1 }} />
                </View>
              </V101Card>
            );
          })}

          <PrimaryButton
            label="+ Add cylinder line"
            variant="outline"
            small
            onPress={() =>
              setLines(cur => [
                ...cur,
                {
                  brandId: cur[cur.length - 1]?.brandId || brands[0]?.id || '',
                  otherBrandName: '',
                  cylinderTypeId: cylTypes[0]?.id || '',
                  quantityPerMonth: '',
                  customerPrice: '',
                  customerDiscount: '',
                  ourPrice: '',
                  ourDiscount: '',
                },
              ])
            }
          />

          <V101Card highlight style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={styles.lineHdr}>
                {isAdmin ? 'Deal & margin · Admin only' : 'Deal value · active price list'}
              </Text>
              {previewCalc ? <TagPill label={`${band} ${score}`} tone={toneForBand(band)} /> : null}
            </View>
            {previewErr ? (
              <Text style={{ fontFamily: FontFamily.regular, fontSize: 12, color: Colors.red, marginBottom: 6 }}>
                {previewErr}
              </Text>
            ) : null}
            {isAdmin && marginMo > 0 ? <KvRow label="Margin / month" value={`₹${inr(marginMo)}`} valueColor={Colors.primary} /> : null}
            <KvRow label="Deal value / month" value={dealMo > 0 ? formatLakhCrore(dealMo) : '—'} />
            <KvRow label="Deal value / year" value={dealYr > 0 ? formatLakhCrore(dealYr) : '—'} valueColor={Colors.primary} />
            <KvRow label="Cylinders / month" value={inr(cylCount)} last />
          </V101Card>

          <PrimaryButton
            label={saving ? 'Saving lead…' : isEdit ? 'Save changes' : 'Save lead'}
            icon="check"
            disabled={saving}
            onPress={() => void handleSave()}
            style={{ marginTop: 10 }}
          />
        </ScrollView>
      )}

      <PickerSheet
        visible={picker?.kind === 'state'}
        title="State"
        options={(lookups?.states || []).map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={stateId}
        onSelect={setStateId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'biz'}
        title="Business type"
        options={bizTypes.map(b => ({ value: b.id, label: b.name || b.code || b.id }))}
        selected={bizTypeId}
        onSelect={setBizTypeId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'brand'}
        title="Existing cylinder brand"
        options={brands.map(b => ({ value: b.id, label: b.name || b.code || b.id }))}
        selected={picker?.lineIdx != null ? lines[picker.lineIdx]?.brandId || '' : ''}
        onSelect={v => {
          if (picker?.lineIdx == null) return;
          setLines(cur => cur.map((x, k) => (k === picker.lineIdx ? { ...x, brandId: v } : x)));
        }}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'cyl'}
        title="Cylinder size"
        options={cylTypes.map(c => ({ value: c.id, label: c.name || c.code || c.id }))}
        selected={picker?.lineIdx != null ? lines[picker.lineIdx]?.cylinderTypeId || '' : ''}
        onSelect={v => {
          if (picker?.lineIdx == null) return;
          setLines(cur => cur.map((x, k) => (k === picker.lineIdx ? { ...x, cylinderTypeId: v } : x)));
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

function PreviewNewRetailLeadScreen({ src }: { src?: string }) {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const me = personForRole(roleKey);
  const { createLead: createPreviewLead } = useV101Store();

  const [company, setCompany] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [contact, setContact] = useState('');
  const [desig, setDesig] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bizType, setBizType] = useState('Hotel');
  const [bizOther, setBizOther] = useState('');
  const [vendor, setVendor] = useState('');
  const [lines, setLines] = useState<RetailCylinderLine[]>([
    { brand: 'Indane', bo: '', type: '19 kg', qty: 0, cur: 0, cd: 0, our: '', od: 0 },
  ]);

  const [picker, setPicker] = useState<{
    kind: 'state' | 'biz' | 'brand' | 'cyl';
    lineIdx?: number;
  } | null>(null);

  const calc = useMemo(() => calcRetailLead(lines), [lines]);

  function handleSave() {
    if (!company.trim()) {
      Alert.alert('Required', 'Company / business name is required.');
      return;
    }
    if (!phone.trim() && !email.trim()) {
      Alert.alert('Required', 'Add a mobile number or an email.');
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      Alert.alert('Invalid mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (email.trim() && !isValidEmail(email)) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    if (bizType === 'Other' && !bizOther.trim()) {
      Alert.alert('Required', 'Specify the business type.');
      return;
    }
    if (lines.some(l => !(Number(l.qty) > 0))) {
      Alert.alert('Check quantities', 'Cylinders per month must be greater than 0.');
      return;
    }
    if (lines.some(l => l.brand === 'Others' && !String(l.bo || '').trim())) {
      Alert.alert('Required', 'Write the brand name.');
      return;
    }

    const equipLabel = lines.map(l => `${l.type} ${l.brand === 'Others' ? l.bo || 'Other' : l.brand} × ${l.qty}`).join(' + ');
    const lead = createPreviewLead(
      {
        seg: 'retail',
        n: company.trim(),
        city: city.trim() || 'Hyderabad',
        state: stateName,
        plant: 'Hotels, hospitals & laundries',
        equip: equipLabel,
        fuel: 'LPG cylinders',
        biz: bizType === 'Other' ? bizOther.trim() || 'Other' : bizType,
        vendor: vendor.trim(),
        contact: contact.trim() || 'Contact',
        desig: desig.trim(),
        phone: phone.trim(),
        email: email.trim(),
        lines,
        score: calc.score,
        band: calc.band,
        src: src || 'Field visit',
        owner: me.n,
      },
      me.n,
    );
    Alert.alert('Saved', `${lead.id} saved · Deal ${formatLakhCrore(calc.dealYr)}/yr · Score ${calc.score}`);
    router.replace({ pathname: '/(app)/leads/retail/[id]', params: { id: lead.id } } as never);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title="New lead"
        showBack
        showBell={false}
        rightText="Save"
        onRightText={handleSave}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>RETAIL BUSINESS</Text>
        <SerifDisplay prefix="Retail " emphasis="lead" size={24} />

        <Text style={styles.lbl}>Company / business name *</Text>
        <TextInput style={styles.input} value={company} onChangeText={setCompany} placeholder="e.g. Minerva Grand" />

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>City / area</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. Kompally" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>State</Text>
            <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'state' })}>
              <Text style={styles.selectTxt} numberOfLines={1}>{stateName}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Contact</Text>
            <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Name" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Designation</Text>
            <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="Owner, Chef…" />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Mobile</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="98XXX XXXXX" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Email</Text>
            <TextInput style={styles.input} keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="optional" />
          </View>
        </View>

        <Text style={styles.lbl}>Business type *</Text>
        <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'biz' })}>
          <Text style={styles.selectTxt}>{bizType}</Text>
          <Feather name="chevron-down" size={14} color={Colors.textMuted} />
        </Pressable>
        {bizType === 'Other' ? (
          <TextInput style={[styles.input, { marginTop: 6 }]} value={bizOther} onChangeText={setBizOther} placeholder="Type of business" />
        ) : null}

        <Text style={styles.lbl}>Existing vendor name</Text>
        <TextInput style={styles.input} value={vendor} onChangeText={setVendor} placeholder="Vendor or 'New connection'" />

        <Text style={styles.secHdr}>Cylinders — one line per brand and type</Text>
        {lines.map((ln, idx) => {
          const defPrice = RETAIL_PRICE_LIST.rows[ln.type]?.[0] || 1690;
          return (
            <V101Card key={idx}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={styles.lineHdr}>Line {idx + 1}</Text>
                {lines.length > 1 ? (
                  <Pressable onPress={() => setLines(cur => cur.filter((_, k) => k !== idx))}>
                    <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Existing brand</Text>
                  <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'brand', lineIdx: idx })}>
                    <Text style={styles.selectTxt}>{ln.brand}</Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Cylinder</Text>
                  <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'cyl', lineIdx: idx })}>
                    <Text style={styles.selectTxt}>{ln.type}</Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              {ln.brand === 'Others' ? (
                <TextInput
                  style={[styles.input, { marginTop: 6 }]}
                  value={ln.bo || ''}
                  onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, bo: v } : x)))}
                  placeholder="Write brand name"
                />
              ) : null}

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Qty / month</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={ln.qty ? String(ln.qty) : ''}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, qty: Number(v) || 0 } : x)))}
                    placeholder="0"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Their price ₹</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={ln.cur ? String(ln.cur) : ''}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, cur: Number(v) || 0 } : x)))}
                    placeholder="incl. GST"
                  />
                </View>
              </View>

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Our price ₹</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={ln.our === '' ? '' : String(ln.our)}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, our: v === '' ? '' : Number(v) || 0 } : x)))}
                    placeholder={String(defPrice)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Discount we offer ₹</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={ln.od ? String(ln.od) : ''}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, od: Number(v) || 0 } : x)))}
                    placeholder="0"
                  />
                </View>
              </View>
            </V101Card>
          );
        })}

        <PrimaryButton
          label="+ Add cylinder line"
          variant="outline"
          small
          onPress={() => setLines(cur => [...cur, { brand: cur[cur.length - 1]?.brand || 'Indane', type: '47.5 kg', qty: 0, our: '', od: 0 }])}
        />

        <V101Card highlight style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.lineHdr}>
              {isAdmin ? 'Deal & margin · Admin only' : `Deal value · ${RETAIL_PRICE_LIST.asOf} price list`}
            </Text>
            <TagPill label={`${calc.band} ${calc.score}`} tone={toneForBand(calc.band)} />
          </View>
          {isAdmin ? <KvRow label="Margin / month" value={`₹${inr(calc.mMo)}`} valueColor={Colors.primary} /> : null}
          <KvRow label="Deal value / month" value={formatLakhCrore(calc.dealMo)} />
          <KvRow label="Deal value / year" value={formatLakhCrore(calc.dealYr)} valueColor={Colors.primary} />
          <KvRow label="Cylinders / month" value={inr(calc.cyl)} last />
        </V101Card>

        <PrimaryButton label="Save lead" icon="check" onPress={handleSave} style={{ marginTop: 10 }} />
      </ScrollView>

      <PickerSheet
        visible={picker?.kind === 'state'}
        title="State"
        options={V101_OPTIONS.lists.state.filter(s => s.t !== 'All states').map(s => ({ value: s.t, label: s.t }))}
        selected={stateName}
        onSelect={setStateName}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'biz'}
        title="Business type"
        options={RETAIL_BIZ_TYPES.map(b => ({ value: b, label: b }))}
        selected={bizType}
        onSelect={setBizType}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'brand'}
        title="Existing cylinder brand"
        options={RETAIL_BRANDS.map(b => ({ value: b, label: b }))}
        selected={picker?.lineIdx != null ? lines[picker.lineIdx]?.brand || '' : ''}
        onSelect={v => {
          if (picker?.lineIdx == null) return;
          setLines(cur => cur.map((x, k) => (k === picker.lineIdx ? { ...x, brand: v } : x)));
        }}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'cyl'}
        title="Cylinder size"
        options={RETAIL_CYLINDER_SIZES.map(c => ({ value: c, label: c }))}
        selected={picker?.lineIdx != null ? lines[picker.lineIdx]?.type || '' : ''}
        onSelect={v => {
          if (picker?.lineIdx == null) return;
          setLines(cur => cur.map((x, k) => (k === picker.lineIdx ? { ...x, type: v } : x)));
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 42 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.7, color: Colors.primary, marginBottom: 4 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 12.5, textTransform: 'uppercase', color: Colors.primary, marginTop: 16, marginBottom: 8 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, marginTop: 8, marginBottom: 4 },
  lineHdr: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
});
