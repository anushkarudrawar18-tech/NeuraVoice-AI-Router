/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Chat, ChatFolder, Agent, ProviderConfig, AppSettings, ProviderId, Message } from './types';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import SettingsPanel from './components/SettingsPanel';
import AdminDashboard from './components/AdminDashboard';
import AuthScreen from './components/AuthScreen';
import { RefreshCw } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // Core App states
  const [chats, setChats] = useState<Chat[]>([]);
  const [folders, setFolders] = useState<ChatFolder[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [rightPanel, setRightPanel] = useState<'dashboard' | 'settings' | null>(null);
  const [streamingActive, setStreamingActive] = useState(false);
  const [metricsTick, setMetricsTick] = useState(0);

  const abortControllerRef = React.useRef<AbortController | null>(null);

  // Fetch initial profile user context
  useEffect(() => {
    fetch('/api/me')
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          setCurrentUser(data.user);
        }
      })
      .catch(err => console.error('Error fetching session user:', err))
      .finally(() => setLoadingUser(false));
  }, []);

  // Fetch application meta and history data once user is logged in
  useEffect(() => {
    if (!currentUser) return;

    // Fetch history
    fetch('/api/history')
      .then(res => res.json())
      .then(data => {
        if (data.chats) {
          setChats(data.chats);
          if (data.chats.length > 0) {
            setActiveChatId(data.chats[0].id);
          } else {
            // Auto generate a new chat context ID if no chat exists
            setActiveChatId('chat-' + Math.random().toString(36).substring(2, 9));
          }
        }
        if (data.folders) setFolders(data.folders);
      })
      .catch(err => console.error('Error fetching chats history:', err));

    // Fetch agents
    fetch('/api/agents')
      .then(res => res.json())
      .then(data => {
        if (data.agents) setAgents(data.agents);
      })
      .catch(err => console.error('Error fetching agents:', err));

    // Fetch providers
    fetch('/api/providers')
      .then(res => res.json())
      .then(data => {
        if (data.providers) setProviders(data.providers);
      })
      .catch(err => console.error('Error fetching providers:', err));

    // Fetch settings
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data.settings) setSettings(data.settings);
      })
      .catch(err => console.error('Error fetching settings:', err));
  }, [currentUser, metricsTick]);

  // Sync settings when provider overrides happen
  const fetchSettings = () => {
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data.settings) setSettings(data.settings);
      });
  };

  const handleSelectChat = (id: string) => {
    setActiveChatId(id);
  };

  const handleNewChat = (agentId: string = 'general') => {
    const newId = 'chat-' + Math.random().toString(36).substring(2, 9);
    setActiveChatId(newId);
  };

  const handleSendMessage = async (
    text: string,
    agentId: string,
    providerId: ProviderId,
    modelId: string
  ) => {
    // Generate a resilient chat context ID if none is active
    const chatId = activeChatId || ('chat-' + Math.random().toString(36).substring(2, 9));
    if (!activeChatId) {
      setActiveChatId(chatId);
    }

    // Find or create current chat list reference
    const currentChat = chats.find(c => c.id === chatId);
    const userMessage: Message = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString()
    };

    const updatedMessages = currentChat ? [...currentChat.messages, userMessage] : [userMessage];

    // Build the initial temporary local chat state in client
    if (!currentChat) {
      const tempChat: Chat = {
        id: chatId,
        title: text.slice(0, 30) + (text.length > 30 ? '...' : ''),
        messages: updatedMessages,
        isPinned: false,
        isArchived: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        agentId: agentId
      };
      setChats(prev => [tempChat, ...prev]);
    } else {
      setChats(prev => prev.map(c => c.id === chatId ? { ...c, messages: updatedMessages, agentId, updatedAt: new Date().toISOString() } : c));
    }

    // Trigger Stream initialization to save prompt to history
    try {
      await fetch('/api/stream/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: chatId, messages: updatedMessages, agentId })
      });
    } catch (e) {
      console.error('Failed to init stream:', e);
    }

    // Initiate Server-Sent Events Fetch reader
    setStreamingActive(true);
    abortControllerRef.current = new AbortController();

    try {
      const queryParams = new URLSearchParams({
        chatId: chatId,
        agentId,
        providerId: providerId,
        modelId: modelId
      });

      const response = await fetch(`/api/stream?${queryParams.toString()}`, {
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        throw new Error(`SSE Connection failed: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Readable stream not supported');

      const decoder = new TextDecoder('utf-8');
      let assistantText = '';
      let buffer = '';

      // Create a temporary placeholder message in client state
      const tempAssistantMsgId = 'msg-temp-' + Math.random().toString(36).substring(2, 9);
      const placeholderAssistantMsg: Message = {
        id: tempAssistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
        provider: providerId,
        model: modelId
      };

      setChats(prev => prev.map(c => {
        if (c.id === chatId) {
          return {
            ...c,
            messages: [...updatedMessages, placeholderAssistantMsg]
          };
        }
        return c;
      }));

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const cleanLine = line.trim();
          if (!cleanLine || !cleanLine.startsWith('data:')) continue;

          try {
            const data = JSON.parse(cleanLine.substring(5).trim());
            
            if (data.chunk) {
              assistantText += data.chunk;
              // Incremental client state update
              setChats(prev => prev.map(c => {
                if (c.id === chatId) {
                  return {
                    ...c,
                    messages: c.messages.map(m => m.id === tempAssistantMsgId ? { ...m, content: assistantText } : m)
                  };
                }
                return c;
              }));
            }

            if (data.done && data.message) {
              // Replace placeholder with final server authoritative message (with correct fallback badges)
              setChats(prev => prev.map(c => {
                if (c.id === chatId) {
                  return {
                    ...c,
                    messages: [...updatedMessages, data.message]
                  };
                }
                return c;
              }));
            }

            if (data.error) {
              alert(`LLM Router error: ${data.error}`);
            }
          } catch (_) {
            // Buffer chunk split issues can occur, skip parsed JSON failure gracefully
          }
        }
      }

    } catch (error: any) {
      if (error.name !== 'AbortError') {
        console.error('Streaming response error:', error);
        alert(`API Error: ${error.message}`);
      }
    } finally {
      setStreamingActive(false);
      abortControllerRef.current = null;
      // Sync DB metrics on dashboard
      setMetricsTick(prev => prev + 1);
      // Re-fetch chat list to verify title generator
      fetch('/api/history')
        .then(res => res.json())
        .then(data => {
          if (data.chats) setChats(data.chats);
        });
    }
  };

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setStreamingActive(false);
    }
  };

  const handleRegenerateResponse = (chatId: string) => {
    const currentChat = chats.find(c => c.id === chatId);
    if (!currentChat || currentChat.messages.length < 2) return;

    // Pop the last assistant message and re-send the last user message
    const userMsgs = currentChat.messages.filter(m => m.role === 'user');
    const lastUserMsg = userMsgs[userMsgs.length - 1];
    
    // Clean history up to the last user message
    const lastUserIdx = currentChat.messages.lastIndexOf(lastUserMsg);
    const trimmedHistory = currentChat.messages.slice(0, lastUserIdx);

    setChats(prev => prev.map(c => c.id === chatId ? { ...c, messages: trimmedHistory } : c));
    handleSendMessage(lastUserMsg.content, currentChat.agentId, settings?.currentProvider || 'gemini', settings?.currentModel || 'gemini-3.5-flash');
  };

  const handleEditMessage = (chatId: string, idx: number, newContent: string) => {
    const currentChat = chats.find(c => c.id === chatId);
    if (!currentChat) return;

    const updated = [...currentChat.messages];
    updated[idx] = { ...updated[idx], content: newContent, timestamp: new Date().toISOString() };

    setChats(prev => prev.map(c => c.id === chatId ? { ...c, messages: updated } : c));
    
    // If we edited a user message, trigger regeneration starting from that edit
    if (updated[idx].role === 'user') {
      const trimmed = updated.slice(0, idx + 1);
      setChats(prev => prev.map(c => c.id === chatId ? { ...c, messages: trimmed } : c));
      handleSendMessage(newContent, currentChat.agentId, settings?.currentProvider || 'gemini', settings?.currentModel || 'gemini-3.5-flash');
    }
  };

  const handleDeleteMessage = (chatId: string, idx: number) => {
    const currentChat = chats.find(c => c.id === chatId);
    if (!currentChat) return;

    const updated = currentChat.messages.filter((_, i) => i !== idx);
    setChats(prev => prev.map(c => c.id === chatId ? { ...c, messages: updated } : c));

    // Update server db
    fetch('/api/stream/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, messages: updated, agentId: currentChat.agentId })
    });
  };

  const handleSwitchProviderAndModel = (providerId: ProviderId, modelId: string) => {
    // Sync on backend settings
    fetch('/api/switch-model', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerId, modelId })
    })
      .then(() => fetchSettings())
      .then(() => setMetricsTick(prev => prev + 1));
  };

  // Sidebar actions
  const handleDeleteChat = (id: string) => {
    fetch(`/api/chat/${id}`, { method: 'DELETE' })
      .then(res => res.json())
      .then(() => {
        setChats(prev => prev.filter(c => c.id !== id));
        if (activeChatId === id) setActiveChatId(null);
      });
  };

  const handlePinChat = (chatId: string, isPinned: boolean) => {
    fetch('/api/chat/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, isPinned })
    })
      .then(() => {
        setChats(prev => prev.map(c => c.id === chatId ? { ...c, isPinned } : c));
      });
  };

  const handleArchiveChat = (chatId: string, isArchived: boolean) => {
    fetch('/api/chat/archive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, isArchived })
    })
      .then(() => {
        setChats(prev => prev.map(c => c.id === chatId ? { ...c, isArchived } : c));
      });
  };

  const handleRenameChat = (chatId: string, title: string) => {
    fetch('/api/chat/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, title })
    })
      .then(() => {
        setChats(prev => prev.map(c => c.id === chatId ? { ...c, title } : c));
      });
  };

  const handleClearHistory = () => {
    if (confirm('Are you absolutely sure you want to clear your entire chat history? This cannot be undone.')) {
      fetch('/api/chat/clear', { method: 'POST' })
        .then(() => {
          setChats([]);
          setFolders([]);
          setActiveChatId(null);
        });
    }
  };

  const handleMoveChat = (chatId: string, folderId: string | null) => {
    fetch('/api/chat/move-to-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, folderId })
    })
      .then(() => {
        setChats(prev => prev.map(c => c.id === chatId ? { ...c, folderId } : c));
      });
  };

  const handleCreateFolder = (name: string) => {
    fetch('/api/chat/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', name })
    })
      .then(res => res.json())
      .then(data => {
        if (data.folder) {
          setFolders(prev => [...prev, data.folder]);
        }
      });
  };

  const handleDeleteFolder = (id: string) => {
    fetch('/api/chat/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id })
    })
      .then(() => {
        setFolders(prev => prev.filter(f => f.id !== id));
        setChats(prev => prev.map(c => c.folderId === id ? { ...c, folderId: null } : c));
      });
  };

  const handleLogout = () => {
    fetch('/api/logout', { method: 'POST' })
      .then(() => {
        setCurrentUser(null);
        setActiveChatId(null);
      });
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-10 w-10 animate-spin text-sky-500" />
          <span className="text-sm font-semibold text-slate-300">Syncing with secure vault...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen onLoginSuccess={(user) => setCurrentUser(user)} />;
  }

  // Active chat ref
  const activeChat = chats.find(c => c.id === activeChatId) || null;

  return (
    <div id="app_root" className="h-screen w-screen flex bg-[#0F172A] font-sans overflow-hidden">
      {/* Sidebar navigation */}
      <Sidebar
        chats={chats}
        folders={folders}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onDeleteChat={handleDeleteChat}
        onPinChat={handlePinChat}
        onArchiveChat={handleArchiveChat}
        onRenameChat={handleRenameChat}
        onClearHistory={handleClearHistory}
        onMoveChat={handleMoveChat}
        onOpenDashboard={() => setRightPanel(rightPanel === 'dashboard' ? null : 'dashboard')}
        onOpenSettings={() => setRightPanel(rightPanel === 'settings' ? null : 'settings')}
        onCreateFolder={handleCreateFolder}
        onDeleteFolder={handleDeleteFolder}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main chat center */}
      <main className="flex-1 flex overflow-hidden">
        <ChatWindow
          chat={activeChat}
          agents={agents}
          providers={providers}
          settings={settings || {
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
            systemPrompt: ''
          }}
          onSendMessage={handleSendMessage}
          onRegenerateResponse={handleRegenerateResponse}
          onEditMessage={handleEditMessage}
          onDeleteMessage={handleDeleteMessage}
          onSwitchProviderAndModel={handleSwitchProviderAndModel}
          streamingActive={streamingActive}
          onStopStreaming={handleStopStreaming}
        />

        {/* Sliding Slide-Out Drawer Panel for Settings or Dashboard */}
        {rightPanel !== null && (
          <div className="w-96 shrink-0 h-full border-l border-slate-700 transition-all duration-300 shadow-2xl relative z-10">
            {rightPanel === 'dashboard' ? (
              <AdminDashboard
                onClose={() => setRightPanel(null)}
                metricsTick={metricsTick}
              />
            ) : (
              <SettingsPanel
                onClose={() => setRightPanel(null)}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
