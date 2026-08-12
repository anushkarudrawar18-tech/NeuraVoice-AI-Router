/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ProviderId = 'openai' | 'anthropic' | 'gemini' | 'groq' | 'openrouter' | 'deepseek' | 'ollama';

export interface ModelConfig {
  id: string;
  name: string;
  costPerInputToken: number; // USD per 1M tokens
  costPerOutputToken: number; // USD per 1M tokens
  tokenLimit?: number; // Total token limit for simulation
  remainingTokens?: number; // Remaining tokens before exhaust
}

export type ProviderStatus = 'healthy' | 'degraded' | 'down' | 'simulated_outage';

export interface ProviderConfig {
  id: ProviderId;
  name: string;
  status: ProviderStatus;
  latency: number; // in ms
  remainingCredits: number; // in USD
  priority: number; // lower is higher priority for automatic switching
  models: ModelConfig[];
}

export type RoutingMode = 'manual' | 'auto' | 'cost_optimized';

export interface AppSettings {
  currentProvider: ProviderId;
  currentModel: string;
  routingMode: RoutingMode;
  autoSwitch: boolean;
  retryCount: number;
  temperature: number;
  topP: number;
  maxTokens: number;
  streaming: boolean;
  theme: 'light' | 'dark';
  language: string;
  systemPrompt: string;
}

export type MessageRole = 'user' | 'assistant' | 'system';

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  provider?: ProviderId;
  model?: string;
  isFallback?: boolean;
  fallbackChain?: ProviderId[];
}

export interface Chat {
  id: string;
  title: string;
  folderId?: string | null;
  messages: Message[];
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  agentId: string; // 'general' | 'coding' | 'research' | etc.
  summary?: string;
}

export interface ChatFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  preferredModels: string[];
  avatar: string;
  tools: string[];
}

export interface ErrorLog {
  timestamp: string;
  provider: ProviderId;
  model: string;
  error: string;
}

export interface DailyStat {
  date: string;
  requests: number;
  fallbacks: number;
  tokens: number;
}

export interface AdminMetrics {
  activeUsers: number;
  providerStatus: Record<ProviderId, ProviderStatus>;
  providerUsage: Record<ProviderId, number>; // total requests
  failedRequests: number;
  fallbackCount: number;
  averageResponseTime: number; // in ms
  tokenUsage: { input: number; output: number };
  modelTokensUsed?: Record<string, number>; // total tokens consumed per modelId
  errorLogs: ErrorLog[];
  dailyStats: DailyStat[];
}

export interface ProviderStatusUpdate {
  providerId: ProviderId;
  status: ProviderStatus;
}
