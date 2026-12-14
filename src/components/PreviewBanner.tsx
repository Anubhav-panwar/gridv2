/**
 * PreviewBanner — shown at the top of every app screen in preview mode.
 * Displays a "PREVIEW" badge and allows live role switching.
 * Rendered only in __DEV__ builds; returns null in production.
 */

import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreviewStore, type PreviewRole } from '../mocks/preview-store';
import { useAuthStore } from '../auth/store';

const ROLES: PreviewRole[] = ['ADMIN', 'MANAGER', 'MEMBER'];

export function PreviewBanner() {
  if (!__DEV__) return null;

  const insets = useSafeAreaInsets();
  const { isPreview, previewRole, switchRole, exitPreview, previewUser } = usePreviewStore();
  const { _setPreviewUser, _clearPreviewUser } = useAuthStore();

  if (!isPreview) return null;

  function handleSwitchRole(role: PreviewRole) {
    switchRole(role);
    if (previewUser) {
      const { MOCK_USERS } = require('../mocks/data');
      const user = MOCK_USERS[role.toLowerCase() as keyof typeof MOCK_USERS];
      _setPreviewUser(user);
    }
  }

  function handleExit() {
    exitPreview();
    _clearPreviewUser();
  }

  return (
    <View>
      {insets.top > 0 ? <View style={{ height: insets.top, backgroundColor: '#FFFFFF' }} /> : null}
      <View style={styles.banner}>
        <View style={styles.left}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>PREVIEW</Text>
          </View>
          <View style={styles.roleRow}>
            {ROLES.map(role => (
              <Pressable
                key={role}
                onPress={() => handleSwitchRole(role)}
                style={[styles.roleBtn, previewRole === role && styles.roleBtnActive]}
                accessibilityLabel={`Switch to ${role} role`}
              >
                <Text style={[styles.roleBtnText, previewRole === role && styles.roleBtnTextActive]}>
                  {role}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Pressable onPress={handleExit} style={styles.exitBtn} accessibilityLabel="Exit preview mode">
          <Text style={styles.exitText}>✕ Exit</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#7C4D00',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  badge: {
    backgroundColor: '#E8C94B',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: '#3D2800',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 4,
  },
  roleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  roleBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderColor: 'rgba(255,255,255,0.7)',
  },
  roleBtnText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 10,
    fontWeight: '600',
  },
  roleBtnTextActive: {
    color: '#fff',
  },
  exitBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  exitText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    fontWeight: '600',
  },
});
