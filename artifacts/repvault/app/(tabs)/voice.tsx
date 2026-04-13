import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Platform, KeyboardAvoidingView, TextInput, Alert
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { sendGeminiMessage, GeminiMessage } from '@/lib/gemini';
import * as Haptics from 'expo-haptics';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
}

export default function VoiceAgentScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { settings } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [input, setInput] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const historyRef = useRef<GeminiMessage[]>([]);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  const isAIEnabled = settings.ai_features_enabled && settings.gemini_api_key;

  useEffect(() => {
    if (messages.length === 0) {
      const welcome: ChatMessage = {
        id: 'welcome',
        role: 'assistant',
        text: isAIEnabled
          ? "Hey! I'm your RepVault AI assistant. Tell me about a new lead, ask for a follow-up draft, or say 'pipeline summary' to get started."
          : "Voice Agent is ready! Add your Gemini API key in Settings to enable AI features. You can still type messages to test the interface.",
        timestamp: new Date(),
      };
      setMessages([welcome]);
    }
  }, [isAIEnabled]);

  async function sendMessage(text: string) {
    if (!text.trim()) return;

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: text.trim(),
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsThinking(true);

    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const response = await sendGeminiMessage(
        settings.gemini_api_key,
        settings.preferred_gemini_model,
        historyRef.current,
        text.trim()
      );

      historyRef.current = [
        ...historyRef.current,
        { role: 'user', parts: [{ text: text.trim() }] },
        { role: 'model', parts: [{ text: response }] },
      ];

      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        text: response,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (settings.ai_features_enabled) {
        setIsSpeaking(true);
        Speech.speak(response, {
          language: 'en-US',
          rate: 1.1,
          onDone: () => setIsSpeaking(false),
          onError: () => setIsSpeaking(false),
        });
      }
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        text: `Error: ${err instanceof Error ? err.message : 'Something went wrong. Check your API key in Settings.'}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }

  function stopSpeaking() {
    Speech.stop();
    setIsSpeaking(false);
  }

  const quickPrompts = [
    'Pipeline summary',
    "Today's follow-ups",
    'New lead: John Smith wants a 2025 Tacoma, budget $50K',
    'Draft follow-up text for my top lead',
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.card, colors.background]}
        style={[styles.header, { paddingTop: topPad + 16 }]}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={[styles.agentIcon, { backgroundColor: colors.primary + '22' }]}>
              <MaterialCommunityIcons name="robot-outline" size={22} color={colors.primary} />
            </View>
            <View>
              <Text style={[styles.headerTitle, { color: colors.foreground }]}>AI Voice Agent</Text>
              <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
                {isAIEnabled ? settings.preferred_gemini_model : 'Configure in Settings'}
              </Text>
            </View>
          </View>
          {isSpeaking && (
            <TouchableOpacity onPress={stopSpeaking} style={[styles.stopBtn, { backgroundColor: colors.muted }]}>
              <Feather name="volume-x" size={16} color={colors.foreground} />
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={[styles.messagesContent, { paddingBottom: 16 }]}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((msg) => (
          <View key={msg.id} style={[styles.messageRow, msg.role === 'user' && styles.userRow]}>
            {msg.role === 'assistant' && (
              <View style={[styles.msgAvatar, { backgroundColor: colors.primary + '22' }]}>
                <MaterialCommunityIcons name="robot-outline" size={14} color={colors.primary} />
              </View>
            )}
            <View
              style={[
                styles.bubble,
                msg.role === 'user'
                  ? [styles.userBubble, { backgroundColor: colors.primary }]
                  : [styles.assistantBubble, { backgroundColor: colors.card, borderColor: colors.border }],
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  { color: msg.role === 'user' ? colors.primaryForeground : colors.foreground },
                ]}
              >
                {msg.text}
              </Text>
            </View>
          </View>
        ))}

        {isThinking && (
          <View style={styles.messageRow}>
            <View style={[styles.msgAvatar, { backgroundColor: colors.primary + '22' }]}>
              <MaterialCommunityIcons name="robot-outline" size={14} color={colors.primary} />
            </View>
            <View style={[styles.bubble, styles.assistantBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.bubbleText, { color: colors.mutedForeground }]}>Thinking...</Text>
            </View>
          </View>
        )}

        {messages.length <= 1 && (
          <View style={styles.quickPrompts}>
            <Text style={[styles.quickTitle, { color: colors.mutedForeground }]}>Quick commands</Text>
            <View style={styles.quickGrid}>
              {quickPrompts.map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[styles.quickChip, { backgroundColor: colors.card, borderColor: colors.border }]}
                  onPress={() => sendMessage(p)}
                >
                  <Text style={[styles.quickText, { color: colors.foreground }]}>{p}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: botPad + 8 }]}>
          <TextInput
            style={[styles.textInput, { backgroundColor: colors.muted, color: colors.foreground }]}
            placeholder="Ask RepVault AI anything..."
            placeholderTextColor={colors.mutedForeground}
            value={input}
            onChangeText={setInput}
            multiline
            returnKeyType="send"
            onSubmitEditing={() => sendMessage(input)}
          />
          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: input.trim() ? colors.primary : colors.muted }]}
            onPress={() => sendMessage(input)}
            disabled={!input.trim() || isThinking}
          >
            <Feather name="send" size={18} color={input.trim() ? colors.primaryForeground : colors.mutedForeground} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  agentIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 1,
  },
  stopBtn: {
    padding: 8,
    borderRadius: 8,
  },
  messages: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  userRow: {
    flexDirection: 'row-reverse',
  },
  msgAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bubble: {
    maxWidth: '80%',
    padding: 12,
    borderRadius: 16,
  },
  userBubble: {
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    borderBottomLeftRadius: 4,
    borderWidth: 1,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
  },
  quickPrompts: {
    marginTop: 8,
    gap: 10,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  quickGrid: {
    gap: 8,
  },
  quickChip: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  quickText: {
    fontSize: 14,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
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
    maxHeight: 100,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
