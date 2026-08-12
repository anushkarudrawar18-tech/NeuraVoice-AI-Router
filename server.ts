/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { Database } from './server/db';
import { PROVIDERS_CONFIG, ProviderFactory } from './server/providers';
import { SmartRouter, FAILOVER_PRIORITY_ORDER } from './server/routing';
import { AgentManager } from './server/agents';
import { Message, Chat, ChatFolder, AppSettings, ProviderId, ProviderStatus } from './src/types';

const app = express();
const PORT = 3000;

app.use(express.json());

// Session/Mock Authentication context
let currentUser: any = {
  uid: 'anon-12345',
  email: 'guest@ai-multiproviders.org',
  displayName: 'Developer Guest',
  isAnonymous: true
};

// Background task to monitor provider health
// Updates every 30 seconds or 1 minute to simulate real health checks
function runHealthCheck() {
  try {
    const metrics = Database.getMetrics();
    const providers = Object.keys(PROVIDERS_CONFIG) as ProviderId[];

    providers.forEach(pid => {
      // Don't overwrite simulated outages
      if (metrics.providerStatus[pid] === 'simulated_outage') {
        return;
      }

      // Random status (95% healthy, 3% degraded, 2% down)
      const rand = Math.random();
      let status: ProviderStatus = 'healthy';
      if (rand > 0.98) {
        status = 'down';
      } else if (rand > 0.95) {
        status = 'degraded';
      }

      metrics.providerStatus[pid] = status;

      // Simulate a realistic latency
      const baseLatencies: Record<ProviderId, number> = {
        gemini: 250,
        openai: 450,
        anthropic: 650,
        groq: 120,
        openrouter: 700,
        deepseek: 500,
        ollama: 50
      };

      const variance = Math.floor((Math.random() - 0.5) * 80);
      metrics.providerStatus[pid] = status;
      // Latency is base + variance
      const actualLatency = Math.max(20, baseLatencies[pid] + variance);
      // If down, latency is 0 or -1
      metrics.providerStatus[pid] === 'down' 
        ? (metrics.providerUsage[pid] = metrics.providerUsage[pid] || 0)
        : (metrics.providerUsage[pid] = metrics.providerUsage[pid] || 0);

      // We simulate remaining credits ticking down slightly
      if (pid !== 'gemini' && pid !== 'ollama') {
        metrics.providerUsage[pid] = metrics.providerUsage[pid] || 0;
      }
    });

    // Calculate a dynamic average response time based on active providers
    let sumLatency = 0;
    let count = 0;
    const baseLatencies: Record<ProviderId, number> = {
      gemini: 250, openai: 450, anthropic: 650, groq: 120, openrouter: 700, deepseek: 500, ollama: 50
    };
    providers.forEach(pid => {
      if (metrics.providerStatus[pid] !== 'down') {
        sumLatency += baseLatencies[pid];
        count++;
      }
    });
    metrics.averageResponseTime = count > 0 ? Math.round(sumLatency / count) : 450;

    Database.saveMetrics(metrics);
    console.log('[Health Monitor] Provider status & metrics refreshed successfully.');
  } catch (error) {
    console.error('Error in health check daemon:', error);
  }
}

// Start health daemon
runHealthCheck();
setInterval(runHealthCheck, 60000); // run every 1 minute

// API ROUTES

// 1. Auth routes
app.post('/api/login', (req, res) => {
  const { email, password, isAnonymous } = req.body;
  if (isAnonymous) {
    currentUser = {
      uid: 'anon-' + Math.random().toString(36).substring(2, 9),
      email: 'anonymous@ai-multiproviders.org',
      displayName: 'Anonymous User',
      isAnonymous: true
    };
  } else {
    currentUser = {
      uid: 'user-' + Math.random().toString(36).substring(2, 9),
      email: email || 'user@example.com',
      displayName: (email ? email.split('@')[0] : 'User'),
      isAnonymous: false
    };
  }
  res.json({ success: true, user: currentUser });
});

app.post('/api/logout', (req, res) => {
  currentUser = null;
  res.json({ success: true });
});

app.get('/api/me', (req, res) => {
  res.json({ user: currentUser });
});

