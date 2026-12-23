import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
import { Colors, FontFamily, Radius } from '../theme';
import { V101Header } from './V101Header';
import { TeamRouteMapCanvas } from './V101MapCanvas';
import {
  AvatarCircle,
  FilterChip,
  KpiTile,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  type TagTone,
} from './V101UI';
import { PickerSheet, ReminderComposerSheet } from './V101Sheets';
import { createReminder } from '../../services/collaboration';
import { ApiError } from '../../lib/api';
import { exportTables } from '../../lib/exportTables';
import { updateLeadSiteLocation } from '../../services/leads';
import {
  attendanceCheckIn,
  attendanceCheckOut,
  buildFieldDayReportTables,
  buildPerformanceExportTables,
  durationBetweenMinutes,
  formatClockIst,
  formatDistanceKm,
  formatMinutesLabel,
  formatSignalAge,
  getFieldDayReport,
  getFieldPerformance,
  getFieldReferenceLookups,
  getLiveFieldLocations,
  mapFieldSummaryToReps,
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
  type MappedFieldRep,
} from '../../services/fieldActivity';
import {
  getFieldLocationPermissionStatus,
  getLocalTrackingState,
  reconcileTrackingOnResume,
  requestFieldLocationPermissions,
  startFieldTrackingLifecycle,
  stopFieldTrackingLifecycle,
  stopLocalTrackingOnly,
  syncPendingGps,
  type LocalTrackingState,
} from '../../field-activity/tracking';

type MgrTab = 'live' | 'checkins' | 'report' | 'perf';
type MemberTab = 'duty' | 'myday' | 'setup';
type PerfPreset = 'today' | 'yesterday' | 'week' | '7d';

function statusTone(st: MappedFieldRep['st']): TagTone {
  if (st === 'visit') return 'grn';
  if (st === 'travel') return 'blue';
  if (st === 'idle') return 'ter';
  return 'gry';
}

function statusLabel(st: MappedFieldRep['st']): string {
  if (st === 'visit') return 'On a visit';
  if (st === 'travel') return 'Moving';
  if (st === 'idle') return 'Flag';
  return 'Off duty';
}

