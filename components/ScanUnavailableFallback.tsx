import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { SCAN_UNAVAILABLE_MESSAGE } from '../lib/scan/completeOnServer';

export default function ScanUnavailableFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <View>
      <Text accessibilityRole="alert">{SCAN_UNAVAILABLE_MESSAGE}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onRetry}>
        <Text>Retry photo scan</Text>
      </TouchableOpacity>
    </View>
  );
}
