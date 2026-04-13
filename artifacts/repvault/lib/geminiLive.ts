import { Platform } from 'react-native';
import { localDB } from './storage';
import { memoryDB } from './memory';

const LIVE_WS_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const LIVE_MODEL = 'gemini-3.1-flash-live-preview';

export type SessionStatus =
  | 'idle'
  | 'connecting'
  | 'ready'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export interface TranscriptEntry {
  id: string;
  text: string;
  isUser: boolean;
  timestamp: string;
}

export interface SessionCallbacks {
  onStatusChange: (status: SessionStatus) => void;
  onTranscript: (entry: TranscriptEntry) => void;
  onError: (error: string) => void;
  onMemorySaved: () => void;
  onCRMChanged: () => void;
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function uint8ToBase64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function pcmBytesToWavBase64(pcmBytes: Uint8Array, sampleRate: number): string {
  const numCh = 1;
  const bps = 16;
  const byteRate = (sampleRate * numCh * bps) / 8;
  const blockAlign = (numCh * bps) / 8;
  const dataLen = pcmBytes.length;
  const buf = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buf);
  const write = (s: string, off: number) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  write('RIFF', 0);
  view.setUint32(4, 36 + dataLen, true);
  write('WAVE', 8);
  write('fmt ', 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bps, true);
  write('data', 36);
  view.setUint32(40, dataLen, true);
  new Uint8Array(buf).set(pcmBytes, 44);
  return uint8ToBase64(new Uint8Array(buf));
}

// ─── CRM tool declarations ─────────────────────────────────────────────────────

const TOOL_DECLARATIONS = [
  {
    name: 'get_all_leads',
    description: 'Get all leads in the CRM. Returns a list of leads with name, vehicle, stage, budget, etc.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'create_lead',
    description: 'Create a new lead in the CRM.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Full name of the lead' },
        phone: { type: 'string', description: 'Phone number' },
        email: { type: 'string', description: 'Email address' },
        vehicle_details: { type: 'string', description: 'Vehicle they are interested in (year, make, model, trim)' },
        budget: { type: 'number', description: 'Budget or target payment amount' },
        source: { type: 'string', description: 'How they came in: walk_in, internet, phone, referral, other' },
        notes: { type: 'string', description: 'Any additional notes' },
      },
      required: ['name'],
    },
  },
  {
    name: 'update_lead',
    description: 'Update an existing lead by name or ID.',
    parameters: {
      type: 'object',
      properties: {
        lead_identifier: { type: 'string', description: 'Lead name or ID to find and update' },
        stage: {
          type: 'string',
          description: 'New stage: new_lead, contacted, qualified, test_drive, negotiating, deal_pending, sold, lost',
        },
        notes: { type: 'string', description: 'Add/update notes' },
        vehicle_details: { type: 'string', description: 'Update vehicle interest' },
        budget: { type: 'number', description: 'Update budget' },
      },
      required: ['lead_identifier'],
    },
  },
  {
    name: 'log_activity',
    description: 'Log a call, text, email, visit, or note for a lead.',
    parameters: {
      type: 'object',
      properties: {
        lead_identifier: { type: 'string', description: 'Lead name or ID' },
        activity_type: {
          type: 'string',
          description: 'Type: call, text, email, visit, note, test_drive, follow_up, other',
        },
        notes: { type: 'string', description: 'What happened or what was said' },
      },
      required: ['lead_identifier', 'activity_type', 'notes'],
    },
  },
  {
    name: 'get_todays_followups',
    description: 'Get leads that need follow-up today or are overdue. Great for morning brief.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_pipeline_summary',
    description: 'Get a summary of the pipeline: total leads, hot leads, estimated pipeline value.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'calculate_commission',
    description: 'Calculate estimated commission for a deal using the saved formula.',
    parameters: {
      type: 'object',
      properties: {
        sale_price: { type: 'number', description: 'Vehicle sale price' },
        invoice_price: { type: 'number', description: 'Invoice / cost to dealer' },
        back_end_gross: { type: 'number', description: 'F&I / back-end gross' },
      },
      required: ['sale_price', 'invoice_price'],
    },
  },
  {
    name: 'draft_followup_message',
    description: 'Draft a personalized follow-up text or email for a lead based on their history.',
    parameters: {
      type: 'object',
      properties: {
        lead_identifier: { type: 'string', description: 'Lead name or ID' },
        channel: { type: 'string', description: 'text or email' },
        context: { type: 'string', description: 'Any extra context for the draft (e.g. "price drop on Tacoma")' },
      },
      required: ['lead_identifier'],
    },
  },
  {
    name: 'get_settings',
    description: 'Get current settings: commission formula, dealer fees, rep name, dealership.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'update_commission_formula',
    description: 'Update the commission formula.',
    parameters: {
      type: 'object',
      properties: {
        front_end_pct: { type: 'number', description: 'Front-end gross commission percentage (e.g. 25 for 25%)' },
        back_end_pct: { type: 'number', description: 'Back-end gross commission percentage' },
        mini_flat: { type: 'number', description: 'Mini deal flat amount in dollars' },
        pack_amount: { type: 'number', description: 'Pack / overhead deducted from front gross before commission' },
      },
      required: [],
    },
  },
  {
    name: 'save_memory',
    description:
      'Save a user preference, procedure, script, or fact to long-term memory. Use when user says "remember that" or "save this".',
    parameters: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The memory content to save, written as a clear statement' },
        category: {
          type: 'string',
          description: 'Category: preference, procedure, reminder, fact, script',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'get_memories',
    description: 'Get all saved long-term memories and preferences.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_commission_progress',
    description: 'Get a spoken summary of commission progress for the current month: units sold, total earned, bonus tier progress, spiff earnings, retro pay status. Use when user asks "What is my commission progress?", "How close am I to my bonus?", "How much have I made this month?", or "What do I need to hit my volume bonus?".',
    parameters: { type: 'object', properties: {}, required: [] },
  },
];

