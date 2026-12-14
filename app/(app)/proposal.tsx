import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import {
  Colors,
  FontFamily,
  Radius,
  V101Images,
  inr,
} from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  KvRow,
  PrimaryButton,
  SerifDisplay,
  V101Card,
} from '../../src/components/v101/V101UI';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  PROPOSAL_EQUIPMENT,
  PROPOSAL_INDUSTRIES,
  computeProposal,
  defaultProposalBoq,
  safeNum,
  suggestProposalKit,
  type ProposalInputs,
} from '../../src/v101/calcs';
import { ProposalBrand, SitePhotos } from '../../src/components/v101/ProposalBrand';
import { useV101Store } from '../../src/v101/store';

const STEPS = [
  { key: 'customer', short: 'Customer', prefix: 'Customer & ', em: 'contact' },
  { key: 'plant', short: 'Plant', prefix: 'Plant & ', em: 'equipment' },
  { key: 'fuel', short: 'Fuel', prefix: 'Fuel & ', em: 'consumption' },
  { key: 'commercial', short: 'Commercial', prefix: 'Commercial ', em: 'terms' },
  { key: 'cost', short: 'Cost', prefix: 'Gas bank & ', em: 'cost' },
  { key: 'review', short: 'Review', prefix: 'Review & ', em: 'send' },
];

const FUELS: Array<{ k: 'FO' | 'LDO' | 'HSD' | 'TYRE'; label: string; sub: string }> = [
  { k: 'FO', label: 'Furnace oil', sub: 'FO' },
  { k: 'LDO', label: 'Light diesel oil', sub: 'LDO' },
  { k: 'HSD', label: 'High speed diesel', sub: 'HSD' },
  { k: 'TYRE', label: 'Tyre oil', sub: 'sold as LDO' },
];

