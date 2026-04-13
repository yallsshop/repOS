import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { Activity, ActivityType } from '@/lib/supabase';

const ACTIVITY_ICONS: Record<ActivityType, { icon: string; lib: 'feather' | 'mci' }> = {
  call: { icon: 'phone', lib: 'feather' },
  text: { icon: 'message-square', lib: 'feather' },
  email: { icon: 'mail', lib: 'feather' },
  test_drive: { icon: 'car', lib: 'mci' },
  voice_note: { icon: 'mic', lib: 'feather' },
  note: { icon: 'file-text', lib: 'feather' },
};

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  call: 'Phone Call',
  text: 'Text Message',
  email: 'Email',
  test_drive: 'Test Drive',
  voice_note: 'Voice Note',
  note: 'Note',
};

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function ActivityItem({ activity }: { activity: Activity }) {
  const colors = useColors();
  const iconInfo = ACTIVITY_ICONS[activity.type] || ACTIVITY_ICONS.note;

  return (
    <View style={[styles.container, { borderLeftColor: colors.primary }]}>
      <View style={[styles.iconWrap, { backgroundColor: colors.primary + '18' }]}>
        {iconInfo.lib === 'feather' ? (
          <Feather name={iconInfo.icon as any} size={14} color={colors.primary} />
        ) : (
          <MaterialCommunityIcons name={iconInfo.icon as any} size={14} color={colors.primary} />
        )}
      </View>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.type, { color: colors.foreground }]}>{ACTIVITY_LABELS[activity.type]}</Text>
          <Text style={[styles.time, { color: colors.mutedForeground }]}>{formatDate(activity.timestamp)}</Text>
        </View>
        {activity.outcome ? (
          <Text style={[styles.outcome, { color: colors.foreground }]} numberOfLines={2}>{activity.outcome}</Text>
        ) : null}
        {activity.notes ? (
          <Text style={[styles.notes, { color: colors.mutedForeground }]} numberOfLines={2}>{activity.notes}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
    borderLeftWidth: 2,
    paddingLeft: 12,
    marginLeft: 6,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  content: {
    flex: 1,
    gap: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  type: {
    fontSize: 13,
    fontWeight: '600',
  },
  time: {
    fontSize: 11,
  },
  outcome: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 1,
  },
  notes: {
    fontSize: 12,
    marginTop: 1,
  },
});
