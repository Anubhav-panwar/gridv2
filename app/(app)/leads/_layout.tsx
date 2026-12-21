import { Stack } from 'expo-router';
import { Colors } from '../../../src/components/theme';

export default function LeadsLayout() {
  return (
    <Stack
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
