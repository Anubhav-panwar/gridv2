import { Stack } from 'expo-router';
import { Colors } from '../../../src/components/theme';

export default function InventoryLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="deliveries" />
      <Stack.Screen name="dispatch" />
      <Stack.Screen name="pod" />
      <Stack.Screen name="request" />
    </Stack>
  );
}
