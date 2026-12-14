import { Stack } from 'expo-router';
import { Colors } from '../../../src/components/theme';

export default function ItemsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
      <Stack.Screen name="new-request" />
    </Stack>
  );
}
