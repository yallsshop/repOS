import React, { useState, useRef, useCallback, useEffect } from 'react';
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
import { CommissionFormula, VolumeBonus, RetroPay, TierBonus } from '@/lib/supabase';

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
type ParseState = 'idle' | 'loading' | 'question' | 'parsed' | 'editing' | 'approved';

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
  if (key === 'front_end_pct' || key === 'back_end_pct' || key === 'house_deal_split') return `${value}%`;
  if (key === 'mini_flat' || key === 'pack_amount' || key === 'unit_bonus') return `$${value}`;
  if (key === 'tier_bonuses' && Array.isArray(value)) {
    return (value as TierBonus[]).map((t) => `${t.units} units → $${t.bonus}`).join(', ');
  }
  if (key === 'volume_bonuses' && Array.isArray(value)) {
    return (value as VolumeBonus[]).map((v) => `${v.units}+ units → $${v.bonus_per_unit}/unit`).join(', ');
  }
  if (key === 'spiffs' && typeof value === 'object' && value !== null) {
    return Object.entries(value as Record<string, number>).map(([k, v]) => `${k}: $${v}`).join(', ');
  }
  if (key === 'retro_pay' && typeof value === 'object' && value !== null) {
    const rp = value as RetroPay;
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

  useEffect(() => {
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, []);

  const [commissionMode, setCommissionMode] = useState<CommissionMode>('idle');
  const [describeInput, setDescribeInput] = useState('');
  const [parseHistory, setParseHistory] = useState<CommissionParseMessage[]>([]);
  const [parseState, setParseState] = useState<ParseState>('idle');
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [questionReply, setQuestionReply] = useState('');
  const [parsedFormula, setParsedFormula] = useState<Partial<CommissionFormula> | null>(null);
  const [capturedImageBase64, setCapturedImageBase64] = useState('');
  const [capturedImageMimeType, setCapturedImageMimeType] = useState('');

  const [editFrontPct, setEditFrontPct] = useState('');
  const [editBackPct, setEditBackPct] = useState('');
  const [editMini, setEditMini] = useState('');
  const [editPack, setEditPack] = useState('');
  const [editUnitBonus, setEditUnitBonus] = useState('');
  const [editHouseSplit, setEditHouseSplit] = useState('');
  const [editAdvancedJson, setEditAdvancedJson] = useState('');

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
    if (!PLACES_API_KEY || query.length < 2) { setSuggestions([]); return; }
    setSuggestionsLoading(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&types=establishment&key=${PLACES_API_KEY}`;
      const resp = await fetch(url);
      const data = await resp.json();
      if (data.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
        setSuggestions([]);
      } else {
        setSuggestions(data.predictions || []);
      }
    } catch { setSuggestions([]); } finally { setSuggestionsLoading(false); }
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
      if (data.status && data.status !== 'OK') {
        setSelectedPlace({ name: suggestion.structured_formatting.main_text, address: '', phone: '', website: '', placeId: suggestion.place_id });
      } else {
        const r = data.result || {};
        setSelectedPlace({
          name: suggestion.structured_formatting.main_text,
          address: r.formatted_address || '',
          phone: r.formatted_phone_number || '',
          website: r.website || '',
          placeId: suggestion.place_id,
        });
      }
    } catch {
      setSelectedPlace({ name: suggestion.structured_formatting.main_text, address: '', phone: '', website: '', placeId: suggestion.place_id });
    } finally { setSuggestionsLoading(false); }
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
        setParseState('parsed');
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not analyze the plan.';
      Alert.alert('Parse error', `${msg} Please try again or enter manually.`);
      setParseState('idle');
      setCommissionMode('idle');
    }
  }

  function resetParseSession() {
    setParseHistory([]);
    setCurrentQuestion('');
    setQuestionReply('');
    setParsedFormula(null);
    setCapturedImageBase64('');
    setCapturedImageMimeType('');
    setParseState('idle');
  }

  async function handleDescribeAnalyze() {
    if (!describeInput.trim()) return;
    await runParse(describeInput, parseHistory);
  }

  async function handleAnswerQuestion() {
    if (!questionReply.trim()) return;
    const reply = questionReply.trim();
    setQuestionReply('');
    await runParse(
      reply,
      parseHistory,
      capturedImageBase64 || undefined,
      capturedImageMimeType || undefined,
    );
  }

  async function handleTakePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Camera permission needed', 'Please allow camera access to take a photo of your pay plan.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.85, allowsEditing: false });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const base64 = asset.base64 || '';
    const mimeType = asset.mimeType || 'image/jpeg';
    setCapturedImageBase64(base64);
    setCapturedImageMimeType(mimeType);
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
        base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: 'base64' });
      }
      if (!base64) {
        Alert.alert('Could not read file', 'Please try a different file or use the photo option.');
        return;
      }
      setCapturedImageBase64(base64);
      setCapturedImageMimeType(mimeType);
      setCommissionMode('upload');
      await runParse('Please analyze this pay plan document and extract my commission structure.', [], base64, mimeType);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not open file picker.';
      Alert.alert('Upload failed', msg);
    }
  }

  async function handleApproveParsed() {
    if (!parsedFormula) return;
    const base = settings.commission_formula;
    const toNum = (v: unknown): number | undefined => {
      if (v === undefined || v === null) return undefined;
      const n = typeof v === 'number' ? v : parseFloat(String(v));
      return isFinite(n) ? n : undefined;
    };
    const merged: CommissionFormula = {
      ...base,
      ...(toNum(parsedFormula.front_end_pct) !== undefined ? { front_end_pct: toNum(parsedFormula.front_end_pct)! } : {}),
      ...(toNum(parsedFormula.back_end_pct) !== undefined ? { back_end_pct: toNum(parsedFormula.back_end_pct)! } : {}),
      ...(toNum(parsedFormula.mini_flat) !== undefined ? { mini_flat: toNum(parsedFormula.mini_flat)! } : {}),
      ...(toNum(parsedFormula.pack_amount) !== undefined ? { pack_amount: toNum(parsedFormula.pack_amount)! } : {}),
      ...(toNum(parsedFormula.unit_bonus) !== undefined ? { unit_bonus: toNum(parsedFormula.unit_bonus)! } : {}),
      ...(toNum(parsedFormula.house_deal_split) !== undefined ? { house_deal_split: toNum(parsedFormula.house_deal_split)! } : {}),
      ...(Array.isArray(parsedFormula.tier_bonuses) ? { tier_bonuses: parsedFormula.tier_bonuses } : {}),
      ...(Array.isArray(parsedFormula.volume_bonuses) ? { volume_bonuses: parsedFormula.volume_bonuses } : {}),
      ...(parsedFormula.spiffs && typeof parsedFormula.spiffs === 'object' && !Array.isArray(parsedFormula.spiffs) ? { spiffs: parsedFormula.spiffs } : {}),
      ...(parsedFormula.retro_pay && typeof parsedFormula.retro_pay === 'object' ? { retro_pay: parsedFormula.retro_pay } : {}),
    };
    await updateCommissionFormula(merged);
    setParseState('approved');
  }

  function handleOpenEdit() {
    const formula = parsedFormula ?? {};
    setEditFrontPct(formula.front_end_pct !== undefined ? String(formula.front_end_pct) : '');
    setEditBackPct(formula.back_end_pct !== undefined ? String(formula.back_end_pct) : '');
    setEditMini(formula.mini_flat !== undefined ? String(formula.mini_flat) : '');
    setEditPack(formula.pack_amount !== undefined ? String(formula.pack_amount) : '');
    setEditUnitBonus(formula.unit_bonus !== undefined ? String(formula.unit_bonus) : '');
    setEditHouseSplit(formula.house_deal_split !== undefined ? String(formula.house_deal_split) : '');
    const advanced: Record<string, unknown> = {};
    if (formula.volume_bonuses) advanced.volume_bonuses = formula.volume_bonuses;
    if (formula.spiffs) advanced.spiffs = formula.spiffs;
    if (formula.retro_pay) advanced.retro_pay = formula.retro_pay;
    if (formula.tier_bonuses) advanced.tier_bonuses = formula.tier_bonuses;
    setEditAdvancedJson(Object.keys(advanced).length > 0 ? JSON.stringify(advanced, null, 2) : '');
    setParseState('editing');
  }

  async function handleSaveEdited() {
    let advanced: Partial<CommissionFormula> = {};
    if (editAdvancedJson.trim()) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(editAdvancedJson.trim());
      } catch {
        Alert.alert('Invalid JSON', 'Please fix the advanced fields JSON before saving.');
        return;
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        Alert.alert('Invalid JSON', 'Advanced fields must be a JSON object.');
        return;
      }
      const p = parsed as Record<string, unknown>;
      if (p.volume_bonuses !== undefined) {
        if (!Array.isArray(p.volume_bonuses)) {
          Alert.alert('Invalid JSON', 'volume_bonuses must be an array of {units, bonus_per_unit}.');
          return;
        }
        for (const item of p.volume_bonuses as unknown[]) {
          if (typeof item !== 'object' || item === null || typeof (item as Record<string, unknown>).units !== 'number' || typeof (item as Record<string, unknown>).bonus_per_unit !== 'number') {
            Alert.alert('Invalid JSON', 'Each volume_bonuses entry must be {units: number, bonus_per_unit: number}.');
            return;
          }
        }
      }
      if (p.tier_bonuses !== undefined) {
        if (!Array.isArray(p.tier_bonuses)) {
          Alert.alert('Invalid JSON', 'tier_bonuses must be an array of {units, bonus}.');
          return;
        }
        for (const item of p.tier_bonuses as unknown[]) {
          if (typeof item !== 'object' || item === null || typeof (item as Record<string, unknown>).units !== 'number' || typeof (item as Record<string, unknown>).bonus !== 'number') {
            Alert.alert('Invalid JSON', 'Each tier_bonuses entry must be {units: number, bonus: number}.');
            return;
          }
        }
      }
      if (p.spiffs !== undefined) {
        if (typeof p.spiffs !== 'object' || Array.isArray(p.spiffs)) {
          Alert.alert('Invalid JSON', 'spiffs must be an object of {category: amount}.');
          return;
        }
        for (const [, v] of Object.entries(p.spiffs as Record<string, unknown>)) {
          if (typeof v !== 'number') {
            Alert.alert('Invalid JSON', 'Each spiffs value must be a number (e.g. {"Truck": 200}).');
            return;
          }
        }
      }
      if (p.retro_pay !== undefined) {
        if (typeof p.retro_pay !== 'object' || Array.isArray(p.retro_pay)) {
          Alert.alert('Invalid JSON', 'retro_pay must be an object with threshold_units and amount.');
          return;
        }
        const rp = p.retro_pay as Record<string, unknown>;
        if (typeof rp.threshold_units !== 'number' || typeof rp.amount !== 'number') {
          Alert.alert('Invalid JSON', 'retro_pay must have numeric threshold_units and amount.');
          return;
        }
      }
      advanced = p as Partial<CommissionFormula>;
    }
    const formula: CommissionFormula = {
      ...settings.commission_formula,
      front_end_pct: parseFloat(editFrontPct) || settings.commission_formula.front_end_pct,
      back_end_pct: parseFloat(editBackPct) || settings.commission_formula.back_end_pct,
      mini_flat: parseFloat(editMini) || settings.commission_formula.mini_flat,
      pack_amount: parseFloat(editPack) || 0,
      ...(editUnitBonus.trim() ? { unit_bonus: parseFloat(editUnitBonus) || 0 } : {}),
      ...(editHouseSplit.trim() ? { house_deal_split: parseFloat(editHouseSplit) || 0 } : {}),
      ...(advanced.volume_bonuses ? { volume_bonuses: advanced.volume_bonuses } : {}),
      ...(advanced.spiffs ? { spiffs: advanced.spiffs } : {}),
      ...(advanced.retro_pay ? { retro_pay: advanced.retro_pay } : {}),
      ...(advanced.tier_bonuses ? { tier_bonuses: advanced.tier_bonuses } : {}),
    };
    await updateCommissionFormula(formula);
    setParseState('approved');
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
    } catch { setAiMessage('AI parsing failed. Please fill in manually.'); }
    finally { setAiLoading(false); setDescribeInput(''); }
  }

  async function handleNext() {
    if (step === 0) {
      const updates: Partial<typeof settings> = {
        rep_name: repName.trim(),
        dealership_name: selectedPlace ? selectedPlace.name : dealershipQuery.trim(),
        dealership_address: selectedPlace ? selectedPlace.address : '',
        dealership_phone: selectedPlace ? selectedPlace.phone : '',
        dealership_website: selectedPlace ? selectedPlace.website : '',
        dealership_place_id: selectedPlace ? selectedPlace.placeId : '',
      };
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

  function handleSkip() { completeOnboarding(); onComplete(); }

  const isLast = step === 2;
  const canProceedStep1 = parseState === 'approved' || commissionMode === 'manual';

  const cs = colors;

  return (
    <View style={[S.container, { backgroundColor: cs.background }]}>
      <LinearGradient colors={[cs.primary + '22', cs.background]} style={S.gradient} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={S.inner}>
        <ScrollView contentContainerStyle={S.scroll} keyboardShouldPersistTaps="handled">

          <View style={S.stepIndicator}>
            {STEPS.map((_, i) => (
              <View key={i} style={[S.dot, { backgroundColor: i === step ? cs.primary : i < step ? cs.primary + '55' : cs.border }, i === step && S.dotActive]} />
            ))}
          </View>

          <View style={[S.iconWrap, { backgroundColor: cs.primary + '18' }]}>
            <MaterialCommunityIcons name={STEPS[step].icon as any} size={44} color={cs.primary} />
          </View>
          <Text style={[S.title, { color: cs.foreground }]}>{STEPS[step].title}</Text>
          <Text style={[S.subtitle, { color: cs.mutedForeground }]}>{STEPS[step].subtitle}</Text>

          {step === 0 && (
            <View style={S.fields}>
              <View style={S.field}>
                <Text style={[S.label, { color: cs.mutedForeground }]}>Your Name</Text>
                <TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={repName} onChangeText={setRepName} placeholder="e.g. Jake Martinez" placeholderTextColor={cs.mutedForeground} />
              </View>

              <View style={S.field}>
                <Text style={[S.label, { color: cs.mutedForeground }]}>Dealership {PLACES_API_KEY ? '— search by name' : '— name'}</Text>

                {PLACES_API_KEY ? (
                  <>
                    <View style={[S.searchRow, { backgroundColor: cs.card, borderColor: selectedPlace ? cs.primary : cs.border }]}>
                      <Feather name="search" size={16} color={cs.mutedForeground} style={{ marginLeft: 12 }} />
                      <TextInput style={[S.searchInput, { color: cs.foreground }]} value={dealershipQuery} onChangeText={handleDealershipInput} placeholder="e.g. Sunrise Toyota" placeholderTextColor={cs.mutedForeground} autoCorrect={false} />
                      {suggestionsLoading && <ActivityIndicator size="small" color={cs.primary} style={{ marginRight: 12 }} />}
                      {selectedPlace && !suggestionsLoading && <Feather name="check-circle" size={18} color={cs.success} style={{ marginRight: 12 }} />}
                    </View>
                    {suggestions.length > 0 && (
                      <View style={[S.suggestionList, { backgroundColor: cs.card, borderColor: cs.border }]}>
                        {suggestions.slice(0, 5).map((s) => (
                          <TouchableOpacity key={s.place_id} style={[S.suggestionItem, { borderBottomColor: cs.border }]} onPress={() => handleSelectPlace(s)}>
                            <Feather name="map-pin" size={14} color={cs.mutedForeground} />
                            <View style={{ flex: 1, marginLeft: 8 }}>
                              <Text style={[S.suggestionMain, { color: cs.foreground }]}>{s.structured_formatting.main_text}</Text>
                              <Text style={[S.suggestionSub, { color: cs.mutedForeground }]}>{s.structured_formatting.secondary_text}</Text>
                            </View>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                    {selectedPlace && (
                      <View style={[S.placeChips, { backgroundColor: cs.primary + '12', borderColor: cs.primary + '30' }]}>
                        {selectedPlace.address ? <View style={S.chip}><Feather name="map-pin" size={12} color={cs.primary} /><Text style={[S.chipText, { color: cs.foreground }]} numberOfLines={1}>{selectedPlace.address}</Text></View> : null}
                        {selectedPlace.phone ? <View style={S.chip}><Feather name="phone" size={12} color={cs.primary} /><Text style={[S.chipText, { color: cs.foreground }]}>{selectedPlace.phone}</Text></View> : null}
                        {selectedPlace.website ? <View style={S.chip}><Feather name="globe" size={12} color={cs.primary} /><Text style={[S.chipText, { color: cs.foreground }]} numberOfLines={1}>{selectedPlace.website}</Text></View> : null}
                      </View>
                    )}
                  </>
                ) : (
                  <TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={dealershipQuery} onChangeText={setDealershipQuery} placeholder="e.g. Sunrise Toyota" placeholderTextColor={cs.mutedForeground} />
                )}
              </View>

              {!PLACES_API_KEY && (
                <View style={[S.infoBox, { backgroundColor: cs.card, borderColor: cs.border }]}>
                  <Feather name="info" size={13} color={cs.mutedForeground} />
                  <Text style={[S.infoText, { color: cs.mutedForeground }]}>Add a Google Places API key to enable smart dealership lookup with address, phone, and website auto-fill.</Text>
                </View>
              )}
            </View>
          )}

          {step === 1 && (
            <View style={S.fields}>
              {commissionMode === 'idle' && parseState === 'idle' && (
                <>
                  <Text style={[S.modeLabel, { color: cs.mutedForeground }]}>How would you like to set up your commission plan?</Text>
                  <View style={S.modeGrid}>
                      {[
                        { key: 'describe', icon: 'text-box-outline', title: 'Describe it', sub: 'Type your plan in plain English', ai: true, onPress: () => { resetParseSession(); setCommissionMode('describe'); } },
                        { key: 'photo', icon: 'camera-outline', title: 'Take a photo', sub: 'Snap your pay plan sheet', ai: true, onPress: () => { resetParseSession(); handleTakePhoto(); } },
                        { key: 'upload', icon: 'file-upload-outline', title: 'Upload file', sub: 'Image or PDF of your plan', ai: true, onPress: () => { resetParseSession(); handleUploadFile(); } },
                        { key: 'manual', icon: 'pencil-outline', title: 'Enter manually', sub: 'Type in each field yourself', ai: false, onPress: () => { resetParseSession(); setCommissionMode('manual'); } },
                      ].map(tile => {
                        const disabled = tile.ai && !settings.gemini_api_key;
                        return (
                          <TouchableOpacity
                            key={tile.key}
                            style={[S.modeTile, { backgroundColor: cs.card, borderColor: disabled ? cs.border : (tile.ai ? cs.primary + '44' : cs.border), opacity: disabled ? 0.5 : 1 }]}
                            onPress={disabled ? () => Alert.alert('API Key Required', 'Add your Gemini API key in Settings to unlock AI plan parsing.') : tile.onPress}
                          >
                            <MaterialCommunityIcons name={tile.icon as never} size={28} color={disabled ? cs.mutedForeground : (tile.ai ? cs.primary : cs.mutedForeground)} />
                            <Text style={[S.modeTileTitle, { color: cs.foreground }]}>{tile.title}</Text>
                            <Text style={[S.modeTileSub, { color: cs.mutedForeground }]}>{tile.sub}</Text>
                            {disabled && <Text style={[S.modeTileSub, { color: cs.warning, marginTop: 2 }]}>Add API key</Text>}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                </>
              )}

              {commissionMode === 'describe' && parseState === 'idle' && (
                <View style={[S.aiBox, { backgroundColor: cs.card, borderColor: cs.primary + '33' }]}>
                  <View style={S.aiBoxHeader}>
                    <MaterialCommunityIcons name="robot-outline" size={16} color={cs.primary} />
                    <Text style={[S.aiBoxTitle, { color: cs.primary }]}>Describe your pay plan</Text>
                  </View>
                  <Text style={[S.aiBoxHint, { color: cs.mutedForeground }]}>Plain English — e.g. "25% front, 5% back, $150 mini, $500 pack. Bonus at 10 and 15 units. $200 spiff on trucks."</Text>
                  <TextInput style={[S.describeInput, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={describeInput} onChangeText={setDescribeInput} placeholder="Describe your full commission plan here..." placeholderTextColor={cs.mutedForeground} multiline numberOfLines={5} textAlignVertical="top" />
                  <View style={S.aiActionRow}>
                    <TouchableOpacity style={[S.backBtn, { borderColor: cs.border }]} onPress={() => setCommissionMode('idle')}>
                      <Text style={[S.backBtnText, { color: cs.mutedForeground }]}>Back</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.analyzeBtn, { backgroundColor: cs.primary }]} onPress={handleDescribeAnalyze} disabled={!describeInput.trim()}>
                      <Feather name="zap" size={16} color={cs.primaryForeground} />
                      <Text style={[S.analyzeBtnText, { color: cs.primaryForeground }]}>Analyze Plan</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {parseState === 'loading' && (
                <View style={[S.loadingBox, { backgroundColor: cs.card, borderColor: cs.primary + '33' }]}>
                  <ActivityIndicator size="large" color={cs.primary} />
                  <Text style={[S.loadingText, { color: cs.foreground }]}>Analyzing your pay plan...</Text>
                  <Text style={[S.loadingSub, { color: cs.mutedForeground }]}>Gemini AI is reading your commission structure</Text>
                </View>
              )}

              {parseState === 'question' && (
                <View style={[S.chatBox, { backgroundColor: cs.card, borderColor: cs.primary + '33' }]}>
                  <View style={S.aiBoxHeader}>
                    <MaterialCommunityIcons name="robot-outline" size={16} color={cs.primary} />
                    <Text style={[S.aiBoxTitle, { color: cs.primary }]}>AI needs clarification</Text>
                  </View>
                  <View style={[S.questionBubble, { backgroundColor: cs.primary + '18' }]}>
                    <Text style={[S.questionText, { color: cs.foreground }]}>{currentQuestion}</Text>
                  </View>
                  <TextInput style={[S.replyInput, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={questionReply} onChangeText={setQuestionReply} placeholder="Your answer..." placeholderTextColor={cs.mutedForeground} multiline autoFocus />
                  <TouchableOpacity style={[S.analyzeBtn, { backgroundColor: cs.primary }]} onPress={handleAnswerQuestion} disabled={!questionReply.trim()}>
                    <Feather name="send" size={16} color={cs.primaryForeground} />
                    <Text style={[S.analyzeBtnText, { color: cs.primaryForeground }]}>Send Answer</Text>
                  </TouchableOpacity>
                </View>
              )}

              {parseState === 'parsed' && parsedFormula && (
                <View style={[S.parsedBox, { backgroundColor: cs.card, borderColor: cs.success + '44' }]}>
                  <View style={S.aiBoxHeader}>
                    <Feather name="check-circle" size={16} color={cs.success} />
                    <Text style={[S.aiBoxTitle, { color: cs.success }]}>Plan parsed — does this look right?</Text>
                  </View>
                  {Object.entries(parsedFormula).filter(([, v]) => v !== undefined && v !== null).map(([key, value]) => (
                    <View key={key} style={[S.parsedRow, { borderBottomColor: cs.border }]}>
                      <Text style={[S.parsedKey, { color: cs.mutedForeground }]}>{formatFieldLabel(key)}</Text>
                      <Text style={[S.parsedVal, { color: cs.foreground }]}>{formatFieldValue(key, value)}</Text>
                    </View>
                  ))}
                  <View style={S.parsedActions}>
                    <TouchableOpacity style={[S.editBtn, { borderColor: cs.border }]} onPress={handleOpenEdit}>
                      <Feather name="edit-2" size={14} color={cs.mutedForeground} />
                      <Text style={[S.editBtnText, { color: cs.mutedForeground }]}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.approveBtn, { backgroundColor: cs.success }]} onPress={handleApproveParsed}>
                      <Feather name="check" size={16} color="#fff" />
                      <Text style={S.approveBtnText}>Looks right!</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {parseState === 'editing' && (
                <View style={[S.editBox, { backgroundColor: cs.card, borderColor: cs.primary + '33' }]}>
                  <View style={S.aiBoxHeader}>
                    <Feather name="edit-2" size={16} color={cs.primary} />
                    <Text style={[S.aiBoxTitle, { color: cs.primary }]}>Edit your commission plan</Text>
                  </View>

                  <Text style={[S.editSectionLabel, { color: cs.mutedForeground }]}>Base Rates</Text>
                  <View style={S.row2}>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Front-End %</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={editFrontPct} onChangeText={setEditFrontPct} keyboardType="decimal-pad" placeholder="25" placeholderTextColor={cs.mutedForeground} />
                    </View>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Back-End %</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={editBackPct} onChangeText={setEditBackPct} keyboardType="decimal-pad" placeholder="5" placeholderTextColor={cs.mutedForeground} />
                    </View>
                  </View>
                  <View style={S.row2}>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Mini Flat ($)</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={editMini} onChangeText={setEditMini} keyboardType="decimal-pad" placeholder="150" placeholderTextColor={cs.mutedForeground} />
                    </View>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Pack ($)</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={editPack} onChangeText={setEditPack} keyboardType="decimal-pad" placeholder="500" placeholderTextColor={cs.mutedForeground} />
                    </View>
                  </View>
                  <View style={S.row2}>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Unit Bonus ($)</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={editUnitBonus} onChangeText={setEditUnitBonus} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={cs.mutedForeground} />
                    </View>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>House Deal %</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]} value={editHouseSplit} onChangeText={setEditHouseSplit} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={cs.mutedForeground} />
                    </View>
                  </View>

                  <Text style={[S.editSectionLabel, { color: cs.mutedForeground }]}>Advanced (volume bonuses, spiffs, retro pay)</Text>
                  <Text style={[S.aiBoxHint, { color: cs.mutedForeground }]}>Edit the JSON below — AI pre-filled it from your plan. Leave blank if none apply.</Text>
                  <TextInput
                    style={[S.jsonEditor, { backgroundColor: cs.muted, color: cs.foreground, borderColor: cs.border }]}
                    value={editAdvancedJson}
                    onChangeText={setEditAdvancedJson}
                    placeholder={'{\n  "volume_bonuses": [{"units": 10, "bonus_per_unit": 50}],\n  "spiffs": {"trucks": 200},\n  "retro_pay": {"threshold_units": 15, "amount": 500}\n}'}
                    placeholderTextColor={cs.mutedForeground}
                    multiline
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    textAlignVertical="top"
                  />

                  <TouchableOpacity style={[S.saveEditBtn, { backgroundColor: cs.primary }]} onPress={handleSaveEdited}>
                    <Feather name="save" size={16} color={cs.primaryForeground} />
                    <Text style={[S.saveEditBtnText, { color: cs.primaryForeground }]}>Save Plan</Text>
                  </TouchableOpacity>
                </View>
              )}

              {parseState === 'approved' && (
                <View style={[S.approvedBanner, { backgroundColor: cs.success + '18', borderColor: cs.success + '44' }]}>
                  <Feather name="check-circle" size={22} color={cs.success} />
                  <View style={{ flex: 1 }}>
                    <Text style={[S.approvedTitle, { color: cs.success }]}>Commission plan saved!</Text>
                    <Text style={[S.approvedSub, { color: cs.mutedForeground }]}>Tap Next to continue with dealer fees.</Text>
                  </View>
                </View>
              )}

              {commissionMode === 'manual' && parseState !== 'editing' && parseState !== 'approved' && (
                <View style={{ gap: 10 }}>
                  <View style={S.aiBoxHeader}>
                    <MaterialCommunityIcons name="pencil-outline" size={16} color={cs.mutedForeground} />
                    <Text style={[S.aiBoxTitle, { color: cs.mutedForeground }]}>Manual entry</Text>
                    <TouchableOpacity onPress={() => { setCommissionMode('idle'); setParseState('idle'); }}>
                      <Feather name="x" size={16} color={cs.mutedForeground} />
                    </TouchableOpacity>
                  </View>
                  <View style={S.row2}>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Front-End %</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={frontPct} onChangeText={setFrontPct} keyboardType="decimal-pad" placeholder="25" placeholderTextColor={cs.mutedForeground} />
                    </View>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Back-End %</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={backPct} onChangeText={setBackPct} keyboardType="decimal-pad" placeholder="5" placeholderTextColor={cs.mutedForeground} />
                    </View>
                  </View>
                  <View style={S.row2}>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Mini Flat ($)</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={mini} onChangeText={setMini} keyboardType="decimal-pad" placeholder="150" placeholderTextColor={cs.mutedForeground} />
                    </View>
                    <View style={[S.field, { flex: 1 }]}>
                      <Text style={[S.label, { color: cs.mutedForeground }]}>Pack ($)</Text>
                      <TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={pack} onChangeText={setPack} keyboardType="decimal-pad" placeholder="500" placeholderTextColor={cs.mutedForeground} />
                    </View>
                  </View>
                  <View style={[S.formulaPreview, { backgroundColor: cs.primary + '12', borderColor: cs.primary + '33' }]}>
                    <Text style={[S.formulaText, { color: cs.primary }]}>
                      Preview: $50K sale / $46K invoice → gross ${Math.max(0, 50000 - 46000 - (parseFloat(pack) || 0)).toLocaleString()} → ~${Math.max((Math.max(0, 50000 - 46000 - (parseFloat(pack) || 0)) * ((parseFloat(frontPct) || 25) / 100)), parseFloat(mini) || 150).toFixed(0)}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {step === 2 && (
            <View style={S.fields}>
              {settings.gemini_api_key ? (
                <View style={[S.aiBox, { backgroundColor: cs.card, borderColor: cs.primary + '33' }]}>
                  <View style={S.aiBoxHeader}>
                    <MaterialCommunityIcons name="robot-outline" size={14} color={cs.primary} />
                    <Text style={[S.aiBoxTitle, { color: cs.primary }]}>AI Auto-Fill</Text>
                  </View>
                  <Text style={[S.aiBoxHint, { color: cs.mutedForeground }]}>Describe your fees — AI will fill the fields</Text>
                  <View style={[S.aiInputRow, { backgroundColor: cs.muted, borderColor: cs.border }]}>
                    <TextInput style={[S.aiTextInput, { color: cs.foreground }]} value={describeInput} onChangeText={setDescribeInput} placeholder="e.g. $399 doc fee, $150 title, 8.25% tax" placeholderTextColor={cs.mutedForeground} multiline />
                    <TouchableOpacity onPress={handleAiParseForFees} disabled={aiLoading} style={[S.aiSendBtn, { backgroundColor: cs.primary }]}>
                      {aiLoading ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="zap" size={16} color="#fff" />}
                    </TouchableOpacity>
                  </View>
                  {aiMessage ? <Text style={[S.aiMsg, { color: cs.success }]}>{aiMessage}</Text> : null}
                </View>
              ) : null}
              <View style={S.row2}>
                <View style={[S.field, { flex: 1 }]}><Text style={[S.label, { color: cs.mutedForeground }]}>Doc Fee ($)</Text><TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={docFee} onChangeText={setDocFee} keyboardType="decimal-pad" placeholder="399" placeholderTextColor={cs.mutedForeground} /></View>
                <View style={[S.field, { flex: 1 }]}><Text style={[S.label, { color: cs.mutedForeground }]}>Title Fee ($)</Text><TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={titleFee} onChangeText={setTitleFee} keyboardType="decimal-pad" placeholder="150" placeholderTextColor={cs.mutedForeground} /></View>
              </View>
              <View style={S.row2}>
                <View style={[S.field, { flex: 1 }]}><Text style={[S.label, { color: cs.mutedForeground }]}>Tax Rate (%)</Text><TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={taxRate} onChangeText={setTaxRate} keyboardType="decimal-pad" placeholder="8.25" placeholderTextColor={cs.mutedForeground} /></View>
                <View style={[S.field, { flex: 1 }]}><Text style={[S.label, { color: cs.mutedForeground }]}>Store Pack ($)</Text><TextInput style={[S.input, { backgroundColor: cs.card, color: cs.foreground, borderColor: cs.border }]} value={storePack} onChangeText={setStorePack} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={cs.mutedForeground} /></View>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[S.nextBtn, { backgroundColor: cs.primary }, step === 1 && !canProceedStep1 && S.nextBtnDisabled]}
            onPress={handleNext}
            activeOpacity={0.85}
            disabled={step === 1 && !canProceedStep1}
          >
            <Text style={[S.nextBtnText, { color: cs.primaryForeground }]}>{isLast ? 'Finish Setup' : 'Next'}</Text>
            <Feather name={isLast ? 'check' : 'arrow-right'} size={18} color={cs.primaryForeground} />
          </TouchableOpacity>

          <TouchableOpacity style={S.skipBtn} onPress={handleSkip}>
            <Text style={[S.skipText, { color: cs.mutedForeground }]}>Skip for now</Text>
          </TouchableOpacity>

        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const S = StyleSheet.create({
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
  editBox: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 10 },
  editSectionLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 6 },
  jsonEditor: { borderRadius: 10, borderWidth: 1, padding: 12, fontSize: 12, minHeight: 130, lineHeight: 18, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  saveEditBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 13, marginTop: 4 },
  saveEditBtnText: { fontSize: 15, fontWeight: '700' },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 32, width: '100%', marginTop: 8 },
  nextBtnDisabled: { opacity: 0.4 },
  nextBtnText: { fontSize: 16, fontWeight: '700' },
  skipBtn: { paddingVertical: 8 },
  skipText: { fontSize: 14, fontWeight: '500' },
});
