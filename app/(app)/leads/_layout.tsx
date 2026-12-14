import { Stack } from 'expo-router';
import { Colors } from '../../../src/components/theme';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { UnavailableScreen } from '../../../src/components/UnavailableScreen';

export default function LeadsLayout() {
  const preview = usePreviewStore(s => s.isPreview);
  return (
    <Stack
      screenLayout={({ route, children }) => (__DEV__ && preview) || route.name === 'index' ? <>{children}</> : <UnavailableScreen route="leads" />}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="create" />
      <Stack.Screen name="estimate" />
      <Stack.Screen name="industrial/index" />
      <Stack.Screen name="industrial/new" />
      <Stack.Screen name="industrial/[id]" />
      <Stack.Screen name="industrial/edit/[id]" />
      <Stack.Screen name="retail/index" />
      <Stack.Screen name="retail/new" />
      <Stack.Screen name="retail/[id]" />
      <Stack.Screen name="teaas/index" />
      <Stack.Screen name="teaas/new" />
      <Stack.Screen name="teaas/[id]" />
    </Stack>
  );
}
