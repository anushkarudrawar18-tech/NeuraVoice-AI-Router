/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from '@google/genai';
import { ProviderId, Message, ModelConfig } from '../src/types';

// Initialize Gemini SDK with process.env.GEMINI_API_KEY
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("Warning: GEMINI_API_KEY environment variable is not defined!");
  }
  return new GoogleGenAI({
    apiKey: apiKey || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

export interface ProviderResponse {
  text: string;
  tokensIn: number;
  tokensOut: number;
}

export interface AIProvider {
  id: ProviderId;
  name: string;
  models: ModelConfig[];
  generateResponse(
    messages: Message[],
    systemPrompt: string,
    config: { temperature?: number; topP?: number; maxTokens?: number; currentModel?: string },
    customApiKey?: string
  ): Promise<ProviderResponse>;
  streamResponse(
    messages: Message[],
    systemPrompt: string,
    config: { temperature?: number; topP?: number; maxTokens?: number; currentModel?: string },
    onChunk: (text: string) => void,
    customApiKey?: string
  ): Promise<ProviderResponse>;
}

// Convert our standard message history to Gemini API format
function mapMessagesToGemini(messages: Message[]) {
  return messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }]
  }));
}

// Map messages to OpenAI API format
function mapMessagesToOpenAI(messages: Message[], systemPrompt: string) {
  const formatted = [];
  if (systemPrompt) {
    formatted.push({ role: 'system', content: systemPrompt });
  }
  messages.forEach(msg => {
    formatted.push({ role: msg.role, content: msg.content });
  });
  return formatted;
}

export const PROVIDERS_CONFIG: Record<ProviderId, { name: string; models: ModelConfig[] }> = {
  gemini: {
    name: 'Google Gemini',
    models: [
      { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', costPerInputToken: 0.075, costPerOutputToken: 0.3, tokenLimit: 40000 },
      { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro (Preview)', costPerInputToken: 1.25, costPerOutputToken: 5.0, tokenLimit: 20000 },
      { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', costPerInputToken: 0.03, costPerOutputToken: 0.1, tokenLimit: 60000 }
    ]
  },
  openai: {
    name: 'OpenAI',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o (Omni)', costPerInputToken: 5.0, costPerOutputToken: 15.0, tokenLimit: 15000 },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', costPerInputToken: 0.15, costPerOutputToken: 0.6, tokenLimit: 30000 },
      { id: 'o1-mini', name: 'o1-mini Reasoning', costPerInputToken: 3.0, costPerOutputToken: 12.0, tokenLimit: 15000 }
    ]
  },
  anthropic: {
    name: 'Anthropic Claude',
    models: [
      { id: 'claude-3-5-sonnet', name: 'Claude 3.5 Sonnet', costPerInputToken: 3.0, costPerOutputToken: 15.0, tokenLimit: 15000 },
      { id: 'claude-3-opus', name: 'Claude 3 Opus', costPerInputToken: 15.0, costPerOutputToken: 75.0, tokenLimit: 8000 },
      { id: 'claude-3-haiku', name: 'Claude 3 Haiku', costPerInputToken: 0.25, costPerOutputToken: 1.25, tokenLimit: 35000 }
    ]
  },
  groq: {
    name: 'Groq',
    models: [
      { id: 'llama-3.1-70b', name: 'Llama 3.1 70B (Groq)', costPerInputToken: 0.59, costPerOutputToken: 0.79, tokenLimit: 25000 },
      { id: 'mixtral-8x7b', name: 'Mixtral 8x7B', costPerInputToken: 0.24, costPerOutputToken: 0.24, tokenLimit: 30000 }
    ]
  },
  openrouter: {
    name: 'OpenRouter',
    models: [
      { id: 'deepseek-r1', name: 'DeepSeek R1 (OpenRouter)', costPerInputToken: 0.55, costPerOutputToken: 2.19, tokenLimit: 20000 },
      { id: 'qwen-2.5-72b', name: 'Qwen 2.5 72B Instruct', costPerInputToken: 0.4, costPerOutputToken: 0.4, tokenLimit: 25000 }
    ]
  },
  deepseek: {
    name: 'DeepSeek',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek V3 (Chat)', costPerInputToken: 0.14, costPerOutputToken: 0.28, tokenLimit: 30000 },
      { id: 'deepseek-coder', name: 'DeepSeek Coder', costPerInputToken: 0.14, costPerOutputToken: 0.28, tokenLimit: 30000 }
    ]
  },
  ollama: {
    name: 'Ollama (Local)',
    models: [
      { id: 'llama3', name: 'Llama 3 (Local)', costPerInputToken: 0.0, costPerOutputToken: 0.0, tokenLimit: 50000 },
      { id: 'mistral', name: 'Mistral (Local)', costPerInputToken: 0.0, costPerOutputToken: 0.0, tokenLimit: 50000 },
      { id: 'qwen', name: 'Qwen (Local)', costPerInputToken: 0.0, costPerOutputToken: 0.0, tokenLimit: 50000 }
    ]
  }
};

