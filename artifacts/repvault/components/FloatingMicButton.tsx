import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLiveSession } from '@/contexts/LiveSessionContext';
import { useColors } from '@/hooks/useColors';

export function FloatingMicButton() {
  const colors = useColors();
  const { status, isSessionActive, startSession, stopSession } = useLiveSession();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (isSessionActive) {
      pulseRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.35, duration: 700, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
        ])
      );
      pulseRef.current.start();
    } else {
      pulseRef.current?.stop();
      pulseAnim.setValue(1);
    }
  }, [isSessionActive]);

  const handlePress = async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    if (isSessionActive) {
      await stopSession();
    } else {
      await startSession();
    }
  };

  const bgColor =
    status === 'error'
      ? '#E53E3E'
      : status === 'speaking'
      ? '#3182CE'
      : status === 'thinking'
      ? '#D69E2E'
      : isSessionActive
      ? '#C53030'
      : colors.primary;

  const icon: any =
    status === 'speaking'
      ? 'volume-high'
      : status === 'thinking'
      ? 'brain'
      : status === 'connecting'
      ? 'dots-horizontal'
      : isSessionActive
      ? 'microphone'
      : 'microphone-outline';

  return (
    <View style={[styles.container, { pointerEvents: 'box-none' }]}>
      {isSessionActive && (
        <Animated.View
          style={[
            styles.pulse,
            { backgroundColor: bgColor + '44', transform: [{ scale: pulseAnim }] },
          ]}
        />
      )}
      <TouchableOpacity
        style={[styles.button, { backgroundColor: bgColor }]}
        onPress={handlePress}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name={icon} size={24} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: Platform.OS === 'web' ? 80 : 72,
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  pulse: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  button: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
      },
      android: { elevation: 8 },
      web: {
        boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
      } as any,
    }),
  },
});
