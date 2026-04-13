import { localDB } from './storage';
import { GeminiModel, ImageModel } from './supabase';

export { Lead, Activity, Deal } from './storage';

export interface GeminiMessage {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

export interface FunctionCall {
  name: string;
  args: Record<string, unknown>;
}

export interface FunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}

const CRM_TOOLS: FunctionDeclaration[] = [
  {
    name: 'get_all_leads',
    description: 'Retrieve all leads from the CRM database',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_lead_by_name',
    description: 'Find a specific lead by their name',
    parameters: {
      type: 'object',
      properties: { name: { type: 'string', description: 'The name of the lead to search for' } },
      required: ['name'],
    },
  },
  {
    name: 'create_lead',
    description: 'Create a new lead in the CRM',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Full name of the lead' },
        phone: { type: 'string', description: 'Phone number' },
        email: { type: 'string', description: 'Email address' },
        source: { type: 'string', description: 'How they found us', enum: ['walk_in', 'referral', 'website', 'social', 'phone', 'email', 'other'] },
        stage: { type: 'string', description: 'Current stage', enum: ['new', 'contacted', 'qualified', 'test_drive', 'negotiating', 'closed_won', 'closed_lost'] },
        vehicle_details: { type: 'string', description: 'Vehicle interest' },
        budget: { type: 'string', description: 'Budget in dollars' },
        timing: { type: 'string', description: 'When they want to buy' },
        notes: { type: 'string', description: 'Additional notes' },
      },
      required: ['name'],
    },
  },
  {
    name: 'update_lead_stage',
    description: 'Update the stage of an existing lead',
    parameters: {
      type: 'object',
      properties: {
        lead_id: { type: 'string', description: 'The ID of the lead' },
        stage: { type: 'string', description: 'New stage', enum: ['new', 'contacted', 'qualified', 'test_drive', 'negotiating', 'closed_won', 'closed_lost'] },
      },
      required: ['lead_id', 'stage'],
    },
  },
  {
    name: 'log_activity',
    description: 'Log an activity for a lead',
    parameters: {
      type: 'object',
      properties: {
        lead_id: { type: 'string', description: 'The lead ID' },
        type: { type: 'string', description: 'Activity type', enum: ['call', 'text', 'email', 'test_drive', 'voice_note', 'note'] },
        outcome: { type: 'string', description: 'What happened' },
        notes: { type: 'string', description: 'Additional notes' },
      },
      required: ['lead_id', 'type'],
    },
  },
  {
    name: 'draft_followup_message',
    description: 'Draft a personalized follow-up text or email for a lead',
    parameters: {
      type: 'object',
      properties: {
        lead_id: { type: 'string', description: 'The lead ID' },
        type: { type: 'string', description: 'Message type', enum: ['text', 'email'] },
        context: { type: 'string', description: 'Context or reason for follow-up' },
      },
      required: ['lead_id', 'type'],
    },
  },
  {
    name: 'get_pipeline_summary',
    description: 'Get a summary of the current sales pipeline',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_todays_followups',
    description: 'Get leads that need follow-up today (no contact in 48+ hours)',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_commission_formula',
    description: 'Get the current commission formula settings (front-end %, back-end %, mini flat, pack)',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'update_commission_formula',
    description: 'Update the commission formula. Can update any or all fields: front_end_pct, back_end_pct, mini_flat, pack_amount',
    parameters: {
      type: 'object',
      properties: {
        front_end_pct: { type: 'string', description: 'Front-end gross commission percentage (e.g. 25 for 25%)' },
        back_end_pct: { type: 'string', description: 'Back-end/F&I gross commission percentage (e.g. 5 for 5%)' },
        mini_flat: { type: 'string', description: 'Minimum flat commission per deal in dollars' },
        pack_amount: { type: 'string', description: 'Pack amount deducted from gross before commission calculation' },
      },
    },
  },
  {
    name: 'get_dealer_fees',
    description: 'Get the current dealer fees (doc fee, title fee, tax rate, store pack)',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'update_dealer_fees',
    description: 'Update dealer fees. Can update doc_fee, title_fee, tax_rate, or store_pack',
    parameters: {
      type: 'object',
      properties: {
        doc_fee: { type: 'string', description: 'Documentation fee in dollars' },
        title_fee: { type: 'string', description: 'Title and registration fee in dollars' },
        tax_rate: { type: 'string', description: 'Sales tax rate as a percentage (e.g. 8.25 for 8.25%)' },
        store_pack: { type: 'string', description: 'Store pack amount in dollars' },
      },
    },
  },
  {
    name: 'get_follow_up_sequence',
    description: 'Get the follow-up sequence steps for a lead type',
    parameters: {
      type: 'object',
      properties: {
        lead_type: { type: 'string', description: 'Lead type', enum: ['internet', 'walk_in', 'referral', 'post_sale'] },
      },
      required: ['lead_type'],
    },
  },
  {
    name: 'estimate_commission_for_deal',
    description: 'Estimate commission for a deal using the saved commission formula',
    parameters: {
      type: 'object',
      properties: {
        sale_price: { type: 'string', description: 'Sale price of the vehicle in dollars' },
        invoice: { type: 'string', description: 'Invoice/cost of the vehicle in dollars' },
        back_end_gross: { type: 'string', description: 'Back-end/F&I gross in dollars (optional)' },
      },
      required: ['sale_price', 'invoice'],
    },
  },
];

