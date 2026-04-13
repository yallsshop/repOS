import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Platform, Switch, Alert, Modal,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { GeminiModel, ImageModel, FollowUpSequence, FollowUpStep } from '@/lib/supabase';
import OnboardingWizard from '@/app/onboarding';

const GEMINI_MODELS: { key: GeminiModel; label: string }[] = [
  { key: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
  { key: 'gemini-2.5-flash-preview-05-20', label: 'Gemini 2.5 Flash' },
  { key: 'gemini-2.5-pro-preview-06-05', label: 'Gemini 2.5 Pro' },
  { key: 'gemini-2.5-flash-lite-preview-06-17', label: 'Gemini 2.5 Flash-Lite' },
];

const IMAGE_MODELS: { key: ImageModel; label: string }[] = [
  { key: 'gemini-2.0-flash-preview-image-generation', label: 'Gemini Flash Image' },
  { key: 'imagen-3.0-generate-002', label: 'Imagen 3 (Premium)' },
];

const LEAD_TYPE_LABELS: Record<string, string> = {
  internet: 'Internet Leads',
  walk_in: 'Walk-Ins',
  referral: 'Referrals',
  post_sale: 'Post-Sale',
};

const CHANNEL_ICONS: Record<string, string> = {
  text: 'message-text-outline',
  call: 'phone-outline',
  email: 'email-outline',
};

function Section({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <MaterialCommunityIcons name={icon as any} size={18} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function FieldRow({ label, value, onChangeText, placeholder, keyboardType = 'default', suffix }: {
  label: string; value: string; onChangeText: (v: string) => void;
  placeholder?: string; keyboardType?: any; suffix?: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.fieldRow}>
      <Text style={[styles.fieldRowLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <View style={[styles.fieldRowInput, { backgroundColor: colors.muted, borderColor: colors.border }]}>
        <TextInput
          style={[styles.fieldRowTextInput, { color: colors.foreground }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          keyboardType={keyboardType}
        />
        {suffix ? <Text style={[styles.fieldRowSuffix, { color: colors.mutedForeground }]}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    settings, leads, updateSettings, updateCommissionFormula, updateDealerFees,
    updateFollowUpSequence, clearDemoData,
  } = useApp();

  const [apiKey, setApiKey] = useState(settings.gemini_api_key);
  const [showKey, setShowKey] = useState(false);
  const [repName, setRepName] = useState(settings.rep_name);
  const [dealershipName, setDealershipName] = useState(settings.dealership_name);

  const [frontPct, setFrontPct] = useState(String(settings.commission_formula.front_end_pct));
  const [backPct, setBackPct] = useState(String(settings.commission_formula.back_end_pct));
  const [mini, setMini] = useState(String(settings.commission_formula.mini_flat));
  const [pack, setPack] = useState(String(settings.commission_formula.pack_amount));

  const [docFee, setDocFee] = useState(String(settings.dealer_fees.doc_fee));
  const [titleFee, setTitleFee] = useState(String(settings.dealer_fees.title_fee));
  const [taxRate, setTaxRate] = useState(String(settings.dealer_fees.tax_rate));
  const [storePack, setStorePack] = useState(String(settings.dealer_fees.store_pack));

  const [selectedSeqType, setSelectedSeqType] = useState<string>('internet');
  const [editingStep, setEditingStep] = useState<{ seqType: string; stepIdx: number } | null>(null);
  const [editTemplate, setEditTemplate] = useState('');
  const [editDay, setEditDay] = useState('');
  const [editChannel, setEditChannel] = useState<'text' | 'call' | 'email'>('text');

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [saving, setSaving] = useState(false);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  const selectedSeq = settings.follow_up_sequences.find((s) => s.lead_type === selectedSeqType as any);

  async function saveProfileInfo() {
    setSaving(true);
    await updateSettings({ rep_name: repName.trim(), dealership_name: dealershipName.trim() });
    setSaving(false);
    Alert.alert('Saved', 'Profile info saved.');
  }

  async function saveApiKey() {
    setSaving(true);
    await updateSettings({ gemini_api_key: apiKey.trim() });
    setSaving(false);
    Alert.alert('Saved', 'API key saved.');
  }

  async function saveCommission() {
    await updateCommissionFormula({
      front_end_pct: parseFloat(frontPct) || 25,
      back_end_pct: parseFloat(backPct) || 5,
      mini_flat: parseFloat(mini) || 150,
      pack_amount: parseFloat(pack) || 0,
    });
    Alert.alert('Saved', 'Commission formula updated.');
  }

  async function saveFees() {
    await updateDealerFees({
      doc_fee: parseFloat(docFee) || 0,
      title_fee: parseFloat(titleFee) || 0,
      tax_rate: parseFloat(taxRate) || 0,
      store_pack: parseFloat(storePack) || 0,
    });
    Alert.alert('Saved', 'Dealer fees updated.');
  }

  function openEditStep(seqType: string, stepIdx: number) {
    const seq = settings.follow_up_sequences.find((s) => s.lead_type === seqType as any);
    if (!seq) return;
    const step = seq.steps[stepIdx];
    setEditDay(String(step.day));
    setEditChannel(step.channel);
    setEditTemplate(step.template);
    setEditingStep({ seqType, stepIdx });
  }

  async function saveStep() {
    if (!editingStep) return;
    const seq = settings.follow_up_sequences.find((s) => s.lead_type === editingStep.seqType as any);
    if (!seq) return;
    const updatedSteps = seq.steps.map((s, i) =>
      i === editingStep.stepIdx
        ? { day: parseInt(editDay) || 0, channel: editChannel, template: editTemplate }
        : s
    );
    await updateFollowUpSequence({ ...seq, steps: updatedSteps });
    setEditingStep(null);
  }

  const commPreview = (() => {
    const salePrice = 50000;
    const invoice = 46000;
    const p = parseFloat(pack) || 0;
    const fp = parseFloat(frontPct) || 25;
    const m = parseFloat(mini) || 150;
    const gross = Math.max(0, salePrice - invoice - p);
    const comm = Math.max(gross * (fp / 100), m);
    return `$50K sale / $46K invoice → ~$${comm.toFixed(0)} commission`;
  })();

  const stats = {
    totalLeads: leads.length,
    hotLeads: leads.filter((l) => ['negotiating', 'test_drive'].includes(l.stage)).length,
    closedWon: leads.filter((l) => l.stage === 'closed_won').length,
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient colors={[colors.card, colors.background]} style={[styles.header, { paddingTop: topPad + 16 }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: colors.foreground }]}>Settings</Text>
            <Text style={[styles.sub, { color: colors.mutedForeground }]}>
              {settings.rep_name ? `Hey, ${settings.rep_name.split(' ')[0]}` : 'Personalize RepVault'}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.wizardBtn, { backgroundColor: colors.primary }]}
            onPress={() => setShowOnboarding(true)}
          >
            <Feather name="star" size={14} color={colors.primaryForeground} />
            <Text style={[styles.wizardBtnText, { color: colors.primaryForeground }]}>Setup Wizard</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statsRow}>
          {[
            { label: 'Total Leads', value: stats.totalLeads },
            { label: 'Hot', value: stats.hotLeads },
            { label: 'Closed Won', value: stats.closedWon },
          ].map(({ label, value }) => (
            <View key={label} style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statValue, { color: colors.primary }]}>{value}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
            </View>
          ))}
        </View>

        <Section title="Your Info" icon="account-outline">
          <FieldRow label="Your Name" value={repName} onChangeText={setRepName} placeholder="e.g. Jake Martinez" />
          <FieldRow label="Dealership" value={dealershipName} onChangeText={setDealershipName} placeholder="e.g. Sunrise Toyota" />
          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
            onPress={saveProfileInfo}
            disabled={saving}
          >
            <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Save Info</Text>
          </TouchableOpacity>
        </Section>

        <Section title="Commission Formula" icon="cash-multiple">
          <Text style={[styles.sectionDesc, { color: colors.mutedForeground }]}>
            Used automatically in the Commission Forecaster
          </Text>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <FieldRow label="Front-End %" value={frontPct} onChangeText={setFrontPct} placeholder="25" keyboardType="decimal-pad" suffix="%" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldRow label="Back-End %" value={backPct} onChangeText={setBackPct} placeholder="5" keyboardType="decimal-pad" suffix="%" />
            </View>
          </View>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <FieldRow label="Mini Flat" value={mini} onChangeText={setMini} placeholder="150" keyboardType="decimal-pad" suffix="$" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldRow label="Pack" value={pack} onChangeText={setPack} placeholder="500" keyboardType="decimal-pad" suffix="$" />
            </View>
          </View>
          <View style={[styles.previewBox, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '33' }]}>
            <Text style={[styles.previewText, { color: colors.primary }]}>{commPreview}</Text>
          </View>
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={saveCommission}>
            <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Save Commission Formula</Text>
          </TouchableOpacity>
        </Section>

        <Section title="Dealer Fees" icon="receipt">
          <Text style={[styles.sectionDesc, { color: colors.mutedForeground }]}>
            Auto-applied in the Payment Calculator for true OTD pricing
          </Text>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <FieldRow label="Doc Fee" value={docFee} onChangeText={setDocFee} placeholder="399" keyboardType="decimal-pad" suffix="$" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldRow label="Title Fee" value={titleFee} onChangeText={setTitleFee} placeholder="150" keyboardType="decimal-pad" suffix="$" />
            </View>
          </View>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <FieldRow label="Tax Rate" value={taxRate} onChangeText={setTaxRate} placeholder="8.25" keyboardType="decimal-pad" suffix="%" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldRow label="Store Pack" value={storePack} onChangeText={setStorePack} placeholder="0" keyboardType="decimal-pad" suffix="$" />
            </View>
          </View>
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={saveFees}>
            <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Save Dealer Fees</Text>
          </TouchableOpacity>
        </Section>

        <Section title="Follow-Up Sequences" icon="calendar-clock">
          <Text style={[styles.sectionDesc, { color: colors.mutedForeground }]}>
            Customize your follow-up cadence for each lead type
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.seqTabs}>
            {(['internet', 'walk_in', 'referral', 'post_sale'] as const).map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setSelectedSeqType(type)}
                style={[
                  styles.seqTab,
                  {
                    backgroundColor: selectedSeqType === type ? colors.primary : colors.muted,
                    borderColor: selectedSeqType === type ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[styles.seqTabText, { color: selectedSeqType === type ? colors.primaryForeground : colors.mutedForeground }]}>
                  {LEAD_TYPE_LABELS[type]}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {selectedSeq?.steps.map((step, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.stepCard, { backgroundColor: colors.muted, borderColor: colors.border }]}
              onPress={() => openEditStep(selectedSeqType, i)}
            >
              <View style={styles.stepLeft}>
                <View style={[styles.dayBadge, { backgroundColor: colors.primary + '22' }]}>
                  <Text style={[styles.dayText, { color: colors.primary }]}>Day {step.day}</Text>
                </View>
                <View style={[styles.channelBadge, { backgroundColor: colors.card }]}>
                  <MaterialCommunityIcons name={CHANNEL_ICONS[step.channel] as any} size={12} color={colors.mutedForeground} />
                  <Text style={[styles.channelText, { color: colors.mutedForeground }]}>{step.channel}</Text>
                </View>
              </View>
              <Text style={[styles.stepTemplate, { color: colors.foreground }]} numberOfLines={2}>
                {step.template}
              </Text>
              <Feather name="edit-2" size={14} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          ))}
        </Section>

        <Section title="AI & Models" icon="robot-outline">
          <View style={styles.settingRow}>
            <View style={styles.settingRowLeft}>
              <Text style={[styles.settingLabel, { color: colors.foreground }]}>Enable AI Features</Text>
              <Text style={[styles.settingDesc, { color: colors.mutedForeground }]}>Voice Agent, insights</Text>
            </View>
            <Switch
              value={settings.ai_features_enabled}
              onValueChange={async (v) => {
                if (v && !settings.gemini_api_key) { Alert.alert('Add your API key first.'); return; }
                await updateSettings({ ai_features_enabled: v });
              }}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor="#fff"
            />
          </View>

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
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>Free at ai.google.dev</Text>
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={saveApiKey}>
            <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Save API Key</Text>
          </TouchableOpacity>

          <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>Chat Model</Text>
          {GEMINI_MODELS.map((model) => (
            <TouchableOpacity
              key={model.key}
              style={[styles.modelRow, { backgroundColor: settings.preferred_gemini_model === model.key ? colors.primary + '12' : 'transparent', borderRadius: 8 }]}
              onPress={() => updateSettings({ preferred_gemini_model: model.key })}
            >
              <Text style={[styles.modelName, { color: colors.foreground }]}>{model.label}</Text>
              {settings.preferred_gemini_model === model.key && (
                <Feather name="check-circle" size={16} color={colors.primary} />
              )}
            </TouchableOpacity>
          ))}

          <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>Image Model</Text>
          {IMAGE_MODELS.map((model) => (
            <TouchableOpacity
              key={model.key}
              style={[styles.modelRow, { backgroundColor: settings.preferred_image_model === model.key ? colors.primary + '12' : 'transparent', borderRadius: 8 }]}
              onPress={() => updateSettings({ preferred_image_model: model.key })}
            >
              <Text style={[styles.modelName, { color: colors.foreground }]}>{model.label}</Text>
              {settings.preferred_image_model === model.key && (
                <Feather name="check-circle" size={16} color={colors.primary} />
              )}
            </TouchableOpacity>
          ))}
        </Section>

        <Section title="Data" icon="database-outline">
          <TouchableOpacity
            style={[styles.dangerRow, { borderColor: colors.destructive + '44' }]}
            onPress={() => {
              Alert.alert('Clear All Data', 'This removes all leads and activities. Are you sure?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: clearDemoData },
              ]);
            }}
          >
            <Feather name="trash-2" size={16} color={colors.destructive} />
            <Text style={[styles.dangerText, { color: colors.destructive }]}>Clear All Data</Text>
          </TouchableOpacity>
        </Section>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>RepVault v1.1.0</Text>
          <Text style={[styles.footerSub, { color: colors.mutedForeground }]}>Personal Car Sales CRM</Text>
        </View>
      </ScrollView>

      <Modal visible={!!editingStep} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Edit Step</Text>
            <TouchableOpacity onPress={() => setEditingStep(null)}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
            <View style={styles.channelPicker}>
              {(['text', 'call', 'email'] as const).map((ch) => (
                <TouchableOpacity
                  key={ch}
                  onPress={() => setEditChannel(ch)}
                  style={[
                    styles.channelOption,
                    { backgroundColor: editChannel === ch ? colors.primary : colors.muted, borderColor: colors.border },
                  ]}
                >
                  <MaterialCommunityIcons name={CHANNEL_ICONS[ch] as any} size={16} color={editChannel === ch ? colors.primaryForeground : colors.mutedForeground} />
                  <Text style={[styles.channelOptionText, { color: editChannel === ch ? colors.primaryForeground : colors.mutedForeground }]}>{ch}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Day (after first contact)</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={editDay}
                onChangeText={setEditDay}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>
            <View>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                Message Template (use &#123;&#123;name&#125;&#125;, &#123;&#123;vehicle&#125;&#125;)
              </Text>
              <TextInput
                style={[styles.modalInput, styles.modalTextArea, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={editTemplate}
                onChangeText={setEditTemplate}
                placeholder="Hey {{name}}, just checking in on..."
                placeholderTextColor={colors.mutedForeground}
                multiline
                numberOfLines={5}
              />
            </View>
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={saveStep}>
              <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Save Step</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showOnboarding} animationType="slide">
        <OnboardingWizard onComplete={() => setShowOnboarding(false)} />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 14, marginTop: 2 },
  wizardBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  wizardBtnText: { fontSize: 13, fontWeight: '700' },
  scroll: { paddingHorizontal: 16, paddingTop: 16, gap: 16 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 14, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 11, fontWeight: '500' },
  section: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionDesc: { fontSize: 12, marginTop: -4, lineHeight: 18 },
  row2: { flexDirection: 'row', gap: 10 },
  fieldRow: { gap: 5 },
  fieldRowLabel: { fontSize: 12, fontWeight: '600' },
  fieldRowInput: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  fieldRowTextInput: { flex: 1, fontSize: 14 },
  fieldRowSuffix: { fontSize: 13, marginLeft: 4 },
  previewBox: { borderRadius: 10, borderWidth: 1, padding: 10 },
  previewText: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  saveBtn: { borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  saveBtnText: { fontSize: 14, fontWeight: '700' },
  seqTabs: { flexDirection: 'row', marginBottom: -4 },
  seqTab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, marginRight: 8 },
  seqTabText: { fontSize: 12, fontWeight: '600' },
  stepCard: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, padding: 10 },
  stepLeft: { gap: 4 },
  dayBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  dayText: { fontSize: 11, fontWeight: '700' },
  channelBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  channelText: { fontSize: 10, fontWeight: '500', textTransform: 'capitalize' },
  stepTemplate: { flex: 1, fontSize: 12, lineHeight: 17 },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingRowLeft: { gap: 2 },
  settingLabel: { fontSize: 15, fontWeight: '600' },
  settingDesc: { fontSize: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  apiKeyRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  apiKeyInput: { flex: 1, fontSize: 15 },
  hint: { fontSize: 12, marginTop: -4 },
  subLabel: { fontSize: 12, fontWeight: '700', marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  modelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10 },
  modelName: { fontSize: 14, fontWeight: '600' },
  dangerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 10, borderWidth: 1 },
  dangerText: { fontSize: 14, fontWeight: '600' },
  footer: { alignItems: 'center', paddingVertical: 12, gap: 4 },
  footerText: { fontSize: 13, fontWeight: '600' },
  footerSub: { fontSize: 12 },
  modal: { flex: 1 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  channelPicker: { flexDirection: 'row', gap: 10 },
  channelOption: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  channelOptionText: { fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
  modalInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  modalTextArea: { minHeight: 120, textAlignVertical: 'top' },
});
