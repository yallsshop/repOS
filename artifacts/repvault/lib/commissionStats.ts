import { CommissionFormula, Lead, Deal } from './supabase';

export interface TierBonusResult {
  tier: { units: number; bonus: number };
  earned: boolean;
}

export interface VolumeBonusResult {
  tier: { units: number; bonus_per_unit: number };
  earned: boolean;
  bonusEarned: number;
}

export interface SpiffResult {
  category: string;
  unitsSold: number;
  perUnit: number;
  total: number;
}

export interface MonthlyCommissionStats {
  monthName: string;
  unitsSold: number;
  totalFrontGross: number;
  baseCommission: number;
  tierBonusEarned: number;
  tierBonusResults: TierBonusResult[];
  nextTier: { units: number; bonus: number } | null;
  unitsToNextTier: number;
  volumeBonusEarned: number;
  volumeBonusResults: VolumeBonusResult[];
  spiffResults: SpiffResult[];
  spiffEarned: number;
  retroPayEarned: number;
  retroPayProgress: number;
  retroPayThreshold: number;
  unitBonusEarned: number;
  totalEarned: number;
  avgCommissionRate: number;
}

function isThisMonth(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function getMonthlyCommissionStats(
  formula: CommissionFormula,
  deals: Deal[],
  leads: Lead[]
): MonthlyCommissionStats {
  const now = new Date();
  const monthName = now.toLocaleString('default', { month: 'long' });

  const soldLeadsThisMonth = leads.filter(
    (l) => l.stage === 'closed_won' && isThisMonth(l.last_touch)
  );
  const unitsSold = soldLeadsThisMonth.length;

  const dealsThisMonth = deals.filter((d) => isThisMonth(d.close_date));

  let totalFrontGross = 0;
  let baseCommission = 0;

  if (dealsThisMonth.length > 0) {
    for (const deal of dealsThisMonth) {
      totalFrontGross += Math.max(0, deal.price * 0.08 - formula.pack_amount);
    }
    baseCommission = dealsThisMonth.reduce((s, d) => s + (d.my_commission || 0), 0);
  } else if (soldLeadsThisMonth.length > 0) {
    for (const lead of soldLeadsThisMonth) {
      const salePrice = lead.budget || 0;
      const frontGross = Math.max(0, salePrice * 0.08 - formula.pack_amount);
      totalFrontGross += frontGross;
      const frontComm = frontGross > 0 ? frontGross * (formula.front_end_pct / 100) : 0;
      baseCommission += Math.max(frontComm, formula.mini_flat);
    }
  }

  const sortedTiers = [...(formula.tier_bonuses || [])].sort((a, b) => a.units - b.units);
  const tierBonusResults: TierBonusResult[] = sortedTiers.map((tier) => ({
    tier,
    earned: unitsSold >= tier.units,
  }));
  const tierBonusEarned = tierBonusResults
    .filter((r) => r.earned)
    .reduce((s, r) => s + r.tier.bonus, 0);
  const nextTierResult = tierBonusResults.find((r) => !r.earned);
  const nextTier = nextTierResult ? nextTierResult.tier : null;
  const unitsToNextTier = nextTier ? Math.max(0, nextTier.units - unitsSold) : 0;

  const sortedVolume = [...(formula.volume_bonuses || [])].sort((a, b) => a.units - b.units);
  const volumeBonusResults: VolumeBonusResult[] = sortedVolume.map((vb) => {
    const earned = unitsSold >= vb.units;
    return { tier: vb, earned, bonusEarned: earned ? vb.bonus_per_unit * unitsSold : 0 };
  });
  const volumeBonusEarned = volumeBonusResults
    .filter((r) => r.earned)
    .reduce((s, r) => s + r.bonusEarned, 0);

  const spiffResults: SpiffResult[] = [];
  let spiffEarned = 0;
  if (formula.spiffs) {
    for (const [category, perUnit] of Object.entries(formula.spiffs)) {
      const matchingUnits = soldLeadsThisMonth.filter((l) =>
        l.vehicle_details?.toLowerCase().includes(category.toLowerCase())
      ).length;
      const total = matchingUnits * perUnit;
      spiffResults.push({ category, unitsSold: matchingUnits, perUnit, total });
      spiffEarned += total;
    }
  }

  let retroPayEarned = 0;
  let retroPayProgress = 0;
  let retroPayThreshold = 0;
  if (formula.retro_pay) {
    retroPayThreshold = formula.retro_pay.threshold_units;
    retroPayProgress = retroPayThreshold > 0 ? Math.min(1, unitsSold / retroPayThreshold) : 0;
    retroPayEarned = unitsSold >= retroPayThreshold ? formula.retro_pay.amount : 0;
  }

  const unitBonusEarned = (formula.unit_bonus || 0) * unitsSold;

  const totalEarned =
    baseCommission + tierBonusEarned + volumeBonusEarned + spiffEarned + retroPayEarned + unitBonusEarned;

  const avgCommissionRate = totalFrontGross > 0 ? (baseCommission / totalFrontGross) * 100 : 0;

  return {
    monthName,
    unitsSold,
    totalFrontGross,
    baseCommission,
    tierBonusEarned,
    tierBonusResults,
    nextTier,
    unitsToNextTier,
    volumeBonusEarned,
    volumeBonusResults,
    spiffResults,
    spiffEarned,
    retroPayEarned,
    retroPayProgress,
    retroPayThreshold,
    unitBonusEarned,
    totalEarned,
    avgCommissionRate,
  };
}

export function formatCommissionProgressSpeech(
  formula: CommissionFormula,
  stats: MonthlyCommissionStats
): string {
  const parts: string[] = [];

  if (stats.unitsSold === 0) {
    parts.push(`No closed deals yet in ${stats.monthName}.`);
  } else {
    parts.push(
      `In ${stats.monthName} you've closed ${stats.unitsSold} deal${stats.unitsSold !== 1 ? 's' : ''} for an estimated ${fmtDollars(stats.totalEarned)} total commission.`
    );
  }

  if (stats.nextTier) {
    parts.push(
      `You need ${stats.unitsToNextTier} more unit${stats.unitsToNextTier !== 1 ? 's' : ''} to hit your next bonus tier of $${stats.nextTier.bonus.toLocaleString()}.`
    );
  } else if (stats.tierBonusResults.length > 0 && stats.tierBonusResults.every((r) => r.earned)) {
    parts.push("You've hit all volume bonus tiers this month.");
  }

  if (formula.retro_pay && stats.retroPayEarned === 0 && stats.retroPayThreshold > 0) {
    parts.push(
      `You need ${stats.retroPayThreshold - stats.unitsSold} more unit${stats.retroPayThreshold - stats.unitsSold !== 1 ? 's' : ''} for your $${formula.retro_pay.amount.toLocaleString()} retro bonus.`
    );
  } else if (stats.retroPayEarned > 0) {
    parts.push(`You've earned your $${formula.retro_pay!.amount.toLocaleString()} retro bonus!`);
  }

  if (stats.spiffEarned > 0) {
    parts.push(`Spiff earnings: ${fmtDollars(stats.spiffEarned)}.`);
  }

  return parts.join(' ');
}

function fmtDollars(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}
