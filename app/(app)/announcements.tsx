/**
 * V101 Announcements Screen (`app/(app)/announcements.tsx`).
 * Live backend integration for Admin create/edit/publish/schedule/cancel/delete,
 * delivery tracking (`App`, `Email`, `WhatsApp`), recipient read receipts (`/read-status`),
 * unread reminders (`/remind-unread`), and Member/Manager receipt & `/read` acknowledgement.
 * Preserves `PreviewAnnouncementsScreen` for `__DEV__` preview mode.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canEditMasters } from '../../src/auth/roles';
import { validateAnnouncementCompose } from '../../src/utils/validation';
import { Colors, FontFamily, Radius, V101Images, formatDMY } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  WhatsAppIcon,
  type TagTone,
} from '../../src/components/v101/V101UI';
import { usePreviewStore } from '../../src/mocks/preview-store';
import {
  buildAnnouncementReceiptSummary,
  cancelAnnouncementSchedule,
  createAndSendAnnouncement,
  deleteAnnouncement,
  fetchAnnouncementFiles,
  formatAudienceSummary,
  getAnnouncementDeliveries,
  getAnnouncementLookups,
  getAnnouncementReadStatus,
  getFilePreviewSource,
  listAnnouncements,
  loadLocalReadReceipts,
  markAnnouncementRead,
  matchingEmployeesForAudience,
  persistLocalReadReceipt,
  publishAnnouncement,
  remindUnreadRecipients,
  scheduleAnnouncement,
  updateAnnouncementDraft,
  uploadAnnouncementAttachment,
  type AnnouncementAudienceType,
  type AnnouncementChannel,
  type ServerAnnouncementRecord,
} from '../../src/services/announcements';
import { formatClockInTimezone } from '../../src/services/directory';
import { getMyNotifications, markNotificationRead } from '../../src/services/notifications';
import type { ServerFile } from '../../src/services/files';
import { V101_PEOPLE, personForRole, useV101Store } from '../../src/v101/store';
import type { V101Announcement } from '../../src/v101/types';

type PreviewChannel = 'app' | 'wa' | 'mail';
type ServerStatusFilter = 'all' | 'published' | 'scheduled' | 'draft';
type PreviewStatusFilter = 'all' | 'Sent' | 'Scheduled' | 'Draft';

export default function AnnouncementsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewAnnouncementsScreen /> : <ServerAnnouncementsScreen />;
}

function formatServerTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const datePart = formatDMY(iso.slice(0, 10));
  const timePart = formatClockInTimezone(iso, 'Asia/Kolkata');
  return timePart ? `${datePart} · ${timePart}` : datePart;
}

function defaultFutureScheduleInput(): string {
  const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} 09:00`;
}

function statusTagMeta(status: string): { label: string; tone: TagTone } {
  const s = String(status || '').toLowerCase();
  if (s === 'published' || s === 'sent') return { label: 'Published', tone: 'grn' };
  if (s === 'scheduled') return { label: 'Scheduled', tone: 'gld' };
  return { label: 'Draft', tone: 'gry' };
}

function renderChannelPreviewBox(
  pTitle: string,
  pBody: string,
  pAck: boolean,
  ch: PreviewChannel,
  enabled = true,
) {
  const cleanBody = pBody.replace(/\*\*/g, '');
  const content =
    ch === 'app' ? (
      <View style={styles.lockBox}>
        <Text style={styles.lockTime}>9:41</Text>
        <Text style={styles.lockDate}>App & Push Notification</Text>
        <View style={styles.lockNotif}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: Colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Image source={V101Images.gridNotificationIcon} style={{ width: 11, height: 11 }} resizeMode="contain" />
            </View>
            <Text style={styles.lockApp}>GRID · now</Text>
          </View>
          <Text style={styles.name}>{pTitle}</Text>
          <Text style={styles.sub} numberOfLines={3}>
            {cleanBody}
          </Text>
        </View>
      </View>
    ) : ch === 'wa' ? (
      <View style={styles.waBox}>
        <View style={styles.waHead}>
          <WhatsAppIcon size={16} color="#FFF" />
          <View>
            <Text style={{ fontFamily: FontFamily.bold, fontSize: 12, color: '#FFF' }}>Clear Energy</Text>
            <Text style={{ fontFamily: FontFamily.regular, fontSize: 10, color: '#D8EADF' }}>
              Business account
            </Text>
          </View>
        </View>
        <View style={styles.waBody}>
          <View style={styles.waBubble}>
            <Text style={styles.name}>{pTitle}</Text>
            <Text style={[styles.sub, { color: Colors.text, marginTop: 4 }]}>{cleanBody}</Text>
          </View>
          <View style={styles.waBtn}>
            <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.blue }}>
              Open in Grid
            </Text>
          </View>
          {pAck ? (
            <View style={styles.waBtn}>
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary }}>
                Mark as read
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    ) : (
      <V101Card>
        <Text style={styles.sub}>From: Grid · Clear Energy</Text>
        <Text style={styles.name}>{`Subject: ${pTitle}`}</Text>
        <Text style={[styles.sub, { color: Colors.text, marginTop: 8 }]}>{cleanBody}</Text>
        {pAck ? (
          <View style={{ marginTop: 10 }}>
            <TagPill label="Read receipt on App & Web" tone="grn" />
          </View>
        ) : null}
      </V101Card>
    );

  return (
    <View style={{ opacity: enabled ? 1 : 0.45 }}>
      {!enabled ? (
        <Text style={[styles.sub, { color: Colors.red, marginBottom: 6 }]}>
          This channel is currently turned off above.
        </Text>
      ) : null}
      {content}
    </View>
  );
}

// ─── Server-Backed Announcements Screen ───────────────────────────────────────

