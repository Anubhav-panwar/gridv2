/**
 * V101 Priority Parameters & Price Basis History (`app/(app)/priority.tsx`).
 * Mirrors V101 `SCR.prio`, `SCR.pbedit`, and `prioritySeed.json`:
 * - Score bands (High >= 70, Medium >= 45, Low < 45)
 * - 5-factor Score rubric (100 points)
 * - Price basis history (₹/kg LPG + LDO + FO + HSD + Tyre oil + Coal)
 * - Admin "New record" price basis modal (`addPriceRecord`)
 * - Follow-up cadence (+2d..+30d) & 27-fuel conversion table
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
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius, formatDMY } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  KvRow,
  PrimaryButton,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PRIORITY_SEED, V101_TODAY, personForRole, useV101Store } from '../../src/v101/store';

const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function PriorityScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role?.key === 'ADMIN';
  const me = personForRole(user?.role?.key);

  const { prices, addPriceRecord } = useV101Store();
  const [showAllPrices, setShowAllPrices] = useState(false);
  const [showAllFuels, setShowAllFuels] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);

  const sortedPrices = useMemo(
    () => [...prices].sort((a, b) => (a.eff < b.eff ? 1 : a.eff > b.eff ? -1 : 0)),
    [prices],
  );
  const latestPrice = sortedPrices[0];

  // Price record form state
  const [effDate, setEffDate] = useState(V101_TODAY);
  const [lpgPrice, setLpgPrice] = useState(String(latestPrice?.lpg || 79.48));
  const [ldoPrice, setLdoPrice] = useState(String(latestPrice?.fuels?.LDO || 78.2));
  const [foPrice, setFoPrice] = useState(String(latestPrice?.fuels?.FO || 53.5));
  const [hsdPrice, setHsdPrice] = useState(String(latestPrice?.fuels?.HSD || 92.8));
  const [whyText, setWhyText] = useState('');

  const handleSavePrice = () => {
    const lpg = parseFloat(lpgPrice);
    if (!effDate || !(lpg > 0) || !whyText.trim()) {
      Alert.alert('Missing fields', 'Enter effective date, LPG ₹/kg price, and a reason.');
      return;
    }
    const monthIndex = Math.max(0, Math.min(11, Number(effDate.slice(5, 7)) - 1));
    const mon = `${MO[monthIndex]}-${effDate.slice(0, 4)}`;
    addPriceRecord({
      eff: effDate,
      to: undefined,
      month: mon,
      lpg,
      netoff: latestPrice?.netoff || 2.1,
      transport: latestPrice?.transport || 2.4,
      maint: latestPrice?.maint || 0.9,
      fuels: {
        ...(latestPrice?.fuels || {}),
        LDO: parseFloat(ldoPrice) || 78.2,
        FO: parseFloat(foPrice) || 53.5,
        HSD: parseFloat(hsdPrice) || 92.8,
      },
      why: whyText.trim(),
      by: me.n,
    });
    setShowPriceModal(false);
    setWhyText('');
    Alert.alert('Saved', `Price basis updated to ₹${lpg.toFixed(2)}/kg from ${effDate}.`);
  };

  const rubric = V101_PRIORITY_SEED.rubric;
  const fuels = V101_PRIORITY_SEED.fuels27;
  const cadence = V101_PRIORITY_SEED.cadence;

  return (
    <View style={styles.screen}>
      <V101Header title="Priority parameters" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Priority parameters']} />

        <Text style={styles.sub}>
          {isAdmin
            ? 'You can update monthly fuel price basis here. Lead priorities follow the 100-point rubric.'
            : 'Read-only · set by the admin team. Ask Rajender Reddy to change them.'}
        </Text>

        <SectionLabel>Score bands</SectionLabel>
        <V101Card>
          <KvRow label="High · work daily" value="≥ 70" valueColor={Colors.red} mono />
          <KvRow label="Medium · weekly cadence" value="≥ 45" valueColor={Colors.amber} mono />
          <KvRow label="Low · nurture monthly" value="< 45" valueColor={Colors.blue} mono last />
        </V101Card>

        <SectionLabel>Score rubric · 100 points</SectionLabel>
        <V101Card>
          {rubric.map((r, idx) => (
            <View
              key={r.factor}
              style={[styles.rubricRow, idx === rubric.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{r.factor}</Text>
                <Text style={styles.sub}>{r.rule}</Text>
              </View>
              <TagPill label={`${r.max} pts`} tone="grn" />
            </View>
          ))}
        </V101Card>

        <SectionLabel>{`Price basis history · ${sortedPrices.length} records`}</SectionLabel>
        <V101Card style={{ paddingVertical: 4 }}>
          {(showAllPrices ? sortedPrices : sortedPrices.slice(0, 4)).map((p, idx) => (
            <View
              key={p.id}
              style={[styles.rubricRow, idx === Math.min(showAllPrices ? sortedPrices.length : 4, sortedPrices.length) - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.title}>{`₹${p.lpg.toFixed(2)}/kg`}</Text>
                  {idx === 0 ? <TagPill label="in force" tone="grn" /> : null}
                </View>
                <Text style={styles.sub}>
                  {`${formatDMY(p.eff)} → ${p.to ? formatDMY(p.to) : 'until changed'} · LDO ₹${(p.fuels.LDO || 0).toFixed(2)} · FO ₹${(p.fuels.FO || 0).toFixed(2)}`}
                </Text>
                <Text style={styles.sub}>{`${p.why} · ${p.by}`}</Text>
              </View>
            </View>
          ))}
          {sortedPrices.length > 4 ? (
            <PrimaryButton
              small
              variant="ghost"
              label={showAllPrices ? 'Show fewer' : `Show all ${sortedPrices.length}`}
              onPress={() => setShowAllPrices(v => !v)}
            />
          ) : null}
        </V101Card>

        {isAdmin ? (
          <PrimaryButton
            small
            icon="plus"
            variant="outline"
            label="New price basis record"
            onPress={() => setShowPriceModal(true)}
            style={{ marginBottom: 12 }}
          />
        ) : null}

        <SectionLabel>Follow-up cadence</SectionLabel>
        <V101Card>
          {cadence.map((c, idx) => (
            <KvRow key={c[0]} label={c[0]} value={c[1]} mono last={idx === cadence.length - 1} />
          ))}
        </V101Card>

        <SectionLabel>{`Conversion fuel table · ${fuels.length} fuels`}</SectionLabel>
        <V101Card>
          {(showAllFuels ? fuels : fuels.slice(0, 7)).map((f, idx, arr) => (
            <View
              key={f.name}
              style={[styles.rubricRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{f.name}</Text>
                <Text style={styles.sub}>{f.meta}</Text>
              </View>
              <Text style={{ fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.primary }}>
                {f.values}
              </Text>
            </View>
          ))}
          <PrimaryButton
            small
            variant="ghost"
            label={showAllFuels ? 'Show top 7' : `Show all ${fuels.length} fuels`}
            onPress={() => setShowAllFuels(v => !v)}
          />
        </V101Card>
      </ScrollView>

      {/* Admin Add Price Modal */}
      <Modal visible={showPriceModal} animationType="slide" onRequestClose={() => setShowPriceModal(false)}>
        <View style={styles.screen}>
          <V101Header title="New price record" showBack onBack={() => setShowPriceModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Applies from (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={effDate} onChangeText={setEffDate} />

            <Text style={styles.label}>HPCL LPG (₹/kg)</Text>
            <TextInput style={styles.input} value={lpgPrice} onChangeText={setLpgPrice} keyboardType="numeric" />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>LDO (₹/L)</Text>
                <TextInput style={styles.input} value={ldoPrice} onChangeText={setLdoPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Furnace oil (₹/L)</Text>
                <TextInput style={styles.input} value={foPrice} onChangeText={setFoPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>HSD (₹/L)</Text>
                <TextInput style={styles.input} value={hsdPrice} onChangeText={setHsdPrice} keyboardType="numeric" />
              </View>
            </View>

            <Text style={styles.label}>Reason</Text>
            <TextInput
              style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
              value={whyText}
              onChangeText={setWhyText}
              placeholder="e.g. Monthly HPCL price revision"
              multiline
            />

            <PrimaryButton icon="check" label="Add record" onPress={handleSavePrice} style={{ marginTop: 14 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  rubricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
});
