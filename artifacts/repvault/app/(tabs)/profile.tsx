import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Platform, Switch, Alert
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { GeminiModel, ImageModel } from '@/lib/supabase';

const GEMINI_MODELS: { key: GeminiModel; label: string; description: string }[] = [
  { key: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', description: 'Fast, efficient — ideal for daily CRM tasks' },
  { key: 'gemini-2.5-flash-preview-05-20', label: 'Gemini 2.5 Flash', description: 'Balanced speed + intelligence' },
  { key: 'gemini-2.5-pro-preview-06-05', label: 'Gemini 2.5 Pro', description: 'Most capable — best for complex tasks' },
  { key: 'gemini-2.5-flash-lite-preview-06-17', label: 'Gemini 2.5 Flash-Lite', description: 'Fastest, lightest — quick commands' },
];

const IMAGE_MODELS: { key: ImageModel; label: string; description: string }[] = [
  { key: 'gemini-2.0-flash-preview-image-generation', label: 'Gemini Flash Image (Fast)', description: 'Quick postcard & asset generation' },
  { key: 'imagen-3.0-generate-002', label: 'Imagen 3 (Premium)', description: 'Highest quality images' },
];

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, clearDemoData, leads } = useApp();
  const [apiKey, setApiKey] = useState(settings.gemini_api_key);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  async function saveApiKey() {
    setSaving(true);
    await updateSettings({ gemini_api_key: apiKey });
    setSaving(false);
    Alert.alert('Saved', 'API key saved securely.');
  }

  async function toggleAI(value: boolean) {
    if (value && !settings.gemini_api_key) {
      Alert.alert('API Key Required', 'Add your Gemini API key first.');
      return;
    }
    await updateSettings({ ai_features_enabled: value });
  }

  const stats = {
    totalLeads: leads.length,
    hotLeads: leads.filter((l) => ['negotiating', 'test_drive'].includes(l.stage)).length,
    closedWon: leads.filter((l) => l.stage === 'closed_won').length,
    pipelineValue: leads.filter((l) => !['closed_won', 'closed_lost'].includes(l.stage))
      .reduce((sum, l) => sum + (l.budget || 0), 0),
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.card, colors.background]}
        style={[styles.header, { paddingTop: topPad + 16 }]}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Profile</Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]}>Settings & preferences</Text>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.statsRow]}>
          {[
            { label: 'Leads', value: stats.totalLeads },
            { label: 'Hot', value: stats.hotLeads },
            { label: 'Won', value: stats.closedWon },
          ].map(({ label, value }) => (
            <View key={label} style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statValue, { color: colors.primary }]}>{value}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <MaterialCommunityIcons name="robot-outline" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>AI Features</Text>
          </View>

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Text style={[styles.rowLabel, { color: colors.foreground }]}>Enable AI Features</Text>
              <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>Voice Agent, insights, image generation</Text>
            </View>
            <Switch
              value={settings.ai_features_enabled}
              onValueChange={toggleAI}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor="#fff"
            />
          </View>

          <View style={styles.divider} />

          <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Gemini API Key</Text>
          <View style={[styles.apiKeyRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
            <TextInput
              style={[styles.apiKeyInput, { color: colors.foreground }]}
              value={apiKey}
              onChangeText={setApiKey}
              secureTextEntry={!showKey}
              placeholder="AIza..."
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity onPress={() => setShowKey(!showKey)}>
              <Feather name={showKey ? 'eye-off' : 'eye'} size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.apiKeyHint, { color: colors.mutedForeground }]}>
            Get your free key at ai.google.dev
          </Text>
          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
            onPress={saveApiKey}
            disabled={saving}
          >
            <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>
              {saving ? 'Saving...' : 'Save API Key'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Feather name="cpu" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Default AI Model</Text>
          </View>
          {GEMINI_MODELS.map((model) => (
            <TouchableOpacity
              key={model.key}
              style={[
                styles.modelRow,
                {
                  backgroundColor: settings.preferred_gemini_model === model.key ? colors.primary + '10' : 'transparent',
                  borderRadius: 8,
                },
              ]}
              onPress={() => updateSettings({ preferred_gemini_model: model.key })}
            >
              <View style={styles.modelInfo}>
                <Text style={[styles.modelName, { color: colors.foreground }]}>{model.label}</Text>
                <Text style={[styles.modelDesc, { color: colors.mutedForeground }]}>{model.description}</Text>
              </View>
              {settings.preferred_gemini_model === model.key && (
                <Feather name="check-circle" size={18} color={colors.primary} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Feather name="image" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Image Generation Model</Text>
          </View>
          {IMAGE_MODELS.map((model) => (
            <TouchableOpacity
              key={model.key}
              style={[
                styles.modelRow,
                {
                  backgroundColor: settings.preferred_image_model === model.key ? colors.primary + '10' : 'transparent',
                  borderRadius: 8,
                },
              ]}
              onPress={() => updateSettings({ preferred_image_model: model.key })}
            >
              <View style={styles.modelInfo}>
                <Text style={[styles.modelName, { color: colors.foreground }]}>{model.label}</Text>
                <Text style={[styles.modelDesc, { color: colors.mutedForeground }]}>{model.description}</Text>
              </View>
              {settings.preferred_image_model === model.key && (
                <Feather name="check-circle" size={18} color={colors.primary} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Feather name="database" size={18} color={colors.mutedForeground} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Data</Text>
          </View>
          <TouchableOpacity
            style={[styles.dangerRow, { borderColor: colors.destructive + '44' }]}
            onPress={() => {
              Alert.alert('Clear All Data', 'This will remove all leads and activities. Are you sure?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: clearDemoData },
              ]);
            }}
          >
            <Feather name="trash-2" size={16} color={colors.destructive} />
            <Text style={[styles.dangerText, { color: colors.destructive }]}>Clear All Data</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>RepVault v1.0.0</Text>
          <Text style={[styles.footerSub, { color: colors.mutedForeground }]}>Personal Car Sales CRM</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  sub: {
    fontSize: 14,
    marginTop: 2,
  },
  scroll: {
    paddingTop: 16,
    paddingHorizontal: 16,
    gap: 16,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  section: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#e5e5e5',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  apiKeyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  apiKeyInput: {
    flex: 1,
    fontSize: 15,
  },
  apiKeyHint: {
    fontSize: 12,
    marginTop: -4,
  },
  saveBtn: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  modelInfo: { flex: 1, gap: 2 },
  modelName: { fontSize: 14, fontWeight: '600' },
  modelDesc: { fontSize: 12 },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  dangerText: {
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  footerText: { fontSize: 13, fontWeight: '600' },
  footerSub: { fontSize: 12 },
});