async function executeFunctionCall(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case 'get_all_leads': {
      const leads = await localDB.leads.getAll();
      if (leads.length === 0) return 'No leads in the CRM yet.';
      return JSON.stringify(leads.map((l) => ({ id: l.id, name: l.name, stage: l.stage, vehicle: l.vehicle_details, budget: l.budget })));
    }
    case 'get_lead_by_name': {
      const leads = await localDB.leads.getAll();
      const nameQuery = (args.name as string).toLowerCase();
      const found = leads.filter((l) => l.name.toLowerCase().includes(nameQuery));
      if (found.length === 0) return `No lead found with name containing "${args.name}"`;
      return JSON.stringify(found[0]);
    }
    case 'create_lead': {
      const newLead = await localDB.leads.create({
        name: (args.name as string) || 'Unknown',
        phone: (args.phone as string) || '',
        email: (args.email as string) || '',
        source: (args.source as any) || 'other',
        stage: (args.stage as any) || 'new',
        vin: '',
        vehicle_details: (args.vehicle_details as string) || '',
        budget: parseFloat((args.budget as string) || '0') || 0,
        timing: (args.timing as string) || '',
        notes: (args.notes as string) || '',
      });
      return `Lead created: ${newLead.name} (ID: ${newLead.id})`;
    }
    case 'update_lead_stage': {
      const updated = await localDB.leads.update(args.lead_id as string, { stage: args.stage as any });
      if (!updated) return `Lead not found with ID ${args.lead_id}`;
      return `Updated ${updated.name}'s stage to ${args.stage}`;
    }
    case 'log_activity': {
      const lead = await localDB.leads.getById(args.lead_id as string);
      if (!lead) return `Lead not found with ID ${args.lead_id}`;
      await localDB.activities.create({
        lead_id: args.lead_id as string,
        type: (args.type as any) || 'note',
        timestamp: new Date().toISOString(),
        outcome: (args.outcome as string) || '',
        notes: (args.notes as string) || '',
      });
      return `Activity logged for ${lead.name}: ${args.type}`;
    }
    case 'draft_followup_message': {
      const lead = await localDB.leads.getById(args.lead_id as string);
      if (!lead) return `Lead not found with ID ${args.lead_id}`;
      const firstName = lead.name.split(' ')[0];
      const vehicle = lead.vehicle_details || 'the vehicle';
      const isText = args.type === 'text';
      return isText
        ? `Draft text for ${lead.name}: "Hey ${firstName}! Just checking in on the ${vehicle} — still looking? I have some great options for you. Let me know if you'd like to come in!"`
        : `Draft email for ${lead.name}:\n\nHi ${lead.name},\n\nI wanted to follow up on your interest in the ${vehicle}. I'd love to get you in for a test drive at your convenience.\n\nLet me know when works best!\n\nBest,\n[Your Name]`;
    }
    case 'get_pipeline_summary': {
      const leads = await localDB.leads.getAll();
      const byStage = leads.reduce((acc, l) => { acc[l.stage] = (acc[l.stage] || 0) + 1; return acc; }, {} as Record<string, number>);
      const totalValue = leads.reduce((sum, l) => sum + (l.budget || 0), 0);
      const hot = leads.filter((l) => ['negotiating', 'test_drive'].includes(l.stage)).length;
      return JSON.stringify({ totalLeads: leads.length, byStage, totalPipelineValue: totalValue, hotLeads: hot });
    }
    case 'get_todays_followups': {
      const leads = await localDB.leads.getAll();
      const twoDaysAgo = Date.now() - 48 * 3600 * 1000;
      const needsFollowup = leads.filter((l) =>
        new Date(l.last_touch).getTime() < twoDaysAgo && !['closed_won', 'closed_lost'].includes(l.stage)
      );
      if (needsFollowup.length === 0) return "You're all caught up! No leads need follow-up today.";
      return JSON.stringify(needsFollowup.map((l) => ({ name: l.name, stage: l.stage, vehicle: l.vehicle_details, lastTouch: l.last_touch })));
    }
    case 'get_commission_formula': {
      const settings = await localDB.settings.get();
      const f = settings.commission_formula;
      return JSON.stringify({
        front_end_pct: f.front_end_pct,
        back_end_pct: f.back_end_pct,
        mini_flat: f.mini_flat,
        pack_amount: f.pack_amount,
        tier_bonuses: f.tier_bonuses,
      });
    }
    case 'update_commission_formula': {
      const settings = await localDB.settings.get();
      const current = settings.commission_formula;
      const updated = {
        ...current,
        ...(args.front_end_pct !== undefined ? { front_end_pct: parseFloat(args.front_end_pct as string) } : {}),
        ...(args.back_end_pct !== undefined ? { back_end_pct: parseFloat(args.back_end_pct as string) } : {}),
        ...(args.mini_flat !== undefined ? { mini_flat: parseFloat(args.mini_flat as string) } : {}),
        ...(args.pack_amount !== undefined ? { pack_amount: parseFloat(args.pack_amount as string) } : {}),
      };
      await localDB.settings.update({ commission_formula: updated });
      return `Commission formula updated: ${updated.front_end_pct}% front / ${updated.back_end_pct}% back / $${updated.mini_flat} mini / $${updated.pack_amount} pack`;
    }
    case 'get_dealer_fees': {
      const settings = await localDB.settings.get();
      const f = settings.dealer_fees;
      return JSON.stringify({ doc_fee: f.doc_fee, title_fee: f.title_fee, tax_rate: f.tax_rate, store_pack: f.store_pack });
    }
    case 'update_dealer_fees': {
      const settings = await localDB.settings.get();
      const current = settings.dealer_fees;
      const updated = {
        ...current,
        ...(args.doc_fee !== undefined ? { doc_fee: parseFloat(args.doc_fee as string) } : {}),
        ...(args.title_fee !== undefined ? { title_fee: parseFloat(args.title_fee as string) } : {}),
        ...(args.tax_rate !== undefined ? { tax_rate: parseFloat(args.tax_rate as string) } : {}),
        ...(args.store_pack !== undefined ? { store_pack: parseFloat(args.store_pack as string) } : {}),
      };
      await localDB.settings.update({ dealer_fees: updated });
      return `Dealer fees updated: Doc Fee $${updated.doc_fee}, Title $${updated.title_fee}, Tax ${updated.tax_rate}%, Pack $${updated.store_pack}`;
    }
    case 'get_follow_up_sequence': {
      const settings = await localDB.settings.get();
      const seq = settings.follow_up_sequences.find((s) => s.lead_type === args.lead_type);
      if (!seq) return `No follow-up sequence found for ${args.lead_type}`;
      return JSON.stringify(seq);
    }
    case 'estimate_commission_for_deal': {
      const settings = await localDB.settings.get();
      const f = settings.commission_formula;
      const salePrice = parseFloat(args.sale_price as string) || 0;
      const invoice = parseFloat(args.invoice as string) || 0;
      const backEndGross = parseFloat((args.back_end_gross as string) || '0') || 0;
      const frontGross = Math.max(0, salePrice - invoice - f.pack_amount);
      const frontComm = frontGross * (f.front_end_pct / 100);
      const backComm = backEndGross * (f.back_end_pct / 100);
      const total = Math.max(frontComm + backComm, f.mini_flat);
      return `Commission estimate for $${salePrice.toLocaleString()} sale:\n• Front gross: $${frontGross.toLocaleString()} → $${frontComm.toFixed(0)} (${f.front_end_pct}%)\n• Back/F&I: $${backEndGross.toLocaleString()} → $${backComm.toFixed(0)} (${f.back_end_pct}%)\n• Total commission: $${total.toFixed(2)} (mini: $${f.mini_flat})`;
    }
    default:
      return `Unknown function: ${name}`;
  }
}

