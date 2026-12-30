import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../auth/store';
import { canManageTeam, hasModuleAccess } from '../../auth/roles';
import { isValidIsoDate } from '../../utils/validation';
import {
  Colors,
  FontFamily,
  Radius,
  formatDM,
  formatLakhCrore,
  inr,
} from '../theme';
import { V101Header } from './V101Header';
import { WhatsappSendSheet } from '../WhatsappSendSheet';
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
import { InteractiveSiteMap } from './InteractiveSiteMap';
import { SiteCheckinMapCanvas } from './V101MapCanvas';
import { VisitMediaComposer } from './VisitMediaSection';
import { createComment } from '../../services/collaboration';
import {
  extractMentionedEmployees,
  notifyCommentMentions,
  notifyLeadAssigned,
  notifyLeadStageChanged,
} from '../../services/notificationEvents';
import { uploadUploadedFile } from '../../services/files';
import { queueRawGpsSample, syncAllLocationQueues } from '../../field-activity/tracking';
import {
  enqueueFieldAction,
  isRetryableOfflineError,
  type OfflineMediaDraft,
} from '../../field-activity/offlineQueue';
import { calcIndustrialEstimate, calcRetailLead, calcTeaasLead, cadenceDays } from '../../v101/calcs';
import { personForRole, useV101Store, V101_OPTIONS, V101_PEOPLE, V101_TODAY } from '../../v101/store';
import { usePreviewStore } from '../../mocks/preview-store';
import type { CommentItem, LeadStage } from '../../v101/types';
import { request } from '../../lib/api';
import { createTask } from '../../services/tasks';
import {
  addCommentReaction,
  addDaysIso,
  createLeadComment,
  createLeadContactLog,
  createLeadReminder,
  deleteLead,
  formatEquipSummary,
  formatShortDay,
  getLead,
  getLeadReferenceLookups,
  getLeadScore,
  getLeadTimeline,
  listLeadComments,
  listLeadContactLogs,
  listLeadFollowUps,
  listLeadReminders,
  listLeadVisits,
  removeCommentReaction,
  resolveArchivedLeadMasterOptions,
  scoreBreakdownRows,
  segmentForLeadTypeId,
  toNumber,
  updateLeadFollowUp,
  updateLeadOwner,
  updateLeadSiteLocation,
  updateLeadStage,
  type ServerComment,
} from '../../services/leads';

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
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewLeadDetailView id={id} /> : <ServerLeadDetailView id={id} />;
}

