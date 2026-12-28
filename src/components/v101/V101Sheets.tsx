import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../theme';
import { PrimaryButton, SearchBar, TagPill } from './V101UI';
import { V101_PEOPLE } from '../../v101/store';
import type { ReminderRecord } from '../../v101/types';

// ─── Searchable / Grouped / Multi-Select Bottom Sheet Picker ──────────────────

export interface SheetOption {
  value: string;
  label: string;
  group?: string;
  sub?: string;
}

export function PickerSheet({
  visible,
  title,
  options,
  selected,
  multi = false,
  searchPlaceholder,
  onSelect,
  onConfirmMulti,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: SheetOption[];
  selected: string | string[];
  multi?: boolean;
  searchPlaceholder?: string;
  onSelect?: (val: string) => void;
  onConfirmMulti?: (vals: string[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>(Array.isArray(selected) ? selected : []);

  React.useEffect(() => {
    if (visible) {
      setQuery('');
      setPicked(Array.isArray(selected) ? selected : selected ? [selected] : []);
    }
  }, [visible, selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(o => `${o.label} ${o.group || ''} ${o.sub || ''}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const showSearch = options.length > 5;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetOuter}
        pointerEvents="box-none"
      >
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          {showSearch ? (
            <View style={{ marginBottom: 10 }}>
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder || `Search ${options.length} options…`}
              />
              {query.trim().length > 0 ? (
                <Text style={{ fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted, marginTop: 4 }}>
                  {`Showing ${filtered.length} of ${options.length}`}
                </Text>
              ) : null}
            </View>
          ) : null}

          <FlatList
            data={filtered.slice(0, 200)}
            keyExtractor={(item, i) => `${item.value}-${i}`}
            style={{ maxHeight: 380 }}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item, index }) => {
              const prevGroup = index > 0 ? filtered[index - 1]?.group : undefined;
              const showGroup = item.group && item.group !== prevGroup;
              const isOn = multi ? picked.includes(item.value) : selected === item.value;
              return (
                <>
                  {showGroup ? <Text style={styles.groupHdr}>{item.group}</Text> : null}
                  <Pressable
                    style={[styles.optRow, isOn && styles.optRowOn]}
                    onPress={() => {
                      if (multi) {
                        setPicked(cur => (cur.includes(item.value) ? cur.filter(x => x !== item.value) : [...cur, item.value]));
                      } else {
                        onSelect?.(item.value);
                        onClose();
                      }
                    }}
                  >
                    {multi ? (
                      <View style={[styles.checkBox, isOn && styles.checkBoxOn]}>
                        {isOn ? <Feather name="check" size={12} color="#FFF" /> : null}
                      </View>
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optLabel, isOn && styles.optLabelOn]}>{item.label}</Text>
                      {item.sub ? <Text style={styles.optSub}>{item.sub}</Text> : null}
                    </View>
                    {!multi && isOn ? <Feather name="check" size={16} color={Colors.primary} /> : null}
                  </Pressable>
                </>
              );
            }}
            ListEmptyComponent={<Text style={styles.emptyText}>No matching options</Text>}
          />

          {multi ? (
            <View style={styles.sheetFoot}>
              <PrimaryButton label={`Done (${picked.length})`} onPress={() => { onConfirmMulti?.(picked); onClose(); }} />
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── V101 Reminder Composer Sheet ─────────────────────────────────────────────

export function ReminderComposerSheet({
  visible,
  subjectLabel,
  defaultTo,
  defaultMsg,
  people,
  onSend,
  onClose,
}: {
  visible: boolean;
  subjectLabel: string;
  defaultTo: string[];
  defaultMsg: string;
  people?: string[];
  onSend: (rem: ReminderRecord) => void;
  onClose: () => void;
}) {
  const peopleList = useMemo(
    () => (people && people.length ? people : V101_PEOPLE.slice(0, 8).map(p => p.n)),
    [people],
  );
  const [to, setTo] = useState<string[]>(defaultTo);
  const [channels, setChannels] = useState<Array<'App' | 'Email' | 'WhatsApp'>>(['App', 'WhatsApp']);
  const [msg, setMsg] = useState(defaultMsg);
  const [when, setWhen] = useState<'now' | 'sched' | 'daily'>('now');

  React.useEffect(() => {
    if (visible) {
      setTo(defaultTo.length ? defaultTo : peopleList.slice(0, 1));
      setMsg(defaultMsg);
      setChannels(['App', 'WhatsApp']);
      setWhen('now');
    }
  }, [visible, defaultMsg, defaultTo, peopleList]);

  const toggleCh = (c: 'App' | 'Email' | 'WhatsApp') => {
    setChannels(cur => (cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c]));
  };
  const togglePerson = (n: string) => {
    setTo(cur => (cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n]));
  };

  const valid = to.length > 0 && channels.length > 0 && msg.trim().length > 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetOuter}
        pointerEvents="box-none"
      >
        <ScrollView style={styles.sheet} keyboardShouldPersistTaps="handled">
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Feather name="bell" size={18} color={Colors.primary} />
              <Text style={styles.sheetTitle}>Send a reminder</Text>
            </View>
            <Pressable onPress={onClose}><Feather name="x" size={20} color={Colors.textMuted} /></Pressable>
          </View>
          <Text style={styles.sub}>{subjectLabel}</Text>

          <Text style={styles.fieldLbl}>To</Text>
          <View style={styles.wrapRow}>
            {peopleList.map(name => {
              const on = to.includes(name);
              return (
                <Pressable key={name} style={[styles.pillToggle, on && styles.pillToggleOn]} onPress={() => togglePerson(name)}>
                  <Text style={[styles.pillText, on && styles.pillTextOn]}>{name.split(' ')[0]}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLbl}>Send on</Text>
          <View style={styles.wrapRow}>
            {(['App', 'Email', 'WhatsApp'] as const).map(c => {
              const on = channels.includes(c);
              return (
                <Pressable key={c} style={[styles.pillToggle, on && styles.pillToggleOn]} onPress={() => toggleCh(c)}>
                  <Text style={[styles.pillText, on && styles.pillTextOn]}>{c}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLbl}>When</Text>
          <View style={styles.wrapRow}>
            {[
              ['now', 'Send now'],
              ['sched', 'Schedule tomorrow 10 AM'],
              ['daily', 'Every day until due'],
            ].map(([k, lbl]) => {
              const on = when === k;
              return (
                <Pressable key={k} style={[styles.pillToggle, on && styles.pillToggleOn]} onPress={() => setWhen(k as typeof when)}>
                  <Text style={[styles.pillText, on && styles.pillTextOn]}>{lbl}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLbl}>Message</Text>
          <TextInput
            style={styles.textArea}
            multiline
            numberOfLines={3}
            value={msg}
            onChangeText={setMsg}
            placeholder="Write a clear reminder message…"
          />

          <View style={styles.previewBox}>
            <Text style={styles.previewText}>
              {valid
                ? `${to.join(', ')} will receive this on ${channels.join(', ')} (${when === 'now' ? 'immediately' : when === 'sched' ? 'tomorrow at 10:00 am' : 'daily at 10:00 am'}).`
                : 'Select at least one person, channel, and message.'}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 20 }}>
            <PrimaryButton label="Cancel" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <PrimaryButton
              label={when === 'now' ? 'Send reminder' : 'Schedule'}
              disabled={!valid}
              onPress={() => {
                onSend({
                  by: 'Current User',
                  to,
                  ch: channels,
                  msg: msg.trim(),
                  when,
                  at: when === 'now' ? 'Just now' : when === 'sched' ? '04 Dec, 10:00 am' : 'Daily 10:00 am',
                  st: when === 'now' ? 'Sent' : when === 'sched' ? 'Scheduled' : 'Repeating daily',
                });
                onClose();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20, 32, 27, 0.45)',
  },
  sheetOuter: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '85%',
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderStrong,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sheetTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 17,
    color: Colors.text,
  },
  sub: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 10,
  },
  groupHdr: {
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: Colors.textMuted,
    marginTop: 12,
    marginBottom: 4,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    gap: 10,
  },
  optRowOn: {
    backgroundColor: Colors.primarySoft,
  },
  optLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 14,
    color: Colors.text,
  },
  optLabelOn: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  optSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  emptyText: {
    textAlign: 'center',
    padding: 20,
    color: Colors.textMuted,
    fontFamily: FontFamily.regular,
  },
  sheetFoot: {
    marginTop: 12,
  },
  fieldLbl: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: Colors.textMuted,
    marginTop: 12,
    marginBottom: 6,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pillToggle: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cream,
  },
  pillToggleOn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pillText: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    color: Colors.text,
  },
  pillTextOn: {
    color: '#FFFFFF',
  },
  textArea: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 10,
    fontFamily: FontFamily.regular,
    fontSize: 13.5,
    color: Colors.text,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  previewBox: {
    marginTop: 10,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radius.md,
    padding: 10,
  },
  previewText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: Colors.primary,
  },
});

// ─── Vendors Filters & Actions Bottom Sheet ──────────────────────────────────

export interface VendorFilterCategory {
  value: string;
  label: string;
}

export function VendorFiltersSheet({
  visible,
  categories,
  allCategoryValue,
  selectedCategory,
  onSelectCategory,
  allStatusValue,
  selectedStatus,
  onSelectStatus,
  onlyMulti,
  onToggleOnlyMulti,
  multiQuotesCount,
  resultCount,
  resultNoun,
  onImportExcel,
  onDownloadCsv,
  onReset,
  onClose,
}: {
  visible: boolean;
  categories: VendorFilterCategory[];
  allCategoryValue: string;
  selectedCategory: string;
  onSelectCategory: (val: string) => void;
  allStatusValue: string;
  selectedStatus: string;
  onSelectStatus: (val: string) => void;
  onlyMulti: boolean;
  onToggleOnlyMulti: () => void;
  multiQuotesCount: number;
  resultCount: number;
  resultNoun: 'quotation' | 'vendor';
  onImportExcel: () => void;
  onDownloadCsv: () => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [catsExpanded, setCatsExpanded] = useState(false);
  const [catSearchOpen, setCatSearchOpen] = useState(false);
  const [catQuery, setCatQuery] = useState('');

  React.useEffect(() => {
    if (!visible) {
      setCatSearchOpen(false);
      setCatQuery('');
    }
  }, [visible]);

  const activeCategoryLabel =
    selectedCategory === allCategoryValue
      ? 'All categories (BOQ heads)'
      : categories.find(c => c.value === selectedCategory)?.label || selectedCategory;

  const visibleChips = catsExpanded ? categories : categories.slice(0, 8);
  const hiddenCount = Math.max(0, categories.length - 8);
  const searchedCats = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    return q ? categories.filter(c => c.label.toLowerCase().includes(q)) : categories;
  }, [categories, catQuery]);

  const statusOptions = [
    { value: allStatusValue, label: 'All statuses' },
    { value: 'Active', label: 'Active' },
    { value: 'On Hold', label: 'On Hold' },
    { value: 'Blacklisted', label: 'Blacklisted' },
  ];

  const countLabel = `${resultCount} ${resultCount === 1 ? resultNoun : `${resultNoun}s`}`;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetOuter}
        pointerEvents="box-none"
      >
        <View style={[styles.sheet, { maxHeight: '86%' }]}>
          <View style={styles.grabber} />
          <View style={[styles.sheetHeader, { marginBottom: 6 }]}>
            <Text style={vendorSheetStyles.title}>
              {catSearchOpen ? 'Category (BOQ head)' : 'Filters & actions'}
            </Text>
            <Pressable
              onPress={() => (catSearchOpen ? setCatSearchOpen(false) : onClose())}
              hitSlop={10}
            >
              <Feather name={catSearchOpen ? 'chevron-left' : 'x'} size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          {catSearchOpen ? (
            <>
              <View style={{ marginBottom: 8 }}>
                <SearchBar
                  value={catQuery}
                  onChangeText={setCatQuery}
                  placeholder={`Search ${categories.length} BOQ categories…`}
                />
              </View>
              <FlatList
                data={[{ value: allCategoryValue, label: 'All categories (BOQ heads)' }, ...searchedCats]}
                keyExtractor={item => item.value}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => {
                  const active = item.value === selectedCategory;
                  return (
                    <Pressable
                      style={[styles.optRow, active && styles.optRowOn]}
                      onPress={() => {
                        onSelectCategory(item.value);
                        setCatSearchOpen(false);
                        setCatQuery('');
                      }}
                    >
                      <Text style={[styles.optLabel, active && styles.optLabelOn, { flex: 1 }]}>
                        {item.label}
                      </Text>
                      {active ? <Feather name="check" size={16} color={Colors.primary} /> : null}
                    </Pressable>
                  );
                }}
              />
            </>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={vendorSheetStyles.secLbl}>Category (BOQ head)</Text>
              <Pressable
                style={[
                  vendorSheetStyles.dropdownBox,
                  selectedCategory !== allCategoryValue && vendorSheetStyles.dropdownBoxActive,
                ]}
                onPress={() => setCatSearchOpen(true)}
              >
                <Text style={vendorSheetStyles.dropdownVal} numberOfLines={1}>
                  {activeCategoryLabel}
                </Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <View style={vendorSheetStyles.chipsWrap}>
                {visibleChips.map(cat => {
                  const active = cat.value === selectedCategory;
                  return (
                    <Pressable
                      key={cat.value}
                      style={[vendorSheetStyles.pillChip, active && vendorSheetStyles.pillChipOn]}
                      onPress={() =>
                        onSelectCategory(active ? allCategoryValue : cat.value)
                      }
                    >
                      <Text
                        style={[vendorSheetStyles.pillChipText, active && vendorSheetStyles.pillChipTextOn]}
                        numberOfLines={1}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {hiddenCount > 0 && !catsExpanded ? (
                  <Pressable
                    style={vendorSheetStyles.pillChip}
                    onPress={() => setCatsExpanded(true)}
                  >
                    <Text style={vendorSheetStyles.pillChipText}>+{hiddenCount}</Text>
                  </Pressable>
                ) : catsExpanded && categories.length > 8 ? (
                  <Pressable
                    style={vendorSheetStyles.pillChip}
                    onPress={() => setCatsExpanded(false)}
                  >
                    <Text style={vendorSheetStyles.pillChipText}>Show less</Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={vendorSheetStyles.secLbl}>Status</Text>
              <View style={vendorSheetStyles.chipsWrap}>
                {statusOptions.map(st => {
                  const active = selectedStatus === st.value;
                  return (
                    <Pressable
                      key={st.value}
                      style={[vendorSheetStyles.pillChip, active && vendorSheetStyles.pillChipOn]}
                      onPress={() => onSelectStatus(st.value)}
                    >
                      <Text
                        style={[vendorSheetStyles.pillChipText, active && vendorSheetStyles.pillChipTextOn]}
                      >
                        {st.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable style={vendorSheetStyles.multiRow} onPress={onToggleOnlyMulti}>
                <View style={[styles.checkBox, onlyMulti && styles.checkBoxOn]}>
                  {onlyMulti ? <Feather name="check" size={12} color="#FFFFFF" /> : null}
                </View>
                <Text style={vendorSheetStyles.multiLabel}>Items with 2+ quotes</Text>
                <Text style={vendorSheetStyles.multiCount}>{multiQuotesCount}</Text>
              </Pressable>

              <View style={vendorSheetStyles.actionCardsRow}>
                <Pressable style={vendorSheetStyles.actionCard} onPress={onImportExcel}>
                  <Text style={vendorSheetStyles.actionCardText}>Import vendor list{'\n'}(Excel)</Text>
                </Pressable>
                <Pressable style={vendorSheetStyles.actionCard} onPress={onDownloadCsv}>
                  <Text style={vendorSheetStyles.actionCardText}>Download CSV</Text>
                </Pressable>
              </View>

              <View style={vendorSheetStyles.footerBtnRow}>
                <Pressable style={vendorSheetStyles.resetBtn} onPress={onReset}>
                  <Text style={vendorSheetStyles.resetBtnText}>Reset</Text>
                </Pressable>
                <Pressable style={vendorSheetStyles.applyBtn} onPress={onClose}>
                  <Text style={vendorSheetStyles.applyBtnText}>Show {countLabel}</Text>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const vendorSheetStyles = StyleSheet.create({
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 18,
    color: Colors.text,
  },
  secLbl: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 10,
    marginBottom: 6,
  },
  dropdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.4,
    borderColor: Colors.primary,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 8,
  },
  dropdownBoxActive: {
    backgroundColor: Colors.primarySoft,
  },
  dropdownVal: {
    flex: 1,
    fontFamily: FontFamily.semibold,
    fontSize: 13.5,
    color: Colors.text,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 8,
  },
  pillChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  pillChipOn: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
    borderWidth: 1.4,
  },
  pillChipText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: Colors.text,
  },
  pillChipTextOn: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  multiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  multiLabel: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 13.5,
    color: Colors.text,
  },
  multiCount: {
    fontFamily: FontFamily.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  actionCardsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  actionCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  actionCardText: {
    fontFamily: FontFamily.semibold,
    fontSize: 12.5,
    color: Colors.text,
    textAlign: 'center',
    lineHeight: 16,
  },
  footerBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  resetBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  resetBtnText: {
    fontFamily: FontFamily.semibold,
    fontSize: 13.5,
    color: Colors.text,
  },
  applyBtn: {
    flex: 1,
    borderRadius: 13,
    backgroundColor: Colors.primaryDark,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  applyBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 13.5,
    color: '#FFFFFF',
    textAlign: 'center',
  },
});

// ─── Category Picker Sheet with Item & Sub-category Counts (Phone 6) ──────────

export interface VendorCategoryPickerOption {
  value: string;
  label: string;
  itemCount?: number;
  subCategoryCount?: number;
}

export function VendorCategoryPickerSheet({
  visible,
  title = 'Category',
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title?: string;
  options: VendorCategoryPickerOption[];
  selected: string;
  onSelect: (val: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  React.useEffect(() => {
    if (visible) {
      setQuery('');
      setShowAll(false);
    }
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(o => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const visibleList = query.trim() || showAll ? filtered : filtered.slice(0, 10);
  const moreCount = Math.max(0, filtered.length - 10);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetOuter}
        pointerEvents="box-none"
      >
        <View style={[styles.sheet, { maxHeight: '85%' }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>
          <View style={{ marginBottom: 10 }}>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Search category…" />
          </View>
          <FlatList
            data={visibleList}
            keyExtractor={item => item.value}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const active = item.value === selected;
              const hasStats = item.itemCount != null;
              const statsText = hasStats
                ? `${item.itemCount} items${item.subCategoryCount != null ? ` · ${item.subCategoryCount} sub-categories` : ''}`
                : undefined;
              return (
                <Pressable
                  style={[styles.optRow, active && styles.optRowOn, { justifyContent: 'space-between' }]}
                  onPress={() => {
                    onSelect(item.value);
                    onClose();
                  }}
                >
                  <Text style={[styles.optLabel, active && styles.optLabelOn, { flex: 1 }]}>
                    {item.label}
                  </Text>
                  {statsText ? (
                    <Text style={[styles.optSub, active && { color: Colors.primary, fontFamily: FontFamily.semibold }]}>
                      {statsText}
                    </Text>
                  ) : active ? (
                    <Feather name="check" size={16} color={Colors.primary} />
                  ) : null}
                </Pressable>
              );
            }}
            ListFooterComponent={
              !query.trim() && !showAll && moreCount > 0 ? (
                <Pressable onPress={() => setShowAll(true)} style={{ paddingVertical: 12, paddingHorizontal: 10 }}>
                  <Text style={{ fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.textMuted }}>
                    … {moreCount} more categor{moreCount === 1 ? 'y' : 'ies'}
                  </Text>
                </Pressable>
              ) : undefined
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Grouped Item Picker Sheet (Phone 8) ──────────────────────────────────────

export interface GroupedItemOption {
  value: string;
  label: string;
  group: string;
  isNewRequest?: boolean;
  badgeText?: string;
  badgeTone?: 'gld' | 'grn' | 'gry';
  quoteCount?: number;
  subText?: string;
}

type FlatPickerRow =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'item'; key: string; item: GroupedItemOption };

export function GroupedItemPickerSheet({
  visible,
  title = 'Item / service',
  items,
  selected,
  onSelect,
  onCreateNewItem,
  onClose,
}: {
  visible: boolean;
  title?: string;
  items: GroupedItemOption[];
  selected: string;
  onSelect: (val: string) => void;
  onCreateNewItem?: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');

  React.useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? items.filter(it => `${it.label} ${it.group} ${it.subText || ''}`.toLowerCase().includes(q))
      : items;

    const newReqs = filtered.filter(i => i.isNewRequest);
    const catalog = filtered.filter(i => !i.isNewRequest);

    const out: FlatPickerRow[] = [];
    if (newReqs.length > 0) {
      out.push({ kind: 'header', key: 'hdr-new-items', title: 'NEW ITEMS' });
      for (const it of newReqs.slice(0, 30)) {
        out.push({ kind: 'item', key: `req-${it.value}`, item: it });
      }
    }

    const byGroup = new Map<string, GroupedItemOption[]>();
    for (const it of catalog.slice(0, 220)) {
      const grp = it.group || 'OTHER ITEMS';
      const arr = byGroup.get(grp) || [];
      arr.push(it);
      byGroup.set(grp, arr);
    }
    for (const [grp, grpItems] of byGroup.entries()) {
      out.push({ kind: 'header', key: `hdr-${grp}`, title: grp });
      for (const it of grpItems) {
        out.push({ kind: 'item', key: `itm-${it.value}`, item: it });
      }
    }
    return out;
  }, [items, query]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetOuter}
        pointerEvents="box-none"
      >
        <View style={[styles.sheet, { maxHeight: '88%' }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>
          <View style={{ marginBottom: 8 }}>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Search item…" />
          </View>
          <FlatList
            data={rows}
            keyExtractor={r => r.key}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item: row }) => {
              if (row.kind === 'header') {
                return <Text style={groupedStyles.groupHdr}>{row.title}</Text>;
              }
              const it = row.item;
              const active = it.value === selected;
              return (
                <Pressable
                  style={[styles.optRow, active && styles.optRowOn]}
                  onPress={() => {
                    onSelect(it.value);
                    onClose();
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optLabel, active && styles.optLabelOn]} numberOfLines={2}>
                      {it.label}
                    </Text>
                    {it.subText ? <Text style={styles.optSub}>{it.subText}</Text> : null}
                  </View>
                  {it.badgeText ? (
                    <TagPill label={it.badgeText} tone={it.badgeTone || 'gld'} />
                  ) : it.quoteCount && it.quoteCount > 0 ? (
                    <Text style={styles.optSub}>{it.quoteCount} quotes</Text>
                  ) : active ? (
                    <Feather name="check" size={16} color={Colors.primary} />
                  ) : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={<Text style={styles.emptyText}>No matching items found.</Text>}
          />
          {onCreateNewItem ? (
            <Pressable
              style={groupedStyles.createRow}
              onPress={() => {
                onClose();
                onCreateNewItem();
              }}
            >
              <Feather name="plus-circle" size={15} color={Colors.primary} />
              <Text style={groupedStyles.createTxt}>Not in list? Create new item</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const groupedStyles = StyleSheet.create({
  groupHdr: {
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: Colors.primary,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 8,
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    paddingTop: 12,
    marginTop: 6,
  },
  createTxt: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: Colors.primary,
  },
});

// ─── Scan Quotation Confirmation Modal (Phone 9) ──────────────────────────────

export function ScanQuotationModal({
  visible,
  vendorName,
  itemName,
  initialPrice,
  initialValidTill,
  onPickCameraOrFile,
  attachedName,
  onConfirmValues,
  onClose,
}: {
  visible: boolean;
  vendorName: string;
  itemName: string;
  initialPrice?: string;
  initialValidTill?: string;
  onPickCameraOrFile?: () => Promise<void> | void;
  attachedName?: string | null;
  onConfirmValues: (vals: { price: string; validTill: string }) => void;
  onClose: () => void;
}) {
  const [scanPrice, setScanPrice] = useState(initialPrice || '');
  const [scanValidTill, setScanValidTill] = useState(initialValidTill || '');
  const [flashOn, setFlashOn] = useState(false);

  React.useEffect(() => {
    if (visible) {
      setScanPrice(initialPrice || '');
      setScanValidTill(initialValidTill || '');
    }
  }, [visible, initialPrice, initialValidTill]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={scanStyles.root}>
        <View style={scanStyles.header}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={scanStyles.headerLink}>Cancel</Text>
          </Pressable>
          <Text style={scanStyles.headerTitle}>Scan quotation</Text>
          <Pressable onPress={() => setFlashOn(v => !v)} hitSlop={8}>
            <Text style={scanStyles.headerLink}>{flashOn ? 'Flash on' : 'Flash'}</Text>
          </Pressable>
        </View>

        <Pressable
          style={scanStyles.cameraViewport}
          onPress={() => {
            if (onPickCameraOrFile) void onPickCameraOrFile();
          }}
        >
          <View style={scanStyles.reticle}>
            <Feather name="camera" size={26} color={Colors.gold} />
            <Text style={scanStyles.reticleSub}>
              {attachedName ? `Captured: ${attachedName}` : 'Tap to capture quotation photo'}
            </Text>
          </View>
          <Text style={scanStyles.captureHint}>Align the quotation · confirm values below</Text>
        </Pressable>

        <View style={scanStyles.readCard}>
          <View style={scanStyles.readHeader}>
            <Text style={scanStyles.readTitle}>Read from the page</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </View>

          <View style={scanStyles.kvRow}>
            <Text style={scanStyles.kvLbl}>Vendor</Text>
            <Text style={scanStyles.kvVal} numberOfLines={2}>{vendorName || 'Select vendor'}</Text>
          </View>
          <View style={scanStyles.kvRow}>
            <Text style={scanStyles.kvLbl}>Item</Text>
            <Text style={scanStyles.kvVal} numberOfLines={2}>{itemName || 'Select item'}</Text>
          </View>
          <View style={scanStyles.kvRow}>
            <Text style={scanStyles.kvLbl}>Price (₹)</Text>
            <TextInput
              style={scanStyles.inlineInput}
              keyboardType="decimal-pad"
              value={scanPrice}
              onChangeText={setScanPrice}
              placeholder="3180.00"
            />
          </View>
          <View style={[scanStyles.kvRow, { borderBottomWidth: 0 }]}>
            <Text style={scanStyles.kvLbl}>Valid till</Text>
            <TextInput
              style={scanStyles.inlineInput}
              value={scanValidTill}
              onChangeText={setScanValidTill}
              placeholder="2026-12-31"
            />
          </View>
          <Text style={scanStyles.noteLine}>You confirm before anything is saved.</Text>
        </View>

        <View style={scanStyles.footerRow}>
          <Pressable
            style={scanStyles.retakeBtn}
            onPress={() => {
              if (onPickCameraOrFile) {
                void onPickCameraOrFile();
              } else {
                Alert.alert('Retake', 'Ready to capture quotation again.');
              }
            }}
          >
            <Text style={scanStyles.retakeTxt}>Retake</Text>
          </Pressable>
          <Pressable
            style={scanStyles.useBtn}
            onPress={() => {
              onConfirmValues({ price: scanPrice, validTill: scanValidTill });
              onClose();
            }}
          >
            <Text style={scanStyles.useTxt}>Use these values</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const scanStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF', paddingTop: 14 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerLink: { fontFamily: FontFamily.semibold, fontSize: 13.5, color: Colors.primary },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: 16.5, color: Colors.text },
  cameraViewport: {
    marginHorizontal: 16,
    borderRadius: Radius.lg,
    backgroundColor: '#1E2320',
    padding: 16,
    height: 220,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reticle: {
    flex: 1,
    width: '100%',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.gold,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  reticleSub: { fontFamily: FontFamily.medium, fontSize: 12, color: '#D1DAD5' },
  captureHint: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: '#FFFFFF' },
  readCard: {
    margin: 16,
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    padding: 14,
  },
  readHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  readTitle: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  kvLbl: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted, minWidth: 72 },
  kvVal: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text, flex: 1, textAlign: 'right' },
  inlineInput: {
    flex: 1,
    textAlign: 'right',
    fontFamily: FontFamily.monoMedium,
    fontSize: 13,
    color: Colors.text,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  noteLine: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 8 },
  footerRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 'auto', paddingBottom: 24 },
  retakeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
  },
  retakeTxt: { fontFamily: FontFamily.semibold, fontSize: 13.5, color: Colors.text },
  useBtn: {
    flex: 1.3,
    backgroundColor: Colors.primaryDark,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
  },
  useTxt: { fontFamily: FontFamily.bold, fontSize: 13.5, color: '#FFFFFF' },
});
