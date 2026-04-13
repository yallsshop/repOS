import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { LeadStage } from '@/lib/supabase';

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  test_drive: 'Test Drive',
  negotiating: 'Negotiating',
  closed_won: 'Won',
  closed_lost: 'Lost',
};

export function StageBadge({ stage }: { stage: LeadStage }) {
  const colors = useColors();
  const badgeColor = (colors as any).stageBadge?.[stage] || colors.primary;
  return (
    <View style={[styles.badge, { backgroundColor: badgeColor + '22', borderColor: badgeColor + '55' }]}>
      <Text style={[styles.text, { color: badgeColor }]}>{STAGE_LABELS[stage]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
