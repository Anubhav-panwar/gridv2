/**
 * V101 Announcements Screen (`app/(app)/announcements.tsx`).
 * Mirrors V101 `SCR.ann`, `SCR.anndet`, `SCR.annnew`, `SCR.annprev`:
 * - Non-Admin feed: Pinned cards, Acknowledge toggle, and "How announcements reach you" 3-channel preview.
 * - Admin hub: All / Sent / Scheduled / Drafts filter, Delivery + Ack progress bars, Compose modal,
 *   and Recipient delivery tracking modal (App / Email / WA / Ack).
 */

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
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius, V101Images } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  WhatsAppIcon,
} from '../../src/components/v101/V101UI';
import { V101_PEOPLE, personForRole, useV101Store } from '../../src/v101/store';
import type { V101Announcement } from '../../src/v101/types';

type AnnStatusFilter = 'all' | 'Sent' | 'Scheduled' | 'Draft';
type PreviewChannel = 'app' | 'wa' | 'mail';

function getRecipients(aud: V101Announcement['aud']) {
  if (aud.mode === 'all') return V101_PEOPLE.map(p => p.n);
  if (aud.mode === 'roles') return V101_PEOPLE.filter(p => aud.v.includes(p.r)).map(p => p.n);
  if (aud.mode === 'offices') return V101_PEOPLE.filter(p => aud.v.includes(p.o)).map(p => p.n);
  return V101_PEOPLE.filter(p => aud.v.includes(p.n)).map(p => p.n);
}

function audLabel(aud: V101Announcement['aud']) {
  if (aud.mode === 'all') return 'Everyone';
  if (!aud.v.length) return 'No recipients selected';
  return aud.v.join(', ');
}

