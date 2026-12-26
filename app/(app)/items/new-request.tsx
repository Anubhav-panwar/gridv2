import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerNewItemRequestsScreen } from '../../../src/components/v101/ServerItemsScreens';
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
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/auth/store';
import { canEditMasters } from '../../../src/auth/roles';
import { Colors, FontFamily, Radius, inr } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import {
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { personForRole, useV101Store, V101_OPTIONS } from '../../../src/v101/store';
import type { V101NewItemRequest } from '../../../src/v101/types';
import { validateItemRequestInput } from '../../../src/utils/validation';

export default function NewItemRequestsScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewNewItemRequestsScreen />;
  return <ServerNewItemRequestsScreen />;
}

function PreviewNewItemRequestsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const me = personForRole(roleKey);

  const { newItemRequests, addNewItemRequest, decideNewItemRequest } = useV101Store();

  const [tab, setTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [reviewItem, setReviewItem] = useState<V101NewItemRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Compose state
  const [name, setName] = useState('');
  const [cat, setCat] = useState('Filters & strainers');
  const [sub, setSub] = useState('Gas filters & filter elements');
  const [cost, setCost] = useState('');
  const [sell, setSell] = useState('');
  const [hsn, setHsn] = useState('');
  const [uom, setUom] = useState('No.');
  const [spec, setSpec] = useState('');
  const [catSheet, setCatSheet] = useState(false);

  const filtered = newItemRequests.filter(x => tab === 'all' || x.st === tab);

  function handleSubmit() {
    const err = validateItemRequestInput({
      name,
      hasCategory: Boolean(cat),
      hasSubcategory: Boolean(sub),
      hasUnit: Boolean(uom),
      cost,
      hsn,
    });
    if (err) {
      Alert.alert('Required', err);
      return;
    }
    if (newItemRequests.some(x => x.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      Alert.alert('Duplicate item', `"${name.trim()}" is already requested or in the master.`);
      return;
    }
    const created = addNewItemRequest(
      {
        name: name.trim(),
        cat,
        sub,
        cost: Number(cost) || 0,
        sell: Number(sell) || 0,
        desc: spec.trim(),
        hsn: hsn.trim(),
        uom,
        pack: 1,
        gst: 18,
        spec: spec.trim(),
        docs: [],
        by: me.n,
        from: 'items',
        quotes: [],
      },
      me.n,
      isAdmin,
    );
    setComposeOpen(false);
    setName('');
    setCost('');
    setSell('');
    setSpec('');
    Alert.alert(created.st === 'approved' ? 'Item live' : 'Sent to Admin', `${created.id} submitted.`);
  }

  return (
    <View style={styles.root}>
      <V101Header title="New item requests" showBack showBell={false} />

      <View style={styles.top}>
        <SegmentedTabs
          small
          value={tab}
          onChange={setTab}
          options={[
            { key: 'all', label: 'All', badge: newItemRequests.length },
            { key: 'pending', label: 'Pending', badge: newItemRequests.filter(x => x.st === 'pending').length },
            { key: 'approved', label: 'Approved' },
            { key: 'rejected', label: 'Rejected' },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {filtered.map(item => (
          <Pressable key={item.id} onPress={() => setReviewItem(item)}>
            <V101Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.mono}>{item.id} · {item.by}</Text>
                <TagPill
                  label={item.st}
                  tone={item.st === 'approved' ? 'grn' : item.st === 'rejected' ? 'ter' : 'gld'}
                />
              </View>
              <Text style={styles.title}>{item.name}</Text>
              <Text style={styles.sub}>{item.cat} › {item.sub}</Text>
              <Text style={styles.priceLine}>
                Purchase ₹{inr(item.cost, 2)} · Selling ₹{inr(item.sell, 2)} · GST {item.gst}% · Per {item.uom}
              </Text>
              {item.trail[0]?.why ? (
                <Text style={styles.whyTxt}>Note: {item.trail[0].why}</Text>
              ) : null}
            </V101Card>
          </Pressable>
        ))}
      </ScrollView>

      <FloatingFab onPress={() => setComposeOpen(true)} />

      {/* Review Modal */}
      <Modal visible={!!reviewItem} transparent animationType="slide" onRequestClose={() => setReviewItem(null)}>
        <Pressable style={styles.backdrop} onPress={() => setReviewItem(null)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>{reviewItem?.id} · Review item</Text>
          <Text style={styles.title}>{reviewItem?.name}</Text>
          <Text style={styles.sub}>{reviewItem?.spec || reviewItem?.desc || 'No specification provided'}</Text>
          {isAdmin && reviewItem?.st === 'pending' ? (
            <>
              <Text style={styles.lbl}>Rejection reason (only if rejecting)</Text>
              <TextInput
                style={styles.input}
                value={rejectReason}
                onChangeText={setRejectReason}
                placeholder="Reason e.g. Duplicate of FM060000-D20"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <PrimaryButton
                  variant="danger"
                  label="Reject"
                  onPress={() => {
                    decideNewItemRequest(reviewItem.id, 'reject', me.n, rejectReason.trim() || 'Duplicate item');
                    setRejectReason('');
                    setReviewItem(null);
                  }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label="Approve & add"
                  onPress={() => {
                    decideNewItemRequest(reviewItem.id, 'approve', me.n, 'Approved');
                    setReviewItem(null);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : (
            <PrimaryButton label="Close" onPress={() => setReviewItem(null)} style={{ marginTop: 14 }} />
          )}
        </View>
      </Modal>

      {/* Compose New Item Modal */}
      <Modal visible={composeOpen} transparent animationType="slide" onRequestClose={() => setComposeOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setComposeOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '88%' }]} keyboardShouldPersistTaps="handled">
          <View style={styles.grabber} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.sheetTitle}>Request new item</Text>
            <Pressable onPress={() => setComposeOpen(false)}><Feather name="x" size={20} color={Colors.textMuted} /></Pressable>
          </View>
          <Text style={styles.lbl}>Item name *</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full make, model, size…" />
          <Text style={styles.lbl}>Category *</Text>
          <Pressable style={styles.selectBox} onPress={() => setCatSheet(true)}>
            <Text style={styles.selectTxt}>{cat}</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Purchase ₹ *</Text>
              <TextInput style={styles.input} keyboardType="decimal-pad" value={cost} onChangeText={setCost} placeholder="4150" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Selling ₹</Text>
              <TextInput style={styles.input} keyboardType="decimal-pad" value={sell} onChangeText={setSell} placeholder="4980" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>HSN (4/6/8 digits)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={hsn} onChangeText={setHsn} placeholder="84213990" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Unit *</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                {['No.', 'Set', 'Metre'].map(u => (
                  <FilterChip key={u} label={u} active={uom === u} onPress={() => setUom(u)} />
                ))}
              </View>
            </View>
          </View>
          <Text style={styles.lbl}>Specifications</Text>
          <TextInput style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]} multiline value={spec} onChangeText={setSpec} placeholder="Pressure rating, connection size, material…" />
          <View style={{ marginTop: 14, marginBottom: 22 }}>
            <PrimaryButton label={isAdmin ? 'Add to master' : 'Submit for approval'} onPress={handleSubmit} />
          </View>
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={catSheet}
        title="Item category"
        options={V101_OPTIONS.lists.itemCat.map(c => ({ value: c.t, label: c.t }))}
        selected={cat}
        onSelect={setCat}
        onClose={() => setCatSheet(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  top: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 92 },
  mono: { fontFamily: FontFamily.mono, fontSize: 10.5, color: Colors.textMuted },
  title: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text, marginTop: 4 },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  priceLine: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.primary, marginTop: 5 },
  whyTxt: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.red, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 6 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10 },
  selectTxt: { fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
});
