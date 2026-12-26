import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs, router } from 'expo-router';
import { SvgXml } from 'react-native-svg';
import tabIcons from '../../design/tabs.json';
import { useAuthStore } from '../../auth/store';
import { hasModuleAccess } from '../../auth/roles';
import { usePreviewStore } from '../../mocks/preview-store';
import { Colors, FontFamily } from '../theme';

type TabSpec = {
  name: 'today' | 'tasks' | 'leads' | 'vendors' | 'more';
  label: string;
  moduleCode?: string;
};

const PRIMARY_TABS: TabSpec[] = [
  { name: 'today', label: 'Today', moduleCode: 'today' },
  { name: 'tasks', label: 'Tasks', moduleCode: 'tasks' },
  { name: 'leads', label: 'Leads', moduleCode: 'leads' },
  { name: 'vendors', label: 'Vendors', moduleCode: 'vendors' },
  { name: 'more', label: 'More' },
];

const ROUTE_TO_TAB: Record<string, TabSpec['name']> = {
  today: 'today',
  index: 'today',
  notifications: 'today',
  search: 'today',
  tasks: 'tasks',
  'task-detail': 'tasks',
  leads: 'leads',
  vendors: 'vendors',
};

type ExpoTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

export type V101TabBarProps = ExpoTabBarProps & {
  bottomPad: number;
};

export function V101TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  bottomPad,
}: V101TabBarProps) {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const isPreview = usePreviewStore(s => s.isPreview);
  const roleKey = user?.role?.key || 'MEMBER';
  const focusedRoute = state.routes[state.index];
  const focusedName = focusedRoute?.name ?? 'today';
  const highlightedTab: TabSpec['name'] = ROUTE_TO_TAB[focusedName] ?? 'more';

  return (
    <View style={[styles.bar, { height: 54 + bottomPad, paddingBottom: bottomPad }]}>
      {PRIMARY_TABS.map((tab, index) => {
        if (
          !(__DEV__ && isPreview) &&
          tab.moduleCode &&
          !hasModuleAccess(permissions, roleKey, tab.moduleCode, 'read')
        ) {
          return null;
        }
        const targetRoute = state.routes.find(r => r.name === tab.name);
        const isExactFocused = focusedName === tab.name;
        const active = highlightedTab === tab.name;
        const color = active ? Colors.primary : '#66756D';

        const onPress = () => {
          if (!targetRoute) return;
          const event = emitter.emit({
            type: 'tabPress',
            target: targetRoute.key,
            canPreventDefault: true,
          });
          if (event?.defaultPrevented) return;
          if (!isExactFocused) {
            navigateToTab(targetRoute.key);
          } else {
            const nested = (targetRoute as { state?: { index?: number } }).state;
            if (nested?.index && nested.index > 0) {
              router.navigate(`/(app)/${tab.name}` as never);
            }
          }
        };

        const onLongPress = () => {
          if (!targetRoute) return;
          emitter.emit({
            type: 'tabLongPress',
            target: targetRoute.key,
          });
        };

        const accessibilityLabel =
          descriptors[targetRoute?.key ?? '']?.options?.tabBarAccessibilityLabel ?? tab.label;

        return (
          <Pressable
            key={tab.name}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={accessibilityLabel}
            style={styles.item}
          >
            <SvgXml xml={tabIcons[index].replaceAll("currentColor",color)} width={17} height={17} />
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={[styles.label, { color }, active && styles.labelActive]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    borderTopColor: Colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  label: {
    fontFamily: FontFamily.semibold,
    fontSize: 10,
    letterSpacing: 0,
    includeFontPadding: false,
  },
  labelActive: {
    fontFamily: FontFamily.extraBold,
  },
});