// 2. Providers & Models
app.get('/api/providers', (req, res) => {
  const metrics = Database.getMetrics();
  const providers = FAILOVER_PRIORITY_ORDER.map(id => {
    const pConf = PROVIDERS_CONFIG[id];
    const status = metrics.providerStatus[id] || 'healthy';
    // Realistic static credits but decrementing
    let credits = id === 'gemini' || id === 'ollama' ? 9999 : 15.42;
    if (id === 'openai') credits = 4.88;
    if (id === 'anthropic') credits = 12.15;

    return {
      id,
      name: pConf.name,
      status,
      latency: id === 'gemini' ? 245 : id === 'openai' ? 420 : id === 'anthropic' ? 680 : id === 'groq' ? 98 : id === 'ollama' ? 32 : 510,
      remainingCredits: credits,
      priority: FAILOVER_PRIORITY_ORDER.indexOf(id) + 1,
      models: pConf.models.map(m => {
        const used = metrics.modelTokensUsed?.[m.id] || 0;
        const limit = m.tokenLimit || 30000;
        const remainingTokens = Math.max(0, limit - used);
        return {
          ...m,
          remainingTokens
        };
      })
    };
  });
  res.json({ providers });
});

app.get('/api/models', (req, res) => {
  const list: any[] = [];
  const metrics = Database.getMetrics();
  FAILOVER_PRIORITY_ORDER.forEach(pid => {
    const pConf = PROVIDERS_CONFIG[pid];
    pConf.models.forEach(model => {
      const used = metrics.modelTokensUsed?.[model.id] || 0;
      const limit = model.tokenLimit || 30000;
      const remainingTokens = Math.max(0, limit - used);
      list.push({
        ...model,
        remainingTokens,
        providerId: pid,
        providerName: pConf.name
      });
    });
  });
  res.json({ models: list });
});

app.post('/api/reset-tokens', (req, res) => {
  const metrics = Database.getMetrics();
  metrics.modelTokensUsed = {};
  Database.saveMetrics(metrics);
  res.json({ success: true, message: 'All model token limits have been refilled successfully.' });
});

app.post('/api/switch-provider', (req, res) => {
  const { providerId } = req.body;
  if (!PROVIDERS_CONFIG[providerId as ProviderId]) {
    return res.status(400).json({ error: 'Invalid provider' });
  }
  const settings = Database.getSettings();
  settings.currentProvider = providerId;
  // Auto switch model to the first model of that provider
  settings.currentModel = PROVIDERS_CONFIG[providerId as ProviderId].models[0].id;
  settings.routingMode = 'manual'; // Auto switch to manual mode when manually selected!
  Database.saveSettings(settings);
  res.json({ success: true, settings });
});

app.post('/api/switch-model', (req, res) => {
  const { modelId, providerId } = req.body;
  const settings = Database.getSettings();
  if (providerId) {
    settings.currentProvider = providerId;
  }
  settings.currentModel = modelId;
  settings.routingMode = 'manual'; // Auto switch to manual mode when manually selected!
  Database.saveSettings(settings);
  res.json({ success: true, settings });
});

// 3. Settings
app.get('/api/settings', (req, res) => {
  const settings = Database.getSettings();
  res.json({ settings });
});

app.put('/api/settings', (req, res) => {
  const updated = req.body;
  const settings = Database.getSettings();
  const newSettings = { ...settings, ...updated };
  Database.saveSettings(newSettings);
  res.json({ success: true, settings: newSettings });
});

// 4. Chat history management
app.get('/api/history', (req, res) => {
  const chats = Database.getChats();
  const folders = Database.getFolders();
  res.json({ chats, folders });
});

app.delete('/api/chat/:id', (req, res) => {
  const { id } = req.params;
  let chats = Database.getChats();
  chats = chats.filter(c => c.id !== id);
  Database.saveChats(chats);
  res.json({ success: true });
});

