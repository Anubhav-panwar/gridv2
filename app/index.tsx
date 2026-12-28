import { ActivityIndicator, Image, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuthStore } from '../src/auth/store';
import { Colors, V101Images } from '../src/components/theme';

export default function Index() {
  const { user, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, backgroundColor: '#FBF7EC' }}>
        <View
          style={{
            width: 76,
            height: 76,
            borderRadius: 18,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: Colors.border,
            backgroundColor: '#FFFFFF',
          }}
        >
          <Image source={V101Images.gridAppIcon} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        </View>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  if (!user) return <Redirect href="/(auth)/login" />;
  return <Redirect href="/(app)" />;
}
