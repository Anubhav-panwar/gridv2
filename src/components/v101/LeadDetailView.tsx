import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../auth/store';
import { canManageTeam } from '../../auth/roles';
import {
  Colors,
  FontFamily,
  Radius,
  formatDM,
  formatLakhCrore,
  inr,
} from '../theme';
import { V101Header } from './V101Header';
import {
  BreadcrumbBar,
  CommunicationBar,
  FilterChip,
  FoldableCard,
  KpiTile,
  KvRow,
  PrimaryButton,
  SerifDisplay,
  TagPill,
  V101Card,
  openExternalEmail,
  openExternalPhone,
  openExternalWhatsApp,
  toneForBand,
  toneForStage,
} from './V101UI';
import { PickerSheet, ReminderComposerSheet } from './V101Sheets';
import { V101CommentSection } from './V101CommentSection';
import { SiteCheckinMapCanvas } from './V101MapCanvas';
import { calcIndustrialEstimate, calcRetailLead, calcTeaasLead, cadenceDays } from '../../v101/calcs';
import { personForRole, useV101Store, V101_OPTIONS, V101_PEOPLE, V101_TODAY } from '../../v101/store';
import type { LeadStage } from '../../v101/types';

const STAGES: LeadStage[] = [
  'New',
  'Contacted',
  'Qualified',
  'Site Survey',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'On Hold',
  'Lost',
];

