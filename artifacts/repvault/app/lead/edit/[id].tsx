import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Platform, KeyboardAvoidingView, Alert
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { LeadStage, LeadSource } from '@/lib/supabase';

const STAGES: { key: LeadStage; label: string }[] = [
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'test_drive', label: 'Test Drive' },
  { key: 'negotiating', label: 'Negotiating' },
  { key: 'closed_won', label: 'Closed Won' },
  { key: 'closed_lost', label: 'Closed Lost' },
];

const SOURCES: { key: LeadSource; label: string }[] = [
  { key: 'walk_in', label: 'Walk-In' },
  { key: 'referral', label: 'Referral' },
  { key: 'website', label: 'Website' },
  { key: 'social', label: 'Social' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' },
  { key: 'other', label: 'Other' },
];

export default function EditLeadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { leads, updateLead } = useApp();

  const lead = leads.find((l) => l.id === id);

  const [name, setName] = useState(lead?.name || '');
  const [phone, setPhone] = useState(lead?.phone || '');
  const [email, setEmail] = useState(lead?.email || '');
  const [source, setSource] = useState<LeadSource>(lead?.source || 'walk_in');
  const [stage, setStage] = useState<LeadStage>(lead?.stage || 'new');
  const [vehicle, setVehicle] = useState(lead?.vehicle_details || '');
  const [budget, setBudget] = useState(lead?.budget?.toString() || '');
  const [timing, setTiming] = useState(lead?.timing || '');
  const [notes, setNotes] = useState(lead?.notes || '');
  const [saving, setSaving] = useState(false);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  if (!lead) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: colors.foreground }}>Lead not found</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: colors.primary, marginTop: 12 }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  async function save() {
    if (!name.trim()) { Alert.alert('Name is required'); return; }
    setSaving(true);
    try {
      await updateLead(id, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        source,
        stage,
        vehicle_details: vehicle.trim(),
        budget: parseFloat(budget) || 0,
        timing: timing.trim(),
        notes: notes.trim(),
      });
      router.back();
    } catch (e) {
      Alert.alert('Error', 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.card, paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.foreground }]}>Edit Lead</Text>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: saving ? colors.muted : colors.primary }]}
          onPress={save}
          disabled={saving}
        >
          <Text style={[styles.saveBtnText, { color: saving ? colors.mutedForeground : colors.primaryForeground }]}>
            {saving ? 'Saving...' : 'Save'}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 40 }]}>
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Contact</Text>
            {[
              { label: 'Full Name *', value: name, setter: setName, keyboardType: 'default', autoCapitalize: 'words' as const },
              { label: 'Phone', value: phone, setter: setPhone, keyboardType: 'phone-pad', autoCapitalize: 'none' as const },
              { label: 'Email', value: email, setter: setEmail, keyboardType: 'email-address', autoCapitalize: 'none' as const },
            ].map(({ label, value, setter, keyboardType, autoCapitalize }) => (
              <View key={label} style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={value}
                  onChangeText={setter as (v: string) => void}
                  keyboardType={keyboardType as any}
                  autoCapitalize={autoCapitalize}
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Source</Text>
            <View style={styles.chipRow}>
              {SOURCES.map(({ key, label }) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: source === key ? colors.primary : colors.card,
                      borderColor: source === key ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setSource(key)}
                >
                  <Text style={{ color: source === key ? colors.primaryForeground : colors.foreground, fontSize: 13, fontWeight: '600' }}>
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Stage</Text>
            <View style={styles.chipRow}>
              {STAGES.map(({ key, label }) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: stage === key ? colors.primary : colors.card,
                      borderColor: stage === key ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setStage(key)}
                >
                  <Text style={{ color: stage === key ? colors.primaryForeground : colors.foreground, fontSize: 13, fontWeight: '600' }}>
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Vehicle</Text>
            <View style={styles.field}>
              <TextInput
                style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={vehicle}
                onChangeText={setVehicle}
                placeholder="2025 Toyota Tacoma"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>
            <View style={styles.row}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Budget ($)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={budget}
                  onChangeText={setBudget}
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Timing</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={timing}
                  onChangeText={setTiming}
                  placeholder="This week"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Notes</Text>
            <TextInput
              style={[styles.textarea, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes..."
              placeholderTextColor={colors.mutedForeground}
              multiline
              numberOfLines={4}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 17, fontWeight: '700' },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  saveBtnText: { fontSize: 15, fontWeight: '700' },
  scroll: { padding: 20, gap: 24 },
  section: { gap: 10 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  textarea: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    height: 100,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', gap: 10 },
});