function ServerAnnouncementsScreen() {
  const params = useLocalSearchParams<{ announcementId?: string; compose?: string }>();
  const user = useAuthStore(s => s.user);
  const client = useQueryClient();
  const isAdmin = canEditMasters(user?.role.key || 'MEMBER');

  const [statusFilter, setStatusFilter] = useState<ServerStatusFilter>('all');
  const [annQuery, setAnnQuery] = useState('');
  const [openAnnId, setOpenAnnId] = useState<string | null>(null);
  const [handledDeepLink, setHandledDeepLink] = useState<string | null>(null);
  const [showCompose, setShowCompose] = useState(params.compose === '1' && isAdmin);
  const [editingAnn, setEditingAnn] = useState<ServerAnnouncementRecord | null>(null);
  const [showArrivalPrev, setShowArrivalPrev] = useState(false);
  const [prevChan, setPrevChan] = useState<PreviewChannel>('app');
  const [localReads, setLocalReads] = useState<Record<string, string>>({});
  const [previewImageUrl, setPreviewImageUrl] = useState<{ uri: string; headers?: Record<string, string> } | null>(null);

  // Schedule modal for existing draft
  const [scheduleTarget, setScheduleTarget] = useState<ServerAnnouncementRecord | null>(null);
  const [scheduleTargetAt, setScheduleTargetAt] = useState(() => defaultFutureScheduleInput());

  // Remind unread modal
  const [remindTarget, setRemindTarget] = useState<ServerAnnouncementRecord | null>(null);
  const [remindMsg, setRemindMsg] = useState('');

  // Compose / Edit state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audienceType, setAudienceType] = useState<AnnouncementAudienceType>('all');
  const [audienceRoleIds, setAudienceRoleIds] = useState<string[]>([]);
  const [audienceOfficeIds, setAudienceOfficeIds] = useState<string[]>([]);
  const [audienceUserIds, setAudienceUserIds] = useState<string[]>([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [channels, setChannels] = useState<AnnouncementChannel[]>(['App', 'Email', 'WhatsApp']);
  const [sendWhen, setSendWhen] = useState<'now' | 'schedule' | 'draft'>('now');
  const [scheduledAtInput, setScheduledAtInput] = useState(() => defaultFutureScheduleInput());
  const [uploadedFiles, setUploadedFiles] = useState<ServerFile[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  useEffect(() => {
    void loadLocalReadReceipts(user?.id).then(setLocalReads);
  }, [user?.id]);

  const listQuery = useQuery({
    queryKey: ['announcements', user?.id],
    queryFn: ({ signal }) => listAnnouncements(signal),
    enabled: !!user?.id,
  });

  const lookupsQuery = useQuery({
    queryKey: ['announcements-lookups', user?.id],
    queryFn: ({ signal }) => getAnnouncementLookups(signal),
    enabled: !!user?.id,
  });

  const announcements = listQuery.data ?? [];
  const lookups = lookupsQuery.data ?? { employees: [], roles: [], offices: [] };
  const empById = useMemo(
    () => new Map(lookups.employees.map(e => [e.id, e])),
    [lookups.employees],
  );
  const empByUserId = useMemo(() => {
    const m = new Map<string, typeof lookups.employees[number]>();
    for (const e of lookups.employees) {
      if (e.userId) m.set(e.userId, e);
      m.set(e.id, e);
    }
    return m;
  }, [lookups.employees]);

  // Open deep-linked announcementId if provided
  useEffect(() => {
    const targetId = typeof params.announcementId === 'string' ? params.announcementId : '';
    if (!targetId || handledDeepLink === targetId || !announcements.length) return;
    const match = announcements.find(a => a.id === targetId);
    if (match) {
      setOpenAnnId(match.id);
      setHandledDeepLink(targetId);
    }
  }, [params.announcementId, announcements, handledDeepLink]);

  const visibleAnnouncements = useMemo(() => {
    const q = annQuery.trim().toLowerCase();
    const scoped = !isAdmin
      ? announcements.filter(a => String(a.status || '').toLowerCase() === 'published')
      : statusFilter === 'all'
      ? announcements
      : announcements.filter(a => String(a.status || '').toLowerCase() === statusFilter);
    if (!q) return scoped;
    return scoped.filter(a => `${a.title} ${a.content || ''}`.toLowerCase().includes(q));
  }, [announcements, isAdmin, statusFilter, annQuery]);

  const openAnn = useMemo(
    () => announcements.find(a => a.id === openAnnId) || null,
    [announcements, openAnnId],
  );

  // Admin read-status & deliveries detail queries (and attachments for any status)
  const detailMetricsQuery = useQuery({
    queryKey: ['announcement-detail-metrics', user?.id, openAnn?.id, openAnn?.status],
    enabled: !!openAnn,
    queryFn: async ({ signal }) => {
      const files = await fetchAnnouncementFiles(openAnn!.attachmentIds || []);
      const isPublished = String(openAnn!.status).toLowerCase() === 'published';
      if (!isAdmin || !isPublished) {
        return { readRows: [], deliveries: [], files };
      }
      const [readRows, deliveries] = await Promise.all([
        getAnnouncementReadStatus(openAnn!.id, signal).catch(() => []),
        getAnnouncementDeliveries(openAnn!.id, signal).catch(() => []),
      ]);
      return { readRows, deliveries, files };
    },
  });

  const receiptSummary = useMemo(() => {
    if (!openAnn || !isAdmin || !detailMetricsQuery.data) return null;
    return buildAnnouncementReceiptSummary(
      openAnn,
      detailMetricsQuery.data.readRows,
      detailMetricsQuery.data.deliveries,
      lookups.employees,
    );
  }, [openAnn, isAdmin, detailMetricsQuery.data, lookups.employees]);

  const composeRecipientPreviewCount = useMemo(
    () =>
      matchingEmployeesForAudience(
        {
          audienceType,
          audienceRoleIds,
          audienceOfficeIds,
          audienceUserIds,
        },
        lookups.employees,
      ).length,
    [audienceType, audienceRoleIds, audienceOfficeIds, audienceUserIds, lookups.employees],
  );

  const filteredPickerEmployees = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return lookups.employees
      .filter(e => e.active !== false)
      .filter(e =>
        !q || `${e.fullName || ''} ${e.workEmail || ''}`.toLowerCase().includes(q),
      );
  }, [lookups.employees, peopleSearch]);

  const invalidateAll = async () => {
    await Promise.allSettled([
      client.invalidateQueries({ queryKey: ['announcements'] }),
      client.invalidateQueries({ queryKey: ['announcement-detail-metrics'] }),
      client.invalidateQueries({ queryKey: ['today'] }),
      client.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };

  // Mark announcement read (/read) + sync matching notifications
  const markReadMutation = useMutation({
    mutationFn: async (ann: ServerAnnouncementRecord) => {
      const row = await markAnnouncementRead(ann.id);
      const readAt = row?.readAt || new Date().toISOString();
      const updatedCache = await persistLocalReadReceipt(user?.id, ann.id, readAt);
      setLocalReads(updatedCache);

      if (user) {
        try {
          const notifs = await getMyNotifications(user);
          const matching = notifs.filter(
            n =>
              !n.readAt &&
              (n.entityId === ann.id || (n.title && n.title.trim() === ann.title.trim())),
          );
          await Promise.allSettled(matching.map(n => markNotificationRead(n.id)));
        } catch {
          // Non-fatal
        }
      }
      return { ann, readAt };
    },
    onSuccess: async () => {
      await invalidateAll();
    },
    onError: error => {
      Alert.alert(
        'Could not record read receipt',
        error instanceof Error ? error.message : 'Please try again.',
      );
    },
  });

  const submitComposeMutation = useMutation({
    mutationFn: async (opts: { mode: 'draft' | 'now' | 'schedule' }) => {
      const input = {
        title,
        content: body,
        audienceType,
        audienceRoleIds,
        audienceOfficeIds,
        audienceUserIds,
        channels,
        scheduledAt: opts.mode === 'schedule' ? scheduledAtInput : undefined,
        attachmentIds: uploadedFiles.map(f => f.id),
      };
      if (editingAnn) {
        const updated = await updateAnnouncementDraft(
          editingAnn.id,
          input,
          editingAnn.version,
        );
        if (opts.mode === 'now') {
          return publishAnnouncement(updated.id, updated.version);
        }
        if (opts.mode === 'schedule') {
          return scheduleAnnouncement(updated.id, scheduledAtInput, updated.version);
        }
        return updated;
      }
      return createAndSendAnnouncement(input, opts.mode);
    },
    onSuccess: async (saved, vars) => {
      setShowCompose(false);
      resetCompose();
      setOpenAnnId(saved.id);
      await invalidateAll();
      const msg =
        vars.mode === 'now'
          ? 'Announcement published and queued for Web, App push, Email & WhatsApp delivery.'
          : vars.mode === 'schedule'
          ? 'Announcement scheduled for delivery.'
          : 'Saved as draft.';
      Alert.alert(
        vars.mode === 'now' ? 'Published' : vars.mode === 'schedule' ? 'Scheduled' : 'Draft saved',
        msg,
      );
    },
    onError: error => {
      Alert.alert('Unable to save announcement', error instanceof Error ? error.message : 'Check fields and try again.');
    },
  });

  const publishDraftMutation = useMutation({
    mutationFn: (ann: ServerAnnouncementRecord) => publishAnnouncement(ann.id, ann.version),
    onSuccess: async () => {
      await invalidateAll();
      Alert.alert('Published', 'Announcement is now live for the target audience on Web and App.');
    },
    onError: error => {
      Alert.alert('Publish failed', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const scheduleDraftMutation = useMutation({
    mutationFn: ({ ann, at }: { ann: ServerAnnouncementRecord; at: string }) =>
      scheduleAnnouncement(ann.id, at, ann.version),
    onSuccess: async () => {
      setScheduleTarget(null);
      await invalidateAll();
      Alert.alert('Scheduled', 'Announcement has been scheduled.');
    },
    onError: error => {
      Alert.alert('Schedule failed', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const cancelScheduleMutation = useMutation({
    mutationFn: (ann: ServerAnnouncementRecord) => cancelAnnouncementSchedule(ann.id, ann.version),
    onSuccess: async () => {
      await invalidateAll();
      Alert.alert('Schedule cancelled', 'Announcement moved back to Draft.');
    },
    onError: error => {
      Alert.alert('Action failed', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (ann: ServerAnnouncementRecord) => deleteAnnouncement(ann.id, ann.version),
    onSuccess: async () => {
      setOpenAnnId(null);
      await invalidateAll();
      Alert.alert('Deleted', 'Announcement moved to Trash.');
    },
    onError: error => {
      Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const remindMutation = useMutation({
    mutationFn: ({ ann, message }: { ann: ServerAnnouncementRecord; message?: string }) =>
      remindUnreadRecipients(
        ann.id,
        (ann.channels.filter(c => c === 'App' || c === 'Email' || c === 'WhatsApp') as AnnouncementChannel[]) || ['App'],
        message,
      ),
    onSuccess: async () => {
      setRemindTarget(null);
      setRemindMsg('');
      await invalidateAll();
      Alert.alert('Reminder queued', 'Nudge sent to unread recipients.');
    },
    onError: error => {
      Alert.alert('Could not send reminder', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  function resetCompose() {
    setEditingAnn(null);
    setTitle('');
    setBody('');
    setAudienceType('all');
    setAudienceRoleIds([]);
    setAudienceOfficeIds([]);
    setAudienceUserIds([]);
    setPeopleSearch('');
    setChannels(['App', 'Email', 'WhatsApp']);
    setSendWhen('now');
    setScheduledAtInput(defaultFutureScheduleInput());
    setUploadedFiles([]);
  }

  function openComposeForNew() {
    resetCompose();
    setShowCompose(true);
  }

  function openEditCompose(ann: ServerAnnouncementRecord) {
    setEditingAnn(ann);
    setTitle(ann.title);
    setBody(ann.content);
    setAudienceType((ann.audienceType as AnnouncementAudienceType) || 'all');
    setAudienceRoleIds(ann.audienceRoleIds || []);
    setAudienceOfficeIds(ann.audienceOfficeIds || []);
    setAudienceUserIds(ann.audienceUserIds || []);
    const validChans = (ann.channels || []).filter(
      (c): c is AnnouncementChannel => c === 'App' || c === 'Email' || c === 'WhatsApp',
    );
    setChannels(validChans.length ? validChans : ['App']);
    setSendWhen(ann.status === 'scheduled' ? 'schedule' : 'draft');
    setScheduledAtInput(
      ann.scheduledAt ? ann.scheduledAt.slice(0, 16).replace('T', ' ') : defaultFutureScheduleInput(),
    );
    setUploadedFiles(detailMetricsQuery.data?.files || []);
    setOpenAnnId(null);
    setShowCompose(true);
  }

  const pickAndUploadPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow photo library access to attach a file.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      setUploadingFile(true);
      const uploaded = await uploadAnnouncementAttachment({
        uri: asset.uri,
        name: asset.fileName || `announcement_${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
      });
      setUploadedFiles(prev => [...prev, uploaded]);
    } catch (error) {
      Alert.alert('Upload failed', error instanceof Error ? error.message : 'Could not upload file.');
    } finally {
      setUploadingFile(false);
    }
  };

  const toggleChan = (c: AnnouncementChannel) => {
    setChannels(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]));
  };

  const toggleIdInList = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  };

  const authorNameFor = (ann: ServerAnnouncementRecord) => {
    const emp =
      (ann.ownerId ? empByUserId.get(ann.ownerId) : undefined) ||
      (ann.createdBy ? empByUserId.get(ann.createdBy) : undefined);
    return emp?.fullName || emp?.name || 'Admin team';
  };

  const openFilesList = detailMetricsQuery.data?.files ?? [];

  return (
    <View style={styles.screen}>
      <V101Header title="Announcements" showBack onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching}
            onRefresh={() => void listQuery.refetch()}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'Announcements']} />
        <View style={{ marginBottom: 8 }}>
          <SearchBar value={annQuery} onChangeText={setAnnQuery} placeholder="Search announcements…" />
        </View>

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
          </>
        ) : (
          <>
            <Text style={styles.sub}>Create, schedule and publish once across Web, App, Email and WhatsApp.</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {([
                ['all', `All (${announcements.length})`],
                ['published', 'Published'],
                ['scheduled', 'Scheduled'],
                ['draft', 'Drafts'],
              ] as Array<[ServerStatusFilter, string]>).map(([k, lab]) => (
                <FilterChip
                  key={k}
                  label={lab}
                  active={statusFilter === k}
                  onPress={() => setStatusFilter(k)}
                />
              ))}
            </ScrollView>
          </>
        )}

        {listQuery.isPending ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.sub}>Loading announcements…</Text>
          </View>
        ) : listQuery.isError ? (
          <V101Card style={{ marginTop: 10 }}>
            <Text style={styles.name}>Unable to load announcements</Text>
            <Text style={[styles.sub, { marginBottom: 10 }]}>{listQuery.error.message}</Text>
            <PrimaryButton small label="Retry" icon="refresh-cw" onPress={() => void listQuery.refetch()} />
          </V101Card>
        ) : visibleAnnouncements.length === 0 ? (
          <V101Card style={{ marginTop: 10 }}>
            <Text style={styles.emptyTxt}>
              {isAdmin
                ? 'No announcements match this filter yet. Tap New to post one.'
                : 'No published announcements for you right now.'}
            </Text>
          </V101Card>
        ) : (
          visibleAnnouncements.map(ann => {
            const st = statusTagMeta(ann.status);
            const isPublished = String(ann.status).toLowerCase() === 'published';
            const readAt = localReads[ann.id];
            const author = authorNameFor(ann);
            const timestamp = formatServerTimestamp(ann.publishedAt || ann.scheduledAt || ann.createdAt);
            const audSummary = formatAudienceSummary(ann, lookups);

            return (
              <Pressable key={ann.id} onPress={() => setOpenAnnId(ann.id)}>
                <V101Card
                  highlight={isPublished && !readAt && !isAdmin}
                  accentLeft={isPublished && !readAt ? Colors.primary : st.tone === 'gld' ? Colors.gold : undefined}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.annTitle}>{ann.title}</Text>
                    <TagPill label={st.label} tone={st.tone} />
                  </View>

                  <Text style={styles.sub}>{`${author} · ${timestamp} · ${audSummary}`}</Text>

                  <Text style={styles.annBody} numberOfLines={isAdmin ? 2 : 4}>
                    {ann.content}
                  </Text>

                  <View style={styles.chanTagRow}>
                    {(ann.channels || []).map(c => (
                      <TagPill key={c} label={String(c)} tone="blue" />
                    ))}
                    {ann.attachmentIds?.length ? (
                      <TagPill
                        label={`${ann.attachmentIds.length} attachment${ann.attachmentIds.length > 1 ? 's' : ''}`}
                        tone="gry"
                      />
                    ) : null}
                  </View>

                  {isPublished ? (
                    <View style={styles.cardFooterRow}>
                      {readAt ? (
                        <TagPill label="✓ Read receipt recorded" tone="grn" />
                      ) : (
                        <PrimaryButton
                          small
                          icon="check"
                          label={markReadMutation.isPending ? 'Recording…' : 'Mark as read'}
                          disabled={markReadMutation.isPending}
                          onPress={() => markReadMutation.mutate(ann)}
                        />
                      )}
                      {isAdmin ? (
                        <Text style={[styles.sub, { color: Colors.primary, fontFamily: FontFamily.semibold }]}>
                          View receipts ›
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </V101Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {isAdmin ? <FloatingFab label="New" onPress={openComposeForNew} /> : null}

      {/* Announcement Detail & Read-Receipts Modal */}
      <Modal visible={!!openAnn} animationType="slide" onRequestClose={() => setOpenAnnId(null)}>
        {openAnn ? (
          <View style={styles.screen}>
            <V101Header title="Announcement" showBack onBack={() => setOpenAnnId(null)} />
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              refreshControl={
                <RefreshControl
                  refreshing={detailMetricsQuery.isRefetching}
                  onRefresh={() => void detailMetricsQuery.refetch()}
                />
              }
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.modalTitle, { flex: 1 }]}>{openAnn.title}</Text>
                <TagPill label={statusTagMeta(openAnn.status).label} tone={statusTagMeta(openAnn.status).tone} />
              </View>
              <Text style={styles.sub}>
                {`${authorNameFor(openAnn)} · ${formatServerTimestamp(openAnn.publishedAt || openAnn.scheduledAt || openAnn.createdAt)}`}
              </Text>
              <Text style={styles.sub}>{`Audience: ${formatAudienceSummary(openAnn, lookups)}`}</Text>

              <V101Card style={{ marginTop: 10 }}>
                <Text style={styles.annBody}>{openAnn.content}</Text>
                <View style={styles.chanTagRow}>
                  {(openAnn.channels || []).map(c => (
                    <TagPill key={c} label={String(c)} tone="blue" />
                  ))}
                </View>

                {openFilesList.length > 0 ? (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    <Text style={styles.label}>Attachments</Text>
                    {openFilesList.map(f => (
                      <Pressable
                        key={f.id}
                        style={styles.fileChip}
                        onPress={() => setPreviewImageUrl(getFilePreviewSource(f.id))}
                      >
                        <Feather name="paperclip" size={13} color={Colors.primary} />
                        <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>
                          {f.originalName || f.name || `File ${f.id.slice(0, 6)}`}
                        </Text>
                        <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.primary }}>
                          Preview
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </V101Card>

              {/* Mark as read action when published */}
              {String(openAnn.status).toLowerCase() === 'published' ? (
                <View style={{ marginBottom: 12 }}>
                  {localReads[openAnn.id] ? (
                    <V101Card highlight accentLeft={Colors.green}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.name}>You acknowledged / read this announcement</Text>
                        <TagPill label="✓ Read" tone="grn" />
                      </View>
                      <Text style={styles.sub}>{`Recorded ${formatServerTimestamp(localReads[openAnn.id])}`}</Text>
                    </V101Card>
                  ) : (
                    <PrimaryButton
                      icon="check"
                      label={markReadMutation.isPending ? 'Recording receipt…' : 'Mark as read / Acknowledge'}
                      disabled={markReadMutation.isPending}
                      onPress={() => markReadMutation.mutate(openAnn)}
                    />
                  )}
                </View>
              ) : null}

              {/* Admin Controls by Status */}
              {isAdmin ? (
                <View style={{ gap: 8, marginBottom: 12 }}>
                  {String(openAnn.status).toLowerCase() === 'draft' ? (
                    <>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <PrimaryButton
                          icon="send"
                          label={publishDraftMutation.isPending ? 'Publishing…' : 'Publish now'}
                          disabled={publishDraftMutation.isPending}
                          onPress={() => publishDraftMutation.mutate(openAnn)}
                          style={{ flex: 1 }}
                        />
                        <PrimaryButton
                          variant="outline"
                          icon="clock"
                          label="Schedule"
                          onPress={() => {
                            setScheduleTargetAt(defaultFutureScheduleInput());
                            setScheduleTarget(openAnn);
                          }}
                          style={{ flex: 1 }}
                        />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <PrimaryButton
                          variant="outline"
                          icon="edit-2"
                          label="Edit draft"
                          onPress={() => openEditCompose(openAnn)}
                          style={{ flex: 1 }}
                        />
                        <PrimaryButton
                          variant="danger"
                          icon="trash-2"
                          label="Delete"
                          onPress={() =>
                            Alert.alert('Delete announcement?', 'This draft will be moved to Trash.', [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(openAnn) },
                            ])
                          }
                          style={{ flex: 1 }}
                        />
                      </View>
                    </>
                  ) : null}

                  {String(openAnn.status).toLowerCase() === 'scheduled' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <PrimaryButton
                        icon="send"
                        label="Publish now"
                        disabled={publishDraftMutation.isPending}
                        onPress={() => publishDraftMutation.mutate(openAnn)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        variant="outline"
                        icon="x-circle"
                        label="Cancel schedule"
                        disabled={cancelScheduleMutation.isPending}
                        onPress={() => cancelScheduleMutation.mutate(openAnn)}
                        style={{ flex: 1 }}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Admin Live Delivery & Read Receipts Tracking */}
              {isAdmin && String(openAnn.status).toLowerCase() === 'published' ? (
                detailMetricsQuery.isPending ? (
                  <View style={styles.centerBox}>
                    <ActivityIndicator color={Colors.primary} size="small" />
                    <Text style={styles.sub}>Loading delivery & read receipts…</Text>
                  </View>
                ) : receiptSummary ? (
                  <>
                    <SectionLabel right={`${receiptSummary.readPercent}% read`}>
                      Delivery & read receipts
                    </SectionLabel>
                    <V101Card>
                      <View style={styles.rowBetween}>
                        <Text style={styles.name}>Read receipts (App & Web)</Text>
                        <Text style={styles.name}>
                          {`${receiptSummary.readCount} / ${receiptSummary.totalRecipients}`}
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${receiptSummary.readPercent}%`, backgroundColor: Colors.primary },
                          ]}
                        />
                      </View>

                      {receiptSummary.channelStats
                        .filter(cs => cs.enabled)
                        .map(cs => {
                          const pct =
                            cs.total > 0 ? Math.round((cs.deliveredCount / cs.total) * 100) : 0;
                          return (
                            <View key={cs.channel} style={{ marginTop: 10 }}>
                              <View style={styles.rowBetween}>
                                <Text style={styles.sub}>{`${cs.channel} delivered`}</Text>
                                <Text style={styles.sub}>
                                  {`${cs.deliveredCount} / ${cs.total}${cs.failedCount ? ` · ${cs.failedCount} failed` : ''}`}
                                </Text>
                              </View>
                              <View style={styles.barTrack}>
                                <View style={[styles.barFill, { width: `${pct}%` }]} />
                              </View>
                            </View>
                          );
                        })}

                      {receiptSummary.unreadCount > 0 ? (
                        <PrimaryButton
                          small
                          variant="outline"
                          icon="bell"
                          label={`Remind ${receiptSummary.unreadCount} unread recipient${receiptSummary.unreadCount > 1 ? 's' : ''}`}
                          onPress={() => {
                            setRemindMsg('');
                            setRemindTarget(openAnn);
                          }}
                          style={{ marginTop: 12 }}
                        />
                      ) : null}
                    </V101Card>

                    <SectionLabel right="App · Email · WA">
                      {`Recipients (${receiptSummary.totalRecipients})`}
                    </SectionLabel>
                    <V101Card style={{ paddingVertical: 4 }}>
                      {receiptSummary.recipients.length === 0 ? (
                        <Text style={styles.emptyTxt}>No recipients recorded for this announcement.</Text>
                      ) : (
                        receiptSummary.recipients.map((rec, idx) => {
                          const sym = (st: RecipientReceiptItemState) =>
                            st === 'read' ? '✓✓' : st === 'delivered' ? '✓' : st === 'failed' ? '✕' : st === 'pending' ? '•' : '—';
                          return (
                            <View
                              key={rec.employeeId}
                              style={[
                                styles.recRow,
                                idx === receiptSummary.recipients.length - 1 && { borderBottomWidth: 0 },
                              ]}
                            >
                              <AvatarCircle name={rec.fullName} size={26} color={Colors.primary} />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.name}>{rec.fullName}</Text>
                                <Text style={styles.sub}>
                                  {rec.readAt ? `Read ${formatServerTimestamp(rec.readAt)}` : 'Unread'}
                                </Text>
                              </View>
                              <Text
                                style={{
                                  fontFamily: FontFamily.monoMedium,
                                  fontSize: 11,
                                  color: rec.readAt ? Colors.green : Colors.textMuted,
                                }}
                              >
                                {`${sym(rec.channelState.App)} · ${sym(rec.channelState.Email)} · ${sym(rec.channelState.WhatsApp)}`}
                              </Text>
                            </View>
                          );
                        })
                      )}
                      <Text style={[styles.sub, { marginTop: 6, marginBottom: 4 }]}>
                        ✓✓ read · ✓ delivered · • queued · ✕ failed · — channel off
                      </Text>
                    </V101Card>
                  </>
                ) : null
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Admin Compose / Edit Modal */}
      <Modal
        visible={showCompose}
        animationType="slide"
        onRequestClose={() => {
          setShowCompose(false);
          resetCompose();
        }}
      >
        <View style={styles.screen}>
          <V101Header
            title={editingAnn ? 'Edit announcement' : 'New announcement'}
            showBack
            onBack={() => {
              setShowCompose(false);
              resetCompose();
            }}
          />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Office closed on 25 Dec"
            />

            <Text style={styles.label}>Message *</Text>
            <TextInput
              style={[styles.input, { minHeight: 96, textAlignVertical: 'top' }]}
              value={body}
              onChangeText={setBody}
              placeholder="Write the announcement for team members…"
              multiline
            />

            <SectionLabel>Attachment (optional)</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <PrimaryButton
                small
                variant="outline"
                icon="image"
                label={uploadingFile ? 'Uploading…' : 'Attach image'}
                disabled={uploadingFile}
                onPress={() => void pickAndUploadPhoto()}
              />
            </View>
            {uploadedFiles.length > 0 ? (
              <View style={{ gap: 6, marginBottom: 8 }}>
                {uploadedFiles.map(f => (
                  <View key={f.id} style={styles.fileChip}>
                    <Feather name="paperclip" size={13} color={Colors.primary} />
                    <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>
                      {f.originalName || f.name || f.id}
                    </Text>
                    <Pressable onPress={() => setUploadedFiles(prev => prev.filter(x => x.id !== f.id))}>
                      <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.red }}>
                        Remove
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            <SectionLabel>Who gets it *</SectionLabel>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {([
                ['all', 'Everyone'],
                ['roles', 'By role'],
                ['offices', 'By office'],
                ['people', 'People'],
              ] as Array<[AnnouncementAudienceType, string]>).map(([mode, label]) => (
                <FilterChip
                  key={mode}
                  label={label}
                  active={audienceType === mode}
                  onPress={() => setAudienceType(mode)}
                />
              ))}
            </ScrollView>

            {audienceType === 'roles' ? (
              <View style={styles.wrapChips}>
                {lookups.roles.map(r => (
                  <FilterChip
                    key={r.id}
                    label={r.name}
                    active={audienceRoleIds.includes(r.id)}
                    onPress={() => toggleIdInList(audienceRoleIds, r.id, setAudienceRoleIds)}
                  />
                ))}
              </View>
            ) : null}

            {audienceType === 'offices' ? (
              <View style={styles.wrapChips}>
                {lookups.offices.map(o => (
                  <FilterChip
                    key={o.id}
                    label={o.name}
                    active={audienceOfficeIds.includes(o.id)}
                    onPress={() => toggleIdInList(audienceOfficeIds, o.id, setAudienceOfficeIds)}
                  />
                ))}
              </View>
            ) : null}

            {audienceType === 'people' ? (
              <View style={{ marginBottom: 8 }}>
                <TextInput
                  style={[styles.input, { marginBottom: 8 }]}
                  value={peopleSearch}
                  onChangeText={setPeopleSearch}
                  placeholder="Filter team members by name…"
                />
                <View style={styles.wrapChips}>
                  {filteredPickerEmployees.slice(0, 18).map(emp => (
                    <FilterChip
                      key={emp.id}
                      label={emp.fullName || emp.workEmail || emp.id}
                      active={audienceUserIds.includes(emp.id)}
                      onPress={() => toggleIdInList(audienceUserIds, emp.id, setAudienceUserIds)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <Text style={styles.sub}>
              {`${composeRecipientPreviewCount} ${composeRecipientPreviewCount === 1 ? 'person' : 'people'} will receive this on Web & App`}
            </Text>

            <SectionLabel>Send on *</SectionLabel>
            <V101Card style={{ paddingVertical: 4 }}>
              {([
                ['App', 'Push + card in Web & App'],
                ['Email', 'Work email notification'],
                ['WhatsApp', 'Business WhatsApp template'],
              ] as Array<[AnnouncementChannel, string]>).map(([c, desc], idx) => (
                <View key={c} style={[styles.switchRow, idx === 2 && { borderBottomWidth: 0 }]}>
                  <View>
                    <Text style={styles.name}>{c}</Text>
                    <Text style={styles.sub}>{desc}</Text>
                  </View>
                  <Switch
                    value={channels.includes(c)}
                    onValueChange={() => toggleChan(c)}
                    trackColor={{ true: Colors.primary, false: Colors.border }}
                  />
                </View>
              ))}
            </V101Card>

            <SectionLabel>When & Preview</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              <FilterChip label="Send now" active={sendWhen === 'now'} onPress={() => setSendWhen('now')} />
              <FilterChip label="Schedule" active={sendWhen === 'schedule'} onPress={() => setSendWhen('schedule')} />
              <FilterChip label="Save draft" active={sendWhen === 'draft'} onPress={() => setSendWhen('draft')} />
            </View>

            {sendWhen === 'schedule' ? (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.label}>Schedule date & time (YYYY-MM-DD HH:MM)</Text>
                <TextInput
                  style={styles.input}
                  value={scheduledAtInput}
                  onChangeText={setScheduledAtInput}
                  placeholder="2026-12-28 09:00"
                />
              </View>
            ) : null}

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
              {renderChannelPreviewBox(
                title || 'Your title',
                body || 'Your message appears here.',
                true,
                prevChan,
                channels.includes(prevChan === 'app' ? 'App' : prevChan === 'mail' ? 'Email' : 'WhatsApp'),
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton
                variant="outline"
                label={submitComposeMutation.isPending ? 'Saving…' : 'Save draft'}
                disabled={submitComposeMutation.isPending}
                onPress={() => {
                  const err = validateAnnouncementCompose({
                    title,
                    body,
                    audienceType,
                    roleIds: audienceRoleIds,
                    officeIds: audienceOfficeIds,
                    userIds: audienceUserIds,
                    channels,
                    mode: 'draft',
                    scheduledAt: scheduledAtInput,
                  });
                  if (err) {
                    Alert.alert('Check required fields', err);
                    return;
                  }
                  submitComposeMutation.mutate({ mode: 'draft' });
                }}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                icon="send"
                label={
                  submitComposeMutation.isPending
                    ? 'Sending…'
                    : sendWhen === 'now'
                    ? 'Publish now'
                    : sendWhen === 'schedule'
                    ? 'Schedule'
                    : 'Save draft'
                }
                disabled={submitComposeMutation.isPending}
                onPress={() => {
                  const err = validateAnnouncementCompose({
                    title,
                    body,
                    audienceType,
                    roleIds: audienceRoleIds,
                    officeIds: audienceOfficeIds,
                    userIds: audienceUserIds,
                    channels,
                    mode: sendWhen,
                    scheduledAt: scheduledAtInput,
                  });
                  if (err) {
                    Alert.alert('Check required fields', err);
                    return;
                  }
                  submitComposeMutation.mutate({ mode: sendWhen });
                }}
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Schedule Draft Modal */}
      <Modal visible={!!scheduleTarget} transparent animationType="slide" onRequestClose={() => setScheduleTarget(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.modalTitle}>Schedule announcement</Text>
            <Text style={styles.sub}>{scheduleTarget?.title}</Text>
            <Text style={styles.label}>Future date & time (YYYY-MM-DD HH:MM)</Text>
            <TextInput
              style={styles.input}
              value={scheduleTargetAt}
              onChangeText={setScheduleTargetAt}
              placeholder="2026-12-28 09:00"
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <PrimaryButton variant="outline" label="Cancel" onPress={() => setScheduleTarget(null)} style={{ flex: 1 }} />
              <PrimaryButton
                label={scheduleDraftMutation.isPending ? 'Scheduling…' : 'Confirm'}
                disabled={scheduleDraftMutation.isPending}
                onPress={() => {
                  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(scheduleTargetAt.trim())) {
                    Alert.alert('Invalid date & time', 'Enter future date & time as YYYY-MM-DD HH:MM.');
                    return;
                  }
                  if (scheduleTarget) {
                    scheduleDraftMutation.mutate({ ann: scheduleTarget, at: scheduleTargetAt });
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Remind Unread Modal */}
      <Modal visible={!!remindTarget} transparent animationType="slide" onRequestClose={() => setRemindTarget(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.modalTitle}>Remind unread recipients</Text>
            <Text style={styles.sub}>{remindTarget?.title}</Text>
            <Text style={styles.label}>Custom reminder note (optional)</Text>
            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
              value={remindMsg}
              onChangeText={setRemindMsg}
              placeholder="Please read and acknowledge this announcement in Grid."
              multiline
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <PrimaryButton variant="outline" label="Cancel" onPress={() => setRemindTarget(null)} style={{ flex: 1 }} />
              <PrimaryButton
                icon="bell"
                label={remindMutation.isPending ? 'Sending…' : 'Send reminder'}
                disabled={remindMutation.isPending}
                onPress={() =>
                  remindTarget &&
                  remindMutation.mutate({ ann: remindTarget, message: remindMsg })
                }
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Attachment Image Preview Modal */}
      <Modal visible={!!previewImageUrl} transparent animationType="fade" onRequestClose={() => setPreviewImageUrl(null)}>
        <View style={styles.imgBackdrop}>
          <Pressable style={styles.imgCloseBtn} onPress={() => setPreviewImageUrl(null)}>
            <Feather name="x" size={20} color="#FFF" />
          </Pressable>
          {previewImageUrl ? (
            <Image source={previewImageUrl} style={styles.imgPreview} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>

      {/* Member Arrival Preview Modal */}
      <Modal visible={showArrivalPrev} animationType="slide" onRequestClose={() => setShowArrivalPrev(false)}>
        <View style={styles.screen}>
          <V101Header title="How it arrives" showBack onBack={() => setShowArrivalPrev(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.sub}>{`One announcement, three channels — what ${user?.displayName || 'you'} see.`}</Text>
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
            {renderChannelPreviewBox(
              announcements[0]?.title || 'Company Announcement',
              announcements[0]?.content || 'Announcements from Admin appear in Grid Web, App push notifications, Email and WhatsApp.',
              true,
              prevChan,
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

type RecipientReceiptItemState = 'read' | 'delivered' | 'pending' | 'failed' | 'off';

// ─── DEV Preview Screen (Preserved Offline Demo) ──────────────────────────────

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

function PreviewAnnouncementsScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';
  const me = personForRole(user?.role.key);

  const { anns, createAnnouncement, ackAnnouncement } = useV101Store();

  const [statusFilter, setStatusFilter] = useState<PreviewStatusFilter>('all');
  const [annQuery, setAnnQuery] = useState('');
  const [openAnnId, setOpenAnnId] = useState<string | null>(null);
  const [showCompose, setShowCompose] = useState(false);
  const [showArrivalPrev, setShowArrivalPrev] = useState(false);
  const [prevChan, setPrevChan] = useState<PreviewChannel>('app');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audMode, setAudMode] = useState<V101Announcement['aud']['mode']>('all');
  const [audRoles, setAudRoles] = useState<string[]>(['Manager', 'Member']);
  const [channels, setChannels] = useState<Array<'App' | 'Email' | 'WhatsApp'>>(['App', 'Email', 'WhatsApp']);
  const [pinTop, setPinTop] = useState(false);
  const [reqAck, setReqAck] = useState(true);
  const [sendWhen, setSendWhen] = useState<'now' | 'later'>('now');

  const openAnn = useMemo(() => anns.find(a => a.id === openAnnId) || null, [anns, openAnnId]);

  const memberAnns = useMemo(() => {
    const q = annQuery.trim().toLowerCase();
    return anns
      .filter(a => a.st === 'Sent' && getRecipients(a.aud).includes(me.n))
      .filter(a => !q || `${a.title} ${a.body || ''}`.toLowerCase().includes(q))
      .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0));
  }, [anns, me.n, annQuery]);

  const adminAnns = useMemo(() => {
    const q = annQuery.trim().toLowerCase();
    return (statusFilter === 'all' ? anns : anns.filter(a => a.st === statusFilter))
      .filter(a => !q || `${a.title} ${a.body || ''}`.toLowerCase().includes(q));
  }, [anns, statusFilter, annQuery]);

  const isAcked = (a: V101Announcement, personName: string) =>
    Boolean(a.acks?.[personName] || (a.ack && !a.noack?.includes(personName) && a.st === 'Sent'));

  const toggleChan = (c: 'App' | 'Email' | 'WhatsApp') => {
    setChannels(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]));
  };

  const composeAud: V101Announcement['aud'] =
    audMode === 'roles' ? { mode: 'roles', v: audRoles } : { mode: 'all', v: [] };

  const handlePublish = (asDraft = false) => {
    const err = validateAnnouncementCompose({
      title,
      body,
      audienceType: audMode === 'roles' ? 'roles' : 'all',
      roleIds: audRoles,
      officeIds: [],
      userIds: [],
      channels,
      mode: asDraft ? 'draft' : sendWhen === 'later' ? 'schedule' : 'now',
      scheduledAt: '2026-12-04 09:00',
    });
    if (err) {
      Alert.alert('Missing fields', err);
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

  return (
    <View style={styles.screen}>
      <V101Header title="Announcements" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Announcements']} />
        <View style={{ marginBottom: 8 }}>
          <SearchBar value={annQuery} onChangeText={setAnnQuery} placeholder="Search announcements…" />
        </View>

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
          <>
            <Text style={styles.sub}>Post once — app, email and WhatsApp together.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {([
                ['all', 'All'],
                ['Sent', 'Sent'],
                ['Scheduled', 'Scheduled'],
                ['Draft', 'Drafts'],
              ] as Array<[PreviewStatusFilter, string]>).map(([k, lab]) => (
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

            <SectionLabel>Who gets it *</SectionLabel>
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
              {renderChannelPreviewBox(title || 'Your title', body || 'Your message appears here.', reqAck, prevChan)}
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
            {renderChannelPreviewBox(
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
  centerBox: { paddingVertical: 28, alignItems: 'center', gap: 8 },
  chipRow: { flexDirection: 'row', gap: 6, marginVertical: 10 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  annTitle: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text, flex: 1 },
  annBody: { fontFamily: FontFamily.regular, fontSize: 12.5, lineHeight: 19, color: Colors.text, marginTop: 6 },
  chanTagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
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
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cream,
  },
  emptyTxt: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    paddingVertical: 14,
    textAlign: 'center',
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
  backdrop: { flex: 1, backgroundColor: 'rgba(15,24,20,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: 28,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  imgBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  imgCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  imgPreview: { width: '100%', height: '80%' },
});
