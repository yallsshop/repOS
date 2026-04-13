import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { sendGeminiMessage } from '@/lib/gemini';

interface Props {
  onComplete: () => void;
}

const STEPS = [
  { title: "Welcome to RepVault", subtitle: "Let's personalize it for you", icon: 'car-key' },
  { title: "Your Commission Plan", subtitle: "We'll calculate accurate earnings for every deal", icon: 'cash-multiple' },
  { title: "Your Dealer Fees", subtitle: "Get true out-the-door prices automatically", icon: 'receipt' },
];

export default function OnboardingWizard({ onComplete }: Props) {
  const colors = useColors();
  const { settings, updateSettings, updateCommissionFormula, updateDealerFees, completeOnboarding } = useApp();

  const [step, setStep] = useState(0);
  const [repName, setRepName] = useState(settings.rep_name || '');
  const [dealershipName, setDealershipName] = useState(settings.dealership_name || '');

  const [frontPct, setFrontPct] = useState(String(settings.commission_formula.front_end_pct));
  const [backPct, setBackPct] = useState(String(settings.commission_formula.back_end_pct));
  const [mini, setMini] = useState(String(settings.commission_formula.mini_flat));
  const [pack, setPack] = useState(String(settings.commission_formula.pack_amount));

  const [docFee, setDocFee] = useState(String(settings.dealer_fees.doc_fee));
  const [titleFee, setTitleFee] = useState(String(settings.dealer_fees.title_fee));
  const [taxRate, setTaxRate] = useState(String(settings.dealer_fees.tax_rate));
  const [storePack, setStorePack] = useState(String(settings.dealer_fees.store_pack));

  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState('');

  async function handleAiParse() {
    if (!aiInput.trim() || !settings.gemini_api_key) {
      if (!settings.gemini_api_key) {
        Alert.alert('Add your Gemini API key in Settings first to use AI auto-fill.');
      }
      return;
    }
    setAiLoading(true);
    try {
      let prompt = '';
      if (step === 1) {
        prompt = `The user says: "${aiInput}". Extract commission plan details: front-end gross %, back-end/F&I %, mini flat $, pack $. Return JSON like: {"front_end_pct":25,"back_end_pct":5,"mini_flat":150,"pack_amount":500}. Only return valid JSON.`;
      } else {
        prompt = `The user says: "${aiInput}". Extract dealer fees: doc fee $, title fee $, tax rate %, store pack $. Return JSON like: {"doc_fee":399,"title_fee":150,"tax_rate":8.25,"store_pack":0}. Only return valid JSON.`;
      }

      const result = await sendGeminiMessage(
        settings.gemini_api_key,
        settings.preferred_gemini_model,
        [],
        prompt
      );

      const jsonMatch = result.match(/\{[^}]+\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (step === 1) {
          if (parsed.front_end_pct) setFrontPct(String(parsed.front_end_pct));
          if (parsed.back_end_pct) setBackPct(String(parsed.back_end_pct));
          if (parsed.mini_flat) setMini(String(parsed.mini_flat));
          if (parsed.pack_amount !== undefined) setPack(String(parsed.pack_amount));
          setAiMessage('Fields filled from your description. Review and adjust if needed.');
        } else {
          if (parsed.doc_fee) setDocFee(String(parsed.doc_fee));
          if (parsed.title_fee) setTitleFee(String(parsed.title_fee));
          if (parsed.tax_rate) setTaxRate(String(parsed.tax_rate));
          if (parsed.store_pack !== undefined) setStorePack(String(parsed.store_pack));
          setAiMessage('Fees filled from your description. Review and adjust if needed.');
        }
      } else {
        setAiMessage("Couldn't parse that — please fill in the fields manually.");
      }
    } catch {
      setAiMessage("AI parsing failed. Please fill in manually.");
    } finally {
      setAiLoading(false);
      setAiInput('');
    }
  }

  async function handleNext() {
    if (step === 0) {
      await updateSettings({ rep_name: repName.trim(), dealership_name: dealershipName.trim() });
      setStep(1);
    } else if (step === 1) {
      await updateCommissionFormula({
        front_end_pct: parseFloat(frontPct) || 25,
        back_end_pct: parseFloat(backPct) || 5,
        mini_flat: parseFloat(mini) || 150,
        pack_amount: parseFloat(pack) || 0,
      });
      setStep(2);
    } else {
      await updateDealerFees({
        doc_fee: parseFloat(docFee) || 0,
        title_fee: parseFloat(titleFee) || 0,
        tax_rate: parseFloat(taxRate) || 0,
        store_pack: parseFloat(storePack) || 0,
      });
      await completeOnboarding();
      onComplete();
    }
    setAiMessage('');
  }

  function handleSkip() {
    completeOnboarding();
    onComplete();
  }

  const isLast = step === 2;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.primary + '22', colors.background]}
        style={styles.gradient}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.inner}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.stepIndicator}>
            {STEPS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  { backgroundColor: i === step ? colors.primary : i < step ? colors.primary + '55' : colors.border },
                  i === step && styles.dotActive,
                ]}
              />
            ))}
          </View>

          <View style={[styles.iconWrap, { backgroundColor: colors.primary + '18' }]}>
            <MaterialCommunityIcons name={STEPS[step].icon as any} size={44} color={colors.primary} />
          </View>

          <Text style={[styles.title, { color: colors.foreground }]}>{STEPS[step].title}</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{STEPS[step].subtitle}</Text>

          {step === 0 && (
            <View style={styles.fields}>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Your Name</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={repName}
                  onChangeText={setRepName}
                  placeholder="e.g. Jake Martinez"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Dealership Name</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={dealershipName}
                  onChangeText={setDealershipName}
                  placeholder="e.g. Sunrise Toyota"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            </View>
          )}

          {step === 1 && (
            <View style={styles.fields}>
              {settings.gemini_api_key ? (
                <View style={[styles.aiBox, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                  <Text style={[styles.aiBoxTitle, { color: colors.primary }]}>
                    <MaterialCommunityIcons name="robot-outline" size={14} color={colors.primary} /> AI Auto-Fill
                  </Text>
                  <Text style={[styles.aiBoxHint, { color: colors.mutedForeground }]}>
                    Describe your plan in plain English — AI will fill the fields
                  </Text>
                  <View style={[styles.aiInputRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                    <TextInput
                      style={[styles.aiTextInput, { color: colors.foreground }]}
                      value={aiInput}
                      onChangeText={setAiInput}
                      placeholder="e.g. 25% front, 5% back, $150 mini, $500 pack"
                      placeholderTextColor={colors.mutedForeground}
                      multiline
                    />
                    <TouchableOpacity onPress={handleAiParse} disabled={aiLoading} style={[styles.aiSendBtn, { backgroundColor: colors.primary }]}>
                      {aiLoading
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Feather name="zap" size={16} color="#fff" />
                      }
                    </TouchableOpacity>
                  </View>
                  {aiMessage ? <Text style={[styles.aiMsg, { color: colors.success }]}>{aiMessage}</Text> : null}
                </View>
              ) : null}

              <View style={styles.row2}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Front-End %</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={frontPct}
                    onChangeText={setFrontPct}
                    keyboardType="decimal-pad"
                    placeholder="25"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Back-End %</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={backPct}
                    onChangeText={setBackPct}
                    keyboardType="decimal-pad"
                    placeholder="5"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
              </View>
              <View style={styles.row2}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Mini Flat ($)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={mini}
                    onChangeText={setMini}
                    keyboardType="decimal-pad"
                    placeholder="150"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Pack ($)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={pack}
                    onChangeText={setPack}
                    keyboardType="decimal-pad"
                    placeholder="500"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
              </View>
              <View style={[styles.formulaPreview, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '33' }]}>
                <Text style={[styles.formulaText, { color: colors.primary }]}>
                  Deal preview: $50K sale / $46K invoice → gross ${Math.max(0, 50000 - 46000 - (parseFloat(pack) || 0)).toLocaleString()} → commision ~${Math.max((Math.max(0, 50000 - 46000 - (parseFloat(pack) || 0)) * ((parseFloat(frontPct) || 25) / 100)), parseFloat(mini) || 150).toFixed(0)}
                </Text>
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.fields}>
              {settings.gemini_api_key ? (
                <View style={[styles.aiBox, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                  <Text style={[styles.aiBoxTitle, { color: colors.primary }]}>
                    <MaterialCommunityIcons name="robot-outline" size={14} color={colors.primary} /> AI Auto-Fill
                  </Text>
                  <Text style={[styles.aiBoxHint, { color: colors.mutedForeground }]}>
                    Describe your fees and AI will fill the fields
                  </Text>
                  <View style={[styles.aiInputRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                    <TextInput
                      style={[styles.aiTextInput, { color: colors.foreground }]}
                      value={aiInput}
                      onChangeText={setAiInput}
                      placeholder="e.g. $399 doc fee, $150 title, 8.25% tax"
                      placeholderTextColor={colors.mutedForeground}
                      multiline
                    />
                    <TouchableOpacity onPress={handleAiParse} disabled={aiLoading} style={[styles.aiSendBtn, { backgroundColor: colors.primary }]}>
                      {aiLoading
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Feather name="zap" size={16} color="#fff" />
                      }
                    </TouchableOpacity>
                  </View>
                  {aiMessage ? <Text style={[styles.aiMsg, { color: colors.success }]}>{aiMessage}</Text> : null}
                </View>
              ) : null}

              <View style={styles.row2}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Doc Fee ($)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={docFee}
                    onChangeText={setDocFee}
                    keyboardType="decimal-pad"
                    placeholder="399"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Title Fee ($)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={titleFee}
                    onChangeText={setTitleFee}
                    keyboardType="decimal-pad"
                    placeholder="150"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
              </View>
              <View style={styles.row2}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Tax Rate (%)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={taxRate}
                    onChangeText={setTaxRate}
                    keyboardType="decimal-pad"
                    placeholder="8.25"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Store Pack ($)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={storePack}
                    onChangeText={setStorePack}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[styles.nextBtn, { backgroundColor: colors.primary }]}
            onPress={handleNext}
            activeOpacity={0.85}
          >
            <Text style={[styles.nextBtnText, { color: colors.primaryForeground }]}>
              {isLast ? 'Finish Setup' : 'Next'}
            </Text>
            <Feather name={isLast ? 'check' : 'arrow-right'} size={18} color={colors.primaryForeground} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} onPress={handleSkip}>
            <Text style={[styles.skipText, { color: colors.mutedForeground }]}>Skip for now</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  gradient: { ...StyleSheet.absoluteFillObject },
  inner: { flex: 1 },
  scroll: {
    padding: 24,
    paddingTop: 80,
    paddingBottom: 60,
    alignItems: 'center',
    gap: 16,
  },
  stepIndicator: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 24,
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
  fields: {
    width: '100%',
    gap: 12,
  },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    width: '100%',
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  formulaPreview: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginTop: 4,
  },
  formulaText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  aiBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  aiBoxTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  aiBoxHint: {
    fontSize: 12,
  },
  aiInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  aiTextInput: {
    flex: 1,
    fontSize: 14,
    maxHeight: 80,
  },
  aiSendBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiMsg: {
    fontSize: 12,
    fontWeight: '500',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 32,
    width: '100%',
    marginTop: 8,
  },
  nextBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  skipBtn: {
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
