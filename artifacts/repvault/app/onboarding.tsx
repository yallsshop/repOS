import React, { useState, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { sendGeminiMessage, parseCommissionPlan, CommissionParseMessage } from '@/lib/gemini';
import { CommissionFormula } from '@/lib/supabase';

interface Props {
  onComplete: () => void;
}

const PLACES_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY || '';

const STEPS = [
  { title: 'Welcome to RepVault', subtitle: "Let's personalize it for you", icon: 'car-key' },
  { title: 'Your Commission Plan', subtitle: 'AI will learn your exact pay structure', icon: 'cash-multiple' },
  { title: 'Your Dealer Fees', subtitle: 'Get true out-the-door prices automatically', icon: 'receipt' },
];

interface PlaceSuggestion {
  place_id: string;
  description: string;
  structured_formatting: { main_text: string; secondary_text: string };
}

interface PlaceDetails {
  name: string;
  address: string;
  phone: string;
  website: string;
  placeId: string;
}

type CommissionMode = 'idle' | 'describe' | 'photo' | 'upload' | 'manual';
type ParseState = 'idle' | 'loading' | 'question' | 'parsed' | 'approved';

function formatFieldLabel(key: string): string {
  const map: Record<string, string> = {
    front_end_pct: 'Front-end Gross %',
    back_end_pct: 'Back-end / F&I %',
    mini_flat: 'Mini (minimum per deal)',
    pack_amount: 'Pack deduction',
    tier_bonuses: 'Tier bonuses',
    volume_bonuses: 'Volume bonuses',
    spiffs: 'Spiff bonuses',
    retro_pay: 'Retro pay',
    unit_bonus: 'Bonus per unit sold',
    house_deal_split: 'House deal split %',
  };
  return map[key] || key.replace(/_/g, ' ');
}

function formatFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (key === 'front_end_pct' || key === 'back_end_pct' || key === 'house_deal_split') {
    return `${value}%`;
  }
  if (key === 'mini_flat' || key === 'pack_amount' || key === 'unit_bonus') {
    return `$${value}`;
  }
  if (key === 'tier_bonuses' && Array.isArray(value)) {
    return (value as any[]).map((t) => `${t.units} units → $${t.bonus}`).join(', ');
  }
  if (key === 'volume_bonuses' && Array.isArray(value)) {
    return (value as any[]).map((v) => `${v.units}+ units → $${v.bonus_per_unit}/unit`).join(', ');
  }
  if (key === 'spiffs' && typeof value === 'object') {
    return Object.entries(value as Record<string, number>).map(([k, v]) => `${k}: $${v}`).join(', ');
  }
  if (key === 'retro_pay' && typeof value === 'object') {
    const rp = value as any;
    return `$${rp.amount} at ${rp.threshold_units} units`;
  }
  return String(value);
}

