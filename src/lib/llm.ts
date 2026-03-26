import type { SessionRecord, Decision } from './types.js';

interface LLMConfig {
  provider: 'openai' | 'anthropic';
  model: string;
  apiKey: string;
  baseUrl: string;
}

function getLLMConfig(): LLMConfig | null {
  const apiKey = process.env.INSPECTOR_LLM_API_KEY
    || process.env.OPENAI_API_KEY
    || process.env.ANTHROPIC_API_KEY;

  if (!apiKey) return null;

  if (process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY) {
    return {
      provider: 'anthropic',
      model: process.env.INSPECTOR_LLM_MODEL || 'claude-sonnet-4-20250514',
      apiKey,
      baseUrl: process.env.INSPECTOR_LLM_BASE_URL || 'https://api.anthropic.com',
    };
  }

  return {
    provider: 'openai',
    model: process.env.INSPECTOR_LLM_MODEL || 'gpt-4o-mini',
    apiKey,
    baseUrl: process.env.INSPECTOR_LLM_BASE_URL || 'https://api.openai.com',
  };
}

const EXTRACTION_PROMPT = `You are an intent extraction system. Analyze the following AI coding session conversation and extract structured information.

Return a JSON object with these fields:
{
  "summary": "One-line summary of what this session accomplished",
  "motivation": "Why this work was needed",
  "decisions": [
    {
      "decision": "What was decided",
      "rationale": "Why this decision was made",
      "alternatives_considered": ["Alternative 1", "Alternative 2"],
      "rejection_reasons": ["Why alt 1 was rejected", "Why alt 2 was rejected"]
    }
  ],
  "constraints_discovered": ["Constraint 1", "Constraint 2"],
  "files_touched": [
    { "path": "src/file.ts", "change_type": "new_file|major_refactor|minor_update|deleted" }
  ]
}

Only include fields that are clearly present in the conversation. Return valid JSON only, no markdown fences.`;

async function callOpenAI(config: LLMConfig, conversationText: string): Promise<string> {
  const response = await fetch(`${config.baseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: EXTRACTION_PROMPT },
        { role: 'user', content: conversationText },
      ],
      temperature: 0.1,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message?.content || '';
}

async function callAnthropic(config: LLMConfig, conversationText: string): Promise<string> {
  const response = await fetch(`${config.baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 2000,
      system: EXTRACTION_PROMPT,
      messages: [
        { role: 'user', content: conversationText },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Anthropic API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { content: { type: string; text: string }[] };
  const textBlock = data.content.find(c => c.type === 'text');
  return textBlock?.text || '';
}

function parseExtractionResult(raw: string): {
  summary?: string;
  motivation?: string;
  decisions?: Decision[];
  constraints_discovered?: string[];
  files_touched?: { path: string; change_type: string }[];
} {
  try {
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return { summary: raw.split('\n')[0] };
  }
}

function templateExtract(conversationText: string, filesModified: string[]): Partial<SessionRecord> {
  const lines = conversationText.split('\n').filter(l => l.trim());
  const summary = lines[0] || 'Unknown session intent';

  return {
    intent: {
      summary,
      motivation: lines.length > 1 ? lines.slice(1, 3).join(' ') : undefined,
    },
    files_touched: filesModified.map(path => ({
      path,
      change_type: 'minor_update' as const,
    })),
    decisions: [],
    constraints_discovered: [],
  };
}

export async function extractIntentWithLLM(
  conversationText: string,
  filesModified: string[],
): Promise<Partial<SessionRecord>> {
  const config = getLLMConfig();

  if (!config) {
    return templateExtract(conversationText, filesModified);
  }

  try {
    let raw: string;
    if (config.provider === 'anthropic') {
      raw = await callAnthropic(config, conversationText);
    } else {
      raw = await callOpenAI(config, conversationText);
    }

    const parsed = parseExtractionResult(raw);

    return {
      intent: {
        summary: parsed.summary || 'Unknown session intent',
        motivation: parsed.motivation,
      },
      decisions: parsed.decisions || [],
      constraints_discovered: parsed.constraints_discovered || [],
      files_touched: parsed.files_touched?.map(f => ({
        path: f.path,
        change_type: (f.change_type as 'new_file' | 'major_refactor' | 'minor_update' | 'deleted') || 'minor_update',
      })) || filesModified.map(path => ({
        path,
        change_type: 'minor_update' as const,
      })),
    };
  } catch (err) {
    console.error('[Inspector] LLM extraction failed, falling back to template:', err);
    return templateExtract(conversationText, filesModified);
  }
}

export function isLLMConfigured(): boolean {
  return getLLMConfig() !== null;
}
