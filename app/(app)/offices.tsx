import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FloatingFab,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  COMMON_TIMEZONES,
  createOffice,
  deleteOffice,
  listOfficesAdmin,
  updateOffice,
  validateOfficeDraft,
  type ServerOffice,
} from '../../src/services/admin';
import { getMasterRecords } from '../../src/services/masters';
import { listEmployees } from '../../src/services/tasks';

type OfficeFormState = {
  editing?: ServerOffice | null;
  name: string;
  address: string;
  city: string;
  stateId: string;
  latitude: string;
  longitude: string;
  geofenceRadiusMetres: string;
  allowOutsideCheckIn: boolean;
  timezone: string;
  active: boolean;
};

const EMPTY_FORM: OfficeFormState = {
  editing: null,
  name: '',
  address: '',
  city: '',
  stateId: '',
  latitude: '',
  longitude: '',
  geofenceRadiusMetres: '200',
  allowOutsideCheckIn: false,
  timezone: 'Asia/Kolkata',
  active: true,
};

export default function OfficesScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';
  const queryClient = useQueryClient();

  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<OfficeFormState>(EMPTY_FORM);
  const [picker, setPicker] = useState<'state' | 'tz' | null>(null);
  const [saving, setSaving] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);

  const queryData = useQuery({
    queryKey: ['admin-offices', user?.id],
    queryFn: async ({ signal }) => {
      const [offices, statesRes, employeesRes] = await Promise.all([
        listOfficesAdmin(signal),
        getMasterRecords('states', '', 1, signal, 200).catch(() => ({ data: [] })),
        listEmployees(signal).catch(() => ({ data: [], meta: { total: 0 } })),
      ]);
      return {
        offices,
        states: statesRes.data || [],
        employees: employeesRes.data || [],
      };
    },
    enabled: !!user?.id,
  });

  const offices = queryData.data?.offices || [];
  const states = queryData.data?.states || [];
  const employees = queryData.data?.employees || [];

  const stateNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of states) {
      if (s.name) map.set(s.id, s.name);
    }
    return map;
  }, [states]);

  const headcountByOffice = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of employees) {
      if (e.officeId) map.set(e.officeId, (map.get(e.officeId) || 0) + 1);
    }
    return map;
  }, [employees]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return offices;
    return offices.filter(o =>
      `${o.name} ${o.city || ''} ${o.address || ''} ${stateNameById.get(o.stateId || '') || ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [offices, query, stateNameById]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (office: ServerOffice) => {
    setForm({
      editing: office,
      name: office.name || '',
      address: office.address || '',
      city: office.city || '',
      stateId: office.stateId || '',
      latitude: office.latitude != null ? String(office.latitude) : '',
      longitude: office.longitude != null ? String(office.longitude) : '',
      geofenceRadiusMetres:
        office.geofenceRadiusMetres != null ? String(office.geofenceRadiusMetres) : '200',
      allowOutsideCheckIn: Boolean(office.allowOutsideCheckIn),
      timezone: office.timezone || 'Asia/Kolkata',
      active: office.active !== false,
    });
    setFormOpen(true);
  };

  async function fillCurrentLocation() {
    setGpsBusy(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Location permission required', 'Grant location permission to capture office GPS coordinates.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setForm(f => ({
        ...f,
        latitude: pos.coords.latitude.toFixed(6),
        longitude: pos.coords.longitude.toFixed(6),
      }));
    } catch (e) {
      Alert.alert('GPS unavailable', e instanceof Error ? e.message : 'Could not fetch GPS coordinates.');
    } finally {
      setGpsBusy(false);
    }
  }

  async function handleSave() {
    const err = validateOfficeDraft(form);
    if (err) {
      Alert.alert('Invalid office details', err);
      return;
    }
    if (!form.address.trim()) {
      Alert.alert('Address required', 'Enter the office street/park address.');
      return;
    }
    setSaving(true);
    try {
      if (form.editing) {
        await updateOffice(form.editing.id, form.editing.version, {
          name: form.name.trim(),
          address: form.address.trim() || null,
          city: form.city.trim() || null,
          stateId: form.stateId || null,
          latitude: form.latitude.trim() || null,
          longitude: form.longitude.trim() || null,
          geofenceRadiusMetres: form.geofenceRadiusMetres.trim() || null,
          allowOutsideCheckIn: form.allowOutsideCheckIn,
          timezone: form.timezone || 'Asia/Kolkata',
          active: form.active,
        });
      } else {
        await createOffice({
          name: form.name.trim(),
          address: form.address.trim() || undefined,
          city: form.city.trim() || undefined,
          stateId: form.stateId || undefined,
          latitude: form.latitude.trim() || undefined,
          longitude: form.longitude.trim() || undefined,
          geofenceRadiusMetres: form.geofenceRadiusMetres.trim() || '200',
          allowOutsideCheckIn: form.allowOutsideCheckIn,
          timezone: form.timezone || 'Asia/Kolkata',
          active: form.active,
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-offices'] }),
        queryClient.invalidateQueries({ queryKey: ['offices'] }),
        queryClient.invalidateQueries({ queryKey: ['today'] }),
        queryClient.invalidateQueries({ queryKey: ['field-activity'] }),
      ]);
      setFormOpen(false);
      Alert.alert('Saved', form.editing ? 'Office updated.' : 'Office created.');
    } catch (e) {
      Alert.alert('Could not save office', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(office: ServerOffice) {
    if (armedDeleteId !== office.id) {
      setArmedDeleteId(office.id);
      return;
    }
    try {
      await deleteOffice(office.id, office.version);
      setArmedDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-offices'] });
      Alert.alert('Deleted', `${office.name} moved to Trash.`);
    } catch (e) {
      Alert.alert('Delete blocked', e instanceof Error ? e.message : 'Cannot delete this office.');
    }
  }

  return (
    <View style={styles.screen}>
      <V101Header title="Offices" showBack onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={queryData.isRefetching}
            onRefresh={() => void queryData.refetch()}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'Offices']} />
        <Text style={styles.sub}>
          {isAdmin
            ? 'Configure office locations, GPS geofence radius (default 200 m), outside check-in policy, and timezones.'
            : 'Read-only view of Clear Energy offices and geofence boundaries.'}
        </Text>

        <SearchBar value={query} onChangeText={setQuery} placeholder="Search office, city, or state…" />

        {queryData.isPending ? (
          <V101Card>
            <ActivityIndicator color={Colors.primary} />
          </V101Card>
        ) : queryData.isError ? (
          <V101Card>
            <Text style={styles.sub}>{queryData.error.message}</Text>
            <PrimaryButton label="Retry" small onPress={() => void queryData.refetch()} style={{ marginTop: 8 }} />
          </V101Card>
        ) : filtered.length === 0 ? (
          <V101Card>
            <Text style={styles.sub}>No offices found.</Text>
          </V101Card>
        ) : (
          filtered.map(office => {
            const count = headcountByOffice.get(office.id) || 0;
            const hasCoords = office.latitude != null && office.longitude != null;
            const armed = armedDeleteId === office.id;
            return (
              <V101Card key={office.id}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{office.name}</Text>
                    <Text style={styles.sub}>
                      {[office.city, stateNameById.get(office.stateId || ''), `${count} people`]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <TagPill
                    label={office.active === false ? 'Inactive' : 'Active'}
                    tone={office.active === false ? 'gry' : 'grn'}
                  />
                </View>

                {office.address ? <Text style={[styles.sub, { marginTop: 4 }]}>{office.address}</Text> : null}
                <View style={{ marginTop: 8 }}>
                  <KvRow
                    label="Geofence radius"
                    value={`${office.geofenceRadiusMetres ?? 200} m`}
                    mono
                  />
                  <KvRow
                    label="GPS coordinates"
                    value={hasCoords ? `${Number(office.latitude).toFixed(4)}, ${Number(office.longitude).toFixed(4)}` : 'Not pinned'}
                    mono
                  />
                  <KvRow
                    label="Outside check-in"
                    value={office.allowOutsideCheckIn ? 'Allowed (flagged)' : 'Blocked outside radius'}
                  />
                  <KvRow label="Timezone" value={office.timezone || 'Asia/Kolkata'} mono last />
                </View>

                {isAdmin ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <PrimaryButton
                      small
                      variant="outline"
                      icon="edit-2"
                      label="Edit"
                      onPress={() => openEdit(office)}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant={armed ? 'danger' : 'outline'}
                      label={armed ? 'Tap again to delete' : 'Delete'}
                      onPress={() => void handleDelete(office)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </V101Card>
            );
          })
        )}
      </ScrollView>

      {isAdmin ? <FloatingFab onPress={openCreate} /> : null}

      <Modal visible={formOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setFormOpen(false)}>
        <View style={styles.screen}>
          <V101Header
            title={form.editing ? 'Edit office' : 'New office'}
            showBack
            onBack={() => setFormOpen(false)}
            showBell={false}
            showAvatar={false}
          />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <SectionLabel>Office details</SectionLabel>
            <Text style={styles.lbl}>OFFICE NAME *</Text>
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={v => setForm(f => ({ ...f, name: v }))}
              placeholder="e.g. Hyderabad HQ"
              placeholderTextColor={Colors.textLight}
            />

            <Text style={styles.lbl}>ADDRESS *</Text>
            <TextInput
              style={styles.input}
              value={form.address}
              onChangeText={v => setForm(f => ({ ...f, address: v }))}
              placeholder="Street, industrial park, pincode"
              placeholderTextColor={Colors.textLight}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>CITY</Text>
                <TextInput
                  style={styles.input}
                  value={form.city}
                  onChangeText={v => setForm(f => ({ ...f, city: v }))}
                  placeholder="Hyderabad"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>STATE</Text>
                <Pressable style={styles.pickerBtn} onPress={() => setPicker('state')}>
                  <Text style={styles.pickerTxt} numberOfLines={1}>
                    {stateNameById.get(form.stateId) || 'Select state'}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
              </View>
            </View>

            <SectionLabel>Geofence & check-in</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>LATITUDE</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numbers-and-punctuation"
                  value={form.latitude}
                  onChangeText={v => setForm(f => ({ ...f, latitude: v }))}
                  placeholder="17.4486"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>LONGITUDE</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numbers-and-punctuation"
                  value={form.longitude}
                  onChangeText={v => setForm(f => ({ ...f, longitude: v }))}
                  placeholder="78.3908"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
            </View>
            <PrimaryButton
              small
              variant="outline"
              icon="crosshair"
              label={gpsBusy ? 'Reading GPS…' : 'Use current GPS location'}
              disabled={gpsBusy}
              onPress={() => void fillCurrentLocation()}
              style={{ marginBottom: 12 }}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>RADIUS (METRES)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={form.geofenceRadiusMetres}
                  onChangeText={v => setForm(f => ({ ...f, geofenceRadiusMetres: v }))}
                  placeholder="200"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>TIMEZONE</Text>
                <Pressable style={styles.pickerBtn} onPress={() => setPicker('tz')}>
                  <Text style={styles.pickerTxt} numberOfLines={1}>{form.timezone}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
              </View>
            </View>

            <V101Card style={{ marginTop: 6 }}>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Allow outside geofence check-in</Text>
                  <Text style={styles.sub}>Flag remote check-ins instead of blocking attendance.</Text>
                </View>
                <Switch
                  value={form.allowOutsideCheckIn}
                  onValueChange={v => setForm(f => ({ ...f, allowOutsideCheckIn: v }))}
                />
              </View>
              <View style={[styles.switchRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Active office</Text>
                  <Text style={styles.sub}>Inactive offices are hidden from check-in lists.</Text>
                </View>
                <Switch
                  value={form.active}
                  onValueChange={v => setForm(f => ({ ...f, active: v }))}
                />
              </View>
            </V101Card>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <PrimaryButton variant="outline" label="Cancel" onPress={() => setFormOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton
                label={saving ? 'Saving…' : form.editing ? 'Save changes' : 'Create office'}
                disabled={saving}
                onPress={() => void handleSave()}
                style={{ flex: 2 }}
              />
            </View>
          </ScrollView>
        </View>

        <PickerSheet
          visible={picker === 'state'}
          title="Select state"
          selected={form.stateId}
          options={states.map(s => ({ value: s.id, label: s.name || s.id }))}
          onSelect={val => setForm(f => ({ ...f, stateId: val }))}
          onClose={() => setPicker(null)}
        />
        <PickerSheet
          visible={picker === 'tz'}
          title="Select timezone"
          selected={form.timezone}
          options={COMMON_TIMEZONES.map(tz => ({ value: tz, label: tz }))}
          onSelect={val => setForm(f => ({ ...f, timezone: val }))}
          onClose={() => setPicker(null)}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 80 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  lbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 4,
    marginTop: 6,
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
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 8,
  },
  pickerTxt: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text, flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
});