app.post('/api/chat/folder', (req, res) => {
  const { action, id, name } = req.body;
  let folders = Database.getFolders();

  if (action === 'create') {
    const newFolder: ChatFolder = {
      id: 'folder-' + Math.random().toString(36).substring(2, 9),
      name: name || 'New Folder',
      createdAt: new Date().toISOString()
    };
    folders.push(newFolder);
    Database.saveFolders(folders);
    return res.json({ success: true, folder: newFolder });
  }

  if (action === 'rename') {
    folders = folders.map(f => f.id === id ? { ...f, name } : f);
    Database.saveFolders(folders);
    return res.json({ success: true });
  }

  if (action === 'delete') {
    folders = folders.filter(f => f.id !== id);
    Database.saveFolders(folders);
    // Unlink chats in this folder
    let chats = Database.getChats();
    chats = chats.map(c => c.folderId === id ? { ...c, folderId: null } : c);
    Database.saveChats(chats);
    return res.json({ success: true });
  }

  res.status(400).json({ error: 'Invalid action' });
});

app.post('/api/chat/pin', (req, res) => {
  const { chatId, isPinned } = req.body;
  let chats = Database.getChats();
  chats = chats.map(c => c.id === chatId ? { ...c, isPinned } : c);
  Database.saveChats(chats);
  res.json({ success: true });
});

app.post('/api/chat/archive', (req, res) => {
  const { chatId, isArchived } = req.body;
  let chats = Database.getChats();
  chats = chats.map(c => c.id === chatId ? { ...c, isArchived } : c);
  Database.saveChats(chats);
  res.json({ success: true });
});

app.post('/api/chat/rename', (req, res) => {
  const { chatId, title } = req.body;
  let chats = Database.getChats();
  chats = chats.map(c => c.id === chatId ? { ...c, title } : c);
  Database.saveChats(chats);
  res.json({ success: true });
});

app.post('/api/chat/clear', (req, res) => {
  Database.saveChats([]);
  Database.saveFolders([]);
  res.json({ success: true });
});

app.post('/api/chat/move-to-folder', (req, res) => {
  const { chatId, folderId } = req.body;
  let chats = Database.getChats();
  chats = chats.map(c => c.id === chatId ? { ...c, folderId } : c);
  Database.saveChats(chats);
  res.json({ success: true });
});

