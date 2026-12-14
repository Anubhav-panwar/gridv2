import { Stack } from 'expo-router';
import { Colors } from '../../../src/components/theme';

export default function VendorsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
      <Stack.Screen name="new" />
      <Stack.Screen name="compare" />
      <Stack.Screen name="quote" />
    </Stack>
  );
}
