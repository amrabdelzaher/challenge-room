import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { COLORS, SHADOWS } from '../theme/tokens';

export function GlassCard({ children, style, glow = false }: { children: React.ReactNode; style?: ViewStyle; glow?: boolean }) {
  return <View style={[styles.card, glow && SHADOWS.neonGlow, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.glassSurface, borderColor: COLORS.glassBorder, borderWidth: 1, borderRadius: 20, padding: 16 },
});
