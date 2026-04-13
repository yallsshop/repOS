import React, {
  createContext, useContext, useState, useRef, useCallback, useEffect,
} from 'react';
import { GeminiLiveSession, SessionStatus, TranscriptEntry } from '@/lib/geminiLive';
import { memoryDB, UserMemory } from '@/lib/memory';
import { useApp } from './AppContext';

interface LiveSessionContextType {
  status: SessionStatus;
  transcript: TranscriptEntry[];
  memories: UserMemory[];
  isSessionActive: boolean;
  startSession: () => Promise<void>;
  stopSession: () => Promise<void>;
  sendText: (text: string) => void;
  saveMemory: (content: string, category: UserMemory['category']) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  refreshMemories: () => Promise<void>;
  clearTranscript: () => void;
}

const LiveSessionContext = createContext<LiveSessionContextType | null>(null);

export function LiveSessionProvider({ children }: { children: React.ReactNode }) {
  const { settings, refreshLeads } = useApp();
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [memories, setMemories] = useState<UserMemory[]>([]);
  const sessionRef = useRef<GeminiLiveSession | null>(null);

  const refreshMemories = useCallback(async () => {
    setMemories(await memoryDB.getAll());
  }, []);

  useEffect(() => { refreshMemories(); }, [refreshMemories]);

  const buildSystemPrompt = useCallback(async (): Promise<string> => {
    const s = settings;
    const repName = s.rep_name || 'the sales rep';
    const dealer = s.dealership_name ? ` at ${s.dealership_name}` : '';
    const f = s.commission_formula;
    const d = s.dealer_fees;
    const memCtx = await memoryDB.formatForPrompt();
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    return `You are RepVault AI, the personal voice co-pilot for ${repName}${dealer}. You are a real-time hands-free assistant for a busy car salesperson on the lot.

Today is ${today}.

Commission formula: ${f.front_end_pct}% front-end / ${f.back_end_pct}% back-end / $${f.mini_flat} mini / $${f.pack_amount} pack.
Dealer fees: Doc $${d.doc_fee} / Title $${d.title_fee} / Tax ${d.tax_rate}%.

You have full CRM access: call tools to create leads, log activities, check follow-ups, and calculate commission.
Be concise and conversational — this is a voice interface, so give short natural answers. No markdown formatting.
If the user asks for a morning brief, call get_todays_followups and get_pipeline_summary, then speak a natural friendly summary.
If the user asks about commission progress, bonus tiers, how much they've made this month, or how close they are to a volume bonus, call get_commission_progress.
If the user says "remember that ..." or "save this", call save_memory.
If the user dictates a lead, create it immediately and confirm by repeating the key details back.
Sound like a knowledgeable colleague, not a robot.${memCtx}`;
  }, [settings]);

  const startSession = useCallback(async () => {
    if (!settings.gemini_api_key) {
      setStatus('error');
      return;
    }
    if (sessionRef.current) {
      await sessionRef.current.disconnect();
      sessionRef.current = null;
    }

    const prompt = await buildSystemPrompt();
    await refreshMemories();

    const session = new GeminiLiveSession(settings.gemini_api_key, prompt);
    sessionRef.current = session;

    session.setCallbacks({
      onStatusChange: setStatus,
      onTranscript: (entry) => setTranscript((prev) => [...prev.slice(-99), entry]),
      onError: (err) => {
        console.error('[LiveSession]', err);
        setStatus('error');
      },
      onMemorySaved: refreshMemories,
      onCRMChanged: refreshLeads,
    });

    await session.connect();

    // Wait for setupComplete (status → ready) before starting audio
    await new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (sessionRef.current?.status === 'ready') {
          clearInterval(check);
          resolve();
        }
        if (sessionRef.current?.status === 'error') {
          clearInterval(check);
          resolve();
        }
      }, 100);
      // Timeout after 8s
      setTimeout(() => { clearInterval(check); resolve(); }, 8000);
    });

    if (sessionRef.current?.status === 'ready') {
      await sessionRef.current.startAudio();
    }
  }, [settings, buildSystemPrompt, refreshMemories, refreshLeads]);

  const stopSession = useCallback(async () => {
    await sessionRef.current?.disconnect();
    sessionRef.current = null;
  }, []);

  const sendText = useCallback((text: string) => {
    sessionRef.current?.sendText(text);
  }, []);

  const saveMemory = useCallback(
    async (content: string, category: UserMemory['category']) => {
      await memoryDB.save(content, category);
      await refreshMemories();
    },
    [refreshMemories]
  );

  const deleteMemory = useCallback(
    async (id: string) => {
      await memoryDB.delete(id);
      await refreshMemories();
    },
    [refreshMemories]
  );

  const clearTranscript = useCallback(() => setTranscript([]), []);

  const isSessionActive = status !== 'idle' && status !== 'error';

  return (
    <LiveSessionContext.Provider
      value={{
        status,
        transcript,
        memories,
        isSessionActive,
        startSession,
        stopSession,
        sendText,
        saveMemory,
        deleteMemory,
        refreshMemories,
        clearTranscript,
      }}
    >
      {children}
    </LiveSessionContext.Provider>
  );
}

export function useLiveSession() {
  const ctx = useContext(LiveSessionContext);
  if (!ctx) throw new Error('useLiveSession must be inside LiveSessionProvider');
  return ctx;
}