// ─── tool executor ─────────────────────────────────────────────────────────────

async function executeTool(name: string, args: Record<string, unknown>): Promise<string> {
  try {
    switch (name) {
      case 'get_all_leads': {
        const leads = await localDB.leads.getAll();
        if (leads.length === 0) return 'No leads in CRM yet.';
        return leads
          .map(
            (l) =>
              `${l.name} | ${l.vehicle_details || 'no vehicle'} | ${l.stage} | budget: $${l.budget?.toLocaleString() || 'unknown'} | last touch: ${new Date(l.last_touch).toLocaleDateString()}`
          )
          .join('\n');
      }

      case 'create_lead': {
        const lead = await localDB.leads.create({
          name: String(args.name || 'Unknown'),
          phone: String(args.phone || ''),
          email: String(args.email || ''),
          vehicle_details: String(args.vehicle_details || ''),
          budget: Number(args.budget) || 0,
          source: (args.source as any) || 'other',
          stage: 'new_lead',
          notes: String(args.notes || ''),
          vin: '',
          timing: '',
        });
        return `Created lead: ${lead.name} (ID: ${lead.id})`;
      }

      case 'update_lead': {
        const leads = await localDB.leads.getAll();
        const id = String(args.lead_identifier || '');
        const lead = leads.find(
          (l) => l.id === id || l.name.toLowerCase().includes(id.toLowerCase())
        );
        if (!lead) return `Lead not found: ${id}`;
        const updates: Record<string, unknown> = {};
        if (args.stage) updates.stage = args.stage;
        if (args.notes) updates.notes = args.notes;
        if (args.vehicle_details) updates.vehicle_details = args.vehicle_details;
        if (args.budget) updates.budget = Number(args.budget);
        await localDB.leads.update(lead.id, updates as any);
        return `Updated lead: ${lead.name}`;
      }

      case 'log_activity': {
        const leads = await localDB.leads.getAll();
        const id = String(args.lead_identifier || '');
        const lead = leads.find(
          (l) => l.id === id || l.name.toLowerCase().includes(id.toLowerCase())
        );
        if (!lead) return `Lead not found: ${id}`;
        await localDB.activities.create({
          lead_id: lead.id,
          type: (args.activity_type as any) || 'note',
          notes: String(args.notes || ''),
          timestamp: new Date().toISOString(),
          user_id: 'local',
        });
        return `Logged ${args.activity_type} for ${lead.name}`;
      }

      case 'get_todays_followups': {
        const leads = await localDB.leads.getAll();
        const active = leads.filter((l) => !['sold', 'lost'].includes(l.stage));
        const cutoff = Date.now() - 24 * 3600 * 1000;
        const due = active.filter((l) => new Date(l.last_touch).getTime() < cutoff);
        if (due.length === 0) return 'All leads are up to date — no follow-ups overdue.';
        return (
          `${due.length} leads need follow-up:\n` +
          due
            .map(
              (l) =>
                `• ${l.name} — ${l.vehicle_details || 'no vehicle'} (${l.stage}) — last touch ${Math.floor((Date.now() - new Date(l.last_touch).getTime()) / 3600000)}h ago`
            )
            .join('\n')
        );
      }

      case 'get_pipeline_summary': {
        const leads = await localDB.leads.getAll();
        const active = leads.filter((l) => !['sold', 'lost'].includes(l.stage));
        const hot = active.filter((l) =>
          ['test_drive', 'negotiating', 'deal_pending'].includes(l.stage)
        );
        const settings = await localDB.settings.get();
        const f = settings.commission_formula;
        const pipelineValue = hot.reduce((sum, l) => sum + (l.budget || 0), 0);
        return `Total leads: ${leads.length} | Active: ${active.length} | Hot (test drive/nego/pending): ${hot.length} | Pipeline value: $${pipelineValue.toLocaleString()} | Deals sold: ${leads.filter((l) => l.stage === 'sold').length}`;
      }

      case 'calculate_commission': {
        const settings = await localDB.settings.get();
        const f = settings.commission_formula;
        const salePrice = Number(args.sale_price) || 0;
        const invoicePrice = Number(args.invoice_price) || 0;
        const backEndGross = Number(args.back_end_gross) || 0;
        const frontGross = salePrice - invoicePrice - f.pack_amount;
        const frontComm = frontGross > 0 ? frontGross * (f.front_end_pct / 100) : 0;
        const backComm = backEndGross * (f.back_end_pct / 100);
        const total = Math.max(f.mini_flat, frontComm + backComm);
        const isMini = frontComm + backComm < f.mini_flat;
        return `Commission: $${total.toFixed(0)} (${isMini ? 'mini deal' : `front: $${frontComm.toFixed(0)} + back: $${backComm.toFixed(0)}`}). Front gross after pack: $${frontGross.toFixed(0)}.`;
      }

      case 'draft_followup_message': {
        const leads = await localDB.leads.getAll();
        const id = String(args.lead_identifier || '');
        const lead = leads.find(
          (l) => l.id === id || l.name.toLowerCase().includes(id.toLowerCase())
        );
        if (!lead) return `Lead not found: ${id}`;
        const activities = await localDB.activities.getByLeadId(lead.id);
        const lastActivity = activities[0];
        const channel = String(args.channel || 'text');
        const context = args.context ? ` Context: ${args.context}.` : '';
        return (
          `Draft ${channel} for ${lead.name} (${lead.vehicle_details || 'vehicle TBD'}, ${lead.stage}):${context}\n\n` +
          `"Hey ${lead.name.split(' ')[0]}! Just wanted to follow up on the ${lead.vehicle_details || 'vehicle you were looking at'}. ` +
          `${lastActivity ? `We last spoke about ${lastActivity.notes}. ` : ''}` +
          `Happy to answer any questions or work on some numbers — what works best for you?"`
        );
      }

      case 'get_settings': {
        const s = await localDB.settings.get();
        return (
          `Rep: ${s.rep_name || 'Not set'} | Dealership: ${s.dealership_name || 'Not set'}\n` +
          `Commission: ${s.commission_formula.front_end_pct}% front / ${s.commission_formula.back_end_pct}% back / $${s.commission_formula.mini_flat} mini / $${s.commission_formula.pack_amount} pack\n` +
          `Dealer fees: Doc $${s.dealer_fees.doc_fee} / Title $${s.dealer_fees.title_fee} / Tax ${s.dealer_fees.tax_rate}%`
        );
      }

      case 'update_commission_formula': {
        const s = await localDB.settings.get();
        const updated = { ...s.commission_formula };
        if (args.front_end_pct != null) updated.front_end_pct = Number(args.front_end_pct);
        if (args.back_end_pct != null) updated.back_end_pct = Number(args.back_end_pct);
        if (args.mini_flat != null) updated.mini_flat = Number(args.mini_flat);
        if (args.pack_amount != null) updated.pack_amount = Number(args.pack_amount);
        await localDB.settings.update({ commission_formula: updated });
        return `Commission updated: ${updated.front_end_pct}% front / ${updated.back_end_pct}% back / $${updated.mini_flat} mini`;
      }

      case 'save_memory': {
        const content = String(args.content || '');
        const category = (args.category as any) || 'preference';
        await memoryDB.save(content, category);
        return `Saved to memory: "${content}"`;
      }

      case 'get_memories': {
        const memories = await memoryDB.getAll();
        if (memories.length === 0) return 'No saved memories yet.';
        return memories.map((m) => `[${m.category}] ${m.content}`).join('\n');
      }

      case 'get_commission_progress': {
        const { getMonthlyCommissionStats, formatCommissionProgressSpeech } = await import('./commissionStats');
        const { localDB } = await import('./storage');
        const settings = await localDB.settings.get();
        const deals = await localDB.deals.getAll();
        const leads = await localDB.leads.getAll();
        const stats = getMonthlyCommissionStats(settings.commission_formula, deals, leads);
        return formatCommissionProgressSpeech(settings.commission_formula, stats);
      }

      default:
        return `Unknown tool: ${name}`;
    }
  } catch (err) {
    console.error(`Tool error (${name}):`, err);
    return `Error executing ${name}: ${err instanceof Error ? err.message : 'unknown error'}`;
  }
}

