import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { PrimaryButton, SerifDisplay } from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { useAuthStore } from '../../../src/auth/store';
import { getLeadOptions, resolveLeadTypeId } from '../../../src/services/leads';
import type { LeadSegment } from '../../../src/v101/types';

const LEAD_TYPES = [
  {
    key: 'ind' as LeadSegment,
    title: 'Industrial',
    desc: 'LPG conversion of a plant — the 3-step form',
    route: '/(app)/leads/industrial/new',
  },
  {
    key: 'retail' as LeadSegment,
    title: 'Retail Business',
    desc: 'Cylinders for hotels, restaurants, canteens, hostels, hospitals',
    route: '/(app)/leads/retail/new',
  },
  {
    key: 'teaas' as LeadSegment,
    title: 'SAAS / TEaaS',
    desc: 'We run the boiler or heater and bill steam or heat by tariff',
    route: '/(app)/leads/teaas/new',
  },
];

const PREVIEW_SOURCES = [
  'Field visit / Cold call',
  'Referral',
  'Walk-in / Inquiry',
  'Website',
  'Trade fair / Expo',
  'Existing customer',
  'HPCL partner',
  'Other',
];

export default function LeadTypePickerScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  const isLive = !(__DEV__ && preview);
  const user = useAuthStore(s => s.user);

  const optionsQuery = useQuery({
    queryKey: ['lead-options', user?.id],
    queryFn: ({ signal }) => getLeadOptions(signal),
    enabled: isLive && !!user?.id,
  });

  const [selectedType, setSelectedType] = useState<LeadSegment>('ind');
  const [sourceVal, setSourceVal] = useState('');
  const [srcPickerOpen, setSrcPickerOpen] = useState(false);
  const [err, setErr] = useState('');

  const pickerOptions = useMemo(() => {
    if (!isLive) {
      return PREVIEW_SOURCES.map(s => ({ value: s, label: s }));
    }
    const serverSources = optionsQuery.data?.data['lead-sources'] || [];
    if (serverSources.length) {
      return serverSources.map(s => ({ value: s.id, label: s.name || s.code || s.id }));
    }
    return [];
  }, [isLive, optionsQuery.data]);

  const selectedLabel = useMemo(() => {
    if (!sourceVal) return '';
    return pickerOptions.find(o => o.value === sourceVal)?.label || sourceVal;
  }, [pickerOptions, sourceVal]);

  function handleNext() {
    if (!sourceVal) {
      setErr('Pick where the lead came from');
      return;
    }
    const target = LEAD_TYPES.find(t => t.key === selectedType)!;
    if (!isLive) {
      router.push({ pathname: target.route, params: { src: selectedLabel } } as never);
      return;
    }
    const leadTypeId = resolveLeadTypeId(optionsQuery.data?.data, selectedType) || '';
    router.push({
      pathname: target.route,
      params: { src: selectedLabel, sourceId: sourceVal, leadTypeId },
    } as never);
  }

  return (
    <View style={styles.root}>
      <V101Header title="New lead" showBack showBell={false} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>BEFORE STEP 1</Text>
        <SerifDisplay prefix="What kind of " emphasis="lead" suffix="?" size={26} />

        <View style={styles.cards}>
          {LEAD_TYPES.map(t => {
            const on = selectedType === t.key;
            return (
              <Pressable
                key={t.key}
                style={[styles.typeCard, on && styles.typeCardOn]}
                onPress={() => setSelectedType(t.key)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.typeTitle, on && { color: Colors.primary }]}>{t.title}</Text>
                  <Text style={styles.typeDesc}>{t.desc}</Text>
                </View>
                <View style={[styles.radio, on && styles.radioOn]}>
                  {on ? <Feather name="check" size={14} color="#FFF" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>
          Lead source <Text style={{ color: Colors.terracotta }}>*</Text>
        </Text>
        <Pressable
          style={[styles.selectBox, !!err && { borderColor: Colors.red }]}
          onPress={() => {
            setErr('');
            setSrcPickerOpen(true);
          }}
        >
          <Text style={[styles.selectTxt, !selectedLabel && { color: Colors.textLight }]}>
            {selectedLabel || (isLive && optionsQuery.isPending ? 'Loading lead sources…' : 'Where did the lead come from?')}
          </Text>
          {isLive && optionsQuery.isPending ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          )}
        </Pressable>
        {err ? <Text style={styles.errTxt}>{err}</Text> : null}

        <View style={{ marginTop: 18 }}>
          <PrimaryButton label="Next ›" onPress={handleNext} />
        </View>

        <Text style={styles.note}>
          Same three lead types as the web form. The type is fixed once the lead is saved.
        </Text>
      </ScrollView>

      <PickerSheet
        visible={srcPickerOpen}
        title="Lead source"
        options={pickerOptions}
        selected={sourceVal}
        onSelect={v => {
          setSourceVal(v);
          setErr('');
        }}
        onClose={() => setSrcPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 40 },
  eyebrow: {
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: Colors.primary,
    marginBottom: 4,
  },
  cards: { gap: 10, marginTop: 14, marginBottom: 16 },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF',
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: 14,
  },
  typeCardOn: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  typeTitle: { fontFamily: FontFamily.bold, fontSize: 15.5, color: Colors.text },
  typeDesc: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 3, lineHeight: 17 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  label: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text, marginBottom: 6 },
  selectBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  selectTxt: { fontFamily: FontFamily.medium, fontSize: 14, color: Colors.text },
  errTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.red, marginTop: 5 },
  note: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 14, lineHeight: 17 },
});
