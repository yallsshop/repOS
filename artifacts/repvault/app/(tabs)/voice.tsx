import React, { useRef, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Platform, TextInput, KeyboardAvoidingView, Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { useLiveSession } from '@/contexts/LiveSessionContext';
import { UserMemory } from '@/lib/memory';

const STATUS_LABEL: Record<string, string> = {
  idle: 'Tap mic to start',
  connecting: 'Connecting...',
  ready: 'Ready — speak now',
  listening: 'Listening...',
  thinking: 'Thinking...',
  speaking: 'Speaking...',
  error: 'Connection error',
};

const STATUS_COLOR_KEY: Record<string, string> = {
  idle: 'mutedForeground',
  connecting: 'primary',
  ready: 'primary',
  listening: 'success',
  thinking: 'warning',
  speaking: 'info',
  error: 'destructive',
};

const QUICK_COMMANDS = [
  { icon: 'weather-sunny', label: 'Morning Brief', text: 'Give me my morning brief' },
  { icon: 'account-plus-outline', label: 'New Lead', text: 'I have a new lead: ' },
  { icon: 'calendar-check-outline', label: "Today's Follow-Ups", text: "What are my follow-ups for today?" },
  { icon: 'chart-line', label: 'Pipeline Summary', text: 'Give me a pipeline summary' },
  { icon: 'cash-multiple', label: 'Calculate Commission', text: 'Calculate commission on a deal: sale price $' },
  { icon: 'note-text-outline', label: 'Voice Note', text: 'Log a note: ' },
];

export default function VoiceCoPilotScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { settings } = useApp();
  const {
    status, transcript, memories, isSessionActive,
    startSession, stopSession, sendText,
    saveMemory, deleteMemory, clearTranscript,
  } = useLiveSession();

  const [textInput, setTextInput] = useState('');
  const [showMemories, setShowMemories] = useState(false);
  const [addMemoryText, setAddMemoryText] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  const isAIEnabled = settings.ai_features_enabled && settings.gemini_api_key;

  useEffect(() => {
    if (transcript.length > 0) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [transcript.length]);

  const statusColor = (() => {
    const key = STATUS_COLOR_KEY[status] || 'mutedForeground';
    return (colors as any)[key] || colors.mutedForeground;
  })();

  const handleStartStop = async () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (isSessionActive) {
      await stopSession();
    } else {
      if (!isAIEnabled) {
        Alert.alert('API Key Required', 'Add your Gemini API key in Settings → AI Features to use the voice co-pilot.');
        return;
      }
      await startSession();
    }
  };

  const handleSendText = () => {
    if (!textInput.trim()) return;
    if (!isSessionActive) {
      Alert.alert('Start Session', 'Tap the mic button to start a voice session first.');
      return;
    }
    sendText(textInput.trim());
    setTextInput('');
  };

  const handleQuickCommand = (text: string) => {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    if (!isSessionActive) {
      Alert.alert('Start Session', 'Tap the gold mic button to start your voice session first, then use quick commands.');
      return;
    }
    if (text.endsWith(': ') || text.endsWith('$')) {
      setTextInput(text);
    } else {
      sendText(text);
    }
  };

  const handleAddMemory = async () => {
    if (!addMemoryText.trim()) return;
    await saveMemory(addMemoryText.trim(), 'preference');
    setAddMemoryText('');
  };

  const confirmDeleteMemory = (mem: UserMemory) => {
    Alert.alert('Delete Memory', `Remove: "${mem.content}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMemory(mem.id) },
    ]);
  };

  const catIcon: Record<string, any> = {
    preference: 'star-outline',
    procedure: 'clipboard-list-outline',
    reminder: 'bell-outline',
    fact: 'information-outline',
    script: 'script-text-outline',
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <LinearGradient
        colors={[colors.card, colors.background]}
        style={[styles.header, { paddingTop: topPad + 12 }]}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={[styles.agentOrb, { backgroundColor: statusColor + '22' }]}>
              <MaterialCommunityIcons
                name={isSessionActive ? 'waveform' : 'robot-outline'}
                size={22}
                color={statusColor}
              />
            </View>
            <View>
              <Text style={[styles.headerTitle, { color: colors.foreground }]}>AI Co-Pilot</Text>
              <Text style={[styles.headerStatus, { color: statusColor }]}>
                {STATUS_LABEL[status] || status}
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {/* Live badge */}
            {isSessionActive && (
              <View style={[styles.liveBadge, { backgroundColor: '#E53E3E22', borderColor: '#E53E3E44' }]}>
                <View style={styles.liveDot} />
                <Text style={[styles.liveBadgeText, { color: '#E53E3E' }]}>LIVE</Text>
              </View>
            )}
            {/* Clear transcript */}
            {transcript.length > 0 && (
              <TouchableOpacity
                onPress={clearTranscript}
                style={[styles.headerIconBtn, { backgroundColor: colors.muted }]}
              >
                <Feather name="trash-2" size={15} color={colors.mutedForeground} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Big mic button */}
        <TouchableOpacity
          style={[
            styles.bigMicBtn,
            {
              backgroundColor: isSessionActive ? '#C53030' : colors.primary,
              ...(Platform.OS !== 'web' && { shadowColor: isSessionActive ? '#C53030' : colors.primary }),
            },
          ]}
          onPress={handleStartStop}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons
            name={isSessionActive ? 'stop' : 'microphone'}
            size={32}
            color="#fff"
          />
          <Text style={styles.bigMicLabel}>
            {isSessionActive ? 'Stop Session' : 'Start Voice Session'}
          </Text>
        </TouchableOpacity>
      </LinearGradient>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.body, { paddingBottom: botPad + 16 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Transcript */}
          {transcript.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>Conversation</Text>
              {transcript.map((entry) => (
                <View
                  key={entry.id}
                  style={[
                    styles.bubble,
                    entry.isUser
                      ? [styles.userBubble, { backgroundColor: colors.primary }]
                      : [styles.aiBubble, { backgroundColor: colors.card, borderColor: colors.border }],
                  ]}
                >
                  {!entry.isUser && (
                    <MaterialCommunityIcons
                      name="robot-outline"
                      size={12}
                      color={colors.primary}
                      style={styles.bubbleIcon}
                    />
                  )}
                  <Text
                    style={[
                      styles.bubbleText,
                      { color: entry.isUser ? '#fff' : colors.foreground },
                    ]}
                  >
                    {entry.text}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            /* Quick commands shown when no transcript */
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>Quick Commands</Text>
              <View style={styles.commandGrid}>
                {QUICK_COMMANDS.map((cmd) => (
                  <TouchableOpacity
                    key={cmd.label}
                    style={[styles.commandCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                    onPress={() => handleQuickCommand(cmd.text)}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons name={cmd.icon as any} size={20} color={colors.primary} />
                    <Text style={[styles.commandLabel, { color: colors.foreground }]}>{cmd.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Memories section */}
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.sectionHeader}
              onPress={() => setShowMemories(!showMemories)}
            >
              <View style={styles.sectionHeaderLeft}>
                <MaterialCommunityIcons name="brain" size={16} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.mutedForeground, marginBottom: 0 }]}>
                  Long-Term Memory
                </Text>
                {memories.length > 0 && (
                  <View style={[styles.countBadge, { backgroundColor: colors.primary + '22' }]}>
                    <Text style={[styles.countBadgeText, { color: colors.primary }]}>{memories.length}</Text>
                  </View>
                )}
              </View>
              <Feather
                name={showMemories ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.mutedForeground}
              />
            </TouchableOpacity>

            {showMemories && (
              <View style={styles.memoriesBody}>
                {/* Add memory input */}
                <View style={[styles.addMemoryRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                  <TextInput
                    style={[styles.addMemoryInput, { color: colors.foreground }]}
                    placeholder='e.g. "Always ask about trade-in first"'
                    placeholderTextColor={colors.mutedForeground}
                    value={addMemoryText}
                    onChangeText={setAddMemoryText}
                    returnKeyType="done"
                    onSubmitEditing={handleAddMemory}
                  />
                  <TouchableOpacity
                    style={[styles.addMemoryBtn, { backgroundColor: colors.primary }]}
                    onPress={handleAddMemory}
                    disabled={!addMemoryText.trim()}
                  >
                    <Feather name="plus" size={16} color="#fff" />
                  </TouchableOpacity>
                </View>

                {memories.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                    No memories yet. Tell the AI "remember that..." or add one above.
                  </Text>
                ) : (
                  memories.map((mem) => (
                    <View
                      key={mem.id}
                      style={[styles.memoryItem, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <MaterialCommunityIcons
                        name={catIcon[mem.category] || 'star-outline'}
                        size={14}
                        color={colors.primary}
                        style={{ marginTop: 1 }}
                      />
                      <Text style={[styles.memoryText, { color: colors.foreground }]} numberOfLines={2}>
                        {mem.content}
                      </Text>
                      <TouchableOpacity onPress={() => confirmDeleteMemory(mem)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Feather name="x" size={14} color={colors.mutedForeground} />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>

          {/* Tips when idle */}
          {!isSessionActive && (
            <View style={[styles.tipsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.tipsTitle, { color: colors.foreground }]}>
                <MaterialCommunityIcons name="lightning-bolt" size={14} color={colors.primary} /> Voice tips
              </Text>
              <Text style={[styles.tipText, { color: colors.mutedForeground }]}>
                • "New lead John Smith wants a 2025 Tacoma, budget $500 a month"
              </Text>
              <Text style={[styles.tipText, { color: colors.mutedForeground }]}>
                • "Log a call with Marcus — he's coming in Saturday"
              </Text>
              <Text style={[styles.tipText, { color: colors.mutedForeground }]}>
                • "Calculate commission: sale $52K, invoice $47K, back end $2K"
              </Text>
              <Text style={[styles.tipText, { color: colors.mutedForeground }]}>
                • "Remember that I always lead with the trade-in"
              </Text>
              <Text style={[styles.tipText, { color: colors.mutedForeground }]}>
                • "Draft a follow-up text for Sarah"
              </Text>
            </View>
          )}
        </ScrollView>

        {/* Text input bar — always visible */}
        <View
          style={[
            styles.inputBar,
            { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: botPad + 8 },
          ]}
        >
          <TextInput
            style={[styles.textInput, { backgroundColor: colors.muted, color: colors.foreground }]}
            placeholder={isSessionActive ? 'Type a command...' : 'Start session, then type here...'}
            placeholderTextColor={colors.mutedForeground}
            value={textInput}
            onChangeText={setTextInput}
            returnKeyType="send"
            onSubmitEditing={handleSendText}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              { backgroundColor: textInput.trim() && isSessionActive ? colors.primary : colors.muted },
            ]}
            onPress={handleSendText}
            disabled={!textInput.trim() || !isSessionActive}
          >
            <Feather
              name="send"
              size={18}
              color={textInput.trim() && isSessionActive ? colors.primaryForeground : colors.mutedForeground}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  agentOrb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerStatus: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#E53E3E' },
  liveBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  headerIconBtn: { padding: 8, borderRadius: 8 },

  bigMicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 16,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: { elevation: 6 },
      web: { boxShadow: '0 4px 12px rgba(0,0,0,0.25)' } as any,
    }),
  },
  bigMicLabel: { color: '#fff', fontSize: 16, fontWeight: '700' },

  body: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },

  section: { gap: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  sectionHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 },

  countBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 },
  countBadgeText: { fontSize: 11, fontWeight: '700' },

  bubble: { padding: 12, borderRadius: 14, maxWidth: '90%' },
  userBubble: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  aiBubble: { alignSelf: 'flex-start', borderWidth: 1, borderBottomLeftRadius: 4, flexDirection: 'row', gap: 6 },
  bubbleIcon: { marginTop: 2, flexShrink: 0 },
  bubbleText: { fontSize: 14, lineHeight: 20, flex: 1 },

  commandGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  commandCard: {
    width: '47%',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'flex-start',
    gap: 8,
  },
  commandLabel: { fontSize: 13, fontWeight: '600' },

  memoriesBody: { gap: 8 },
  addMemoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  addMemoryInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  addMemoryBtn: { padding: 10, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  memoryItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  memoryText: { flex: 1, fontSize: 13, lineHeight: 18 },

  tipsCard: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  tipsTitle: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  tipText: { fontSize: 13, lineHeight: 18 },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  textInput: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 80,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