// ─── GeminiLiveSession ─────────────────────────────────────────────────────────

export class GeminiLiveSession {
  private ws: WebSocket | null = null;
  private _status: SessionStatus = 'idle';
  private callbacks: Partial<SessionCallbacks> = {};
  private apiKey: string;
  private systemPrompt: string;

  // Web audio
  private recCtx: any = null;
  private playCtx: any = null;
  private mediaStream: any = null;
  private scriptProcessor: any = null;
  private audioQueue: any[] = [];
  private isPlaying = false;
  private playbackScheduledTime = 0;

  // Native audio
  private nativeRecording: any = null;
  private nativeInterval: ReturnType<typeof setInterval> | null = null;

  constructor(apiKey: string, systemPrompt: string) {
    this.apiKey = apiKey;
    this.systemPrompt = systemPrompt;
  }

  setCallbacks(cb: Partial<SessionCallbacks>) {
    this.callbacks = cb;
  }

  get status(): SessionStatus {
    return this._status;
  }

  get isOpen(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private setStatus(s: SessionStatus) {
    this._status = s;
    this.callbacks.onStatusChange?.(s);
  }

  private addTranscript(text: string, isUser: boolean) {
    this.callbacks.onTranscript?.({
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      text,
      isUser,
      timestamp: new Date().toISOString(),
    });
  }

  // ── connect ────────────────────────────────────────────────────────────────

  async connect(): Promise<void> {
    if (this.ws) await this.disconnect();
    this.setStatus('connecting');

    const url = `${LIVE_WS_URL}?key=${this.apiKey}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      const setupMsg = {
        setup: {
          model: `models/${LIVE_MODEL}`,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Puck' },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: this.systemPrompt }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        },
      };
      this.ws!.send(JSON.stringify(setupMsg));
    };

    this.ws.onmessage = (event) => this._handleMessage(event.data);

    this.ws.onerror = () => {
      this.setStatus('error');
      this.callbacks.onError?.('WebSocket connection failed. Check your API key.');
    };

    this.ws.onclose = () => {
      if (this._status !== 'error') this.setStatus('idle');
    };
  }

  // ── message handler ────────────────────────────────────────────────────────

  private async _handleMessage(raw: string) {
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    if (data.setupComplete) {
      this.setStatus('ready');
      return;
    }

    if (data.toolCall) {
      this.setStatus('thinking');
      await this._handleToolCall(data.toolCall);
      return;
    }

    if (data.inputTranscription) {
      const text = data.inputTranscription.transcription?.text || data.inputTranscription.text;
      if (text?.trim()) this.addTranscript(text.trim(), true);
      return;
    }

    if (data.serverContent) {
      const { modelTurn, turnComplete } = data.serverContent;

      // input transcription comes bundled here in Gemini 3.1
      if (data.serverContent.inputTranscription) {
        const t = data.serverContent.inputTranscription.text || data.serverContent.inputTranscription.transcription?.text;
        if (t?.trim()) this.addTranscript(t.trim(), true);
      }

      if (modelTurn?.parts) {
        let fullText = '';
        for (const part of modelTurn.parts) {
          // inline audio PCM at 24 kHz
          if (part.inlineData?.mimeType?.includes('audio/pcm')) {
            this.setStatus('speaking');
            this._enqueueAudio(part.inlineData.data);
          }
          // text transcript of model output
          if (part.text) fullText += part.text;
        }
        if (fullText.trim()) this.addTranscript(fullText.trim(), false);
      }

      // output audio transcription
      if (data.serverContent.outputTranscription) {
        const t = data.serverContent.outputTranscription.text;
        if (t?.trim()) this.addTranscript(t.trim(), false);
      }

      if (turnComplete) {
        // done speaking when queue drains
        if (!this.isPlaying) this.setStatus('listening');
      }
    }
  }

  // ── tool call handler ──────────────────────────────────────────────────────

  private async _handleToolCall(toolCall: any) {
    const responses: any[] = [];
    const crmChangingTools = new Set([
      'create_lead', 'update_lead', 'log_activity',
      'update_commission_formula', 'update_dealer_fees',
    ]);
    let crmChanged = false;
    let memoryChanged = false;

    for (const fc of toolCall.functionCalls || []) {
      const result = await executeTool(fc.name, fc.args || {});
      responses.push({ id: fc.id, name: fc.name, response: { output: result } });
      if (crmChangingTools.has(fc.name)) crmChanged = true;
      if (fc.name === 'save_memory') memoryChanged = true;
    }

    this.ws?.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));

    if (crmChanged) this.callbacks.onCRMChanged?.();
    if (memoryChanged) this.callbacks.onMemorySaved?.();
  }

  // ── send text ──────────────────────────────────────────────────────────────

  sendText(text: string) {
    if (!this.isOpen) return;
    this.ws!.send(JSON.stringify({ realtimeInput: { text } }));
    this.addTranscript(text, true);
    this.setStatus('thinking');
  }

  // ── audio: start recording ─────────────────────────────────────────────────

  async startAudio(): Promise<void> {
    if (Platform.OS === 'web') {
      await this._startWebAudio();
    } else {
      await this._startNativeAudio();
    }
  }

  private async _startWebAudio() {
    try {
      const AC: typeof AudioContext =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      this.recCtx = new AC({ sampleRate: 16000 });
      this.playCtx = new AC({ sampleRate: 24000 });
      this.playbackScheduledTime = this.playCtx.currentTime;

      this.mediaStream = await (navigator as any).mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const src = this.recCtx.createMediaStreamSource(this.mediaStream);
      // ScriptProcessor: deprecated but universally supported in all browsers
      this.scriptProcessor = this.recCtx.createScriptProcessor(4096, 1, 1);

      this.scriptProcessor.onaudioprocess = (e: any) => {
        if (this._status !== 'listening' && this._status !== 'ready') return;
        const float32 = e.inputBuffer.getChannelData(0);
        const int16 = new Int16Array(float32.length);
        for (let i = 0; i < float32.length; i++) {
          int16[i] = Math.max(-32768, Math.min(32767, float32[i] * 32768));
        }
        this._sendAudioChunk(uint8ToBase64(new Uint8Array(int16.buffer)));
      };

      src.connect(this.scriptProcessor);
      this.scriptProcessor.connect(this.recCtx.destination);

      this.setStatus('listening');
    } catch (err) {
      this.setStatus('error');
      this.callbacks.onError?.('Microphone access denied. Please allow mic permissions.');
    }
  }

  private async _startNativeAudio() {
    try {
      const { Audio } = await import('expo-av');
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });

      await this._startNativeChunk();
      this.setStatus('listening');

      // Send a chunk every 600ms
      this.nativeInterval = setInterval(() => this._rotateNativeChunk(), 600);
    } catch (err) {
      this.setStatus('error');
      this.callbacks.onError?.('Microphone access denied on device.');
    }
  }

  private async _startNativeChunk() {
    const { Audio } = await import('expo-av');
    this.nativeRecording = new Audio.Recording();
    await this.nativeRecording.prepareToRecordAsync({
      isMeteringEnabled: false,
      android: {
        extension: '.wav',
        outputFormat: 2, // DEFAULT
        audioEncoder: 3, // AMR_NB
        sampleRate: 8000,
        numberOfChannels: 1,
        bitRate: 128000,
      },
      ios: {
        extension: '.wav',
        outputFormat: 'lpcm',
        audioQuality: Audio.IOSAudioQuality.MIN,
        sampleRate: 16000,
        numberOfChannels: 1,
        bitRate: 256000,
        linearPCMBitDepth: 16,
        linearPCMIsFloat: false,
        linearPCMIsBigEndian: false,
      },
      web: {},
    } as any);
    await this.nativeRecording.startAsync();
  }

  private async _rotateNativeChunk() {
    if (!this.nativeRecording) return;
    try {
      const prev = this.nativeRecording;
      await prev.stopAndUnloadAsync();
      const uri = prev.getURI();

      if (uri && this.isOpen) {
        const { default: FileSystem, EncodingType } = await import('expo-file-system');
        const b64 = await FileSystem.readAsStringAsync(uri, { encoding: EncodingType.Base64 });
        // Strip 44-byte WAV header. Base64 encodes 3 bytes → 4 chars, so 44 bytes ≈ 60 chars
        const stripped = b64.slice(60);
        if (stripped.length > 0) this._sendAudioChunk(stripped);
        FileSystem.deleteAsync(uri, { idempotent: true });
      }

      if (this._status === 'listening' || this._status === 'ready') {
        await this._startNativeChunk();
      }
    } catch {}
  }

  // ── audio: send chunk ──────────────────────────────────────────────────────

  private _sendAudioChunk(base64: string) {
    if (!this.isOpen) return;
    this.ws!.send(
      JSON.stringify({
        realtimeInput: {
          audio: { data: base64, mimeType: 'audio/pcm;rate=16000' },
        },
      })
    );
  }

  // ── audio: playback ────────────────────────────────────────────────────────

  private _enqueueAudio(base64: string) {
    if (Platform.OS === 'web') {
      this._enqueueWebAudio(base64);
    } else {
      this._playNativeAudio(base64);
    }
  }

  private _enqueueWebAudio(base64: string) {
    if (!this.playCtx) return;
    const bytes = base64ToUint8(base64);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
    const buf = this.playCtx.createBuffer(1, float32.length, 24000);
    buf.getChannelData(0).set(float32);
    this.audioQueue.push(buf);
    if (!this.isPlaying) this._drainWebAudio();
  }

  private _drainWebAudio() {
    if (!this.playCtx || this.audioQueue.length === 0) {
      this.isPlaying = false;
      if (this._status === 'speaking') this.setStatus('listening');
      return;
    }
    this.isPlaying = true;
    const buf = this.audioQueue.shift();
    const src = this.playCtx.createBufferSource();
    src.buffer = buf;
    src.connect(this.playCtx.destination);
    const startAt = Math.max(this.playCtx.currentTime, this.playbackScheduledTime);
    src.start(startAt);
    this.playbackScheduledTime = startAt + buf.duration;
    src.onended = () => this._drainWebAudio();
  }

  private async _playNativeAudio(base64: string) {
    try {
      const pcm = base64ToUint8(base64);
      const wavB64 = pcmBytesToWavBase64(pcm, 24000);
      const { default: FileSystem, EncodingType, cacheDirectory } = await import('expo-file-system');
      const uri = `${cacheDirectory}repvault_audio_${Date.now()}.wav`;
      await FileSystem.writeAsStringAsync(uri, wavB64, { encoding: EncodingType.Base64 });
      const { Audio } = await import('expo-av');
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
      sound.setOnPlaybackStatusUpdate((st: any) => {
        if (st.didJustFinish) {
          sound.unloadAsync();
          FileSystem.deleteAsync(uri, { idempotent: true });
          if (this._status === 'speaking') this.setStatus('listening');
        }
      });
    } catch {}
  }

  // ── disconnect ─────────────────────────────────────────────────────────────

  async disconnect(): Promise<void> {
    // Stop web audio
    if (Platform.OS === 'web') {
      this.scriptProcessor?.disconnect();
      this.mediaStream?.getTracks?.()?.forEach((t: any) => t.stop());
      try { this.recCtx?.close(); } catch {}
      try { this.playCtx?.close(); } catch {}
    } else {
      if (this.nativeInterval) clearInterval(this.nativeInterval);
      this.nativeInterval = null;
      try { await this.nativeRecording?.stopAndUnloadAsync(); } catch {}
      this.nativeRecording = null;
    }

    this.audioQueue = [];
    this.isPlaying = false;
    this.recCtx = null;
    this.playCtx = null;
    this.mediaStream = null;
    this.scriptProcessor = null;

    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }

    this.setStatus('idle');
  }
}
