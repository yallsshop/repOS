import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { CommissionFormula } from '@/lib/supabase';
import { MonthlyCommissionStats } from '@/lib/commissionStats';

function fmt(n: number): string {
  if (n >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

function ProgressBar({ progress, color, bgColor }: { progress: number; color: string; bgColor: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(progress * 100)));
  return (
    <View style={[pb.track, { backgroundColor: bgColor }]}>
      <View style={[pb.fill, { width: `${pct}%` as any, backgroundColor: color }]} />
    </View>
  );
}

const pb = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden', width: '100%' },
  fill: { height: 8, borderRadius: 4 },
});

interface Props {
  formula: CommissionFormula;
  stats: MonthlyCommissionStats;
}

export function CommissionDashboard({ formula, stats }: Props) {
  const cs = useColors();

  const hasVolumeTiers =
    (formula.tier_bonuses?.length || 0) > 0 || (formula.volume_bonuses?.length || 0) > 0;
  const hasSpiffs = formula.spiffs && Object.keys(formula.spiffs).length > 0;
  const hasRetroPay = !!formula.retro_pay;
  const hasUnitBonus = (formula.unit_bonus || 0) > 0;

  return (
    <View style={S.wrap}>
      <View style={S.sectionHeader}>
        <MaterialCommunityIcons name="cash-multiple" size={14} color={cs.primary} />
        <Text style={[S.sectionTitle, { color: cs.foreground }]}>
          My Commission — {stats.monthName}
        </Text>
      </View>

      <View style={[S.card, { backgroundColor: cs.card, borderColor: cs.primary + '44' }]}>
        <View style={S.coreRow}>
          <View style={S.coreCol}>
            <Text style={[S.coreLabel, { color: cs.mutedForeground }]}>Month Gross</Text>
            <Text style={[S.coreValue, { color: cs.foreground }]}>{fmt(stats.totalFrontGross)}</Text>
            <Text style={[S.coreSub, { color: cs.mutedForeground }]}>
              {stats.unitsSold} deal{stats.unitsSold !== 1 ? 's' : ''}
            </Text>
          </View>
          <View style={[S.divider, { backgroundColor: cs.border }]} />
          <View style={S.coreCol}>
            <Text style={[S.coreLabel, { color: cs.mutedForeground }]}>Avg Rate</Text>
            <Text style={[S.coreValue, { color: cs.foreground }]}>
              {stats.avgCommissionRate.toFixed(1)}%
            </Text>
            <Text style={[S.coreSub, { color: cs.mutedForeground }]}>of front gross</Text>
          </View>
          <View style={[S.divider, { backgroundColor: cs.border }]} />
          <View style={S.coreCol}>
            <Text style={[S.coreLabel, { color: cs.mutedForeground }]}>Total Earned</Text>
            <Text style={[S.coreValueGold, { color: cs.primary }]}>{fmt(stats.totalEarned)}</Text>
            <Text style={[S.coreSub, { color: cs.mutedForeground }]}>this month</Text>
          </View>
        </View>

        {stats.unitsSold === 0 && (
          <Text style={[S.emptyHint, { color: cs.mutedForeground }]}>
            Close your first deal to see earnings here.
          </Text>
        )}
      </View>

      {hasVolumeTiers && (
        <View style={[S.card, { backgroundColor: cs.card, borderColor: cs.border }]}>
          <View style={S.cardHeader}>
            <Feather name="trending-up" size={14} color={cs.primary} />
            <Text style={[S.cardTitle, { color: cs.primary }]}>Volume Bonuses</Text>
            {stats.tierBonusEarned + stats.volumeBonusEarned > 0 && (
              <Text style={[S.cardEarned, { color: cs.primary }]}>
                +{fmt(stats.tierBonusEarned + stats.volumeBonusEarned)}
              </Text>
            )}
          </View>

          {stats.tierBonusResults.map((r, i) => (
            <View key={`tier-${i}`} style={S.bonusRow}>
              <MaterialCommunityIcons
                name={r.earned ? 'check-circle' : 'circle-outline'}
                size={16}
                color={r.earned ? cs.primary : cs.mutedForeground}
              />
              <Text
                style={[
                  S.bonusText,
                  { color: r.earned ? cs.foreground : cs.mutedForeground, flex: 1, marginLeft: 8 },
                ]}
              >
                {r.tier.units} units → ${r.tier.bonus.toLocaleString()} bonus
              </Text>
              <Text style={[S.bonusAmt, { color: r.earned ? cs.primary : cs.mutedForeground }]}>
                {r.earned ? `+$${r.tier.bonus.toLocaleString()}` : '–'}
              </Text>
            </View>
          ))}

          {stats.volumeBonusResults.map((r, i) => (
            <View key={`vol-${i}`} style={S.bonusRow}>
              <MaterialCommunityIcons
                name={r.earned ? 'check-circle' : 'circle-outline'}
                size={16}
                color={r.earned ? cs.primary : cs.mutedForeground}
              />
              <Text
                style={[
                  S.bonusText,
                  { color: r.earned ? cs.foreground : cs.mutedForeground, flex: 1, marginLeft: 8 },
                ]}
              >
                {r.tier.units}+ units → +${r.tier.bonus_per_unit}/unit
              </Text>
              <Text style={[S.bonusAmt, { color: r.earned ? cs.primary : cs.mutedForeground }]}>
                {r.earned ? fmt(r.bonusEarned) : '–'}
              </Text>
            </View>
          ))}

          {stats.nextTier ? (
            <View style={S.progressWrap}>
              <View style={S.progressLabelRow}>
                <Text style={[S.progressLabel, { color: cs.mutedForeground }]}>
                  {stats.unitsSold} / {stats.nextTier.units} units
                </Text>
                <Text style={[S.progressCta, { color: cs.primary }]}>
                  {stats.unitsToNextTier} more → ${stats.nextTier.bonus.toLocaleString()}!
                </Text>
              </View>
              <ProgressBar
                progress={stats.nextTier.units > 0 ? stats.unitsSold / stats.nextTier.units : 0}
                color={cs.primary}
                bgColor={cs.primary + '22'}
              />
            </View>
          ) : stats.tierBonusResults.length > 0 ? (
            <Text style={[S.allHitText, { color: cs.primary }]}>
              All bonus tiers hit this month!
            </Text>
          ) : null}
        </View>
      )}

      {hasSpiffs && (
        <View style={[S.card, { backgroundColor: cs.card, borderColor: cs.border }]}>
          <View style={S.cardHeader}>
            <MaterialCommunityIcons name="tag-outline" size={14} color={cs.warning} />
            <Text style={[S.cardTitle, { color: cs.warning }]}>Spiff Tracker</Text>
            {stats.spiffEarned > 0 && (
              <Text style={[S.cardEarned, { color: cs.warning }]}>+{fmt(stats.spiffEarned)}</Text>
            )}
          </View>
          {stats.spiffResults.map((sr, i) => (
            <View key={i} style={S.spiffRow}>
              <View style={{ flex: 1 }}>
                <Text style={[S.spiffCat, { color: cs.foreground }]}>{sr.category}</Text>
                <Text style={[S.spiffDetail, { color: cs.mutedForeground }]}>
                  {sr.unitsSold} unit{sr.unitsSold !== 1 ? 's' : ''} × $
                  {sr.perUnit.toLocaleString()}
                </Text>
              </View>
              <Text style={[S.spiffAmt, { color: sr.total > 0 ? cs.warning : cs.mutedForeground }]}>
                {sr.total > 0 ? `+${fmt(sr.total)}` : '$0'}
              </Text>
            </View>
          ))}
          {stats.spiffEarned === 0 && (
            <Text style={[S.emptyHint, { color: cs.mutedForeground }]}>
              No qualifying spiff sales yet this month.
            </Text>
          )}
        </View>
      )}

      {hasRetroPay && (
        <View style={[S.card, { backgroundColor: cs.card, borderColor: cs.border }]}>
          <View style={S.cardHeader}>
            <MaterialCommunityIcons name="refresh-circle" size={14} color={cs.success} />
            <Text style={[S.cardTitle, { color: cs.success }]}>Retro Pay</Text>
            {stats.retroPayEarned > 0 && (
              <Text style={[S.cardEarned, { color: cs.success }]}>+{fmt(stats.retroPayEarned)}</Text>
            )}
          </View>
          <View style={S.progressLabelRow}>
            <Text style={[S.progressLabel, { color: cs.mutedForeground }]}>
              {stats.unitsSold} / {stats.retroPayThreshold} units
            </Text>
            {stats.retroPayEarned > 0 ? (
              <Text style={[S.progressCta, { color: cs.success }]}>
                Retro earned! +{fmt(formula.retro_pay!.amount)}
              </Text>
            ) : (
              <Text style={[S.progressCta, { color: cs.mutedForeground }]}>
                {stats.retroPayThreshold - stats.unitsSold} more → +{fmt(formula.retro_pay!.amount)}
              </Text>
            )}
          </View>
          <ProgressBar
            progress={stats.retroPayProgress}
            color={stats.retroPayEarned > 0 ? cs.success : cs.primary}
            bgColor={cs.primary + '22'}
          />
        </View>
      )}

      {hasUnitBonus && (
        <View style={[S.card, { backgroundColor: cs.card, borderColor: cs.border }]}>
          <View style={S.cardHeader}>
            <Feather name="award" size={14} color={cs.primary} />
            <Text style={[S.cardTitle, { color: cs.primary }]}>Unit Bonus</Text>
          </View>
          <View style={S.unitRow}>
            <Text style={[S.unitFormula, { color: cs.mutedForeground }]}>
              ${formula.unit_bonus?.toLocaleString()} × {stats.unitsSold} unit
              {stats.unitsSold !== 1 ? 's' : ''}
            </Text>
            <Text style={[S.unitEarned, { color: cs.primary }]}>{fmt(stats.unitBonusEarned)}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const S = StyleSheet.create({
  wrap: { marginBottom: 4 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
      },
      android: { elevation: 2 },
    }),
  },
  coreRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 0 },
  coreCol: { flex: 1, alignItems: 'center', gap: 2 },
  divider: { width: 1, height: 54, marginHorizontal: 4, alignSelf: 'center' },
  coreLabel: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  coreValue: { fontSize: 20, fontWeight: '700', lineHeight: 24 },
  coreValueGold: { fontSize: 20, fontWeight: '800', lineHeight: 24 },
  coreSub: { fontSize: 10, fontWeight: '500' },
  emptyHint: { fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 4 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 13, fontWeight: '700', flex: 1, textTransform: 'uppercase', letterSpacing: 0.4 },
  cardEarned: { fontSize: 13, fontWeight: '700' },
  bonusRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  bonusText: { fontSize: 13, lineHeight: 18 },
  bonusAmt: { fontSize: 13, fontWeight: '700', minWidth: 52, textAlign: 'right' },
  progressWrap: { gap: 6, marginTop: 2 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 12, fontWeight: '500' },
  progressCta: { fontSize: 12, fontWeight: '700' },
  allHitText: { fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  spiffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'transparent',
  },
  spiffCat: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  spiffDetail: { fontSize: 11, lineHeight: 16 },
  spiffAmt: { fontSize: 14, fontWeight: '700', minWidth: 60, textAlign: 'right' },
  unitRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unitFormula: { fontSize: 13 },
  unitEarned: { fontSize: 18, fontWeight: '700' },
});