function getEnvApiKey(providerId: ProviderId): string | undefined {
  if (providerId === 'openai') return process.env.OPENAI_API_KEY;
  if (providerId === 'anthropic') return process.env.ANTHROPIC_API_KEY;
  if (providerId === 'deepseek') return process.env.DEEPSEEK_API_KEY;
  if (providerId === 'groq') return process.env.GROQ_API_KEY;
  if (providerId === 'openrouter') return process.env.OPENROUTER_API_KEY;
  return undefined;
}

export class ProviderFactory {
  static getProvider(id: ProviderId): AIProvider {
    const config = PROVIDERS_CONFIG[id];
    if (!config) {
      throw new Error(`Unknown provider: ${id}`);
    }

    return {
      id,
      name: config.name,
      models: config.models,

      async generateResponse(messages, systemPrompt, settings, customApiKey) {
        const apiKey = customApiKey || getEnvApiKey(id);
        // If Custom/Server API Key is supplied OR provider is Ollama/Local, try to use direct external API call
        if (apiKey || id === 'ollama') {
          try {
            return await callExternalAPI(id, messages, systemPrompt, settings, apiKey);
          } catch (err: any) {
            console.error(`External API call failed for ${id}:`, err);
            throw err;
          }
        }

        // Default or simulated path using server-side Gemini key
        if (id === 'gemini') {
          return await callRealGemini(messages, systemPrompt, settings);
        } else {
          // Simulate other providers using Gemini
          return await callSimulatedProviderUsingGemini(id, messages, systemPrompt, settings);
        }
      },

      async streamResponse(messages, systemPrompt, settings, onChunk, customApiKey) {
        const apiKey = customApiKey || getEnvApiKey(id);
        // If Custom/Server API Key is supplied OR provider is Ollama/Local, try to use direct external API call
        if (apiKey || id === 'ollama') {
          try {
            return await callExternalAPIStream(id, messages, systemPrompt, settings, onChunk, apiKey);
          } catch (err: any) {
            console.error(`External API streaming failed for ${id}:`, err);
            throw err;
          }
        }

        if (id === 'gemini') {
          return await callRealGeminiStream(messages, systemPrompt, settings, onChunk);
        } else {
          // Simulate other providers using Gemini streaming
          return await callSimulatedProviderUsingGeminiStream(id, messages, systemPrompt, settings, onChunk);
        }
      }
    };
  }
}

