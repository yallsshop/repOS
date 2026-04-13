import { localDB, Lead, Activity, Deal } from './storage';
import { GeminiModel, ImageModel } from './supabase';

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
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_lead_by_name',
    description: 'Find a specific lead by their name',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'The name of the lead to search for' },
      },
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
        source: {
          type: 'string',
          description: 'How they found us',
          enum: ['walk_in', 'referral', 'website', 'social', 'phone', 'email', 'other'],
        },
        stage: {
          type: 'string',
          description: 'Current stage in the pipeline',
          enum: ['new', 'contacted', 'qualified', 'test_drive', 'negotiating', 'closed_won', 'closed_lost'],
        },
        vehicle_details: { type: 'string', description: 'Vehicle the lead is interested in' },
        budget: { type: 'string', description: 'Budget amount in dollars' },
        timing: { type: 'string', description: 'When they want to buy' },
        notes: { type: 'string', description: 'Additional notes about the lead' },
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
        lead_id: { type: 'string', description: 'The ID of the lead to update' },
        stage: {
          type: 'string',
          description: 'New stage',
          enum: ['new', 'contacted', 'qualified', 'test_drive', 'negotiating', 'closed_won', 'closed_lost'],
        },
      },
      required: ['lead_id', 'stage'],
    },
  },
  {
    name: 'log_activity',
    description: 'Log an activity (call, text, email, test drive) for a lead',
    parameters: {
      type: 'object',
      properties: {
        lead_id: { type: 'string', description: 'The lead ID to log activity for' },
        type: {
          type: 'string',
          description: 'Type of activity',
          enum: ['call', 'text', 'email', 'test_drive', 'voice_note', 'note'],
        },
        outcome: { type: 'string', description: 'What happened / result' },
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
        context: { type: 'string', description: 'Any specific context or reason for the follow-up' },
      },
      required: ['lead_id', 'type'],
    },
  },
  {
    name: 'get_pipeline_summary',
    description: 'Get a summary of the current sales pipeline',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_todays_followups',
    description: "Get leads that need follow-up today (no contact in 48+ hours)",
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

async function executeFunctionCall(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case 'get_all_leads': {
      const leads = await localDB.leads.getAll();
      if (leads.length === 0) return 'No leads in the CRM yet.';
      return JSON.stringify(leads.map((l) => ({
        id: l.id, name: l.name, stage: l.stage, vehicle: l.vehicle_details, budget: l.budget
      })));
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
      return `Lead created successfully: ${newLead.name} (ID: ${newLead.id})`;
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
      const isText = args.type === 'text';
      return `Draft ready for ${lead.name}: "${isText
        ? `Hey ${lead.name.split(' ')[0]}! Just checking in on the ${lead.vehicle_details || 'vehicle'} — still looking? I have some great options for you. Let me know if you'd like to come in!`
        : `Hi ${lead.name},\n\nI wanted to follow up on your interest in the ${lead.vehicle_details || 'vehicle'} we discussed. I'd love to get you into the driver's seat for a test drive at your convenience.\n\nLet me know when works best!\n\nBest,\n[Your Name]`
      }"`;
    }
    case 'get_pipeline_summary': {
      const leads = await localDB.leads.getAll();
      const byStage = leads.reduce((acc, l) => {
        acc[l.stage] = (acc[l.stage] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      const totalValue = leads.reduce((sum, l) => sum + (l.budget || 0), 0);
      const hot = leads.filter((l) => ['negotiating', 'test_drive'].includes(l.stage)).length;
      return JSON.stringify({ totalLeads: leads.length, byStage, totalPipelineValue: totalValue, hotLeads: hot });
    }
    case 'get_todays_followups': {
      const leads = await localDB.leads.getAll();
      const twoDaysAgo = Date.now() - 48 * 3600 * 1000;
      const needsFollowup = leads.filter((l) => 
        new Date(l.last_touch).getTime() < twoDaysAgo &&
        !['closed_won', 'closed_lost'].includes(l.stage)
      );
      if (needsFollowup.length === 0) return "You're all caught up! No leads need follow-up today.";
      return JSON.stringify(needsFollowup.map((l) => ({
        name: l.name, stage: l.stage, vehicle: l.vehicle_details, lastTouch: l.last_touch
      })));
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
  onUpdate?: (text: string) => void
): Promise<string> {
  if (!apiKey) {
    return "Please add your Gemini API key in Settings to use AI features.";
  }

  const systemInstruction = `You are RepVault AI, a personal car sales assistant for an individual car salesman. 
You have direct access to their CRM data and can read, create, and update leads, log activities, and draft messages.
Be concise, helpful, and use a professional but friendly tone. 
When creating leads from voice, extract all mentioned details (name, vehicle interest, budget, timing).
Always confirm what you did after completing an action.
Current date: ${new Date().toLocaleDateString()}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const messages = [
    ...history,
    { role: 'user' as const, parts: [{ text: userMessage }] },
  ];

  let attempts = 0;
  let responseText = '';

  while (attempts < 5) {
    const body = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: messages,
      tools: [{ function_declarations: CRM_TOOLS }],
      tool_config: { function_calling_config: { mode: 'AUTO' } },
      generation_config: {
        temperature: 0.7,
        max_output_tokens: 1024,
      },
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
      functionResults.push({
        functionResponse: { name, response: { result } },
      });
    }

    messages.push({ role: 'user', parts: functionResults });
    attempts++;
  }

  return responseText || "I've completed the requested actions.";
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

  if (!response.ok) {
    throw new Error(`Image generation error: ${response.status}`);
  }

  const data = await response.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((p: any) => p.inlineData?.mimeType?.startsWith('image/'));
  if (imagePart) {
    return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
  }
  return null;
}
