import React, { useEffect, useMemo } from 'react';
import { Redirect, Tabs, router } from 'expo-router';
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { V101TabBar } from '../../src/components/v101/V101TabBar';
import { canOpenRoute } from '../../src/auth/roles';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily } from '../../src/components/theme';
import { PreviewBanner } from '../../src/components/PreviewBanner';
import { UnavailableScreen } from '../../src/components/UnavailableScreen';
import { getDeviceIdentity } from '../../src/lib/deviceIdentity';
import {
  registerExpoPushToken,
  subscribeNotificationReceived,
  subscribeNotificationTap,
} from '../../src/lib/notificationsBridge';
import { openNotificationDestination } from '../../src/lib/notificationNavigation';
import {
  reconcileTrackingOnResume,
  syncAllLocationQueues,
} from '../../src/field-activity/tracking';
import { syncOfflineFieldQueue } from '../../src/field-activity/offlineQueue';
import {
  readCachedMastersSnapshot,
  syncMastersSnapshot,
} from '../../src/services/masterSync';

function makeTabLabel(label: string) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Text
      numberOfLines={1}
      allowFontScaling={false}
      style={[styles.tabLabel, { color: color as string }, focused && styles.tabLabelActive]}
    >
      {label}
    </Text>
  );
}

export default function AppLayout() {
  const { user, isLoading } = useAuthStore();
  const isPreview = usePreviewStore(s => s.isPreview);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user || isPreview) return;
    void getDeviceIdentity().catch(() => undefined);
    void registerExpoPushToken();
    const unsubReceived = subscribeNotificationReceived();
    const unsubTap = subscribeNotificationTap(data => {
      void openNotificationDestination(data);
    });
    const appStateSub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        void registerExpoPushToken();
        void queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        void queryClient.invalidateQueries({ queryKey: ['notifications-sources', user.id] });
      }
    });
    return () => {
      unsubReceived();
      unsubTap();
      appStateSub.remove();
    };
  }, [user, isPreview, queryClient]);

  useEffect(() => {
    if (!user || isPreview || Platform.OS === 'web') return;

    const DELTA_INTERVAL_MS = 15 * 60 * 1000;

    const syncMastersDelta = async (force = false) => {
      try {
        const cached = await readCachedMastersSnapshot();
        const lastMs = cached?.syncedAt ? Date.parse(cached.syncedAt) : 0;
        if (!force && lastMs > 0 && Date.now() - lastMs < DELTA_INTERVAL_MS) return;
        const permissions = useAuthStore.getState().permissions;
        const roleKey = user?.role?.key || 'MEMBER';
        const res = await syncMastersSnapshot({ permissions, roleKey });
        if (res.changed) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['masters-sync'] }),
            queryClient.invalidateQueries({ queryKey: ['lead-lookups'] }),
            queryClient.invalidateQueries({ queryKey: ['lead-options'] }),
          ]);
        }
      } catch {
        // Non-fatal offline master sync skip
      }
    };

    const syncAndReconcile = async () => {
      try {
        await reconcileTrackingOnResume().catch(() => undefined);
        const [locRes, qRes] = await Promise.all([
          syncAllLocationQueues().catch(() => ({ synchronized: 0, fieldAccepted: 0 })),
          syncOfflineFieldQueue().catch(() => ({ synced: 0 })),
        ]);
        if ((locRes.synchronized || 0) + (locRes.fieldAccepted || 0) + (qRes.synced || 0) > 0) {
          await queryClient.invalidateQueries({ queryKey: ['field-activity'] });
          await queryClient.invalidateQueries({ queryKey: ['today'] });
          await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        }
      } catch {
        // Non-fatal background sync retry
      }
    };

    void syncAndReconcile();
    void syncMastersDelta(true);
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        void syncAndReconcile();
        void syncMastersDelta(false);
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        void syncAndReconcile();
        void syncMastersDelta(false);
      }
    }, 120_000);

    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [user, isPreview, queryClient]);

  const childInsets = useMemo(
    () => (__DEV__ && isPreview ? { ...insets, top: 0 } : insets),
    [insets, isPreview],
  );

  if (!isLoading && !user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (isLoading) return <ActivityIndicator style={{ flex: 1 }} color={Colors.primary} />;
  const bottomPad = Math.max(insets.bottom, 6);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      {__DEV__ && <PreviewBanner />}
      <SafeAreaInsetsContext.Provider value={childInsets}>
        <Tabs
          backBehavior="history"
          tabBar={tabProps => <V101TabBar {...tabProps} bottomPad={bottomPad} />}
          screenLayout={({ route, children }) => {
            if (__DEV__ && isPreview) return <>{children}</>;
            const allowedRoutes = [
              'index', 'today', 'dashboard', 'more', 'notifications', 'search',
              'profile', 'permissions', 'masters', 'leads', 'tasks', 'task-detail',
              'followups', 'checkins', 'vendors', 'items', 'inventory',
              'reports', 'people', 'leaves', 'announcements', 'timings',
              'proposal', 'drafts', 'sync', 'priority', 'trash', 'help',
              'offices', 'settings', 'activity', 'whatsapp',
            ];
            if (!allowedRoutes.includes(route.name)) {
              return <UnavailableScreen route={route.name} />;
            }
            const permissions = useAuthStore.getState().permissions;
            const roleKey = user?.role.key || 'MEMBER';
            if (user && !canOpenRoute(permissions, roleKey, route.name)) {
              return <UnavailableScreen route={route.name} reason="denied" />;
            }
            return <>{children}</>;
          }}
          screenOptions={{
            headerShown: false,
            tabBarShowLabel: true,
            tabBarStyle: [styles.tabBar, { height: 54 + bottomPad, paddingBottom: bottomPad }],
            tabBarItemStyle: styles.tabItemStyle,
            tabBarActiveTintColor: Colors.primary,
            tabBarInactiveTintColor: '#66756D',
          }}
        >
        <Tabs.Screen
          name="today"
          options={{
            title: 'Today',
            tabBarAccessibilityLabel: 'Today',
            tabBarIcon: ({ color }) => <Feather name="home" size={18} color={color as string} />,
            tabBarLabel: makeTabLabel('Today'),
          }}
        />
        <Tabs.Screen
          name="tasks"
          options={{
            title: 'Tasks',
            tabBarAccessibilityLabel: 'Tasks',
            tabBarIcon: ({ color }) => <Feather name="check-square" size={18} color={color as string} />,
            tabBarLabel: makeTabLabel('Tasks'),
          }}
        />
        <Tabs.Screen
          name="leads"
          options={{
            title: 'Leads',
            tabBarAccessibilityLabel: 'Leads',
            tabBarIcon: ({ color }) => <Feather name="trending-up" size={18} color={color as string} />,
            tabBarLabel: makeTabLabel('Leads'),
          }}
        />
        <Tabs.Screen
          name="vendors"
          options={{
            title: 'Vendors',
            tabBarAccessibilityLabel: 'Vendors',
            tabBarIcon: ({ color }) => <Feather name="truck" size={18} color={color as string} />,
            tabBarLabel: makeTabLabel('Vendors'),
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: 'More',
            tabBarAccessibilityLabel: 'More',
            tabBarIcon: ({ color }) => <Feather name="grid" size={18} color={color as string} />,
            tabBarLabel: makeTabLabel('More'),
          }}
        />

        {/* Secondary routes kept inside Tabs without href:null so Expo Router v58 does not redirect away from them */}
        <Tabs.Screen name="index" />
        <Tabs.Screen name="followups" />
        <Tabs.Screen name="checkins" />
        <Tabs.Screen name="notifications" />
        <Tabs.Screen name="search" />
        <Tabs.Screen name="task-detail" />
        <Tabs.Screen name="dashboard" />
        <Tabs.Screen name="reports" />
        <Tabs.Screen name="people" />
        <Tabs.Screen name="profile" />
        <Tabs.Screen name="leaves" />
        <Tabs.Screen name="announcements" />
        <Tabs.Screen name="timings" />
        <Tabs.Screen name="inventory" />
        <Tabs.Screen name="items" />
        <Tabs.Screen name="proposal" />
        <Tabs.Screen name="drafts" />
        <Tabs.Screen name="sync" />
        <Tabs.Screen name="priority" />
        <Tabs.Screen name="masters" />
        <Tabs.Screen name="permissions" />
        <Tabs.Screen name="offices" />
        <Tabs.Screen name="settings" />
        <Tabs.Screen name="activity" />
        <Tabs.Screen name="trash" />
        <Tabs.Screen name="help" />
        <Tabs.Screen name="whatsapp" />
        </Tabs>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: Colors.tabBar,
    borderTopColor: '#E7EAE9',
    borderTopWidth: 1,
    paddingTop: 5,
    elevation: 0,
    shadowOpacity: 0,
  },
  tabItemStyle: {
    flex: 1,
    paddingVertical: 2,
  },
  tabLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    marginTop: 2,
    textAlign: 'center',
  },
  tabLabelActive: {
    fontFamily: FontFamily.bold,
  },
});
