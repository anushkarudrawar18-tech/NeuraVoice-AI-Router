/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { Chat, ChatFolder, AppSettings, AdminMetrics, ProviderId, ProviderStatus } from '../src/types';

const DATA_DIR = path.join(process.cwd(), 'data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const CHATS_FILE = path.join(DATA_DIR, 'chats.json');
const FOLDERS_FILE = path.join(DATA_DIR, 'folders.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const METRICS_FILE = path.join(DATA_DIR, 'metrics.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// Helper to read JSON file safely
function readJSON<T>(filePath: string, defaultValue: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T;
    }
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error);
  }
  return defaultValue;
}

// Helper to write JSON file safely
function writeJSON<T>(filePath: string, data: T): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    console.error(`Error writing ${filePath}:`, error);
  }
}

// Standard Initial Settings
const DEFAULT_SETTINGS: AppSettings = {
  currentProvider: 'gemini',
  currentModel: 'gemini-3.5-flash',
  routingMode: 'auto',
  autoSwitch: true,
  retryCount: 3,
  temperature: 0.7,
  topP: 0.9,
  maxTokens: 2048,
  streaming: true,
  theme: 'light',
  language: 'en',
  systemPrompt: 'You are an advanced AI Multi-Provider Assistant. Answer clear and concisely.'
};

// Standard Initial Metrics
const DEFAULT_METRICS: AdminMetrics = {
  activeUsers: 1,
  providerStatus: {
    openai: 'healthy',
    anthropic: 'healthy',
    gemini: 'healthy',
    groq: 'healthy',
    openrouter: 'healthy',
    deepseek: 'healthy',
    ollama: 'healthy'
  },
  providerUsage: {
    openai: 0,
    anthropic: 0,
    gemini: 0,
    groq: 0,
    openrouter: 0,
    deepseek: 0,
    ollama: 0
  },
  failedRequests: 0,
  fallbackCount: 0,
  averageResponseTime: 450, // in ms
  tokenUsage: { input: 0, output: 0 },
  errorLogs: [],
  dailyStats: [
    { date: '2026-07-01', requests: 12, fallbacks: 1, tokens: 25400 },
    { date: '2026-07-02', requests: 19, fallbacks: 2, tokens: 41200 },
    { date: '2026-07-03', requests: 15, fallbacks: 0, tokens: 31000 },
    { date: '2026-07-04', requests: 28, fallbacks: 4, tokens: 59000 },
    { date: '2026-07-05', requests: 35, fallbacks: 5, tokens: 72100 }
  ]
};

export class Database {
  // Chats
  static getChats(): Chat[] {
    return readJSON<Chat[]>(CHATS_FILE, []);
  }

  static saveChats(chats: Chat[]): void {
    writeJSON(CHATS_FILE, chats);
  }

  // Folders
  static getFolders(): ChatFolder[] {
    return readJSON<ChatFolder[]>(FOLDERS_FILE, []);
  }

  static saveFolders(folders: ChatFolder[]): void {
    writeJSON(FOLDERS_FILE, folders);
  }

  // Settings
  static getSettings(): AppSettings {
    return readJSON<AppSettings>(SETTINGS_FILE, DEFAULT_SETTINGS);
  }

  static saveSettings(settings: AppSettings): void {
    writeJSON(SETTINGS_FILE, settings);
  }

  // Admin Metrics
  static getMetrics(): AdminMetrics {
    const metrics = readJSON<AdminMetrics>(METRICS_FILE, DEFAULT_METRICS);
    // Ensure all providers are represented
    if (!metrics.providerStatus) metrics.providerStatus = DEFAULT_METRICS.providerStatus;
    if (!metrics.providerUsage) metrics.providerUsage = DEFAULT_METRICS.providerUsage;
    if (!metrics.modelTokensUsed) metrics.modelTokensUsed = {};
    return metrics;
  }

  static saveMetrics(metrics: AdminMetrics): void {
    writeJSON(METRICS_FILE, metrics);
  }

  static logError(provider: ProviderId, model: string, errorMsg: string): void {
    const metrics = this.getMetrics();
    metrics.failedRequests += 1;
    metrics.errorLogs.unshift({
      timestamp: new Date().toISOString(),
      provider,
      model,
      error: errorMsg
    });
    // Limit logs to last 50 entries
    if (metrics.errorLogs.length > 50) {
      metrics.errorLogs = metrics.errorLogs.slice(0, 50);
    }
    this.saveMetrics(metrics);
  }

  // Users database for authentication
  static getUsers(): any[] {
    return readJSON<any[]>(USERS_FILE, []);
  }

  static saveUsers(users: any[]): void {
    writeJSON(USERS_FILE, users);
  }
}