function attendanceTone(status: string): TagTone {
  if (status === 'present') return 'grn';
  if (status === 'late') return 'gld';
  if (status === 'absent') return 'ter';
  if (status === 'leave') return 'blue';
  return 'gry';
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
  const [reportDate, setReportDate] = useState(today);
  const [perfPreset, setPerfPreset] = useState<PerfPreset>('today');
  const [perfCustomDate, setPerfCustomDate] = useState<string | null>(null);
  const [expandedPerfIds, setExpandedPerfIds] = useState<Record<string, boolean>>({});
  const [replay, setReplay] = useState(1);
  const [playingReplay, setPlayingReplay] = useState(false);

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

  // Device location permission status (Setup tab)
  const [permState, setPermState] = useState({
    fg: false,
    bg: false,
    services: true,
    checked: false,
  });

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [trackingState, setTrackingState] = useState<LocalTrackingState | null>(null);
  const [trackingNotice, setTrackingNotice] = useState<string | null>(null);

  // Performance date range computation
  const perfRange = useMemo(() => {
    if (perfCustomDate) {
      return { fromDate: perfCustomDate, toDate: perfCustomDate, label: perfCustomDate === today ? 'Today' : perfCustomDate };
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
  }, [perfPreset, perfCustomDate, today]);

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
    refetchInterval: mgrTab === 'live' && !personDayId ? 30_000 : false,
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
      getFieldPerformance({ fromDate: perfRange.fromDate, toDate: perfRange.toDate }, signal),
    enabled: Boolean(user && canReadField && isManager && mgrTab === 'perf'),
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

  // Replay timer animation when user presses Play
  useEffect(() => {
    if (!playingReplay) return;
    const id = setInterval(() => {
      setReplay(prev => {
        if (prev >= 1) {
          setPlayingReplay(false);
          return 1;
        }
        return Math.min(1, Number((prev + 0.08).toFixed(2)));
      });
    }, 350);
    return () => clearInterval(id);
  }, [playingReplay]);

  // Location permissions check for Member setup tab
  const refreshLocationPermissions = async () => {
    try {
      const status = await getFieldLocationPermissionStatus();
      setPermState({
        fg: status.foreground,
        bg: status.background,
        services: status.servicesEnabled,
        checked: true,
      });
    } catch {
      setPermState({ fg: false, bg: false, services: false, checked: true });
    }
  };

  const refreshTrackingState = async () => {
    try {
      setTrackingState(await getLocalTrackingState());
    } catch {
      // Non-fatal in environments without SQLite/TaskManager
    }
  };

  useEffect(() => {
    if (!isManager && memberTab === 'setup') {
      void refreshLocationPermissions();
    }
  }, [isManager, memberTab]);

  // ─── Mapped V101 Reps ─────────────────────────────────────────────────────

  const todayReps = useMemo(
    () =>
      mapFieldSummaryToReps({
        rows: todaySummaryQuery.data?.data || [],
        livePoints: liveQuery.data?.data || [],
        employees: lookups?.employees || [],
        offices: lookups?.offices || [],
        leadsById,
        policy: lookups?.policy,
      }),
    [todaySummaryQuery.data?.data, liveQuery.data?.data, lookups, leadsById],
  );

  const reportReps = useMemo(() => {
    if (reportDate === today && !reportSummaryQuery.data?.data) return todayReps;
    return mapFieldSummaryToReps({
      rows: reportSummaryQuery.data?.data || [],
      livePoints: reportDate === today ? liveQuery.data?.data || [] : [],
      employees: lookups?.employees || [],
      offices: lookups?.offices || [],
      leadsById,
      policy: lookups?.policy,
    });
  }, [reportDate, today, todayReps, reportSummaryQuery.data?.data, liveQuery.data?.data, lookups, leadsById]);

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
    await queryClient.invalidateQueries({ queryKey: ['field-activity'] });
    await queryClient.invalidateQueries({ queryKey: ['today'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await invalidateField();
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
      try {
        await attendanceCheckIn({
          officeId: selectedOfficeId,
          latitude: gps?.latitude,
          longitude: gps?.longitude,
          accuracyMetres: gps?.accuracyMetres,
          locationUnavailableReason: gps ? undefined : 'Location permission unavailable on device',
        });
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
        await refreshTrackingState();
        await invalidateField();
      } catch (err) {
        if (err instanceof ApiError && /outside|reason/i.test(err.message) && gps) {
          setOutsideReasonText('');
          setOutsideReasonModal({ mode: 'attendance', coords: gps });
          return;
        }
        throw err;
      }
    });
  };

  const handleMemberDayEnd = () => {
    runAction('Ending working day…', async () => {
      const gps = await readDeviceGps();
      await attendanceCheckOut({
        latitude: gps?.latitude,
        longitude: gps?.longitude,
        accuracyMetres: gps?.accuracyMetres,
        locationUnavailableReason: gps ? undefined : 'Location unavailable on check-out',
      });
      if (gps) {
        await uploadLocationBatch({
          points: [
            {
              timestamp: new Date().toISOString(),
              latitude: gps.latitude,
              longitude: gps.longitude,
              accuracyMetres: gps.accuracyMetres,
              speedMetresPerSecond: gps.speedMetresPerSecond,
            },
          ],
          deviceId: Platform.OS,
        }).catch(() => undefined);
      }
      await stopFieldTrackingLifecycle().catch(() => undefined);
      setTrackingNotice(null);
      await refreshTrackingState();
      setConfirmEndDay(false);
      await invalidateField();
    });
  };

  const handlePingLocation = () => {
    runAction('Recording live GPS point…', async () => {
      const pendingSync = await syncPendingGps().catch(() => null);
      const gps = await readDeviceGps();
      if (!gps) {
        await refreshTrackingState();
        if (pendingSync && pendingSync.synchronized > 0) {
          await invalidateField();
          Alert.alert('GPS synced', `Uploaded ${pendingSync.synchronized} queued GPS point(s).`);
          return;
        }
        Alert.alert('GPS unavailable', 'Enable location access under Setup to send a live location sample.');
        return;
      }
      const res = await uploadLocationBatch({
        points: [
          {
            timestamp: new Date().toISOString(),
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMetres: gps.accuracyMetres,
            speedMetresPerSecond: gps.speedMetresPerSecond,
            visitId: myRep?.activeVisit?.id,
          },
        ],
        deviceId: Platform.OS,
      });
      await refreshTrackingState();
      await invalidateField();
      const totalAccepted = (res.data?.accepted ?? 1) + (pendingSync?.synchronized ?? 0);
      const pendingSuffix = pendingSync && pendingSync.pending > 0 ? ` (${pendingSync.pending} still queued)` : '';
      Alert.alert('GPS synced', `Accepted ${totalAccepted} location sample(s).${pendingSuffix}`);
    });
  };

  const handleLeadVisitCheckIn = (lead: FieldLeadOption) => {
    if (myRep?.activeVisit) {
      Alert.alert('Visit already active', 'Check out of your current site visit before checking in elsewhere.');
      return;
    }
    runAction(`Checking in at ${lead.companyName}…`, async () => {
      const gps = await readDeviceGps();
      if (!gps) {
        Alert.alert('GPS required', 'Enable foreground location access to verify your arrival at customer sites.');
        return;
      }
      if (lead.siteLatitude == null || lead.siteLongitude == null) {
        if (lead.version != null) {
          await updateLeadSiteLocation(lead.id, {
            latitude: gps.latitude,
            longitude: gps.longitude,
            accuracyMetres: gps.accuracyMetres,
            address: lead.city || undefined,
            version: lead.version,
          });
        } else {
          Alert.alert(
            'Site pin missing',
            `Open ${lead.companyName} and pin the customer site GPS coordinates before checking in.`,
          );
          return;
        }
      }
      try {
        await visitCheckIn({
          leadId: lead.id,
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracyMetres: gps.accuracyMetres,
        });
        await invalidateField();
        Alert.alert('Checked in', `Started visit at ${lead.companyName}.`);
      } catch (err) {
        if (err instanceof ApiError && /outside|reason/i.test(err.message)) {
          setOutsideReasonText('');
          setOutsideReasonModal({ mode: 'visit', lead, coords: gps });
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
      if (pending.mode === 'attendance') {
        await attendanceCheckIn({
          officeId: selectedOfficeId,
          latitude: pending.coords.latitude,
          longitude: pending.coords.longitude,
          accuracyMetres: pending.coords.accuracyMetres,
          outsideRadiusReason: reason,
        });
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
        await refreshTrackingState();
      } else if (pending.lead) {
        await visitCheckIn({
          leadId: pending.lead.id,
          latitude: pending.coords.latitude,
          longitude: pending.coords.longitude,
          accuracyMetres: pending.coords.accuracyMetres,
          outsideRadiusReason: reason,
        });
      }
      await invalidateField();
    });
  };

  const handleCompleteActiveVisit = () => {
    const active = myRep?.activeVisit;
    if (!active) return;
    if (!outcomeId) {
      Alert.alert('Outcome required', 'Select a visit outcome before checking out.');
      return;
    }
    if (!nextStepTypeId && !nextStepText.trim()) {
      Alert.alert('Next step required', 'Choose a next step type or enter a next step note before checkout.');
      return;
    }
    runAction('Saving visit outcome & checking out…', async () => {
      const outcomeRes = await recordVisitOutcome(active.id, {
        outcomeId,
        objectiveResult: objectiveResult.trim() || 'Completed',
        nextStepTypeId: nextStepTypeId || undefined,
        nextStepText: nextStepText.trim() || undefined,
        followUpDate: followUpDate.trim() || undefined,
        notes: visitNotes.trim() || undefined,
        version: active.version,
      });
      const nextVersion = outcomeRes.data?.version || active.version + 1;
      const gps = await readDeviceGps();
      await visitCheckOut(active.id, {
        latitude: gps?.latitude,
        longitude: gps?.longitude,
        accuracyMetres: gps?.accuracyMetres,
        locationUnavailableReason: gps ? undefined : 'GPS unavailable on check-out',
        version: nextVersion,
      });
      setCheckoutModalOpen(false);
      setVisitNotes('');
      setNextStepText('');
      setFollowUpDate('');
      await invalidateField();
      Alert.alert('Visit completed', 'Visit outcome saved and checked out.');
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
        <V101Header title="Field activity" />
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

  // ─── Shared Person Day Drill-down Renderer ────────────────────────────────

  const renderPersonDayView = (rep: MappedFieldRep | null, forDate: string) => {
    if (!rep) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No field record for {forDate}</Text>
          <Text style={styles.emptySub}>Select another date or employee to inspect route history.</Text>
        </View>
      );
    }

    return (
      <>
        <V101Card>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <AvatarCircle name={rep.name} color={Colors.primary} size={36} />
              <View>
                <Text style={styles.cardTitle}>{rep.name}</Text>
                <Text style={styles.cardSub}>{rep.role} · {forDate}</Text>
              </View>
            </View>
            <TagPill label={rep.attendanceBadge} tone={attendanceTone(rep.attendance.status)} />
          </View>

          <View style={{ marginTop: 10 }}>
            <TeamRouteMapCanvas
              reps={[rep]}
              selectedId={rep.id}
              onSelectRep={() => {}}
              replayProgress={replay}
              legendText={
                rep.hasLocationPoints
                  ? `GPS track · ${rep.points.length} samples · ${rep.dist}`
                  : 'Office / site pin preview (no GPS track logged yet)'
              }
              height={220}
            />
          </View>

          <View style={styles.replayBar}>
            <Pressable
              style={styles.replayPlayBtn}
              onPress={() => {
                if (replay >= 1 && !playingReplay) setReplay(0);
                setPlayingReplay(p => !p);
              }}
            >
              <Feather name={playingReplay ? 'pause' : 'play'} size={13} color="#FFF" />
              <Text style={styles.replayPlayText}>{playingReplay ? 'Pause' : 'Replay'}</Text>
            </Pressable>
            <View style={styles.replaySteps}>
              {[
                { val: 0, label: 'Start' },
                { val: 0.25, label: '25%' },
                { val: 0.5, label: '50%' },
                { val: 0.75, label: '75%' },
                { val: 1, label: 'Now' },
              ].map(s => {
                const active = Math.abs(replay - s.val) < 0.13;
                return (
                  <Pressable
                    key={s.label}
                    style={[styles.replayStepChip, active && styles.replayStepChipActive]}
                    onPress={() => {
                      setPlayingReplay(false);
                      setReplay(s.val);
                    }}
                  >
                    <Text style={[styles.replayStepText, active && { color: '#FFF' }]}>{s.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </V101Card>

        <View style={styles.kpiRow4}>
          <KpiTile value={rep.checkin} label="Check-in" tone="default" />
          <KpiTile value={rep.dist} label="Distance" tone="green" />
          <KpiTile value={rep.onsite} label="At sites" tone="blue" />
          <KpiTile value={`${rep.totalVisits}`} label="Visits" sub={rep.idle !== '0m' ? `Idle ${rep.idle}` : undefined} tone={rep.unplannedStops.length > 0 ? 'amber' : 'default'} />
        </View>

        {rep.needsAttention && (
          <V101Card accentLeft={Colors.red} style={{ backgroundColor: '#FFF9F8' }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: Colors.red }]}>Flags to review</Text>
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
              <Text key={idx} style={styles.flagBullet}>• {reason}</Text>
            ))}
          </V101Card>
        )}

        <SectionLabel right={`${rep.legs.length} stops`}>Route stops</SectionLabel>
        {rep.legs.length === 0 ? (
          <V101Card>
            <Text style={styles.cardSub}>No site visits recorded for this day.</Text>
          </V101Card>
        ) : (
          rep.legs.map((leg, i) => (
            <V101Card key={i}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>
                    {String(leg[0])} {String(leg[1])}
                  </Text>
                  <Text style={styles.cardSub}>
                    {String(leg[2])} · {String(leg[3])}
                  </Text>
                </View>
                <TagPill label={String(leg[4])} tone={String(leg[4]) === 'Flag' ? 'ter' : 'grn'} />
              </View>
            </V101Card>
          ))
        )}

        <SectionLabel right={`${rep.tl.length} events`}>Timeline</SectionLabel>
        <V101Card>
          {rep.tl.length === 0 ? (
            <Text style={styles.cardSub}>No timeline events logged yet.</Text>
          ) : (
            rep.tl.map((item, idx) => (
              <View key={idx} style={[styles.tlRow, idx === rep.tl.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={styles.tlDotCol}>
                  <View style={[styles.tlDot, /stop|Flag/i.test(item[1]) && { backgroundColor: Colors.red }]} />
                  {idx < rep.tl.length - 1 && <View style={styles.tlLine} />}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.tlTitle}>{item[1]}</Text>
                    <Text style={styles.tlTime}>{item[0]}</Text>
                  </View>
                  {item[2] ? <Text style={styles.cardSub}>{item[2]}</Text> : null}
                </View>
              </View>
            ))
          )}
        </V101Card>
      </>
    );
  };

  // ─── MANAGER / ADMIN VIEWS ────────────────────────────────────────────────

  const renderManagerContent = () => {
    if (personDayId) {
      return renderPersonDayView(activePersonDayRep, mgrTab === 'report' ? reportDate : today);
    }

    const filteredLive = todayReps.filter(r => (liveFilter === 'all' ? true : r.st === liveFilter));
    const countVisit = todayReps.filter(r => r.st === 'visit').length;
    const countTravel = todayReps.filter(r => r.st === 'travel').length;
    const countIdle = todayReps.filter(r => r.st === 'idle' || r.needsAttention).length;

    const attentionReps = todayReps.filter(r => r.needsAttention);
    const inOfficeCount = todayReps.filter(r => r.isInOffice).length;
    const inFieldCount = todayReps.filter(r => r.isInField).length;

    const filteredCheckins = todayReps.filter(r => {
      if (checkinFilter === 'office' && !r.isInOffice) return false;
      if (checkinFilter === 'field' && !r.isInField) return false;
      if (checkinFilter === 'attention' && !r.needsAttention) return false;
      if (checkinSearch.trim()) {
        const q = checkinSearch.trim().toLowerCase();
        const hay = `${r.name} ${r.role} ${r.officeName || ''} ${r.where}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (mgrTab === 'live') {
      return (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <FilterChip label="All" badge={todayReps.length} active={liveFilter === 'all'} onPress={() => setLiveFilter('all')} />
            <FilterChip label="On a visit" badge={countVisit} active={liveFilter === 'visit'} onPress={() => setLiveFilter('visit')} />
            <FilterChip label="Moving" badge={countTravel} active={liveFilter === 'travel'} onPress={() => setLiveFilter('travel')} />
            <FilterChip label="Flags" badge={countIdle} active={liveFilter === 'idle'} onPress={() => setLiveFilter('idle')} />
          </ScrollView>

          <V101Card>
            <TeamRouteMapCanvas
              reps={filteredLive}
              selectedId={selectedRep?.id || ''}
              onSelectRep={id => setSelectedRepId(id)}
              replayProgress={1}
              legendText={
                filteredLive.some(r => r.hasLocationPoints)
                  ? `Live team GPS · ${filteredLive.length} staff shown`
                  : 'Team check-ins & pins · awaiting live GPS pings'
              }
              height={230}
            />
          </V101Card>

          {selectedRep && (
            <V101Card highlight>
              <View style={styles.rowBetween}>
                <View style={[styles.rowGap, { flex: 1 }]}>
                  <AvatarCircle name={selectedRep.name} color={Colors.primary} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{selectedRep.name}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {selectedRep.where} · {selectedRep.since}
                    </Text>
                  </View>
                </View>
                <TagPill label={statusLabel(selectedRep.st)} tone={statusTone(selectedRep.st)} />
              </View>

              <View style={styles.miniMetricRow}>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{selectedRep.dist}</Text>
                  <Text style={styles.miniMetricLbl}>Distance</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{selectedRep.totalVisits}</Text>
                  <Text style={styles.miniMetricLbl}>Visits</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{selectedRep.checkin}</Text>
                  <Text style={styles.miniMetricLbl}>Check-in</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{formatSignalAge(selectedRep.signalAgeMinutes)}</Text>
                  <Text style={styles.miniMetricLbl}>GPS</Text>
                </View>
              </View>

              <View style={styles.btnRow}>
                <PrimaryButton
                  label="Open day"
                  icon="map"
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

          {attentionReps.length > 0 && (
            <V101Card accentLeft={Colors.red} style={{ backgroundColor: '#FFF9F8' }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: Colors.red }]}>
                    {attentionReps.length} {attentionReps.length === 1 ? 'person needs' : 'people need'} attention
                  </Text>
                  <Text style={styles.cardSub}>
                    {attentionReps[0].name}: {attentionReps[0].attentionReasons.join(' · ')}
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

          <SectionLabel right={`${filteredLive.length} staff`}>Field team</SectionLabel>
          {filteredLive.length === 0 ? (
            <V101Card>
              <Text style={styles.cardSub}>No field team members match this filter.</Text>
            </V101Card>
          ) : (
            filteredLive.map(rep => {
              const active = rep.id === selectedRep?.id;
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
                        <TagPill label={statusLabel(rep.st)} tone={statusTone(rep.st)} />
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
        </>
      );
    }

    if (mgrTab === 'checkins') {
      return (
        <>
          <View style={styles.kpiRow3}>
            <KpiTile
              value={inOfficeCount}
              label="In office"
              tone="blue"
              active={checkinFilter === 'office'}
              onPress={() => setCheckinFilter(c => (c === 'office' ? 'all' : 'office'))}
            />
            <KpiTile
              value={inFieldCount}
              label="In field"
              tone="green"
              active={checkinFilter === 'field'}
              onPress={() => setCheckinFilter(c => (c === 'field' ? 'all' : 'field'))}
            />
            <KpiTile
              value={attentionReps.length}
              label="Attention"
              tone="red"
              active={checkinFilter === 'attention'}
              onPress={() => setCheckinFilter(c => (c === 'attention' ? 'all' : 'attention'))}
            />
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

          <SearchBar
            value={checkinSearch}
            onChangeText={setCheckinSearch}
            placeholder="Search team member, office or customer…"
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <FilterChip label="All" badge={todayReps.length} active={checkinFilter === 'all'} onPress={() => setCheckinFilter('all')} />
            <FilterChip label="Office" badge={inOfficeCount} active={checkinFilter === 'office'} onPress={() => setCheckinFilter('office')} />
            <FilterChip label="Field" badge={inFieldCount} active={checkinFilter === 'field'} onPress={() => setCheckinFilter('field')} />
            <FilterChip label="Attention" badge={attentionReps.length} active={checkinFilter === 'attention'} onPress={() => setCheckinFilter('attention')} />
          </ScrollView>

          {filteredCheckins.map(rep => (
            <V101Card key={rep.id} accentLeft={rep.needsAttention ? Colors.red : undefined}>
              <View style={styles.rowBetween}>
                <View style={[styles.rowGap, { flex: 1 }]}>
                  <AvatarCircle name={rep.name} color={rep.needsAttention ? Colors.red : Colors.primary} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{rep.name}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {rep.officeName || rep.role} · Check-in {rep.checkin}
                    </Text>
                  </View>
                </View>
                <TagPill label={rep.attendanceBadge} tone={attendanceTone(rep.attendance.status)} />
              </View>

              <Text style={[styles.cardSub, { marginTop: 6 }]} numberOfLines={2}>
                {rep.where}
                {rep.attentionReasons.length > 0 ? ` · Flag: ${rep.attentionReasons.join(', ')}` : ''}
              </Text>

              <View style={[styles.btnRow, { marginTop: 8 }]}>
                <PrimaryButton
                  label="Map"
                  icon="map-pin"
                  variant="outline"
                  small
                  onPress={() => {
                    setSelectedRepId(rep.id);
                    setMgrTab('live');
                  }}
                />
                <PrimaryButton
                  label="Day route"
                  icon="navigation"
                  variant="outline"
                  small
                  onPress={() => {
                    setReplay(1);
                    setPersonDayId(rep.id);
                  }}
                />
                {rep.attendance.status === 'absent' && (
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
          ))}
        </>
      );
    }

    if (mgrTab === 'report') {
      const totalKm = reportReps.reduce((s, r) => s + r.recordedDistanceKm, 0);
      const totalSiteMins = reportReps.reduce((s, r) => s + r.minutesAtCustomers, 0);
      const totalVisits = reportReps.reduce((s, r) => s + r.totalVisits, 0);
      const completedVisits = reportReps.reduce((s, r) => s + r.completedVisits, 0);
      const allVisits = reportReps.flatMap(r => r.visitRecords.map(v => ({ repName: r.name, visit: v })));
      const flaggedReps = reportReps.filter(r => r.needsAttention);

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

          <View style={styles.kpiRow4}>
            <KpiTile value={formatDistanceKm(totalKm)} label="Distance" tone="green" />
            <KpiTile value={formatMinutesLabel(totalSiteMins)} label="At sites" tone="blue" />
            <KpiTile value={`${totalVisits}`} label="Visits" sub={`${completedVisits} done`} tone="default" />
            <KpiTile value={`${flaggedReps.length}`} label="Flags" tone={flaggedReps.length > 0 ? 'amber' : 'default'} />
          </View>

          <SectionLabel right={`${reportReps.length} people`}>By person</SectionLabel>
          {reportReps.map(rep => (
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
            allVisits.map(({ repName, visit }) => {
              const lead = leadsById.get(visit.leadId);
              const mins = durationBetweenMinutes(visit.checkInAt, visit.checkOutAt);
              const outside = visit.insideRadius === false;
              return (
                <V101Card key={visit.id} accentLeft={outside ? Colors.red : Colors.primary}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{lead?.companyName || visit.leadId}</Text>
                      <Text style={styles.cardSub}>
                        {repName} · {formatClockIst(visit.checkInAt)}
                        {visit.checkOutAt ? ` -> ${formatClockIst(visit.checkOutAt)}` : ' (Active)'} · {formatMinutesLabel(mins)}
                      </Text>
                    </View>
                    <TagPill
                      label={outside ? 'Outside pin' : 'Inside pin'}
                      tone={outside ? 'ter' : 'grn'}
                    />
                  </View>
                  {visit.outcomeId ? (
                    <Text style={[styles.cardSub, { marginTop: 4 }]}>
                      Outcome: {outcomesById.get(visit.outcomeId) || visit.objectiveResult || 'Recorded'}
                    </Text>
                  ) : null}
                </V101Card>
              );
            })
          )}

          {flaggedReps.length > 0 && (
            <>
              <SectionLabel right={`${flaggedReps.length} alerts`}>Flags to check</SectionLabel>
              {flaggedReps.map(rep => (
                <V101Card key={rep.id} accentLeft={Colors.red}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{rep.name}</Text>
                      <Text style={styles.cardSub}>{rep.attentionReasons.join(' · ')}</Text>
                    </View>
                    <PrimaryButton
                      label="Remind"
                      variant="outline"
                      small
                      onPress={() =>
                        setReminderTarget({
                          employeeId: rep.employeeId,
                          name: rep.name,
                          defaultMsg: `Flag review for ${reportDate}: ${rep.attentionReasons.join(', ')}.`,
                        })
                      }
                    />
                  </View>
                </V101Card>
              ))}
            </>
          )}

          <View style={styles.exportRow}>
            <PrimaryButton
              label="Download Excel"
              icon="download"
              variant="outline"
              style={{ flex: 1 }}
              onPress={() =>
                exportTables(
                  buildFieldDayReportTables({
                    date: reportDate,
                    reps: reportReps,
                    leadsById,
                    outcomesById,
                  }),
                  'xlsx',
                )
              }
            />
            <PrimaryButton
              label="PDF Summary"
              icon="file-text"
              style={{ flex: 1 }}
              onPress={() =>
                exportTables(
                  buildFieldDayReportTables({
                    date: reportDate,
                    reps: reportReps,
                    leadsById,
                    outcomesById,
                  }),
                  'pdf',
                )
              }
            />
          </View>
        </>
      );
    }

    // mgrTab === 'perf'
    const perfTotalKm = perfReps.reduce((s, r) => s + r.recordedDistanceKm, 0);
    const perfTotalVisits = perfReps.reduce((s, r) => s + r.totalVisits, 0);
    const perfInside = perfReps.reduce((s, r) => s + r.insideRadiusCount, 0);
    const perfOnSite = perfReps.reduce((s, r) => s + r.minutesAtCustomers, 0);

    return (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {([
            ['today', 'Today'],
            ['yesterday', 'Yesterday'],
            ['week', 'This week'],
            ['7d', 'Last 7 days'],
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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateStrip}>
          {weekDays.map(d => {
            const active = perfCustomDate === d.iso;
            return (
              <Pressable
                key={d.iso}
                style={[styles.datePill, active && styles.datePillActive]}
                onPress={() => setPerfCustomDate(d.iso)}
              >
                <Text style={[styles.datePillDay, active && { color: 'rgba(255,255,255,0.85)' }]}>{d.day}</Text>
                <Text style={[styles.datePillNum, active && { color: '#FFF' }]}>{d.num}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.kpiRow4}>
          <KpiTile value={formatDistanceKm(perfTotalKm)} label="Distance" tone="green" />
          <KpiTile value={perfTotalVisits} label="Visits" tone="blue" />
          <KpiTile value={perfInside} label="Inside pin" tone="default" />
          <KpiTile value={formatMinutesLabel(perfOnSite)} label="At sites" tone="default" />
        </View>

        <SectionLabel right={perfRange.label}>Team performance</SectionLabel>
        {perfReps.length === 0 ? (
          <V101Card>
            <Text style={styles.cardSub}>No field performance rows returned for {perfRange.label}.</Text>
          </V101Card>
        ) : (
          perfReps.map(rep => {
            const open = Boolean(expandedPerfIds[rep.id]);
            return (
              <V101Card key={rep.id}>
                <Pressable
                  style={styles.rowBetween}
                  onPress={() => setExpandedPerfIds(cur => ({ ...cur, [rep.id]: !cur[rep.id] }))}
                >
                  <View style={[styles.rowGap, { flex: 1 }]}>
                    <AvatarCircle name={rep.name} color={Colors.primary} size={34} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{rep.name}</Text>
                      <Text style={styles.cardSub}>
                        {rep.dist} · {rep.totalVisits} visits · {rep.onsite} on site
                      </Text>
                    </View>
                  </View>
                  <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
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
                        <Text style={styles.miniMetricVal}>{rep.insideRadiusCount}/{rep.totalVisits}</Text>
                        <Text style={styles.miniMetricLbl}>Inside pin</Text>
                      </View>
                    </View>
                    <PrimaryButton
                      label="Route & timeline"
                      icon="map"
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
            label="Export Excel"
            icon="download"
            variant="outline"
            style={{ flex: 1 }}
            onPress={() =>
              exportTables(buildPerformanceExportTables({ label: perfRange.label, reps: perfReps }), 'xlsx')
            }
          />
          <PrimaryButton
            label="Export PDF"
            icon="file-text"
            style={{ flex: 1 }}
            onPress={() =>
              exportTables(buildPerformanceExportTables({ label: perfRange.label, reps: perfReps }), 'pdf')
            }
          />
        </View>
      </>
    );
  };

  // ─── MEMBER VIEWS ─────────────────────────────────────────────────────────

  const renderMemberContent = () => {
    if (memberTab === 'myday') {
      return renderPersonDayView(myRep || null, today);
    }

    if (memberTab === 'setup') {
      return (
        <>
          <V101Card>
            <Text style={styles.cardTitle}>Location & route permissions</Text>
            <Text style={[styles.cardSub, { marginTop: 4 }]}>
              Required to check in at offices, pin customer sites, and log live field routes during active duty.
            </Text>

            <View style={styles.setupRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setupTitle}>Foreground GPS access</Text>
                <Text style={styles.cardSub}>Used when you start day or check in at a site</Text>
              </View>
              <Switch
                value={permState.fg}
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
                <Text style={styles.setupTitle}>Background route tracking</Text>
                <Text style={styles.cardSub}>Keeps route updates active while screen is locked</Text>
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

            <View style={[styles.setupRow, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setupTitle}>Device location services</Text>
                <Text style={styles.cardSub}>{permState.services ? 'Enabled on device' : 'Turn on device GPS'}</Text>
              </View>
              <TagPill label={permState.services ? 'Active' : 'Off'} tone={permState.services ? 'grn' : 'ter'} />
            </View>
          </V101Card>

          <V101Card>
            <Text style={styles.cardTitle}>Active field policy</Text>
            <Text style={styles.cardSub}>
              Site radius {lookups?.policy.siteRadiusMetres ?? 200} m · Location ping every{' '}
              {lookups?.policy.locationIntervalMinutes ?? 2} min · Unplanned stop threshold{' '}
              {lookups?.policy.unplannedStopMinutes ?? 10} min
            </Text>
            <PrimaryButton
              label="Send live GPS ping now"
              icon="navigation"
              variant="outline"
              style={{ marginTop: 12 }}
              onPress={handlePingLocation}
            />
          </V101Card>
        </>
      );
    }

    // memberTab === 'duty'
    const att = myRep?.attendance;
    const isCheckedIn = Boolean(att?.checkInAt);
    const isCheckedOut = Boolean(att?.checkOutAt);
    const activeVisit = myRep?.activeVisit;
    const activeLead = activeVisit ? leadsById.get(activeVisit.leadId) : undefined;
    const officeName = lookups?.offices.find(o => o.id === selectedOfficeId)?.name || 'Select office';

    const candidateLeads = (lookups?.leads || [])
      .filter(l => {
        if (!leadSearch.trim()) return true;
        const q = leadSearch.trim().toLowerCase();
        return `${l.companyName} ${l.city || ''} ${l.code || ''}`.toLowerCase().includes(q);
      })
      .slice(0, 25);

    return (
      <>
        <V101Card highlight={isCheckedIn && !isCheckedOut}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>WORKING DAY</Text>
              <Text style={styles.cardTitle}>
                {isCheckedOut
                  ? `Day finished · ${formatClockIst(att?.checkInAt)} -> ${formatClockIst(att?.checkOutAt)}`
                  : isCheckedIn
                    ? `On duty since ${formatClockIst(att?.checkInAt)}`
                    : 'Not checked in yet'}
              </Text>
            </View>
            <TagPill
              label={isCheckedOut ? 'Done' : isCheckedIn ? 'On duty' : 'Off duty'}
              tone={isCheckedOut ? 'blue' : isCheckedIn ? 'grn' : 'gry'}
            />
          </View>

          {!isCheckedIn && (
            <>
              <Pressable style={styles.officePickBtn} onPress={() => setOfficePickerOpen(true)}>
                <Feather name="map-pin" size={14} color={Colors.primary} />
                <Text style={styles.officePickText} numberOfLines={1}>{officeName}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </Pressable>
              <PrimaryButton
                label="Start my day"
                icon="play"
                disabled={!canWriteField && !canReadAttendance}
                onPress={handleMemberDayStart}
                style={{ marginTop: 10 }}
              />
            </>
          )}

          {isCheckedIn && !isCheckedOut && (
            <>
              <View style={styles.miniMetricRow}>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{myRep?.dist || '0.0 km'}</Text>
                  <Text style={styles.miniMetricLbl}>Distance</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{myRep?.totalVisits ?? 0}</Text>
                  <Text style={styles.miniMetricLbl}>Visits</Text>
                </View>
                <View style={styles.miniMetric}>
                  <Text style={styles.miniMetricVal}>{myRep?.onsite || '0m'}</Text>
                  <Text style={styles.miniMetricLbl}>At sites</Text>
                </View>
              </View>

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
                {!trackingState?.isTaskRunning && (
                  <Pressable
                    onPress={() =>
                      runAction('Starting route tracking…', async () => {
                        await startFieldTrackingLifecycle(Platform.OS);
                        setTrackingNotice(null);
                        await refreshTrackingState();
                      })
                    }
                  >
                    <Text style={styles.linkText}>Resume ›</Text>
                  </Pressable>
                )}
              </View>

              {trackingNotice ? (
                <Text style={[styles.cardSub, { color: Colors.amber, marginTop: 6 }]}>{trackingNotice}</Text>
              ) : null}

              {!confirmEndDay ? (
                <View style={[styles.btnRow, { marginTop: 10 }]}>
                  <PrimaryButton
                    label="Sync GPS"
                    icon="navigation"
                    variant="outline"
                    small
                    style={{ flex: 1 }}
                    onPress={handlePingLocation}
                  />
                  <PrimaryButton
                    label="End my day"
                    icon="square"
                    variant="danger"
                    small
                    style={{ flex: 1 }}
                    onPress={() => setConfirmEndDay(true)}
                  />
                </View>
              ) : (
                <View style={styles.confirmBox}>
                  <Text style={styles.cardTitle}>End working day now?</Text>
                  <Text style={styles.cardSub}>Records your server check-out time and final GPS coordinate.</Text>
                  <View style={[styles.btnRow, { marginTop: 8 }]}>
                    <PrimaryButton label="Cancel" variant="outline" small style={{ flex: 1 }} onPress={() => setConfirmEndDay(false)} />
                    <PrimaryButton label="Confirm end day" variant="danger" small style={{ flex: 1 }} onPress={handleMemberDayEnd} />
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
            <Text style={styles.linkText}>Need to correct a punch? Request regularisation ›</Text>
          </Pressable>
        </V101Card>

        {activeVisit && (
          <V101Card accentLeft={Colors.primary} style={{ backgroundColor: '#F6FAF7' }}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>ACTIVE VISIT</Text>
                <Text style={styles.cardTitle}>{activeLead?.companyName || 'Customer site'}</Text>
                <Text style={styles.cardSub}>
                  Started {formatClockIst(activeVisit.checkInAt)} ·{' '}
                  {formatMinutesLabel(durationBetweenMinutes(activeVisit.checkInAt, null))} elapsed
                  {activeVisit.distanceMetres != null ? ` · ${Math.round(activeVisit.distanceMetres)} m from pin` : ''}
                </Text>
              </View>
              <TagPill
                label={activeVisit.insideRadius === false ? 'Outside pin' : 'Inside pin'}
                tone={activeVisit.insideRadius === false ? 'ter' : 'grn'}
              />
            </View>
            <View style={[styles.btnRow, { marginTop: 10 }]}>
              <PrimaryButton
                label="Log visit & check out"
                icon="check-circle"
                small
                style={{ flex: 1 }}
                onPress={() => setCheckoutModalOpen(true)}
              />
              <PrimaryButton
                label="Open lead"
                variant="outline"
                small
                onPress={() => router.push(`/(app)/leads/${activeVisit.leadId}` as never)}
              />
            </View>
          </V101Card>
        )}

        {!activeVisit && (
          <>
            <SectionLabel right={`${candidateLeads.length} leads`}>Start a customer visit</SectionLabel>
            <SearchBar value={leadSearch} onChangeText={setLeadSearch} placeholder="Search customer or city…" />
            {candidateLeads.length === 0 ? (
              <V101Card>
                <Text style={styles.cardSub}>No matching leads found.</Text>
              </V101Card>
            ) : (
              candidateLeads.map(lead => {
                const pinned = lead.siteLatitude != null && lead.siteLongitude != null;
                return (
                  <V101Card key={lead.id}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{lead.companyName}</Text>
                        <Text style={styles.cardSub} numberOfLines={1}>
                          {[lead.city, lead.followUpDate ? `Follow-up ${lead.followUpDate}` : ''].filter(Boolean).join(' · ') || 'Customer lead'}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TagPill label={pinned ? 'Pinned' : 'No pin'} tone={pinned ? 'grn' : 'gld'} />
                        <PrimaryButton label="Check in" small onPress={() => handleLeadVisitCheckIn(lead)} />
                      </View>
                    </View>
                  </V101Card>
                );
              })
            )}
          </>
        )}

        {myRep && myRep.tl.length > 0 && (
          <>
            <SectionLabel right={`${myRep.tl.length} events`}>Today&apos;s timeline</SectionLabel>
            <V101Card>
              {myRep.tl.map((item, idx) => (
                <View key={idx} style={[styles.tlRow, idx === myRep.tl.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={styles.tlDotCol}>
                    <View style={styles.tlDot} />
                    {idx < myRep.tl.length - 1 && <View style={styles.tlLine} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.tlTitle}>{item[1]}</Text>
                      <Text style={styles.tlTime}>{item[0]}</Text>
                    </View>
                    {item[2] ? <Text style={styles.cardSub}>{item[2]}</Text> : null}
                  </View>
                </View>
              ))}
            </V101Card>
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
              ? 'Field activity'
              : 'On duty & visits'
        }
        showBack={Boolean(personDayId)}
        onBack={personDayId ? () => setPersonDayId(null) : undefined}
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
                { key: 'perf', label: 'Perf' },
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
                { key: 'setup', label: 'Setup' },
              ]}
              value={memberTab}
              onChange={setMemberTab}
              small
            />
          )}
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

            <View style={[styles.btnRow, { marginTop: 14, marginBottom: 16 }]}>
              <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setCheckoutModalOpen(false)} />
              <PrimaryButton label="Save & check out" style={{ flex: 1 }} onPress={handleCompleteActiveVisit} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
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
              entityType: 'employee',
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  tabWrap: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: Colors.border },
  scroll: { padding: 14, paddingBottom: 90, gap: 10 },
  loadingBox: { padding: 40, alignItems: 'center', gap: 10 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  chipRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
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
  replayBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  replayPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  replayPlayText: { fontFamily: FontFamily.semibold, fontSize: 11, color: '#FFF' },
  replaySteps: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  replayStepChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: Colors.soft,
  },
  replayStepChipActive: { backgroundColor: Colors.primaryDark },
  replayStepText: { fontFamily: FontFamily.medium, fontSize: 10.5, color: Colors.text },
  flagBullet: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.red, marginTop: 4 },
  tlRow: { flexDirection: 'row', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: Colors.soft },
  tlDotCol: { alignItems: 'center', width: 12, paddingTop: 4 },
  tlDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  tlLine: { width: 1.5, flex: 1, backgroundColor: Colors.border, marginTop: 3 },
  tlTitle: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  tlTime: { fontFamily: FontFamily.mono, fontSize: 11, color: Colors.textMuted },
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