// 5. Chat & Streaming logic
app.post('/api/chat', async (req, res) => {
  try {
    const { chatId, messages, systemPrompt, agentId, customApiKey } = req.body;
    const settings = Database.getSettings();

    const activeAgent = AgentManager.getAgent(agentId || 'general');
    const finalSystemPrompt = systemPrompt || activeAgent.systemPrompt;

    const result = await SmartRouter.executeChatWithFailover(
      messages,
      finalSystemPrompt,
      settings,
      customApiKey
    );

    // Save chat history
    let chats = Database.getChats();
    let chat = chats.find(c => c.id === chatId);

    const userMessage: Message = messages[messages.length - 1];
    const assistantMessage: Message = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      role: 'assistant',
      content: result.text,
      timestamp: new Date().toISOString(),
      provider: result.providerUsed,
      model: result.modelUsed,
      isFallback: result.fallbackChain.length > 0,
      fallbackChain: result.fallbackChain
    };

    if (chat) {
      chat.messages = [...messages, assistantMessage];
      chat.updatedAt = new Date().toISOString();
    } else {
      chat = {
        id: chatId || 'chat-' + Math.random().toString(36).substring(2, 9),
        title: userMessage.content.slice(0, 30) + (userMessage.content.length > 30 ? '...' : ''),
        messages: [userMessage, assistantMessage],
        isPinned: false,
        isArchived: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        agentId: agentId || 'general'
      };
      chats.unshift(chat);
    }

    Database.saveChats(chats);
    res.json({ success: true, message: assistantMessage, chat });

  } catch (error: any) {
    console.error('Chat error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Server-Sent Events (SSE) Streaming response
app.get('/api/stream', async (req, res) => {
  // Extract parameters from query
  const chatId = req.query.chatId as string;
  const agentId = (req.query.agentId as string) || 'general';
  const customApiKey = req.query.customApiKey as string;
  const queryProvider = req.query.providerId as string;
  const queryModel = req.query.modelId as string;

  if (!chatId) {
    return res.status(400).json({ error: 'chatId is required' });
  }

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const chats = Database.getChats();
  const chat = chats.find(c => c.id === chatId);
  if (!chat || chat.messages.length === 0) {
    res.write(`data: ${JSON.stringify({ error: 'Chat or messages not found' })}\n\n`);
    return res.end();
  }

  const settings = Database.getSettings();
  if (queryProvider) {
    settings.currentProvider = queryProvider as ProviderId;
  }
  if (queryModel) {
    settings.currentModel = queryModel;
  }
  if (queryProvider || queryModel) {
    settings.routingMode = 'manual';
  }
  Database.saveSettings(settings);

  const activeAgent = AgentManager.getAgent(agentId);
  const finalSystemPrompt = settings.systemPrompt || activeAgent.systemPrompt;

  // The last user message is the prompt, and we take context history
  const contextMessages = chat.messages.filter(m => m.role !== 'system');

  try {
    let text = '';
    const result = await SmartRouter.executeChatWithFailover(
      contextMessages,
      finalSystemPrompt,
      settings,
      customApiKey,
      (chunk) => {
        text += chunk;
        res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
      }
    );

    // Create assistant message
    const assistantMessage: Message = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      role: 'assistant',
      content: result.text,
      timestamp: new Date().toISOString(),
      provider: result.providerUsed,
      model: result.modelUsed,
      isFallback: result.fallbackChain.length > 0,
      fallbackChain: result.fallbackChain
    };

    // Update history
    const freshChats = Database.getChats();
    const targetChat = freshChats.find(c => c.id === chatId);
    if (targetChat) {
      targetChat.messages.push(assistantMessage);
      targetChat.updatedAt = new Date().toISOString();

      // Simple Title Generator if title was default
      if (targetChat.title.startsWith('New Chat') || targetChat.messages.length <= 2) {
        const firstUserMsg = targetChat.messages.find(m => m.role === 'user')?.content || '';
        targetChat.title = firstUserMsg.slice(0, 35) + (firstUserMsg.length > 35 ? '...' : '');
      }

      Database.saveChats(freshChats);
    }

    // Send final payload and close SSE
    res.write(`data: ${JSON.stringify({ done: true, message: assistantMessage })}\n\n`);
    res.end();

  } catch (error: any) {
    console.error('Streaming API error:', error);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
});

// SSE Streaming trigger endpoint (initiates stream)
app.post('/api/stream/init', (req, res) => {
  const { chatId, messages, agentId } = req.body;
  
  // Save user messages to start the chat history before SSE initiates
  const chats = Database.getChats();
  let chat = chats.find(c => c.id === chatId);

  if (!chat) {
    chat = {
      id: chatId,
      title: messages[0]?.content.slice(0, 35) + (messages[0]?.content.length > 35 ? '...' : '') || 'New Chat',
      messages: messages,
      isPinned: false,
      isArchived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      agentId: agentId || 'general'
    };
    chats.unshift(chat);
  } else {
    chat.messages = messages;
    chat.updatedAt = new Date().toISOString();
  }

  Database.saveChats(chats);
  res.json({ success: true, chat });
});

// 6. Health & Admin Dashboard APIs
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

app.get('/api/provider-status', (req, res) => {
  const metrics = Database.getMetrics();
  res.json({ metrics });
});

// Custom endpoint to toggle SIMULATED OUTAGE for testing provider failover
app.post('/api/provider-status/toggle', (req, res) => {
  const { providerId, forceStatus } = req.body;
  if (!PROVIDERS_CONFIG[providerId as ProviderId]) {
    return res.status(400).json({ error: 'Invalid provider' });
  }

  const metrics = Database.getMetrics();
  const currentStatus = metrics.providerStatus[providerId as ProviderId];

  // Toggle between 'healthy' and 'simulated_outage'
  let nextStatus: ProviderStatus = 'healthy';
  if (forceStatus) {
    nextStatus = forceStatus;
  } else {
    nextStatus = currentStatus === 'simulated_outage' ? 'healthy' : 'simulated_outage';
  }

  metrics.providerStatus[providerId as ProviderId] = nextStatus;
  
  // Log the status toggle
  metrics.errorLogs.unshift({
    timestamp: new Date().toISOString(),
    provider: providerId,
    model: 'all',
    error: `User manually set status to "${nextStatus}"`
  });

  Database.saveMetrics(metrics);
  res.json({ success: true, providerId, status: nextStatus, metrics });
});

// 7. Agents metadata
app.get('/api/agents', (req, res) => {
  const agents = AgentManager.getAllAgents();
  res.json({ agents });
});

// VITE MIDDLEWARE AND SPA FALLBACK Setup
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] running on http://localhost:${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
  });
}

startServer();
