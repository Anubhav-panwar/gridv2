/**
 * V101 Leaves, Appeals & Comp-Off Screen (`app/(app)/leaves.tsx`).
 * Mirrors V101 `SCR.leaves`, `SCR.leave`, `SCR.appeal`, `SCR.leavenew`, `SCR.comp`:
 * - Balances grid (Casual, Sick, Earned, WFH, Comp-off)
 * - Apply Leave modal & Request Comp-off modal
 * - Leave Detail modal with Approval Journey timeline & Rich Comments (`V101CommentSection`)
 * - Member one-time Appeal Rejected Leave sheet
 * - Manager/Admin Approve / Reject / Re-approve / Keep Rejected controls
 */

import React, { useMemo, useState } from 'react';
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
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatDM } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { V101CommentSection } from '../../src/components/v101/V101CommentSection';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  KvRow,
  PrimaryButton,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  toneForStage,
} from '../../src/components/v101/V101UI';
import {
  LEAVE_LIMITS,
  addDaysISO,
  personForRole,
  useV101Store,
} from '../../src/v101/store';
import type { V101Leave } from '../../src/v101/types';

type LeaveFilter = 'All' | 'Pending' | 'Appealed' | 'Rejected' | 'Approved' | 'Re-approved';
const LEAVE_TYPES: Array<V101Leave['ty']> = ['Casual', 'Sick', 'Earned', 'WFH'];

const JOURNEY_META: Record<string, { label: string; color: string }> = {
  applied: { label: 'Applied', color: Colors.blue },
  approved: { label: 'Approved', color: Colors.primary },
  rejected: { label: 'Rejected', color: Colors.red },
  appeal: { label: 'Appeal submitted', color: Colors.violet },
  reapproved: { label: 'Re-approved after appeal', color: Colors.primary },
  kept: { label: 'Appeal reviewed · kept rejected', color: Colors.red },
};

