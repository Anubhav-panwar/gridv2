import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius, formatDateTime } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  KvRow,
  PrimaryButton,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import {
  COMMON_TIMEZONES,
  type ChannelsSettings,
  type FieldPolicySettings,
  type LeavePolicyRecord,
  type OrganisationSettings,
  type SignInSettings,
  type SystemActivityEvent,
  getChannelsSettings,
  getFieldPolicySettings,
  getNotificationSettings,
  getNumberingSetting,
  getOrganisationSettings,
  getSignInSettings,
  listLeavePolicies,
  listSettingsHistory,
  patchChannelsSettings,
  patchOrganisationSettings,
  testChannelDelivery,
  updateFieldPolicySettings,
  updateLeavePolicy,
  updateNotificationSettings,
  updateNumberingSetting,
  updateSignInSettings,
} from '../../src/services/admin';
import { getMasterRecords } from '../../src/services/masters';
import { istTodayString } from '../../src/checkins/utils';

type SettingsTab = 'general' | 'field' | 'channels' | 'leave' | 'history';

const DOC_TYPES = ['lead', 'proposal', 'purchase-order', 'vendor'];

export default function SettingsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<SettingsTab>('general');
  const [saving, setSaving] = useState(false);

  const query = useQuery({
    queryKey: ['admin-settings', user?.id],
    queryFn: async ({ signal }) => {
      const [org, signin, fieldPolicy, channels, notifSettings, leavePolicies, leaveTypesRes, history, ...numRows] =
        await Promise.all([
          getOrganisationSettings(signal).catch(() => ({} as OrganisationSettings)),
          getSignInSettings(signal).catch(() => ({} as SignInSettings)),
          getFieldPolicySettings(signal).catch(() => ({} as FieldPolicySettings)),
          getChannelsSettings(signal).catch(() => ({} as ChannelsSettings)),
          getNotificationSettings(signal).catch(() => ({} as Record<string, unknown>)),
          listLeavePolicies(signal).catch(() => [] as LeavePolicyRecord[]),
          getMasterRecords('leave-types', '', 1, signal, 50).catch(() => ({ data: [] })),
          listSettingsHistory(signal).catch(() => [] as SystemActivityEvent[]),
          ...DOC_TYPES.map(dt => getNumberingSetting(dt, signal).catch(() => ({ code: `numbering:${dt}` }))),
        ]);
      return {
        org,
        signin,
        fieldPolicy,
        channels,
        notifSettings,
        leavePolicies,
        leaveTypes: leaveTypesRes.data || [],
        history,
        numbering: Object.fromEntries(DOC_TYPES.map((dt, idx) => [dt, numRows[idx]])),
      };
    },
    enabled: !!user?.id && isAdmin,
  });

  // General form state
  const [orgName, setOrgName] = useState('');
  const [orgTz, setOrgTz] = useState('Asia/Kolkata');
  const [allowedDomains, setAllowedDomains] = useState('clearenergy.ai');
  const [idleMinutes, setIdleMinutes] = useState('480');
  const [numPrefix, setNumPrefix] = useState<Record<string, { prefix: string; nextNumber: string }>>({});

  // Field policy state
  const [siteRadius, setSiteRadius] = useState('200');
  const [stopMins, setStopMins] = useState('10');
  const [stopNotifyMins, setStopNotifyMins] = useState('20');
  const [missingSigMins, setMissingSigMins] = useState('30');
  const [locIntervalMins, setLocIntervalMins] = useState('2');

  // Channels state
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [waEnabled, setWaEnabled] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [testRecipient, setTestRecipient] = useState('');

  // Leave quota inline edits
  const [quotas, setQuotas] = useState<Record<string, string>>({});

  useEffect(() => {
    const d = query.data;
    if (!d) return;
    setOrgName(String(d.org?.name || 'Clear Energy'));
    setOrgTz(String(d.org?.timezone || 'Asia/Kolkata'));
    setAllowedDomains(
      Array.isArray(d.signin?.allowedDomains) ? d.signin.allowedDomains.join(', ') : 'clearenergy.ai',
    );
    setIdleMinutes(String(d.signin?.webIdleMinutes ?? 480));

    const numInit: Record<string, { prefix: string; nextNumber: string }> = {};
    for (const dt of DOC_TYPES) {
      const row = (d.numbering?.[dt] || {}) as Record<string, unknown>;
      numInit[dt] = {
        prefix: String(row.prefix || (dt === 'lead' ? 'L-' : dt === 'proposal' ? 'CE-' : `${dt.slice(0, 2).toUpperCase()}-`)),
        nextNumber: String(row.nextSequence ?? row.nextNumber ?? 1),
      };
    }
    setNumPrefix(numInit);

    setSiteRadius(String(d.fieldPolicy?.siteRadiusMetres ?? 200));
    setStopMins(String(d.fieldPolicy?.unplannedStopMinutes ?? 10));
    setStopNotifyMins(String(d.fieldPolicy?.stopNotificationMinutes ?? 20));
    setMissingSigMins(String(d.fieldPolicy?.missingSignalMinutes ?? 30));
    setLocIntervalMins(String(d.fieldPolicy?.locationIntervalMinutes ?? 2));

    setEmailEnabled(d.channels?.emailEnabled !== false);
    setWaEnabled(Boolean(d.channels?.whatsappEnabled));
    setPushEnabled(d.channels?.pushEnabled !== false);

    const qMap: Record<string, string> = {};
    for (const lt of d.leaveTypes) {
      const pol = d.leavePolicies.find(p => p.leaveTypeId === lt.id) as
        | (typeof d.leavePolicies[number] & { annualEntitlement?: number })
        | undefined;
      qMap[lt.id] = String(pol?.annualEntitlement ?? pol?.annualQuotaDays ?? 12);
    }
    setQuotas(qMap);
  }, [query.data]);

  if (!isAdmin) {
    return (
      <View style={styles.screen}>
        <V101Header title="Settings" showBack onBack={() => router.back()} />
        <View style={styles.scrollContent}>
          <BreadcrumbBar parts={['More', 'Settings']} />
          <V101Card>
            <Text style={styles.title}>Administrator access required</Text>
            <Text style={styles.sub}>Only Admin users can modify organisation-wide settings.</Text>
          </V101Card>
        </View>
      </View>
    );
  }

  async function saveGeneral() {
    if (!orgName.trim()) {
      Alert.alert('Missing name', 'Company name is required.');
      return;
    }
    const domains = allowedDomains
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const idle = parseInt(idleMinutes || '480', 10);
    setSaving(true);
    try {
      await patchOrganisationSettings({
        name: orgName.trim(),
        timezone: orgTz.trim() || 'Asia/Kolkata',
        ...(query.data?.org?.version != null ? { version: query.data.org.version } : {}),
      });
      if (domains.length) {
        await updateSignInSettings({
          allowedDomains: domains,
          webIdleMinutes: Number.isFinite(idle) && idle > 0 ? idle : 480,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      Alert.alert('Saved', 'Organisation & sign-in settings updated.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save general settings.');
    } finally {
      setSaving(false);
    }
  }

  async function saveNumbering(docType: string) {
    const entry = numPrefix[docType];
    const nextNum = parseInt(entry?.nextNumber || '1', 10);
    if (!entry?.prefix?.trim() || !Number.isFinite(nextNum) || nextNum < 1) {
      Alert.alert('Invalid numbering', 'Enter a prefix and a positive next number.');
      return;
    }
    setSaving(true);
    try {
      const existing = query.data?.numbering?.[docType] as { padding?: number; version?: number } | undefined;
      await updateNumberingSetting(docType, {
        prefix: entry.prefix.trim(),
        padding: Number(existing?.padding) || 4,
        nextSequence: nextNum,
        version: Number(existing?.version ?? 1),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      Alert.alert('Saved', `${docType} numbering updated.`);
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Could not update numbering.');
    } finally {
      setSaving(false);
    }
  }

  async function saveFieldPolicy() {
    const r = Number(siteRadius);
    const s1 = Number(stopMins);
    const s2 = Number(stopNotifyMins);
    const ms = Number(missingSigMins);
    const li = Number(locIntervalMins);
    if (![r, s1, s2, ms, li].every(n => Number.isFinite(n) && n > 0)) {
      Alert.alert('Invalid values', 'All field policy values must be positive numbers.');
      return;
    }
    if (![1, 2, 5].includes(li)) {
      Alert.alert('Unsupported GPS interval', 'Location interval minutes must be 1, 2, or 5.');
      return;
    }
    setSaving(true);
    try {
      await updateFieldPolicySettings({
        siteRadiusMetres: r,
        unplannedStopMinutes: s1,
        stopNotificationMinutes: s2,
        missingSignalMinutes: ms,
        locationIntervalMinutes: li,
        version: Number(query.data?.fieldPolicy?.version ?? 1),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['field-activity'] }),
      ]);
      Alert.alert('Saved', 'Field geofence & GPS intervals updated across web and app.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save field policy.');
    } finally {
      setSaving(false);
    }
  }

  async function saveChannels() {
    setSaving(true);
    try {
      await patchChannelsSettings({
        whatsappEnabled: waEnabled,
        version: Number(query.data?.channels?.version ?? 1),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      Alert.alert('Saved', 'Channel preferences updated.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to update channels.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestChannel(channel: 'Email' | 'WhatsApp') {
    if (!testRecipient.trim()) {
      Alert.alert('Recipient needed', `Enter an ${channel === 'Email' ? 'email address' : 'phone number'} first.`);
      return;
    }
    try {
      await testChannelDelivery(channel, testRecipient.trim());
      Alert.alert('Queued', `Test ${channel} queued for ${testRecipient.trim()}.`);
    } catch (e) {
      Alert.alert('Channel test notice', e instanceof Error ? e.message : 'Channel adapter not configured.');
    }
  }

  async function saveLeaveQuota(leaveTypeId: string, name: string) {
    const days = Number(quotas[leaveTypeId]);
    if (!Number.isFinite(days) || days < 0) {
      Alert.alert('Invalid quota', `Annual days for ${name} must be 0 or greater.`);
      return;
    }
    setSaving(true);
    try {
      const existing = query.data?.leavePolicies.find(p => p.leaveTypeId === leaveTypeId) as
        | { leaveTypeId: string; annualEntitlement?: number; annualQuotaDays?: number; accrualMethod?: string; version?: number }
        | undefined;
      await updateLeavePolicy(leaveTypeId, {
        annualEntitlement: days,
        accrualMethod: existing?.accrualMethod || 'yearly',
        effectiveFrom: istTodayString(),
        ...(existing?.version != null ? { version: existing.version } : {}),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['leaves'] }),
      ]);
      Alert.alert('Saved', `${name} policy updated to ${days} days/year.`);
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Could not update leave policy.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.screen}>
      <V101Header title="Settings" showBack onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'Settings']} />
        <Text style={styles.sub}>Company-wide settings for Grid. Every change is logged in System Activity.</Text>

        <View style={{ marginVertical: 10 }}>
          <SegmentedTabs<SettingsTab>
            small
            value={tab}
            onChange={setTab}
            options={[
              { key: 'general', label: 'General' },
              { key: 'field', label: 'Field GPS' },
              { key: 'channels', label: 'Channels' },
              { key: 'leave', label: 'Leave' },
              { key: 'history', label: 'History' },
            ]}
          />
        </View>

        {query.isPending ? (
          <V101Card>
            <ActivityIndicator color={Colors.primary} />
          </V101Card>
        ) : tab === 'general' ? (
          <>
            <SectionLabel>Organisation & sign-in</SectionLabel>
            <V101Card>
              <Text style={styles.lbl}>ORGANISATION NAME</Text>
              <TextInput style={styles.input} value={orgName} onChangeText={setOrgName} />
              <Text style={styles.lbl}>TIMEZONE</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {COMMON_TIMEZONES.map(tz => (
                  <FilterChip
                    key={tz}
                    label={tz}
                    active={orgTz === tz}
                    onPress={() => setOrgTz(tz)}
                  />
                ))}
              </View>
              <Text style={styles.lbl}>ALLOWED WORK EMAIL DOMAINS (COMMA-SEPARATED)</Text>
              <TextInput style={styles.input} value={allowedDomains} onChangeText={setAllowedDomains} />
              <Text style={styles.lbl}>WEB IDLE TIMEOUT (MINUTES)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={idleMinutes} onChangeText={setIdleMinutes} />
              <KvRow
                label="Auth mode"
                value={String(query.data?.signin?.signInWith || query.data?.signin?.authMode || 'Zoho OAuth')}
                last
              />
              <PrimaryButton
                label={saving ? 'Saving…' : 'Save organisation settings'}
                disabled={saving}
                onPress={() => void saveGeneral()}
                style={{ marginTop: 10 }}
              />
            </V101Card>

            <SectionLabel>Document numbering</SectionLabel>
            {DOC_TYPES.map(dt => (
              <V101Card key={dt}>
                <Text style={styles.title}>{dt.replace(/-/g, ' ').toUpperCase()}</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>PREFIX</Text>
                    <TextInput
                      style={styles.input}
                      value={numPrefix[dt]?.prefix || ''}
                      onChangeText={v =>
                        setNumPrefix(cur => ({ ...cur, [dt]: { ...(cur[dt] || { nextNumber: '1' }), prefix: v } }))
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>NEXT NUMBER</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={numPrefix[dt]?.nextNumber || '1'}
                      onChangeText={v =>
                        setNumPrefix(cur => ({ ...cur, [dt]: { ...(cur[dt] || { prefix: '' }), nextNumber: v } }))
                      }
                    />
                  </View>
                </View>
                <PrimaryButton
                  small
                  variant="outline"
                  label="Save prefix"
                  onPress={() => void saveNumbering(dt)}
                />
              </V101Card>
            ))}
          </>
        ) : tab === 'field' ? (
          <>
            <SectionLabel>Field activity & GPS policy</SectionLabel>
            <V101Card>
              <Text style={styles.lbl}>SITE CHECK-IN RADIUS (METRES)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={siteRadius} onChangeText={setSiteRadius} />
              <Text style={styles.lbl}>GPS TRACKING INTERVAL (MINUTES)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={locIntervalMins} onChangeText={setLocIntervalMins} />
              <Text style={styles.lbl}>UNPLANNED STOP THRESHOLD (MINUTES)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={stopMins} onChangeText={setStopMins} />
              <Text style={styles.lbl}>STOP NOTIFICATION DELAY (MINUTES)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={stopNotifyMins} onChangeText={setStopNotifyMins} />
              <Text style={styles.lbl}>MISSING SIGNAL ALERT (MINUTES)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={missingSigMins} onChangeText={setMissingSigMins} />
              <PrimaryButton
                label={saving ? 'Saving…' : 'Save field policy'}
                disabled={saving}
                onPress={() => void saveFieldPolicy()}
                style={{ marginTop: 8 }}
              />
            </V101Card>
          </>
        ) : tab === 'channels' ? (
          <>
            <SectionLabel>Notification & message channels</SectionLabel>
            <V101Card>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>In-app & Push notifications</Text>
                  <Text style={styles.sub}>Android & iOS Expo push + inbox delivery</Text>
                </View>
                <Switch value={pushEnabled} onValueChange={setPushEnabled} />
              </View>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Email channel</Text>
                  <Text style={styles.sub}>
                    {query.data?.channels?.configured?.Email ? 'SMTP configured' : 'Uses server mail environment'}
                  </Text>
                </View>
                <Switch value={emailEnabled} onValueChange={setEmailEnabled} />
              </View>
              <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>WhatsApp announcements</Text>
                  <Text style={styles.sub}>
                    {query.data?.channels?.configured?.WhatsApp ? 'API configured' : 'Configure adapter on backend'}
                  </Text>
                </View>
                <Switch value={waEnabled} onValueChange={setWaEnabled} />
              </View>
              <PrimaryButton
                label={saving ? 'Saving…' : 'Save channels'}
                disabled={saving}
                onPress={() => void saveChannels()}
                style={{ marginTop: 8 }}
              />
            </V101Card>

            <SectionLabel>Test channel delivery</SectionLabel>
            <V101Card>
              <Text style={styles.lbl}>TEST RECIPIENT (EMAIL OR PHONE)</Text>
              <TextInput
                style={styles.input}
                value={testRecipient}
                onChangeText={setTestRecipient}
                placeholder="name@clearenergy.ai or +9198..."
                placeholderTextColor={Colors.textLight}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <PrimaryButton small variant="outline" label="Test Email" onPress={() => void handleTestChannel('Email')} style={{ flex: 1 }} />
                <PrimaryButton small variant="outline" label="Test WhatsApp" onPress={() => void handleTestChannel('WhatsApp')} style={{ flex: 1 }} />
              </View>
            </V101Card>
          </>
        ) : tab === 'leave' ? (
          <>
            <SectionLabel>Annual leave policy by leave type</SectionLabel>
            {(query.data?.leaveTypes || []).length === 0 ? (
              <V101Card>
                <Text style={styles.sub}>No leave types configured in Masters.</Text>
              </V101Card>
            ) : (
              (query.data?.leaveTypes || []).map(lt => (
                <V101Card key={lt.id}>
                  <Text style={styles.title}>{lt.name || lt.code || lt.id}</Text>
                  <Text style={styles.lbl}>ANNUAL DAYS QUOTA</Text>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0 }]}
                      keyboardType="numeric"
                      value={quotas[lt.id] ?? '12'}
                      onChangeText={v => setQuotas(cur => ({ ...cur, [lt.id]: v }))}
                    />
                    <PrimaryButton
                      small
                      label="Update"
                      onPress={() => void saveLeaveQuota(lt.id, String(lt.name || lt.code || 'Leave'))}
                    />
                  </View>
                </V101Card>
              ))
            )}
          </>
        ) : (
          <>
            <SectionLabel>Recent configuration audit trail</SectionLabel>
            {!(query.data?.history || []).length ? (
              <V101Card>
                <Text style={styles.sub}>No settings changes recorded yet.</Text>
              </V101Card>
            ) : (
              (query.data?.history || []).map(ev => (
                <V101Card key={ev.id}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title}>{ev.actionCode || 'Settings change'}</Text>
                    <TagPill label={ev.moduleCode || 'settings'} tone="blue" />
                  </View>
                  <Text style={styles.sub}>
                    {`${ev.actorName || ev.actorId || 'Admin'} · ${ev.createdAt ? formatDateTime(ev.createdAt) : ''}`}
                  </Text>
                </V101Card>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  lbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 4,
    marginTop: 4,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.medium,
    fontSize: 13,
    color: Colors.text,
    marginBottom: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
});
