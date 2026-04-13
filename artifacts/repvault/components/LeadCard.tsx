import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Platform
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { Lead } from '@/lib/supabase';
import { StageBadge } from './StageBadge';

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const hours = diff / 3600000;
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  if (hours < 48) return 'Yesterday';
  return `${Math.floor(hours / 24)}d ago`;
}

function formatBudget(budget: number): string {
  if (!budget) return '';
  return `$${budget.toLocaleString()}`;
}

interface LeadCardProps {
  lead: Lead;
  onPress: () => void;
}

export function LeadCard({ lead, onPress }: LeadCardProps) {
  const colors = useColors();

  const initials = lead.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={styles.row}>
        <View style={[styles.avatar, { backgroundColor: colors.primary + '22' }]}>
          <Text style={[styles.initials, { color: colors.primary }]}>{initials}</Text>
        </View>
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: colors.foreground }]} numberOfLines={1}>
              {lead.name}
            </Text>
            <StageBadge stage={lead.stage} />
          </View>
          {lead.vehicle_details ? (
            <Text style={[styles.vehicle, { color: colors.mutedForeground }]} numberOfLines={1}>
              <MaterialCommunityIcons name="car" size={12} color={colors.mutedForeground} /> {lead.vehicle_details}
            </Text>
          ) : null}
          <View style={styles.meta}>
            {lead.budget ? (
              <View style={styles.metaItem}>
                <Feather name="dollar-sign" size={11} color={colors.success} />
                <Text style={[styles.metaText, { color: colors.mutedForeground }]}>{formatBudget(lead.budget)}</Text>
              </View>
            ) : null}
            <View style={styles.metaItem}>
              <Feather name="clock" size={11} color={colors.mutedForeground} />
              <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                {formatRelativeTime(lead.last_touch)}
              </Text>
            </View>
          </View>
        </View>
        <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginHorizontal: 16,
    marginVertical: 5,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
    }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  initials: {
    fontSize: 16,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  vehicle: {
    fontSize: 13,
  },
  meta: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontSize: 12,
  },
});