export async function sendGeminiMessage(
  apiKey: string,
  model: GeminiModel,
  history: GeminiMessage[],
  userMessage: string,
): Promise<string> {
  if (!apiKey) {
    return 'Please add your Gemini API key in Settings to use AI features.';
  }

  const settings = await localDB.settings.get();
  const repName = settings.rep_name || 'the salesperson';
  const dealership = settings.dealership_name ? ` at ${settings.dealership_name}` : '';

  const systemInstruction = `You are RepVault AI, a personal car sales assistant for ${repName}${dealership}.
You have direct access to their CRM data and settings. You can read/create/update leads, log activities, draft messages, and read/update commission formula and dealer fees.
Commission formula: ${settings.commission_formula.front_end_pct}% front / ${settings.commission_formula.back_end_pct}% back / $${settings.commission_formula.mini_flat} mini / $${settings.commission_formula.pack_amount} pack.
Dealer fees: Doc $${settings.dealer_fees.doc_fee} / Title $${settings.dealer_fees.title_fee} / Tax ${settings.dealer_fees.tax_rate}%.
Be concise and professional. When making changes, confirm what you did.
Current date: ${new Date().toLocaleDateString()}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const messages = [...history, { role: 'user' as const, parts: [{ text: userMessage }] }];

  let attempts = 0;
  let responseText = '';

  while (attempts < 5) {
    const body = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: messages,
      tools: [{ function_declarations: CRM_TOOLS }],
      tool_config: { function_calling_config: { mode: 'AUTO' } },
      generation_config: { temperature: 0.7, max_output_tokens: 1024 },
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini API error: ${response.status} ${err}`);
    }

    const data = await response.json();
    const candidate = data.candidates?.[0];
    if (!candidate) throw new Error('No response from Gemini');

    const parts = candidate.content?.parts || [];
    const functionCalls = parts.filter((p: any) => p.functionCall);
    const textParts = parts.filter((p: any) => p.text);

    if (functionCalls.length === 0) {
      responseText = textParts.map((p: any) => p.text).join('');
      break;
    }

    messages.push({ role: 'model', parts });
    const functionResults = [];
    for (const part of functionCalls) {
      const { name, args } = part.functionCall;
      const result = await executeFunctionCall(name, args);
      functionResults.push({ functionResponse: { name, response: { result } } });
    }
    messages.push({ role: 'user', parts: functionResults });
    attempts++;
  }

  return responseText || "I've completed the requested actions.";
}

