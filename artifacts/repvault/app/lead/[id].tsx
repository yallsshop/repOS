import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Platform, Alert, Modal, TextInput
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { StageBadge } from '@/components/StageBadge';
import { ActivityItem } from '@/components/ActivityItem';
import { Lead, Activity, ActivityType } from '@/lib/supabase';
import { localDB } from '@/lib/storage';

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric'
  });
}

function formatPhone(phone: string) {
  return phone || '—';
}

const ACTIVITY_TYPES: { key: ActivityType; label: string; icon: string }[] = [
  { key: 'call', label: 'Call', icon: 'phone' },
  { key: 'text', label: 'Text', icon: 'message-square' },
  { key: 'email', label: 'Email', icon: 'mail' },
  { key: 'test_drive', label: 'Test Drive', icon: 'navigation' },
  { key: 'note', label: 'Note', icon: 'file-text' },
];

const STAGES = [
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'test_drive', label: 'Test Drive' },
  { key: 'negotiating', label: 'Negotiating' },
  { key: 'closed_won', label: 'Won' },
  { key: 'closed_lost', label: 'Lost' },
];

export default function LeadDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { leads, updateLead, deleteLead, createActivity, activities } = useApp();

  const lead = leads.find((l) => l.id === id);
  const leadActivities = activities
    .filter((a) => a.lead_id === id)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const [showLogModal, setShowLogModal] = useState(false);
  const [showStageModal, setShowStageModal] = useState(false);
  const [actType, setActType] = useState<ActivityType>('call');
  const [outcome, setOutcome] = useState('');
  const [notes, setNotes] = useState('');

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

  async function logActivity() {
    await createActivity({
      lead_id: lead!.id,
      type: actType,
      timestamp: new Date().toISOString(),
      outcome,
      notes,
    });
    setOutcome('');
    setNotes('');
    setShowLogModal(false);
  }

  async function changeStage(stage: string) {
    await updateLead(lead!.id, { stage: stage as any });
    setShowStageModal(false);
  }

  function confirmDelete() {
    Alert.alert('Delete Lead', `Remove ${lead!.name} from your CRM?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          await deleteLead(lead!.id);
          router.back();
        }
      },
    ]);
  }

  const initials = lead.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient colors={[colors.card, colors.background]} style={[styles.header, { paddingTop: topPad + 8 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </TouchableOpacity>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={() => router.push(`/lead/edit/${lead.id}` as any)} style={styles.headerIconBtn}>
              <Feather name="edit-2" size={18} color={colors.foreground} />
            </TouchableOpacity>
            <TouchableOpacity onPress={confirmDelete} style={styles.headerIconBtn}>
              <Feather name="trash-2" size={18} color={colors.destructive} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.profileSection}>
          <View style={[styles.avatar, { backgroundColor: colors.primary + '22' }]}>
            <Text style={[styles.initials, { color: colors.primary }]}>{initials}</Text>
          </View>
          <Text style={[styles.name, { color: colors.foreground }]}>{lead.name}</Text>
          {lead.vehicle_details ? (
            <Text style={[styles.vehicle, { color: colors.mutedForeground }]}>
              <MaterialCommunityIcons name="car" size={13} color={colors.mutedForeground} /> {lead.vehicle_details}
            </Text>
          ) : null}
          <TouchableOpacity onPress={() => setShowStageModal(true)} style={styles.stageTap}>
            <StageBadge stage={lead.stage} />
            <Feather name="chevron-down" size={12} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.mutedForeground }]}>Contact Info</Text>
          {[
            { icon: 'phone', value: lead.phone },
            { icon: 'mail', value: lead.email },
            { icon: 'dollar-sign', value: lead.budget ? `$${lead.budget.toLocaleString()} budget` : null },
            { icon: 'clock', value: lead.timing },
            { icon: 'map-pin', value: lead.source?.replace('_', ' ') },
          ].filter((r) => r.value).map(({ icon, value }) => (
            <View key={icon} style={styles.infoRow}>
              <Feather name={icon as any} size={14} color={colors.mutedForeground} />
              <Text style={[styles.infoText, { color: colors.foreground }]}>{value}</Text>
            </View>
          ))}
        </View>

        {lead.notes ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.mutedForeground }]}>Notes</Text>
            <Text style={[styles.notes, { color: colors.foreground }]}>{lead.notes}</Text>
          </View>
        ) : null}

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.primary }]}
            onPress={() => setShowLogModal(true)}
          >
            <Feather name="plus" size={16} color={colors.primaryForeground} />
            <Text style={[styles.actionBtnText, { color: colors.primaryForeground }]}>Log Activity</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.activitiesSection}>
          <Text style={[styles.actTitle, { color: colors.foreground }]}>Activity History</Text>
          {leadActivities.length === 0 ? (
            <Text style={[styles.emptyActivities, { color: colors.mutedForeground }]}>No activities logged yet</Text>
          ) : (
            leadActivities.map((act) => <ActivityItem key={act.id} activity={act} />)
          )}
        </View>
      </ScrollView>

      <Modal visible={showLogModal} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Log Activity</Text>
            <TouchableOpacity onPress={() => setShowLogModal(false)}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Activity Type</Text>
            <View style={styles.typeRow}>
              {ACTIVITY_TYPES.map((t) => (
                <TouchableOpacity
                  key={t.key}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: actType === t.key ? colors.primary : colors.muted,
                      borderColor: actType === t.key ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setActType(t.key)}
                >
                  <Feather name={t.icon as any} size={14} color={actType === t.key ? colors.primaryForeground : colors.mutedForeground} />
                  <Text style={[styles.typeText, { color: actType === t.key ? colors.primaryForeground : colors.mutedForeground }]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Outcome</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={outcome}
                onChangeText={setOutcome}
                placeholder="What happened?"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Notes</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border, height: 80 }]}
                value={notes}
                onChangeText={setNotes}
                placeholder="Additional notes..."
                placeholderTextColor={colors.mutedForeground}
                multiline
              />
            </View>
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={logActivity}>
              <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Log Activity</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showStageModal} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Move to Stage</Text>
            <TouchableOpacity onPress={() => setShowStageModal(false)}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            {STAGES.map((s) => (
              <TouchableOpacity
                key={s.key}
                style={[
                  styles.stageOption,
                  {
                    backgroundColor: lead.stage === s.key ? colors.primary + '14' : colors.card,
                    borderColor: lead.stage === s.key ? colors.primary + '55' : colors.border,
                  },
                ]}
                onPress={() => changeStage(s.key)}
              >
                <Text style={[styles.stageOptionText, { color: colors.foreground }]}>{s.label}</Text>
                {lead.stage === s.key && <Feather name="check" size={16} color={colors.primary} />}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backBtn: { padding: 4 },
  headerActions: { flexDirection: 'row', gap: 12 },
  headerIconBtn: { padding: 6 },
  profileSection: {
    alignItems: 'center',
    gap: 8,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: 26,
    fontWeight: '700',
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  vehicle: { fontSize: 14 },
  stageTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  scroll: {
    paddingTop: 16,
    paddingHorizontal: 16,
    gap: 14,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  infoText: {
    fontSize: 14,
    flex: 1,
  },
  notes: {
    fontSize: 14,
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  activitiesSection: {
    gap: 8,
    paddingBottom: 16,
  },
  actTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptyActivities: {
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 20,
  },
  modal: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  modalBody: { padding: 20, gap: 16 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  typeText: { fontSize: 13, fontWeight: '600' },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  saveBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 16, fontWeight: '700' },
  stageOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  stageOptionText: { fontSize: 15, fontWeight: '600' },
});