export default function LeavesScreen() {
  const user = useAuthStore(s => s.user);
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const me = personForRole(user?.role.key);

  const {
    today,
    leaves,
    compOffs,
    applyLeave,
    decideLeave,
    appealLeave,
    requestCompOff,
    decideCompOff,
    addLeaveComment,
    toggleCommentReaction,
  } = useV101Store();

  const [sectionTab, setSectionTab] = useState<'leaves' | 'comp'>('leaves');
  const [statusFilter, setStatusFilter] = useState<LeaveFilter>('All');
  const [openLeaveId, setOpenLeaveId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [showCompModal, setShowCompModal] = useState(false);

  // Decision & Appeal notes
  const [decisionNote, setDecisionNote] = useState('');
  const [appealMsg, setAppealMsg] = useState('');
  const [appealFile, setAppealFile] = useState<string | undefined>(undefined);

  // Apply leave form
  const [nlType, setNlType] = useState<V101Leave['ty']>('Casual');
  const [nlFrom, setNlFrom] = useState(addDaysISO(today, 4));
  const [nlTo, setNlTo] = useState(addDaysISO(today, 4));
  const [nlDays, setNlDays] = useState('1');
  const [nlWhy, setNlWhy] = useState('');

  // Comp-off form
  const [coDate, setCoDate] = useState('2026-11-29');
  const [coHrs, setCoHrs] = useState('8');
  const [coWhy, setCoWhy] = useState('');

  const openLeave = useMemo(
    () => leaves.find(l => l.id === openLeaveId) || null,
    [leaves, openLeaveId],
  );

  const myBalances = useMemo(() => {
    const used = (ty: V101Leave['ty']) =>
      leaves
        .filter(l => l.who === me.n && l.ty === ty && (l.st === 'Approved' || l.st === 'Re-approved'))
        .reduce((s, l) => s + l.days, 0);
    return [
      { ty: 'Casual', left: Math.max(0, LEAVE_LIMITS.Casual - used('Casual')) },
      { ty: 'Sick', left: Math.max(0, LEAVE_LIMITS.Sick - used('Sick')) },
      { ty: 'Earned', left: Math.max(0, LEAVE_LIMITS.Earned - used('Earned')) },
      { ty: 'WFH', left: Math.max(0, LEAVE_LIMITS.WFH - used('WFH')) },
    ];
  }, [leaves, me.n]);

  const appealedCount = useMemo(
    () => leaves.filter(l => l.st === 'Appealed').length,
    [leaves],
  );

  const visibleLeaves = useMemo(() => {
    const base = isManager ? leaves : leaves.filter(l => l.who === me.n);
    return statusFilter === 'All' ? base : base.filter(l => l.st === statusFilter);
  }, [isManager, leaves, me.n, statusFilter]);

  const handleApplyLeave = () => {
    const days = Math.max(1, parseInt(nlDays, 10) || 1);
    if (!nlWhy.trim()) {
      Alert.alert('Reason needed', 'Please write a short reason for your approver.');
      return;
    }
    const created = applyLeave({
      who: me.n,
      ty: nlType,
      a: nlFrom,
      b: nlTo,
      days,
      why: nlWhy.trim(),
    });
    setShowNewModal(false);
    setNlWhy('');
    setOpenLeaveId(created.id);
    Alert.alert('Submitted', `Leave ${created.id} sent to ${created.ap} for approval.`);
  };

  const handleSubmitAppeal = () => {
    if (!openLeave || !appealMsg.trim()) {
      Alert.alert('Appeal reason needed', 'Explain why the request should be reconsidered.');
      return;
    }
    appealLeave(openLeave.id, me.n, appealMsg.trim(), appealFile);
    setShowAppealModal(false);
    setAppealMsg('');
    setAppealFile(undefined);
    Alert.alert('Appeal submitted', `${openLeave.ap} and admins have been notified.`);
  };

  const handleRequestComp = () => {
    if (!coWhy.trim()) {
      Alert.alert('Reason needed', 'Describe the Sunday/holiday work done.');
      return;
    }
    const c = requestCompOff({
      who: me.n,
      date: coDate,
      hrs: Number(coHrs) || 8,
      why: coWhy.trim(),
    });
    setShowCompModal(false);
    setCoWhy('');
    Alert.alert('Comp-off requested', `${c.id} sent for approval.`);
  };

  return (
    <View style={styles.screen}>
      <V101Header title={isManager ? 'Leave requests' : 'My leaves'} showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', isManager ? 'Leave requests' : 'My leaves']} />

        <SegmentedTabs<'leaves' | 'comp'>
          value={sectionTab}
          onChange={setSectionTab}
          options={[
            { key: 'leaves', label: 'Leave requests' },
            { key: 'comp', label: 'Comp-off', badge: compOffs.filter(c => c.st === 'Pending').length },
          ]}
        />

        {sectionTab === 'leaves' ? (
          <View style={{ marginTop: 10 }}>
            {!isManager ? (
              <>
                <View style={styles.balRow}>
                  {myBalances.map(b => (
                    <View key={b.ty} style={styles.balTile}>
                      <Text style={styles.balNum}>{b.left}</Text>
                      <Text style={styles.balLab}>{`${b.ty} left`}</Text>
                    </View>
                  ))}
                </View>
                <PrimaryButton
                  icon="plus"
                  label="Apply leave"
                  onPress={() => setShowNewModal(true)}
                  style={{ marginBottom: 12 }}
                />
              </>
            ) : (
              <>
                {appealedCount > 0 ? (
                  <Pressable onPress={() => setStatusFilter('Appealed')}>
                    <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                      <Text style={[styles.name, { color: Colors.violet }]}>
                        {`${appealedCount} appeal${appealedCount > 1 ? 's' : ''} waiting for your review ›`}
                      </Text>
                    </V101Card>
                  </Pressable>
                ) : null}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {(['All', 'Pending', 'Appealed', 'Rejected', 'Approved', 'Re-approved'] as LeaveFilter[]).map(st => (
                    <FilterChip
                      key={st}
                      label={st}
                      active={statusFilter === st}
                      onPress={() => setStatusFilter(st)}
                    />
                  ))}
                </ScrollView>
              </>
            )}

            <SectionLabel>{isManager ? `${visibleLeaves.length} requests` : 'My requests'}</SectionLabel>

            {visibleLeaves.map(l => (
              <Pressable
                key={l.id}
                onPress={() => {
                  setDecisionNote('');
                  setOpenLeaveId(l.id);
                }}
              >
                <V101Card>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <AvatarCircle name={l.who} size={32} color={Colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{isManager ? l.who : `${l.ty} Leave`}</Text>
                        <Text style={styles.sub}>
                          {`${isManager ? `${l.ty} · ` : ''}${formatDM(l.a)}${l.b !== l.a ? ` – ${formatDM(l.b)}` : ''} · ${l.days} d`}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <TagPill label={l.st} tone={toneForStage(l.st)} />
                      {l.st === 'Rejected' && !l.appeal && l.who === me.n ? (
                        <Text style={{ fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.violet }}>Appeal ›</Text>
                      ) : l.st === 'Appealed' && isManager ? (
                        <Text style={{ fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.violet }}>Review ›</Text>
                      ) : null}
                    </View>
                  </View>
                  <Text style={styles.reasonItalic}>{l.why}</Text>
                </V101Card>
              </Pressable>
            ))}
          </View>
        ) : (
          /* ── COMP-OFF TAB ────────────────────────────────────────────────── */
          <View style={{ marginTop: 10 }}>
            <PrimaryButton
              icon="plus"
              variant="outline"
              label="Request comp-off"
              onPress={() => setShowCompModal(true)}
              style={{ marginBottom: 10 }}
            />
            {compOffs.map(c => (
              <V101Card key={c.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.name}>{`${c.who} · ${formatDM(c.date)} (${c.hrs}h)`}</Text>
                  <TagPill label={c.st} tone={toneForStage(c.st)} />
                </View>
                <Text style={styles.sub}>{c.why}</Text>
                {isManager && c.st === 'Pending' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <PrimaryButton
                      small
                      label="Approve"
                      onPress={() => decideCompOff(c.id, 'Approved', me.n)}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="danger"
                      label="Reject"
                      onPress={() => decideCompOff(c.id, 'Rejected', me.n)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </V101Card>
            ))}
          </View>
        )}
      </ScrollView>

      {isManager && sectionTab === 'leaves' ? (
        <FloatingFab label="Apply" onPress={() => setShowNewModal(true)} />
      ) : null}

      {/* Leave Detail Modal */}
      <Modal visible={!!openLeave} animationType="slide" onRequestClose={() => setOpenLeaveId(null)}>
        {openLeave ? (
          <View style={styles.screen}>
            <V101Header title="Leave" showBack onBack={() => setOpenLeaveId(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <AvatarCircle name={openLeave.who} size={44} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{openLeave.who}</Text>
                  <Text style={styles.sub}>
                    {`${openLeave.ty} Leave · ${formatDM(openLeave.a)}${openLeave.b !== openLeave.a ? ` – ${formatDM(openLeave.b)}` : ''} · ${openLeave.days} d`}
                  </Text>
                </View>
                <TagPill label={openLeave.st} tone={toneForStage(openLeave.st)} />
              </View>

              {/* Manager Pending Decision */}
              {openLeave.st === 'Pending' && isManager ? (
                <V101Card highlight>
                  <Text style={styles.name}>Waiting for your decision</Text>
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    value={decisionNote}
                    onChangeText={setDecisionNote}
                    placeholder="Note (needed if you reject)"
                    placeholderTextColor={Colors.textLight}
                  />
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <PrimaryButton
                      small
                      icon="check"
                      label="Approve"
                      onPress={() => {
                        decideLeave(openLeave.id, 'Approved', me.n, decisionNote);
                        Alert.alert('Approved', `Approved ${openLeave.who}'s leave.`);
                      }}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="danger"
                      icon="x"
                      label="Reject"
                      onPress={() => {
                        if (!decisionNote.trim()) {
                          Alert.alert('Note required', 'Add a rejection reason for the employee.');
                          return;
                        }
                        decideLeave(openLeave.id, 'Rejected', me.n, decisionNote.trim());
                      }}
                      style={{ flex: 1 }}
                    />
                  </View>
                </V101Card>
              ) : null}

              {/* Manager Appealed Decision */}
              {openLeave.st === 'Appealed' && isManager ? (
                <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                  <Text style={[styles.name, { color: Colors.violet }]}>{`${openLeave.who} has appealed`}</Text>
                  <TextInput
                    style={[styles.input, { marginTop: 8, backgroundColor: '#FFF' }]}
                    value={decisionNote}
                    onChangeText={setDecisionNote}
                    placeholder={`Note to ${openLeave.who} (optional)`}
                    placeholderTextColor={Colors.textLight}
                  />
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <PrimaryButton
                      small
                      icon="check"
                      label="Re-approve leave"
                      onPress={() => decideLeave(openLeave.id, 'Re-approved', me.n, decisionNote)}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="outline"
                      label="Keep rejected"
                      onPress={() => decideLeave(openLeave.id, 'Rejected', me.n, decisionNote || 'Appeal reviewed · decision kept.')}
                      style={{ flex: 1 }}
                    />
                  </View>
                </V101Card>
              ) : null}

              {/* Member Appeal CTA */}
              {openLeave.st === 'Rejected' && !openLeave.appeal && openLeave.who === me.n ? (
                <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                  <Text style={[styles.name, { color: Colors.violet }]}>Not happy with this?</Text>
                  <Text style={styles.sub}>You can appeal once with supporting proof or handover details.</Text>
                  <PrimaryButton
                    small
                    label="Appeal this decision"
                    onPress={() => setShowAppealModal(true)}
                    style={{ marginTop: 8 }}
                  />
                </V101Card>
              ) : null}

              <V101Card>
                <SectionLabel>Approval journey</SectionLabel>
                {openLeave.jr.map((j, idx) => {
                  const jm = JOURNEY_META[j.k] || { label: j.k, color: Colors.textMuted };
                  return (
                    <View key={idx} style={styles.jrRow}>
                      <View style={[styles.jrDot, { backgroundColor: jm.color }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{jm.label}</Text>
                        <Text style={styles.sub}>{`${j.by} · ${j.at}`}</Text>
                        {j.txt ? <Text style={styles.reasonItalic}>{`“${j.txt}”`}</Text> : null}
                        {j.file ? <TagPill label={`📎 ${j.file}`} tone="gry" style={{ marginTop: 4 }} /> : null}
                      </View>
                    </View>
                  );
                })}
              </V101Card>

              <V101Card>
                <KvRow label="Reason" value={openLeave.why} />
                <KvRow label="Applied" value={formatDM(openLeave.applied)} />
                <KvRow label="Approver" value={openLeave.ap} last />
              </V101Card>

              <V101Card>
                <V101CommentSection
                  comments={openLeave.cm || []}
                  currentUser={me.n}
                  canInternal={isManager}
                  onAddComment={(text, opts) => addLeaveComment(openLeave.id, me.n, text, opts)}
                  onToggleReaction={(commentId, emoji) =>
                    toggleCommentReaction('leave', openLeave.id, commentId, emoji, me.n)
                  }
                />
              </V101Card>
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Apply Leave Modal */}
      <Modal visible={showNewModal} animationType="slide" onRequestClose={() => setShowNewModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Apply leave" showBack onBack={() => setShowNewModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <SectionLabel>Leave type</SectionLabel>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {LEAVE_TYPES.map(ty => (
                <FilterChip key={ty} label={ty} active={nlType === ty} onPress={() => setNlType(ty)} />
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>From (YYYY-MM-DD)</Text>
                <TextInput style={styles.input} value={nlFrom} onChangeText={setNlFrom} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>To (YYYY-MM-DD)</Text>
                <TextInput style={styles.input} value={nlTo} onChangeText={setNlTo} />
              </View>
            </View>

            <Text style={styles.label}>Working days</Text>
            <TextInput style={styles.input} value={nlDays} onChangeText={setNlDays} keyboardType="numeric" />

            <Text style={styles.label}>Reason</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              value={nlWhy}
              onChangeText={setNlWhy}
              placeholder="Your approver sees this"
              multiline
            />

            <PrimaryButton icon="send" label="Send for approval" onPress={handleApplyLeave} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Appeal Modal */}
      <Modal visible={showAppealModal} animationType="slide" onRequestClose={() => setShowAppealModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Appeal" showBack onBack={() => setShowAppealModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Appeal the rejection</Text>
            <Text style={styles.sub}>{openLeave ? `${openLeave.ty} Leave · ${formatDM(openLeave.a)}` : ''}</Text>
            <Text style={styles.label}>Why should it be approved?</Text>
            <TextInput
              style={[styles.input, { minHeight: 100, textAlignVertical: 'top' }]}
              value={appealMsg}
              onChangeText={setAppealMsg}
              placeholder="e.g. Swapped site visit with Akshay; he confirmed."
              multiline
            />
            <PrimaryButton
              small
              variant="outline"
              icon="paperclip"
              label={appealFile ? `Attached: ${appealFile}` : 'Attach proof photo / PDF'}
              onPress={() => setAppealFile('handover_confirmation.jpg')}
              style={{ marginTop: 10 }}
            />
            <PrimaryButton icon="send" label="Submit appeal" onPress={handleSubmitAppeal} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Comp-Off Modal */}
      <Modal visible={showCompModal} animationType="slide" onRequestClose={() => setShowCompModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Request comp-off" showBack onBack={() => setShowCompModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Worked date (Sunday / Holiday)</Text>
            <TextInput style={styles.input} value={coDate} onChangeText={setCoDate} />
            <Text style={styles.label}>Hours worked</Text>
            <TextInput style={styles.input} value={coHrs} onChangeText={setCoHrs} keyboardType="numeric" />
            <Text style={styles.label}>Work details</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              value={coWhy}
              onChangeText={setCoWhy}
              placeholder="Site commissioning / emergency customer support"
              multiline
            />
            <PrimaryButton icon="send" label="Submit request" onPress={handleRequestComp} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 40 },
  balRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  balTile: {
    flex: 1,
    backgroundColor: Colors.cream,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 8,
    alignItems: 'center',
  },
  balNum: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.primary },
  balLab: { fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.textMuted },
  chipRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  reasonItalic: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.text, fontStyle: 'italic', marginTop: 6 },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
  label: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.textMuted, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
  },
  jrRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 10 },
  jrDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
});