function ServerLeadDetailView({ id }: { id?: string }) {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const canDeleteLead = roleKey === 'ADMIN' || hasModuleAccess(permissions, roleKey, 'leads', 'delete');
  const canComments = hasModuleAccess(permissions, roleKey, 'comments');
  const canReminders = hasModuleAccess(permissions, roleKey, 'reminders');
  const canField = hasModuleAccess(permissions, roleKey, 'field');
  const canCreateTask = hasModuleAccess(permissions, roleKey, 'tasks', 'write');
  const client = useQueryClient();

  const leadQuery = useQuery({
    queryKey: ['lead', user?.id, id],
    queryFn: ({ signal }) => getLead(id!, signal),
    enabled: !!user?.id && !!id,
  });

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });

  const scoreQuery = useQuery({
    queryKey: ['lead-score', user?.id, id],
    queryFn: ({ signal }) => getLeadScore(id!, undefined, signal),
    enabled: !!user?.id && !!id,
    retry: false,
  });

  const followUpsQuery = useQuery({
    queryKey: ['lead-followups', user?.id, id],
    queryFn: ({ signal }) => listLeadFollowUps(id!, 1, signal),
    enabled: !!user?.id && !!id,
  });

  const contactLogsQuery = useQuery({
    queryKey: ['lead-contact-logs', user?.id, id],
    queryFn: ({ signal }) => listLeadContactLogs(id!, 1, signal),
    enabled: !!user?.id && !!id,
  });

  const timelineQuery = useQuery({
    queryKey: ['lead-timeline', user?.id, id],
    queryFn: ({ signal }) => getLeadTimeline(id!, 1, signal),
    enabled: !!user?.id && !!id,
  });

  const visitsQuery = useQuery({
    queryKey: ['lead-visits', user?.id, id],
    queryFn: ({ signal }) => listLeadVisits(id!, signal),
    enabled: !!user?.id && !!id && canField,
  });

  const commentsQuery = useQuery({
    queryKey: ['lead-comments', user?.id, id],
    queryFn: ({ signal }) => listLeadComments(id!, signal),
    enabled: !!user?.id && !!id && canComments,
  });

  const remindersQuery = useQuery({
    queryKey: ['lead-reminders', user?.id, id],
    queryFn: ({ signal }) => listLeadReminders(id!, signal),
    enabled: !!user?.id && !!id && canReminders,
  });

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [pendingStageId, setPendingStageId] = useState('');
  const [ownerSheetOpen, setOwnerSheetOpen] = useState(false);
  const [followUpModalOpen, setFollowUpModalOpen] = useState(false);
  const [fuDateInput, setFuDateInput] = useState('');
  const [fuNotesInput, setFuNotesInput] = useState('');
  const [remindOpen, setRemindOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [waSheetOpen, setWaSheetOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [actChannel, setActChannel] = useState<'Call' | 'Meeting' | 'Email' | 'Visit' | 'WhatsApp'>('Call');
  const [actNote, setActNote] = useState('');
  const [actSpokeTo, setActSpokeTo] = useState('');
  const [actFollowUp, setActFollowUp] = useState('');
  const [outsideReason, setOutsideReason] = useState('');
  const [visitOutcomeId, setVisitOutcomeId] = useState('');
  const [visitNextStepId, setVisitNextStepId] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [outcomeSheet, setOutcomeSheet] = useState(false);
  const [nextStepSheet, setNextStepSheet] = useState(false);
  const [awayReasonSheetOpen, setAwayReasonSheetOpen] = useState(false);
  const [visitObjResult, setVisitObjResult] = useState<'completed' | 'partial' | 'not_met'>('completed');
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number; accuracy: number; addr?: string } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [visitPhotos, setVisitPhotos] = useState<OfflineMediaDraft[]>([]);
  const [visitVoiceNote, setVisitVoiceNote] = useState<OfflineMediaDraft | null>(null);

  const lead = leadQuery.data?.data;
  const lookups = lookupsQuery.data;
  const baseOptions = lookups?.options;

  const archivedQuery = useQuery({
    queryKey: ['lead-archived-masters-detail', lead?.id, !!baseOptions],
    queryFn: ({ signal }) => resolveArchivedLeadMasterOptions(lead, baseOptions, signal),
    enabled: !!lead && !!baseOptions,
  });

  const options = useMemo(() => {
    if (!baseOptions) return undefined;
    const arch = archivedQuery.data;
    if (!arch || (!arch.extraPlants.length && !arch.extraEquipment.length && !arch.extraFuels.length)) {
      return baseOptions;
    }
    return {
      ...baseOptions,
      'plant-types': [...(baseOptions['plant-types'] || []), ...arch.extraPlants],
      'equipment-types': [...(baseOptions['equipment-types'] || []), ...arch.extraEquipment],
      fuels: [...(baseOptions.fuels || []), ...arch.extraFuels],
    };
  }, [baseOptions, archivedQuery.data]);

  const empNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of lookups?.employees || []) map.set(e.id, e.fullName);
    if (user?.id && user?.displayName && !map.has(user.id)) map.set(user.id, user.displayName);
    if (user?.employeeId && user?.displayName && !map.has(user.employeeId)) map.set(user.employeeId, user.displayName);
    return map;
  }, [lookups?.employees, user]);

  useEffect(() => {
    if (!visitOutcomeId && lookups?.visitOutcomes?.length) {
      setVisitOutcomeId(lookups.visitOutcomes[0].id);
    }
  }, [lookups, visitOutcomeId]);

  const activeVisitId = (visitsQuery.data?.data || []).find(v => !v.checkOutAt)?.id;
  const activeVisitCheckInAt = (visitsQuery.data?.data || []).find(v => !v.checkOutAt)?.checkInAt;

  useEffect(() => {
    if (!visitModalOpen || !activeVisitId || !activeVisitCheckInAt) return;
    const startMs = new Date(activeVisitCheckInAt).getTime();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [visitModalOpen, activeVisitId, activeVisitCheckInAt]);

  useEffect(() => {
    if (!visitModalOpen || activeVisitId) return;
    let cancelled = false;
    setGpsLoading(true);
    void readGpsCoords()
      .then(gps => {
        if (!cancelled) {
          setLiveGps({
            lat: gps.latitude,
            lng: gps.longitude,
            accuracy: gps.accuracyMetres,
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGpsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visitModalOpen, activeVisitId]);

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['lead', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-score', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-followups', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-contact-logs', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-timeline', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-visits', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-comments', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['lead-reminders', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['leads-board'] }),
      client.invalidateQueries({ queryKey: ['today'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  };

  const commentItems = useMemo<CommentItem[]>(() => {
    const raw = commentsQuery.data?.data || [];
    const byId = new Map<string, ServerComment>();
    raw.forEach(c => byId.set(c.id, c));
    const repliesByParent = new Map<string, CommentItem[]>();
    const mapOne = (c: ServerComment): CommentItem => {
      const author = (c.ownerId ? empNameById.get(c.ownerId) : undefined) || (c.createdBy ? empNameById.get(c.createdBy) : undefined) || 'Team member';
      const re: Record<string, string[]> = {};
      for (const r of c.reactions || []) {
        const who = (r.createdBy ? empNameById.get(r.createdBy) : undefined) || r.createdBy || 'User';
        re[r.code] = [...(re[r.code] || []), who];
      }
      return {
        id: c.id,
        by: author,
        at: formatShortDay(c.createdAt?.slice(0, 10)),
        text: c.text || '',
        internal: !!c.internal,
        re,
        rp: [],
      };
    };

    const roots: CommentItem[] = [];
    for (const c of raw) {
      if (c.parentCommentId && byId.has(c.parentCommentId)) {
        const arr = repliesByParent.get(c.parentCommentId) || [];
        arr.push(mapOne(c));
        repliesByParent.set(c.parentCommentId, arr);
      }
    }
    for (const c of raw) {
      if (!c.parentCommentId || !byId.has(c.parentCommentId)) {
        const item = mapOne(c);
        item.rp = repliesByParent.get(c.id) || [];
        roots.push(item);
      }
    }
    return roots;
  }, [commentsQuery.data, empNameById]);

  if (leadQuery.isPending) {
    return (
      <View style={styles.root}>
        <V101Header title="Lead" showBack showBell={false} />
        <View style={{ padding: 28, alignItems: 'center' }}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={[styles.emptyTxt, { marginTop: 10 }]}>Loading lead details…</Text>
        </View>
      </View>
    );
  }

  if (leadQuery.isError || !lead) {
    return (
      <View style={styles.root}>
        <V101Header title="Lead" showBack showBell={false} />
        <View style={{ padding: 20 }}>
          <Text style={{ fontFamily: FontFamily.bold, fontSize: 15, color: Colors.text, marginBottom: 6 }}>
            Unable to load lead
          </Text>
          <Text style={styles.emptyTxt}>
            {leadQuery.error instanceof Error ? leadQuery.error.message : 'Lead not found.'}
          </Text>
          <View style={{ marginTop: 12 }}>
            <PrimaryButton label="Try again" small onPress={() => void leadQuery.refetch()} />
          </View>
        </View>
      </View>
    );
  }

  const seg = segmentForLeadTypeId(options, lead.leadTypeId);
  const displayCode = lead.code || lead.id;
  const calc = scoreQuery.data?.data || lead.calculation || undefined;
  const score = Math.round(toNumber(calc?.score ?? lead.score, 0));
  const band = calc?.priorityBand || lead.priorityBand || 'Low';
  const stageName = options?.['lead-stages']?.find(s => s.id === lead.stageId)?.name || 'New';
  const sourceName = options?.['lead-sources']?.find(s => s.id === lead.sourceId)?.name || '—';
  const stateName = lookups?.states.find(s => s.id === lead.stateId)?.name || '';
  const plantName =
    seg === 'retail'
      ? options?.['retail-business-types']?.find(b => b.id === lead.retailBusinessTypeId)?.name || 'Retail'
      : options?.['plant-types']?.find(p => p.id === lead.plantTypeId)?.name || lead.otherPlantType || 'Industrial';
  const fuelName =
    options?.fuels?.find(f => f.id === lead.fuelId)?.name ||
    lead.otherFuel ||
    (lead.proposedFuelIds?.length
      ? lead.proposedFuelIds.map(fid => options?.fuels?.find(f => f.id === fid)?.name).filter(Boolean).join(', ')
      : '') ||
    '—';
  const equipDisplay = formatEquipSummary(lead, options);
  const ownerName = (lead.ownerId ? empNameById.get(lead.ownerId) : undefined) || 'Unassigned';
  const todayIso = lookups?.todayDate || new Date().toISOString().slice(0, 10);

  const isHigh = band === 'High';
  const heroBg = isHigh ? '#F9E4DC' : '#F6EFE1';
  const savMo = toNumber(calc?.monthlySavings, 0);
  const dealYr = toNumber(calc?.annualRevenue, 0);
  const cylMo = Math.round(toNumber(calc?.cylinderQuantity, 0));
  const kgMo = Math.round(toNumber(calc?.lpgKgPerMonth, 0));
  const co2YrT = Math.round((toNumber(calc?.co2AvoidedKg, 0) * 12) / 1000);
  const breakdown = scoreBreakdownRows(calc);
  const activeVisit = (visitsQuery.data?.data || []).find(v => !v.checkOutAt);
  const visitsList = visitsQuery.data?.data || [];
  const followUpsList = followUpsQuery.data?.data || [];
  const contactLogsList = contactLogsQuery.data?.data || [];
  const timelineList = timelineQuery.data?.data || [];
  const remindersList = remindersQuery.data?.data || [];

  const allStages = options?.['lead-stages'] || [];
  const pipelineStages = allStages.filter(s => !/on hold|lost/i.test(s.name || s.code || '')).slice(0, 7);
  const currentStageIdx = pipelineStages.findIndex(s => s.id === lead.stageId);
  const openStageModal = () => {
    setPendingStageId(lead.stageId || allStages[0]?.id || '');
    setStageModalOpen(true);
  };

  const estimate = (share = false) =>
    router.push({ pathname: '/(app)/leads/estimate', params: { id: lead.id, share: share ? '1' : '0' } } as never);

  async function readGpsCoords() {
    const Location = await import('expo-location');
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      throw new Error('Location permission denied.');
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return {
      latitude: Number(pos.coords.latitude.toFixed(6)),
      longitude: Number(pos.coords.longitude.toFixed(6)),
      accuracyMetres: pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : 15,
    };
  }

  async function handlePinSiteLocation() {
    setBusyAction(true);
    try {
      const gps = await readGpsCoords();
      await updateLeadSiteLocation(lead!.id, {
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyMetres: gps.accuracyMetres,
        address: [lead!.city, stateName].filter(Boolean).join(', ') || undefined,
        version: lead!.version,
      });
      await invalidateAll();
      Alert.alert('Site pinned', `GPS coordinates (${gps.latitude}, ${gps.longitude}) saved.`);
    } catch (err) {
      Alert.alert('Unable to pin site', err instanceof Error ? err.message : 'GPS unavailable.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleVisitCheckIn() {
    setBusyAction(true);
    let gps: { latitude: number; longitude: number; accuracyMetres: number } | null = null;
    try {
      gps = await readGpsCoords();
      if (lead!.siteLatitude == null || lead!.siteLongitude == null) {
        await updateLeadSiteLocation(lead!.id, {
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
          address: [lead!.city, stateName].filter(Boolean).join(', ') || undefined,
          version: lead!.version,
        });
      }
      const res = await request<{ data: { id: string } }>('/visits/check-in', {
        method: 'POST',
        body: JSON.stringify({
          leadId: lead!.id,
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
          outsideRadiusReason: outsideReason.trim() || undefined,
        }),
      });
      await queueRawGpsSample({
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyMetres: gps.accuracyMetres,
        visitId: res.data?.id,
      }).catch(() => undefined);
      void syncAllLocationQueues().catch(() => undefined);
      setOutsideReason('');
      await invalidateAll();
      Alert.alert('Checked in', `Site visit started for ${lead!.companyName}.`);
    } catch (err) {
      if (gps && isRetryableOfflineError(err)) {
        const clientVisitId = `cv_${Date.now().toString(36)}`;
        await enqueueFieldAction({
          kind: 'visit_checkin',
          title: `Site check-in · ${lead!.companyName}`,
          payload: {
            clientVisitId,
            leadId: lead!.id,
            checkInAt: new Date().toISOString(),
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMetres: gps.accuracyMetres,
            outsideRadiusReason: outsideReason.trim() || undefined,
          },
        });
        await queueRawGpsSample({
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
        }).catch(() => undefined);
        setOutsideReason('');
        setVisitModalOpen(false);
        Alert.alert('Saved offline', 'Site check-in queued locally and will sync when network returns.');
        return;
      }
      Alert.alert('Unable to check in', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleVisitCheckOut() {
    if (!activeVisit) return;
    if (!visitOutcomeId) {
      Alert.alert('Outcome required', 'Select the visit outcome before checking out.');
      return;
    }
    if (!visitNextStepId) {
      Alert.alert('Next step required', 'Choose the next step to enable check-out.');
      return;
    }
    setBusyAction(true);
    const gps = await readGpsCoords().catch(() => null);
    try {
      let version = toNumber((activeVisit as unknown as Record<string, unknown>).version, 1);
      const attachmentIds: string[] = [];
      for (const p of visitPhotos) {
        if (p.uploadedFileId) {
          attachmentIds.push(p.uploadedFileId);
          continue;
        }
        const up = await uploadUploadedFile({
          uri: p.uri,
          name: p.name,
          mimeType: p.mimeType,
          purpose: 'visit-photo',
          entityType: 'visits',
          entityId: activeVisit.id,
        });
        p.uploadedFileId = up.data.id;
        attachmentIds.push(up.data.id);
      }
      let voiceFileId: string | undefined;
      if (visitVoiceNote) {
        if (visitVoiceNote.uploadedFileId) {
          voiceFileId = visitVoiceNote.uploadedFileId;
        } else {
          const up = await uploadUploadedFile({
            uri: visitVoiceNote.uri,
            name: visitVoiceNote.name,
            mimeType: visitVoiceNote.mimeType,
            purpose: 'visit-voice-note',
            entityType: 'visits',
            entityId: activeVisit.id,
          });
          visitVoiceNote.uploadedFileId = up.data.id;
          voiceFileId = up.data.id;
        }
      }

      if (visitOutcomeId) {
        const res = await request<{ data: { version?: number } }>(`/visits/${encodeURIComponent(activeVisit.id)}/outcome`, {
          method: 'PATCH',
          body: JSON.stringify({
            outcomeId: visitOutcomeId,
            objectiveResult: visitObjResult,
            nextStepTypeId: visitNextStepId || undefined,
            notes: visitNotes.trim() || undefined,
            attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
            version,
          }),
        });
        version = res.data?.version || version + 1;
      }

      if (voiceFileId || attachmentIds.length > 0 || visitNotes.trim()) {
        await createComment({
          entityType: 'visits',
          entityId: activeVisit.id,
          text: visitNotes.trim() || (voiceFileId ? 'Voice note attached' : 'Visit photo attached'),
          attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
          voiceFileId,
        }).catch(() => undefined);
      }

      await request(`/visits/${encodeURIComponent(activeVisit.id)}/check-out`, {
        method: 'POST',
        body: JSON.stringify(
          gps
            ? { latitude: gps.latitude, longitude: gps.longitude, accuracyMetres: gps.accuracyMetres, version }
            : { locationUnavailableReason: 'GPS unavailable on check-out', version },
        ),
      });
      if (gps) {
        await queueRawGpsSample({
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
          visitId: activeVisit.id,
        }).catch(() => undefined);
        void syncAllLocationQueues().catch(() => undefined);
      }
      setVisitNotes('');
      setVisitPhotos([]);
      setVisitVoiceNote(null);
      setVisitModalOpen(false);
      await invalidateAll();
      Alert.alert('Visit completed', 'Site visit, notes, photos, and voice note saved.');
    } catch (err) {
      if (isRetryableOfflineError(err)) {
        await enqueueFieldAction({
          kind: 'visit_complete',
          title: `Visit checkout · ${lead!.companyName}`,
          payload: {
            visitId: activeVisit.id,
            leadId: lead!.id,
            version: toNumber((activeVisit as unknown as Record<string, unknown>).version, 1),
            outcomeId: visitOutcomeId,
            objectiveResult: visitObjResult,
            nextStepTypeId: visitNextStepId || undefined,
            notes: visitNotes.trim() || undefined,
            photos: visitPhotos,
            voiceNote: visitVoiceNote,
            latitude: gps?.latitude,
            longitude: gps?.longitude,
            accuracyMetres: gps?.accuracyMetres,
            locationUnavailableReason: gps ? undefined : 'GPS unavailable offline',
          },
        });
        setVisitNotes('');
        setVisitPhotos([]);
        setVisitVoiceNote(null);
        setVisitModalOpen(false);
        Alert.alert('Saved offline', 'Visit outcome, media, and check-out queued locally for sync.');
        return;
      }
      Alert.alert('Unable to check out', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleStageChange(newStageId: string) {
    setBusyAction(true);
    try {
      const prevStageId = lead!.stageId;
      const stageRes = await updateLeadStage(lead!.id, newStageId, lead!.version);
      if (newStageId !== prevStageId) {
        const nextStageName =
          options?.['lead-stages']?.find(s => s.id === newStageId)?.name ||
          stageRes?.data?.priorityBand ||
          'Updated';
        void notifyLeadStageChanged({
          leadId: lead!.id,
          companyName: lead!.companyName,
          stageName: nextStageName,
          ownerId: stageRes?.data?.ownerId ?? lead!.ownerId,
          employees: lookups?.employees || [],
          actorName: user?.displayName || 'Teammate',
          actorUserId: user?.id,
          actorEmployeeId: user?.employeeId,
          version: stageRes?.data?.version ?? lead!.version + 1,
        });
      }
      setStageModalOpen(false);
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to update stage', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleOwnerChange(newOwnerId: string) {
    setBusyAction(true);
    try {
      const prevOwnerId = lead!.ownerId || '';
      const ownerRes = await updateLeadOwner(lead!.id, newOwnerId || null, lead!.version);
      if (newOwnerId && newOwnerId !== prevOwnerId) {
        void notifyLeadAssigned({
          leadId: lead!.id,
          companyName: lead!.companyName,
          ownerId: newOwnerId,
          actorName: user?.displayName || 'Manager',
          actorUserId: user?.id,
          actorEmployeeId: user?.employeeId,
          version: ownerRes?.data?.version ?? lead!.version + 1,
        });
      }
      setOwnerSheetOpen(false);
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to reassign owner', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveFollowUp() {
    const cleanDate = fuDateInput.trim();
    if (!isValidIsoDate(cleanDate)) {
      Alert.alert('Invalid date', 'Enter a valid follow-up date as YYYY-MM-DD.');
      return;
    }
    setBusyAction(true);
    try {
      await updateLeadFollowUp(lead!.id, {
        followUpDate: cleanDate,
        notes: fuNotesInput.trim() || undefined,
        version: lead!.version,
      });
      setFollowUpModalOpen(false);
      setFuNotesInput('');
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to schedule follow-up', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLogActivity() {
    if (!actNote.trim()) {
      Alert.alert('Note required', 'Add what happened in this call or meeting.');
      return;
    }
    if (actFollowUp.trim() && !isValidIsoDate(actFollowUp.trim())) {
      Alert.alert('Invalid date', 'Next follow-up date must be YYYY-MM-DD.');
      return;
    }
    setBusyAction(true);
    try {
      const outcomeName = lookups?.visitOutcomes.find(o => o.id === visitOutcomeId)?.name;
      const nextStepName = lookups?.nextStepTypes.find(o => o.id === visitNextStepId)?.name;
      const summaryParts = [
        actSpokeTo.trim() ? `Spoke to ${actSpokeTo.trim()}` : null,
        nextStepName ? `Next: ${nextStepName}` : null,
        actNote.trim(),
      ].filter(Boolean);
      await createLeadContactLog(lead!.id, {
        channel: actChannel,
        outcome: outcomeName || undefined,
        notes: summaryParts.join(' · '),
        contactedAt: new Date().toISOString(),
      });
      if (/^\d{4}-\d{2}-\d{2}$/.test(actFollowUp.trim()) && actFollowUp.trim() !== lead!.followUpDate) {
        await updateLeadFollowUp(lead!.id, {
          followUpDate: actFollowUp.trim(),
          notes: nextStepName || undefined,
          version: lead!.version,
        }).catch(() => {});
      }
      setActNote('');
      setActivityOpen(false);
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to log activity', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateLinkedTask() {
    const assignee = lead!.ownerId || user?.employeeId || lookups?.employees?.[0]?.id;
    const priorityId =
      lookups?.taskPriorities.find(p =>
        new RegExp(band === 'High' ? 'high' : 'medium', 'i').test(p.name || p.code || ''),
      )?.id || lookups?.taskPriorities?.[0]?.id;
    if (!assignee || !priorityId) {
      Alert.alert('Task defaults missing', 'Please create the task from the Tasks tab.');
      return;
    }
    const defaultDue = lead!.followUpDate && lead!.followUpDate >= todayIso ? lead!.followUpDate : todayIso;
    setBusyAction(true);
    try {
      const res = await createTask({
        title: `${lead!.companyName} – Follow up`,
        assigneeIds: [assignee],
        priorityId,
        dueDate: defaultDue,
        leadId: lead!.id,
      });
      await invalidateAll();
      Alert.alert('Task created', `${res.data.title} scheduled for ${defaultDue}.`);
    } catch (err) {
      Alert.alert('Unable to create task', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  function confirmTrash() {
    Alert.alert('Move lead to Trash', `Move ${lead!.companyName} (${displayCode}) to Trash? Recoverable by Admin.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Trash',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteLead(lead!.id, lead!.version);
              await invalidateAll();
              router.replace('/(app)/leads' as never);
            } catch (err) {
              Alert.alert('Unable to delete lead', err instanceof Error ? err.message : 'Please try again.');
            }
          })();
        },
      },
    ]);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title={displayCode}
        showBack
        showBell={false}
        showMore
        onMore={() => setMoreMenuOpen(true)}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={leadQuery.isRefetching}
            onRefresh={() => void invalidateAll()}
            tintColor={Colors.primary}
          />
        }
      >
        <View style={[styles.hero, { backgroundColor: heroBg }]}>
          <BreadcrumbBar parts={['WORKSPACE', 'LEADS', displayCode]} />
          <SerifDisplay prefix={lead.companyName} size={25} />
          <View style={styles.badgeRow}>
            <TagPill label={stageName} tone={toneForStage(stageName as LeadStage)} />
            <TagPill label={`${band} · ${score}`} tone={toneForBand(band)} />
            <View style={styles.checkinChip}>
              <Feather name="map-pin" size={11} color={Colors.terracotta} />
              <Text style={styles.checkinChipTxt}>
                {visitsList.length} check-in{visitsList.length === 1 ? '' : 's'}
              </Text>
            </View>
            {lead.followUpDate ? (
              <Pressable
                onPress={() => {
                  setFuDateInput(lead.followUpDate || addDaysIso(todayIso, 2));
                  setFollowUpModalOpen(true);
                }}
              >
                <TagPill
                  label={
                    lead.followUpDate < todayIso
                      ? `Overdue ${formatDM(lead.followUpDate)}`
                      : `Next ${formatDM(lead.followUpDate)}`
                  }
                  tone={lead.followUpDate < todayIso ? 'ter' : 'grn'}
                />
              </Pressable>
            ) : null}
          </View>

          {pipelineStages.length > 0 ? (
            <View style={styles.stagePillsWrap}>
              {pipelineStages.map((st, idx) => {
                const isCurrent = st.id === lead.stageId;
                const isDone = currentStageIdx >= 0 && idx < currentStageIdx;
                const label = st.name || st.code || st.id;
                return (
                  <Pressable
                    key={st.id}
                    style={[
                      styles.stagePill,
                      isCurrent && styles.stagePillCurrent,
                      isDone && styles.stagePillDone,
                    ]}
                    onPress={openStageModal}
                  >
                    <Text
                      style={[
                        styles.stagePillTxt,
                        isCurrent && styles.stagePillTxtCurrent,
                        isDone && styles.stagePillTxtDone,
                      ]}
                    >
                      {isDone
                        ? `✓ ${label}`
                        : isCurrent
                          ? `✓ ${label}`
                          : `${label} —`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        <CommunicationBar
          phone={lead.phone || undefined}
          email={lead.email || undefined}
          fourthLabel={activeVisit ? 'Check out' : 'Check in'}
          fourthIcon="map-pin"
          onCall={() => openExternalPhone(lead.phone || undefined)}
          onWhatsApp={() => setWaSheetOpen(true)}
          onThird={() =>
            openExternalEmail(lead.email || 'contact@customer.in', `LPG Conversion Proposal · ${lead.companyName}`)
          }
          onFourth={() => setVisitModalOpen(true)}
        />

        <View style={[styles.actionGrid, { marginTop: 6 }]}>
          {canCreateTask ? (
            <PrimaryButton
              label="Create task"
              small
              variant="outline"
              disabled={busyAction}
              onPress={() => void handleCreateLinkedTask()}
              style={{ flex: 1 }}
            />
          ) : (
            <PrimaryButton
              label="Log activity"
              small
              variant="outline"
              onPress={() => setActivityOpen(true)}
              style={{ flex: 1 }}
            />
          )}
          <PrimaryButton
            label="Generate proposal"
            small
            variant="outline"
            onPress={() => router.push({ pathname: '/(app)/proposal', params: { leadId: lead.id } } as never)}
            style={{ flex: 1 }}
          />
        </View>
        <View style={[styles.actionGrid, { marginTop: 6 }]}>
          <PrimaryButton
            label="Download estimate"
            small
            variant="outline"
            onPress={() => estimate(false)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label={canDeleteLead ? 'Edit · Trash' : 'Edit lead'}
            small
            variant="outline"
            onPress={() => setMoreMenuOpen(true)}
            style={{ flex: 1 }}
          />
        </View>

        <Pressable style={styles.estGridCard} onPress={() => estimate(false)}>
          <View style={styles.estGridRow}>
            <View style={[styles.estGridCell, { backgroundColor: Colors.primarySoft }]}>
              <Text style={styles.estGridVal}>
                {seg === 'retail'
                  ? dealYr > 0 ? formatLakhCrore(dealYr) : '—'
                  : savMo > 0 ? `₹${inr(Math.round(savMo))}` : '—'}
              </Text>
              <Text style={styles.estGridLbl}>
                {seg === 'retail' ? 'DEAL VALUE / YEAR' : 'SAVING / MONTH'}
              </Text>
            </View>
            <View style={[styles.estGridCell, { backgroundColor: Colors.primarySoft }]}>
              <Text style={styles.estGridVal}>
                {savMo > 0 ? formatLakhCrore(savMo * 12) : '—'}
              </Text>
              <Text style={styles.estGridLbl}>SAVING / YEAR</Text>
            </View>
          </View>
          <View style={[styles.estGridRow, { marginTop: 8 }]}>
            <View style={styles.estGridCell}>
              <Text style={styles.estGridValDark}>
                {seg === 'retail'
                  ? cylMo > 0 ? `${inr(cylMo)} cyl` : '—'
                  : kgMo > 0 ? `${inr(kgMo)} kg` : '—'}
              </Text>
              <Text style={styles.estGridLbl}>
                {seg === 'retail' ? 'CYLINDERS / MONTH' : 'LPG / MONTH'}
              </Text>
            </View>
            <View style={styles.estGridCell}>
              <Text style={styles.estGridValDark}>
                {co2YrT > 0 ? `${inr(co2YrT)} t` : '—'}
              </Text>
              <Text style={styles.estGridLbl}>CO₂ AVOIDED / YEAR</Text>
            </View>
          </View>
        </Pressable>

        <FoldableCard title="Site visit — check-in / check-out" style={{ marginTop: 10 }}>
          <Text style={styles.visitRuleTxt}>
            <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>1 Check in — at the site. </Text>
            The engineer must be inside the 200 m site radius (or give a reason).
          </Text>
          <Text style={[styles.visitRuleTxt, { marginTop: 4, marginBottom: 8 }]}>
            <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>2 Check out — from anywhere. </Text>
            At the site, on the road or at the next customer — no radius, no reason. The place is saved with the visit.
          </Text>
          <KvRow
            label="Lead site pin"
            value={
              lead.siteLatitude != null && lead.siteLongitude != null
                ? `${Number(lead.siteLatitude).toFixed(4)}, ${Number(lead.siteLongitude).toFixed(4)}${lead.siteAddress ? ` · ${lead.siteAddress}` : ''}`
                : 'Not pinned yet'
            }
            mono
          />
          <KvRow label="Check-in radius" value="200 m" last={lead.siteLatitude == null || lead.siteLongitude == null} />
          {lead.siteLatitude != null && lead.siteLongitude != null ? (
            <Pressable
              style={{ paddingVertical: 8 }}
              onPress={() =>
                void Linking.openURL(
                  `https://www.google.com/maps/search/?api=1&query=${lead.siteLatitude},${lead.siteLongitude}`,
                )
              }
            >
              <Text style={styles.mapsLinkTxt}>Open in Google Maps ↗</Text>
            </Pressable>
          ) : null}
          {visitsList.map((v, i) => (
            <View key={`vis-top-${v.id || i}`} style={styles.visitRow}>
              <Text style={styles.visitWho}>
                {formatShortDay(v.checkInAt?.slice(0, 10))} · {(v.employeeId ? empNameById.get(v.employeeId) : undefined) || 'Engineer'}
              </Text>
              <Text style={styles.visitSub}>
                Check-in {v.checkInAt?.slice(11, 16) || '—'} · Check-out {v.checkOutAt ? v.checkOutAt.slice(11, 16) : 'active'}
                {v.notes ? `\n${v.notes}` : ''}
              </Text>
            </View>
          ))}
        </FoldableCard>

        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <KpiTile
              label="Owner"
              value={ownerName}
              sub={isMgr ? 'Tap to change' : 'Assigned engineer'}
              tone="default"
              onPress={isMgr ? () => setOwnerSheetOpen(true) : undefined}
            />
            <KpiTile
              label="Stage"
              value={stageName}
              sub="Tap to update"
              tone="blue"
              onPress={openStageModal}
            />
          </View>
        </View>

        <FoldableCard title="Contact & site" style={{ marginTop: 12 }}>
          <KvRow label="Contact" value={[lead.contactName, lead.designation].filter(Boolean).join(' · ') || '—'} />
          <KvRow label="Mobile" value={lead.phone || '—'} mono />
          <KvRow label="Email" value={lead.email || '—'} />
          <KvRow label="Location" value={[lead.city, stateName].filter(Boolean).join(', ') || '—'} />
          <KvRow
            label="Site pin"
            value={
              lead.siteLatitude != null && lead.siteLongitude != null
                ? `${Number(lead.siteLatitude).toFixed(4)}, ${Number(lead.siteLongitude).toFixed(4)}`
                : 'Not pinned yet'
            }
            mono
          />
          <KvRow label="Source" value={sourceName} last />
        </FoldableCard>

        <FoldableCard title="Plant, equipment & current fuel">
          <KvRow label="Industry" value={plantName} />
          <KvRow label="Equipment" value={equipDisplay} />
          <KvRow label="Fuel today" value={fuelName} />
          {kgMo > 0 ? <KvRow label="LPG equivalent" value={`${inr(kgMo)} kg/month`} mono /> : null}
          {lead.notes ? (
            <KvRow label="Site note" value={lead.notes} last />
          ) : (
            <KvRow label="Last updated" value={formatShortDay(lead.updatedAt?.slice(0, 10))} last />
          )}
        </FoldableCard>

        {breakdown.length > 0 ? (
          <FoldableCard title="Score breakdown" rightMeta={`${score} / 100 · ${band}`}>
            {breakdown.map(([label, pts, max], idx, arr) => (
              <View key={label} style={[styles.scoreRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                <Text style={styles.scoreLbl}>{label}</Text>
                <View style={styles.scoreBarTrack}>
                  <View style={[styles.scoreBarFill, { width: `${Math.min(100, Math.round((pts / max) * 100))}%` }]} />
                </View>
                <Text style={styles.scoreVal}>{pts}/{max}</Text>
              </View>
            ))}
            {!lead.email ? (
              <Text style={[styles.visitSub, { marginTop: 6 }]}>
                +3 points if an email is added
              </Text>
            ) : null}
          </FoldableCard>
        ) : null}

        {seg === 'retail' && lead.cylinderLines?.length ? (
          <FoldableCard title="Cylinder lines" rightMeta={`${inr(cylMo)} cyl/mo`}>
            {lead.cylinderLines.map((ln, idx) => {
              const bName = ln.otherBrandName || options?.brands?.find(b => b.id === ln.brandId)?.name || 'Brand';
              const cName = options?.['cylinder-types']?.find(c => c.id === ln.cylinderTypeId)?.name || 'Cylinder';
              return (
                <KvRow
                  key={idx}
                  label={`${bName} · ${cName}`}
                  value={`${ln.quantityPerMonth}/mo${ln.ourPrice ? ` @ ₹${inr(toNumber(ln.ourPrice))}` : ''}`}
                  last={idx === lead.cylinderLines!.length - 1}
                />
              );
            })}
          </FoldableCard>
        ) : null}

        {seg === 'teaas' && lead.thermalEquipment?.length ? (
          <FoldableCard title="TEaaS boilers & heaters" rightMeta={`${lead.tenureYears || 10} yrs`}>
            {lead.thermalEquipment.map((eq, idx) => {
              const eqName = eq.otherName || options?.['equipment-types']?.find(e => e.id === eq.equipmentTypeId)?.name || 'Equipment';
              return (
                <KvRow
                  key={idx}
                  label={eqName}
                  value={
                    toNumber(eq.steamKgPerHour, 0) > 0
                      ? `${eq.steamKgPerHour} kg/hr · ${eq.hoursPerDay || 16}h/day`
                      : `${inr(toNumber(eq.heatKcalPerHour))} kcal/hr`
                  }
                  last={idx === lead.thermalEquipment!.length - 1}
                />
              );
            })}
          </FoldableCard>
        ) : null}

        <FoldableCard
          title="Activity & follow-ups"
          rightMeta={`${visitsList.length} visits · ${contactLogsList.length} logs`}
        >
          <Pressable
            style={{ paddingBottom: 8 }}
            onPress={() => {
              setActSpokeTo([lead.contactName, lead.designation].filter(Boolean).join(' · '));
              setActFollowUp(lead.followUpDate || addDaysIso(todayIso, 2));
              setActivityOpen(true);
            }}
          >
            <Text style={styles.linkTxt}>+ Log activity (call / meeting / email)</Text>
          </Pressable>
          {visitsList.map((v, i) => (
            <View key={`vis-${v.id || i}`} style={styles.visitRow}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.visitWho}>
                  {(v.employeeId ? empNameById.get(v.employeeId) : undefined) || 'Engineer'} · {lead.city || 'Site'}
                </Text>
                <TagPill label={v.insideRadius === false ? 'Away' : 'On site'} tone={v.insideRadius === false ? 'ter' : 'grn'} />
              </View>
              <Text style={styles.visitSub}>
                {formatShortDay(v.checkInAt?.slice(0, 10))} → {v.checkOutAt ? formatShortDay(v.checkOutAt.slice(0, 10)) : 'on site'}
                {v.notes ? ` · ${v.notes}` : ''}
              </Text>
            </View>
          ))}

          {contactLogsList.map((c, i) => (
            <View key={`cl-${c.id || i}`} style={styles.visitRow}>
              <Text style={styles.visitWho}>
                {c.channel} · {(c.createdBy ? empNameById.get(c.createdBy) : undefined) || 'Team'}
              </Text>
              <Text style={styles.visitSub}>
                {[c.outcome, c.notes, formatShortDay((c.contactedAt || c.createdAt || '').slice(0, 10))].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ))}

          {followUpsList.map((f, i) => (
            <View key={`fu-${f.id || i}`} style={styles.visitRow}>
              <Text style={styles.visitWho}>
                Follow-up · {formatShortDay((f.followUpDate || f.createdAt || '').slice(0, 10))}
              </Text>
              {f.notes ? <Text style={styles.visitSub}>{f.notes}</Text> : null}
            </View>
          ))}

          {timelineList.map((t, i) => (
            <View key={`tl-${t.id || i}`} style={styles.visitRow}>
              <Text style={styles.visitSub}>
                {[t.summary || t.message || t.action || 'Updated', t.actorName, formatShortDay(t.createdAt?.slice(0, 10))].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ))}

          {!visitsList.length && !contactLogsList.length && !followUpsList.length && !timelineList.length ? (
            <Text style={styles.emptyTxt}>No visits or logs yet. Tap Check in or Log activity to record one.</Text>
          ) : null}
        </FoldableCard>

        {canReminders ? (
          <V101Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={styles.cardTitle}>Reminders ({remindersList.length})</Text>
              {isMgr ? (
                <Pressable onPress={() => setRemindOpen(true)}>
                  <Text style={styles.linkTxt}>+ Send reminder</Text>
                </Pressable>
              ) : null}
            </View>
            {remindersList.length === 0 ? (
              <Text style={styles.emptyTxt}>No reminders sent for this lead yet.</Text>
            ) : (
              remindersList.map((r, i) => (
                <View key={r.id || i} style={{ paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }}>
                  <Text style={{ fontFamily: FontFamily.semibold, fontSize: 12.5 }}>
                    {(r.recipientIds || []).map(rid => empNameById.get(rid) || 'User').join(', ')} ({(r.channels || []).join(', ')})
                  </Text>
                  <Text style={{ fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted }}>{r.message}</Text>
                </View>
              ))
            )}
          </V101Card>
        ) : null}

        {canComments ? (
          <V101CommentSection
            comments={commentItems}
            currentUser={user?.displayName || 'User'}
            canInternal={isMgr}
            mentionPeople={(lookups?.employees || []).map(e => ({ n: e.fullName, r: e.roleCode || 'Member' }))}
            onAddComment={(txt, opts) => {
              void (async () => {
                try {
                  const emps = lookups?.employees || [];
                  const mentioned = extractMentionedEmployees(txt, emps, user?.id, user?.employeeId);
                  const res = await createLeadComment(lead.id, {
                    text: txt,
                    parentCommentId: opts?.parentId,
                    mentionedUserIds: mentioned.length ? mentioned.map(e => e.id) : undefined,
                    internal: opts?.internal,
                  });
                  void notifyCommentMentions({
                    entityType: 'leads',
                    entityId: lead.id,
                    recordTitle: lead.companyName,
                    commentText: txt,
                    employees: emps,
                    actorName: user?.displayName || 'Teammate',
                    actorUserId: user?.id,
                    actorEmployeeId: user?.employeeId,
                    commentId: res?.data?.id,
                  });
                  await invalidateAll();
                } catch (err) {
                  Alert.alert('Unable to post comment', err instanceof Error ? err.message : 'Please try again.');
                }
              })();
            }}
            onToggleReaction={(cid, emoji) => {
              void (async () => {
                try {
                  const target = (commentsQuery.data?.data || []).find(c => c.id === cid);
                  const hasMine = target?.reactions?.some(r => r.code === emoji && r.createdBy === user?.id);
                  if (hasMine) await removeCommentReaction(cid, emoji);
                  else await addCommentReaction(cid, emoji);
                  await invalidateAll();
                } catch {
                  // Ignore optimistic mismatch
                }
              })();
            }}
          />
        ) : null}
      </ScrollView>

      <Modal visible={stageModalOpen} transparent animationType="slide" onRequestClose={() => setStageModalOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={styles.backdropFull} onPress={() => setStageModalOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.grabber} />
            <Text style={styles.sheetTitle}>Move to stage</Text>
            <Text style={styles.stageSheetSub}>
              The follow-up date moves by the stage cadence set in Priority parameters. You can still edit it.
            </Text>
            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
              {allStages.map(st => {
                const isCurrent = st.id === lead.stageId;
                const isPicked = st.id === pendingStageId;
                const label = st.name || st.code || st.id;
                const closes = /won|lost/i.test(label);
                const days = typeof st.cadenceDays === 'number' ? st.cadenceDays : undefined;
                const cadenceText = closes
                  ? 'closes the lead'
                  : days != null
                    ? `follow-up in ${days} day${days === 1 ? '' : 's'}`
                    : '';
                return (
                  <Pressable
                    key={st.id}
                    style={[styles.stagePickRow, isPicked && styles.stagePickRowOn]}
                    onPress={() => setPendingStageId(st.id)}
                  >
                    <Text style={[styles.stagePickName, isPicked && { fontFamily: FontFamily.bold, color: Colors.primary }]}>
                      {label}{isCurrent ? ' · current' : ''}
                    </Text>
                    <Text style={styles.stagePickMeta}>{cadenceText}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <PrimaryButton
              label={busyAction ? 'Saving stage…' : 'Save stage'}
              disabled={busyAction || !pendingStageId}
              onPress={() => void handleStageChange(pendingStageId)}
              style={{ marginTop: 12 }}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={followUpModalOpen} transparent animationType="slide" onRequestClose={() => setFollowUpModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setFollowUpModalOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Schedule follow-up</Text>
          <Text style={styles.fldLbl}>Follow-up date (YYYY-MM-DD) *</Text>
          <TextInput
            style={styles.input}
            value={fuDateInput}
            onChangeText={setFuDateInput}
            placeholder={todayIso}
          />
          <Text style={styles.fldLbl}>Notes (optional)</Text>
          <TextInput
            style={styles.input}
            value={fuNotesInput}
            onChangeText={setFuNotesInput}
            placeholder="Next step / agenda"
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Cancel" variant="outline" onPress={() => setFollowUpModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={busyAction ? 'Saving…' : 'Save'} disabled={busyAction} onPress={() => void handleSaveFollowUp()} style={{ flex: 1 }} />
          </View>
        </View>
      </Modal>

      <Modal
        visible={activityOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setActivityOpen(false)}
      >
        <View style={styles.root}>
          <V101Header
            title="Log activity"
            showBack
            onBack={() => setActivityOpen(false)}
            showBell={false}
            rightText={busyAction ? 'Saving…' : 'Save'}
            onRightText={busyAction ? undefined : () => void handleLogActivity()}
          />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            <View style={styles.actTabRow}>
              {(['Call', 'Meeting', 'Email'] as const).map(c => {
                const on = actChannel === c;
                return (
                  <Pressable
                    key={c}
                    style={[styles.actTabBtn, on && styles.actTabBtnOn]}
                    onPress={() => setActChannel(c)}
                  >
                    <Text style={[styles.actTabTxt, on && styles.actTabTxtOn]}>{c}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                style={styles.actTabBtn}
                onPress={() => {
                  setActivityOpen(false);
                  setVisitModalOpen(true);
                }}
              >
                <Text style={styles.actTabTxt}>Visit ›</Text>
              </Pressable>
            </View>

            <Pressable
              style={styles.actVisitTip}
              onPress={() => {
                setActivityOpen(false);
                setVisitModalOpen(true);
              }}
            >
              <Feather name="map-pin" size={14} color={Colors.terracotta} />
              <Text style={styles.actVisitTipTxt}>
                Site visits use <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>Check in / Check out</Text> so the time and place are recorded.
              </Text>
            </Pressable>

            <Text style={styles.fldLbl}>Outcome</Text>
            <Pressable style={styles.selectBox} onPress={() => setOutcomeSheet(true)}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {lookups?.visitOutcomes.find(o => o.id === visitOutcomeId)?.name || 'Select outcome'}
              </Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.fldLbl}>Spoke to</Text>
            <TextInput
              style={styles.input}
              value={actSpokeTo}
              onChangeText={setActSpokeTo}
              placeholder={[lead.contactName, lead.designation].filter(Boolean).join(' · ') || 'Contact person'}
            />

            <Text style={styles.fldLbl}>Next step</Text>
            <Pressable style={styles.selectBox} onPress={() => setNextStepSheet(true)}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {lookups?.nextStepTypes.find(o => o.id === visitNextStepId)?.name || 'Select next step'}
              </Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.fldLbl}>Next follow-up</Text>
            <TextInput
              style={styles.input}
              value={actFollowUp}
              onChangeText={setActFollowUp}
              placeholder={lead.followUpDate || addDaysIso(todayIso, 2)}
            />

            <Text style={styles.fldLbl}>Notes *</Text>
            <TextInput
              style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]}
              multiline
              value={actNote}
              onChangeText={setActNote}
              placeholder="Call · 12 min · burner spec discussed…"
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <PrimaryButton label="Cancel" variant="outline" onPress={() => setActivityOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton label={busyAction ? 'Saving…' : 'Save'} disabled={busyAction} onPress={() => void handleLogActivity()} style={{ flex: 1 }} />
            </View>
          </ScrollView>
        </View>
      </Modal>

      <WhatsappSendSheet
        visible={waSheetOpen}
        onClose={() => setWaSheetOpen(false)}
        recipientName={lead.contactName || lead.companyName || ''}
        recipientPhone={lead.phone || ''}
        defaultText={`Namaste ${lead.contactName || ''}, sharing Clear Energy LPG savings summary for ${lead.companyName}.`}
        sourceModule="mobile_leads"
        relatedEntityId={lead.id}
        relatedEntityType="leads"
      />

      <Modal
        visible={visitModalOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setVisitModalOpen(false)}
      >
        <View style={styles.root}>
          <V101Header
            title={activeVisit ? 'Log the visit' : `Site visit · ${displayCode}`}
            showBack
            onBack={() => setVisitModalOpen(false)}
            showBell={false}
          />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            <BreadcrumbBar parts={['Leads', displayCode, activeVisit ? 'Log the visit' : 'Site visit']} />

            {!activeVisit ? (
              <>
                <V101Card style={{ marginTop: 8 }}>
                  <Text style={styles.visitRuleTxt}>
                    <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>1 Check in — at the site. </Text>
                    Inside the 200 m radius, or give a reason.
                  </Text>
                  <Text style={[styles.visitRuleTxt, { marginTop: 6 }]}>
                    <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>2 Check out — from anywhere. </Text>
                    Site, road or next customer — no radius, no reason. The place is saved.
                  </Text>
                </V101Card>

                <InteractiveSiteMap
                  lat={lead.siteLatitude != null ? Number(lead.siteLatitude) : (liveGps?.lat ?? 17.385)}
                  lng={lead.siteLongitude != null ? Number(lead.siteLongitude) : (liveGps?.lng ?? 78.4867)}
                  userLat={liveGps?.lat}
                  userLng={liveGps?.lng}
                  height={195}
                  onPinChange={(lat, lng) => {
                    void (async () => {
                      try {
                        await updateLeadSiteLocation(lead.id, {
                          latitude: lat,
                          longitude: lng,
                          accuracyMetres: 15,
                          address: [lead.city, stateName].filter(Boolean).join(', ') || undefined,
                          version: lead.version,
                        });
                        await invalidateAll();
                      } catch {
                        // Non-blocking if user lacks write permission
                      }
                    })();
                  }}
                />

                {(() => {
                  const hasPin = lead.siteLatitude != null && lead.siteLongitude != null;
                  const distM =
                    hasPin && liveGps
                      ? Math.round(
                          haversineMetres(
                            liveGps.lat,
                            liveGps.lng,
                            Number(lead.siteLatitude),
                            Number(lead.siteLongitude),
                          ),
                        )
                      : null;
                  const outside = distM != null && distM > 200;
                  const distText =
                    distM == null
                      ? gpsLoading ? 'Reading GPS…' : 'On site'
                      : outside
                        ? `${distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${distM} m`} · outside the 200 m radius`
                        : `${distM} m · on site`;
                  return (
                    <>
                      <V101Card style={{ marginTop: 10 }}>
                        <KvRow
                          label="Coordinates"
                          value={
                            liveGps
                              ? `${liveGps.lat.toFixed(4)}, ${liveGps.lng.toFixed(4)}`
                              : hasPin
                                ? `${Number(lead.siteLatitude).toFixed(4)}, ${Number(lead.siteLongitude).toFixed(4)}`
                                : 'Reading GPS…'
                          }
                          mono
                        />
                        <KvRow
                          label="Accuracy"
                          value={liveGps ? `±${liveGps.accuracy} m (GPS + network)` : '±12 m (GPS + network)'}
                        />
                        <KvRow
                          label="Address"
                          value={lead.siteAddress || [lead.city, stateName].filter(Boolean).join(', ') || '—'}
                        />
                        <KvRow
                          label="From site pin"
                          value={distText}
                          valueColor={outside ? Colors.red : Colors.primary}
                          last
                        />
                      </V101Card>

                      {!user?.employeeId ? (
                        <View style={styles.warnBanner}>
                          <Text style={styles.warnBannerTxt}>
                            This account is not linked to an employee record. Link an employee in People &amp; Users before checking in.
                          </Text>
                        </View>
                      ) : null}

                      {outside ? (
                        <>
                          <Text style={styles.fldLbl}>
                            Reason for checking in away from the site <Text style={{ color: Colors.terracotta }}>*</Text>
                          </Text>
                          <Pressable style={styles.selectBox} onPress={() => setAwayReasonSheetOpen(true)}>
                            <Text style={[styles.selectTxt, !outsideReason && { color: Colors.textLight }]}>
                              {outsideReason || 'Select a reason…'}
                            </Text>
                            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                          </Pressable>
                          <TextInput
                            style={[styles.input, { marginTop: 8 }]}
                            value={outsideReason}
                            onChangeText={setOutsideReason}
                            placeholder="Add a short note"
                          />
                        </>
                      ) : null}

                      <View style={{ gap: 8, marginTop: 12, marginBottom: 24 }}>
                        {canField ? (
                          <PrimaryButton
                            label={
                              busyAction
                                ? 'Checking in…'
                                : outside
                                  ? 'Check in with reason'
                                  : 'Check in'
                            }
                            icon="map-pin"
                            disabled={busyAction || !user?.employeeId || (outside && !outsideReason.trim())}
                            onPress={() => void handleVisitCheckIn()}
                          />
                        ) : null}
                        <PrimaryButton
                          label="Update site GPS pin"
                          variant="outline"
                          icon="navigation"
                          disabled={busyAction}
                          onPress={() => void handlePinSiteLocation()}
                        />
                      </View>
                    </>
                  );
                })()}
              </>
            ) : (
              <>
                <View style={styles.timerBox}>
                  <Text style={styles.timerLive}>
                    ● On site since {activeVisit.checkInAt?.slice(11, 16) || 'now'}
                  </Text>
                  <Text style={styles.timerClock}>{formatElapsed(elapsedSec)}</Text>
                </View>

                <Text style={styles.stepTitle}>1  CHECK IN</Text>
                <Text style={styles.visitSub}>
                  Checked in {activeVisit.checkInAt?.slice(11, 16) || '—'} ·{' '}
                  {activeVisit.insideRadius === false ? 'outside 200 m radius' : 'inside site radius'}
                </Text>

                <Text style={styles.stepTitle}>2  OUTCOME</Text>
                <Pressable style={styles.selectBox} onPress={() => setOutcomeSheet(true)}>
                  <Text style={styles.selectTxt}>
                    {lookups?.visitOutcomes.find(o => o.id === visitOutcomeId)?.name || 'Select outcome'}
                  </Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                  {(
                    [
                      ['completed', 'Met'],
                      ['partial', 'Partly met'],
                      ['not_met', 'Not met'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <FilterChip
                      key={val}
                      label={lbl}
                      active={visitObjResult === val}
                      onPress={() => setVisitObjResult(val)}
                    />
                  ))}
                </View>

                <Text style={styles.stepTitle}>3  NEXT STEP</Text>
                <Pressable style={styles.selectBox} onPress={() => setNextStepSheet(true)}>
                  <Text style={styles.selectTxt}>
                    {lookups?.nextStepTypes.find(o => o.id === visitNextStepId)?.name || 'Select the next step…'}
                  </Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>

                <Text style={styles.stepTitle}>4  NOTES, PHOTOS AND VOICE</Text>
                <TextInput
                  style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
                  multiline
                  value={visitNotes}
                  onChangeText={setVisitNotes}
                  placeholder="What happened on this visit…"
                />
                <VisitMediaComposer
                  photos={visitPhotos}
                  onChangePhotos={setVisitPhotos}
                  voiceNote={visitVoiceNote}
                  onChangeVoiceNote={setVisitVoiceNote}
                  disabled={busyAction}
                />

                <Text style={styles.stepTitle}>5  CHECK OUT</Text>
                <Text style={[styles.visitSub, { marginBottom: 10 }]}>
                  {!visitNextStepId
                    ? 'Choose the next step to enable check-out.'
                    : 'Works from anywhere — the location is saved with the visit.'}
                </Text>
                <PrimaryButton
                  label={busyAction ? 'Saving visit…' : 'Check out'}
                  icon="map-pin"
                  disabled={busyAction || !visitNextStepId}
                  onPress={() => void handleVisitCheckOut()}
                />
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      <PickerSheet
        visible={awayReasonSheetOpen}
        title="Reason for away check-in"
        options={V101_OPTIONS.lists.reason.map(r => ({ value: r.t, label: r.t }))}
        selected={outsideReason}
        onSelect={setOutsideReason}
        onClose={() => setAwayReasonSheetOpen(false)}
      />

      <Modal visible={moreMenuOpen} transparent animationType="slide" onRequestClose={() => setMoreMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMoreMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>{lead.companyName}</Text>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMoreMenuOpen(false);
              router.push({ pathname: '/(app)/leads/industrial/edit/[id]', params: { id: lead.id } } as never);
            }}
          >
            <Text style={styles.mRowTxt}>Edit lead</Text>
          </Pressable>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMoreMenuOpen(false);
              estimate(true);
            }}
          >
            <Text style={styles.mRowTxt}>Share estimate</Text>
          </Pressable>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMoreMenuOpen(false);
              router.push({ pathname: '/(app)/proposal', params: { leadId: lead.id } } as never);
            }}
          >
            <Text style={styles.mRowTxt}>Open in Proposal Builder</Text>
          </Pressable>
          {canDeleteLead ? (
            <Pressable
              style={styles.mRow}
              onPress={() => {
                setMoreMenuOpen(false);
                confirmTrash();
              }}
            >
              <Text style={[styles.mRowTxt, { color: Colors.red }]}>Move to Trash</Text>
            </Pressable>
          ) : null}
        </View>
      </Modal>

      <PickerSheet
        visible={ownerSheetOpen}
        title="Reassign owner"
        options={(lookups?.employees || []).map(e => ({ value: e.id, label: e.fullName }))}
        selected={lead.ownerId || ''}
        onSelect={v => void handleOwnerChange(v)}
        onClose={() => setOwnerSheetOpen(false)}
      />

      <PickerSheet
        visible={outcomeSheet}
        title="Visit outcome"
        options={(lookups?.visitOutcomes || []).map(o => ({ value: o.id, label: o.name || o.code || o.id }))}
        selected={visitOutcomeId}
        onSelect={setVisitOutcomeId}
        onClose={() => setOutcomeSheet(false)}
      />

      <PickerSheet
        visible={nextStepSheet}
        title="Next step"
        options={(lookups?.nextStepTypes || []).map(o => ({ value: o.id, label: o.name || o.code || o.id }))}
        selected={visitNextStepId}
        onSelect={setVisitNextStepId}
        onClose={() => setNextStepSheet(false)}
      />

      <ReminderComposerSheet
        visible={remindOpen}
        subjectLabel={lead.companyName}
        people={(lookups?.employees || []).slice(0, 8).map(e => e.fullName)}
        defaultTo={ownerName !== 'Unassigned' ? [ownerName] : []}
        defaultMsg={`Follow up with ${lead.companyName} (${stageName}) — ${lead.contactName || lead.phone || ''}.`}
        onClose={() => setRemindOpen(false)}
        onSend={rem => {
          void (async () => {
            try {
              const recipientIds = rem.to
                .map(name => lookups?.employees.find(e => e.fullName === name)?.id)
                .filter((x): x is string => !!x);
              if (!recipientIds.length && lead.ownerId) recipientIds.push(lead.ownerId);
              if (!recipientIds.length && user?.employeeId) recipientIds.push(user.employeeId);
              const scheduleType = rem.when === 'sched' ? 'once' : rem.when === 'daily' ? 'daily' : 'now';
              const tomorrowAtTen = `${addDaysIso(todayIso, 1)}T10:00:00+05:30`;
              await createLeadReminder(lead.id, {
                recipientIds,
                channels: rem.ch,
                message: rem.msg,
                scheduleType,
                scheduledAt: scheduleType === 'once' ? tomorrowAtTen : undefined,
                repeatTime: scheduleType === 'daily' ? '10:00' : undefined,
                repeatUntil: scheduleType === 'daily' ? addDaysIso(todayIso, 30) : undefined,
              });
              await invalidateAll();
              Alert.alert('Reminder sent', 'Reminder queued on the server.');
            } catch (err) {
              Alert.alert('Unable to send reminder', err instanceof Error ? err.message : 'Please try again.');
            }
          })();
        }}
      />
    </View>
  );
}

function PreviewLeadDetailView({ id }: { id?: string }) {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const {
    leads,
    visits,
    activeVisit,
    updateLeadStage: updatePreviewStage,
    updateLeadOwner: updatePreviewOwner,
    addLeadComment,
    addLeadReminder,
    toggleCommentReaction,
    createTask: createPreviewTask,
    trashLead,
    startFieldVisit,
    completeFieldVisit,
  } = useV101Store();

  const selectedLead = leads.find(l => l.id === id);

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [pendingStageId, setPendingStageId] = useState('');
  const [ownerSheetOpen, setOwnerSheetOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const estimate = (share = false) =>
    router.push({ pathname: '/(app)/leads/estimate', params: { id: id ?? '', share: share ? '1' : '0' } });
  const [activityOpen, setActivityOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);

  const [actChannel, setActChannel] = useState<'Call' | 'Meeting' | 'Email' | 'Visit'>('Call');
  const [actNote, setActNote] = useState('');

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
      ? calcTeaasLead({
          teq: lead.teq,
          cur: lead.cur,
          tariff: lead.tariff,
          desig: lead.desig,
          contact: lead.contact,
          email: lead.email,
          st: lead.st,
        })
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
    if (!visitOutcome) {
      Alert.alert('Outcome required', 'Choose a visit outcome first.');
      return;
    }
    if (!visitNextStep) {
      Alert.alert('Next step required', 'Choose the next step to enable check-out.');
      return;
    }
    const fuDays = /lost|not interested/i.test(visitNextStep) ? 0 : cadenceDays(lead.st);
    completeFieldVisit({ outcome: visitOutcome, nextStep: visitNextStep, met: visitMet, notes: visitNotes, fuDays }, me.n);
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
      <V101Header title={lead.id} showBack showBell={false} showMore onMore={() => setMoreMenuOpen(true)} />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
          <Text style={{ fontFamily: FontFamily.bold, color: Colors.primary, marginTop: 6 }}>Estimate &amp; score detail ›</Text>
        </Pressable>

        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <KpiTile label="Owner" value={lead.owner || 'Unassigned'} sub="Tap to change" tone="default" onPress={isMgr ? () => setOwnerSheetOpen(true) : undefined} />
            <KpiTile label="Stage" value={lead.st} sub="Tap to update" tone="blue" onPress={() => setStageModalOpen(true)} />
          </View>
        </View>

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
              const t = createPreviewTask({ t: `${lead.n} – Follow up`, lead: lead.n, a: lead.owner || me.n, p: lead.band === 'High' ? 'High' : 'Medium' }, me.n);
              Alert.alert('Task created', `${t.id} assigned to ${t.a}.`);
            }}
            style={{ flex: 1 }}
          />
        </View>

        <FoldableCard title="Contact & site" style={{ marginTop: 12 }}>
          <KvRow label="Contact" value={`${lead.contact}${lead.desig ? ` · ${lead.desig}` : ''}`} />
          <KvRow label="Mobile" value={lead.phone || '+91 98XXX XXXXX'} mono />
          <KvRow label="Email" value={lead.email || '—'} />
          <KvRow label="Location" value={`${lead.city}, ${lead.state}`} />
          <KvRow label="Source" value={lead.src || 'Field visit'} last />
        </FoldableCard>

        <FoldableCard title="Plant, equipment & current fuel">
          <KvRow label="Industry" value={lead.plant} />
          <KvRow label="Equipment" value={lead.equip} />
          <KvRow label="Fuel today" value={lead.fuel} />
          {lead.kgN > 0 ? <KvRow label="LPG equivalent" value={`${inr(lead.kgN)} kg/month`} mono /> : null}
          {lead.note ? <KvRow label="Site note" value={lead.note} last /> : <KvRow label="Last updated" value={formatDM(lead.lu)} last />}
        </FoldableCard>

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

        <V101CommentSection
          comments={lead.cm}
          currentUser={me.n}
          canInternal={isMgr}
          onAddComment={(txt, opts) => addLeadComment(lead.id, me.n, txt, opts)}
          onToggleReaction={(cid, emoji) => toggleCommentReaction('lead', lead.id, cid, emoji, me.n)}
        />
      </ScrollView>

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
                  updatePreviewStage(lead.id, st, me.n);
                  setStageModalOpen(false);
                }}
              />
            ))}
          </View>
        </View>
      </Modal>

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
        onSelect={v => updatePreviewOwner(lead.id, v, me.n)}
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

function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 14, paddingBottom: 42 },
  hero: { borderRadius: Radius.lg, padding: 14, marginBottom: 8 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.6, color: Colors.primary, textTransform: 'uppercase', marginBottom: 3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  estBanner: { backgroundColor: Colors.primarySoft, borderRadius: Radius.lg, padding: 12, marginBottom: 10 },
  estMain: { fontFamily: FontFamily.extraBold, fontSize: 20, color: Colors.primary },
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
  backdropFull: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(20,32,27,0.45)' },
  checkinChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.75)' },
  checkinChipTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.text },
  stagePillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  stagePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.7)', borderWidth: 1, borderColor: Colors.border },
  stagePillDone: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  stagePillCurrent: { backgroundColor: Colors.primary, borderColor: Colors.primary, borderWidth: 1 },
  stagePillTxt: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted },
  stagePillTxtDone: { color: Colors.primary, fontFamily: FontFamily.semibold },
  stagePillTxtCurrent: { color: '#FFFFFF', fontFamily: FontFamily.bold },
  estGridCard: { marginTop: 8 },
  estGridRow: { flexDirection: 'row', gap: 8 },
  estGridCell: { flex: 1, backgroundColor: Colors.cream, borderRadius: 14, padding: 9 },
  estGridVal: { fontFamily: FontFamily.extraBold, fontSize: 18, color: Colors.primary },
  estGridValDark: { fontFamily: FontFamily.extraBold, fontSize: 17, color: Colors.text },
  estGridLbl: { fontFamily: FontFamily.bold, fontSize: 8.5, letterSpacing: 0.45, color: Colors.textMuted, marginTop: 2 },
  visitRuleTxt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 17 },
  mapsLinkTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary, textDecorationLine: 'underline' },
  stageSheetSub: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted, marginBottom: 10, lineHeight: 17 },
  stagePickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border, borderRadius: Radius.md },
  stagePickRowOn: { backgroundColor: '#E5F2EB' },
  stagePickName: { fontFamily: FontFamily.medium, fontSize: 14, color: Colors.text },
  stagePickMeta: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  warnBanner: { backgroundColor: '#FDF3D7', borderColor: '#E6C875', borderWidth: 1, borderRadius: Radius.md, padding: 10, marginTop: 10 },
  warnBannerTxt: { fontFamily: FontFamily.medium, fontSize: 12, color: '#6E5109', lineHeight: 17 },
  stepTitle: { fontFamily: FontFamily.bold, fontSize: 11, letterSpacing: 0.6, color: Colors.primary, marginTop: 14, marginBottom: 6 },
  actTabRow: { flexDirection: 'row', borderRadius: Radius.md, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, backgroundColor: '#FFF', marginBottom: 10 },
  actTabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  actTabBtnOn: { backgroundColor: Colors.primary },
  actTabTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  actTabTxtOn: { color: '#FFFFFF' },
  actVisitTip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.cream, borderRadius: Radius.md, padding: 10, marginBottom: 6 },
  actVisitTipTxt: { flex: 1, fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 16 },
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
