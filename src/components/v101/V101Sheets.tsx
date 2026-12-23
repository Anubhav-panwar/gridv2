import React, { useMemo, useState } from 'react';
import {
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
import { PrimaryButton, SearchBar } from './V101UI';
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
  onSelect,
  onConfirmMulti,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: SheetOption[];
  selected: string | string[];
  multi?: boolean;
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

  const showSearch = options.length > 8;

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
              <SearchBar value={query} onChangeText={setQuery} placeholder={`Search ${options.length} options…`} />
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
