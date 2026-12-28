import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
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
import { Colors, FontFamily, Radius } from '../theme';
import { getDeviceId } from '../../lib/deviceIdentity';
import { V101Header } from './V101Header';
import { TeamFieldMap } from './TeamLiveMapWebView';
import { VisitMediaComposer, VisitMediaViewer } from './VisitMediaSection';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  KpiTile,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  WhatsAppIcon,
  openExternalPhone,
  openExternalWhatsApp,
  type TagTone,
} from './V101UI';
import { PickerSheet, ReminderComposerSheet } from './V101Sheets';
import { createComment, createNote, createReminder, listComments, listNotes } from '../../services/collaboration';
import { uploadUploadedFile } from '../../services/files';
import { ApiError } from '../../lib/api';
import { exportTables, type ExportFormat } from '../../lib/exportTables';
import type { Table } from '../../v101/documents';
import { updateLeadSiteLocation } from '../../services/leads';
import { getToday } from '../../services/dashboard';
import { notifyLateCheckIn } from '../../services/notificationEvents';
import {
  analyzeRouteContinuity,
  attendanceCheckIn,
  attendanceCheckOut,
  buildFieldCheckinsModel,
  buildFieldDayReportTables,
  buildPerformanceExportTables,
  durationBetweenMinutes,
  evaluateGeofence,
  exportFieldReportViaServer,
  formatClockIst,
  formatDistanceKm,
  formatMinutesLabel,
  formatSignalAge,
  getEmployeeRouteFull,
  getFieldDayReport,
  getFieldPerformance,
  getFieldReferenceLookups,
  getLiveFieldLocations,
  getTrackingLive,
  getVisit,
  listAttendance,
  mapFieldSummaryToReps,
  mergeLiveTrackingPoints,
  recentIsoDays,
  recordVisitOutcome,
  requestAttendanceRegularisation,
  shiftIsoDate,
  todayIstDate,
  uploadLocationBatch,
  visitCheckIn,
  visitCheckOut,
  weekStartIso,
  type FieldLeadOption,
  type FieldLocationPoint,
  type MappedFieldRep,
} from '../../services/fieldActivity';
import {
  subscribeLiveTrackingSocket,
  type TrackingSocketState,
} from '../../field-activity/liveSocket';
import {
  getFieldLocationPermissionStatus,
  getLocalTrackingState,
  queueRawGpsSample,
  reconcileTrackingOnResume,
  requestFieldLocationPermissions,
  startFieldTrackingLifecycle,
  stopFieldTrackingLifecycle,
  stopLocalTrackingOnly,
  syncAllLocationQueues,
  type LocalTrackingState,
} from '../../field-activity/tracking';
import {
  enqueueFieldAction,
  getOptimisticOfflineOverlay,
  isRetryableOfflineError,
  syncOfflineFieldQueue,
  type OfflineFieldOverlay,
  type OfflineMediaDraft,
} from '../../field-activity/offlineQueue';

type MgrTab = 'live' | 'checkins' | 'report' | 'perf';
type MemberTab = 'duty' | 'myday' | 'setup';
type PerfPreset = 'today' | 'yesterday' | 'week' | '7d' | 'custom';

function attendanceTone(status: string): TagTone {
  if (status === 'present') return 'grn';
  if (status === 'late') return 'gld';
  if (status === 'absent') return 'ter';
  if (status === 'leave') return 'blue';
  return 'gry';
}

function activityBadgeForRep(
  rep: MappedFieldRep,
  absentOverride?: boolean,
): { label: string; tone: TagTone } {
  if (absentOverride) return { label: 'Absent', tone: 'gry' };
  if (rep.activeVisit || rep.st === 'visit') return { label: 'On visit', tone: 'grn' };
  if (rep.unplannedStops.length > 0) {
    return {
      label: rep.idle !== '0m' ? `Stopped · ${rep.idle}` : 'Stopped',
      tone: 'gld',
    };
  }
  if (rep.missingSignal) {
    return {
      label: rep.signalAgeMinutes != null ? `No signal · ${formatSignalAge(rep.signalAgeMinutes)}` : 'No signal',
      tone: 'gry',
    };
  }
  if (!rep.attendance.checkInAt) {
    if (rep.attendance.status === 'leave') return { label: 'On leave', tone: 'blue' };
    if (rep.attendance.status === 'off' || rep.attendance.status === 'holiday') {
      return { label: rep.attendanceBadge, tone: 'gry' };
    }
    return { label: 'Not in', tone: 'ter' };
  }
  if (rep.st === 'travel') return { label: 'Moving', tone: 'blue' };
  if (rep.attendance.checkOutAt) return { label: 'Checked out', tone: 'gry' };
  if (rep.attendance.status === 'late') return { label: `Late · ${rep.lateMinutes}m`, tone: 'gld' };
  return { label: rep.isInOffice ? 'In office' : 'On duty', tone: 'grn' };
}