export function LeadDetailView({ id }: { id?: string }) {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const {
    leads,
    visits,
    activeVisit,
    updateLeadStage,
    updateLeadOwner,
    addLeadComment,
    addLeadReminder,
    toggleCommentReaction,
    createTask,
    trashLead,
    startFieldVisit,
    completeFieldVisit,
  } = useV101Store();

  const selectedLead = leads.find(l => l.id === id);

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [ownerSheetOpen, setOwnerSheetOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const estimate = (share = false) => router.push({ pathname: '/(app)/leads/estimate', params: { id: id ?? "", share: share ? '1' : '0' } });
  const [activityOpen, setActivityOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);

  // Activity form
  const [actChannel, setActChannel] = useState<'Call' | 'Meeting' | 'Email' | 'Visit'>('Call');
  const [actNote, setActNote] = useState('');

  // Site visit simulation & checkout form
  const [simMode, setSimMode] = useState<'onsite' | 'away' | 'blocked'>('onsite');
  const [awayReason, setAwayReason] = useState('');
  const [awayReasonSheet, setAwayReasonSheet] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [visitOutcome, setVisitOutcome] = useState('Technical agreement');
  const [visitNextStep, setVisitNextStep] = useState('Send formal proposal');
  const [visitMet, setVisitMet] = useState<'Met' | 'Partly' | 'Not met'>('Met');
  const [visitNotes, setVisitNotes] = useState('');
  const [outcomeSheet, setOutcomeSheet] = useState(false);
  const [nextStepSheet, setNextStepSheet] = useState(false);

  const isCheckedInHere = activeVisit?.leadId === selectedLead?.id;

  useEffect(() => {
    if (!isCheckedInHere) return;
    const t = setInterval(() => setElapsedSec(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [isCheckedInHere]);

  if (!selectedLead) {
    return (
      <View style={styles.root}>
        <V101Header title="Lead" showBack />
        <Text style={{ padding: 20 }}>Lead not found.</Text>
      </View>
    );
  }

  const lead = selectedLead;
  const indEst = calcIndustrialEstimate({
    fuel: lead.fuel,
    dailyUse: lead.kgN ? Math.round(lead.kgN / 18) : 5000,
    hours: 10,
    desig: lead.desig,
    contact: lead.contact,
    email: lead.email,
    stage: lead.st,
  });

  const retCalc = lead.seg === 'retail' && lead.lines ? calcRetailLead(lead.lines) : null;
  const teaCalc =
    lead.seg === 'teaas' && lead.teq
      ? calcTeaasLead({ teq: lead.teq, cur: lead.cur, tariff: lead.tariff, desig: lead.desig, contact: lead.contact, email: lead.email, st: lead.st })
      : null;

  const isHigh = lead.band === 'High';
  const heroBg = isHigh ? '#F9E4DC' : '#F6EFE1';
  const leadVisits = visits.filter(v => v.lead === lead.id || v.n === lead.n);

  function handleCheckInClick() {
    if (simMode === 'away' && !awayReason) {
      Alert.alert('Reason required', 'You are 2.4 km from the site. Pick a reason for checking in away from the site.');
      return;
    }
    startFieldVisit(lead.id, simMode === 'blocked' ? 'manual' : simMode, awayReason);
    setElapsedSec(1);
  }

  function handleCheckOutVisit() {
    const fuDays = /lost|not interested/i.test(visitNextStep) ? 0 : cadenceDays(lead.st);
    completeFieldVisit(
      { outcome: visitOutcome, nextStep: visitNextStep, met: visitMet, notes: visitNotes, fuDays },
      me.n,
    );
    setVisitNotes('');
    setVisitModalOpen(false);
    Alert.alert('Visit saved', `Visit logged on timeline${fuDays ? ` · follow-up updated (+${fuDays}d)` : ''}.`);
  }

  function handleLogActivity() {
    if (!actNote.trim()) {
      Alert.alert('Note required', 'Add what happened in this call/meeting.');
      return;
    }
    addLeadComment(lead.id, me.n, `${actChannel}: ${actNote.trim()}`);
    setActNote('');
    setActivityOpen(false);
  }

  function confirmTrash() {
    Alert.alert('Move lead to Trash', `Move ${lead.n} (${lead.id}) to Trash? Recoverable for 30 days.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Trash',
        style: 'destructive',
        onPress: () => {
          trashLead(lead.id, me.n);
          router.replace('/(app)/leads');
        },
      },
    ]);
  }

  const fmtTimer = (s: number) =>
    `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <View style={styles.root}>
      <V101Header
        title={lead.id}
        showBack
        showBell={false}
        showMore
        onMore={() => setMoreMenuOpen(true)}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Hero Block */}
        <View style={[styles.hero, { backgroundColor: heroBg }]}>
          <BreadcrumbBar parts={['Leads', lead.id, lead.n]} />
          <Text style={[styles.eyebrow, isHigh && { color: Colors.terracotta }]}>
            {lead.plant} · {lead.city}, {lead.state}
          </Text>
          <SerifDisplay prefix={lead.n} size={25} />
          <View style={styles.badgeRow}>
            <TagPill label={`${lead.band} ${lead.score}`} tone={toneForBand(lead.band)} />
            <TagPill label={lead.st} tone={toneForStage(lead.st)} />
            {lead.fu ? (
              <TagPill
                label={lead.fu < V101_TODAY ? `Overdue ${formatDM(lead.fu)}` : `Next ${formatDM(lead.fu)}`}
                tone={lead.fu < V101_TODAY ? 'ter' : 'grn'}
              />
            ) : null}
          </View>
        </View>

        {/* Comm + Check-in strip */}
        <CommunicationBar
          phone={lead.phone}
          email={lead.email}
          fourthLabel={isCheckedInHere ? 'Check out' : 'Check in'}
          fourthIcon="map-pin"
          onCall={() => openExternalPhone(lead.phone)}
          onWhatsApp={() =>
            openExternalWhatsApp(
              lead.phone,
              `Namaste ${lead.contact || ''}, sharing Clear Energy LPG savings summary for ${lead.n}.`,
            )
          }
          onThird={() => openExternalEmail(lead.email || 'contact@customer.in', `LPG Conversion Proposal · ${lead.n}`)}
          onFourth={() => setVisitModalOpen(true)}
        />

        {/* Highlight Estimate Banner */}
        <Pressable style={styles.estBanner} onPress={() => estimate()}>
          <Text style={styles.estMain}>
            {lead.savN > 0
              ? `${formatLakhCrore(lead.savN)} / month`
              : retCalc
              ? `${formatLakhCrore(retCalc.dealYr)} / year`
              : 'Estimate ready'}
          </Text>
          <Text style={styles.estSub}>
            {lead.seg === 'ind'
              ? `estimated customer saving · ${lead.kgN ? `${inr(Math.round(lead.kgN / 1000))} t LPG/mo` : 'industrial LPG'}`
              : lead.seg === 'retail'
              ? `${retCalc?.cyl || 0} cylinders/mo · Commercial LPG`
              : 'TEaaS / SAAS thermal utility'}
          </Text>
          <Text style={{fontFamily: FontFamily.bold, color: Colors.primary, marginTop:6}}>Estimate &amp; score detail ›</Text>
        </Pressable>

        {/* Quick 2x2 KPIs */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <KpiTile label="Owner" value={lead.owner || 'Unassigned'} sub="Tap to change" tone="default" onPress={isMgr ? () => setOwnerSheetOpen(true) : undefined} />
            <KpiTile label="Stage" value={lead.st} sub="Tap to update" tone="blue" onPress={() => setStageModalOpen(true)} />
          </View>
        </View>

        {/* Primary Action Strip */}
        <View style={styles.actionGrid}>
          <PrimaryButton label="Update stage" icon="flag" small variant="outline" onPress={() => setStageModalOpen(true)} style={{ flex: 1 }} />
          <PrimaryButton label="Log activity" icon="plus-circle" small variant="outline" onPress={() => setActivityOpen(true)} style={{ flex: 1 }} />
        </View>
        <View style={[styles.actionGrid, { marginTop: 6 }]}>
          <PrimaryButton
            label="Generate proposal"
            icon="file-text"
            small
            onPress={() => router.push({ pathname: '/(app)/proposal', params: { leadId: lead.id } } as never)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label="Create task"
            icon="check-square"
            small
            variant="outline"
            onPress={() => {
              const t = createTask({ t: `${lead.n} – Follow up`, lead: lead.n, a: lead.owner || me.n, p: lead.band === 'High' ? 'High' : 'Medium' }, me.n);
              Alert.alert('Task created', `${t.id} assigned to ${t.a}.`);
            }}
            style={{ flex: 1 }}
          />
        </View>

        {/* Contact & Site */}
        <FoldableCard title="Contact & site" style={{ marginTop: 12 }}>
          <KvRow label="Contact" value={`${lead.contact}${lead.desig ? ` · ${lead.desig}` : ''}`} />
          <KvRow label="Mobile" value={lead.phone || '+91 98XXX XXXXX'} mono />
          <KvRow label="Email" value={lead.email || '—'} />
          <KvRow label="Location" value={`${lead.city}, ${lead.state}`} />
          <KvRow label="Source" value={lead.src || 'Field visit'} last />
        </FoldableCard>

        {/* Plant & Fuel */}
        <FoldableCard title="Plant, equipment & current fuel">
          <KvRow label="Industry" value={lead.plant} />
          <KvRow label="Equipment" value={lead.equip} />
          <KvRow label="Fuel today" value={lead.fuel} />
          {lead.kgN > 0 ? <KvRow label="LPG equivalent" value={`${inr(lead.kgN)} kg/month`} mono /> : null}
          {lead.note ? <KvRow label="Site note" value={lead.note} last /> : <KvRow label="Last updated" value={formatDM(lead.lu)} last />}
        </FoldableCard>

        {/* Score Breakdown (100 pts) */}
        <FoldableCard title="Score breakdown" rightMeta={`${lead.score} / 100 · ${lead.band}`}>
          {(teaCalc ? teaCalc.parts : indEst.parts).map(([label, pts, max], idx, arr) => (
            <View key={label} style={[styles.scoreRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
              <Text style={styles.scoreLbl}>{label}</Text>
              <View style={styles.scoreBarTrack}>
                <View style={[styles.scoreBarFill, { width: `${Math.round((pts / max) * 100)}%` }]} />
              </View>
              <Text style={styles.scoreVal}>{pts}/{max}</Text>
            </View>
          ))}
        </FoldableCard>

        {/* Retail or TEaaS Breakdown */}
        {lead.seg === 'retail' && lead.lines ? (
          <FoldableCard title="Cylinder lines" rightMeta={`${retCalc?.cyl || 0} cyl/mo`}>
            {lead.lines.map((ln, idx) => (
              <KvRow
                key={idx}
                label={`${ln.brand} · ${ln.type}`}
                value={`${ln.qty}/mo @ ₹${inr(Number(ln.our || ln.cur || 1690))}`}
                last={idx === lead.lines!.length - 1}
              />
            ))}
          </FoldableCard>
        ) : null}

        {lead.seg === 'teaas' && lead.teq ? (
          <FoldableCard title="TEaaS boilers & heaters" rightMeta={`${lead.tenure || 10} yrs`}>
            {lead.teq.map((eq, idx) => (
              <KvRow
                key={idx}
                label={eq.t}
                value={eq.steam ? `${eq.steam} kg/hr · ${eq.hrs || 16}h/day` : `${inr(eq.kcal)} kcal/hr`}
                last={idx === lead.teq!.length - 1}
              />
            ))}
          </FoldableCard>
        ) : null}

        {/* Site Visits Log */}
        <FoldableCard title="Visit log & timeline" rightMeta={`${leadVisits.length} visits`}>
          {leadVisits.length === 0 ? (
            <Text style={styles.emptyTxt}>No visits logged yet. Tap Check in to record a visit.</Text>
          ) : (
            leadVisits.map((v, i) => (
              <View key={i} style={styles.visitRow}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.visitWho}>{v.who} · {v.area || lead.city}</Text>
                  <TagPill label={v.mode === 'away' ? 'Away' : 'On site'} tone={v.mode === 'away' ? 'ter' : 'grn'} />
                </View>
                <Text style={styles.visitSub}>{v.a} → {v.b || 'on site'}{v.outcome ? ` · ${v.outcome}` : ''}</Text>
                {v.nextStep ? <Text style={styles.visitNext}>Next: {v.nextStep}</Text> : null}
              </View>
            ))
          )}
        </FoldableCard>

        {/* Reminders */}
        <V101Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.cardTitle}>Reminders ({lead.rm.length})</Text>
            {isMgr ? (
              <Pressable onPress={() => setRemindOpen(true)}>
                <Text style={styles.linkTxt}>+ Send reminder</Text>
              </Pressable>
            ) : null}
          </View>
          {lead.rm.length === 0 ? (
            <Text style={styles.emptyTxt}>No reminders sent for this lead yet.</Text>
          ) : (
            lead.rm.map((r, i) => (
              <View key={i} style={{ paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }}>
                <Text style={{ fontFamily: FontFamily.semibold, fontSize: 12.5 }}>{r.by} → {r.to.join(', ')} ({r.ch.join(', ')})</Text>
                <Text style={{ fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted }}>{r.msg}</Text>
              </View>
            ))
          )}
        </V101Card>

        {/* Comments & Activity Thread */}
        <V101CommentSection
          comments={lead.cm}
          currentUser={me.n}
          canInternal={isMgr}
          onAddComment={(txt, opts) => addLeadComment(lead.id, me.n, txt, opts)}
          onToggleReaction={(cid, emoji) => toggleCommentReaction('lead', lead.id, cid, emoji, me.n)}
        />
      </ScrollView>

      {/* Update Stage Modal */}
      <Modal visible={stageModalOpen} transparent animationType="slide" onRequestClose={() => setStageModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setStageModalOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Update stage · {lead.n}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 10 }}>
            {STAGES.map(st => (
              <FilterChip
                key={st}
                label={st}
                active={lead.st === st}
                onPress={() => {
                  updateLeadStage(lead.id, st, me.n);
                  setStageModalOpen(false);
                }}
              />
            ))}
          </View>
        </View>
      </Modal>

      {/* Log Activity Modal */}
      <Modal visible={activityOpen} transparent animationType="slide" onRequestClose={() => setActivityOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setActivityOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Log activity</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginVertical: 10 }}>
            {(['Call', 'Meeting', 'Email', 'Visit'] as const).map(c => (
              <FilterChip key={c} label={c} active={actChannel === c} onPress={() => setActChannel(c)} />
            ))}
          </View>
          <TextInput
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
            multiline
            value={actNote}
            onChangeText={setActNote}
            placeholder="What was discussed and agreed?"
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Cancel" variant="outline" onPress={() => setActivityOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label="Save" onPress={handleLogActivity} style={{ flex: 1 }} />
          </View>
        </View>
      </Modal>

      {/* Live Site Visit Modal */}
      <Modal visible={visitModalOpen} transparent animationType="slide" onRequestClose={() => setVisitModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setVisitModalOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '90%' }]} keyboardShouldPersistTaps="handled">
          <View style={styles.grabber} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={styles.sheetTitle}>Site visit · {lead.id}</Text>
            <Pressable onPress={() => setVisitModalOpen(false)}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          {!isCheckedInHere ? (
            <>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                <FilterChip label="On site (38 m)" active={simMode === 'onsite'} onPress={() => setSimMode('onsite')} />
                <FilterChip label="Away (2.4 km)" active={simMode === 'away'} onPress={() => setSimMode('away')} />
                <FilterChip label="No GPS" active={simMode === 'blocked'} onPress={() => setSimMode('blocked')} />
              </View>

              <SiteCheckinMapCanvas mode={simMode} height={150} />

              <V101Card>
                <KvRow
                  label="Coordinates"
                  value={simMode === 'onsite' ? '17.0575, 79.2688' : simMode === 'away' ? '17.0361, 79.2559' : '—'}
                  mono
                />
                <KvRow
                  label="From site pin"
                  value={simMode === 'onsite' ? '38 m · on site' : simMode === 'away' ? '2.4 km · outside 200 m radius' : 'Manual map pin'}
                  valueColor={simMode === 'onsite' ? Colors.primary : Colors.red}
                />
                <KvRow label="Accuracy" value={simMode === 'blocked' ? '—' : '±12 m (GPS + network)'} last />
              </V101Card>

              {simMode === 'away' ? (
                <View style={{ marginBottom: 12 }}>
                  <Text style={styles.fldLbl}>Reason for checking in away from the site *</Text>
                  <Pressable style={styles.selectBox} onPress={() => setAwayReasonSheet(true)}>
                    <Text style={styles.selectTxt}>{awayReason || 'Pick a reason…'}</Text>
                    <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                  </Pressable>
                </View>
              ) : null}

              <PrimaryButton label={simMode === 'away' ? 'Check in with reason' : 'Check in'} icon="map-pin" onPress={handleCheckInClick} />
            </>
          ) : (
            <>
              <View style={styles.timerBox}>
                <Text style={styles.timerLive}>● On site · {activeVisit?.mode}</Text>
                <Text style={styles.timerClock}>{fmtTimer(elapsedSec)}</Text>
              </View>

              <Text style={styles.fldLbl}>Who did you meet?</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                {(['Met', 'Partly', 'Not met'] as const).map(m => (
                  <FilterChip key={m} label={m === 'Met' ? 'Decision maker' : m} active={visitMet === m} onPress={() => setVisitMet(m)} />
                ))}
              </View>

              <Text style={styles.fldLbl}>Outcome *</Text>
              <Pressable style={styles.selectBox} onPress={() => setOutcomeSheet(true)}>
                <Text style={styles.selectTxt}>{visitOutcome}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.fldLbl}>Next step *</Text>
              <Pressable style={styles.selectBox} onPress={() => setNextStepSheet(true)}>
                <Text style={styles.selectTxt}>{visitNextStep}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.fldLbl}>Visit notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                multiline
                value={visitNotes}
                onChangeText={setVisitNotes}
                placeholder="What happened at site, burner specs, photos taken…"
              />

              <View style={{ marginTop: 14, marginBottom: 20 }}>
                <PrimaryButton label="Check out & save visit" icon="check" onPress={handleCheckOutVisit} />
              </View>
            </>
          )}
        </ScrollView>
      </Modal>

      {/* Three-dot action sheet */}
      <Modal visible={moreMenuOpen} transparent animationType="slide" onRequestClose={() => setMoreMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMoreMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>{lead.n}</Text>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMoreMenuOpen(false);
              router.push({ pathname: '/(app)/leads/industrial/edit/[id]', params: { id: lead.id } } as never);
            }}
          >
            <Text style={styles.mRowTxt}>Edit lead</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMoreMenuOpen(false); estimate(true); }}>
            <Text style={styles.mRowTxt}>Share estimate</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setMoreMenuOpen(false); router.push({ pathname: '/(app)/proposal', params: { leadId: lead.id } } as never); }}>
            <Text style={styles.mRowTxt}>Open in Proposal Builder</Text>
          </Pressable>
          {isMgr ? (
            <Pressable style={styles.mRow} onPress={() => { setMoreMenuOpen(false); confirmTrash(); }}>
              <Text style={[styles.mRowTxt, { color: Colors.red }]}>Move to Trash</Text>
            </Pressable>
          ) : null}
        </View>
      </Modal>

      <PickerSheet
        visible={ownerSheetOpen}
        title="Reassign owner"
        options={V101_PEOPLE.slice(2, 10).map(p => ({ value: p.n, label: `${p.n} (${p.r})` }))}
        selected={lead.owner}
        onSelect={v => updateLeadOwner(lead.id, v, me.n)}
        onClose={() => setOwnerSheetOpen(false)}
      />

      <PickerSheet
        visible={awayReasonSheet}
        title="Reason for away check-in"
        options={V101_OPTIONS.lists.reason.map(r => ({ value: r.t, label: r.t }))}
        selected={awayReason}
        onSelect={setAwayReason}
        onClose={() => setAwayReasonSheet(false)}
      />

      <PickerSheet
        visible={outcomeSheet}
        title="Visit outcome"
        options={V101_OPTIONS.lists.outcome.map(r => ({ value: r.t, label: r.t }))}
        selected={visitOutcome}
        onSelect={setVisitOutcome}
        onClose={() => setOutcomeSheet(false)}
      />

      <PickerSheet
        visible={nextStepSheet}
        title="Next step"
        options={V101_OPTIONS.lists.nextStep.map(r => ({ value: r.t, label: r.t }))}
        selected={visitNextStep}
        onSelect={setVisitNextStep}
        onClose={() => setNextStepSheet(false)}
      />

      <ReminderComposerSheet
        visible={remindOpen}
        subjectLabel={lead.n}
        defaultTo={lead.owner ? [lead.owner] : ['Sneha Verma']}
        defaultMsg={`Follow up with ${lead.n} (${lead.st}) — ${lead.contact}.`}
        onClose={() => setRemindOpen(false)}
        onSend={rem => addLeadReminder(lead.id, { ...rem, by: me.n })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 42 },
  hero: { borderRadius: Radius.lg, padding: 14, marginBottom: 8 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.6, color: Colors.primary, textTransform: 'uppercase', marginBottom: 3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  estBanner: { backgroundColor: Colors.primarySoft, borderRadius: Radius.lg, padding: 12, marginBottom: 10 },
  estMain: { fontFamily: FontFamily.serifBold, fontSize: 22, color: Colors.primary },
  estSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  kpiGrid: { marginBottom: 10 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  actionGrid: { flexDirection: 'row', gap: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  scoreLbl: { width: 100, fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text },
  scoreBarTrack: { flex: 1, height: 8, backgroundColor: Colors.cream, borderRadius: 4, overflow: 'hidden' },
  scoreBarFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 4 },
  scoreVal: { width: 42, textAlign: 'right', fontFamily: FontFamily.monoMedium, fontSize: 11.5, color: Colors.text },
  visitRow: { paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  visitWho: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  visitSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  visitNext: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.primary, marginTop: 2 },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  linkTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary },
  emptyTxt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 6 },
  fldLbl: { fontFamily: FontFamily.bold, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, color: Colors.textMuted, marginTop: 10, marginBottom: 5 },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  timerBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: Colors.primarySoft, borderRadius: Radius.md, padding: 12, marginBottom: 8 },
  timerLive: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
  timerClock: { fontFamily: FontFamily.monoMedium, fontSize: 16, color: Colors.primary },
  mRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  mRowTxt: { fontFamily: FontFamily.semibold, fontSize: 14.5, color: Colors.text },
});
