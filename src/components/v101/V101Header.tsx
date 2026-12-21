import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontFamily, V101Images } from '../theme';
import { AvatarCircle } from './V101UI';
import { useAuthStore } from '../../auth/store';
import { hasModuleAccess } from '../../auth/roles';
import { usePreviewStore } from '../../mocks/preview-store';
import { personForRole, useV101Store } from '../../v101/store';
import { useNotifications } from '../../hooks/useNotifications';

export function V101Header({
  title,
  showBack = false,
  onBack,
  showSearch = false,
  showFilter = false,
  onFilter,
  filterActive = false,
  showBell = true,
  showAvatar,
  rightText,
  onRightText,
  showMore = false,
  onMore,
}: {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  showSearch?: boolean;
  showFilter?: boolean;
  onFilter?: () => void;
  filterActive?: boolean;
  showBell?: boolean;
  showAvatar?: boolean;
  rightText?: string;
  onRightText?: () => void;
  showMore?: boolean;
  onMore?: () => void;
}) {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const isPreview = usePreviewStore(s => s.isPreview);
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key;
  const person = personForRole(roleKey);
  const { leaves, anns, tasks, leads, readNotifs } = useV101Store();
  const canReadNotifications = hasModuleAccess(permissions, roleKey || 'MEMBER', 'notifications');
  const realNotifications = useNotifications(showBell && !isPreview && canReadNotifications);

  const previewUnreadCount = readNotifs.__all
    ? 0
    : leaves.filter(l => l.who === person.n && (l.st === 'Approved' || l.st === 'Rejected' || l.st === 'Re-approved')).length +
      tasks.reduce((sum, t) => sum + (t.rm || []).filter(r => r.to.includes(person.n)).length, 0) +
      leads.reduce((sum, l) => sum + (l.rm || []).filter(r => r.to.includes(person.n)).length, 0) +
      anns.filter(
        a =>
          a.st === 'Sent' &&
          (a.aud.mode === 'all' || (a.aud.mode === 'roles' && a.aud.v.includes(person.r))),
      ).length;
  const unreadCount = isPreview ? previewUnreadCount : (realNotifications.data?.filter(n => !n.readAt).length ?? 0);

  const displayAvatar = showAvatar ?? (!rightText && !showMore && !showFilter);
  const mark = path === '/leads' || path === '/vendors' || path === '/proposal';
  const showLogo = !showBack || ['/people','/dashboard','/announcements','/leaves','/timings','/inventory','/inventory/deliveries','/inventory/request','/inventory/pod','/followups','/proposal'].includes(path);
  const headerTopPad = __DEV__ && isPreview ? 2 : Math.max(insets.top, 6) + 2;

  return (
    <View style={[styles.wrap, { paddingTop: headerTopPad },path === "/proposal" && {backgroundColor:Colors.creamWarm}]}>
      <View style={styles.left}>
        {showBack ? (
          <Pressable
            style={styles.backBtn}
            onPress={onBack || (() => router.back())}
            accessibilityLabel="Back"
            hitSlop={8}
          >
            <Feather name="chevron-left" size={21} color={Colors.text} />
          </Pressable>
        ) : null}
        {showLogo && <Image accessibilityLabel="Clear Energy" source={mark ? V101Images.brandMark : V101Images.headerLogo}
          style={[styles.logo, mark && {width:30, height:27}]} resizeMode="contain" />}
        <Text style={[styles.title, path === "/proposal" && {fontFamily:FontFamily.serifSemibold,fontSize:22,color:Colors.textInk}]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.86} accessibilityHint="Hold to view the V101 example"
          onLongPress={() => {
            if (!__DEV__ || !isPreview) return;
            const modules: string[] = require('../../design/modules.json');
            const id = modules.indexOf(path.slice(1));
            router.push({ pathname: '/v101/[screen]', params: { screen: id < 0 ? 'all' : String(id) } });
          }}>{title}</Text>
      </View>

      <View style={styles.right}>
        {showSearch ? (
          <Pressable
            style={styles.circleBtn}
            onPress={() => router.push('/search' as never)}
            accessibilityLabel="Search"
            hitSlop={6}
          >
            <Feather name="search" size={16} color={Colors.text} />
          </Pressable>
        ) : null}

        {showFilter && onFilter ? (
          <Pressable
            style={[styles.flatIconBtn, filterActive && styles.flatIconBtnActive]}
            onPress={onFilter}
            accessibilityLabel="Filter"
            hitSlop={6}
          >
            <Feather name="filter" size={17} color={filterActive ? '#FFFFFF' : Colors.text} />
          </Pressable>
        ) : null}

        {showBell ? (
          <Pressable
            style={styles.circleBtn}
            onPress={() => router.push('/notifications' as never)}
            accessibilityLabel="Notifications"
            hitSlop={6}
          >
            <Feather name="bell" size={16} color={Colors.text} />
            {unreadCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}

        {rightText && onRightText ? (
          <Pressable onPress={onRightText} hitSlop={8}>
            <Text style={styles.rightLink}>{rightText}</Text>
          </Pressable>
        ) : null}

        {showMore && onMore ? (
          <Pressable style={styles.flatIconBtn} onPress={onMore} accessibilityLabel="More actions" hitSlop={6}>
            <Feather name={path === "/proposal" ? "more-horizontal" : "more-vertical"} size={18} color={Colors.text} />
          </Pressable>
        ) : null}

        {displayAvatar ? (
          <Pressable onPress={() => router.push('/profile' as never)} hitSlop={6}>
            <AvatarCircle name={isPreview ? person.n : (user?.displayName ?? '')} color={isPreview ? person.c : Colors.primary} size={32} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
    backgroundColor: '#FFFFFF',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  backBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -4,
  },
  logo: {
    width: 32,
    height: 26,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 17,
    color: Colors.text,
    flexShrink: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  flatIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flatIconBtnActive: {
    backgroundColor: Colors.primary,
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.terracotta,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 8.5,
  },
  rightLink: {
    fontFamily: FontFamily.semibold,
    fontSize: 13.5,
    color: Colors.primary,
    paddingHorizontal: 4,
  },
});