function formatHmsTimer(totalMinutes: number): string {
  const safeSecs = Math.max(0, Math.round(totalMinutes * 60));
  const h = Math.floor(safeSecs / 3600);
  const m = Math.floor((safeSecs % 3600) / 60);
  const s = safeSecs % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function readDeviceGps(): Promise<{
  latitude: number;
  longitude: number;
  accuracyMetres?: number;
  speedMetresPerSecond?: number;
} | null> {
  try {
    const Location = await import('expo-location');
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return {
      latitude: Number(pos.coords.latitude.toFixed(6)),
      longitude: Number(pos.coords.longitude.toFixed(6)),
      accuracyMetres: pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : undefined,
      speedMetresPerSecond:
        pos.coords.speed != null && pos.coords.speed >= 0 ? Number(pos.coords.speed.toFixed(2)) : undefined,
    };
  } catch {
    return null;
  }
}

export function ServerFieldActivityScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const myEmployeeId = user?.employeeId || '';
  const isManager = canManageTeam(roleKey);
  const canReadField = hasModuleAccess(permissions, roleKey, 'field');
  const canWriteField = hasModuleAccess(permissions, roleKey, 'field', 'write');
  const canReadAttendance = hasModuleAccess(permissions, roleKey, 'attendance');

  const today = useMemo(() => todayIstDate(), []);
  const weekDays = useMemo(() => recentIsoDays(today, 7), [today]);

  // Manager state
  const [mgrTab, setMgrTab] = useState<MgrTab>('live');
  const [liveFilter, setLiveFilter] = useState<'all' | 'visit' | 'travel' | 'idle'>('all');
  const [selectedRepId, setSelectedRepId] = useState<string>('');
  const [personDayId, setPersonDayId] = useState<string | null>(null);
  const [checkinFilter, setCheckinFilter] = useState<'all' | 'office' | 'field' | 'attention'>('all');
  const [checkinSearch, setCheckinSearch] = useState('');
  const [checkinSort, setCheckinSort] = useState<'name' | 'late' | 'checkin'>('name');
  const [filterOfficeId, setFilterOfficeId] = useState<string>('');
  const [filterManagerId, setFilterManagerId] = useState<string>('');
  const [orgFilterPicker, setOrgFilterPicker] = useState<'office' | 'manager' | null>(null);
  const [reportDate, setReportDate] = useState(today);
  const [perfPreset, setPerfPreset] = useState<PerfPreset>('today');
  const [perfCustomDate, setPerfCustomDate] = useState<string | null>(null);
  const [customFromDate, setCustomFromDate] = useState(shiftIsoDate(today, -6));
  const [customToDate, setCustomToDate] = useState(today);
  const [expandedPerfIds, setExpandedPerfIds] = useState<Record<string, boolean>>({});
  const [absentOverrideIds, setAbsentOverrideIds] = useState<Record<string, boolean>>({});
  const [showAllReportVisits, setShowAllReportVisits] = useState(false);
  const [eodExpanded, setEodExpanded] = useState(false);
  const [replayTrackWidth, setReplayTrackWidth] = useState(1);
  const [replay, setReplay] = useState(1);
  const [playingReplay, setPlayingReplay] = useState(false);

  // Live WebSocket /tracking state for Manager Live map
  const [socketState, setSocketState] = useState<TrackingSocketState>('polling');
  const [socketLiveUpdates, setSocketLiveUpdates] = useState<Record<string, FieldLocationPoint>>({});
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<number>(() => Date.now());
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [exportingBusy, setExportingBusy] = useState(false);

  // Member state
  const [memberTab, setMemberTab] = useState<MemberTab>('duty');
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>('');
  const [officePickerOpen, setOfficePickerOpen] = useState(false);
  const [confirmEndDay, setConfirmEndDay] = useState(false);
  const [leadSearch, setLeadSearch] = useState('');
  const [outsideReasonModal, setOutsideReasonModal] = useState<{
    mode: 'attendance' | 'visit';
    lead?: FieldLeadOption;
    coords: { latitude: number; longitude: number; accuracyMetres?: number };
  } | null>(null);
  const [outsideReasonText, setOutsideReasonText] = useState('');

  // Visit outcome / checkout sheet
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [outcomeId, setOutcomeId] = useState('');
  const [objectiveResult, setObjectiveResult] = useState('Completed');
  const [nextStepTypeId, setNextStepTypeId] = useState('');
  const [nextStepText, setNextStepText] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitPhotos, setVisitPhotos] = useState<OfflineMediaDraft[]>([]);
  const [visitVoiceNote, setVisitVoiceNote] = useState<OfflineMediaDraft | null>(null);

  // Mid-visit notes, photos & voice note modal
  const [mediaNoteModalOpen, setMediaNoteModalOpen] = useState(false);
  const [mediaNoteText, setMediaNoteText] = useState('');
  const [mediaNotePhotos, setMediaNotePhotos] = useState<OfflineMediaDraft[]>([]);
  const [mediaNoteVoice, setMediaNoteVoice] = useState<OfflineMediaDraft | null>(null);

  // Visit detail modal (inspect notes, photos & playable voice note)
  const [detailVisitId, setDetailVisitId] = useState<string | null>(null);

  // Live device GPS preview & offline SQLite overlay
  const [liveGps, setLiveGps] = useState<{
    latitude: number;
    longitude: number;
    accuracyMetres?: number;
  } | null>(null);
  const [gpsPreviewBusy, setGpsPreviewBusy] = useState(false);
  const [offlineOverlay, setOfflineOverlay] = useState<OfflineFieldOverlay | null>(null);

  // Regularisation modal
  const [regModalTarget, setRegModalTarget] = useState<{
    employeeId: string;
    name: string;
    date: string;
  } | null>(null);
  const [regTime, setRegTime] = useState('09:30');
  const [regOutTime, setRegOutTime] = useState('');
  const [regReason, setRegReason] = useState('');

  // Reminder sheet
  const [reminderTarget, setReminderTarget] = useState<{
    employeeId: string;
    name: string;
    defaultMsg: string;
  } | null>(null);

  // Device location permission status (Setup tab - 4 toggles matching 087 mockup)
  const [permState, setPermState] = useState({
    fg: false,
    bg: false,
    services: true,
    notif: false,
    batteryAck: Platform.OS === 'ios',
    checked: false,
  });

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [trackingState, setTrackingState] = useState<LocalTrackingState | null>(null);
  const [trackingNotice, setTrackingNotice] = useState<string | null>(null);

  // Performance date range computation (matches newfe fieldActivityData.cjs resolvePerfDateRange)
  const customRangeInvalid =
    perfPreset === 'custom' &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(customFromDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(customToDate) ||
      customFromDate > customToDate);

  const perfRange = useMemo(() => {
    if (perfCustomDate) {
      return { fromDate: perfCustomDate, toDate: perfCustomDate, label: perfCustomDate === today ? 'Today' : perfCustomDate };
    }
    if (perfPreset === 'custom' && !customRangeInvalid) {
      return {
        fromDate: customFromDate,
        toDate: customToDate,
        label: customFromDate === customToDate ? customFromDate : `${customFromDate} to ${customToDate}`,
      };
    }
    if (perfPreset === 'yesterday') {
      const y = shiftIsoDate(today, -1);
      return { fromDate: y, toDate: y, label: 'Yesterday' };
    }
    if (perfPreset === 'week') {
      const ws = weekStartIso(today);
      return { fromDate: ws, toDate: today, label: `${ws} to ${today}` };
    }
    if (perfPreset === '7d') {
      const start = shiftIsoDate(today, -6);
      return { fromDate: start, toDate: today, label: 'Last 7 days' };
    }
    return { fromDate: today, toDate: today, label: 'Today' };
  }, [perfPreset, perfCustomDate, customFromDate, customToDate, customRangeInvalid, today]);

  // ─── Live Server Queries ──────────────────────────────────────────────────

  const lookupsQuery = useQuery({
    queryKey: ['field-activity', 'lookups', roleKey],
    queryFn: ({ signal }) => getFieldReferenceLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const liveQuery = useQuery({
    queryKey: ['field-activity', 'live'],
    queryFn: ({ signal }) => getLiveFieldLocations({}, signal),
    enabled: Boolean(user && canReadField),
    refetchInterval: mgrTab === 'live' && !personDayId ? 25_000 : false,
  });

  const trackingLiveQuery = useQuery({
    queryKey: ['field-activity', 'tracking-live'],
    queryFn: ({ signal }) => getTrackingLive({}, signal),
    enabled: Boolean(user && canReadField && isManager),
    refetchInterval: mgrTab === 'live' && !personDayId ? 20_000 : false,
  });

  const attendanceListQuery = useQuery({
    queryKey: ['field-activity', 'attendance', today],
    queryFn: ({ signal }) => listAttendance({ date: today }, signal),
    enabled: Boolean(user && isManager && (canReadAttendance || canReadField) && mgrTab === 'checkins'),
  });

  const todaySummaryQuery = useQuery({
    queryKey: ['field-activity', 'day-report', today],
    queryFn: ({ signal }) => getFieldDayReport({ date: today }, signal),
    enabled: Boolean(user && canReadField),
    refetchInterval: isManager ? 45_000 : 30_000,
  });

  const reportSummaryQuery = useQuery({
    queryKey: ['field-activity', 'day-report', reportDate],
    queryFn: ({ signal }) => getFieldDayReport({ date: reportDate }, signal),
    enabled: Boolean(user && canReadField && isManager && (mgrTab === 'report' || Boolean(personDayId))),
  });

  const perfSummaryQuery = useQuery({
    queryKey: ['field-activity', 'performance', perfRange.fromDate, perfRange.toDate],
    queryFn: ({ signal }) =>
      getFieldPerformance(
        {
          fromDate: perfRange.fromDate,
          toDate: perfRange.toDate,
          officeId: filterOfficeId || undefined,
          managerId: filterManagerId || undefined,
        },
        signal,
      ),
    enabled: Boolean(user && canReadField && isManager && mgrTab === 'perf' && !customRangeInvalid),
  });

  const activeRouteEmployeeId = isManager ? personDayId || '' : myEmployeeId || '';
  const activeRouteDate = isManager && mgrTab === 'report' ? reportDate : today;
  const routeOverrideQuery = useQuery({
    queryKey: ['field-activity', 'route-full', activeRouteEmployeeId, activeRouteDate],
    queryFn: ({ signal }) => getEmployeeRouteFull(activeRouteEmployeeId, activeRouteDate, activeRouteDate, signal),
    enabled: Boolean(
      user &&
        canReadField &&
        activeRouteEmployeeId &&
        (Boolean(personDayId) || (!isManager && (memberTab === 'myday' || memberTab === 'duty'))),
    ),
  });

  const visitDetailQuery = useQuery({
    queryKey: ['field-activity', 'visit-detail', detailVisitId],
    queryFn: async ({ signal }) => {
      const [visitRes, commentsRes, notesRes] = await Promise.all([
        getVisit(detailVisitId!, signal),
        listComments('visits', detailVisitId!, 1, signal).catch(() => ({ data: [] })),
        listNotes('visits', detailVisitId!, 1, signal).catch(() => ({ data: [] })),
      ]);
      return {
        visit: visitRes.data,
        comments: commentsRes.data || [],
        notes: notesRes.data || [],
      };
    },
    enabled: Boolean(user && detailVisitId),
  });

  const lookups = lookupsQuery.data;
  const leadsById = useMemo(
    () => new Map((lookups?.leads || []).map(l => [l.id, l])),
    [lookups?.leads],
  );
  const outcomesById = useMemo(
    () => new Map((lookups?.visitOutcomes || []).map(o => [o.id, o.name || o.code || o.id])),
    [lookups?.visitOutcomes],
  );

  // Pick sensible defaults for Member office and checkout pickers
  useEffect(() => {
    if (!selectedOfficeId && lookups?.offices?.length) {
      const meEmp = lookups.employees.find(e => e.id === myEmployeeId);
      setSelectedOfficeId(meEmp?.officeId || lookups.offices[0].id);
    }
  }, [lookups, myEmployeeId, selectedOfficeId]);

  useEffect(() => {
    if (!outcomeId && lookups?.visitOutcomes?.length) {
      setOutcomeId(lookups.visitOutcomes[0].id);
    }
    if (!nextStepTypeId && lookups?.nextStepTypes?.length) {
      setNextStepTypeId(lookups.nextStepTypes[0].id);
    }
  }, [lookups, outcomeId, nextStepTypeId]);

  // Replay timer animation when user presses Play (smooth 80ms frame steps)
  useEffect(() => {
    if (!playingReplay) return;
    const id = setInterval(() => {
      setReplay(prev => {
        if (prev >= 1) {
          setPlayingReplay(false);
          return 1;
        }
        return Math.min(1, Number((prev + 0.014).toFixed(3)));
      });
    }, 80);
    return () => clearInterval(id);
  }, [playingReplay]);

  // Reset replay animation cleanly when switching to another employee's day
  useEffect(() => {
    setPlayingReplay(false);
    setReplay(1);
  }, [personDayId]);

  // Live WebSocket /tracking updates while Manager views Live Map
  useEffect(() => {
    if (!user || !canReadField || !isManager || mgrTab !== 'live' || personDayId) return;
    return subscribeLiveTrackingSocket({
      enabled: true,
      onStateChange: state => {
        setSocketState(state);
        if (state === 'live') setLastLiveSyncAt(Date.now());
      },
      onLocation: evt => {
        if (!evt?.employeeId) return;
        setLastLiveSyncAt(Date.now());
        setSocketLiveUpdates(cur => ({
          ...cur,
          [evt.employeeId]: {
            id: `ws-${evt.employeeId}`,
            employeeId: evt.employeeId,
            latitude: evt.latitude,
            longitude: evt.longitude,
            timestamp: evt.capturedAt || evt.timestamp || new Date().toISOString(),
            capturedAt: evt.capturedAt || evt.timestamp || new Date().toISOString(),
            accuracyMetres: evt.accuracyMetres ?? null,
            speedMetresPerSecond: evt.speedMetresPerSecond ?? null,
            headingDegrees: evt.headingDegrees ?? null,
            trackingStatus: evt.status || ((evt.speedMetresPerSecond || 0) < 0.5 ? 'stationary' : 'live'),
          },
        }));
      },
      onStatus: evt => {
        if (!evt?.employeeId) return;
        setLastLiveSyncAt(Date.now());
        setSocketLiveUpdates(cur => {
          const prev = cur[evt.employeeId];
          if (!prev) return cur;
          return {
            ...cur,
            [evt.employeeId]: { ...prev, trackingStatus: evt.status },
          };
        });
      },
    });
  }, [user, canReadField, isManager, mgrTab, personDayId]);

  // 15s tick for elapsed live timers & "updated Xs ago" label
  useEffect(() => {
    const id = setInterval(() => setNowTickMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (liveQuery.dataUpdatedAt || trackingLiveQuery.dataUpdatedAt) {
      setLastLiveSyncAt(Math.max(liveQuery.dataUpdatedAt || 0, trackingLiveQuery.dataUpdatedAt || 0));
    }
  }, [liveQuery.dataUpdatedAt, trackingLiveQuery.dataUpdatedAt]);

  // Location + notification permissions check for Member setup tab (087 mockup)
  const refreshLocationPermissions = async () => {
    let fg = false;
    let bg = false;
    let services = true;
    let notif = false;
    try {
      const status = await getFieldLocationPermissionStatus();
      fg = status.foreground;
      bg = status.background;
      services = status.servicesEnabled;
    } catch {
      services = false;
    }
    try {
      const Notifications = await import('expo-notifications');
      const perm = await Notifications.getPermissionsAsync();
      notif = perm.status === 'granted';
    } catch {
      notif = false;
    }
    setPermState(cur => ({
      ...cur,
      fg,
      bg,
      services,
      notif,
      checked: true,
    }));
  };

  const refreshTrackingState = async () => {
    try {
      const [track, overlay] = await Promise.all([
        getLocalTrackingState(),
        getOptimisticOfflineOverlay(),
      ]);
      setTrackingState(track);
      setOfflineOverlay(overlay);
    } catch {
      // Non-fatal in environments without SQLite/TaskManager
    }
  };

  const refreshLiveGpsPreview = async () => {
    setGpsPreviewBusy(true);
    try {
      const gps = await readDeviceGps();
      if (gps) setLiveGps(gps);
    } finally {
      setGpsPreviewBusy(false);
    }
  };

  useEffect(() => {
    void refreshTrackingState();
    if (!isManager && memberTab === 'setup') {
      void refreshLocationPermissions();
    }
    if (!isManager && memberTab === 'duty' && !liveGps) {
      void refreshLiveGpsPreview();
    }
  }, [isManager, memberTab]);

  // ─── Mapped V101 Reps (merging /field/live + /tracking/live + Socket.IO) ─

  const mergedLivePoints = useMemo(
    () =>
      mergeLiveTrackingPoints({
        fieldLive: liveQuery.data?.data || [],
        trackingLive: trackingLiveQuery.data?.data || [],
        socketUpdates: socketLiveUpdates,
      }),
    [liveQuery.data?.data, trackingLiveQuery.data?.data, socketLiveUpdates],
  );

  const todayReps = useMemo(
    () =>
      mapFieldSummaryToReps({
        rows: todaySummaryQuery.data?.data || [],
        livePoints: mergedLivePoints,
        employees: lookups?.employees || [],
        offices: lookups?.offices || [],
        leadsById,
        policy: lookups?.policy,
        routeOverride: activeRouteDate === today ? routeOverrideQuery.data || null : null,
      }),
    [
      todaySummaryQuery.data?.data,
      mergedLivePoints,
      lookups,
      leadsById,
      activeRouteDate,
      today,
      routeOverrideQuery.data,
    ],
  );

  const reportReps = useMemo(() => {
    const base =
      reportDate === today && !reportSummaryQuery.data?.data
        ? todayReps
        : mapFieldSummaryToReps({
            rows: reportSummaryQuery.data?.data || [],
            livePoints: reportDate === today ? mergedLivePoints : [],
            employees: lookups?.employees || [],
            offices: lookups?.offices || [],
            leadsById,
            policy: lookups?.policy,
            routeOverride: activeRouteDate === reportDate ? routeOverrideQuery.data || null : null,
          });
    return base;
  }, [
    reportDate,
    today,
    todayReps,
    reportSummaryQuery.data?.data,
    mergedLivePoints,
    lookups,
    leadsById,
    activeRouteDate,
    routeOverrideQuery.data,
  ]);

  const perfReps = useMemo(
    () =>
      mapFieldSummaryToReps({
        rows: perfSummaryQuery.data?.data || [],
        employees: lookups?.employees || [],
        offices: lookups?.offices || [],
        leadsById,
        policy: lookups?.policy,
      }),
    [perfSummaryQuery.data?.data, lookups, leadsById],
  );

  const managerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of todayReps) {
      if (r.managerId && r.managerName) map.set(r.managerId, r.managerName);
    }
    for (const emp of lookups?.employees || []) {
      if (emp.reportingManagerId) {
        const mgr = (lookups?.employees || []).find(e => e.id === emp.reportingManagerId);
        if (mgr) map.set(mgr.id, mgr.fullName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [todayReps, lookups?.employees]);

  const applyOrgFilters = (reps: MappedFieldRep[]) =>
    reps.filter(r => {
      if (filterOfficeId && r.officeId !== filterOfficeId) return false;
      if (filterManagerId && r.managerId !== filterManagerId) return false;
      return true;
    });

  const handleServerOrLocalExport = async (params: {
    reportType: 'day-report' | 'performance' | 'check-ins';
    format: ExportFormat;
    fromDate: string;
    toDate: string;
    fallbackTables: Table[];
  }) => {
    if (exportingBusy) return;
    setExportingBusy(true);
    try {
      await exportFieldReportViaServer({
        reportType: params.reportType,
        format: params.format,
        fromDate: params.fromDate,
        toDate: params.toDate,
        officeId: filterOfficeId || undefined,
        managerId: filterManagerId || undefined,
      });
    } catch {
      // Fall back to local document generator when offline or preview-only
      await exportTables(params.fallbackTables, params.format);
    } finally {
      setExportingBusy(false);
    }
  };

  useEffect(() => {
    if (!selectedRepId && todayReps.length > 0) {
      setSelectedRepId(todayReps[0].id);
    }
  }, [selectedRepId, todayReps]);

  const selectedRep = useMemo(
    () => todayReps.find(r => r.id === selectedRepId) || todayReps[0],
    [todayReps, selectedRepId],
  );

  const activePersonDayRep = useMemo(() => {
    if (!personDayId) return null;
    const pool = mgrTab === 'report' ? reportReps : todayReps;
    return pool.find(r => r.id === personDayId) || todayReps.find(r => r.id === personDayId) || null;
  }, [personDayId, mgrTab, reportReps, todayReps]);

  const myRep = useMemo(
    () => todayReps.find(r => r.employeeId === myEmployeeId) || todayReps[0],
    [todayReps, myEmployeeId],
  );

  const noopSelect = useCallback(() => {}, []);
  const officesList = useMemo(() => lookups?.offices || [], [lookups?.offices]);
  const activePersonDayList = useMemo(
    () => (activePersonDayRep ? [activePersonDayRep] : []),
    [activePersonDayRep],
  );
  const myRepList = useMemo(() => (myRep ? [myRep] : []), [myRep]);
  const filteredLiveReps = useMemo(
    () => todayReps.filter(r => (liveFilter === 'all' ? true : r.st === liveFilter)),
    [todayReps, liveFilter],
  );

  useEffect(() => {
    if (isManager || !myRep?.attendance) return;
    const isCheckedIn = Boolean(myRep.attendance.checkInAt);
    const isCheckedOut = Boolean(myRep.attendance.checkOutAt);
    if (isCheckedIn && !isCheckedOut) {
      reconcileTrackingOnResume()
        .then(state => {
          setTrackingState(state);
          if (!state.isTaskRunning) {
            setTrackingNotice('Background route tracking is paused. Enable "Allow all the time" / "Always" location under Setup.');
          } else {
            setTrackingNotice(null);
          }
        })
        .catch(() => {
          void refreshTrackingState();
        });
    } else if (isCheckedOut) {
      void stopLocalTrackingOnly()
        .then(() => refreshTrackingState())
        .catch(() => undefined);
    }
  }, [isManager, myRep?.attendance?.checkInAt, myRep?.attendance?.checkOutAt]);

  const invalidateField = async () => {
    await refreshTrackingState();
    await queryClient.invalidateQueries({ queryKey: ['field-activity'] });
    await queryClient.invalidateQueries({ queryKey: ['today'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await syncAllLocationQueues().catch(() => undefined);
      await syncOfflineFieldQueue().catch(() => undefined);
      await invalidateField();
      if (!isManager && memberTab === 'duty') await refreshLiveGpsPreview();
      if (!isManager && memberTab === 'setup') await refreshLocationPermissions();
    } finally {
      setRefreshing(false);
    }
  };

  // ─── Actions ──────────────────────────────────────────────────────────────

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyMsg(label);
    try {
      await fn();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Please try again.';
      Alert.alert('Action could not be completed', msg);
    } finally {
      setBusyMsg(null);
    }
  };

  const handleMemberDayStart = () => {
    if (!selectedOfficeId) {
      Alert.alert('Select an office', 'Choose your reporting office before checking in.');
      return;
    }
    runAction('Starting day…', async () => {
      const gps = await readDeviceGps();
      if (gps) setLiveGps(gps);
      try {
        await attendanceCheckIn({
          officeId: selectedOfficeId,
          latitude: gps?.latitude,
          longitude: gps?.longitude,
          accuracyMetres: gps?.accuracyMetres,
          locationUnavailableReason: gps ? undefined : 'Location permission unavailable on device',
        });
        if (gps) {
          await queueRawGpsSample({
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMetres: gps.accuracyMetres,
            speedMetresPerSecond: gps.speedMetresPerSecond,
            deviceId: await getDeviceId().catch(() => Platform.OS),
          }).catch(() => undefined);
        }
        try {
          await startFieldTrackingLifecycle(Platform.OS);
          setTrackingNotice(null);
        } catch (trackErr) {
          setTrackingNotice(
            trackErr instanceof Error
              ? trackErr.message
              : 'Background route tracking could not start. Check location permissions under Setup.',
          );
        }
        await syncAllLocationQueues().catch(() => undefined);
        await invalidateField();
        if (myEmployeeId) {
          void getToday()
            .then(todayRes => {
              const lateRow = todayRes?.data?.lateAttendance?.find(
                x => (x.employee?.id || x.result?.employeeId) === myEmployeeId,
              );
              if (lateRow?.result?.status === 'late') {
                return notifyLateCheckIn({
                  employeeId: myEmployeeId,
                  employeeName: user?.displayName || lateRow.employee?.fullName || 'Team member',
                  date: todayRes.data.date || today,
                  lateMinutes: lateRow.result.lateMinutes || 1,
                  employees: (lookups?.employees || todayRes.data.employees || []).map(e => ({
                    id: e.id,
                    fullName: e.fullName,
                    reportingManagerId: e.reportingManagerId,
                  })),
                  actorUserId: user?.id,
                  actorEmployeeId: user?.employeeId,
                });
              }
              return false;
            })
            .catch(() => undefined);
        }
      } catch (err) {
        if (err instanceof ApiError && /outside|reason/i.test(err.message) && gps) {
          setOutsideReasonText('');
          setOutsideReasonModal({ mode: 'attendance', coords: gps });
          return;
        }
        if (isRetryableOfflineError(err)) {
          await enqueueFieldAction({
            kind: 'attendance_checkin',
            title: `Start day · ${lookups?.offices.find(o => o.id === selectedOfficeId)?.name || 'Office'}`,
            payload: {
              officeId: selectedOfficeId,
              latitude: gps?.latitude,
              longitude: gps?.longitude,
              accuracyMetres: gps?.accuracyMetres,
              locationUnavailableReason: gps ? undefined : 'GPS unavailable offline',
              deviceId: await getDeviceId().catch(() => Platform.OS),
            },
          });
          if (gps) {
            await queueRawGpsSample({
              latitude: gps.latitude,
              longitude: gps.longitude,
              accuracyMetres: gps.accuracyMetres,
              deviceId: await getDeviceId().catch(() => Platform.OS),
            }).catch(() => undefined);
          }
          await refreshTrackingState();
          Alert.alert('Saved offline', 'Day start check-in queued locally and will upload when signal returns.');
          return;
        }
        throw err;
      }
    });
  };

  const handleMemberDayEnd = () => {
    runAction('Ending working day…', async () => {
      const gps = await readDeviceGps();
      if (gps) {
        setLiveGps(gps);
        await queueRawGpsSample({
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
          speedMetresPerSecond: gps.speedMetresPerSecond,
          deviceId: await getDeviceId().catch(() => Platform.OS),
        }).catch(() => undefined);
      }
      try {
        await attendanceCheckOut({
          latitude: gps?.latitude,
          longitude: gps?.longitude,
          accuracyMetres: gps?.accuracyMetres,
          locationUnavailableReason: gps ? undefined : 'Location unavailable on check-out',
        });
        await stopFieldTrackingLifecycle().catch(() => undefined);
        setTrackingNotice(null);
        setConfirmEndDay(false);
        await invalidateField();
      } catch (err) {
        if (isRetryableOfflineError(err)) {
          await enqueueFieldAction({
            kind: 'attendance_checkout',
            title: 'End working day check-out',
            payload: {
              latitude: gps?.latitude,
              longitude: gps?.longitude,
              accuracyMetres: gps?.accuracyMetres,
              locationUnavailableReason: gps ? undefined : 'GPS unavailable offline',
            },
          });
          setConfirmEndDay(false);
          await refreshTrackingState();
          Alert.alert('Saved offline', 'Day end check-out queued locally and will sync when network returns.');
          return;
        }
        throw err;
      }
    });
  };

  const handlePingLocation = () => {
    runAction('Syncing GPS & offline queue…', async () => {
      const gps = await readDeviceGps();
      if (gps) {
        setLiveGps(gps);
        await queueRawGpsSample({
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
          speedMetresPerSecond: gps.speedMetresPerSecond,
          visitId: myRep?.activeVisit?.id,
          deviceId: await getDeviceId().catch(() => Platform.OS),
        });
      }
      const [locRes, qRes] = await Promise.all([
        syncAllLocationQueues().catch(e => ({
          synchronized: 0,
          duplicates: 0,
          pending: trackingState?.pendingCount ?? 0,
          fieldAccepted: 0,
          fieldPending: trackingState?.fieldPendingCount ?? 0,
          error: e instanceof Error ? e.message : 'Offline',
        })),
        syncOfflineFieldQueue({ force: true }),
      ]);
      await invalidateField();
      const uploadedPts = Math.max(locRes.synchronized || 0, locRes.fieldAccepted || 0);
      if (locRes.error || qRes.lastError) {
        Alert.alert(
          gps ? 'Saved locally (offline)' : 'Sync notice',
          gps
            ? `GPS coordinate queued in SQLite (${(locRes.pending || 0) + (locRes.fieldPending || 0)} queued).`
            : locRes.error || qRes.lastError || 'Check connection and retry.',
        );
        return;
      }
      Alert.alert(
        'Synced',
        `Uploaded ${uploadedPts} GPS point(s) and ${qRes.synced} offline action(s).`,
      );
    });
  };

  const handleLeadVisitCheckIn = (lead: FieldLeadOption) => {
    if (myRep?.activeVisit || offlineOverlay?.queuedActiveVisit) {
      Alert.alert('Visit already active', 'Check out of your current site visit before checking in elsewhere.');
      return;
    }
    runAction(`Checking in at ${lead.companyName}…`, async () => {
      const gps = await readDeviceGps();
      if (!gps) {
        Alert.alert('GPS required', 'Enable foreground location access to verify your arrival at customer sites.');
        return;
      }
      setLiveGps(gps);
      if (lead.siteLatitude == null || lead.siteLongitude == null) {
        if (lead.version != null) {
          try {
            await updateLeadSiteLocation(lead.id, {
              latitude: gps.latitude,
              longitude: gps.longitude,
              accuracyMetres: gps.accuracyMetres,
              address: lead.city || undefined,
              version: lead.version,
            });
          } catch (pinErr) {
            if (isRetryableOfflineError(pinErr)) {
              await enqueueFieldAction({
                kind: 'site_pin',
                title: `Pin site · ${lead.companyName}`,
                payload: {
                  leadId: lead.id,
                  latitude: gps.latitude,
                  longitude: gps.longitude,
                  accuracyMetres: gps.accuracyMetres,
                  address: lead.city || undefined,
                  version: lead.version,
                },
              });
            } else {
              throw pinErr;
            }
          }
        } else {
          Alert.alert(
            'Site pin missing',
            `Open ${lead.companyName} and pin the customer site GPS coordinates before checking in.`,
          );
          return;
        }
      }
      try {
        const res = await visitCheckIn({
          leadId: lead.id,
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
        });
        await queueRawGpsSample({
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
          visitId: res.data?.id,
          deviceId: await getDeviceId().catch(() => Platform.OS),
        }).catch(() => undefined);
        void syncAllLocationQueues().catch(() => undefined);
        await invalidateField();
        Alert.alert('Checked in', `Started visit at ${lead.companyName}.`);
      } catch (err) {
        if (err instanceof ApiError && /outside|reason/i.test(err.message)) {
          setOutsideReasonText('');
          setOutsideReasonModal({ mode: 'visit', lead, coords: gps });
          return;
        }
        if (isRetryableOfflineError(err)) {
          const clientVisitId = `cv_${Date.now().toString(36)}`;
          await enqueueFieldAction({
            kind: 'visit_checkin',
            title: `Site check-in · ${lead.companyName}`,
            payload: {
              clientVisitId,
              leadId: lead.id,
              checkInAt: new Date().toISOString(),
              latitude: gps.latitude,
              longitude: gps.longitude,
              accuracyMetres: gps.accuracyMetres,
            },
          });
          await queueRawGpsSample({
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMetres: gps.accuracyMetres,
            deviceId: await getDeviceId().catch(() => Platform.OS),
          }).catch(() => undefined);
          await refreshTrackingState();
          Alert.alert('Saved offline', `Check-in at ${lead.companyName} queued locally for sync.`);
          return;
        }
        throw err;
      }
    });
  };

  const handleSubmitOutsideReason = () => {
    if (!outsideReasonModal) return;
    if (!outsideReasonText.trim()) {
      Alert.alert('Reason required', 'Enter why check-in is outside the site/office radius.');
      return;
    }
    const pending = outsideReasonModal;
    const reason = outsideReasonText.trim();
    setOutsideReasonModal(null);
    runAction('Submitting check-in…', async () => {
      try {
        if (pending.mode === 'attendance') {
          await attendanceCheckIn({
            officeId: selectedOfficeId,
            latitude: pending.coords.latitude,
            longitude: pending.coords.longitude,
            accuracyMetres: pending.coords.accuracyMetres,
            outsideRadiusReason: reason,
          });
          await startFieldTrackingLifecycle(Platform.OS).catch(trackErr => {
            setTrackingNotice(
              trackErr instanceof Error
                ? trackErr.message
                : 'Background route tracking could not start. Check location permissions under Setup.',
            );
          });
        } else if (pending.lead) {
          const res = await visitCheckIn({
            leadId: pending.lead.id,
            latitude: pending.coords.latitude,
            longitude: pending.coords.longitude,
            accuracyMetres: pending.coords.accuracyMetres,
            outsideRadiusReason: reason,
          });
          await queueRawGpsSample({
            latitude: pending.coords.latitude,
            longitude: pending.coords.longitude,
            accuracyMetres: pending.coords.accuracyMetres,
            visitId: res.data?.id,
            deviceId: await getDeviceId().catch(() => Platform.OS),
          }).catch(() => undefined);
        }
        await syncAllLocationQueues().catch(() => undefined);
        await invalidateField();
        if (myEmployeeId) {
          void getToday()
            .then(todayRes => {
              const lateRow = todayRes?.data?.lateAttendance?.find(
                x => (x.employee?.id || x.result?.employeeId) === myEmployeeId,
              );
              if (lateRow?.result?.status === 'late') {
                return notifyLateCheckIn({
                  employeeId: myEmployeeId,
                  employeeName: user?.displayName || lateRow.employee?.fullName || 'Team member',
                  date: todayRes.data.date || today,
                  lateMinutes: lateRow.result.lateMinutes || 1,
                  employees: (lookups?.employees || todayRes.data.employees || []).map(e => ({
                    id: e.id,
                    fullName: e.fullName,
                    reportingManagerId: e.reportingManagerId,
                  })),
                  actorUserId: user?.id,
                  actorEmployeeId: user?.employeeId,
                });
              }
              return false;
            })
            .catch(() => undefined);
        }
      } catch (err) {
        if (isRetryableOfflineError(err)) {
          if (pending.mode === 'attendance') {
            await enqueueFieldAction({
              kind: 'attendance_checkin',
              title: `Start day (outside radius) · ${lookups?.offices.find(o => o.id === selectedOfficeId)?.name || 'Office'}`,
              payload: {
                officeId: selectedOfficeId,
                latitude: pending.coords.latitude,
                longitude: pending.coords.longitude,
                accuracyMetres: pending.coords.accuracyMetres,
                outsideRadiusReason: reason,
                deviceId: await getDeviceId().catch(() => Platform.OS),
              },
            });
          } else if (pending.lead) {
            await enqueueFieldAction({
              kind: 'visit_checkin',
              title: `Site check-in (outside radius) · ${pending.lead.companyName}`,
              payload: {
                clientVisitId: `cv_${Date.now().toString(36)}`,
                leadId: pending.lead.id,
                checkInAt: new Date().toISOString(),
                latitude: pending.coords.latitude,
                longitude: pending.coords.longitude,
                accuracyMetres: pending.coords.accuracyMetres,
                outsideRadiusReason: reason,
              },
            });
          }
          await refreshTrackingState();
          Alert.alert('Saved offline', 'Check-in with reason queued locally for sync.');
          return;
        }
        throw err;
      }
    });
  };

  const handleCompleteActiveVisit = () => {
    const active = myRep?.activeVisit;
    const queuedVisit = offlineOverlay?.queuedActiveVisit;
    if (!active && !queuedVisit) return;
    if (!outcomeId) {
      Alert.alert('Outcome required', 'Select a visit outcome before checking out.');
      return;
    }
    if (!nextStepTypeId && !nextStepText.trim()) {
      Alert.alert('Next step required', 'Choose a next step type or enter a next step note before checkout.');
      return;
    }
    if (followUpDate.trim() && !isValidIsoDate(followUpDate)) {
      Alert.alert('Invalid follow-up date', 'Enter follow-up date as YYYY-MM-DD (e.g. 2026-12-30).');
      return;
    }
    runAction('Saving visit log, media & checking out…', async () => {
      const gps = await readDeviceGps();
      if (gps) setLiveGps(gps);

      // If visit check-in is still queued offline, enqueue visit_complete with clientVisitId
      if (!active && queuedVisit) {
        await enqueueFieldAction({
          kind: 'visit_complete',
          title: `Complete visit · ${leadsById.get(queuedVisit.leadId)?.companyName || queuedVisit.leadId}`,
          payload: {
            clientVisitId: queuedVisit.clientVisitId,
            leadId: queuedVisit.leadId,
            outcomeId,
            objectiveResult: objectiveResult.trim() || 'Completed',
            nextStepTypeId: nextStepTypeId || undefined,
            nextStepText: nextStepText.trim() || undefined,
            followUpDate: followUpDate.trim() || undefined,
            notes: visitNotes.trim() || undefined,
            photos: visitPhotos,
            voiceNote: visitVoiceNote,
            latitude: gps?.latitude,
            longitude: gps?.longitude,
            accuracyMetres: gps?.accuracyMetres,
            locationUnavailableReason: gps ? undefined : 'GPS unavailable offline',
          },
        });
        setCheckoutModalOpen(false);
        setVisitNotes('');
        setNextStepText('');
        setFollowUpDate('');
        setVisitPhotos([]);
        setVisitVoiceNote(null);
        await refreshTrackingState();
        Alert.alert('Saved offline', 'Visit outcome, photos, voice note, and checkout queued for sync.');
        return;
      }

      if (!active) return;

      try {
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
            entityId: active.id,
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
              entityId: active.id,
            });
            visitVoiceNote.uploadedFileId = up.data.id;
            voiceFileId = up.data.id;
          }
        }

        const outcomeRes = await recordVisitOutcome(active.id, {
          outcomeId,
          objectiveResult: objectiveResult.trim() || 'Completed',
          nextStepTypeId: nextStepTypeId || undefined,
          nextStepText: nextStepText.trim() || undefined,
          followUpDate: followUpDate.trim() || undefined,
          notes: visitNotes.trim() || undefined,
          attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
          version: active.version,
        });
        const nextVersion = outcomeRes.data?.version || active.version + 1;

        if (voiceFileId || attachmentIds.length > 0 || visitNotes.trim()) {
          await createComment({
            entityType: 'visits',
            entityId: active.id,
            text: visitNotes.trim() || (voiceFileId ? 'Voice note attached' : 'Visit photo attached'),
            attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
            voiceFileId,
          }).catch(() => undefined);
        }

        await visitCheckOut(active.id, {
          latitude: gps?.latitude,
          longitude: gps?.longitude,
          accuracyMetres: gps?.accuracyMetres,
          locationUnavailableReason: gps ? undefined : 'GPS unavailable on check-out',
          version: nextVersion,
        });

        if (gps) {
          await queueRawGpsSample({
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMetres: gps.accuracyMetres,
            visitId: active.id,
            deviceId: await getDeviceId().catch(() => Platform.OS),
          }).catch(() => undefined);
          void syncAllLocationQueues().catch(() => undefined);
        }

        setCheckoutModalOpen(false);
        setVisitNotes('');
        setNextStepText('');
        setFollowUpDate('');
        setVisitPhotos([]);
        setVisitVoiceNote(null);
        await invalidateField();
        Alert.alert('Visit completed', 'Visit outcome, notes, photos, voice note, and check-out saved.');
      } catch (err) {
        if (isRetryableOfflineError(err)) {
          await enqueueFieldAction({
            kind: 'visit_complete',
            title: `Complete visit · ${leadsById.get(active.leadId)?.companyName || active.leadId}`,
            payload: {
              visitId: active.id,
              leadId: active.leadId,
              version: active.version,
              outcomeId,
              objectiveResult: objectiveResult.trim() || 'Completed',
              nextStepTypeId: nextStepTypeId || undefined,
              nextStepText: nextStepText.trim() || undefined,
              followUpDate: followUpDate.trim() || undefined,
              notes: visitNotes.trim() || undefined,
              photos: visitPhotos,
              voiceNote: visitVoiceNote,
              latitude: gps?.latitude,
              longitude: gps?.longitude,
              accuracyMetres: gps?.accuracyMetres,
              locationUnavailableReason: gps ? undefined : 'GPS unavailable offline',
            },
          });
          setCheckoutModalOpen(false);
          setVisitNotes('');
          setNextStepText('');
          setFollowUpDate('');
          setVisitPhotos([]);
          setVisitVoiceNote(null);
          await refreshTrackingState();
          Alert.alert('Saved offline', 'Visit completion & media saved to offline queue.');
          return;
        }
        throw err;
      }
    });
  };

  const handleSaveVisitMediaNote = () => {
    const active = myRep?.activeVisit;
    const queuedVisit = offlineOverlay?.queuedActiveVisit;
    if (!active && !queuedVisit) return;
    if (!mediaNoteText.trim() && mediaNotePhotos.length === 0 && !mediaNoteVoice) {
      Alert.alert('Add content', 'Enter a note, attach a photo, or record a voice note.');
      return;
    }
    runAction('Saving visit note & media…', async () => {
      if (!active && queuedVisit) {
        await enqueueFieldAction({
          kind: 'visit_media_note',
          title: `Visit note/media · ${leadsById.get(queuedVisit.leadId)?.companyName || queuedVisit.leadId}`,
          payload: {
            clientVisitId: queuedVisit.clientVisitId,
            text: mediaNoteText.trim(),
            photos: mediaNotePhotos,
            voiceNote: mediaNoteVoice,
          },
        });
        setMediaNoteModalOpen(false);
        setMediaNoteText('');
        setMediaNotePhotos([]);
        setMediaNoteVoice(null);
        await refreshTrackingState();
        Alert.alert('Saved offline', 'Visit note and media queued for upload.');
        return;
      }

      if (!active) return;
      try {
        const attachmentIds: string[] = [];
        for (const p of mediaNotePhotos) {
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
            entityId: active.id,
          });
          p.uploadedFileId = up.data.id;
          attachmentIds.push(up.data.id);
        }
        let voiceFileId: string | undefined;
        if (mediaNoteVoice) {
          if (mediaNoteVoice.uploadedFileId) {
            voiceFileId = mediaNoteVoice.uploadedFileId;
          } else {
            const up = await uploadUploadedFile({
              uri: mediaNoteVoice.uri,
              name: mediaNoteVoice.name,
              mimeType: mediaNoteVoice.mimeType,
              purpose: 'visit-voice-note',
              entityType: 'visits',
              entityId: active.id,
            });
            mediaNoteVoice.uploadedFileId = up.data.id;
            voiceFileId = up.data.id;
          }
        }
        if (voiceFileId) {
          await createComment({
            entityType: 'visits',
            entityId: active.id,
            text: mediaNoteText.trim() || 'Visit voice note',
            attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
            voiceFileId,
          });
        } else {
          await createNote({
            entityType: 'visits',
            entityId: active.id,
            text: mediaNoteText.trim() || 'Visit photo attached',
            attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
          });
        }
        setMediaNoteModalOpen(false);
        setMediaNoteText('');
        setMediaNotePhotos([]);
        setMediaNoteVoice(null);
        await invalidateField();
        Alert.alert('Saved', 'Notes, photos, and voice note added to the visit log.');
      } catch (err) {
        if (isRetryableOfflineError(err)) {
          await enqueueFieldAction({
            kind: 'visit_media_note',
            title: `Visit note/media · ${leadsById.get(active.leadId)?.companyName || active.leadId}`,
            payload: {
              visitId: active.id,
              text: mediaNoteText.trim(),
              photos: mediaNotePhotos,
              voiceNote: mediaNoteVoice,
            },
          });
          setMediaNoteModalOpen(false);
          setMediaNoteText('');
          setMediaNotePhotos([]);
          setMediaNoteVoice(null);
          await refreshTrackingState();
          Alert.alert('Saved offline', 'Visit note and media saved to offline queue.');
          return;
        }
        throw err;
      }
    });
  };

  const handleSubmitRegularisation = () => {
    if (!regModalTarget) return;
    if (!regReason.trim()) {
      Alert.alert('Reason required', 'Provide a brief reason for this attendance regularisation.');
      return;
    }
    const timeOk = /^\d{2}:\d{2}$/.test(regTime.trim());
    if (!timeOk) {
      Alert.alert('Invalid check-in time', 'Use HH:MM format (for example 09:30).');
      return;
    }
    const target = regModalTarget;
    const checkInAt = `${target.date}T${regTime.trim()}:00+05:30`;
    const checkOutAt =
      regOutTime.trim() && /^\d{2}:\d{2}$/.test(regOutTime.trim())
        ? `${target.date}T${regOutTime.trim()}:00+05:30`
        : undefined;
    const reason = regReason.trim();
    setRegModalTarget(null);
    runAction('Submitting regularisation…', async () => {
      await requestAttendanceRegularisation({
        employeeId: target.employeeId,
        date: target.date,
        checkInAt,
        checkOutAt,
        reason,
      });
      setRegReason('');
      await invalidateField();
      Alert.alert('Request sent', `Attendance regularisation submitted for ${target.name}.`);
    });
  };

  // ─── Permission gate ──────────────────────────────────────────────────────

  if (!canReadField && !canReadAttendance) {
    return (
      <View style={styles.screen}>
        <V101Header title="Field Activity" />
        <View style={styles.emptyBox}>
          <Feather name="shield" size={28} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No field activity access</Text>
          <Text style={styles.emptySub}>
            Your current role permissions do not include Visits & Field Activity.
          </Text>
        </View>
      </View>
    );
  }

  // ─── Shared Timeline Card Renderer (088 / 090 / 095) ───────────────────────

  const renderTimelineList = (targetRep: MappedFieldRep) => {
    if (targetRep.tl.length === 0) {
      return (
        <V101Card>
          <Text style={styles.cardSub}>No timeline events logged yet.</Text>
        </V101Card>
      );
    }
    return (
      <View style={{ marginTop: 4 }}>
        {targetRep.tl.map((item, idx) => {
          const title = item[1];
          const desc = item[2];
          const isFlag = /stop|Flag/i.test(title);
          const isDrive = /^Drive\b/i.test(title);
          const isPunch = /^Checked in|^Ended day/i.test(title);
          const tintBg = isFlag
            ? Colors.goldSoft
            : isDrive
              ? Colors.blueSoft
              : isPunch
                ? Colors.cream
                : Colors.primarySoft;
          const dotColor = isFlag
            ? Colors.amber
            : isDrive
              ? Colors.blue
              : isPunch
                ? Colors.textLight
                : Colors.primary;
          const rightBadge = /ON SITE/i.test(desc) || /\(On site now\)/i.test(title)
            ? 'ON SITE'
            : title.match(/(\d+m|\d+\s*min|\d+h\s*\d+m)/i)?.[0]?.toUpperCase() ||
              desc.match(/^[^·]*·\s*([0-9]+\s*(?:min|m|h(?:\s*[0-9]+m)?))/i)?.[1]?.toUpperCase() ||
              '';

          return (
            <View key={idx} style={styles.tlCardRow}>
              <Text style={styles.tlSideTime}>{item[0]}</Text>
              <View style={styles.tlDotCol}>
                <View style={[styles.tlDot, { backgroundColor: dotColor }]} />
                {idx < targetRep.tl.length - 1 && <View style={styles.tlLine} />}
              </View>
              <View style={[styles.tlColorCard, { backgroundColor: tintBg }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.tlTitle, { flex: 1 }]} numberOfLines={2}>
                    {isDrive ? 'Drive' : title.replace(/\s*\(On site now\)/i, '')}
                  </Text>
                  {rightBadge ? (
                    <Text
                      style={[
                        styles.tlDurBadge,
                        {
                          color: isFlag
                            ? Colors.amber
                            : isDrive
                              ? Colors.blue
                              : Colors.primary,
                        },
                      ]}
                    >
                      {rightBadge}
                    </Text>
                  ) : null}
                </View>
                {desc ? (
                  <Text style={[styles.cardSub, { marginTop: 2 }]}>
                    {isDrive ? `${title.replace(/^Drive\s*/i, '')} · ${desc}` : desc}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  // ─── Shared Person Day Drill-down Renderer (090 / 095) ─────────────────────

  const renderPersonDayView = (rep: MappedFieldRep | null, forDate: string) => {
    const switcherPool = mgrTab === 'report' ? reportReps : todayReps;
    const activeRoute = routeOverrideQuery.data;
    const repPoints = rep?.points || [];
    const replaySampleIdx =
      repPoints.length > 0
        ? Math.max(0, Math.min(repPoints.length - 1, Math.round((repPoints.length - 1) * replay)))
        : -1;
    const firstClock =
      repPoints.length > 0
        ? formatClockIst(repPoints[0].capturedAt || repPoints[0].timestamp)
        : rep?.checkin || 'Start';
    const replayClock =
      replay >= 0.99
        ? 'Now'
        : replaySampleIdx >= 0
          ? formatClockIst(repPoints[replaySampleIdx].capturedAt || repPoints[replaySampleIdx].timestamp)
          : `${Math.round(replay * 100)}%`;
    const validGpsPts = repPoints.filter(
      p => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude)),
    );
    const validStopCoords = [
      ...(rep?.visitRecords || []).filter(
        v =>
          v.latitude != null &&
          v.longitude != null &&
          Number.isFinite(Number(v.latitude)) &&
          Number.isFinite(Number(v.longitude)),
      ),
      ...(rep?.unplannedStops || []).filter(
        s =>
          s.latitude != null &&
          s.longitude != null &&
          Number.isFinite(Number(s.latitude)) &&
          Number.isFinite(Number(s.longitude)),
      ),
    ];
    const hasReplayableRoute = validGpsPts.length >= 2 || validStopCoords.length >= 2;

    if (!rep) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No field record for {forDate}</Text>
          <Text style={styles.emptySub}>Select another date or employee to inspect route history.</Text>
        </View>
      );
    }

    const handleCallRep = () => {
      if (!rep.phone) {
        Alert.alert('Phone unavailable', `${rep.name} does not have a phone number saved in their employee profile.`);
        return;
      }
      openExternalPhone(rep.phone);
    };

    const handleWhatsAppRep = () => {
      if (!rep.phone) {
        Alert.alert('Phone unavailable', `${rep.name} does not have a WhatsApp / mobile number saved in their employee profile.`);
        return;
      }
      openExternalWhatsApp(rep.phone, `Hi ${rep.name}, checking in regarding your field route (${forDate}).`);
    };

    const isMyDayView = !personDayId && !isManager;
    const seekFractionFromX = (x: number) => {
      if (replayTrackWidth <= 1) return;
      const clamped = Math.max(0, Math.min(1, x / replayTrackWidth));
      setPlayingReplay(false);
      setReplay(clamped);
    };

    return (
      <>
        {isMyDayView && (
          <BreadcrumbBar parts={['More', 'Field Activity', 'My day']} />
        )}

        {isManager && personDayId && switcherPool.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {switcherPool.map(member => (
              <FilterChip
                key={member.id}
                label={member.name.split(' ')[0] || member.name}
                active={member.id === rep.id}
                onPress={() => {
                  setPlayingReplay(false);
                  setReplay(1);
                  setPersonDayId(member.id);
                }}
              />
            ))}
          </ScrollView>
        )}

        {isMyDayView ? (
          <Text style={[styles.cardSub, { marginBottom: 2 }]}>
            {forDate} · {rep.name} · {rep.attendance.checkOutAt ? 'full day' : 'so far'}
          </Text>
        ) : (
          <V101Card style={styles.personHeroCard}>
            <Text style={styles.eyebrow}>
              {rep.role.toUpperCase()} · ON DUTY SINCE {rep.checkin}
            </Text>
            <Text style={styles.personHeroTitle}>{rep.where}</Text>
            <View style={styles.heroPillRow}>
              <TagPill
                label={rep.minutesAtCustomers > 0 ? `${rep.minutesAtCustomers} min on site` : rep.attendanceBadge}
                tone="grn"
              />
              <TagPill label={`Visits ${rep.completedVisits} of ${rep.totalVisits}`} tone="gry" />
            </View>
          </V101Card>
        )}

        <V101Card style={styles.mapWrapCard}>
          <TeamFieldMap
            reps={personDayId ? activePersonDayList : myRepList}
            selectedId={rep.id}
            offices={officesList}
            onSelectRep={noopSelect}
            replayProgress={replay}
            isReplaying={playingReplay}
            replayHudText={playingReplay || replay < 1 ? `Replay ${firstClock} → ${replayClock}` : undefined}
            radiusMetres={lookups?.policy.siteRadiusMetres ?? 200}
            legendText={
              rep.hasLocationPoints
                ? `Visits · Route · Office (${rep.points.length} pts · ${rep.dist})`
                : 'Office / site pin preview (no GPS track logged yet)'
            }
            height={isMyDayView ? 210 : 230}
          />

          {(() => {
            const continuity = analyzeRouteContinuity({
              points: rep.points,
              windowStartIso: rep.attendance.checkInAt,
              windowEndIso: rep.attendance.checkOutAt || (forDate === today ? new Date().toISOString() : undefined),
              maxGapMinutes: 15,
            });
            return (
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <TagPill
                  label={
                    routeOverrideQuery.isFetching
                      ? 'Syncing route legs…'
                      : continuity.pointCount === 0
                        ? 'No GPS samples logged'
                        : continuity.passesContinuity
                          ? `Route continuity · max gap ${continuity.maxGapMinutes}m (<= 15m)`
                          : `Gap alert · ${continuity.maxGapMinutes}m gap (> 15m)`
                  }
                  tone={
                    continuity.pointCount === 0
                      ? 'gry'
                      : continuity.passesContinuity
                        ? 'grn'
                        : 'ter'
                  }
                />
                <Text style={styles.cardSub}>{continuity.pointCount} pts</Text>
              </View>
            );
          })()}

          <View style={styles.replayBar}>
            <Pressable
              style={styles.replayPlayBtn}
              onPress={() => {
                if (!playingReplay && !hasReplayableRoute) {
                  Alert.alert('No route points', 'No GPS route points recorded for this employee yet.');
                  return;
                }
                if (replay >= 0.99 && !playingReplay) setReplay(0);
                setPlayingReplay(p => !p);
              }}
            >
              <Feather name={playingReplay ? 'pause' : 'play'} size={13} color="#FFF" />
              <Text style={styles.replayPlayText}>{playingReplay ? 'Pause' : 'Replay route'}</Text>
            </Pressable>
            <View
              style={styles.replayTrackOuter}
              onLayout={e => setReplayTrackWidth(Math.max(1, e.nativeEvent.layout.width))}
              onStartShouldSetResponder={() => true}
              onResponderGrant={e => seekFractionFromX(e.nativeEvent.locationX)}
              onResponderMove={e => seekFractionFromX(e.nativeEvent.locationX)}
            >
              <View style={styles.replayTrackBg}>
                <View style={[styles.replayTrackFill, { width: `${Math.round(replay * 100)}%` }]} />
                <View style={[styles.replayThumb, { left: `${Math.round(replay * 100)}%` }]} />
              </View>
            </View>
            <Text style={styles.replayNowText}>{replay >= 0.99 ? 'now' : replayClock}</Text>
          </View>
        </V101Card>

        {isMyDayView ? (
          <View style={styles.kpiRow3}>
            <KpiTile value={rep.dist} label="travelled" tone="default" style={{ flex: 1, backgroundColor: Colors.cream }} />
            <KpiTile value={rep.travel} label="on the road" tone="default" style={{ flex: 1, backgroundColor: Colors.cream }} />
            <KpiTile value={rep.onsite} label="at customers" tone="default" style={{ flex: 1, backgroundColor: Colors.cream }} />
          </View>
        ) : (
          <View style={styles.kpiRow4}>
            <KpiTile value={rep.dist} label="Distance" tone="default" style={[styles.kpiTileHalf, { backgroundColor: '#F2F5F3' }]} />
            <KpiTile value={rep.travel} label="Travel time" tone="blue" style={styles.kpiTileHalf} />
            <KpiTile value={rep.onsite} label="At customers" tone="default" style={[styles.kpiTileHalf, { backgroundColor: '#F2F5F3' }]} />
            <KpiTile
              value={rep.unplannedStops.length > 0 ? `${rep.unplannedStops.length}` : 'none'}
              label="Unplanned stops"
              sub={rep.idle !== '0m' ? rep.idle : undefined}
              tone={rep.unplannedStops.length > 0 ? 'amber' : 'default'}
              style={[styles.kpiTileHalf, rep.unplannedStops.length === 0 ? { backgroundColor: '#F2F5F3' } : undefined]}
            />
          </View>
        )}

        {isManager && personDayId && (
          <View style={styles.actionBarRow}>
            <PrimaryButton label="Call" icon="phone" variant="outline" small style={{ flex: 1 }} onPress={handleCallRep} />
            <PrimaryButton
              label="WhatsApp"
              variant="outline"
              small
              style={{ flex: 1 }}
              onPress={handleWhatsAppRep}
            />
            <PrimaryButton
              label="Team map"
              variant="primary"
              small
              style={{ flex: 1 }}
              onPress={() => {
                setPersonDayId(null);
                setMgrTab('live');
              }}
            />
          </View>
        )}

        {rep.needsAttention && (
          <V101Card style={{ backgroundColor: Colors.goldSoft }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: Colors.amber }]}>Flags to review</Text>
              {isManager && (
                <PrimaryButton
                  label="Remind"
                  icon="bell"
                  variant="outline"
                  small
                  onPress={() =>
                    setReminderTarget({
                      employeeId: rep.employeeId,
                      name: rep.name,
                      defaultMsg: `Hi ${rep.name}, please update on: ${rep.attentionReasons.join(', ')}.`,
                    })
                  }
                />
              )}
            </View>
            {rep.attentionReasons.map((reason, idx) => (
              <Text key={idx} style={[styles.flagBullet, { color: Colors.text }]}>• {reason}</Text>
            ))}
          </V101Card>
        )}

        <SectionLabel
          right={
            activeRoute?.distanceMethod
              ? `${rep.tl.length} events · ${rep.dist}`
              : `${rep.tl.length} events`
          }
        >
          Today&apos;s timeline
        </SectionLabel>
        {renderTimelineList(rep)}

        <SectionLabel right={`${rep.visitRecords.length} logged`}>Visit log & attachments</SectionLabel>
        {rep.visitRecords.length === 0 ? (
          <V101Card>
            <Text style={styles.cardSub}>No site visits recorded for this day.</Text>
          </V101Card>
        ) : (
          rep.visitRecords.map((v, i) => {
            const lead = leadsById.get(v.leadId);
            const durMins = durationBetweenMinutes(v.checkInAt, v.checkOutAt);
            const inside = v.insideRadius !== false;
            return (
              <Pressable key={v.id} onPress={() => setDetailVisitId(v.id)}>
                <V101Card accentLeft={inside ? Colors.primary : Colors.red}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.cardTitle}>
                        {i + 1}. {lead?.companyName || v.leadId}
                      </Text>
                      <Text style={styles.cardSub}>
                        {formatClockIst(v.checkInAt)}
                        {v.checkOutAt ? ` -> ${formatClockIst(v.checkOutAt)}` : ' (Active)'} · {formatMinutesLabel(durMins)}
                        {v.distanceMetres != null ? ` · ${Math.round(v.distanceMetres)} m` : ''}
                      </Text>
                    </View>
                    <TagPill label={inside ? 'Inside 200m' : 'Outside 200m'} tone={inside ? 'grn' : 'ter'} />
                  </View>
                  <Text style={[styles.linkText, { marginTop: 6 }]}>View notes, photos & voice note ›</Text>
                </V101Card>
              </Pressable>
            );
          })
        )}
      </>
    );
  };

  // ─── MANAGER / ADMIN VIEWS (091-094) ──────────────────────────────────────

  const renderOrgFilterBar = () => {
    const officeLabel = filterOfficeId
      ? lookups?.offices.find(o => o.id === filterOfficeId)?.name || 'Office'
      : 'All offices';
    const managerLabel = filterManagerId
      ? managerOptions.find(m => m.id === filterManagerId)?.name || 'Manager'
      : 'All managers';
    if ((lookups?.offices?.length || 0) <= 1 && managerOptions.length === 0) return null;
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {(lookups?.offices?.length || 0) > 1 && (
          <FilterChip
            label={`Office: ${officeLabel}`}
            active={Boolean(filterOfficeId)}
            onPress={() => setOrgFilterPicker('office')}
          />
        )}
        {managerOptions.length > 0 && (
          <FilterChip
            label={`Manager: ${managerLabel}`}
            active={Boolean(filterManagerId)}
            onPress={() => setOrgFilterPicker('manager')}
          />
        )}
        {(filterOfficeId || filterManagerId) && (
          <FilterChip
            label="Reset filters"
            active={false}
            onPress={() => {
              setFilterOfficeId('');
              setFilterManagerId('');
            }}
          />
        )}
      </ScrollView>
    );
  };

  const renderManagerContent = () => {
    if (personDayId) {
      return renderPersonDayView(activePersonDayRep, mgrTab === 'report' ? reportDate : today);
    }

    const filteredLive = filteredLiveReps;
    const countVisit = todayReps.filter(r => r.st === 'visit').length;
    const countTravel = todayReps.filter(r => r.st === 'travel').length;
    const countIdle = todayReps.filter(r => r.st === 'idle' || r.needsAttention).length;

    const orgFilteredToday = applyOrgFilters(todayReps);
    const checkinsModel = buildFieldCheckinsModel(orgFilteredToday);
    const attentionReps = checkinsModel.attentionRows;
    const liveCheckinsModel = buildFieldCheckinsModel(todayReps);

    const applyCheckinSortAndSearch = (list: MappedFieldRep[]) => {
      const searched = list.filter(r => {
        if (!checkinSearch.trim()) return true;
        const q = checkinSearch.trim().toLowerCase();
        return `${r.name} ${r.role} ${r.officeName || ''} ${r.where}`.toLowerCase().includes(q);
      });
      return [...searched].sort((a, b) => {
        if (checkinSort === 'late') return b.lateMinutes - a.lateMinutes || a.name.localeCompare(b.name);
        if (checkinSort === 'checkin') {
          const am = a.attendance.checkInAt ? Date.parse(a.attendance.checkInAt) : Number.MAX_SAFE_INTEGER;
          const bm = b.attendance.checkInAt ? Date.parse(b.attendance.checkInAt) : Number.MAX_SAFE_INTEGER;
          return am - bm;
        }
        return a.name.localeCompare(b.name);
      });
    };

    const filteredOfficeCheckins = applyCheckinSortAndSearch(
      checkinFilter === 'field'
        ? []
        : checkinFilter === 'attention'
          ? checkinsModel.officeRows.filter(r => r.needsAttention)
          : checkinsModel.officeRows,
    );
    const filteredFieldCheckins = applyCheckinSortAndSearch(
      checkinFilter === 'office'
        ? []
        : checkinFilter === 'attention'
          ? checkinsModel.fieldRows.filter(r => r.needsAttention)
          : checkinsModel.fieldRows,
    );

    if (mgrTab === 'live') {
      const secsAgo = Math.max(0, Math.round((nowTickMs - lastLiveSyncAt) / 1000));
      const updatedLabel = secsAgo < 5 ? 'just now' : secsAgo < 60 ? `${secsAgo}s ago` : `${Math.round(secsAgo / 60)}m ago`;
      const selectedFirstName = selectedRep?.name.split(' ')[0] || 'rep';

      return (
        <>
          <View style={styles.liveBanner}>
            <View style={[styles.liveDot, socketState === 'live' ? styles.liveDotOn : styles.liveDotPoll]} />
            <Text style={styles.liveBannerTxt}>
              {socketState === 'live'
                ? `Live · Socket connected · updated ${updatedLabel}`
                : socketState === 'connecting'
                  ? 'Connecting live tracking stream…'
                  : `Auto-polling · updated ${updatedLabel}`}
            </Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <FilterChip label="All" badge={todayReps.length} active={liveFilter === 'all'} onPress={() => setLiveFilter('all')} />
            <FilterChip label="On a visit" badge={countVisit} active={liveFilter === 'visit'} onPress={() => setLiveFilter('visit')} />
            <FilterChip label="Moving" badge={countTravel} active={liveFilter === 'travel'} onPress={() => setLiveFilter('travel')} />
            <FilterChip label="Flags" badge={countIdle} active={liveFilter === 'idle'} onPress={() => setLiveFilter('idle')} />
          </ScrollView>

          <V101Card>
            <TeamFieldMap
              reps={filteredLive}
              selectedId={selectedRep?.id || ''}
              offices={officesList}
              onSelectRep={id => setSelectedRepId(id)}
              replayProgress={1}
              radiusMetres={lookups?.policy.siteRadiusMetres ?? 200}
              legendText={
                filteredLive.some(r => r.hasLocationPoints)
                  ? `Live team GPS · ${filteredLive.length} staff shown`
                  : 'Team check-ins & pins · awaiting live GPS pings'
              }
              height={240}
            />
          </V101Card>

          {selectedRep && (
            <V101Card highlight style={styles.liveSelectedCard}>
              <View style={styles.rowBetween}>
                <View style={[styles.rowGap, { flex: 1 }]}>
                  <AvatarCircle name={selectedRep.name} color={Colors.primary} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{selectedRep.name}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {selectedRep.where}
                    </Text>
                  </View>
                </View>
                <TagPill
                  label={activityBadgeForRep(selectedRep, Boolean(absentOverrideIds[selectedRep.employeeId])).label}
                  tone={activityBadgeForRep(selectedRep, Boolean(absentOverrideIds[selectedRep.employeeId])).tone}
                />
              </View>

              <View style={styles.liveMiniStrip}>
                <View style={styles.liveMiniCell}>
                  <Text style={styles.liveMiniVal}>{selectedRep.dist}</Text>
                  <Text style={styles.liveMiniLbl}>distance</Text>
                </View>
                <View style={styles.liveMiniCell}>
                  <Text style={styles.liveMiniVal}>{selectedRep.travel}</Text>
                  <Text style={styles.liveMiniLbl}>travel</Text>
                </View>
                <View style={styles.liveMiniCell}>
                  <Text style={styles.liveMiniVal}>
                    {selectedRep.completedVisits} of {selectedRep.totalVisits}
                  </Text>
                  <Text style={styles.liveMiniLbl}>visits</Text>
                </View>
              </View>

              <Text style={[styles.cardSub, { marginTop: 8 }]}>
                {selectedRep.since} · GPS {formatSignalAge(selectedRep.signalAgeMinutes)}
              </Text>

              <View style={styles.btnRow}>
                <PrimaryButton
                  label={`Open ${selectedFirstName}'s day`}
                  style={{ flex: 1 }}
                  small
                  onPress={() => {
                    setReplay(1);
                    setPersonDayId(selectedRep.id);
                  }}
                />
                {selectedRep.needsAttention && (
                  <PrimaryButton
                    label="Remind"
                    icon="bell"
                    variant="outline"
                    small
                    onPress={() =>
                      setReminderTarget({
                        employeeId: selectedRep.employeeId,
                        name: selectedRep.name,
                        defaultMsg: `Hi ${selectedRep.name}, please check in / update status (${selectedRep.attentionReasons.join(', ')}).`,
                      })
                    }
                  />
                )}
              </View>
            </V101Card>
          )}

          {liveCheckinsModel.attentionCount > 0 && (
            <V101Card accentLeft={Colors.red} style={{ backgroundColor: '#FFF9F8' }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: Colors.red }]}>
                    {liveCheckinsModel.attentionCount} {liveCheckinsModel.attentionCount === 1 ? 'person needs' : 'people need'} attention
                  </Text>
                  <Text style={styles.cardSub}>
                    {liveCheckinsModel.attentionRows[0].name}: {liveCheckinsModel.attentionRows[0].attentionReasons.join(' · ')}
                  </Text>
                </View>
                <PrimaryButton
                  label="Review"
                  variant="outline"
                  small
                  onPress={() => {
                    setCheckinFilter('attention');
                    setMgrTab('checkins');
                  }}
                />
              </View>
            </V101Card>
          )}

          <SectionLabel>{`Field team · ${filteredLive.length} of ${todayReps.length} · Tap to pick`}</SectionLabel>
          {filteredLive.length === 0 ? (
            <V101Card>
              <Text style={styles.cardSub}>No field team members match this filter.</Text>
            </V101Card>
          ) : (
            filteredLive.map(rep => {
              const active = rep.id === selectedRep?.id;
              const badge = activityBadgeForRep(rep, Boolean(absentOverrideIds[rep.employeeId]));
              return (
                <Pressable key={rep.id} onPress={() => setSelectedRepId(rep.id)}>
                  <V101Card highlight={active}>
                    <View style={styles.rowBetween}>
                      <View style={[styles.rowGap, { flex: 1 }]}>
                        <AvatarCircle name={rep.name} color={active ? Colors.primary : Colors.blue} size={32} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardTitle}>{rep.name}</Text>
                          <Text style={styles.cardSub} numberOfLines={1}>
                            {rep.where} · {rep.routeText}
                          </Text>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <TagPill label={badge.label} tone={badge.tone} />
                        <Pressable
                          onPress={() => {
                            setReplay(1);
                            setPersonDayId(rep.id);
                          }}
                        >
                          <Text style={styles.linkText}>Day ›</Text>
                        </Pressable>
                      </View>
                    </View>
                  </V101Card>
                </Pressable>
              );
            })
          )}

          {liveCheckinsModel.notIn > 0 && (
            <Pressable
              onPress={() => {
                setCheckinFilter('attention');
                setMgrTab('checkins');
              }}
            >
              <V101Card style={{ backgroundColor: Colors.cream }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardSub}>
                    {liveCheckinsModel.notIn} not checked in yet today · Open Check-ins ›
                  </Text>
                  <Feather name="chevron-right" size={16} color={Colors.primary} />
                </View>
              </V101Card>
            </Pressable>
          )}
        </>
      );
    }

    if (mgrTab === 'checkins') {
      const renderCheckinRow = (rep: MappedFieldRep) => {
        const isMarkedAbsent = Boolean(absentOverrideIds[rep.employeeId]);
        const badge = activityBadgeForRep(rep, isMarkedAbsent);
        const isNotCheckedIn = !rep.attendance.checkInAt && rep.attendance.status !== 'leave';
        const isServerAbsent =
          rep.attendance.status === 'absent' ||
          (attendanceListQuery.data?.data || []).some(a => a.employeeId === rep.employeeId && a.status === 'absent');

        return (
          <V101Card key={rep.id}>
            <View style={styles.rowBetween}>
              <View style={[styles.rowGap, { flex: 1 }]}>
                <AvatarCircle
                  name={rep.name}
                  color={isNotCheckedIn ? Colors.red : rep.missingSignal ? Colors.textLight : Colors.primary}
                  size={34}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{rep.name}</Text>
                  <Text style={styles.cardSub} numberOfLines={2}>
                    {isMarkedAbsent
                      ? 'Marked absent today'
                      : `${rep.where}${rep.attendance.checkInAt ? ` · in ${rep.checkin}` : ''}`}
                    {rep.attentionReasons.length > 0 && !isMarkedAbsent
                      ? ` · ${rep.attentionReasons.join(', ')}`
                      : ''}
                  </Text>
                </View>
              </View>
              <TagPill label={badge.label} tone={badge.tone} />
            </View>

            <View style={[styles.btnRow, { marginTop: 8, flexWrap: 'wrap' }]}>
              {!isNotCheckedIn && (
                <>
                  <PrimaryButton
                    label="Map"
                    variant="outline"
                    small
                    onPress={() => {
                      setSelectedRepId(rep.id);
                      setMgrTab('live');
                    }}
                  />
                  <PrimaryButton
                    label="Day"
                    variant="outline"
                    small
                    onPress={() => {
                      setReplay(1);
                      setPersonDayId(rep.id);
                    }}
                  />
                </>
              )}
              {(rep.needsAttention || isNotCheckedIn) && !isMarkedAbsent && (
                <PrimaryButton
                  label="Remind"
                  small
                  onPress={() =>
                    setReminderTarget({
                      employeeId: rep.employeeId,
                      name: rep.name,
                      defaultMsg: `Hi ${rep.name}, please share a check-in / status update for today (${today}).`,
                    })
                  }
                />
              )}
              {isNotCheckedIn && (
                <Pressable
                  style={[styles.outlineDangerBtn, isMarkedAbsent && styles.outlineNeutralBtn]}
                  onPress={() =>
                    setAbsentOverrideIds(cur => ({
                      ...cur,
                      [rep.employeeId]: !cur[rep.employeeId],
                    }))
                  }
                >
                  <Text style={[styles.outlineDangerText, isMarkedAbsent && { color: Colors.text }]}>
                    {isMarkedAbsent ? 'Undo' : 'Absent'}
                  </Text>
                </Pressable>
              )}
              {(isServerAbsent || isMarkedAbsent) && (
                <PrimaryButton
                  label="Regularise"
                  variant="ghost"
                  small
                  onPress={() =>
                    setRegModalTarget({
                      employeeId: rep.employeeId,
                      name: rep.name,
                      date: today,
                    })
                  }
                />
              )}
            </View>
          </V101Card>
        );
      };

      return (
        <>
          <View style={styles.kpiRow3}>
            <KpiTile
              value={checkinsModel.inOffice}
              label="In office"
              tone="blue"
              active={checkinFilter === 'office'}
              onPress={() => setCheckinFilter(c => (c === 'office' ? 'all' : 'office'))}
            />
            <KpiTile
              value={checkinsModel.inField}
              label="In field"
              tone="green"
              active={checkinFilter === 'field'}
              onPress={() => setCheckinFilter(c => (c === 'field' ? 'all' : 'field'))}
            />
            <KpiTile
              value={checkinsModel.late}
              label="Late"
              tone="amber"
              active={checkinFilter === 'attention'}
              onPress={() => setCheckinFilter(c => (c === 'attention' ? 'all' : 'attention'))}
            />
          </View>

          <View style={styles.kpiRow3}>
            <KpiTile
              value={checkinsModel.notIn}
              label="Not in"
              tone="red"
              active={checkinFilter === 'attention'}
              onPress={() => setCheckinFilter(c => (c === 'attention' ? 'all' : 'attention'))}
            />
            <KpiTile value={checkinsModel.leaveOrAbsent} label="Leave · abs" tone="default" />
            <KpiTile value={checkinsModel.checkedOut} label="Checked out" tone="default" />
          </View>

          {attentionReps.length > 0 && (
            <V101Card accentLeft={Colors.red} style={{ backgroundColor: '#FFF9F8' }}>
              <Text style={[styles.cardTitle, { color: Colors.red }]}>
                {attentionReps[0].name} · {attentionReps[0].attentionReasons[0]}
              </Text>
              <Text style={[styles.cardSub, { marginTop: 2 }]}>
                {attentionReps.length > 1
                  ? `${attentionReps.length} team members have attendance or GPS flags today.`
                  : 'Requires manager review or regularisation.'}
              </Text>
              <View style={[styles.btnRow, { marginTop: 10 }]}>
                <PrimaryButton
                  label="Ask reason"
                  icon="bell"
                  variant="outline"
                  small
                  onPress={() =>
                    setReminderTarget({
                      employeeId: attentionReps[0].employeeId,
                      name: attentionReps[0].name,
                      defaultMsg: `Hi ${attentionReps[0].name}, please share an update on: ${attentionReps[0].attentionReasons.join(', ')}.`,
                    })
                  }
                />
                <PrimaryButton
                  label="Regularise"
                  icon="clock"
                  variant="outline"
                  small
                  onPress={() =>
                    setRegModalTarget({
                      employeeId: attentionReps[0].employeeId,
                      name: attentionReps[0].name,
                      date: today,
                    })
                  }
                />
              </View>
            </V101Card>
          )}

          {renderOrgFilterBar()}

          <SearchBar
            value={checkinSearch}
            onChangeText={setCheckinSearch}
            placeholder="Search team member, office or customer…"
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <FilterChip label="All" badge={orgFilteredToday.length} active={checkinFilter === 'all'} onPress={() => setCheckinFilter('all')} />
            <FilterChip label="Office" badge={checkinsModel.inOffice} active={checkinFilter === 'office'} onPress={() => setCheckinFilter('office')} />
            <FilterChip label="Field" badge={checkinsModel.inField} active={checkinFilter === 'field'} onPress={() => setCheckinFilter('field')} />
            <FilterChip label="Attention" badge={checkinsModel.attentionCount} active={checkinFilter === 'attention'} onPress={() => setCheckinFilter('attention')} />
            <FilterChip
              label={`Sort: ${checkinSort === 'name' ? 'Name' : checkinSort === 'late' ? 'Late' : 'Time'}`}
              active={checkinSort !== 'name'}
              onPress={() => setCheckinSort(s => (s === 'name' ? 'late' : s === 'late' ? 'checkin' : 'name'))}
            />
          </ScrollView>

          {filteredOfficeCheckins.length > 0 && (
            <>
              <SectionLabel right={`${filteredOfficeCheckins.length} staff · ${lookups?.policy.siteRadiusMetres ?? 200}m radius`}>
                Office check-ins
              </SectionLabel>
              {filteredOfficeCheckins.map(renderCheckinRow)}
            </>
          )}

          {filteredFieldCheckins.length > 0 && (
            <>
              <SectionLabel right={`${filteredFieldCheckins.length} active / tracked`}>
                Field staff · tracked while on duty
              </SectionLabel>
              {filteredFieldCheckins.map(renderCheckinRow)}
            </>
          )}

          {filteredOfficeCheckins.length === 0 && filteredFieldCheckins.length === 0 && (
            <V101Card>
              <Text style={styles.cardSub}>No check-ins match the selected filters.</Text>
            </V101Card>
          )}

          <View style={styles.exportRow}>
            <PrimaryButton
              label={exportingBusy ? 'Exporting…' : 'Export Excel'}
              icon="download"
              variant="outline"
              style={{ flex: 1 }}
              disabled={exportingBusy}
              onPress={() =>
                handleServerOrLocalExport({
                  reportType: 'check-ins',
                  format: 'xlsx',
                  fromDate: today,
                  toDate: today,
                  fallbackTables: buildFieldDayReportTables({
                    date: today,
                    reps: orgFilteredToday,
                    leadsById,
                    outcomesById,
                  }),
                })
              }
            />
            <PrimaryButton
              label={exportingBusy ? 'Exporting…' : 'PDF Summary'}
              icon="file-text"
              style={{ flex: 1 }}
              disabled={exportingBusy}
              onPress={() =>
                handleServerOrLocalExport({
                  reportType: 'check-ins',
                  format: 'pdf',
                  fromDate: today,
                  toDate: today,
                  fallbackTables: buildFieldDayReportTables({
                    date: today,
                    reps: orgFilteredToday,
                    leadsById,
                    outcomesById,
                  }),
                })
              }
            />
          </View>
        </>
      );
    }

    if (mgrTab === 'report') {
      const filteredReportReps = applyOrgFilters(reportReps);
      const totalKm = filteredReportReps.reduce((s, r) => s + r.recordedDistanceKm, 0);
      const totalSiteMins = filteredReportReps.reduce((s, r) => s + r.minutesAtCustomers, 0);
      const totalVisits = filteredReportReps.reduce((s, r) => s + r.totalVisits, 0);
      const completedVisits = filteredReportReps.reduce((s, r) => s + r.completedVisits, 0);
      const allVisits = filteredReportReps.flatMap(r => r.visitRecords.map(v => ({ repName: r.name, visit: v })));
      const flaggedReps = filteredReportReps.filter(r => r.needsAttention);

      return (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateStrip}>
            {weekDays.map(d => {
              const active = d.iso === reportDate;
              return (
                <Pressable
                  key={d.iso}
                  style={[styles.datePill, active && styles.datePillActive]}
                  onPress={() => setReportDate(d.iso)}
                >
                  <Text style={[styles.datePillDay, active && { color: 'rgba(255,255,255,0.85)' }]}>{d.day}</Text>
                  <Text style={[styles.datePillNum, active && { color: '#FFF' }]}>{d.num}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {renderOrgFilterBar()}

          <View style={styles.kpiRow4}>
            <KpiTile value={formatDistanceKm(totalKm)} label="Distance" tone="green" style={styles.kpiTileHalf} />
            <KpiTile value={formatMinutesLabel(totalSiteMins)} label="At sites" tone="blue" style={styles.kpiTileHalf} />
            <KpiTile value={`${totalVisits}`} label="Visits" sub={`${completedVisits} done`} tone="default" style={styles.kpiTileHalf} />
            <KpiTile value={`${flaggedReps.length}`} label="Flags" tone={flaggedReps.length > 0 ? 'amber' : 'default'} style={styles.kpiTileHalf} />
          </View>

          <SectionLabel right={`${filteredReportReps.length} people`}>Summary by person</SectionLabel>
          {filteredReportReps.map(rep => (
            <Pressable
              key={rep.id}
              onPress={() => {
                setReplay(1);
                setPersonDayId(rep.id);
              }}
            >
              <V101Card>
                <View style={styles.rowBetween}>
                  <View style={[styles.rowGap, { flex: 1 }]}>
                    <AvatarCircle name={rep.name} color={Colors.primary} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{rep.name}</Text>
                      <Text style={styles.cardSub}>
                        {rep.dist} · {rep.onsite} at sites · {rep.totalVisits} visits
                      </Text>
                    </View>
                  </View>
                  <TagPill label={rep.attendanceBadge} tone={attendanceTone(rep.attendance.status)} />
                </View>
              </V101Card>
            </Pressable>
          ))}

          <SectionLabel right={`${allVisits.length} logged`}>Visit log</SectionLabel>
          {allVisits.length === 0 ? (
            <V101Card>
              <Text style={styles.cardSub}>No customer visits recorded on {reportDate}.</Text>
            </V101Card>
          ) : (
            <>
              {(showAllReportVisits ? allVisits : allVisits.slice(0, 4)).map(({ repName, visit }) => {
                const lead = leadsById.get(visit.leadId);
                const mins = durationBetweenMinutes(visit.checkInAt, visit.checkOutAt);
                const outside = visit.insideRadius === false;
                return (
                  <Pressable key={visit.id} onPress={() => setDetailVisitId(visit.id)}>
                    <V101Card accentLeft={outside ? Colors.red : Colors.primary}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardTitle}>{lead?.companyName || visit.leadId}</Text>
                          <Text style={styles.cardSub}>
                            {repName} · {formatClockIst(visit.checkInAt)}
                            {visit.checkOutAt ? ` -> ${formatClockIst(visit.checkOutAt)}` : ' (Active)'} · {formatMinutesLabel(mins)}
                            {visit.distanceMetres != null ? ` · ${Math.round(visit.distanceMetres)} m` : ''}
                          </Text>
                        </View>
                        <TagPill
                          label={outside ? 'Outside pin' : 'Inside 200m'}
                          tone={outside ? 'ter' : 'grn'}
                        />
                      </View>
                      {visit.outcomeId ? (
                        <Text style={[styles.cardSub, { marginTop: 4 }]}>
                          Outcome: {outcomesById.get(visit.outcomeId) || visit.objectiveResult || 'Recorded'}
                        </Text>
                      ) : null}
                      <Text style={[styles.linkText, { marginTop: 4 }]}>View notes, photos & voice ›</Text>
                    </V101Card>
                  </Pressable>
                );
              })}
              {allVisits.length > 4 && (
                <Pressable
                  style={styles.showMoreVisitsBtn}
                  onPress={() => setShowAllReportVisits(cur => !cur)}
                >
                  <Text style={styles.linkText}>
                    {showAllReportVisits ? 'Show fewer visits' : `Show all ${allVisits.length} visits`}
                  </Text>
                </Pressable>
              )}
            </>
          )}

          {flaggedReps.length > 0 && (
            <>
              <SectionLabel>{`Flags to check · ${flaggedReps.length}`}</SectionLabel>
              {flaggedReps.map(rep => {
                const isNotIn = !rep.attendance.checkInAt && rep.attendance.status !== 'leave';
                return (
                  <V101Card key={rep.id} style={styles.reportFlagCard}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.cardTitle, { flex: 1 }]}>
                        {rep.name} · {rep.attentionReasons[0] || 'Flagged'}
                      </Text>
                      <Pressable
                        onPress={() =>
                          setReminderTarget({
                            employeeId: rep.employeeId,
                            name: rep.name,
                            defaultMsg: `Flag review for ${reportDate}: ${rep.attentionReasons.join(', ')}.`,
                          })
                        }
                      >
                        <Text style={styles.linkText}>Remind</Text>
                      </Pressable>
                    </View>
                    <Text style={[styles.cardSub, { marginTop: 3, color: Colors.text }]}>
                      {rep.attentionReasons.join(' · ')}
                      {rep.where ? ` — ${rep.where}` : ''}
                    </Text>
                    <Pressable
                      style={{ marginTop: 7 }}
                      onPress={() => {
                        if (isNotIn) {
                          setCheckinFilter('attention');
                          setMgrTab('checkins');
                        } else {
                          setSelectedRepId(rep.id);
                          setPersonDayId(rep.id);
                        }
                      }}
                    >
                      <Text style={[styles.linkText, { fontFamily: FontFamily.bold }]}>
                        {isNotIn ? 'Open check-ins ›' : 'See on map ›'}
                      </Text>
                    </Pressable>
                  </V101Card>
                );
              })}
            </>
          )}

          <View style={styles.exportRow}>
            <PrimaryButton
              label={exportingBusy ? 'Exporting…' : 'Download Excel'}
              style={{ flex: 1 }}
              disabled={exportingBusy}
              onPress={() =>
                handleServerOrLocalExport({
                  reportType: 'day-report',
                  format: 'xlsx',
                  fromDate: reportDate,
                  toDate: reportDate,
                  fallbackTables: buildFieldDayReportTables({
                    date: reportDate,
                    reps: filteredReportReps,
                    leadsById,
                    outcomesById,
                  }),
                })
              }
            />
            <PrimaryButton
              label={exportingBusy ? 'Exporting…' : 'PDF'}
              variant="outline"
              style={{ flex: 1 }}
              disabled={exportingBusy}
              onPress={() =>
                handleServerOrLocalExport({
                  reportType: 'day-report',
                  format: 'pdf',
                  fromDate: reportDate,
                  toDate: reportDate,
                  fallbackTables: buildFieldDayReportTables({
                    date: reportDate,
                    reps: filteredReportReps,
                    leadsById,
                    outcomesById,
                  }),
                })
              }
            />
          </View>
          <Text style={styles.exportHintText}>
            Excel saves a CSV of this day · PDF opens the print window
          </Text>
        </>
      );
    }

    // mgrTab === 'perf' (094)
    const filteredPerfReps = applyOrgFilters(perfReps);
    const perfTotalKm = filteredPerfReps.reduce((s, r) => s + r.recordedDistanceKm, 0);
    const perfTotalVisits = filteredPerfReps.reduce((s, r) => s + r.totalVisits, 0);
    const perfInside = filteredPerfReps.reduce((s, r) => s + r.insideRadiusCount, 0);
    const perfOnSite = filteredPerfReps.reduce((s, r) => s + r.minutesAtCustomers, 0);

    return (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {([
            ['today', 'Today'],
            ['yesterday', 'Yesterday'],
            ['week', 'This week'],
            ['7d', 'Last 7 days'],
            ['custom', 'Custom range'],
          ] as Array<[PerfPreset, string]>).map(([k, lbl]) => (
            <FilterChip
              key={k}
              label={lbl}
              active={!perfCustomDate && perfPreset === k}
              onPress={() => {
                setPerfCustomDate(null);
                setPerfPreset(k);
              }}
            />
          ))}
        </ScrollView>

        {perfPreset === 'custom' && !perfCustomDate && (
          <V101Card>
            <Text style={styles.eyebrow}>CUSTOM DATE RANGE</Text>
            <View style={[styles.btnRow, { marginTop: 6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>From (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.textInput}
                  value={customFromDate}
                  onChangeText={setCustomFromDate}
                  placeholder="2026-12-01"
                  autoCapitalize="none"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>To (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.textInput}
                  value={customToDate}
                  onChangeText={setCustomToDate}
                  placeholder="2026-12-26"
                  autoCapitalize="none"
                />
              </View>
            </View>
            {customRangeInvalid && (
              <Text style={styles.flagBullet}>Enter valid dates (From must be on or before To).</Text>
            )}
          </V101Card>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateStrip}>
          {weekDays.map(d => {
            const active = perfCustomDate === d.iso;
            return (
              <Pressable
                key={d.iso}
                style={[styles.datePill, active && styles.datePillActive]}
                onPress={() => setPerfCustomDate(cur => (cur === d.iso ? null : d.iso))}
              >
                <Text style={[styles.datePillDay, active && { color: 'rgba(255,255,255,0.85)' }]}>{d.day}</Text>
                <Text style={[styles.datePillNum, active && { color: '#FFF' }]}>{d.num}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {renderOrgFilterBar()}

        <View style={styles.kpiRow4}>
          <KpiTile value={formatDistanceKm(perfTotalKm)} label="Distance" tone="green" style={styles.kpiTileHalf} />
          <KpiTile value={perfTotalVisits} label="Visits" tone="blue" style={styles.kpiTileHalf} />
          <KpiTile value={perfInside} label="Inside 200m" tone="default" style={styles.kpiTileHalf} />
          <KpiTile value={formatMinutesLabel(perfOnSite)} label="At sites" tone="default" style={styles.kpiTileHalf} />
        </View>

        <SectionLabel right={perfRange.label}>Team performance</SectionLabel>
        {filteredPerfReps.length === 0 ? (
          <V101Card>
            <Text style={styles.cardSub}>No field performance rows returned for {perfRange.label}.</Text>
          </V101Card>
        ) : (
          filteredPerfReps.map(rep => {
            const open = Boolean(expandedPerfIds[rep.id]);
            const uniqueLeads = new Set(rep.visitRecords.map(v => v.leadId).filter(Boolean)).size;
            const followUpsCount = rep.visitRecords.filter(v => Boolean(v.followUpDate)).length;
            const badge = activityBadgeForRep(rep, Boolean(absentOverrideIds[rep.employeeId]));
            const checkedIn = Boolean(rep.attendance.checkInAt);
            const dutyMins = checkedIn
              ? durationBetweenMinutes(rep.attendance.checkInAt, rep.attendance.checkOutAt, nowTickMs)
              : 0;
            const cont = analyzeRouteContinuity({
              points: rep.points,
              windowStartIso: rep.attendance.checkInAt,
              windowEndIso: rep.attendance.checkOutAt || new Date().toISOString(),
              maxGapMinutes: 15,
            });
            const gpsPct = cont.pointCount === 0 ? 0 : cont.passesContinuity ? 100 : Math.max(20, 100 - cont.maxGapMinutes);

            return (
              <V101Card key={rep.id} highlight={open}>
                <Pressable
                  onPress={() => setExpandedPerfIds(cur => ({ ...cur, [rep.id]: !cur[rep.id] }))}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{rep.name}</Text>
                    <TagPill label={badge.label} tone={badge.tone} />
                  </View>

                  {!checkedIn ? (
                    <Text style={[styles.cardSub, { marginTop: 4 }]}>
                      {rep.attendance.status === 'leave'
                        ? 'On approved leave'
                        : rep.attendance.schedule?.startTime
                          ? `Was due by ${rep.attendance.schedule.startTime}`
                          : 'Not checked in yet'}
                    </Text>
                  ) : (
                    <View style={styles.perfDenseGrid}>
                      <View style={styles.perfDenseRow}>
                        <Text style={styles.perfStatLeft}>
                          In{' '}
                          <Text style={{ color: rep.lateMinutes > 0 ? Colors.red : Colors.primary, fontFamily: FontFamily.bold }}>
                            {rep.checkin} {rep.lateMinutes > 0 ? `${rep.lateMinutes}m late` : 'on time'}
                          </Text>
                        </Text>
                        <Text style={styles.perfStatRight}>
                          on duty · <Text style={styles.perfStatBold}>{formatMinutesLabel(dutyMins)}</Text>
                        </Text>
                      </View>
                      <View style={styles.perfDenseRow}>
                        <Text style={styles.perfStatLeft}>
                          Visits <Text style={styles.perfStatBold}>{rep.completedVisits}/{rep.totalVisits}</Text> · {rep.insideRadiusCount}/{rep.totalVisits} in 200 m
                        </Text>
                        <Text style={[styles.perfStatRight, styles.perfStatBold]}>{rep.dist}</Text>
                      </View>
                      <View style={styles.perfDenseRow}>
                        <Text style={styles.perfStatLeft}>
                          Leads <Text style={styles.perfStatBold}>{uniqueLeads} touched</Text>
                        </Text>
                        <Text style={styles.perfStatRight}>
                          F-ups <Text style={styles.perfStatBold}>{followUpsCount} scheduled</Text>
                        </Text>
                      </View>
                      <View style={styles.perfDenseRow}>
                        <Text style={styles.perfStatLeft}>
                          Outcomes <Text style={styles.perfStatBold}>{rep.visitRecords.filter(v => Boolean(v.outcomeId)).length} logged</Text>
                        </Text>
                        <Text
                          style={[
                            styles.perfStatRight,
                            { color: rep.missingSignal ? Colors.red : Colors.primary, fontFamily: FontFamily.semibold },
                          ]}
                        >
                          {rep.missingSignal
                            ? `GPS gap ${formatSignalAge(rep.signalAgeMinutes)}`
                            : `GPS ok · ${gpsPct}%`}
                        </Text>
                      </View>
                    </View>
                  )}

                  {rep.attentionReasons.length > 0 && (
                    <View style={styles.perfFlagStrip}>
                      <Text style={styles.perfFlagText}>
                        {rep.attentionReasons.length} {rep.attentionReasons.length === 1 ? 'flag' : 'flags'} · {rep.attentionReasons.join(' · ')}
                      </Text>
                    </View>
                  )}
                </Pressable>

                {open && (
                  <View style={styles.perfExpand}>
                    <View style={styles.miniMetricRow}>
                      <View style={styles.miniMetric}>
                        <Text style={styles.miniMetricVal}>{rep.dist}</Text>
                        <Text style={styles.miniMetricLbl}>Distance</Text>
                      </View>
                      <View style={styles.miniMetric}>
                        <Text style={styles.miniMetricVal}>{rep.travel}</Text>
                        <Text style={styles.miniMetricLbl}>Travel</Text>
                      </View>
                      <View style={styles.miniMetric}>
                        <Text style={styles.miniMetricVal}>{rep.onsite}</Text>
                        <Text style={styles.miniMetricLbl}>At sites</Text>
                      </View>
                      <View style={styles.miniMetric}>
                        <Text style={styles.miniMetricVal}>{rep.unplannedStops.length}</Text>
                        <Text style={styles.miniMetricLbl}>Stops</Text>
                      </View>
                    </View>
                    <PrimaryButton
                      label="Route & timeline ›"
                      variant="outline"
                      small
                      style={{ marginTop: 10 }}
                      onPress={() => {
                        setReplay(1);
                        setPersonDayId(rep.id);
                      }}
                    />
                  </View>
                )}
              </V101Card>
            );
          })
        )}

        <View style={styles.exportRow}>
          <PrimaryButton
            label={exportingBusy ? 'Exporting…' : 'Download Excel'}
            style={{ flex: 1 }}
            disabled={exportingBusy}
            onPress={() =>
              handleServerOrLocalExport({
                reportType: 'performance',
                format: 'xlsx',
                fromDate: perfRange.fromDate,
                toDate: perfRange.toDate,
                fallbackTables: buildPerformanceExportTables({ label: perfRange.label, reps: filteredPerfReps }),
              })
            }
          />
          <PrimaryButton
            label={exportingBusy ? 'Exporting…' : 'PDF'}
            variant="outline"
            style={{ flex: 1 }}
            disabled={exportingBusy}
            onPress={() =>
              handleServerOrLocalExport({
                reportType: 'performance',
                format: 'pdf',
                fromDate: perfRange.fromDate,
                toDate: perfRange.toDate,
                fallbackTables: buildPerformanceExportTables({ label: perfRange.label, reps: filteredPerfReps }),
              })
            }
          />
        </View>
      </>
    );
  };

  // ─── MEMBER VIEWS (087 · 088 · 089 · 090) ────────────────────────────────

  const renderMemberContent = () => {
    if (memberTab === 'myday') {
      return renderPersonDayView(myRep || null, today);
    }

    if (memberTab === 'setup') {
      const checks = [
        permState.bg,
        permState.fg && permState.services,
        permState.batteryAck,
        permState.notif,
      ];
      const remainingCount = checks.filter(ok => !ok).length;

      return (
        <>
          <BreadcrumbBar parts={['More', 'Field Activity', 'Location setup']} />

          <V101Card highlight style={styles.setupHeroCard}>
            <Text style={styles.eyebrow}>ONE TIME · BEFORE YOUR FIRST DAY</Text>
            <Text style={styles.setupHeroTitle}>Let Grid log your visits</Text>
            <Text style={styles.cardSub}>
              Grid records your route and customer visits only while you are on duty — from Start my day to End my day.
            </Text>
          </V101Card>

          <V101Card>
            <View style={[styles.setupRow, { paddingTop: 4 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setupTitle}>Location · Allow all the time</Text>
                <Text style={styles.cardSub}>So visits are logged with the screen off</Text>
              </View>
              <Switch
                value={permState.bg}
                trackColor={{ true: Colors.primary }}
                onValueChange={async () => {
                  try {
                    await requestFieldLocationPermissions();
                    if (myRep?.attendance?.checkInAt && !myRep?.attendance?.checkOutAt) {
                      await startFieldTrackingLifecycle(Platform.OS);
                      setTrackingNotice(null);
                      await refreshTrackingState();
                    }
                  } catch (err) {
                    Alert.alert('Permission needed', err instanceof Error ? err.message : 'Allow background location in settings.');
                  }
                  await refreshLocationPermissions();
                }}
              />
            </View>

            <View style={styles.setupRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setupTitle}>Precise location</Text>
                <Text style={styles.cardSub}>
                  {permState.services
                    ? 'Needed for the 200 m customer radius'
                    : 'Enable GPS Location Services on your device'}
                </Text>
              </View>
              <Switch
                value={permState.fg && permState.services}
                trackColor={{ true: Colors.primary }}
                onValueChange={async () => {
                  const Location = await import('expo-location');
                  await Location.requestForegroundPermissionsAsync();
                  await refreshLocationPermissions();
                }}
              />
            </View>

            <View style={styles.setupRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setupTitle}>Battery saver off for Grid</Text>
                <Text style={styles.cardSub}>
                  {Platform.OS === 'android'
                    ? 'Xiaomi, Vivo, Oppo and Realme stop apps in the background otherwise'
                    : 'Background refresh enabled on iOS'}
                </Text>
              </View>
              <Switch
                value={permState.batteryAck}
                trackColor={{ true: Colors.primary }}
                onValueChange={val => {
                  setPermState(cur => ({ ...cur, batteryAck: val }));
                  if (val && Platform.OS === 'android') {
                    void Linking.openSettings().catch(() => undefined);
                  }
                }}
              />
            </View>

            <View style={[styles.setupRow, { borderBottomWidth: 0, paddingBottom: 4 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setupTitle}>Notifications</Text>
                <Text style={styles.cardSub}>Shows &quot;Grid · on duty&quot; while sharing</Text>
              </View>
              <Switch
                value={permState.notif}
                trackColor={{ true: Colors.primary }}
                onValueChange={async () => {
                  try {
                    const Notifications = await import('expo-notifications');
                    const res = await Notifications.requestPermissionsAsync();
                    setPermState(cur => ({ ...cur, notif: res.status === 'granted' }));
                  } catch {
                    Alert.alert('Notifications', 'Enable notification permission in device settings.');
                  }
                }}
              />
            </View>
          </V101Card>

          <View style={remainingCount === 0 ? styles.setupAlertReady : styles.setupAlertAmber}>
            <Text style={styles.setupAlertTitle}>
              {remainingCount === 0
                ? 'All 4 settings enabled'
                : `${remainingCount} ${remainingCount === 1 ? 'setting' : 'settings'} left`}
            </Text>
            <Text style={styles.setupAlertSub}>
              {remainingCount === 0
                ? 'Location, battery saver and notifications are configured for full-day route capture.'
                : 'Tracking may stop when the screen is off.'}
            </Text>
          </View>

          <PrimaryButton
            label="Save & continue"
            onPress={() => setMemberTab('duty')}
          />

          <V101Card>
            <Text style={styles.cardTitle}>Active field policy & offline queue</Text>
            <Text style={styles.cardSub}>
              Site radius {lookups?.policy.siteRadiusMetres ?? 200} m · Location ping every{' '}
              {Math.round((trackingState?.intervalMs ?? 30_000) / 1000)}s · Unplanned stop threshold{' '}
              {lookups?.policy.unplannedStopMinutes ?? 10} min
            </Text>
            <Text style={[styles.cardSub, { marginTop: 6 }]}>
              Queued GPS points: {trackingState?.pendingCount ?? 0} live / {trackingState?.fieldPendingCount ?? 0} route · Queued offline actions: {offlineOverlay?.pendingActionCount ?? 0}
            </Text>
            <View style={[styles.btnRow, { marginTop: 12 }]}>
              <PrimaryButton
                label="Sync GPS & queue"
                icon="navigation"
                variant="outline"
                small
                style={{ flex: 1 }}
                onPress={handlePingLocation}
              />
              <PrimaryButton
                label="Open Sync screen"
                icon="refresh-cw"
                variant="outline"
                small
                style={{ flex: 1 }}
                onPress={() => router.push('/(app)/sync' as never)}
              />
            </View>
          </V101Card>

          {Platform.OS !== 'web' && (
            <PrimaryButton
              label="Open device app settings"
              icon="settings"
              variant="outline"
              small
              onPress={() => void Linking.openSettings()}
            />
          )}
        </>
      );
    }

    // memberTab === 'duty' (088 On duty · 089 End of day)
    const att = myRep?.attendance;
    const isCheckedIn = Boolean(att?.checkInAt || offlineOverlay?.queuedCheckIn) && !offlineOverlay?.queuedCheckOut;
    const isCheckedOut = Boolean(att?.checkOutAt || offlineOverlay?.queuedCheckOut);
    const activeVisit = myRep?.activeVisit;
    const queuedActiveVisit = offlineOverlay?.queuedActiveVisit;
    const selectedOffice = lookups?.offices.find(o => o.id === selectedOfficeId);
    const officeName = selectedOffice?.name || 'Select office';
    const officeFence = evaluateGeofence({
      userLat: liveGps?.latitude,
      userLng: liveGps?.longitude,
      targetLat: selectedOffice?.latitude,
      targetLng: selectedOffice?.longitude,
      radiusMetres: (selectedOffice as any)?.geofenceRadiusMetres ?? lookups?.policy.siteRadiusMetres ?? 200,
    });
    const siteRadiusMetres = lookups?.policy.siteRadiusMetres ?? 200;

    const visitedLeadIds = new Set((myRep?.visitRecords || []).map(v => v.leadId));
    const plannedNextLeads = (lookups?.leads || [])
      .filter(l => (!myEmployeeId || l.ownerId === myEmployeeId) && !visitedLeadIds.has(l.id))
      .slice(0, 3);

    const candidateLeads = (lookups?.leads || [])
      .filter(l => {
        if (!leadSearch.trim()) return true;
        const q = leadSearch.trim().toLowerCase();
        return `${l.companyName} ${l.city || ''} ${l.code || ''}`.toLowerCase().includes(q);
      })
      .slice(0, 25);

    const dutyElapsedMins = isCheckedIn && !isCheckedOut
      ? durationBetweenMinutes(att?.checkInAt || offlineOverlay?.queuedCheckIn?.createdAt, null, nowTickMs)
      : isCheckedOut
        ? durationBetweenMinutes(att?.checkInAt, att?.checkOutAt || offlineOverlay?.queuedCheckOut?.createdAt, nowTickMs)
        : 0;

    return (
      <>
        {(offlineOverlay?.pendingActionCount || 0) > 0 || (trackingState?.pendingCount || 0) > 0 ? (
          <V101Card accentLeft={Colors.gold} style={{ backgroundColor: '#FFFDF2' }}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.cardTitle}>Offline queue waiting to sync</Text>
                <Text style={styles.cardSub}>
                  {offlineOverlay?.pendingActionCount ?? 0} action(s) · {Math.max(trackingState?.pendingCount ?? 0, trackingState?.fieldPendingCount ?? 0)} GPS point(s)
                </Text>
              </View>
              <PrimaryButton label="Sync" icon="refresh-cw" small onPress={handlePingLocation} />
            </View>
          </V101Card>
        ) : null}

        {isCheckedOut ? (
          /* 089 End-of-day summary */
          <>
            <Pressable onPress={() => setEodExpanded(v => !v)}>
              <V101Card style={styles.eodBannerCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>Off duty · location sharing stopped</Text>
                  <Feather name={eodExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textMuted} />
                </View>
                <Text style={[styles.cardSub, { marginTop: 2 }]}>
                  {offlineOverlay?.queuedCheckOut
                    ? `Day ended offline at ${formatClockIst(offlineOverlay.queuedCheckOut.createdAt)} · waiting to sync`
                    : `Day ended ${formatClockIst(att?.checkOutAt)} · report sent to your manager`}
                </Text>
              </V101Card>
            </Pressable>

            <V101Card highlight style={styles.eodMintSummary}>
              <Text style={styles.eodBigHeadline}>
                {myRep?.totalVisits ?? 0} visits · {myRep?.onsite || '0m'}
              </Text>
              <Text style={styles.eodSubHeadline}>
                at customers today · {myRep?.dist || '0.0 km'} travelled
              </Text>
            </V101Card>

            {(() => {
              const eodCont = myRep
                ? analyzeRouteContinuity({
                    points: myRep.points,
                    windowStartIso: att?.checkInAt,
                    windowEndIso: att?.checkOutAt || new Date().toISOString(),
                    maxGapMinutes: 15,
                  })
                : null;
              const breaksMins = Math.max(
                0,
                dutyElapsedMins - (myRep?.travelMinutes || 0) - (myRep?.minutesAtCustomers || 0),
              );
              const stopCount = myRep?.unplannedStops?.length || 0;
              return (
                <V101Card>
                  <KvRow
                    label="Checked in → out"
                    value={`${formatClockIst(att?.checkInAt)} — ${formatClockIst(att?.checkOutAt || offlineOverlay?.queuedCheckOut?.createdAt)}`}
                    mono
                  />
                  <KvRow label="On the road" value={myRep?.travel || '0m'} mono />
                  <KvRow label="At customers" value={myRep?.onsite || '0m'} mono />
                  <KvRow label="Office & breaks" value={formatMinutesLabel(breaksMins)} mono />
                  <KvRow
                    label="Unplanned stops"
                    value={stopCount > 0 ? `${stopCount} (${myRep?.idle})` : 'none'}
                    mono
                  />
                  <KvRow
                    label="No-signal gaps"
                    value={
                      eodCont && !eodCont.passesContinuity && eodCont.pointCount > 0
                        ? `max ${eodCont.maxGapMinutes}m`
                        : 'none'
                    }
                    mono
                    last
                  />
                </V101Card>
              );
            })()}

            <V101Card>
              <Text style={[styles.eyebrow, { marginBottom: 6 }]}>VISITS</Text>
              {(myRep?.visitRecords || []).length === 0 ? (
                <Text style={styles.cardSub}>No site visits recorded today.</Text>
              ) : (
                myRep!.visitRecords.map((v, i) => {
                  const lead = leadsById.get(v.leadId);
                  const mins = durationBetweenMinutes(v.checkInAt, v.checkOutAt);
                  const last = i === myRep!.visitRecords.length - 1;
                  return (
                    <Pressable key={v.id} onPress={() => setDetailVisitId(v.id)}>
                      <KvRow
                        label={`${formatClockIst(v.checkInAt)} · ${lead?.companyName || v.leadId}`}
                        value={formatMinutesLabel(mins)}
                        mono
                        last={last}
                      />
                    </Pressable>
                  );
                })
              )}
            </V101Card>

            <View style={styles.btnRow}>
              <PrimaryButton
                label="Inspect full route"
                icon="map"
                variant="outline"
                small
                style={{ flex: 1 }}
                onPress={() => setMemberTab('myday')}
              />
              <PrimaryButton
                label="Regularise"
                icon="clock"
                variant="outline"
                small
                style={{ flex: 1 }}
                onPress={() =>
                  setRegModalTarget({
                    employeeId: myEmployeeId || myRep?.employeeId || '',
                    name: user?.displayName || 'Me',
                    date: today,
                  })
                }
              />
            </View>
          </>
        ) : (
          /* 088 Today on duty / Off duty start */
          <V101Card style={isCheckedIn ? styles.dutyLightCard : undefined}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                {isCheckedIn && <View style={styles.dutyLiveDot} />}
                <Text style={styles.cardTitle}>
                  {isCheckedIn ? 'On duty · sharing location' : 'WORKING DAY · NOT STARTED'}
                </Text>
              </View>
              <Text style={styles.dutyElapsedClock}>
                {isCheckedIn ? formatMinutesLabel(dutyElapsedMins) || '0m' : 'Off duty'}
              </Text>
            </View>

            <Text style={[styles.cardSub, { marginTop: 4 }]}>
              {isCheckedIn
                ? offlineOverlay?.queuedCheckIn && !att?.checkInAt
                  ? `Checked in offline · ${formatClockIst(offlineOverlay.queuedCheckIn.createdAt)} · synced when online.`
                  : `Checked in ${formatClockIst(att?.checkInAt)}${myRep?.officeName ? ` · ${myRep.officeName}` : ''}. Your manager sees your location only while you are on duty.`
                : 'Select your starting office and tap Start my day to check in.'}
            </Text>

            {!isCheckedIn && (
              <>
                <Pressable style={styles.officePickBtn} onPress={() => setOfficePickerOpen(true)}>
                  <Feather name="map-pin" size={14} color={Colors.primary} />
                  <Text style={styles.officePickText} numberOfLines={1}>{officeName}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
                <View style={[styles.rowBetween, { marginTop: 8 }]}>
                  <TagPill
                    label={
                      gpsPreviewBusy
                        ? 'Checking GPS…'
                        : officeFence
                          ? officeFence.insideRadius
                            ? `${officeFence.distanceMetres} m · within ${officeFence.radiusMetres} m ✓`
                            : `${officeFence.distanceMetres} m · outside ${officeFence.radiusMetres} m (reason req.)`
                          : liveGps
                            ? `GPS ready (${liveGps.accuracyMetres ?? '—'} m acc.)`
                            : 'GPS pending'
                    }
                    tone={officeFence ? (officeFence.insideRadius ? 'grn' : 'gld') : 'gry'}
                  />
                  <Pressable onPress={() => void refreshLiveGpsPreview()}>
                    <Text style={styles.linkText}>Refresh GPS</Text>
                  </Pressable>
                </View>
                <PrimaryButton
                  label="Start my day"
                  icon="play"
                  disabled={!canWriteField && !canReadAttendance}
                  onPress={handleMemberDayStart}
                  style={{ marginTop: 10 }}
                />
              </>
            )}

            {isCheckedIn && (
              <>
                <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <TagPill
                    label={
                      trackingState?.isTaskRunning
                        ? `Route tracking active${trackingState.pendingCount ? ` · ${trackingState.pendingCount} queued` : ''}`
                        : trackingState?.pendingCount
                          ? `Tracking paused · ${trackingState.pendingCount} queued`
                          : 'Route tracking paused'
                    }
                    tone={trackingState?.isTaskRunning ? 'grn' : 'gld'}
                  />
                  {!trackingState?.isTaskRunning ? (
                    <Pressable
                      onPress={() =>
                        runAction('Starting route tracking…', async () => {
                          await startFieldTrackingLifecycle(Platform.OS);
                          setTrackingNotice(null);
                          await refreshTrackingState();
                        })
                      }
                    >
                      <Text style={styles.linkText}>Resume tracking ›</Text>
                    </Pressable>
                  ) : (
                    <Pressable onPress={handlePingLocation}>
                      <Text style={styles.linkText}>Sync GPS</Text>
                    </Pressable>
                  )}
                </View>

                {trackingNotice ? (
                  <Text style={[styles.cardSub, { color: Colors.amber, marginTop: 6 }]}>{trackingNotice}</Text>
                ) : null}

                {!confirmEndDay ? (
                  <PrimaryButton
                    label="End my day"
                    variant="outline"
                    small
                    style={{ marginTop: 10, backgroundColor: '#FFF' }}
                    onPress={() => setConfirmEndDay(true)}
                  />
                ) : (
                  <View style={styles.confirmBox}>
                    <Text style={styles.cardTitle}>End working day now?</Text>
                    <Text style={styles.cardSub}>Records your server check-out time and stops location sharing.</Text>
                    <View style={[styles.btnRow, { marginTop: 8 }]}>
                      <PrimaryButton label="Not yet" variant="outline" small style={{ flex: 1, backgroundColor: '#FFF' }} onPress={() => setConfirmEndDay(false)} />
                      <PrimaryButton label="End my day" variant="danger" small style={{ flex: 1 }} onPress={handleMemberDayEnd} />
                    </View>
                  </View>
                )}
              </>
            )}

            <Pressable
              style={{ marginTop: 10 }}
              onPress={() =>
                setRegModalTarget({
                  employeeId: myEmployeeId || myRep?.employeeId || '',
                  name: user?.displayName || 'Me',
                  date: today,
                })
              }
            >
              <Text style={styles.linkText}>
                Need to correct a punch? Request regularisation ›
              </Text>
            </Pressable>
          </V101Card>
        )}

        {!isCheckedOut && (activeVisit || queuedActiveVisit) && (
          <V101Card highlight accentLeft={Colors.primary} style={{ backgroundColor: Colors.primarySoft }}>
            {(() => {
              const targetLeadId = activeVisit?.leadId || queuedActiveVisit!.leadId;
              const targetLead = leadsById.get(targetLeadId);
              const checkInIso = activeVisit?.checkInAt || queuedActiveVisit!.checkInAt;
              const activeMins = durationBetweenMinutes(checkInIso, null, nowTickMs);
              const inside = activeVisit ? activeVisit.insideRadius !== false : true;
              return (
                <>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{targetLead?.companyName || 'Customer site'}</Text>
                      <Text style={styles.cardSub}>
                        Checked in {formatClockIst(checkInIso)} ·{' '}
                        {inside ? `inside ${siteRadiusMetres} m` : `outside ${siteRadiusMetres} m`}
                        {activeVisit?.distanceMetres != null ? ` (${Math.round(activeVisit.distanceMetres)} m)` : ''}
                      </Text>
                    </View>
                    <TagPill label="ON SITE" tone={inside ? 'grn' : 'ter'} />
                  </View>
                  <Text style={styles.liveVisitTimer}>{formatHmsTimer(activeMins)}</Text>
                  <View style={[styles.btnRow, { marginTop: 8 }]}>
                    <PrimaryButton
                      label="Log visit"
                      small
                      style={{ flex: 1 }}
                      onPress={() => setMediaNoteModalOpen(true)}
                    />
                    <PrimaryButton
                      label="Check out"
                      variant="outline"
                      small
                      style={{ flex: 1, backgroundColor: '#FFF' }}
                      onPress={() => setCheckoutModalOpen(true)}
                    />
                  </View>
                  {activeVisit ? (
                    <Pressable
                      style={{ marginTop: 8 }}
                      onPress={() => router.push(`/(app)/leads/${activeVisit.leadId}` as never)}
                    >
                      <Text style={styles.linkText}>Open lead details ›</Text>
                    </Pressable>
                  ) : null}
                </>
              );
            })()}
          </V101Card>
        )}

        {!isCheckedOut && !activeVisit && !queuedActiveVisit && plannedNextLeads.length > 0 && (
          <>
            <SectionLabel right="Follow-ups & leads">Planned next visit</SectionLabel>
            {plannedNextLeads.map(lead => {
              const fence = evaluateGeofence({
                userLat: liveGps?.latitude,
                userLng: liveGps?.longitude,
                targetLat: lead.siteLatitude,
                targetLng: lead.siteLongitude,
                radiusMetres: siteRadiusMetres,
              });
              return (
                <V101Card key={`planned-${lead.id}`} style={styles.plannedStopCard}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>{lead.companyName}</Text>
                      <Text style={styles.cardSub} numberOfLines={1}>
                        {[lead.city, fence ? `${fence.distanceMetres} m away` : '', lead.followUpDate ? `Due ${lead.followUpDate}` : 'Planned']
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <PrimaryButton label="Check in" small onPress={() => handleLeadVisitCheckIn(lead)} />
                  </View>
                </V101Card>
              );
            })}
          </>
        )}

        {!isCheckedOut && !activeVisit && !queuedActiveVisit && (
          <>
            <SectionLabel right={`${candidateLeads.length} leads`}>Start a customer visit</SectionLabel>
            <SearchBar value={leadSearch} onChangeText={setLeadSearch} placeholder="Search customer or city…" />
            {candidateLeads.length === 0 ? (
              <V101Card>
                <Text style={styles.cardSub}>No matching leads found.</Text>
              </V101Card>
            ) : (
              candidateLeads.map(lead => {
                const queuedPin = offlineOverlay?.queuedSitePinsByLead?.[lead.id];
                const effectiveLat = queuedPin?.latitude ?? lead.siteLatitude;
                const effectiveLng = queuedPin?.longitude ?? lead.siteLongitude;
                const pinned = effectiveLat != null && effectiveLng != null;
                const siteFence = evaluateGeofence({
                  userLat: liveGps?.latitude,
                  userLng: liveGps?.longitude,
                  targetLat: effectiveLat,
                  targetLng: effectiveLng,
                  radiusMetres: siteRadiusMetres,
                });
                return (
                  <V101Card key={lead.id}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{lead.companyName}</Text>
                        <Text style={styles.cardSub} numberOfLines={1}>
                          {[
                            lead.city,
                            siteFence ? `${siteFence.distanceMetres} m away` : '',
                            lead.followUpDate ? `Follow-up ${lead.followUpDate}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Customer lead'}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TagPill
                          label={
                            siteFence
                              ? siteFence.insideRadius
                                ? `<= ${siteRadiusMetres}m`
                                : `>${siteRadiusMetres}m`
                              : pinned
                                ? 'Pinned'
                                : 'No pin'
                          }
                          tone={
                            siteFence
                              ? siteFence.insideRadius
                                ? 'grn'
                                : 'ter'
                              : pinned
                                ? 'grn'
                                : 'gld'
                          }
                        />
                        <PrimaryButton label="Check in" small onPress={() => handleLeadVisitCheckIn(lead)} />
                      </View>
                    </View>
                  </V101Card>
                );
              })
            )}
          </>
        )}

        {!isCheckedOut && myRep && myRep.tl.length > 0 && (
          <>
            <SectionLabel right={`${myRep.completedVisits} of ${myRep.totalVisits} visits`}>
              Today&apos;s drive &amp; timeline
            </SectionLabel>
            {renderTimelineList(myRep)}
          </>
        )}
      </>
    );
  };

  // ─── Render Shell + Modals ────────────────────────────────────────────────

  const isLoadingInitial = lookupsQuery.isLoading && todaySummaryQuery.isLoading;

  return (
    <View style={styles.screen}>
      <V101Header
        title={
          personDayId && activePersonDayRep
            ? activePersonDayRep.name
            : isManager
              ? 'Field Activity'
              : memberTab === 'setup'
                ? 'Location setup'
                : memberTab === 'myday'
                  ? 'My day'
                  : 'Today · on duty'
        }
        showBack
        showBell={false}
        onBack={() => (personDayId ? setPersonDayId(null) : router.back())}
        rightText={busyMsg ? 'Saving…' : 'Refresh'}
        onRightText={handleRefresh}
      />

      {!personDayId && (
        <View style={styles.tabWrap}>
          {isManager ? (
            <SegmentedTabs
              options={[
                { key: 'live', label: 'Live map' },
                { key: 'checkins', label: 'Check-ins' },
                { key: 'report', label: 'Report' },
                { key: 'perf', label: 'Performance' },
              ]}
              value={mgrTab}
              onChange={setMgrTab}
              small
            />
          ) : (
            <SegmentedTabs
              options={[
                { key: 'duty', label: 'On duty' },
                { key: 'myday', label: 'My day' },
                { key: 'setup', label: 'Location setup' },
              ]}
              value={memberTab}
              onChange={setMemberTab}
              small
            />
          )}
          <Text style={styles.tabExplainer}>
            {isManager
              ? mgrTab === 'live'
                ? 'Live positions, active customer visits & route replay while staff are on duty.'
                : mgrTab === 'checkins'
                ? 'Office check-ins within 120 m radius & field staff live status.'
                : mgrTab === 'report'
                ? 'Daily travel distance, visits, time on site & exceptions · export Excel or PDF.'
                : 'Daily or weekly team scorecard with 200 m radius compliance, leads & tasks.'
              : memberTab === 'duty'
              ? 'Start my day to begin route logging; check in at customer sites inside 200 m.'
              : memberTab === 'myday'
              ? 'Your chronological route stops, travel times & site visits today.'
              : 'Required background permissions so GPS tracking stays reliable when locked.'}
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={Colors.primary} />}
      >
        {isLoadingInitial ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.cardSub}>Loading live field activity…</Text>
          </View>
        ) : todaySummaryQuery.isError ? (
          <V101Card accentLeft={Colors.red}>
            <Text style={styles.cardTitle}>Unable to load field summary</Text>
            <Text style={styles.cardSub}>
              {todaySummaryQuery.error instanceof Error ? todaySummaryQuery.error.message : 'Check connection and retry.'}
            </Text>
            <PrimaryButton label="Retry" variant="outline" small style={{ marginTop: 10 }} onPress={handleRefresh} />
          </V101Card>
        ) : isManager ? (
          renderManagerContent()
        ) : (
          renderMemberContent()
        )}
      </ScrollView>

      {/* Office picker for Member Check-in */}
      <PickerSheet
        visible={officePickerOpen}
        title="Select office for attendance"
        options={(lookups?.offices || []).map(o => ({ value: o.id, label: o.name, sub: o.city }))}
        selected={selectedOfficeId}
        onSelect={v => {
          setSelectedOfficeId(v);
          setOfficePickerOpen(false);
        }}
        onClose={() => setOfficePickerOpen(false)}
      />

      {/* Outside site/office radius reason modal */}
      <Modal
        visible={Boolean(outsideReasonModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setOutsideReasonModal(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOutsideReasonModal(null)} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetOuter}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Outside radius reason</Text>
            <Text style={styles.cardSub}>
              Your GPS location is outside the configured radius. Explain briefly to complete check-in.
            </Text>
            <TextInput
              style={styles.textInput}
              value={outsideReasonText}
              onChangeText={setOutsideReasonText}
              placeholder="e.g. Gate security parking / client met at annex"
              multiline
            />
            <View style={[styles.btnRow, { marginTop: 12 }]}>
              <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setOutsideReasonModal(null)} />
              <PrimaryButton label="Submit check-in" style={{ flex: 1 }} onPress={handleSubmitOutsideReason} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Active visit Outcome & Check-out modal */}
      <Modal
        visible={checkoutModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCheckoutModalOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setCheckoutModalOpen(false)} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetOuter}>
          <ScrollView style={styles.sheet} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>Complete visit & check out</Text>
            <Text style={styles.fieldLabel}>Outcome *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(lookups?.visitOutcomes || []).map(o => (
                <FilterChip
                  key={o.id}
                  label={o.name || o.code || o.id}
                  active={outcomeId === o.id}
                  onPress={() => setOutcomeId(o.id)}
                />
              ))}
            </ScrollView>

            <Text style={styles.fieldLabel}>Objective result *</Text>
            <TextInput
              style={styles.textInput}
              value={objectiveResult}
              onChangeText={setObjectiveResult}
              placeholder="Completed"
            />

            <Text style={styles.fieldLabel}>Next step *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(lookups?.nextStepTypes || []).map(n => (
                <FilterChip
                  key={n.id}
                  label={n.name || n.code || n.id}
                  active={nextStepTypeId === n.id}
                  onPress={() => setNextStepTypeId(n.id)}
                />
              ))}
            </ScrollView>
            <TextInput
              style={styles.textInput}
              value={nextStepText}
              onChangeText={setNextStepText}
              placeholder="Or describe next step…"
            />

            <Text style={styles.fieldLabel}>Next follow-up date (YYYY-MM-DD, optional)</Text>
            <TextInput
              style={styles.textInput}
              value={followUpDate}
              onChangeText={setFollowUpDate}
              placeholder="e.g. 2026-12-20"
            />

            <Text style={styles.fieldLabel}>Notes</Text>
            <TextInput
              style={[styles.textInput, { minHeight: 68 }]}
              value={visitNotes}
              onChangeText={setVisitNotes}
              placeholder="Key customer discussion notes…"
              multiline
            />

            <Text style={styles.fieldLabel}>Photos & Voice note</Text>
            <VisitMediaComposer
              photos={visitPhotos}
              onChangePhotos={setVisitPhotos}
              voiceNote={visitVoiceNote}
              onChangeVoiceNote={setVisitVoiceNote}
              disabled={Boolean(busyMsg)}
            />

            <View style={[styles.btnRow, { marginTop: 14, marginBottom: 16 }]}>
              <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setCheckoutModalOpen(false)} />
              <PrimaryButton label="Save & check out" style={{ flex: 1 }} onPress={handleCompleteActiveVisit} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Mid-visit Note, Photo & Voice Note modal */}
      <Modal
        visible={mediaNoteModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMediaNoteModalOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setMediaNoteModalOpen(false)} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetOuter}>
          <ScrollView style={styles.sheet} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>Add visit note, photo or voice</Text>
            <TextInput
              style={[styles.textInput, { minHeight: 72 }]}
              value={mediaNoteText}
              onChangeText={setMediaNoteText}
              placeholder="Observations, customer feedback, or site conditions…"
              multiline
            />
            <VisitMediaComposer
              photos={mediaNotePhotos}
              onChangePhotos={setMediaNotePhotos}
              voiceNote={mediaNoteVoice}
              onChangeVoiceNote={setMediaNoteVoice}
              disabled={Boolean(busyMsg)}
            />
            <View style={[styles.btnRow, { marginTop: 14, marginBottom: 16 }]}>
              <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setMediaNoteModalOpen(false)} />
              <PrimaryButton label="Save to visit" style={{ flex: 1 }} onPress={handleSaveVisitMediaNote} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Visit Detail modal (Notes, Photos & Voice Playback) */}
      <Modal
        visible={Boolean(detailVisitId)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailVisitId(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setDetailVisitId(null)} />
        <View style={styles.sheetOuter}>
          <ScrollView style={styles.sheet}>
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>Visit log details</Text>
              <Pressable onPress={() => setDetailVisitId(null)}>
                <Text style={styles.linkText}>Close</Text>
              </Pressable>
            </View>
            {visitDetailQuery.isLoading ? (
              <View style={{ padding: 24, alignItems: 'center' }}>
                <ActivityIndicator color={Colors.primary} />
              </View>
            ) : visitDetailQuery.data?.visit ? (
              (() => {
                const v = visitDetailQuery.data.visit;
                const lead = leadsById.get(v.leadId);
                return (
                  <View style={{ gap: 10, paddingBottom: 20 }}>
                    <V101Card>
                      <Text style={styles.cardTitle}>{lead?.companyName || v.leadId}</Text>
                      <Text style={styles.cardSub}>
                        {formatClockIst(v.checkInAt)}
                        {v.checkOutAt ? ` -> ${formatClockIst(v.checkOutAt)}` : ' (Active)'} ·{' '}
                        {formatMinutesLabel(durationBetweenMinutes(v.checkInAt, v.checkOutAt))}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        <TagPill
                          label={v.insideRadius === false ? 'Outside 200m' : 'Inside 200m'}
                          tone={v.insideRadius === false ? 'ter' : 'grn'}
                        />
                        {v.distanceMetres != null && (
                          <TagPill label={`${Math.round(v.distanceMetres)} m from pin`} tone="blue" />
                        )}
                        {v.outcomeId && (
                          <TagPill
                            label={outcomesById.get(v.outcomeId) || v.objectiveResult || 'Outcome saved'}
                            tone="gld"
                          />
                        )}
                      </View>
                      {v.outsideRadiusReason ? (
                        <Text style={[styles.cardSub, { marginTop: 6 }]}>
                          Outside radius reason: {v.outsideRadiusReason}
                        </Text>
                      ) : null}
                      {v.notes ? (
                        <Text style={[styles.cardSub, { marginTop: 6, color: Colors.text }]}>
                          Outcome note: {v.notes}
                        </Text>
                      ) : null}
                    </V101Card>

                    <VisitMediaViewer
                      attachmentIds={v.attachmentIds || []}
                      comments={visitDetailQuery.data.comments}
                      notes={visitDetailQuery.data.notes}
                    />
                  </View>
                );
              })()
            ) : (
              <Text style={styles.cardSub}>Unable to load visit details.</Text>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Attendance Regularisation modal */}
      <Modal
        visible={Boolean(regModalTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setRegModalTarget(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setRegModalTarget(null)} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetOuter}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              Regularise attendance · {regModalTarget?.name}
            </Text>
            <Text style={styles.cardSub}>Date: {regModalTarget?.date}</Text>
            <Text style={styles.fieldLabel}>Corrected check-in (HH:MM IST)</Text>
            <TextInput style={styles.textInput} value={regTime} onChangeText={setRegTime} placeholder="09:30" />
            <Text style={styles.fieldLabel}>Corrected check-out (HH:MM IST, optional)</Text>
            <TextInput style={styles.textInput} value={regOutTime} onChangeText={setRegOutTime} placeholder="18:15" />
            <Text style={styles.fieldLabel}>Reason *</Text>
            <TextInput
              style={[styles.textInput, { minHeight: 60 }]}
              value={regReason}
              onChangeText={setRegReason}
              placeholder="e.g. Network outage during morning check-in"
              multiline
            />
            <View style={[styles.btnRow, { marginTop: 14 }]}>
              <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setRegModalTarget(null)} />
              <PrimaryButton label="Submit request" style={{ flex: 1 }} onPress={handleSubmitRegularisation} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Reminder composer (POST /reminders) */}
      <ReminderComposerSheet
        visible={Boolean(reminderTarget)}
        subjectLabel={reminderTarget ? `Field update · ${reminderTarget.name}` : 'Field update'}
        defaultTo={reminderTarget ? [reminderTarget.name] : []}
        defaultMsg={reminderTarget?.defaultMsg || ''}
        people={(lookups?.employees || []).map(e => e.fullName)}
        onClose={() => setReminderTarget(null)}
        onSend={rem => {
          const target = reminderTarget;
          setReminderTarget(null);
          if (!target) return;
          runAction('Sending reminder…', async () => {
            const matchedIds = (lookups?.employees || [])
              .filter(e => rem.to.includes(e.fullName))
              .map(e => e.id);
            await createReminder({
              entityType: 'employees',
              entityId: target.employeeId,
              recipientIds: matchedIds.length > 0 ? matchedIds : [target.employeeId],
              channels: rem.ch,
              message: rem.msg,
              scheduleType: rem.when === 'now' ? 'now' : rem.when === 'daily' ? 'daily' : 'once',
            });
            Alert.alert('Reminder sent', `Notified ${target.name}.`);
          });
        }}
      />

      {/* Office & Manager org filter pickers */}
      <PickerSheet
        visible={orgFilterPicker === 'office'}
        title="Filter by office"
        options={[
          { value: '', label: 'All offices' },
          ...(lookups?.offices || []).map(o => ({ value: o.id, label: o.name })),
        ]}
        selected={filterOfficeId}
        onSelect={value => {
          setFilterOfficeId(value);
          setOrgFilterPicker(null);
        }}
        onClose={() => setOrgFilterPicker(null)}
      />

      <PickerSheet
        visible={orgFilterPicker === 'manager'}
        title="Filter by manager"
        options={[
          { value: '', label: 'All managers' },
          ...managerOptions.map(m => ({ value: m.id, label: m.name })),
        ]}
        selected={filterManagerId}
        onSelect={value => {
          setFilterManagerId(value);
          setOrgFilterPicker(null);
        }}
        onClose={() => setOrgFilterPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  tabWrap: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: Colors.border },
  tabExplainer: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 6, lineHeight: 15 },
  scroll: { padding: 14, paddingBottom: 90, gap: 10 },
  loadingBox: { padding: 40, alignItems: 'center', gap: 10 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  chipRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveDotOn: { backgroundColor: Colors.primary },
  liveDotPoll: { backgroundColor: Colors.amber },
  liveBannerTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.text },
  actionBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.primary, letterSpacing: 0.7 },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  cardSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  miniMetricRow: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  miniMetric: { flex: 1, alignItems: 'center' },
  miniMetricVal: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  miniMetricLbl: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textMuted, marginTop: 2 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  kpiRow3: { flexDirection: 'row', gap: 8 },
  kpiRow4: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiTileHalf: { width: '48.7%' },
  personHeroCard: { backgroundColor: Colors.primarySoft, marginBottom: 2 },
  personHeroTitle: { fontFamily: FontFamily.extraBold, fontSize: 18, color: Colors.text, marginTop: 3 },
  heroPillRow: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  mapWrapCard: { padding: 10 },
  replayBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  replayPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  replayPlayText: { fontFamily: FontFamily.semibold, fontSize: 12, color: '#FFF' },
  replayTrackOuter: { flex: 1, paddingVertical: 10, justifyContent: 'center' },
  replayTrackBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.border,
    justifyContent: 'center',
    position: 'relative',
  },
  replayTrackFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  replayThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.primaryDark,
    marginLeft: -7,
    top: -4,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  replayNowText: { fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.text },
  tlCardRow: { flexDirection: 'row', gap: 8, marginBottom: 8, alignItems: 'stretch' },
  tlSideTime: { fontFamily: FontFamily.mono, fontSize: 11, color: Colors.textMuted, width: 38, paddingTop: 10 },
  tlColorCard: { flex: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 9 },
  tlDurBadge: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.3 },
  liveSelectedCard: { borderWidth: 1, borderColor: '#CBE3D3' },
  liveMiniStrip: { flexDirection: 'row', gap: 8, marginTop: 10 },
  liveMiniCell: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  liveMiniVal: { fontFamily: FontFamily.extraBold, fontSize: 14.5, color: Colors.text },
  liveMiniLbl: { fontFamily: FontFamily.regular, fontSize: 10.5, color: Colors.textMuted, marginTop: 1 },
  outlineDangerBtn: {
    borderWidth: 1,
    borderColor: Colors.red,
    backgroundColor: '#FFF',
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  outlineNeutralBtn: { borderColor: Colors.border, backgroundColor: Colors.cream },
  outlineDangerText: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.red },
  showMoreVisitsBtn: { alignItems: 'center', paddingVertical: 8 },
  reportFlagCard: { backgroundColor: Colors.goldSoft, borderWidth: 0 },
  exportHintText: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center', marginTop: 4 },
  perfDenseGrid: { marginTop: 8, gap: 4 },
  perfDenseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  perfStatLeft: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, flex: 1 },
  perfStatRight: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, textAlign: 'right' },
  perfStatBold: { fontFamily: FontFamily.bold, color: Colors.text },
  perfFlagStrip: {
    marginTop: 8,
    backgroundColor: Colors.goldSoft,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  perfFlagText: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.amber },
  setupHeroCard: { backgroundColor: Colors.primarySoft },
  setupHeroTitle: { fontFamily: FontFamily.extraBold, fontSize: 18, color: Colors.text, marginTop: 4, marginBottom: 4 },
  setupAlertAmber: {
    backgroundColor: Colors.goldSoft,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  setupAlertReady: {
    backgroundColor: Colors.primarySoft,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  setupAlertTitle: { fontFamily: FontFamily.extraBold, fontSize: 15, color: Colors.text },
  setupAlertSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  eodBannerCard: { backgroundColor: Colors.cream },
  eodMintSummary: { backgroundColor: Colors.primarySoft },
  eodBigHeadline: { fontFamily: FontFamily.extraBold, fontSize: 22, color: Colors.primary, letterSpacing: -0.3 },
  eodSubHeadline: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.text, marginTop: 2 },
  dutyLightCard: { backgroundColor: '#F7F6F2', borderWidth: 1, borderColor: '#DCE5DD' },
  dutyLiveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  dutyElapsedClock: { fontFamily: FontFamily.monoMedium, fontSize: 13.5, color: Colors.text },
  liveVisitTimer: { fontFamily: FontFamily.monoMedium, fontSize: 20, color: Colors.text, marginTop: 8 },
  plannedStopCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.border },
  dateStrip: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  datePill: {
    width: 44,
    paddingVertical: 6,
    borderRadius: Radius.md,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  datePillActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  datePillDay: { fontFamily: FontFamily.medium, fontSize: 10, color: Colors.textMuted },
  datePillNum: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text, marginTop: 2 },
  exportRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  linkText: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.primary },
  flagBullet: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.red, marginTop: 4 },
  tlDotCol: { alignItems: 'center', width: 12, paddingTop: 4 },
  tlDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  tlLine: { width: 1.5, flex: 1, backgroundColor: Colors.border, marginTop: 3 },
  tlTitle: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  perfExpand: { marginTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  setupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  setupTitle: { fontFamily: FontFamily.semibold, fontSize: 13.5, color: Colors.text },
  officePickBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  officePickText: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text },
  confirmBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.terracottaSoft,
    borderWidth: 1,
    borderColor: Colors.red,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(10, 22, 17, 0.4)' },
  sheetOuter: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: 18,
    maxHeight: '85%',
  },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text, marginBottom: 8 },
  fieldLabel: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, marginTop: 10, marginBottom: 4 },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
    backgroundColor: Colors.cream,
  },
});
