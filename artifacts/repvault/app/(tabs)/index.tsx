import React, { useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, RefreshControl
} from 'react-native';
import { router } from 'expo-router';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { LeadCard } from '@/components/LeadCard';
import { MetricCard } from '@/components/MetricCard';
import { Lead } from '@/lib/supabase';

function formatCurrency(n: number): string {
  if (n >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return `$${n}`;
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { leads, settings, isLoading, refreshLeads, loadDemoData } = useApp();
  const [refreshing, setRefreshing] = React.useState(false);

  const metrics = useMemo(() => {
    const twoDaysAgo = Date.now() - 48 * 3600000;
    const needsFollowup = leads.filter(
      (l) => new Date(l.last_touch).getTime() < twoDaysAgo && !['closed_won', 'closed_lost'].includes(l.stage)
    );
    const hotLeads = leads.filter((l) => ['negotiating', 'test_drive'].includes(l.stage));
    const activePipeline = leads.filter((l) => !['closed_won', 'closed_lost'].includes(l.stage));
    const pipelineValue = activePipeline.reduce((sum, l) => sum + (l.budget || 0), 0);
    const closedWon = leads.filter((l) => l.stage === 'closed_won');

    return { needsFollowup, hotLeads, pipelineValue, closedWon };
  }, [leads]);

  const sortedLeads = useMemo(() => {
    return [...leads]
      .filter((l) => !['closed_lost'].includes(l.stage))
      .sort((a, b) => new Date(b.last_touch).getTime() - new Date(a.last_touch).getTime())
      .slice(0, 5);
  }, [leads]);

  const aiInsight = useMemo(() => {
    if (metrics.hotLeads.length > 0) {
      const hot = metrics.hotLeads[0];
      return `${hot.name} is in ${hot.stage.replace('_', ' ')} — follow up now to close.`;
    }
    if (metrics.needsFollowup.length > 0) {
      return `You have ${metrics.needsFollowup.length} lead${metrics.needsFollowup.length > 1 ? 's' : ''} that need${metrics.needsFollowup.length === 1 ? 's' : ''} follow-up today.`;
    }
    return 'Pipeline looks healthy. Focus on your qualified leads.';
  }, [metrics]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshLeads();
    setRefreshing(false);
  };

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.card, colors.background]}
        style={[styles.header, { paddingTop: topPad + 16 }]}
      >
        <View style={styles.headerContent}>
          <View>
            <Text style={[styles.greeting, { color: colors.mutedForeground }]}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </Text>
            <Text style={[styles.title, { color: colors.foreground }]}>RepVault</Text>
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
            <TouchableOpacity
              style={[styles.demoBtn, { backgroundColor: colors.primary }]}
              onPress={loadDemoData}
            >
              <Text style={[styles.demoBtnText, { color: colors.primaryForeground }]}>Load Demo Data</Text>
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
              <MetricCard
                label="Closed Won"
                value={metrics.closedWon.length}
                icon={<Feather name="award" size={16} color={colors.primary} />}
                accentColor={colors.primary}
              />
            </View>

            {settings.ai_features_enabled && (
              <View style={[styles.aiCard, { backgroundColor: colors.card, borderColor: colors.primary + '44' }]}>
                <View style={styles.aiHeader}>
                  <View style={[styles.aiIconWrap, { backgroundColor: colors.primary + '22' }]}>
                    <MaterialCommunityIcons name="robot-outline" size={16} color={colors.primary} />
                  </View>
                  <Text style={[styles.aiLabel, { color: colors.primary }]}>AI Insight</Text>
                </View>
                <Text style={[styles.aiText, { color: colors.foreground }]}>{aiInsight}</Text>
              </View>
            )}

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  greeting: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 2,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  scroll: {
    paddingTop: 16,
    gap: 0,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  aiCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiLabel: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  aiText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingTop: 60,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  demoBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  demoBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