export default function ProposalBuilderScreen() {
  const { leadId } = useLocalSearchParams<{ leadId?: string }>();
  const { leads, proposalPrices, savedProposals, saveProposalRecord, deleteProposalRecord } = useV101Store();
  const linkedLead = leads.find(l => l.id === leadId);

  const [step, setStep] = useState(0);
  const [view, setView] = useState<'form' | 'saved' | 'prices'>('form');
  const [menuOpen, setMenuOpen] = useState(false);
  const [indSheet, setIndSheet] = useState(false);
  const [eqSheetIdx, setEqSheetIdx] = useState<number | null>(null);
  const [editBoq, setEditBoq] = useState(false);

  const [inp, setInp] = useState<ProposalInputs>(() => ({
    company: linkedLead?.n || 'KNR Constructions Limited',
    customerLogo: linkedLead ? null : 'knr',
    shortName: linkedLead?.n?.split(' ').slice(0, 2).join(' ') || 'KNR',
    address: linkedLead ? `${linkedLead.city}, ${linkedLead.state}` : 'Plot No. 113 & 114, KNR House, Phase-1, Kavuri Hills, Hyderabad 500 033, Telangana',
    attention: linkedLead ? `${linkedLead.contact}${linkedLead.desig ? ', ' + linkedLead.desig : ''}` : 'Mr. A. Sridhar Reddy, DGM – Mechanical',
    industry: /dairy/i.test(linkedLead?.plant || '') ? 'dairy' : 'asphalt',
    plantType: 'Batch Mix',
    mobile: false,
    fuel: /FO/i.test(linkedLead?.fuel || '') ? 'FO' : /HSD/i.test(linkedLead?.fuel || '') ? 'HSD' : /tyre/i.test(linkedLead?.fuel || '') ? 'TYRE' : 'LDO',
    hours: 10,
    dailyL: 7000,
    monthlyL: 210000,
    customerPrice: '',
    discount: 12,
    installDays: 45,
    model: 'teaas',
    payTerms: '40% advance, 50% on delivery, 10% on commissioning',
    warranty: '12 months',
    validity: '30 days',
    cylinders: '',
    vaporisers: '',
    area: '25 m × 6 m',
    ref: 'CE/KNR/LPG/2026-02',
    date: new Date().toLocaleDateString('sv-SE'),
    siteNote: 'Proposed forced-draft flue-gas-recirculation burner resolves pressure differential and soot at firing point.',
    items: [{ eq: 'dryerdrum', qty: 1, cap: 160, unit: 'TPH', make: 'Ammann', lpd: '' }],
    boq: defaultProposalBoq(45),
  }));

  const res = useMemo(() => computeProposal(inp, proposalPrices), [inp, proposalPrices]);

  const updateInp = <K extends keyof ProposalInputs>(k: K, val: ProposalInputs[K]) =>
    setInp(cur => ({ ...cur, [k]: val }));

  const derivedLph = safeNum(inp.hours) > 0 && safeNum(inp.dailyL) > 0 ? safeNum(inp.dailyL) / safeNum(inp.hours) : 0;
  const derivedFactor = inp.fuel === 'LDO' ? 0.68 : inp.fuel === 'HSD' ? 0.65 : inp.fuel === 'TYRE' ? 0.5 : 0.6;
  const kitSuggestion = suggestProposalKit(inp, derivedLph * derivedFactor, safeNum(inp.dailyL) * derivedFactor);

  function loadKnrExample() {
    setInp({
      company: 'KNR Constructions Limited',
      customerLogo: 'knr',
      shortName: 'KNR',
      address: 'Plot No. 113 & 114, KNR House, Phase-1, Kavuri Hills, Hyderabad 500 033, Telangana',
      attention: 'Mr. A. Sridhar Reddy, DGM – Mechanical',
      industry: 'asphalt',
      plantType: 'Batch Mix',
      mobile: false,
      fuel: 'LDO',
      hours: 10,
      dailyL: 7000,
      monthlyL: 210000,
      discount: 12,
      installDays: 45,
      model: 'teaas',
      area: '25 m × 6 m',
      ref: 'CE/KNR/LPG/2026-02',
      date: new Date().toLocaleDateString('sv-SE'),
      items: [{ eq: 'dryerdrum', qty: 1, cap: 160, unit: 'TPH', make: 'Ammann' }],
      boq: defaultProposalBoq(45),
    });
    setView('form');
    setStep(0);
  }

  function handleSaveProposal() {
    if (!inp.company.trim()) {
      Alert.alert('Missing company', 'Add the company name first.');
      setStep(0);
      return;
    }
    const rec = saveProposalRecord({
      leadId: leadId || null,
      company: inp.company,
      inp,
      summary: {
        savingPerMonthAvg: res.ok ? res.tableA.avg : 0,
        cylinders: res.cylinders,
        vaporisers: res.vaporisers,
        payback: res.payback,
      },
    });
    Alert.alert('Proposal saved', `Saved ${rec.company} (${rec.id}) to Grid.`);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title={view === 'saved' ? 'Saved proposals' : view === 'prices' ? 'Monthly prices' : inp.company || 'New proposal'}
        showBack
        onBack={() => {
          if (view !== 'form') { setView('form'); return; }
          if (step > 0) { setStep(s => s - 1); return; }
          router.back();
        }}
        showBell={false}
        showMore
        onMore={() => setMenuOpen(true)}
      />

      {view === 'saved' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.pNote}>Proposals saved in Grid ({savedProposals.length}).</Text>
          {savedProposals.map(p => (
            <V101Card key={p.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.cardBold}>{p.company}</Text>
                <Text style={styles.mono}>{p.id}</Text>
              </View>
              <Text style={styles.pSub}>
                {p.inp.fuel} · {p.inp.model === 'epc' ? 'EPC' : 'Zero capex'} · Saved {p.savedAt}
              </Text>
              {p.summary.savingPerMonthAvg ? (
                <Text style={styles.savingLine}>
                  Est. saving ₹{(p.summary.savingPerMonthAvg / 1e5).toFixed(2)} L / month
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <PrimaryButton
                  small
                  label="Open"
                  onPress={() => { setInp(p.inp); setView('form'); setStep(5); }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  small
                  variant="outline"
                  label="Delete"
                  onPress={() => deleteProposalRecord(p.id)}
                />
              </View>
            </V101Card>
          ))}
        </ScrollView>
      ) : view === 'prices' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hpclHdr}>
            <Image source={V101Images.hpclLogo} style={{ width: 52, height: 28 }} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardBold}>HPCL notified monthly prices</Text>
              <Text style={styles.pSub}>Before GST · built-in Mar-25 to Sep-26 ({proposalPrices.length} months)</Text>
            </View>
          </View>
          {proposalPrices.map(row => (
            <V101Card key={row.month} style={{ paddingVertical: 10 }}>
              <Text style={styles.cardBold}>{row.month}</Text>
              <View style={styles.priceGrid}>
                <Text style={styles.priceCell}>FO ₹{row.FO ?? '—'}</Text>
                <Text style={styles.priceCell}>LDO ₹{row.LDO ?? '—'}</Text>
                <Text style={styles.priceCell}>HSD ₹{row.HSD ?? '—'}</Text>
                <Text style={styles.priceCell}>LPG ₹{row.LPG ?? '—'}/kg</Text>
              </View>
            </V101Card>
          ))}
        </ScrollView>
      ) : (
        <>
          {/* Progress step segments */}
          <View style={styles.progWrap}>
            <View style={styles.progBarRow}>
              {STEPS.map((s, idx) => (
                <Pressable
                  key={s.key}
                  style={[styles.progSeg, idx < step && styles.progDone, idx === step && styles.progCur]}
                  onPress={() => setStep(idx)}
                />
              ))}
            </View>

          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={{color:Colors.textMuted,fontSize:11.5,fontFamily:FontFamily.semibold,letterSpacing:0.8}}>
              {`STEP ${step + 1} OF 6 · ${STEPS[step].short.toUpperCase()}`}
            </Text>
            <SerifDisplay prefix={STEPS[step].prefix} emphasis={STEPS[step].em} size={28} emColor={Colors.goldPb} />

            {/* STEP 0: Customer */}
            {step === 0 ? (
              <View style={styles.form}>
                {inp.company === 'KNR Constructions Limited' && <Text style={[styles.pNote,{backgroundColor:"#fff3d9",color:"#805a12",padding:10,borderRadius:12,fontSize:13,lineHeight:18}]}>Example filled in. Replace with your customer’s details, or start blank from the ⋯ menu.</Text>}
                <Text style={styles.lbl}>Company name *</Text>
                <TextInput style={styles.input} value={inp.company} onChangeText={company => setInp(old => ({
                  ...old, company, customerLogo: old.customerLogo === 'knr' && !/^KNR\b/i.test(company) ? null : old.customerLogo
                }))} placeholder="e.g. KNR Constructions Limited" />
                <Text style={styles.lbl}>Short name used in the text</Text>
                <TextInput style={styles.input} value={inp.shortName} onChangeText={v => updateInp('shortName', v)} placeholder="e.g. KNR" />
                <Text style={styles.pSub}>Leave blank to use the first words of the company name.</Text>
                <Text style={styles.lbl}>Kind attention (name, designation) · optional</Text>
                <TextInput style={styles.input} value={inp.attention} onChangeText={v => updateInp('attention', v)} placeholder="Name, designation" />
                <Text style={styles.lbl}>Address (optional)</Text>
                <TextInput style={[styles.input, { minHeight: 84 }]} multiline numberOfLines={3} value={inp.address} onChangeText={v => updateInp('address', v)} />
                <Text style={styles.lbl}>Customer logo <Text style={styles.pSub}>(optional · photo)</Text></Text>
                <ProposalBrand logo={inp.customerLogo} onChange={logo => updateInp('customerLogo',logo)} />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Reference number</Text>
                    <TextInput style={styles.input} value={inp.ref} onChangeText={v => updateInp('ref', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Date on the cover</Text>
                    <TextInput style={styles.input} value={inp.date} onChangeText={v => updateInp('date', v)} />
                  </View>
                </View>
              </View>
            ) : null}

            {/* STEP 1: Plant */}
            {step === 1 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Industry (plant type)</Text>
                <Pressable style={styles.selectBox} onPress={() => setIndSheet(true)}>
                  <Text style={styles.selectTxt}>{PROPOSAL_INDUSTRIES[inp.industry]?.label || inp.industry}</Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>
                <Text style={styles.secHdr}>Equipment being converted</Text>
                {inp.items.map((it, idx) => (
                  <V101Card key={idx}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={styles.cardBold}>Equipment {idx + 1}</Text>
                      <Pressable onPress={() => updateInp('items', inp.items.filter((_, j) => j !== idx))}>
                        <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                      </Pressable>
                    </View>
                    <Pressable style={styles.selectBox} onPress={() => setEqSheetIdx(idx)}>
                      <Text style={styles.selectTxt}>{PROPOSAL_EQUIPMENT[it.eq]?.label || it.eq}</Text>
                      <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                    </Pressable>
                    <View style={styles.row2}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lbl}>Qty</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="numeric"
                          value={String(it.qty)}
                          onChangeText={v => {
                            const next = [...inp.items];
                            next[idx] = { ...it, qty: v };
                            updateInp('items', next);
                          }}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lbl}>Capacity ({it.unit || 'TPH'})</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="numeric"
                          value={String(it.cap)}
                          onChangeText={v => {
                            const next = [...inp.items];
                            next[idx] = { ...it, cap: v };
                            updateInp('items', next);
                          }}
                        />
                      </View>
                    </View>
                  </V101Card>
                ))}
                <PrimaryButton
                  label="+ Add equipment"
                  variant="outline"
                  small
                  onPress={() => updateInp('items', [...inp.items, { eq: 'boiler', qty: 1, cap: '', unit: 'TPH' }])}
                />
                {inp.industry === 'asphalt' && inp.model === 'teaas' ? (
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLbl}>Plant moves between project sites (adds relocation clause)</Text>
                    <Switch value={inp.mobile} onValueChange={v => updateInp('mobile', v)} trackColor={{ true: Colors.primary }} />
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* STEP 2: Fuel */}
            {step === 2 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Fuel the plant runs on today *</Text>
                <View style={{ gap: 8, marginTop: 4 }}>
                  {FUELS.map(f => {
                    const on = inp.fuel === f.k;
                    return (
                      <Pressable
                        key={f.k}
                        style={[styles.choiceBox, on && styles.choiceBoxOn]}
                        onPress={() => updateInp('fuel', f.k)}
                      >
                        <Text style={[styles.choiceTitle, on && { color: Colors.primary }]}>{f.label}</Text>
                        <Text style={styles.choiceSub}>{f.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.lbl}>Operating hours / day *</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.hours)} onChangeText={v => updateInp('hours', v)} />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Daily use (L) *</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.dailyL)} onChangeText={v => updateInp('dailyL', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Monthly use (L) *</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.monthlyL)} onChangeText={v => updateInp('monthlyL', v)} />
                  </View>
                </View>
                <Pressable
                  style={{ marginTop: 6 }}
                  onPress={() => {
                    const d = safeNum(inp.dailyL);
                    if (d > 0) updateInp('monthlyL', String(Math.round(d * 30)));
                  }}
                >
                  <Text style={styles.linkTxt}>Fill monthly use with 30 days × daily</Text>
                </Pressable>

                <V101Card highlight style={{ marginTop: 12 }}>
                  <Text style={styles.derivedTxt}>
                    {derivedLph > 0
                      ? `${derivedLph.toFixed(0)} L/hr · ${(derivedLph * derivedFactor).toFixed(0)} kg LPG/hr draw`
                      : 'Enter fuel, hours, and daily use to see LPG draw'}
                  </Text>
                </V101Card>

                <Text style={styles.lbl}>Customer's own fuel price ₹/L (optional)</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.customerPrice || '')} onChangeText={v => updateInp('customerPrice', v)} placeholder="e.g. 58" />
              </View>
            ) : null}

            {/* STEP 3: Commercial */}
            {step === 3 ? (
              <View style={styles.form}>
                <Text style={styles.lbl}>Commercial model</Text>
                <View style={{ gap: 8, marginTop: 4 }}>
                  {[
                    { k: 'teaas' as const, title: 'Zero capex', sub: 'Clear Energy funds the system · 7-year LPG offtake' },
                    { k: 'epc' as const, title: 'Customer pays (EPC)', sub: 'Project price with payback' },
                  ].map(m => {
                    const on = inp.model === m.k;
                    return (
                      <Pressable key={m.k} style={[styles.choiceBox, on && styles.choiceBoxOn]} onPress={() => updateInp('model', m.k)}>
                        <Text style={[styles.choiceTitle, on && { color: Colors.primary }]}>{m.title}</Text>
                        <Text style={styles.choiceSub}>{m.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Installation days</Text>
                    <TextInput style={styles.input} keyboardType="numeric" value={String(inp.installDays)} onChangeText={v => updateInp('installDays', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>LPG discount ₹/kg</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={String(inp.discount)} onChangeText={v => updateInp('discount', v)} />
                  </View>
                </View>
                {inp.model === 'epc' ? (
                  <>
                    <Text style={styles.lbl}>Payment terms</Text>
                    <TextInput style={styles.input} value={inp.payTerms} onChangeText={v => updateInp('payTerms', v)} />
                  </>
                ) : null}
                <Text style={styles.lbl}>Site note for introduction</Text>
                <TextInput style={[styles.input, { minHeight: 72 }]} multiline value={inp.siteNote} onChangeText={v => updateInp('siteNote', v)} />
              </View>
            ) : null}

            {/* STEP 4: Gas bank & Cost */}
            {step === 4 ? (
              <View style={styles.form}>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Cylinders (425 kg)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder={String(kitSuggestion.cylinders)} value={String(inp.cylinders || '')} onChangeText={v => updateInp('cylinders', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Vaporisers (250 kg/hr)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder={String(kitSuggestion.vaporisers)} value={String(inp.vaporisers || '')} onChangeText={v => updateInp('vaporisers', v)} />
                  </View>
                </View>
                <Text style={styles.pSub}>
                  Suggested: {kitSuggestion.cylinders} cylinders · {kitSuggestion.vaporisers} vaporisers
                </Text>
                <Text style={styles.lbl}>Gas bank area</Text>
                <TextInput style={styles.input} value={inp.area} onChangeText={v => updateInp('area', v)} placeholder="25 m × 6 m" />

                <V101Card style={{ marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={styles.cardBold}>₹{(res.boq.total / 1e5).toFixed(2)} lakh</Text>
                      <Text style={styles.pSub}>{res.boq.rows.length} BOQ lines · incl. GST</Text>
                    </View>
                    <PrimaryButton small variant="outline" label={editBoq ? 'Done' : 'Edit list'} onPress={() => setEditBoq(v => !v)} />
                  </View>

                  {editBoq ? (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      {(inp.boq || defaultProposalBoq()).map((b, bi) => (
                        <View key={bi} style={styles.boqItem}>
                          <Text style={styles.boqName} numberOfLines={2}>{b.item}</Text>
                          <View style={styles.row2}>
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              value={b.qty}
                              onChangeText={v => {
                                const next = [...(inp.boq || defaultProposalBoq())];
                                next[bi] = { ...b, qty: v };
                                updateInp('boq', next);
                              }}
                            />
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              keyboardType="numeric"
                              value={String(b.amount)}
                              onChangeText={v => {
                                const next = [...(inp.boq || defaultProposalBoq())];
                                next[bi] = { ...b, amount: safeNum(v) };
                                updateInp('boq', next);
                              }}
                            />
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </V101Card>
              </View>
            ) : null}

            {/* STEP 5: Review & Send */}
            {step === 5 ? (
              <View style={styles.form}>
                {!res.ok ? (
                  <V101Card accentLeft={Colors.red}>
                    <Text style={styles.cardBold}>Missing required inputs</Text>
                    {res.errors.map((e, i) => <Text key={i} style={{ color: Colors.red, marginTop: 4 }}>• {e}</Text>)}
                  </V101Card>
                ) : (
                  <>
                    <View style={styles.kpiRow2}>
                      <V101Card highlight style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>₹{(res.tableA.avg / 1e5).toFixed(2)} L</Text>
                        <Text style={styles.kpiSub}>saved / mo ({res.tableA.n}-mo avg)</Text>
                      </V101Card>
                      <V101Card highlight style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>₹{(res.tableA.annual / 1e7).toFixed(2)} Cr</Text>
                        <Text style={styles.kpiSub}>saved / year</Text>
                      </V101Card>
                    </View>
                    <View style={styles.kpiRow2}>
                      <V101Card style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>{inr(res.emissions.co2YearT)} t</Text>
                        <Text style={styles.kpiSub}>CO₂ avoided / year</Text>
                      </V101Card>
                      <V101Card style={{ flex: 1, marginBottom: 0 }}>
                        <Text style={styles.kpiNum}>₹{(res.boq.total / 1e5).toFixed(2)} L</Text>
                        <Text style={styles.kpiSub}>{res.epc ? `EPC · ${res.payback?.toFixed(1) || '—'} mo payback` : 'Funded by Clear Energy'}</Text>
                      </V101Card>
                    </View>

                    {/* 19-Month Bar Chart SVG */}
                    <V101Card>
                      <Text style={styles.cardBold}>Monthly saving trend ({res.tableA.start} → {res.tableA.end})</Text>
                      <View style={{ height: 94, marginTop: 8 }}>
                        <Svg viewBox="0 0 320 84" width="100%" height="100%">
                          <Line x1="0" x2="320" y1="68" y2="68" stroke={Colors.borderWarm} strokeWidth="1" />
                          {(() => {
                            const rows = [...res.tableA.rows].reverse();
                            const max = Math.max(...rows.map(r => Math.abs(r.saveMonth)), 1);
                            const bw = 320 / Math.max(rows.length, 1);
                            return rows.map((r, idx) => {
                              const h = Math.max(3, (Math.abs(r.saveMonth) / max) * 58);
                              const y = r.saveMonth >= 0 ? 68 - h : 68;
                              return (
                                <Rect
                                  key={r.month}
                                  x={idx * bw + 1.5}
                                  y={y}
                                  width={Math.max(2, bw - 3)}
                                  height={h}
                                  rx="1.5"
                                  fill={r.saveMonth >= 0 ? Colors.primary : Colors.terracotta}
                                />
                              );
                            });
                          })()}
                          <SvgText x="0" y="81" fontSize="9" fill={Colors.textMuted}>{res.tableA.start}</SvgText>
                          <SvgText x="320" y="81" fontSize="9" fill={Colors.textMuted} textAnchor="end">{res.tableA.end}</SvgText>
                        </Svg>
                      </View>
                    </V101Card>

                    <V101Card>
                      <ProposalBrand logo={inp.customerLogo} />
                      <KvRow label="Customer" value={inp.company} />
                      <KvRow label="Kind attention" value={inp.attention || '—'} />
                      <KvRow label="Fuel use" value={`${inr(safeNum(inp.dailyL))} L/day · ${inp.hours} h`} />
                      <KvRow label="Gas bank" value={`${res.cylinders} cylinders · ${res.vaporisers} vaporisers`} last />
                    </V101Card>

                    <View style={styles.row2}>
                      <PrimaryButton
                        variant="outline"
                        label="Export PDF"
                        onPress={() => Alert.alert('PDF generated', `${inp.shortName || 'Proposal'}-LPG-Conversion.pdf ready to share.`)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        variant="outline"
                        label="Word & Excel"
                        onPress={() => Alert.alert('Package ready', 'DOCX + XLSX BOQ + PDF bundled for customer share.')}
                        style={{ flex: 1 }}
                      />
                    </View>
                    <SitePhotos />

                  </>
                )}
              </View>
            ) : null}
          </ScrollView>

            <View style={styles.liveLine}>
              <Text style={styles.liveLabel}>
                {res.ok ? `Saving a month · ${res.tableA.n}-month avg` : res.errors[0]}
              </Text>
              {res.ok ? (
                <Text style={[styles.liveVal, res.tableA.avg < 0 && { color: Colors.red }]}>
                  ₹{(res.tableA.avg / 1e5).toFixed(2)} lakh
                </Text>
              ) : null}
            </View>
          <View style={styles.footer}>
            <PrimaryButton
              label={step === 0 ? 'Close' : 'Back'}
              variant="outline"
              onPress={() => (step === 0 ? router.back() : setStep(s => s - 1))}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={step === 5 ? 'Save proposal' : `Next · ${STEPS[step + 1].short}`}
              onPress={() => (step === 5 ? handleSaveProposal() : setStep(s => s + 1))}
              style={{ flex: 1.5 }}
            />
          </View>
        </>
      )}

      {/* Proposal Options Sheet */}
      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Proposal menu</Text>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('saved'); }}>
            <Text style={styles.mRowTxt}>Saved proposals ({savedProposals.length})</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); setView('prices'); }}>
            <Text style={styles.mRowTxt}>HPCL monthly prices ({proposalPrices.length} months)</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => {
            setMenuOpen(false);
            setInp(previous => ({
              ...previous, company:'', shortName:'', address:'', attention:'', customerLogo:null,
              ref:'', date:new Date().toLocaleDateString('sv-SE'), dailyL:'', monthlyL:'',
              hours:'', fuel:'', customerPrice:'', siteNote:'', items:[], boq:defaultProposalBoq(45),
            }));
            setView('form');
            setStep(0);
          }}>
            <Text style={styles.mRowTxt}>Start blank</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMenuOpen(false); loadKnrExample(); }}>
            <Text style={styles.mRowTxt}>Load example · KNR Constructions (LDO)</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => setMenuOpen(false)}>
            <Text style={styles.mRowTxt}>Close menu</Text>
          </Pressable>
        </View>
      </Modal>

      <PickerSheet
        visible={indSheet}
        title="Industry (plant type)"
        options={Object.entries(PROPOSAL_INDUSTRIES).map(([k, v]) => ({ value: k, label: v.label }))}
        selected={inp.industry}
        onSelect={v => updateInp('industry', v)}
        onClose={() => setIndSheet(false)}
      />

      <PickerSheet
        visible={eqSheetIdx !== null}
        title="Equipment being converted"
        options={Object.entries(PROPOSAL_EQUIPMENT).map(([k, v]) => ({ value: k, label: v.label, group: v.g }))}
        selected={eqSheetIdx !== null ? inp.items[eqSheetIdx]?.eq || '' : ''}
        onSelect={v => {
          if (eqSheetIdx === null) return;
          const next = [...inp.items];
          next[eqSheetIdx] = { ...next[eqSheetIdx], eq: v, unit: PROPOSAL_EQUIPMENT[v]?.unit || 'TPH' };
          updateInp('items', next);
        }}
        onClose={() => setEqSheetIdx(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.creamWarm },
  progWrap: { backgroundColor: Colors.creamWarm, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderWarm },
  progBarRow: { flexDirection: 'row', gap: 5 },
  progSeg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: Colors.borderWarm },
  progDone: { backgroundColor: Colors.primary },
  progCur: { backgroundColor: Colors.goldPb },
  liveLine: { backgroundColor:'#FFF', borderTopColor:Colors.borderWarm,borderTopWidth:1, paddingHorizontal:14,paddingTop:10,flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  liveLabel: { flex:1, fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  liveVal: { fontFamily: FontFamily.serifSemibold, fontSize: 21, color: Colors.primary },
  content: { padding: 14, paddingBottom: 32 },
  form: { marginTop: 12, gap: 4 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 13, textTransform: 'uppercase', color: Colors.primary, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.borderWarm, borderRadius: Radius.md, paddingHorizontal: 11, minHeight:46,paddingVertical:10, fontFamily: FontFamily.medium, fontSize:16, color:Colors.textInk },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.borderWarm, borderRadius: Radius.md, padding: 11 },
  selectTxt: { fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: '#FFF', padding: 12, borderRadius: Radius.md },
  switchLbl: { flex: 1, fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.text },
  choiceBox: { backgroundColor: '#FFF', borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.borderWarm, padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  choiceBoxOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  choiceTitle: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  choiceSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, maxWidth: '58%', textAlign: 'right' },
  linkTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary },
  derivedTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.primary },
  cardBold: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  pNote: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted, marginBottom: 10 },
  pSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  savingLine: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.primary, marginTop: 5 },
  hpclHdr: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  priceGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  priceCell: { fontFamily: FontFamily.monoMedium, fontSize: 11.5, color: Colors.textInk },
  boqItem: { paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  boqName: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, marginBottom: 4 },
  kpiRow2: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  kpiNum: { fontFamily: FontFamily.serifBold, fontSize: 22, color: Colors.primary },
  kpiSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  mono: { fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.textMuted },
  footer: { flexDirection: 'row', gap: 10, padding: 12, backgroundColor: '#FFF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderWarm },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 6 },
  mRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  mRowTxt: { fontFamily: FontFamily.semibold, fontSize: 14.5, color: Colors.text },
});
