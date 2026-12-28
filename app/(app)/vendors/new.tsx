import React, { useMemo, useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerNewVendorScreen } from '../../../src/components/v101/ServerVendorsScreens';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { FilterChip, FoldableCard, KvRow, PrimaryButton, SearchBar } from '../../../src/components/v101/V101UI';
import { PickerSheet, VendorCategoryPickerSheet } from '../../../src/components/v101/V101Sheets';
import { useV101Store, V101_OPTIONS } from '../../../src/v101/store';
import {
  isValidGstin,
  isValidPan,
  validateVendorStep1Input,
  validateVendorStep2Input,
} from '../../../src/utils/validation';

const PREVIEW_DOCS = [
  { key: 'GST certificate', label: 'GST certificate' },
  { key: 'PAN', label: 'PAN' },
  { key: 'Cancelled cheque', label: 'Cancelled cheque' },
  { key: 'MSME certificate', label: 'MSME certificate' },
  { key: 'PESO / test certificates', label: 'PESO / test certificates', hasExpiry: true },
  { key: 'OEM authorisation letter', label: 'OEM authorisation letter', hasExpiry: true },
  { key: 'ISO 9001', label: 'ISO 9001' },
  { key: 'Vendor agreement / NDA', label: 'Vendor agreement / NDA' },
  { key: 'Rate contract / quotation', label: 'Rate contract / quotation' },
];

export default function NewVendorScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewNewVendorScreen />;
  return <ServerNewVendorScreen />;
}