export default function OnboardingWizard({ onComplete }: Props) {
  const colors = useColors();
  const { settings, updateSettings, updateCommissionFormula, updateDealerFees, completeOnboarding } = useApp();

  const [step, setStep] = useState(0);

  const [repName, setRepName] = useState(settings.rep_name || '');
  const [dealershipQuery, setDealershipQuery] = useState(settings.dealership_name || '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceDetails | null>(
    settings.dealership_place_id
      ? { name: settings.dealership_name, address: settings.dealership_address, phone: settings.dealership_phone, website: settings.dealership_website, placeId: settings.dealership_place_id }
      : null
  );
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [commissionMode, setCommissionMode] = useState<CommissionMode>('idle');
  const [describeInput, setDescribeInput] = useState('');
  const [parseHistory, setParseHistory] = useState<CommissionParseMessage[]>([]);
  const [parseState, setParseState] = useState<ParseState>('idle');
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [questionReply, setQuestionReply] = useState('');
  const [parsedFormula, setParsedFormula] = useState<Partial<CommissionFormula> | null>(null);
  const [parsedRawJson, setParsedRawJson] = useState('');

  const [frontPct, setFrontPct] = useState(String(settings.commission_formula.front_end_pct));
  const [backPct, setBackPct] = useState(String(settings.commission_formula.back_end_pct));
  const [mini, setMini] = useState(String(settings.commission_formula.mini_flat));
  const [pack, setPack] = useState(String(settings.commission_formula.pack_amount));

  const [docFee, setDocFee] = useState(String(settings.dealer_fees.doc_fee));
  const [titleFee, setTitleFee] = useState(String(settings.dealer_fees.title_fee));
  const [taxRate, setTaxRate] = useState(String(settings.dealer_fees.tax_rate));
  const [storePack, setStorePack] = useState(String(settings.dealer_fees.store_pack));

  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState('');

  const fetchSuggestions = useCallback(async (query: string) => {
    if (!PLACES_API_KEY || query.length < 2) {
      setSuggestions([]);
      return;
    }
    setSuggestionsLoading(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&types=establishment&key=${PLACES_API_KEY}`;
      const resp = await fetch(url);
      const data = await resp.json();
      setSuggestions(data.predictions || []);
    } catch {
      setSuggestions([]);
    } finally {
      setSuggestionsLoading(false);
    }
  }, []);

  const handleDealershipInput = (text: string) => {
    setDealershipQuery(text);
    setSelectedPlace(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(text), 350);
  };

  const handleSelectPlace = async (suggestion: PlaceSuggestion) => {
    setSuggestions([]);
    setDealershipQuery(suggestion.structured_formatting.main_text);
    setSuggestionsLoading(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${suggestion.place_id}&fields=formatted_address,formatted_phone_number,website,name&key=${PLACES_API_KEY}`;
      const resp = await fetch(url);
      const data = await resp.json();
      const r = data.result || {};
      const details: PlaceDetails = {
        name: suggestion.structured_formatting.main_text,
        address: r.formatted_address || '',
        phone: r.formatted_phone_number || '',
        website: r.website || '',
        placeId: suggestion.place_id,
      };
      setSelectedPlace(details);
    } catch {
      setSelectedPlace({ name: suggestion.structured_formatting.main_text, address: '', phone: '', website: '', placeId: suggestion.place_id });
    } finally {
      setSuggestionsLoading(false);
    }
  };

  async function runParse(input: string, history: CommissionParseMessage[], imageBase64?: string, imageMimeType?: string) {
    if (!settings.gemini_api_key) {
      Alert.alert('Gemini API key required', 'Add your API key in Settings to use AI plan parsing.');
      return;
    }
    setParseState('loading');
    try {
      const result = await parseCommissionPlan(settings.gemini_api_key, input, history, imageBase64, imageMimeType);
      const newHistory: CommissionParseMessage[] = [...history, { role: 'user', text: input }];
      if (result.type === 'question') {
        newHistory.push({ role: 'model', text: result.question! });
        setParseHistory(newHistory);
        setCurrentQuestion(result.question!);
        setParseState('question');
      } else {
        newHistory.push({ role: 'model', text: result.rawJson || '{}' });
        setParseHistory(newHistory);
        setParsedFormula(result.formula as Partial<CommissionFormula>);
        setParsedRawJson(result.rawJson || '{}');
        setParseState('parsed');
      }
    } catch (e: any) {
      Alert.alert('Parse error', e?.message || 'Could not analyze the plan. Please try again or enter manually.');
      setParseState('idle');
    }
  }

  async function handleDescribeAnalyze() {
    if (!describeInput.trim()) return;
    await runParse(describeInput, parseHistory);
  }

  async function handleAnswerQuestion() {
    if (!questionReply.trim()) return;
    const reply = questionReply.trim();
    setQuestionReply('');
    await runParse(reply, parseHistory);
  }

  async function handleTakePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Camera permission needed', 'Please allow camera access to take a photo of your pay plan.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.85,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const base64 = asset.base64 || '';
    const mimeType = asset.mimeType || 'image/jpeg';
    setCommissionMode('photo');
    await runParse('Please analyze this pay plan photo and extract my commission structure.', [], base64, mimeType);
  }

  async function handleUploadFile() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const mimeType = asset.mimeType || 'application/pdf';
      let base64 = '';
      if (asset.uri) {
        base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: 'base64' as any });
      }
      if (!base64) {
        Alert.alert('Could not read file', 'Please try a different file or use the photo option.');
        return;
      }
      setCommissionMode('upload');
      await runParse('Please analyze this pay plan document and extract my commission structure.', [], base64, mimeType);
    } catch (e: any) {
      Alert.alert('Upload failed', e?.message || 'Could not open file picker.');
    }
  }

  function handleApproveParsed() {
    if (parsedFormula) {
      const base = settings.commission_formula;
      const merged: CommissionFormula = {
        ...base,
        ...(parsedFormula.front_end_pct !== undefined ? { front_end_pct: parsedFormula.front_end_pct as number } : {}),
        ...(parsedFormula.back_end_pct !== undefined ? { back_end_pct: parsedFormula.back_end_pct as number } : {}),
        ...(parsedFormula.mini_flat !== undefined ? { mini_flat: parsedFormula.mini_flat as number } : {}),
        ...(parsedFormula.pack_amount !== undefined ? { pack_amount: parsedFormula.pack_amount as number } : {}),
        ...(parsedFormula.tier_bonuses !== undefined ? { tier_bonuses: parsedFormula.tier_bonuses as any[] } : {}),
        ...(parsedFormula.volume_bonuses !== undefined ? { volume_bonuses: parsedFormula.volume_bonuses as any[] } : {}),
        ...(parsedFormula.spiffs !== undefined ? { spiffs: parsedFormula.spiffs as any } : {}),
        ...(parsedFormula.retro_pay !== undefined ? { retro_pay: parsedFormula.retro_pay as any } : {}),
        ...(parsedFormula.unit_bonus !== undefined ? { unit_bonus: parsedFormula.unit_bonus as number } : {}),
        ...(parsedFormula.house_deal_split !== undefined ? { house_deal_split: parsedFormula.house_deal_split as number } : {}),
      };
      updateCommissionFormula(merged);
    }
    setParseState('approved');
  }

  function handleEditManually() {
    if (parsedFormula) {
      if (parsedFormula.front_end_pct !== undefined) setFrontPct(String(parsedFormula.front_end_pct));
      if (parsedFormula.back_end_pct !== undefined) setBackPct(String(parsedFormula.back_end_pct));
      if (parsedFormula.mini_flat !== undefined) setMini(String(parsedFormula.mini_flat));
      if (parsedFormula.pack_amount !== undefined) setPack(String(parsedFormula.pack_amount));
    }
    setCommissionMode('manual');
    setParseState('idle');
  }

  async function handleAiParseForFees() {
    if (!describeInput.trim() || !settings.gemini_api_key) {
      if (!settings.gemini_api_key) Alert.alert('Add your Gemini API key in Settings first.');
      return;
    }
    setAiLoading(true);
    try {
      const prompt = `The user says: "${describeInput}". Extract dealer fees: doc fee $, title fee $, tax rate %, store pack $. Return JSON like: {"doc_fee":399,"title_fee":150,"tax_rate":8.25,"store_pack":0}. Only return valid JSON.`;
      const result = await sendGeminiMessage(settings.gemini_api_key, settings.preferred_gemini_model, [], prompt);
      const jsonMatch = result.match(/\{[^}]+\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.doc_fee) setDocFee(String(parsed.doc_fee));
        if (parsed.title_fee) setTitleFee(String(parsed.title_fee));
        if (parsed.tax_rate) setTaxRate(String(parsed.tax_rate));
        if (parsed.store_pack !== undefined) setStorePack(String(parsed.store_pack));
        setAiMessage('Fees filled from your description. Review and adjust if needed.');
      } else {
        setAiMessage("Couldn't parse that — please fill in the fields manually.");
      }
    } catch {
      setAiMessage('AI parsing failed. Please fill in manually.');
    } finally {
      setAiLoading(false);
      setDescribeInput('');
    }
  }

  async function handleNext() {
    if (step === 0) {
      const updates: any = {
        rep_name: repName.trim(),
        dealership_name: PLACES_API_KEY && selectedPlace ? selectedPlace.name : dealershipQuery.trim(),
      };
      if (selectedPlace) {
        updates.dealership_address = selectedPlace.address;
        updates.dealership_phone = selectedPlace.phone;
        updates.dealership_website = selectedPlace.website;
        updates.dealership_place_id = selectedPlace.placeId;
      }
      await updateSettings(updates);
      setStep(1);
    } else if (step === 1) {
      if (commissionMode === 'manual') {
        await updateCommissionFormula({
          front_end_pct: parseFloat(frontPct) || 25,
          back_end_pct: parseFloat(backPct) || 5,
          mini_flat: parseFloat(mini) || 150,
          pack_amount: parseFloat(pack) || 0,
        });
      } else if (parseState === 'parsed' && parsedFormula) {
        handleApproveParsed();
      } else if (parseState === 'idle' && commissionMode === 'idle') {
      }
      setStep(2);
      setAiMessage('');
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
  }

  function handleSkip() {
    completeOnboarding();
    onComplete();
  }

  const isLast = step === 2;
  const canProceedStep1 = commissionMode === 'idle' || commissionMode === 'manual' || parseState === 'approved' || parseState === 'parsed';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient colors={[colors.primary + '22', colors.background]} style={styles.gradient} />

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
                <Text style={[styles.label, { color: colors.mutedForeground }]}>
                  Dealership {PLACES_API_KEY ? '— search by name' : '— name'}
                </Text>

                {PLACES_API_KEY ? (
                  <>
                    <View style={[styles.searchRow, { backgroundColor: colors.card, borderColor: selectedPlace ? colors.primary : colors.border }]}>
                      <Feather name="search" size={16} color={colors.mutedForeground} style={{ marginLeft: 12 }} />
                      <TextInput
                        style={[styles.searchInput, { color: colors.foreground }]}
                        value={dealershipQuery}
                        onChangeText={handleDealershipInput}
                        placeholder="e.g. Sunrise Toyota"
                        placeholderTextColor={colors.mutedForeground}
                        autoCorrect={false}
                      />
                      {suggestionsLoading && <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 12 }} />}
                      {selectedPlace && !suggestionsLoading && (
                        <Feather name="check-circle" size={18} color={colors.success} style={{ marginRight: 12 }} />
                      )}
                    </View>

                    {suggestions.length > 0 && (
                      <View style={[styles.suggestionList, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        {suggestions.slice(0, 5).map((s) => (
                          <TouchableOpacity
                            key={s.place_id}
                            style={[styles.suggestionItem, { borderBottomColor: colors.border }]}
                            onPress={() => handleSelectPlace(s)}
                          >
                            <Feather name="map-pin" size={14} color={colors.mutedForeground} />
                            <View style={{ flex: 1, marginLeft: 8 }}>
                              <Text style={[styles.suggestionMain, { color: colors.foreground }]}>
                                {s.structured_formatting.main_text}
                              </Text>
                              <Text style={[styles.suggestionSub, { color: colors.mutedForeground }]}>
                                {s.structured_formatting.secondary_text}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    {selectedPlace && (
                      <View style={[styles.placeChips, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '30' }]}>
                        {selectedPlace.address ? (
                          <View style={styles.chip}>
                            <Feather name="map-pin" size={12} color={colors.primary} />
                            <Text style={[styles.chipText, { color: colors.foreground }]} numberOfLines={1}>{selectedPlace.address}</Text>
                          </View>
                        ) : null}
                        {selectedPlace.phone ? (
                          <View style={styles.chip}>
                            <Feather name="phone" size={12} color={colors.primary} />
                            <Text style={[styles.chipText, { color: colors.foreground }]}>{selectedPlace.phone}</Text>
                          </View>
                        ) : null}
                        {selectedPlace.website ? (
                          <View style={styles.chip}>
                            <Feather name="globe" size={12} color={colors.primary} />
                            <Text style={[styles.chipText, { color: colors.foreground }]} numberOfLines={1}>{selectedPlace.website}</Text>
                          </View>
                        ) : null}
                      </View>
                    )}
                  </>
                ) : (
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                    value={dealershipQuery}
                    onChangeText={setDealershipQuery}
                    placeholder="e.g. Sunrise Toyota"
                    placeholderTextColor={colors.mutedForeground}
                  />
                )}
              </View>

              {!PLACES_API_KEY && (
                <View style={[styles.infoBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Feather name="info" size={13} color={colors.mutedForeground} />
                  <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
                    Add a Google Places API key to enable smart dealership lookup with address, phone, and website auto-fill.
                  </Text>
                </View>
              )}
            </View>
          )}

          {step === 1 && (
            <View style={styles.fields}>
              {commissionMode === 'idle' && (
                <>
                  <Text style={[styles.modeLabel, { color: colors.mutedForeground }]}>
                    How would you like to set up your commission plan?
                  </Text>
                  {settings.gemini_api_key ? (
                    <View style={styles.modeGrid}>
                      <TouchableOpacity
                        style={[styles.modeTile, { backgroundColor: colors.card, borderColor: colors.primary + '44' }]}
                        onPress={() => setCommissionMode('describe')}
                      >
                        <MaterialCommunityIcons name="text-box-outline" size={28} color={colors.primary} />
                        <Text style={[styles.modeTileTitle, { color: colors.foreground }]}>Describe it</Text>
                        <Text style={[styles.modeTileSub, { color: colors.mutedForeground }]}>Type or paste your plan in plain English</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.modeTile, { backgroundColor: colors.card, borderColor: colors.primary + '44' }]}
                        onPress={handleTakePhoto}
                      >
                        <MaterialCommunityIcons name="camera-outline" size={28} color={colors.primary} />
                        <Text style={[styles.modeTileTitle, { color: colors.foreground }]}>Take a photo</Text>
                        <Text style={[styles.modeTileSub, { color: colors.mutedForeground }]}>Snap your pay plan sheet</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.modeTile, { backgroundColor: colors.card, borderColor: colors.primary + '44' }]}
                        onPress={handleUploadFile}
                      >
                        <MaterialCommunityIcons name="file-upload-outline" size={28} color={colors.primary} />
                        <Text style={[styles.modeTileTitle, { color: colors.foreground }]}>Upload file</Text>
                        <Text style={[styles.modeTileSub, { color: colors.mutedForeground }]}>Image or PDF of your plan</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.modeTile, { backgroundColor: colors.card, borderColor: colors.border }]}
                        onPress={() => setCommissionMode('manual')}
                      >
                        <MaterialCommunityIcons name="pencil-outline" size={28} color={colors.mutedForeground} />
                        <Text style={[styles.modeTileTitle, { color: colors.foreground }]}>Enter manually</Text>
                        <Text style={[styles.modeTileSub, { color: colors.mutedForeground }]}>Type in each field yourself</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <View style={[styles.infoBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Feather name="zap" size={13} color={colors.warning} />
                        <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
                          Add your Gemini API key in Settings to unlock AI plan parsing (photo, upload, describe). Continue manually for now.
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.manualBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                        onPress={() => setCommissionMode('manual')}
                      >
                        <MaterialCommunityIcons name="pencil-outline" size={20} color={colors.primary} />
                        <Text style={[styles.manualBtnText, { color: colors.primary }]}>Enter manually</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </>
              )}

              {commissionMode === 'describe' && parseState === 'idle' && (
                <View style={[styles.aiBox, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                  <View style={styles.aiBoxHeader}>
                    <MaterialCommunityIcons name="robot-outline" size={16} color={colors.primary} />
                    <Text style={[styles.aiBoxTitle, { color: colors.primary }]}>Describe your pay plan</Text>
                  </View>
                  <Text style={[styles.aiBoxHint, { color: colors.mutedForeground }]}>
                    Use plain English — e.g. "25% front, 5% back, $150 mini, $500 pack. $100 bonus per unit over 10, $200 at 15. $200 spiff on all trucks."
                  </Text>
                  <TextInput
                    style={[styles.describeInput, { backgroundColor: colors.muted, color: colors.foreground, borderColor: colors.border }]}
                    value={describeInput}
                    onChangeText={setDescribeInput}
                    placeholder="Describe your full commission plan here..."
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={5}
                    textAlignVertical="top"
                  />
                  <View style={styles.aiActionRow}>
                    <TouchableOpacity style={[styles.backBtn, { borderColor: colors.border }]} onPress={() => setCommissionMode('idle')}>
                      <Text style={[styles.backBtnText, { color: colors.mutedForeground }]}>Back</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.analyzeBtn, { backgroundColor: colors.primary }]}
                      onPress={handleDescribeAnalyze}
                      disabled={!describeInput.trim()}
                    >
                      <Feather name="zap" size={16} color={colors.primaryForeground} />
                      <Text style={[styles.analyzeBtnText, { color: colors.primaryForeground }]}>Analyze Plan</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {(parseState === 'loading') && (
                <View style={[styles.loadingBox, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={[styles.loadingText, { color: colors.foreground }]}>Analyzing your pay plan...</Text>
                  <Text style={[styles.loadingSub, { color: colors.mutedForeground }]}>Gemini AI is reading your commission structure</Text>
                </View>
              )}

              {parseState === 'question' && (
                <View style={[styles.chatBox, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                  <View style={styles.aiBoxHeader}>
                    <MaterialCommunityIcons name="robot-outline" size={16} color={colors.primary} />
                    <Text style={[styles.aiBoxTitle, { color: colors.primary }]}>AI needs clarification</Text>
                  </View>
                  <View style={[styles.questionBubble, { backgroundColor: colors.primary + '18' }]}>
                    <Text style={[styles.questionText, { color: colors.foreground }]}>{currentQuestion}</Text>
                  </View>
                  <TextInput
                    style={[styles.replyInput, { backgroundColor: colors.muted, color: colors.foreground, borderColor: colors.border }]}
                    value={questionReply}
                    onChangeText={setQuestionReply}
                    placeholder="Your answer..."
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    autoFocus
                  />
                  <TouchableOpacity
                    style={[styles.analyzeBtn, { backgroundColor: colors.primary }]}
                    onPress={handleAnswerQuestion}
                    disabled={!questionReply.trim()}
                  >
                    <Feather name="send" size={16} color={colors.primaryForeground} />
                    <Text style={[styles.analyzeBtnText, { color: colors.primaryForeground }]}>Send Answer</Text>
                  </TouchableOpacity>
                </View>
              )}

              {parseState === 'parsed' && parsedFormula && (
                <View style={[styles.parsedBox, { backgroundColor: colors.card, borderColor: colors.success + '44' }]}>
                  <View style={styles.aiBoxHeader}>
                    <Feather name="check-circle" size={16} color={colors.success} />
                    <Text style={[styles.aiBoxTitle, { color: colors.success }]}>Plan parsed — does this look right?</Text>
                  </View>
                  {Object.entries(parsedFormula)
                    .filter(([, v]) => v !== undefined && v !== null)
                    .map(([key, value]) => (
                      <View key={key} style={[styles.parsedRow, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.parsedKey, { color: colors.mutedForeground }]}>{formatFieldLabel(key)}</Text>
                        <Text style={[styles.parsedVal, { color: colors.foreground }]}>{formatFieldValue(key, value)}</Text>
                      </View>
                    ))}
                  <View style={styles.parsedActions}>
                    <TouchableOpacity
                      style={[styles.editBtn, { borderColor: colors.border }]}
                      onPress={handleEditManually}
                    >
                      <Feather name="edit-2" size={14} color={colors.mutedForeground} />
                      <Text style={[styles.editBtnText, { color: colors.mutedForeground }]}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.approveBtn, { backgroundColor: colors.success }]}
                      onPress={handleApproveParsed}
                    >
                      <Feather name="check" size={16} color="#fff" />
                      <Text style={styles.approveBtnText}>Looks right!</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {parseState === 'approved' && (
                <View style={[styles.approvedBanner, { backgroundColor: colors.success + '18', borderColor: colors.success + '44' }]}>
                  <Feather name="check-circle" size={22} color={colors.success} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.approvedTitle, { color: colors.success }]}>Commission plan saved!</Text>
                    <Text style={[styles.approvedSub, { color: colors.mutedForeground }]}>Tap Next to continue with dealer fees.</Text>
                  </View>
                </View>
              )}

              {commissionMode === 'manual' && (
                <View style={{ gap: 10 }}>
                  <View style={styles.aiBoxHeader}>
                    <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.mutedForeground} />
                    <Text style={[styles.aiBoxTitle, { color: colors.mutedForeground }]}>Manual entry</Text>
                    <TouchableOpacity onPress={() => { setCommissionMode('idle'); setParseState('idle'); }}>
                      <Feather name="x" size={16} color={colors.mutedForeground} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.row2}>
                    <View style={[styles.field, { flex: 1 }]}>
                      <Text style={[styles.label, { color: colors.mutedForeground }]}>Front-End %</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                        value={frontPct} onChangeText={setFrontPct} keyboardType="decimal-pad" placeholder="25" placeholderTextColor={colors.mutedForeground}
                      />
                    </View>
                    <View style={[styles.field, { flex: 1 }]}>
                      <Text style={[styles.label, { color: colors.mutedForeground }]}>Back-End %</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                        value={backPct} onChangeText={setBackPct} keyboardType="decimal-pad" placeholder="5" placeholderTextColor={colors.mutedForeground}
                      />
                    </View>
                  </View>
                  <View style={styles.row2}>
                    <View style={[styles.field, { flex: 1 }]}>
                      <Text style={[styles.label, { color: colors.mutedForeground }]}>Mini Flat ($)</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                        value={mini} onChangeText={setMini} keyboardType="decimal-pad" placeholder="150" placeholderTextColor={colors.mutedForeground}
                      />
                    </View>
                    <View style={[styles.field, { flex: 1 }]}>
                      <Text style={[styles.label, { color: colors.mutedForeground }]}>Pack ($)</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                        value={pack} onChangeText={setPack} keyboardType="decimal-pad" placeholder="500" placeholderTextColor={colors.mutedForeground}
                      />
                    </View>
                  </View>
                  <View style={[styles.formulaPreview, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '33' }]}>
                    <Text style={[styles.formulaText, { color: colors.primary }]}>
                      Preview: $50K sale / $46K invoice → gross ${Math.max(0, 50000 - 46000 - (parseFloat(pack) || 0)).toLocaleString()} → ~${Math.max((Math.max(0, 50000 - 46000 - (parseFloat(pack) || 0)) * ((parseFloat(frontPct) || 25) / 100)), parseFloat(mini) || 150).toFixed(0)}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {step === 2 && (
            <View style={styles.fields}>
              {settings.gemini_api_key ? (
                <View style={[styles.aiBox, { backgroundColor: colors.card, borderColor: colors.primary + '33' }]}>
                  <View style={styles.aiBoxHeader}>
                    <MaterialCommunityIcons name="robot-outline" size={14} color={colors.primary} />
                    <Text style={[styles.aiBoxTitle, { color: colors.primary }]}>AI Auto-Fill</Text>
                  </View>
                  <Text style={[styles.aiBoxHint, { color: colors.mutedForeground }]}>
                    Describe your fees — AI will fill the fields
                  </Text>
                  <View style={[styles.aiInputRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                    <TextInput
                      style={[styles.aiTextInput, { color: colors.foreground }]}
                      value={describeInput}
                      onChangeText={setDescribeInput}
                      placeholder="e.g. $399 doc fee, $150 title, 8.25% tax"
                      placeholderTextColor={colors.mutedForeground}
                      multiline
                    />
                    <TouchableOpacity onPress={handleAiParseForFees} disabled={aiLoading} style={[styles.aiSendBtn, { backgroundColor: colors.primary }]}>
                      {aiLoading ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="zap" size={16} color="#fff" />}
                    </TouchableOpacity>
                  </View>
                  {aiMessage ? <Text style={[styles.aiMsg, { color: colors.success }]}>{aiMessage}</Text> : null}
                </View>
              ) : null}

              <View style={styles.row2}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Doc Fee ($)</Text>
                  <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]} value={docFee} onChangeText={setDocFee} keyboardType="decimal-pad" placeholder="399" placeholderTextColor={colors.mutedForeground} />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Title Fee ($)</Text>
                  <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]} value={titleFee} onChangeText={setTitleFee} keyboardType="decimal-pad" placeholder="150" placeholderTextColor={colors.mutedForeground} />
                </View>
              </View>
              <View style={styles.row2}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Tax Rate (%)</Text>
                  <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]} value={taxRate} onChangeText={setTaxRate} keyboardType="decimal-pad" placeholder="8.25" placeholderTextColor={colors.mutedForeground} />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Store Pack ($)</Text>
                  <TextInput style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]} value={storePack} onChangeText={setStorePack} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.mutedForeground} />
                </View>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.nextBtn,
              { backgroundColor: colors.primary },
              step === 1 && !canProceedStep1 && { opacity: 0.4 },
            ]}
            onPress={handleNext}
            activeOpacity={0.85}
            disabled={step === 1 && !canProceedStep1}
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
  scroll: { padding: 24, paddingTop: 80, paddingBottom: 60, alignItems: 'center', gap: 16 },
  stepIndicator: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { width: 24 },
  iconWrap: { width: 88, height: 88, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  subtitle: { fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  fields: { width: '100%', gap: 12 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, width: '100%' },
  row2: { flexDirection: 'row', gap: 10 },
  formulaPreview: { borderRadius: 10, borderWidth: 1, padding: 12, marginTop: 4 },
  formulaText: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1.5, height: 48, gap: 8 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  suggestionList: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  suggestionItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  suggestionMain: { fontSize: 14, fontWeight: '600' },
  suggestionSub: { fontSize: 12, marginTop: 2 },
  placeChips: { borderRadius: 10, borderWidth: 1, padding: 10, gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipText: { fontSize: 12, flex: 1 },
  infoBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 10, borderWidth: 1, padding: 12 },
  infoText: { fontSize: 12, flex: 1, lineHeight: 17 },
  modeLabel: { fontSize: 14, fontWeight: '500', textAlign: 'center', marginBottom: 4 },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modeTile: { width: '47.5%', borderRadius: 14, borderWidth: 1.5, padding: 16, gap: 6, alignItems: 'flex-start' },
  modeTileTitle: { fontSize: 14, fontWeight: '700' },
  modeTileSub: { fontSize: 12, lineHeight: 16 },
  manualBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, paddingVertical: 14 },
  manualBtnText: { fontSize: 15, fontWeight: '600' },
  aiBox: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  aiBoxHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiBoxTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  aiBoxHint: { fontSize: 12, lineHeight: 17 },
  describeInput: { borderRadius: 10, borderWidth: 1, padding: 12, fontSize: 14, minHeight: 110, lineHeight: 20 },
  replyInput: { borderRadius: 10, borderWidth: 1, padding: 12, fontSize: 14, minHeight: 60, lineHeight: 20 },
  aiInputRow: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  aiTextInput: { flex: 1, fontSize: 14, maxHeight: 80 },
  aiSendBtn: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  aiMsg: { fontSize: 12, fontWeight: '500' },
  aiActionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  backBtn: { flex: 1, borderRadius: 10, borderWidth: 1, paddingVertical: 10, alignItems: 'center' },
  backBtnText: { fontSize: 14, fontWeight: '600' },
  analyzeBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, paddingVertical: 10 },
  analyzeBtnText: { fontSize: 14, fontWeight: '700' },
  loadingBox: { borderRadius: 12, borderWidth: 1, padding: 32, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 16, fontWeight: '700' },
  loadingSub: { fontSize: 13, textAlign: 'center' },
  chatBox: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 10 },
  questionBubble: { borderRadius: 10, padding: 12 },
  questionText: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  parsedBox: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 0 },
  parsedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 8 },
  parsedKey: { fontSize: 13, fontWeight: '500', flex: 1 },
  parsedVal: { fontSize: 13, fontWeight: '700', textAlign: 'right', flex: 1 },
  parsedActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  editBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, borderWidth: 1, paddingVertical: 10 },
  editBtnText: { fontSize: 14, fontWeight: '600' },
  approveBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, paddingVertical: 10 },
  approveBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  approvedBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, padding: 14 },
  approvedTitle: { fontSize: 15, fontWeight: '700' },
  approvedSub: { fontSize: 12, marginTop: 2 },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 32, width: '100%', marginTop: 8 },
  nextBtnText: { fontSize: 16, fontWeight: '700' },
  skipBtn: { paddingVertical: 8 },
  skipText: { fontSize: 14, fontWeight: '500' },
});
