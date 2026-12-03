import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SHADOWS } from '../theme/tokens';

export function NeonButton({ title, onPress, loading = false, disabled = false, variant = 'primary', style }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean; variant?: 'primary' | 'secondary' | 'danger'; style?: ViewStyle;
}) {
  const colors = variant === 'danger' ? ['#DC2626', '#991B1B'] : variant === 'secondary' ? ['#1E293B', '#0F172A'] : [COLORS.neonPurple, '#3B82F6'];
  return (
    <TouchableOpacity activeOpacity={0.85} disabled={disabled || loading} onPress={onPress} style={[styles.wrapper, variant === 'primary' && SHADOWS.neonGlow, style, disabled && { opacity: 0.5 }]}>
      <LinearGradient colors={colors as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.gradient}>
        {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.label}>{title}</Text>}
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrapper: { borderRadius: 14, overflow: 'hidden' },
  gradient: { paddingVertical: 15, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  label: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
});