export default function AnnouncementsScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';
  const me = personForRole(user?.role.key);

  const { anns, createAnnouncement, ackAnnouncement } = useV101Store();

  const [statusFilter, setStatusFilter] = useState<AnnStatusFilter>('all');
  const [openAnnId, setOpenAnnId] = useState<string | null>(null);
  const [showCompose, setShowCompose] = useState(false);
  const [showArrivalPrev, setShowArrivalPrev] = useState(false);
  const [prevChan, setPrevChan] = useState<PreviewChannel>('app');

  // Compose state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audMode, setAudMode] = useState<V101Announcement['aud']['mode']>('all');
  const [audRoles, setAudRoles] = useState<string[]>(['Manager', 'Member']);
  const [channels, setChannels] = useState<Array<'App' | 'Email' | 'WhatsApp'>>(['App', 'Email', 'WhatsApp']);
  const [pinTop, setPinTop] = useState(false);
  const [reqAck, setReqAck] = useState(true);
  const [sendWhen, setSendWhen] = useState<'now' | 'later'>('now');

  const openAnn = useMemo(() => anns.find(a => a.id === openAnnId) || null, [anns, openAnnId]);

  const memberAnns = useMemo(
    () =>
      anns
        .filter(a => a.st === 'Sent' && getRecipients(a.aud).includes(me.n))
        .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0)),
    [anns, me.n],
  );

  const adminAnns = useMemo(
    () => (statusFilter === 'all' ? anns : anns.filter(a => a.st === statusFilter)),
    [anns, statusFilter],
  );

  const isAcked = (a: V101Announcement, personName: string) =>
    Boolean(a.acks?.[personName] || (a.ack && !a.noack?.includes(personName) && a.st === 'Sent'));

  const toggleChan = (c: 'App' | 'Email' | 'WhatsApp') => {
    setChannels(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]));
  };

  const composeAud: V101Announcement['aud'] =
    audMode === 'roles' ? { mode: 'roles', v: audRoles } : { mode: 'all', v: [] };

  const handlePublish = (asDraft = false) => {
    if (!title.trim() || !body.trim()) {
      Alert.alert('Missing fields', 'Enter both announcement title and message.');
      return;
    }
    const created = createAnnouncement({
      title: title.trim(),
      body: body.trim(),
      aud: composeAud,
      ch: channels.length ? channels : ['App'],
      st: asDraft ? 'Draft' : sendWhen === 'later' ? 'Scheduled' : 'Sent',
      at: sendWhen === 'later' ? '04 Dec 2026, 09:00 am' : 'Just now',
      by: me.n,
      ack: reqAck,
      pin: pinTop,
    });
    setShowCompose(false);
    setTitle('');
    setBody('');
    setOpenAnnId(created.id);
    Alert.alert(asDraft ? 'Saved Draft' : 'Published', `${created.title} (${created.st}).`);
  };

  const renderChannelPreview = (pTitle: string, pBody: string, pAck: boolean, ch: PreviewChannel) => {
    const cleanBody = pBody.replace(/\*\*/g, '');
    if (ch === 'app') {
      return (
        <View style={styles.lockBox}>
          <Text style={styles.lockTime}>9:41</Text>
          <Text style={styles.lockDate}>Thursday, 3 December</Text>
          <View style={styles.lockNotif}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Image source={V101Images.headerLogo} style={{ width: 14, height: 14 }} />
              <Text style={styles.lockApp}>GRID · now</Text>
            </View>
            <Text style={styles.name}>{pTitle}</Text>
            <Text style={styles.sub} numberOfLines={3}>{cleanBody}</Text>
          </View>
        </View>
      );
    }
    if (ch === 'wa') {
      return (
        <View style={styles.waBox}>
          <View style={styles.waHead}>
            <WhatsAppIcon size={16} color="#FFF" />
            <View>
              <Text style={{ fontFamily: FontFamily.bold, fontSize: 12, color: '#FFF' }}>Clear Energy</Text>
              <Text style={{ fontFamily: FontFamily.regular, fontSize: 10, color: '#D8EADF' }}>Business account</Text>
            </View>
          </View>
          <View style={styles.waBody}>
            <View style={styles.waBubble}>
              <Text style={styles.name}>{pTitle}</Text>
              <Text style={[styles.sub, { color: Colors.text, marginTop: 4 }]}>{cleanBody}</Text>
            </View>
            <View style={styles.waBtn}>
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.blue }}>Open in Grid</Text>
            </View>
            {pAck ? (
              <View style={styles.waBtn}>
                <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary }}>Acknowledge</Text>
              </View>
            ) : null}
          </View>
        </View>
      );
    }
    return (
      <V101Card>
        <Text style={styles.sub}>{`From: Grid · Clear Energy`}</Text>
        <Text style={styles.name}>{`Subject: ${pTitle}`}</Text>
        <Text style={[styles.sub, { color: Colors.text, marginTop: 8 }]}>{cleanBody}</Text>
        {pAck ? (
          <View style={{ marginTop: 10 }}>
            <TagPill label="I have read this" tone="grn" />
          </View>
        ) : null}
      </V101Card>
    );
  };

  return (
    <View style={styles.screen}>
      <V101Header title="Announcements" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Announcements']} />

        {!isAdmin ? (
          <>
            <Text style={styles.sub}>From the admin team. Only admins can post.</Text>
            <PrimaryButton
              small
              variant="outline"
              icon="eye"
              label="How announcements reach you"
              onPress={() => setShowArrivalPrev(true)}
              style={{ marginVertical: 10 }}
            />

            {memberAnns.map(a => {
              const acked = isAcked(a, me.n);
              return (
                <V101Card
                  key={a.id}
                  highlight={a.pin}
                  accentLeft={a.pin ? Colors.gold : undefined}
                >
                  {a.pin ? <TagPill label="📌 Pinned" tone="gld" style={{ marginBottom: 6 }} /> : null}
                  <Text style={styles.annTitle}>{a.title}</Text>
                  <Text style={styles.sub}>{`${a.by} · ${a.at.replace(' 2026', '')}`}</Text>
                  <Text style={styles.annBody}>{a.body.replace(/\*\*/g, '')}</Text>
                  {a.ack ? (
                    acked ? (
                      <View style={{ marginTop: 10 }}>
                        <TagPill label="✓ Acknowledged" tone="grn" />
                      </View>
                    ) : (
                      <PrimaryButton
                        small
                        icon="check"
                        label="Acknowledge"
                        onPress={() => ackAnnouncement(a.id, me.n)}
                        style={{ marginTop: 10 }}
                      />
                    )
                  ) : null}
                </V101Card>
              );
            })}
          </>
        ) : (
          /* ── ADMIN ANNOUNCEMENTS ────────────────────────────────────────── */
          <>
            <Text style={styles.sub}>Post once — app, email and WhatsApp together.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {([
                ['all', 'All'],
                ['Sent', 'Sent'],
                ['Scheduled', 'Scheduled'],
                ['Draft', 'Drafts'],
              ] as Array<[AnnStatusFilter, string]>).map(([k, lab]) => (
                <FilterChip key={k} label={lab} active={statusFilter === k} onPress={() => setStatusFilter(k)} />
              ))}
            </ScrollView>

            {adminAnns.map(a => {
              const recips = getRecipients(a.aud);
              const ackCount = recips.filter(n => isAcked(a, n)).length;
              return (
                <Pressable key={a.id} onPress={() => setOpenAnnId(a.id)}>
                  <V101Card>
                    <View style={styles.rowBetween}>
                      <Text style={styles.annTitle}>{a.title}</Text>
                      <TagPill label={a.st} tone={a.st === 'Sent' ? 'grn' : a.st === 'Scheduled' ? 'gld' : 'gry'} />
                    </View>
                    <Text style={styles.sub}>{`${audLabel(a.aud)} · ${recips.length} people · ${a.at.replace(' 2026', '')}`}</Text>
                    <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
                      {a.ch.map(c => (
                        <TagPill key={c} label={c} tone="blue" />
                      ))}
                    </View>
                    {a.st === 'Sent' && a.ack ? (
                      <View style={{ marginTop: 8 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.sub}>Acknowledged</Text>
                          <Text style={styles.name}>{`${ackCount} / ${recips.length}`}</Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, { width: `${Math.round((ackCount / Math.max(1, recips.length)) * 100)}%` }]} />
                        </View>
                      </View>
                    ) : null}
                  </V101Card>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>

      {isAdmin ? <FloatingFab label="New" onPress={() => setShowCompose(true)} /> : null}

      {/* Admin Announcement Detail Modal */}
      <Modal visible={!!openAnn} animationType="slide" onRequestClose={() => setOpenAnnId(null)}>
        {openAnn ? (
          <View style={styles.screen}>
            <V101Header title="Announcement" showBack onBack={() => setOpenAnnId(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <Text style={styles.modalTitle}>{openAnn.title}</Text>
              <Text style={styles.sub}>
                {`${openAnn.st} · ${openAnn.at} · ${audLabel(openAnn.aud)} (${getRecipients(openAnn.aud).length})`}
              </Text>
              <V101Card style={{ marginTop: 10 }}>
                <Text style={styles.annBody}>{openAnn.body.replace(/\*\*/g, '')}</Text>
              </V101Card>

              <SectionLabel>People · App · Email · WA · Ack</SectionLabel>
              <V101Card style={{ paddingVertical: 4 }}>
                {getRecipients(openAnn.aud).map((personName, idx, arr) => {
                  const ack = isAcked(openAnn, personName);
                  return (
                    <View
                      key={personName}
                      style={[styles.recRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <AvatarCircle name={personName} size={24} color={Colors.primary} />
                      <Text style={[styles.name, { flex: 1 }]}>{personName}</Text>
                      <Text style={{ fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.primary }}>
                        {`${openAnn.ch.includes('App') ? '✓✓' : '—'} · ${openAnn.ch.includes('Email') ? '✓' : '—'} · ${openAnn.ch.includes('WhatsApp') ? '✓' : '—'}${openAnn.ack ? ` · ${ack ? '✓' : '○'}` : ''}`}
                      </Text>
                    </View>
                  );
                })}
              </V101Card>

              {openAnn.st === 'Sent' ? (
                <PrimaryButton
                  variant="outline"
                  icon="bell"
                  label="Remind people who haven't read"
                  onPress={() => Alert.alert('Reminder sent', 'Nudge sent to pending recipients.')}
                />
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Admin Compose Modal */}
      <Modal visible={showCompose} animationType="slide" onRequestClose={() => setShowCompose(false)}>
        <View style={styles.screen}>
          <V101Header title="New announcement" showBack onBack={() => setShowCompose(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Office closed on 25 Dec"
            />
            <Text style={styles.label}>Message</Text>
            <TextInput
              style={[styles.input, { minHeight: 86, textAlignVertical: 'top' }]}
              value={body}
              onChangeText={setBody}
              placeholder="Write the announcement…"
              multiline
            />

            <SectionLabel>Who gets it</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
              <FilterChip label="Everyone" active={audMode === 'all'} onPress={() => setAudMode('all')} />
              <FilterChip label="By role" active={audMode === 'roles'} onPress={() => setAudMode('roles')} />
            </View>
            {audMode === 'roles' ? (
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                {(['Admin', 'Manager', 'Member'] as const).map(r => (
                  <FilterChip
                    key={r}
                    label={r}
                    active={audRoles.includes(r)}
                    onPress={() =>
                      setAudRoles(prev => (prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]))
                    }
                  />
                ))}
              </View>
            ) : null}
            <Text style={styles.sub}>{`${getRecipients(composeAud).length} people will get it`}</Text>

            <SectionLabel>Send on</SectionLabel>
            <V101Card style={{ paddingVertical: 4 }}>
              {(['App', 'Email', 'WhatsApp'] as const).map((c, idx) => (
                <View key={c} style={[styles.switchRow, idx === 2 && { borderBottomWidth: 0 }]}>
                  <Text style={styles.name}>{c}</Text>
                  <Switch
                    value={channels.includes(c)}
                    onValueChange={() => toggleChan(c)}
                    trackColor={{ true: Colors.primary, false: Colors.border }}
                  />
                </View>
              ))}
            </V101Card>

            <V101Card style={{ paddingVertical: 4 }}>
              <View style={styles.switchRow}>
                <Text style={styles.name}>Pin for 7 days</Text>
                <Switch value={pinTop} onValueChange={setPinTop} trackColor={{ true: Colors.primary }} />
              </View>
              <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.name}>Ask to acknowledge</Text>
                <Switch value={reqAck} onValueChange={setReqAck} trackColor={{ true: Colors.primary }} />
              </View>
            </V101Card>

            <SectionLabel>When & Preview</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              <FilterChip label="Send now" active={sendWhen === 'now'} onPress={() => setSendWhen('now')} />
              <FilterChip label="Schedule" active={sendWhen === 'later'} onPress={() => setSendWhen('later')} />
            </View>

            <SegmentedTabs<PreviewChannel>
              small
              value={prevChan}
              onChange={setPrevChan}
              options={[
                { key: 'app', label: 'App' },
                { key: 'mail', label: 'Email' },
                { key: 'wa', label: 'WhatsApp' },
              ]}
            />
            <View style={{ marginVertical: 10 }}>
              {renderChannelPreview(title || 'Your title', body || 'Your message appears here.', reqAck, prevChan)}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton variant="outline" label="Save draft" onPress={() => handlePublish(true)} style={{ flex: 1 }} />
              <PrimaryButton
                icon="send"
                label={sendWhen === 'now' ? 'Send now' : 'Schedule'}
                onPress={() => handlePublish(false)}
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Member Arrival Preview Modal */}
      <Modal visible={showArrivalPrev} animationType="slide" onRequestClose={() => setShowArrivalPrev(false)}>
        <View style={styles.screen}>
          <V101Header title="How it arrives" showBack onBack={() => setShowArrivalPrev(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.sub}>{`One announcement, three channels — what ${me.n} sees.`}</Text>
            <View style={{ marginVertical: 10 }}>
              <SegmentedTabs<PreviewChannel>
                value={prevChan}
                onChange={setPrevChan}
                options={[
                  { key: 'app', label: 'Lock screen' },
                  { key: 'wa', label: 'WhatsApp' },
                  { key: 'mail', label: 'Email' },
                ]}
              />
            </View>
            {renderChannelPreview(
              anns[2]?.title || 'Your reporting time is now set individually',
              anns[2]?.body || 'From 01 Dec, everyone has their own reporting time.',
              true,
              prevChan,
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 40 },
  chipRow: { flexDirection: 'row', gap: 6, marginVertical: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  annTitle: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text, flex: 1 },
  annBody: { fontFamily: FontFamily.regular, fontSize: 12.5, lineHeight: 19, color: Colors.text, marginTop: 6 },
  barTrack: { height: 7, backgroundColor: Colors.primarySoft, borderRadius: 4, marginTop: 4, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: Colors.gold },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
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
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  lockBox: {
    backgroundColor: '#1E2A24',
    borderRadius: Radius.lg,
    padding: 16,
  },
  lockTime: { fontFamily: FontFamily.bold, fontSize: 32, color: '#FFF', textAlign: 'center' },
  lockDate: { fontFamily: FontFamily.medium, fontSize: 12, color: '#CBD5CF', textAlign: 'center', marginBottom: 12 },
  lockNotif: { backgroundColor: '#FFF', borderRadius: Radius.md, padding: 12 },
  lockApp: { fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.primary },
  waBox: { backgroundColor: '#E5DDD5', borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border },
  waHead: { backgroundColor: '#075E54', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  waBody: { padding: 12, gap: 6 },
  waBubble: { backgroundColor: '#FFF', borderRadius: Radius.md, padding: 10 },
  waBtn: { backgroundColor: '#FFF', borderRadius: Radius.md, padding: 9, alignItems: 'center' },
});