function PreviewNewVendorScreen() {
  const { addVendor, addVendorQuote, vendorsDir } = useV101Store();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftMsg, setDraftMsg] = useState(false);

  // Step 1
  const [name, setName] = useState('');
  const [cat, setCat] = useState('Burner');
  const [vtype, setVtype] = useState('Dealer / stockist');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [udyam, setUdyam] = useState('');
  const [peso, setPeso] = useState('');
  const [yearEst, setYearEst] = useState('');
  const [brands, setBrands] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('');

  // Step 2
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('Sales manager');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [altContact, setAltContact] = useState('');
  const [website, setWebsite] = useState('');

  // Step 3
  const treeMap = V101_OPTIONS.tree as unknown as Record<string, Array<[string, string[]]>>;
  const treeCategories = Object.keys(treeMap);
  const [itemCat, setItemCat] = useState(treeCategories[0] || 'Burners');
  const subsForCat = useMemo(() => treeMap[itemCat] || [], [itemCat, treeMap]);
  const [itemSub, setItemSub] = useState(() => (treeMap[treeCategories[0] || 'Burners']?.[0]?.[0] || ''));
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([
    'Gas filter Madas FM060000-D20 (DN20, 6 bar)',
  ]);

  // Step 4
  const [perItemDraft, setPerItemDraft] = useState<Record<string, { price: string; note: string }>>({});
  const [creditLimit, setCreditLimit] = useState('5,00,000');
  const [priceValidity, setPriceValidity] = useState('30 days');
  const [moqFreight, setMoqFreight] = useState('MOQ 5 · ex-works');
  const [warranty, setWarranty] = useState('12 months');
  const [returnsPolicy, setReturnsPolicy] = useState('Replace within 7 days');
  const [leadTime, setLeadTime] = useState('5 days');
  const [payTerms, setPayTerms] = useState('15 days');
  const [vStatus, setVStatus] = useState<'Active' | 'On Hold'>('Active');
  const [bankNote, setBankNote] = useState('');
  const [lastPo, setLastPo] = useState('');
  const [notes, setNotes] = useState('');
  const [docsOk, setDocsOk] = useState<Record<string, boolean>>({ 'GST certificate': true, PAN: true });

  const [sheet, setSheet] = useState<'type' | 'cat' | 'pay' | 'status' | 'itemCat' | 'itemSub' | null>(null);

  const subItems = useMemo(() => {
    const found = subsForCat.find(s => s[0] === itemSub) || subsForCat[0];
    const list = found ? found[1] : [];
    const q = itemSearch.trim().toLowerCase();
    return q ? list.filter(it => it.toLowerCase().includes(q)) : list;
  }, [subsForCat, itemSub, itemSearch]);

  const catPickerOpts = useMemo(
    () =>
      treeCategories.map(c => {
        const subs = treeMap[c] || [];
        return {
          value: c,
          label: c,
          itemCount: subs.reduce((s, x) => s + x[1].length, 0),
          subCategoryCount: subs.length,
        };
      }),
    [treeCategories, treeMap],
  );

  const cleanGst = gstin.replace(/[\s\-_]/g, '').toUpperCase();
  const gstDup = cleanGst.length >= 15 && vendorsDir.some(v => v.gstin.toUpperCase() === cleanGst);
  const gstOk = cleanGst.length > 0 && isValidGstin(cleanGst) && !gstDup;
  const panOk = pan.trim().length > 0 && isValidPan(pan.trim().toUpperCase());

  const allSubSelected = subItems.length > 0 && subItems.every(it => selectedItems.includes(it));

  function handleSaveVendor() {
    const err1 = validateVendorStep1Input({
      name,
      hasType: Boolean(vtype),
      hasCategory: Boolean(cat),
      gstin,
      pan,
      establishedYear: yearEst,
    });
    if (err1) {
      Alert.alert('Required', err1);
      setStep(1);
      return;
    }
    const err2 = validateVendorStep2Input({
      phone: contactPhone,
      email: contactEmail,
    });
    if (err2) {
      Alert.alert('Check contacts', err2);
      setStep(2);
      return;
    }
    const nv = addVendor({
      name: name.trim(),
      shortName: name.trim().split(' ').slice(0, 2).join(' '),
      type: vtype,
      cat,
      city: city.trim() || 'Hyderabad',
      state: stateName,
      st: vStatus,
      gstin: gstin.trim() || '36XXXXX0032A1Z1',
      pan: pan.trim() || 'AAACV0032A',
      leadTime,
      payTerms,
      poCount: 0,
      creditLimit: creditLimit.trim() ? `₹${creditLimit}` : '₹5,00,000',
      itemsQuoted: selectedItems.length,
      contacts: [
        {
          name: contactName.trim() || 'Sales',
          role: contactRole,
          ph: contactPhone.trim() || '+91 98XXX XXXXX',
          mail: contactEmail.trim(),
        },
      ],
      approvals: Object.entries(docsOk).map(([k, ok]) => ({
        name: k,
        ok,
        meta: ok ? 'verified' : 'pending',
      })),
      notes: [notes.trim(), peso.trim() ? `PESO: ${peso}` : '', deliveryArea.trim()].filter(Boolean).join(' · ') || 'Added via Mobile Grid.',
    });
    for (const itemName of selectedItems) {
      const p = parseFloat(perItemDraft[itemName]?.price || '');
      if (Number.isFinite(p) && p > 0) {
        addVendorQuote(itemName, {
          v: nv.name,
          city: nv.city,
          role: contactRole,
          ph: contactPhone || '+91 98XXX XXXXX',
          mail: contactEmail || 'sales@vendor.in',
          lead: leadTime,
          pay: payTerms,
          price: p,
          gst: 18,
          qno: `Q-${Date.now().toString().slice(-4)}`,
          qdt: '03-Dec-2026',
          valid: priceValidity || '30 days',
          st: nv.st,
          gstin: nv.gstin,
          note: perItemDraft[itemName]?.note,
        });
      }
    }
    Alert.alert('Vendor saved', `${nv.id} · ${nv.name} added to directory.`);
    router.replace({ pathname: '/(app)/vendors/[id]', params: { id: nv.id } } as never);
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.topAction}>Cancel</Text>
        </Pressable>
        <Text style={styles.topTitle}>New vendor</Text>
        <Pressable
          onPress={() => {
            setDraftMsg(true);
            setTimeout(() => setDraftMsg(false), 1600);
          }}
          hitSlop={8}
        >
          <Text style={styles.topAction}>{draftMsg ? 'Saved ✓' : 'Save draft'}</Text>
        </Pressable>
      </View>

      <View style={styles.stepBar}>
        {[1, 2, 3, 4].map(n => (
          <View
            key={n}
            style={[
              styles.stepSeg,
              n < step && styles.stepSegOn,
              n === step && styles.stepSegCur,
            ]}
          />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 4</Text>
            <Text style={styles.stepTitle}>Identity &amp; registration</Text>

            <Text style={styles.lbl}>Vendor name *</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Sri Balaji Gas Equipments" />

            <Text style={styles.lbl}>Category (BOQ head) *</Text>
            <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('cat')}>
              <Text style={styles.selectTxt}>{cat}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Vendor type *</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('type')}>
              <Text style={styles.selectTxt}>{vtype}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>GSTIN</Text>
            <View style={styles.inlineWrap}>
              <TextInput
                style={styles.inlineInput}
                value={gstin}
                onChangeText={t => setGstin(t.toUpperCase())}
                placeholder="36AAPFS1234A1Z9"
                autoCapitalize="characters"
                maxLength={15}
              />
              {gstOk ? <Text style={styles.okTxt}>✓ verified · unique</Text> : null}
              {gstDup ? <Text style={styles.warnTxt}>Duplicate</Text> : null}
            </View>

            <Text style={styles.lbl}>PAN</Text>
            <View style={styles.inlineWrap}>
              <TextInput
                style={styles.inlineInput}
                value={pan}
                onChangeText={t => setPan(t.toUpperCase())}
                placeholder="AAPFS1234A"
                autoCapitalize="characters"
                maxLength={10}
              />
              {panOk ? <Text style={styles.okTxt}>✓ valid</Text> : null}
            </View>

            <Text style={styles.lbl}>MSME / Udyam no.</Text>
            <TextInput style={styles.input} value={udyam} onChangeText={setUdyam} placeholder="UDYAM-TS-..." />

            <Text style={styles.lbl}>PESO / statutory approvals held</Text>
            <TextInput style={styles.input} value={peso} onChangeText={setPeso} placeholder="PESO approved fabricator" />

            <Text style={styles.lbl}>Year established</Text>
            <TextInput style={styles.input} keyboardType="numeric" maxLength={4} value={yearEst} onChangeText={setYearEst} placeholder="2011" />

            <Text style={styles.lbl}>Brands / OEM authorisation</Text>
            <TextInput style={styles.input} value={brands} onChangeText={setBrands} placeholder="Madas · Dungs" />

            <Text style={styles.lbl}>Delivery area</Text>
            <TextInput style={styles.input} value={deliveryArea} onChangeText={setDeliveryArea} placeholder="Pan-India by transport" />

            <PrimaryButton
              label="Next: contacts & address ›"
              onPress={() => {
                const err1 = validateVendorStep1Input({
                  name,
                  hasType: Boolean(vtype),
                  hasCategory: Boolean(cat),
                  gstin,
                  pan,
                  establishedYear: yearEst,
                });
                if (err1) {
                  Alert.alert('Check Step 1', err1);
                  return;
                }
                setStep(2);
              }}
              style={{ marginTop: 18 }}
            />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.eyebrow}>STEP 2 OF 4</Text>
            <Text style={styles.stepTitle}>Contacts &amp; address</Text>

            <Text style={styles.lbl}>Address</Text>
            <TextInput style={[styles.input, { minHeight: 62 }]} multiline value={address} onChangeText={setAddress} placeholder="Works / office address" />

            <Text style={styles.lbl}>City</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="Secunderabad" />

            <Text style={styles.lbl}>State</Text>
            <TextInput style={styles.input} value={stateName} onChangeText={setStateName} />

            <Text style={styles.lbl}>Contact person</Text>
            <TextInput style={styles.input} value={contactName} onChangeText={setContactName} placeholder="R. Prasad" />

            <Text style={styles.lbl}>Designation</Text>
            <TextInput style={styles.input} value={contactRole} onChangeText={setContactRole} />

            <Text style={styles.lbl}>Phone / Mobile</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={contactPhone} onChangeText={setContactPhone} placeholder="90XXX XXXXX" />

            <Text style={styles.lbl}>Email</Text>
            <TextInput style={styles.input} keyboardType="email-address" value={contactEmail} onChangeText={setContactEmail} placeholder="sales@..." />

            <Text style={styles.lbl}>Alternate contact</Text>
            <TextInput style={styles.input} value={altContact} onChangeText={setAltContact} placeholder="name · phone" />

            <Text style={styles.lbl}>Website</Text>
            <TextInput style={styles.input} value={website} onChangeText={setWebsite} placeholder="https://" />

            <View style={styles.row2}>
              <PrimaryButton label="‹ Back" variant="outline" onPress={() => setStep(1)} style={{ flex: 0.55, marginTop: 18 }} />
              <PrimaryButton
                label="Next: items supplied ›"
                onPress={() => {
                  const err2 = validateVendorStep2Input({
                    phone: contactPhone,
                    email: contactEmail,
                  });
                  if (err2) {
                    Alert.alert('Check contacts', err2);
                    return;
                  }
                  setStep(3);
                }}
                style={{ flex: 1, marginTop: 18 }}
              />
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.eyebrow}>STEP 3 OF 4</Text>
            <Text style={styles.stepTitle}>Items &amp; services</Text>

            <Text style={styles.lbl}>Category</Text>
            <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('itemCat')}>
              <Text style={styles.selectTxt}>
                {itemCat} · {(catPickerOpts.find(c => c.value === itemCat)?.itemCount ?? 0)}
              </Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Sub-category</Text>
            <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('itemSub')}>
              <Text style={styles.selectTxt} numberOfLines={1}>{itemSub || 'Select sub-category'}</Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <View style={{ marginTop: 10, marginBottom: 8 }}>
              <SearchBar value={itemSearch} onChangeText={setItemSearch} placeholder="Search item…" />
            </View>

            <Pressable
              style={styles.allRow}
              onPress={() => {
                if (allSubSelected) {
                  setSelectedItems(cur => cur.filter(x => !subItems.includes(x)));
                } else {
                  setSelectedItems(cur => Array.from(new Set([...cur, ...subItems])));
                }
              }}
            >
              <View style={[styles.chkBox, allSubSelected && styles.chkBoxOn]}>
                {allSubSelected ? <Feather name="check" size={12} color="#FFF" /> : null}
              </View>
              <Text style={styles.allTxt}>All items in this sub-category</Text>
              <Text style={styles.subCount}>{subItems.length}</Text>
            </Pressable>

            {subItems.map(it => {
              const picked = selectedItems.includes(it);
              return (
                <Pressable
                  key={it}
                  style={[styles.itemRow, picked && styles.itemRowOn]}
                  onPress={() =>
                    setSelectedItems(cur => (cur.includes(it) ? cur.filter(x => x !== it) : [...cur, it]))
                  }
                >
                  <View style={[styles.chkBox, picked && styles.chkBoxOn]}>
                    {picked ? <Feather name="check" size={12} color="#FFF" /> : null}
                  </View>
                  <Text style={styles.itemRowTxt} numberOfLines={2}>{it}</Text>
                </Pressable>
              );
            })}

            <Pressable style={styles.otherRow} onPress={() => router.push('/(app)/items/new-request')}>
              <Text style={styles.link}>Other — create a new item</Text>
              <Text style={styles.subCount}>Admin approves it before it joins the master</Text>
            </Pressable>

            <Text style={[styles.lbl, { marginTop: 12 }]}>Selected items · {selectedItems.length}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {selectedItems.map(it => (
                <FilterChip
                  key={it}
                  label={`${it.slice(0, 28)} ×`}
                  active
                  onPress={() => setSelectedItems(cur => cur.filter(x => x !== it))}
                />
              ))}
            </View>

            <View style={styles.row2}>
              <PrimaryButton label="‹ Back" variant="outline" onPress={() => setStep(2)} style={{ flex: 0.55, marginTop: 18 }} />
              <PrimaryButton label="Next: commercial terms ›" onPress={() => setStep(4)} style={{ flex: 1, marginTop: 18 }} />
            </View>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Text style={styles.eyebrow}>STEP 4 OF 4</Text>
            <Text style={styles.stepTitle}>Supply &amp; commercial</Text>

            <Text style={styles.lbl}>Item price, quotation and note — per item picked above</Text>
            {selectedItems.map(itemName => {
              const d = perItemDraft[itemName] || { price: '', note: '' };
              return (
                <View key={itemName} style={styles.perCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={{ flex: 1, fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text }} numberOfLines={2}>
                      {itemName}
                    </Text>
                    <View style={styles.priceBox}>
                      <Text style={{ color: Colors.textMuted }}>₹</Text>
                      <TextInput
                        style={{ flex: 1, textAlign: 'right', paddingVertical: 5, fontFamily: FontFamily.monoMedium, fontSize: 13 }}
                        keyboardType="decimal-pad"
                        value={d.price}
                        onChangeText={t => setPerItemDraft(c => ({ ...c, [itemName]: { ...d, price: t } }))}
                        placeholder="3,180.00"
                      />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <Pressable style={styles.upBtn} onPress={() => Alert.alert('Photo attached', 'Sample quotation photo linked.')}>
                      <Text style={styles.upBtnTxt}>Upload quotation (photo)</Text>
                    </Pressable>
                    <Pressable style={styles.upBtn} onPress={() => Alert.alert('PDF attached', 'Sample quotation PDF linked.')}>
                      <Text style={styles.upBtnTxt}>PDF</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    style={[styles.input, { marginTop: 8, paddingVertical: 6, fontSize: 12.5 }]}
                    value={d.note}
                    onChangeText={t => setPerItemDraft(c => ({ ...c, [itemName]: { ...d, note: t } }))}
                    placeholder="Note about the product"
                  />
                </View>
              );
            })}

            <Text style={styles.lbl}>Credit limit (₹)</Text>
            <TextInput style={styles.input} value={creditLimit} onChangeText={setCreditLimit} />

            <Text style={styles.lbl}>Price validity</Text>
            <TextInput style={styles.input} value={priceValidity} onChangeText={setPriceValidity} />

            <Text style={styles.lbl}>MOQ / freight</Text>
            <TextInput style={styles.input} value={moqFreight} onChangeText={setMoqFreight} />

            <Text style={styles.lbl}>Warranty / after-sales</Text>
            <TextInput style={styles.input} value={warranty} onChangeText={setWarranty} />

            <Text style={styles.lbl}>Returns / rejection policy</Text>
            <TextInput style={styles.input} value={returnsPolicy} onChangeText={setReturnsPolicy} />

            <Text style={styles.lbl}>Typical lead time</Text>
            <TextInput style={styles.input} value={leadTime} onChangeText={setLeadTime} />

            <Text style={styles.lbl}>Payment terms</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('pay')}>
              <Text style={styles.selectTxt}>{payTerms}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Status</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('status')}>
              <Text style={styles.selectTxt}>{vStatus}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Bank (for payments)</Text>
            <TextInput style={styles.input} value={bankNote} onChangeText={setBankNote} placeholder="Bank · A/c · IFSC — Admin only" />

            <Text style={styles.lbl}>Last PO</Text>
            <TextInput style={styles.input} value={lastPo} onChangeText={setLastPo} placeholder="PO number · date · ₹" />

            <Text style={styles.lbl}>Notes</Text>
            <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Notes…" />

            <Text style={[styles.eyebrow, { marginTop: 18 }]}>STEP 4 OF 4 · CONTINUED</Text>
            <FoldableCard title="Documents">
              {PREVIEW_DOCS.map((doc, idx) => {
                const checked = !!docsOk[doc.key];
                return (
                  <Pressable
                    key={doc.key}
                    style={[styles.docRow, idx === PREVIEW_DOCS.length - 1 && { borderBottomWidth: 0 }]}
                    onPress={() => setDocsOk(cur => ({ ...cur, [doc.key]: !cur[doc.key] }))}
                  >
                    <View style={[styles.chkBox, checked && styles.chkBoxOn]}>
                      {checked ? <Feather name="check" size={12} color="#FFF" /> : null}
                    </View>
                    <Text style={{ flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text }}>
                      {doc.label}
                      {doc.hasExpiry ? <Text style={styles.subCount}> · expiry</Text> : null}
                    </Text>
                    <Feather name="paperclip" size={15} color={Colors.textMuted} />
                  </Pressable>
                );
              })}
            </FoldableCard>

            <FoldableCard title="Used on projects">
              <Text style={styles.subCount}>K2 Infragen — pipeline 140 m · PO-2026-041 (Sep-2026 · 4★)</Text>
              <Text style={[styles.subCount, { marginTop: 4 }]}>Tripura Bio-Tech — pipeline 90 m (Mar-2026 · 4★)</Text>
            </FoldableCard>

            <FoldableCard title="Access">
              <KvRow label="View" value="All users" />
              <KvRow label="Bank details" value="Admin only" last />
            </FoldableCard>

            <View style={styles.row2}>
              <PrimaryButton label="‹ Back" variant="outline" onPress={() => setStep(3)} style={{ flex: 0.55, marginTop: 18 }} />
              <PrimaryButton label="Save vendor · add quotation" onPress={handleSaveVendor} style={{ flex: 1, marginTop: 18 }} />
            </View>
          </>
        ) : null}
      </ScrollView>

      <PickerSheet
        visible={sheet === 'type'}
        title="Vendor type"
        options={V101_OPTIONS.lists.vtype.map(v => ({ value: v.t, label: v.t }))}
        selected={vtype}
        onSelect={setVtype}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'cat'}
        title="Category (BOQ head)"
        options={V101_OPTIONS.lists.vcat.filter(v => !/^All/.test(v.t)).map(v => ({ value: v.t, label: v.t }))}
        selected={cat}
        onSelect={setCat}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'pay'}
        title="Payment terms"
        options={V101_OPTIONS.lists.pay.map(v => ({ value: v.t, label: v.t }))}
        selected={payTerms}
        onSelect={setPayTerms}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'status'}
        title="Status"
        options={[{ value: 'Active', label: 'Active' }, { value: 'On Hold', label: 'On Hold' }]}
        selected={vStatus}
        onSelect={v => setVStatus(v === 'On Hold' ? 'On Hold' : 'Active')}
        onClose={() => setSheet(null)}
      />
      <VendorCategoryPickerSheet
        visible={sheet === 'itemCat'}
        title="Category"
        options={catPickerOpts}
        selected={itemCat}
        onSelect={c => {
          setItemCat(c);
          const firstSub = (treeMap[c] || [])[0]?.[0] || '';
          setItemSub(firstSub);
        }}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'itemSub'}
        title="Sub-category"
        options={subsForCat.map(s => ({ value: s[0], label: s[0] }))}
        selected={itemSub}
        onSelect={setItemSub}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  topTitle: { fontFamily: FontFamily.bold, fontSize: 16.5, color: Colors.text },
  topAction: { fontFamily: FontFamily.semibold, fontSize: 13.5, color: Colors.primary },
  stepBar: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  stepSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  stepSegOn: { backgroundColor: Colors.primaryDark },
  stepSegCur: { backgroundColor: Colors.gold },
  content: { padding: 14, paddingBottom: 40 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.7, color: Colors.primary, marginBottom: 4 },
  stepTitle: { fontFamily: FontFamily.bold, fontSize: 20, color: Colors.text, marginBottom: 8 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  inlineWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, gap: 8 },
  inlineInput: { flex: 1, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  okTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.primary },
  warnTxt: { fontFamily: FontFamily.bold, fontSize: 11, color: Colors.red },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  link: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
  allRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  allTxt: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  subCount: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  chkBox: { width: 19, height: 19, borderRadius: 5, borderWidth: 1.4, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' },
  chkBoxOn: { backgroundColor: Colors.primaryDark, borderColor: Colors.primaryDark },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10, marginBottom: 6 },
  itemRowOn: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  itemRowTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text },
  otherRow: { paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, marginTop: 6 },
  perCard: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, padding: 11, marginTop: 8 },
  priceBox: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 8, minWidth: 102, backgroundColor: Colors.cream },
  upBtn: { flex: 1, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingVertical: 8, alignItems: 'center', backgroundColor: '#FFF' },
  upBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.text, textAlign: 'center' },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
});
