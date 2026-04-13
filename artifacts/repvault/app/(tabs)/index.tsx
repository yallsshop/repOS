import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, RefreshControl, Modal,
} from 'react-native';
import { router } from 'expo-router';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { LeadCard } from '@/components/LeadCard';
import { MetricCard } from '@/components/MetricCard';
import OnboardingWizard from '@/app/onboarding';

function formatCurrency(n: number): string {
  if (n >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return `$${n}`;
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { leads, settings, isLoading, refreshLeads, loadDemoData, estimateCommission, completeOnboarding } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(settings.first_launch && leads.length === 0);

  const metrics = useMemo(() => {
    const twoDaysAgo = Date.now() - 48 * 3600000;
    const needsFollowup = leads.filter(
      (l) => new Date(l.last_touch).getTime() < twoDaysAgo && !['closed_won', 'closed_lost'].includes(l.stage)
    );
    const hotLeads = leads.filter((l) => ['negotiating', 'test_drive'].includes(l.stage));
    const pipelineLeads = leads.filter((l) => !['closed_won', 'closed_lost'].includes(l.stage));
    const soldLeads = leads.filter((l) => l.stage === 'closed_won');
    const closingSoon = leads.filter((l) => ['test_drive', 'negotiating'].includes(l.stage)).length;
    const activePipeline = leads.filter((l) => !['closed_won', 'closed_lost'].includes(l.stage));
    const pipelineValue = activePipeline.reduce((sum, l) => sum + (l.budget || 0), 0);
    const avgDealSize = soldLeads.length > 0
      ? soldLeads.reduce((sum, l) => sum + (l.budget || 0), 0) / soldLeads.length
      : 0;
    const followUpRate = leads.length > 0 ? Math.round((needsFollowup.length / leads.length) * 100) : 0;
    return { needsFollowup, hotLeads, pipelineValue, soldLeads, activePipeline, closingSoon, avgDealSize, followUpRate, pipelineLeads };
  }, [leads]);

  const estimatedPipelineCommission = useMemo(() => {
    return metrics.hotLeads.reduce((sum, lead) => {
      const avgInvoice = lead.budget * 0.92;
      const est = estimateCommission(lead.budget, avgInvoice, 0);
      return sum + est.commission;
    }, 0);
  }, [metrics.hotLeads, estimateCommission]);

  const estimatedClosedCommission = useMemo(() => {
    return metrics.soldLeads.reduce((sum, lead) => {
      const avgInvoice = lead.budget * 0.92;
      const est = estimateCommission(lead.budget, avgInvoice, 0);
      return sum + est.commission;
    }, 0);
  }, [metrics.soldLeads, estimateCommission]);

  const followUpCompletion = useMemo(() => {
    if (metrics.pipelineLeads.length === 0) return 100;
    return Math.max(0, 100 - metrics.followUpRate);
  }, [metrics.pipelineLeads.length, metrics.followUpRate]);

  const sortedLeads = useMemo(() => {
    return [...leads]
      .filter((l) => !['closed_lost'].includes(l.stage))
      .sort((a, b) => new Date(b.last_touch).getTime() - new Date(a.last_touch).getTime())
      .slice(0, 5);
  }, [leads]);

  const aiInsight = useMemo(() => {
    const repFirst = settings.rep_name ? settings.rep_name.split(' ')[0] + ', ' : '';
    if (metrics.hotLeads.length > 0) {
      const hot = metrics.hotLeads[0];
      const estComm = estimateCommission(hot.budget, hot.budget * 0.92, 0);
      return `${repFirst}${hot.name} is in ${hot.stage.replace('_', ' ')} — closing could earn you ~$${estComm.commission.toFixed(0)}.`;
    }
    if (metrics.needsFollowup.length > 0) {
      return `${repFirst}you have ${metrics.needsFollowup.length} lead${metrics.needsFollowup.length > 1 ? 's' : ''} that need${metrics.needsFollowup.length === 1 ? 's' : ''} follow-up. Don't let them go cold.`;
    }
    if (metrics.activePipeline.length > 0) {
      return `${repFirst}your pipeline has ${metrics.activePipeline.length} active leads. Focus on moving them forward.`;
    }
    return 'Add your first lead to start tracking your pipeline.';
  }, [metrics, settings.rep_name, estimateCommission]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshLeads();
    setRefreshing(false);
  };

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;

  const greetingName = settings.rep_name ? `, ${settings.rep_name.split(' ')[0]}` : '';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient colors={[colors.card, colors.background]} style={[styles.header, { paddingTop: topPad + 16 }]}>
        <View style={styles.headerContent}>
          <View>
            <Text style={[styles.greeting, { color: colors.mutedForeground }]}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </Text>
            <Text style={[styles.title, { color: colors.foreground }]}>
              {settings.dealership_name || 'RepVault'}
            </Text>
            {settings.rep_name ? (
              <Text style={[styles.repName, { color: colors.mutedForeground }]}>Hey{greetingName} 👋</Text>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/lead/new')}
          >
            <Feather name="plus" size={20} color={colors.primaryForeground} />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {leads.length === 0 && !isLoading ? (
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="car-key" size={56} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Welcome to RepVault</Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              Start by adding leads from the Leads tab, or load sample data.
            </Text>
            <TouchableOpacity style={[styles.demoBtn, { backgroundColor: colors.primary }]} onPress={loadDemoData}>
              <Text style={[styles.demoBtnText, { color: colors.primaryForeground }]}>Load Demo Data</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.setupBtn, { borderColor: colors.border }]}
              onPress={() => setShowOnboarding(true)}
            >
              <Feather name="star" size={14} color={colors.primary} />
              <Text style={[styles.setupBtnText, { color: colors.primary }]}>Run Setup Wizard</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.metricsRow}>
              <MetricCard
                label="Pipeline Value"
                value={formatCurrency(metrics.pipelineValue)}
                icon={<Feather name="trending-up" size={16} color={colors.success} />}
                accentColor={colors.success}
              />
              <MetricCard
                label="Hot Leads"
                value={metrics.hotLeads.length}
                icon={<Feather name="zap" size={16} color={colors.warning} />}
                accentColor={colors.warning}
              />
            </View>
            <View style={styles.metricsRow}>
              <MetricCard
                label="Follow-Up Due"
                value={metrics.needsFollowup.length}
                icon={<Feather name="bell" size={16} color={colors.destructive} />}
                accentColor={metrics.needsFollowup.length > 0 ? colors.destructive : colors.mutedForeground}
              />
              {estimatedPipelineCommission > 0 ? (
                <MetricCard
                  label="Est. Earnings"
                  value={formatCurrency(estimatedPipelineCommission)}
                  icon={<MaterialCommunityIcons name="cash-multiple" size={16} color={colors.primary} />}
                  accentColor={colors.primary}
                />
              ) : (
                <MetricCard
                  label="Closed Won"
                  value={metrics.closedWon.length}
                  icon={<Feather name="award" size={16} color={colors.primary} />}
                  accentColor={colors.primary}
                />
              )}
            </View>

            <View style={styles.metricsRow}>
              <MetricCard
                label="Closing Soon"
                value={metrics.closingSoon}
                icon={<Feather name="clock" size={16} color={colors.warning} />}
                accentColor={colors.warning}
              />
              <MetricCard
                label="Sold Deals"
                value={metrics.soldLeads.length}
                icon={<Feather name="check-circle" size={16} color={colors.success} />}
                accentColor={colors.success}
              />
            </View>

            <View style={styles.metricsRow}>
              <MetricCard
                label="Follow-Up Rate"
                value={`${metrics.followUpRate}%`}
                subtitle={`${followUpCompletion}% caught up`}
                icon={<Feather name="repeat" size={16} color={colors.primary} />}
                accentColor={colors.primary}
              />
              <MetricCard
                label="Avg Deal Size"
                value={metrics.avgDealSize > 0 ? formatCurrency(metrics.avgDealSize) : '$0'}
                icon={<Feather name="dollar-sign" size={16} color={colors.mutedForeground} />}
                accentColor={colors.mutedForeground}
              />
            </View>

            {settings.commission_formula && (estimatedPipelineCommission > 0 || estimatedClosedCommission > 0) && (
              <View style={[styles.earningsCard, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                <View style={styles.earningsHeader}>
                  <MaterialCommunityIcons name="cash-multiple" size={16} color={colors.primary} />
                  <Text style={[styles.earningsLabel, { color: colors.primary }]}>Commission Outlook</Text>
                </View>
                <Text style={[styles.earningsAmount, { color: colors.foreground }]}>
                  ~{formatCurrency(estimatedPipelineCommission + estimatedClosedCommission)}
                </Text>
                <Text style={[styles.earningsSub, { color: colors.mutedForeground }]}>
                  Estimated from {metrics.hotLeads.length + metrics.soldLeads.length} tracked deal{metrics.hotLeads.length + metrics.soldLeads.length !== 1 ? 's' : ''} using your {settings.commission_formula.front_end_pct}% front formula
                </Text>
              </View>
            )}

            <View style={[styles.aiCard, { backgroundColor: colors.card, borderColor: colors.primary + '44' }]}>
              <View style={styles.aiHeader}>
                <View style={[styles.aiIconWrap, { backgroundColor: colors.primary + '22' }]}>
                  <MaterialCommunityIcons name="robot-outline" size={16} color={colors.primary} />
                </View>
                <Text style={[styles.aiLabel, { color: colors.primary }]}>
                  {settings.ai_features_enabled ? 'AI Insight' : 'Daily Insight'}
                </Text>
              </View>
              <Text style={[styles.aiText, { color: colors.foreground }]}>{aiInsight}</Text>
            </View>

            {metrics.needsFollowup.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Feather name="bell" size={14} color={colors.destructive} />
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Needs Follow-Up</Text>
                </View>
                {metrics.needsFollowup.slice(0, 3).map((lead) => (
                  <LeadCard key={lead.id} lead={lead} onPress={() => router.push(`/lead/${lead.id}` as any)} />
                ))}
              </View>
            )}

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Feather name="activity" size={14} color={colors.mutedForeground} />
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Recent Activity</Text>
                <TouchableOpacity onPress={() => router.push('/(tabs)/leads')}>
                  <Text style={[styles.seeAll, { color: colors.primary }]}>See All</Text>
                </TouchableOpacity>
              </View>
              {sortedLeads.map((lead) => (
                <LeadCard key={lead.id} lead={lead} onPress={() => router.push(`/lead/${lead.id}` as any)} />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={showOnboarding} animationType="slide">
        <OnboardingWizard onComplete={() => {
          completeOnboarding();
          setShowOnboarding(false);
        }} />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  headerContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  greeting: { fontSize: 13, fontWeight: '500', marginBottom: 2 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  repName: { fontSize: 13, marginTop: 2 },
  addBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  scroll: { paddingTop: 16, gap: 0 },
  metricsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginBottom: 10 },
  earningsCard: { marginHorizontal: 16, marginBottom: 12, borderRadius: 12, borderWidth: 1, padding: 14, gap: 4 },
  earningsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  earningsLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  earningsAmount: { fontSize: 28, fontWeight: '800' },
  earningsSub: { fontSize: 12, lineHeight: 17 },
  aiCard: { marginHorizontal: 16, marginBottom: 16, borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiIconWrap: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  aiLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  aiText: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  seeAll: { fontSize: 13, fontWeight: '600' },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingTop: 60, gap: 12 },
  emptyTitle: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  emptyText: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
  demoBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
  demoBtnText: { fontSize: 15, fontWeight: '700' },
  setupBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  setupBtnText: { fontSize: 14, fontWeight: '600' },
});