export interface CommissionParseMessage {
  role: 'user' | 'model';
  text: string;
}

interface GeminiContentPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  functionCall?: { name: string; args: Record<string, unknown> };
}

export interface CommissionParseResult {
  type: 'question' | 'parsed';
  question?: string;
  formula?: Record<string, unknown>;
  rawJson?: string;
}

const COMMISSION_SYSTEM_PROMPT = `You are an expert automotive dealership pay plan analyst.
Your job is to extract commission plan details from a salesperson's description, photo, or document.
You understand all common pay plan structures: front-end gross %, back-end/F&I %, mini flat commissions, pack deductions, tiered volume bonuses (units → bonus), spiff bonuses for specific vehicle types (e.g. trucks, EVs), retro pay (retroactive bonus when hitting a unit threshold), per-unit bonuses, and house deal splits.

When you have enough information, respond ONLY with a valid JSON object using this schema (include only fields that were mentioned):
{
  "front_end_pct": <number, e.g. 25 for 25%>,
  "back_end_pct": <number, e.g. 5 for 5%>,
  "mini_flat": <number, minimum commission per deal in dollars>,
  "pack_amount": <number, amount deducted from gross before commission calc>,
  "tier_bonuses": [{"units": <number>, "bonus": <number per unit or flat>}],
  "volume_bonuses": [{"units": <number threshold>, "bonus_per_unit": <extra $ per unit for that month>}],
  "spiffs": {"<vehicle_category>": <dollar amount per unit>},
  "retro_pay": {"threshold_units": <number>, "amount": <dollar bonus>},
  "unit_bonus": <flat dollar bonus per unit sold>,
  "house_deal_split": <percentage rep earns on house/dealer deals>
}

If information is ambiguous or missing critical fields, ask ONE concise clarifying question.
Do NOT ask multiple questions at once. Ask the most important one.
Do NOT include explanations — respond with EITHER the JSON object OR a single question.`;

