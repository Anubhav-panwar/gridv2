import React, { useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { Colors, FontFamily, FontSize, Radius, Spacing } from '../theme';

// ─── Exact V101 SVG Icons (WhatsApp + brand vectors) ──────────────────────────

export function WhatsAppIcon({ size = 16, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1l-.9 1.1c-.2.2-.3.2-.6.1-1.6-.8-2.9-2-3.9-3.7-.1-.3 0-.4.1-.6l.6-.8c.1-.2.1-.4 0-.6l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1.1-1.1 2.7s1.2 3.2 1.3 3.4c.2.2 2.3 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.2 1.5.2 2.1.1.6-.1 1.8-.8 2.1-1.5.3-.7.3-1.3.2-1.5-.1-.1-.3-.2-.7-.3zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2z" />
    </Svg>
  );
}

// ─── Tags / Badges ────────────────────────────────────────────────────────────

export type TagTone = 'grn' | 'ter' | 'gld' | 'blue' | 'gry' | 'violet';

const TAG_MAP: Record<TagTone, { bg: string; fg: string; border: string }> = {
  grn: { bg: Colors.primarySoft, fg: Colors.primary, border: '#BFD6C9' },
  ter: { bg: Colors.terracottaSoft, fg: Colors.red, border: '#F1BFC7' },
  gld: { bg: Colors.goldSoft, fg: Colors.amber, border: '#E8D6A6' },
  blue: { bg: Colors.blueSoft, fg: Colors.blue, border: '#C5D8EF' },
  gry: { bg: Colors.creamWarm, fg: Colors.textMuted, border: Colors.borderWarm },
  violet: { bg: Colors.violetSoft, fg: Colors.violet, border: '#D4C0EE' },
};

export function toneForBand(band?: string): TagTone {
  if (!band) return 'gry';
  if (/high|urgent/i.test(band)) return 'ter';
  if (/medium|warn/i.test(band)) return 'gld';
  if (/low/i.test(band)) return 'blue';
  return 'gry';
}

export function toneForStage(st?: string): TagTone {
  if (!st) return 'gry';
  if (st === 'Won' || st === 'Approved' || st === 'Re-approved' || st === 'Present') return 'grn';
  if (st === 'Lost' || st === 'Rejected' || st === 'Blacklisted' || st === 'Overdue') return 'ter';
  if (st === 'On Hold' || st === 'Pending' || st === 'Appealed' || st === 'Site Survey') return 'gld';
  return 'blue';
}

export function TagPill({ label, tone = 'grn', style }: { label: string; tone?: TagTone; style?: StyleProp<ViewStyle> }) {
  const c = TAG_MAP[tone] || TAG_MAP.gry;
  return (
    <View style={[styles.tagPill, { backgroundColor: c.bg, borderColor: c.border }, style]}>
      <Text style={[styles.tagText, { color: c.fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// ─── Segmented Toggle ─────────────────────────────────────────────────────────

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  small,
  variant = 'primary',
}: {
  options: Array<{ key: T; label: string; badge?: string | number }>;
  value: T;
  onChange: (key: T) => void;
  small?: boolean;
  variant?: 'primary' | 'card';
}) {
  const isCard = variant === 'card';
  return (
    <View style={[styles.segTrack, isCard && styles.segTrackCard, small && styles.segTrackSm]}>
      {options.map(opt => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            style={[
              styles.segTab,
              active && (isCard ? styles.segTabActiveCard : styles.segTabActive),
              small && styles.segTabSm,
            ]}
            onPress={() => onChange(opt.key)}
          >
            <Text
              style={[
                styles.segLabel,
                active && (isCard ? styles.segLabelActiveCard : styles.segLabelActive),
                small && { fontSize: 11 },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
            >
              {opt.label}
              {opt.badge !== undefined ? `  ${opt.badge}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── Filter Chip & Search Input ───────────────────────────────────────────────

export function FilterChip({
  label,
  active,
  badge,
  icon,
  chevron,
  onPress,
}: {
  label: string;
  active?: boolean;
  badge?: number | string;
  icon?: React.ComponentProps<typeof Feather>['name'];
  chevron?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      {icon ? <Feather name={icon} size={12} color={active ? Colors.primary : Colors.textMuted} /> : null}
      <Text style={[styles.chipLabel, active && styles.chipLabelActive]} numberOfLines={1}>{label}</Text>
      {badge !== undefined && badge !== 0 ? (
        <View style={[styles.chipBadge, active && styles.chipBadgeActive]}>
          <Text style={styles.chipBadgeText}>{badge}</Text>
        </View>
      ) : null}
      {chevron ? <Feather name="chevron-down" size={12} color={active ? Colors.primary : Colors.textMuted} /> : null}
    </Pressable>
  );
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search…',
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.searchWrap, focused && styles.searchWrapFocused]}>
      <Feather name="search" size={14} color={focused ? Colors.primary : Colors.textMuted} />
      <TextInput
        style={styles.searchInput}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={Colors.textLight}
        returnKeyType="search"
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={8} accessibilityLabel="Clear search">
          <Feather name="x-circle" size={14} color={Colors.textLight} />
        </Pressable>
      )}
    </View>
  );
}

// ─── Cards & Key-Value Rows ───────────────────────────────────────────────────

export function V101Card({
  children,
  highlight,
  accentLeft,
  style,
}: {
  children: React.ReactNode;
  highlight?: boolean;
  accentLeft?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.card,
        highlight && styles.cardHighlight,
        accentLeft ? { borderLeftWidth: 3, borderLeftColor: accentLeft } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function FoldableCard({
  title,
  rightMeta,
  defaultCollapsed = false,
  children,
  highlight,
  accentLeft,
  style,
}: {
  title: string;
  rightMeta?: string;
  defaultCollapsed?: boolean;
  children: React.ReactNode;
  highlight?: boolean;
  accentLeft?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(!defaultCollapsed);
  return (
    <V101Card highlight={highlight} accentLeft={accentLeft} style={style}>
      <Pressable style={styles.foldHeader} onPress={() => setOpen(v => !v)}>
        <Text style={styles.cardTitle} numberOfLines={1}>{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {rightMeta ? <Text style={styles.foldMeta}>{rightMeta}</Text> : null}
          <Feather name={open ? 'chevron-down' : 'chevron-right'} size={16} color={Colors.textMuted} />
        </View>
      </Pressable>
      {open ? <View style={{ marginTop: 8 }}>{children}</View> : null}
    </V101Card>
  );
}

export function KvRow({
  label,
  value,
  valueColor,
  mono,
  last,
}: {
  label: string;
  value: string | number;
  valueColor?: string;
  mono?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.kvRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text
        style={[
          styles.kvValue,
          mono && { fontFamily: FontFamily.monoMedium },
          valueColor ? { color: valueColor } : null,
        ]}
        numberOfLines={3}
      >
        {String(value)}
      </Text>
    </View>
  );
}

export function KpiTile({
  value,
  label,
  sub,
  tone = 'default',
  active,
  onPress,
  style,
}: {
  value: string | number;
  label: string;
  sub?: string;
  tone?: 'default' | 'green' | 'red' | 'amber' | 'blue';
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const bgMap = {
    default: Colors.creamWarm,
    green: Colors.primarySoft,
    red: Colors.terracottaSoft,
    amber: Colors.goldSoft,
    blue: Colors.blueSoft,
  };
  const fgMap = {
    default: Colors.text,
    green: Colors.primary,
    red: Colors.red,
    amber: Colors.amber,
    blue: Colors.blue,
  };
  const content = (
    <View style={[styles.kpiTile, { backgroundColor: bgMap[tone] }, active && styles.kpiActive, style]}>
      <Text style={styles.kpiLabel} numberOfLines={1}>{label}</Text>
      <Text style={[styles.kpiValue, { color: fgMap[tone] }]} numberOfLines={1}>{String(value)}</Text>
      {sub ? <Text style={styles.kpiSub} numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
  if (onPress) {
    return <Pressable onPress={onPress} style={{ flex: 1 }}>{content}</Pressable>;
  }
  return content;
}

// ─── Typography & Breadcrumb ──────────────────────────────────────────────────

export function SerifDisplay({
  prefix,
  emphasis,
  suffix,
  emColor = Colors.primary,
  size = 22,
}: {
  prefix: string;
  emphasis?: string;
  suffix?: string;
  emColor?: string;
  size?: number;
}) {
  return (
    <Text style={[styles.serifTitle, { fontSize: size }]}>
      {prefix}
      {emphasis ? (
        <Text style={[styles.serifEmphasis, { color: emColor }]}>{emphasis}</Text>
      ) : null}
      {suffix || ''}
    </Text>
  );
}

export function SectionLabel({ children, right }: { children: React.ReactNode; right?: string }) {
  return (
    <View style={styles.secRow}>
      <Text style={styles.secTitle}>{children}</Text>
      {right ? <Text style={styles.secRight}>{right}</Text> : null}
    </View>
  );
}

export function BreadcrumbBar({ parts }: { parts: string[] }) {
  return (
    <View style={styles.crumbRow}>
      {parts.map((p, idx) => {
        const last = idx === parts.length - 1;
        return (
          <React.Fragment key={`${p}-${idx}`}>
            {idx > 0 && <Text style={styles.crumbSep}> › </Text>}
            <Text style={[styles.crumbText, last && styles.crumbBold]} numberOfLines={1}>{p}</Text>
          </React.Fragment>
        );
      })}
    </View>
  );
}

// ─── Action Buttons (Call / WhatsApp / Email / Visit) ─────────────────────────

export function openExternalPhone(phone?: string) {
  const num = (phone || '+919800000000').replace(/[^+\d]/g, '');
  void Linking.openURL(`tel:${num}`).catch(() => undefined);
}

export function openExternalWhatsApp(phone?: string, text?: string) {
  const digits = (phone || '').replace(/\D/g, '');
  const clean = digits.length === 10 ? `91${digits}` : digits;
  const msg = text ? `?text=${encodeURIComponent(text)}` : '';
  void Linking.openURL(`https://wa.me/${clean}${msg}`).catch(() => undefined);
}

export function openExternalEmail(email?: string, subject?: string) {
  if (!email) return;
  const q = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  void Linking.openURL(`mailto:${email}${q}`).catch(() => undefined);
}

export function CommunicationBar({
  phone,
  email,
  thirdLabel = 'Email',
  fourthLabel = 'Visit',
  fourthIcon = 'map-pin',
  onCall,
  onWhatsApp,
  onThird,
  onFourth,
}: {
  phone?: string;
  email?: string;
  thirdLabel?: string;
  fourthLabel?: string;
  fourthIcon?: React.ComponentProps<typeof Feather>['name'];
  onCall?: () => void;
  onWhatsApp?: () => void;
  onThird?: () => void;
  onFourth?: () => void;
}) {
  return (
    <View style={styles.commGrid}>
      <Pressable
        style={styles.commBtn}
        onPress={onCall || (() => openExternalPhone(phone))}
      >
        <Feather name="phone" size={16} color={Colors.text} />
        <Text style={styles.commBtnLabel}>Call</Text>
      </Pressable>

      <Pressable
        style={[styles.commBtn, styles.commBtnWa]}
        onPress={onWhatsApp || (() => openExternalWhatsApp(phone))}
      >
        <WhatsAppIcon size={16} color="#FFFFFF" />
        <Text style={[styles.commBtnLabel, { color: '#FFFFFF' }]}>WhatsApp</Text>
      </Pressable>

      <Pressable
        style={styles.commBtn}
        onPress={onThird || (() => openExternalEmail(email))}
      >
        <Feather name="mail" size={16} color={Colors.text} />
        <Text style={styles.commBtnLabel} numberOfLines={1}>{thirdLabel}</Text>
      </Pressable>

      {onFourth ? (
        <Pressable style={styles.commBtn} onPress={onFourth}>
          <Feather name={fourthIcon} size={16} color={Colors.text} />
          <Text style={styles.commBtnLabel} numberOfLines={1}>{fourthLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ─── Primary / Outline Buttons & Floating + ───────────────────────────────────

export function PrimaryButton({
  label,
  icon,
  variant = 'primary',
  small,
  disabled,
  onPress,
  style,
}: {
  label: string;
  icon?: React.ComponentProps<typeof Feather>['name'];
  variant?: 'primary' | 'outline' | 'danger' | 'ghost';
  small?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const isOutline = variant === 'outline';
  const isDanger = variant === 'danger';
  const isGhost = variant === 'ghost';

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btnBase,
        small && styles.btnSm,
        isOutline && styles.btnOutline,
        isDanger && styles.btnDanger,
        isGhost && styles.btnGhost,
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {icon ? (
        <Feather
          name={icon}
          size={small ? 13 : 15}
          color={isOutline || isGhost ? Colors.primary : '#FFFFFF'}
        />
      ) : null}
      <Text
        style={[
          styles.btnText,
          small && { fontSize: 12 },
          (isOutline || isGhost) && { color: Colors.primary },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function FloatingFab({
  label,
  onPress,
}: {
  label?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.fab,
        label ? styles.fabPill : styles.fabRound,
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
      onPress={onPress}
    >
      <Feather name="plus" size={20} color="#FFFFFF" />
      {label ? <Text style={styles.fabLabel}>{label}</Text> : null}
    </Pressable>
  );
}

export function AvatarCircle({
  name,
  color = Colors.primary,
  size = 30,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  const initials = (name || 'GR')
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontFamily: FontFamily.bold, fontSize: Math.max(9, Math.round(size * 0.36)) }}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tagPill: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  tagText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  segTrack: {
    flexDirection: 'row',
    backgroundColor: Colors.creamWarm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    padding: 3,
    gap: 2,
  },
  segTrackCard: {
    borderWidth: 0,
    backgroundColor: '#F1EFE8',
  },
  segTrackSm: {
    borderRadius: Radius.sm,
    padding: 2,
  },
  segTab: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segTabSm: {
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  segTabActive: {
    backgroundColor: Colors.primary,
  },
  segTabActiveCard: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  segLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    color: Colors.textMuted,
  },
  segLabelActive: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
  },
  segLabelActiveCard: {
    color: Colors.text,
    fontFamily: FontFamily.bold,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  chipActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  chipLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: Colors.text,
  },
  chipLabelActive: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
  },
  chipBadge: {
    backgroundColor: Colors.terracottaSoft,
    borderRadius: 99,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  chipBadgeActive: {
    backgroundColor: Colors.terracottaSoft,
  },
  chipBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    color: Colors.terracotta,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  searchWrapFocused: {
    borderColor: Colors.primary,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.text,
    padding: 0,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    marginBottom: 10,
  },
  cardHighlight: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  foldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: 13.5,
    color: Colors.text,
  },
  foldMeta: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: Colors.textMuted,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    gap: 12,
  },
  kvLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    flexShrink: 0,
  },
  kvValue: {
    fontFamily: FontFamily.semibold,
    fontSize: 12.5,
    color: Colors.text,
    textAlign: 'right',
    flex: 1,
  },
  kpiTile: {
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 10,
    gap: 2,
  },
  kpiActive: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  kpiLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.45,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  kpiValue: {
    fontFamily: FontFamily.extraBold,
    fontSize: 19,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  kpiSub: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: Colors.textMuted,
  },
  serifTitle: {
    fontFamily: FontFamily.extraBold,
    letterSpacing: -0.3,
    color: Colors.text,
    lineHeight: 26,
  },
  serifEmphasis: {
    fontFamily: FontFamily.extraBold,
    fontStyle: 'normal',
  },
  crumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'nowrap',
  },
  crumbSep: {
    color: Colors.textLight,
    fontSize: 11,
  },
  crumbText: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  crumbBold: {
    fontFamily: FontFamily.semibold,
    color: Colors.text,
  },
  secRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  secTitle: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  secRight: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    color: Colors.primary,
  },
  commGrid: {
    flexDirection: 'row',
    gap: 6,
    marginVertical: 8,
  },
  commBtn: {
    flex: 1,
    backgroundColor: Colors.cream,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  commBtnWa: {
    backgroundColor: '#25D366',
    borderColor: '#25D366',
  },
  commBtnLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    color: Colors.text,
  },
  btnBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  btnSm: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  btnOutline: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: Colors.primary,
  },
  btnDanger: {
    backgroundColor: Colors.red,
  },
  btnGhost: {
    backgroundColor: 'transparent',
  },
  btnText: {
    fontFamily: FontFamily.semibold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  fabRound: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  fabPill: {
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 16,
  },
  fabLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 13,
    color: '#FFFFFF',
  },
});