// Helper for retrying transient errors (e.g. 503 Unavailable)
async function runWithRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  delayMs = 1000,
  fallbackFn?: () => Promise<T>
): Promise<T> {
  let attempt = 0;
  while (attempt < retries) {
    try {
      return await fn();
    } catch (error: any) {
      attempt++;
      const isRateLimitOr503 = error?.status === 503 || error?.status === 429 || 
                               error?.statusCode === 503 || error?.statusCode === 429 ||
                               error?.message?.includes('503') || error?.message?.includes('429') ||
                               error?.message?.includes('high demand') || error?.message?.includes('temporary') ||
                               error?.message?.includes('UNAVAILABLE');
      
      if (isRateLimitOr503 && attempt < retries) {
        console.warn(`[Gemini Retry] Attempt ${attempt} failed with 503 or transient error. Retrying in ${delayMs}ms...: ${error.message}`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
        delayMs *= 1.5; // exponential backoff
      } else {
        if (fallbackFn) {
          console.warn(`[Gemini Retry] All retries failed or non-transient error. Triggering fallback model...`);
          return await fallbackFn();
        }
        throw error;
      }
    }
  }
  throw new Error('Retries exhausted');
}

// REAL GOOGLE GEMINI CALLS
async function callRealGemini(
  messages: Message[],
  systemPrompt: string,
  settings: any
): Promise<ProviderResponse> {
  const client = getGeminiClient();
  const modelId = settings.currentModel || 'gemini-3.5-flash';
  const contents = mapMessagesToGemini(messages);

  const executeCall = async (targetModel: string) => {
    const response = await client.models.generateContent({
      model: targetModel,
      contents,
      config: {
        systemInstruction: systemPrompt,
        temperature: settings.temperature,
        topP: settings.topP,
        maxOutputTokens: settings.maxTokens
      }
    });
    const text = response.text || '';
    const tokensIn = Math.ceil(JSON.stringify(contents).length / 4);
    const tokensOut = Math.ceil(text.length / 4);
    return { text, tokensIn, tokensOut };
  };

  return runWithRetry(
    () => executeCall(modelId),
    3,
    1000,
    modelId === 'gemini-3.5-flash' ? () => executeCall('gemini-3.1-flash-lite') : undefined
  );
}

async function callRealGeminiStream(
  messages: Message[],
  systemPrompt: string,
  settings: any,
  onChunk: (text: string) => void
): Promise<ProviderResponse> {
  const client = getGeminiClient();
  const modelId = settings.currentModel || 'gemini-3.5-flash';
  const contents = mapMessagesToGemini(messages);

  const executeStream = async (targetModel: string) => {
    const responseStream = await client.models.generateContentStream({
      model: targetModel,
      contents,
      config: {
        systemInstruction: systemPrompt,
        temperature: settings.temperature,
        topP: settings.topP,
        maxOutputTokens: settings.maxTokens
      }
    });

    let text = '';
    for await (const chunk of responseStream) {
      const chunkText = chunk.text || '';
      text += chunkText;
      onChunk(chunkText);
    }

    const tokensIn = Math.ceil(JSON.stringify(contents).length / 4);
    const tokensOut = Math.ceil(text.length / 4);

    return { text, tokensIn, tokensOut };
  };

  return runWithRetry(
    () => executeStream(modelId),
    3,
    1000,
    modelId === 'gemini-3.5-flash' ? () => executeStream('gemini-3.1-flash-lite') : undefined
  );
}

// SIMULATED PROVIDERS VIA GEMINI
async function callSimulatedProviderUsingGemini(
  providerId: ProviderId,
  messages: Message[],
  systemPrompt: string,
  settings: any
): Promise<ProviderResponse> {
  const simulatedModel = settings.currentModel || 'default';
  const providerName = PROVIDERS_CONFIG[providerId]?.name || providerId;
  const simulatedSystemPrompt = `You are an AI assistant simulating the model "${simulatedModel}" by "${providerName}". 
Emulate its unique personality, writing style, formatting preferences, and intelligence level.
${systemPrompt ? '\nOriginal System Instructions:\n' + systemPrompt : ''}`;

  return await callRealGemini(messages, simulatedSystemPrompt, {
    ...settings,
    currentModel: 'gemini-3.5-flash' // Run simulations on the standard fast Flash model
  });
}

async function callSimulatedProviderUsingGeminiStream(
  providerId: ProviderId,
  messages: Message[],
  systemPrompt: string,
  settings: any,
  onChunk: (text: string) => void
): Promise<ProviderResponse> {
  const simulatedModel = settings.currentModel || 'default';
  const providerName = PROVIDERS_CONFIG[providerId]?.name || providerId;
  const simulatedSystemPrompt = `You are an AI assistant simulating the model "${simulatedModel}" by "${providerName}". 
Emulate its unique personality, writing style, formatting preferences, and intelligence level.
${systemPrompt ? '\nOriginal System Instructions:\n' + systemPrompt : ''}`;

  return await callRealGeminiStream(messages, simulatedSystemPrompt, {
    ...settings,
    currentModel: 'gemini-3.5-flash'
  }, onChunk);
}

// REAL CALLS TO THIRD-PARTY APIs (OPENAI, CLAUDE, ETC.) USING CLIENT-SUPPLIED KEYS OR LOCAL OLLAMA
async function callExternalAPI(
  providerId: ProviderId,
  messages: Message[],
  systemPrompt: string,
  settings: any,
  apiKey?: string
): Promise<ProviderResponse> {
  const modelId = settings.currentModel;
  let url = '';
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: any = {};

  if (providerId === 'openai' || providerId === 'groq' || providerId === 'deepseek') {
    url = providerId === 'openai' ? 'https://api.openai.com/v1/chat/completions' :
          providerId === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' :
          'https://api.deepseek.com/v1/chat/completions';

    headers['Authorization'] = `Bearer ${apiKey}`;
    body = {
      model: modelId,
      messages: mapMessagesToOpenAI(messages, systemPrompt),
      temperature: settings.temperature,
      max_tokens: settings.maxTokens,
      top_p: settings.topP,
      stream: false
    };
  } else if (providerId === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = apiKey || '';
    headers['anthropic-version'] = '2023-06-01';
    body = {
      model: modelId,
      system: systemPrompt,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      max_tokens: settings.maxTokens || 1024,
      temperature: settings.temperature,
      stream: false
    };
  } else if (providerId === 'ollama') {
    url = 'http://localhost:11434/api/chat';
    body = {
      model: modelId || 'llama3',
      messages: mapMessagesToOpenAI(messages, systemPrompt),
      options: {
        temperature: settings.temperature
      },
      stream: false
    };
  } else if (providerId === 'openrouter') {
    url = 'https://openrouter.ai/api/v1/chat/completions';
    headers['Authorization'] = `Bearer ${apiKey}`;
    headers['HTTP-Referer'] = 'https://ai.studio/build';
    body = {
      model: modelId,
      messages: mapMessagesToOpenAI(messages, systemPrompt),
      temperature: settings.temperature,
      stream: false
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const textErr = await response.text();
    throw new Error(`API error (${response.status}): ${textErr}`);
  }

  const data = await response.json();
  let text = '';
  let tokensIn = 0;
  let tokensOut = 0;

  if (providerId === 'anthropic') {
    text = data.content?.[0]?.text || '';
    tokensIn = data.usage?.input_tokens || 0;
    tokensOut = data.usage?.output_tokens || 0;
  } else if (providerId === 'ollama') {
    text = data.message?.content || '';
    tokensIn = 0;
    tokensOut = 0;
  } else {
    // OpenAI, Groq, OpenRouter, DeepSeek style
    text = data.choices?.[0]?.message?.content || '';
    tokensIn = data.usage?.prompt_tokens || 0;
    tokensOut = data.usage?.completion_tokens || 0;
  }

  return { text, tokensIn, tokensOut };
}

async function callExternalAPIStream(
  providerId: ProviderId,
  messages: Message[],
  systemPrompt: string,
  settings: any,
  onChunk: (text: string) => void,
  apiKey?: string
): Promise<ProviderResponse> {
  const modelId = settings.currentModel;
  let url = '';
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: any = {};

  if (providerId === 'openai' || providerId === 'groq' || providerId === 'deepseek') {
    url = providerId === 'openai' ? 'https://api.openai.com/v1/chat/completions' :
          providerId === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' :
          'https://api.deepseek.com/v1/chat/completions';

    headers['Authorization'] = `Bearer ${apiKey}`;
    body = {
      model: modelId,
      messages: mapMessagesToOpenAI(messages, systemPrompt),
      temperature: settings.temperature,
      max_tokens: settings.maxTokens,
      top_p: settings.topP,
      stream: true
    };
  } else if (providerId === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers['x-api-key'] = apiKey || '';
    headers['anthropic-version'] = '2023-06-01';
    body = {
      model: modelId,
      system: systemPrompt,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      max_tokens: settings.maxTokens || 1024,
      temperature: settings.temperature,
      stream: true
    };
  } else if (providerId === 'ollama') {
    url = 'http://localhost:11434/api/chat';
    body = {
      model: modelId || 'llama3',
      messages: mapMessagesToOpenAI(messages, systemPrompt),
      options: {
        temperature: settings.temperature
      },
      stream: true
    };
  } else if (providerId === 'openrouter') {
    url = 'https://openrouter.ai/api/v1/chat/completions';
    headers['Authorization'] = `Bearer ${apiKey}`;
    headers['HTTP-Referer'] = 'https://ai.studio/build';
    body = {
      model: modelId,
      messages: mapMessagesToOpenAI(messages, systemPrompt),
      temperature: settings.temperature,
      stream: true
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const textErr = await response.text();
    throw new Error(`API error (${response.status}): ${textErr}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Response body reader is not available');
  }

  const decoder = new TextDecoder('utf-8');
  let text = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const cleanLine = line.trim();
      if (!cleanLine) continue;

      if (providerId === 'anthropic') {
        if (cleanLine.startsWith('data:')) {
          try {
            const data = JSON.parse(cleanLine.substring(5).trim());
            if (data.type === 'content_block_delta' && data.delta?.text) {
              const chunk = data.delta.text;
              text += chunk;
              onChunk(chunk);
            }
          } catch (_) {}
        }
      } else if (providerId === 'ollama') {
        try {
          const data = JSON.parse(cleanLine);
          if (data.message?.content) {
            const chunk = data.message.content;
            text += chunk;
            onChunk(chunk);
          }
        } catch (_) {}
      } else {
        // OpenAI / SSE format
        if (cleanLine === 'data: [DONE]') continue;
        if (cleanLine.startsWith('data:')) {
          try {
            const data = JSON.parse(cleanLine.substring(5).trim());
            const chunk = data.choices?.[0]?.delta?.content || '';
            if (chunk) {
              text += chunk;
              onChunk(chunk);
            }
          } catch (_) {}
        }
      }
    }
  }

  return {
    text,
    tokensIn: Math.ceil(JSON.stringify(messages).length / 4),
    tokensOut: Math.ceil(text.length / 4)
  };
}