export async function parseCommissionPlan(
  apiKey: string,
  input: string,
  history: CommissionParseMessage[],
  imageBase64?: string,
  imageMimeType?: string,
): Promise<CommissionParseResult> {
  if (!apiKey) {
    return { type: 'parsed', formula: {}, rawJson: '{}' };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

  const messages: Array<{ role: string; parts: unknown[] }> = [];

  for (const msg of history) {
    messages.push({ role: msg.role, parts: [{ text: msg.text }] });
  }

  const userParts: unknown[] = [];

  if (imageBase64 && imageMimeType) {
    userParts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
    if (input) userParts.push({ text: input });
    else userParts.push({ text: 'Please analyze this pay plan document and extract my commission structure.' });
  } else {
    userParts.push({ text: input });
  }

  messages.push({ role: 'user', parts: userParts });

  const body = {
    system_instruction: { parts: [{ text: COMMISSION_SYSTEM_PROMPT }] },
    contents: messages,
    generation_config: { temperature: 0.2, max_output_tokens: 1024 },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini API error: ${response.status} ${err}`);
  }

  const data = await response.json();
  const parts: GeminiContentPart[] = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? '').join('');

  const trimmed = text.trim();

  const jsonMatch = trimmed.match(/```(?:json)?\s*([\s\S]+?)\s*```/) || trimmed.match(/(\{[\s\S]+\})/);
  if (jsonMatch) {
    try {
      const raw = jsonMatch[1].trim();
      const formula = JSON.parse(raw);
      return { type: 'parsed', formula, rawJson: raw };
    } catch {
    }
  }

  return { type: 'question', question: trimmed };
}

export async function generateImageWithGemini(
  apiKey: string,
  model: ImageModel,
  prompt: string
): Promise<string | null> {
  if (!apiKey) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generation_config: { response_modalities: ['IMAGE', 'TEXT'] },
    }),
  });

  if (!response.ok) throw new Error(`Image generation error: ${response.status}`);

  const data = await response.json();
  const imgParts: GeminiContentPart[] = data.candidates?.[0]?.content?.parts ?? [];
  const imagePart = imgParts.find((p) => p.inlineData?.mimeType?.startsWith('image/'));
  if (imagePart?.inlineData) return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
  return null;
}
