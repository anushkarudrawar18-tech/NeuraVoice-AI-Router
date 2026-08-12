/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Chat, Message, Agent, ProviderId, ProviderConfig, AppSettings } from '../types';
import { Send, Sparkles, Copy, Trash2, RotateCw, Edit2, ShieldAlert, Cpu, Bot, ChevronDown, Check, StopCircle, RefreshCw, Layers, ArrowRight } from 'lucide-react';

interface ChatWindowProps {
  chat: Chat | null;
  agents: Agent[];
  providers: ProviderConfig[];
  settings: AppSettings;
  onSendMessage: (text: string, agentId: string, providerId: ProviderId, modelId: string) => void;
  onRegenerateResponse: (chatId: string) => void;
  onEditMessage: (chatId: string, messageIndex: number, newContent: string) => void;
  onDeleteMessage: (chatId: string, messageIndex: number) => void;
  onSwitchProviderAndModel: (providerId: ProviderId, modelId: string) => void;
  streamingActive: boolean;
  onStopStreaming: () => void;
}

export default function ChatWindow({
  chat,
  agents,
  providers,
  settings,
  onSendMessage,
  onRegenerateResponse,
  onEditMessage,
  onDeleteMessage,
  onSwitchProviderAndModel,
  streamingActive,
  onStopStreaming
}: ChatWindowProps) {
  const [inputText, setInputText] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState('general');
  const [selectedProviderId, setSelectedProviderId] = useState<ProviderId>('gemini');
  const [selectedModelId, setSelectedModelId] = useState('gemini-3.5-flash');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync component state with global active settings/chat
  useEffect(() => {
    if (settings) {
      setSelectedProviderId(settings.currentProvider);
      setSelectedModelId(settings.currentModel);
    }
  }, [settings]);

  useEffect(() => {
    if (chat) {
      setSelectedAgentId(chat.agentId);
    }
  }, [chat]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat?.messages, streamingActive]);

  const defaultAgent = {
    id: 'general',
    name: 'General Assistant',
    avatar: '🤖',
    description: 'General assistant for everyday tasks',
    systemPrompt: 'You are a helpful general assistant.',
    preferredModels: [],
    tools: []
  };

  const defaultProvider: ProviderConfig = {
    id: 'gemini' as ProviderId,
    name: 'Google Gemini',
    status: 'healthy' as const,
    latency: 245,
    remainingCredits: 9999,
    priority: 1,
    models: [
      { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', costPerInputToken: 0.075, costPerOutputToken: 0.3, tokenLimit: 40000, remainingTokens: 40000 }
    ]
  };

  const activeAgent = agents.find(a => a.id === selectedAgentId) || agents[0] || defaultAgent;
  const activeProvider = providers.find(p => p.id === selectedProviderId) || providers[0] || defaultProvider;
  const activeModel = activeProvider.models.find(m => m.id === selectedModelId) || activeProvider.models[0];

  const handleSend = () => {
    if (inputText.trim() && !streamingActive) {
      onSendMessage(inputText.trim(), selectedAgentId, selectedProviderId, selectedModelId);
      setInputText('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleProviderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const pId = e.target.value as ProviderId;
    setSelectedProviderId(pId);
    const p = providers.find(prov => prov.id === pId);
    if (p && p.models.length > 0) {
      const firstM = p.models[0].id;
      setSelectedModelId(firstM);
      onSwitchProviderAndModel(pId, firstM);
    }
  };

  const handleModelChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const mId = e.target.value;
    setSelectedModelId(mId);
    onSwitchProviderAndModel(selectedProviderId, mId);
  };

  const handleResetTokens = () => {
    fetch('/api/reset-tokens', { method: 'POST' })
      .then(res => res.json())
      .then(() => {
        onSwitchProviderAndModel(selectedProviderId, selectedModelId);
      });
  };

  const formatTokens = (tokens?: number) => {
    if (tokens === undefined) return '';
    if (tokens >= 1000) {
      return `${(tokens / 1000).toFixed(1)}k`;
    }
    return tokens.toString();
  };

  // Preset prompts
  const presets = [
    { label: '🚀 General Assistant', prompt: 'Summarize the core benefits of a microservices architecture.' },
    { label: '💻 Coding Task', prompt: 'Write a TypeScript express endpoint that handles Server-Sent Events (SSE) streaming.' },
    { label: '🔬 Research Topic', prompt: 'Provide a structured comparison detailing the architectural improvements of DeepSeek-R1 vs OpenAI o1.' },
    { label: '📐 Math Theorem', prompt: 'Derive the step-by-step mathematical proof of the Bayes Theorem and render in LaTeX.' }
  ];

  const applyPreset = (text: string) => {
    setInputText(text);
  };

  // Helper to format text with Markdown / LaTeX lists nicely
  const renderMessageContent = (content: string) => {
    // Basic Custom Markdown & Codeblock parser for safety and styling
    const parts = content.split(/(```[a-z]*\n[\s\S]*?\n```)/g);
    
    return parts.map((part, index) => {
      if (part.startsWith('```')) {
        const lines = part.split('\n');
        const firstLine = lines[0];
        const lang = firstLine.replace('```', '') || 'code';
        const code = lines.slice(1, lines.length - 1).join('\n');
        const codeId = `code-${index}`;

        return (
          <div key={index} className="my-4 rounded-xl border border-slate-700 overflow-hidden bg-[#0B1120] font-mono text-xs">
            <div className="flex justify-between items-center px-4 py-2 bg-slate-900/60 border-b border-slate-700/80 text-slate-400 text-[10px] uppercase font-bold">
              <span>{lang}</span>
              <button
                onClick={() => copyToClipboard(code, codeId)}
                className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
              >
                {copiedId === codeId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copiedId === codeId ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-4 overflow-x-auto text-sky-300 leading-relaxed"><code>{code}</code></pre>
          </div>
        );
      }

      // Format custom tables
      if (part.includes('|') && part.split('\n').some(l => l.includes('---'))) {
        const rows = part.split('\n').filter(r => r.trim().startsWith('|'));
        if (rows.length > 0) {
          return (
            <div key={index} className="my-4 overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900/60 border-b border-slate-800">
                    {rows[0].split('|').map(c => c.trim()).filter(Boolean).map((h, i) => (
                      <th key={i} className="p-3 font-semibold text-slate-200">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(2).map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-slate-800/40 hover:bg-slate-900/20">
                      {row.split('|').map(c => c.trim()).filter(Boolean).map((cell, cIdx) => (
                        <td key={cIdx} className="p-3 text-slate-300">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
      }

      // System notification text
      if (part.includes('*[System:') && part.includes(']*')) {
        return (
          <div key={index} className="my-3 p-3 bg-blue-950/20 border border-blue-500/20 text-blue-300 rounded-xl flex items-center gap-2.5 text-xs font-mono leading-relaxed">
            <RefreshCw className="h-4 w-4 text-blue-400 animate-spin shrink-0" />
            <span>{part.replace('*[System:', '').replace(']*', '').trim()}</span>
          </div>
        );
      }

      // Render default text paragraph with bold/italic and line-breaks
      return (
        <div key={index} className="space-y-2 leading-relaxed text-sm whitespace-pre-wrap">
          {part.split('\n').map((line, lineIdx) => {
            // Render Headings
            if (line.startsWith('# ')) {
              return <h1 key={lineIdx} className="text-xl font-bold text-white mt-4 mb-2 tracking-tight">{line.substring(2)}</h1>;
            }
            if (line.startsWith('## ')) {
              return <h2 key={lineIdx} className="text-lg font-bold text-white mt-3 mb-1.5 tracking-tight">{line.substring(3)}</h2>;
            }
            if (line.startsWith('### ')) {
              return <h3 key={lineIdx} className="text-base font-bold text-slate-100 mt-2 mb-1 tracking-tight">{line.substring(4)}</h3>;
            }
            if (line.startsWith('- ') || line.startsWith('* ')) {
              return <li key={lineIdx} className="list-disc list-inside ml-2 text-slate-300 my-0.5">{line.substring(2)}</li>;
            }
            return <p key={lineIdx} className="text-slate-300">{line}</p>;
          })}
        </div>
      );
    });
  };

  return (
    <div id="chat_window" className="flex-1 bg-[#0F172A] flex flex-col h-full font-sans overflow-hidden">
      {/* Header Controls */}
      <header className="h-16 border-b border-slate-700 flex items-center justify-between px-6 bg-[#0F172A]/80 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-sky-500/10 border border-sky-500/20 text-sky-400 rounded-lg flex items-center justify-center font-bold text-sm">
            Φ
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white tracking-tight flex items-center gap-2">
              {chat ? chat.title : 'Workspace Thread'}
              <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20 font-mono">
                {settings.routingMode}
              </span>
            </h1>
            <p className="text-[10px] text-slate-400 mt-0.5">High-availability multi-model session</p>
          </div>
        </div>

        {/* Overrides removed from header - placed inside the search/input bar */}
        <div className="text-[11px] text-slate-400 font-mono hidden sm:block">
          Failover Engine: <span className="font-bold text-emerald-400 uppercase">Active</span>
        </div>
      </header>

      {/* Sub-header token bar */}
      {activeModel && activeModel.remainingTokens !== undefined && (
        <div className="bg-slate-900/60 border-b border-slate-700/60 px-6 py-2 flex items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${activeModel.remainingTokens <= 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500 animate-pulse'}`}></span>
            <span>
              Model <strong className="text-sky-400">{activeModel.name}</strong> Token Reserve:
            </span>
          </div>
          <div className="flex items-center gap-3 w-1/2 max-w-sm">
            <div className="flex-1 bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
              <div 
                className={`h-full transition-all duration-500 ${
                  (activeModel.remainingTokens / (activeModel.tokenLimit || 30000)) < 0.2 
                    ? 'bg-rose-500' 
                    : (activeModel.remainingTokens / (activeModel.tokenLimit || 30000)) < 0.5 
                      ? 'bg-amber-500' 
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, (activeModel.remainingTokens / (activeModel.tokenLimit || 30000)) * 100)}%` }}
              ></div>
            </div>
            <span className="font-mono text-xs text-slate-300">
              {activeModel.remainingTokens.toLocaleString()} / {activeModel.tokenLimit?.toLocaleString() || '30,000'} left
            </span>
            <button
              onClick={handleResetTokens}
              title="Refill all token limits"
              className="bg-sky-600 hover:bg-sky-500 text-white font-semibold px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer"
            >
              Refill
            </button>
          </div>
        </div>
      )}

      {/* Main chat history workspace */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {!chat || chat.messages.length === 0 ? (
          /* Empty screen with suggestions */
          <div className="max-w-2xl mx-auto h-full flex flex-col justify-center items-center py-12 space-y-8">
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-sky-500 rounded-2xl flex items-center justify-center font-extrabold text-white text-2xl shadow-xl shadow-sky-500/20 mx-auto mb-4 animate-bounce">Φ</div>
              <h2 className="text-2xl font-semibold text-white tracking-tight">MultiAI Workspace Console</h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Connect your chats to multiple backup models. If the primary provider experiences latencies or fails entirely, our live routing framework handles instant failovers with zero state loss.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 w-full">
              {presets.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => applyPreset(p.prompt)}
                  className="p-4 bg-slate-800/30 hover:bg-slate-800/60 border border-slate-700/50 hover:border-sky-500/30 rounded-2xl text-left transition-all group cursor-pointer shadow-sm"
                >
                  <span className="text-xs font-bold text-slate-300 group-hover:text-sky-400 flex items-center justify-between">
                    {p.label}
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all text-sky-400" />
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed line-clamp-2">{p.prompt}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Conversation Thread */
          <div className="max-w-4xl mx-auto space-y-6">
            {chat.messages.map((message, idx) => {
              const isUser = message.role === 'user';
              const isEditing = editingIndex === idx;

              return (
                <div
                  key={message.id || idx}
                  className={`flex gap-4 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {/* Avatar block */}
                  {isUser ? (
                    <div className="order-2 h-10 w-10 rounded-xl bg-slate-700 flex items-center justify-center shrink-0 font-bold text-slate-300 text-sm shadow-sm select-none">
                      U
                    </div>
                  ) : (
                    <div className="h-10 w-10 bg-sky-500/10 border border-sky-500/20 rounded-xl flex items-center justify-center shrink-0 shadow-md text-sm text-sky-400 font-bold font-mono">
                      Φ
                    </div>
                  )}

                  <div className={`space-y-1.5 max-w-[80%] ${isUser ? 'text-right' : 'text-left'}`}>
                    {/* Timestamp & Meta label */}
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono justify-start">
                      <span className="font-bold text-slate-400">{isUser ? 'You' : 'Assistant'}</span>
                      <span>•</span>
                      <span>{new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      {!isUser && message.provider && (
                        <>
                          <span>•</span>
                          <span className="text-sky-400 font-bold uppercase">{message.provider} ({message.model})</span>
                        </>
                      )}
                    </div>

                    {/* Bubble Card Container */}
                    <div className={`p-4 rounded-2xl text-left border ${
                      isUser 
                        ? 'bg-slate-800 border-slate-700/50 text-slate-200 rounded-tr-none shadow-md' 
                        : 'bg-slate-800/40 border-slate-700/50 text-slate-300 rounded-tl-none shadow-sm'
                    }`}>
                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            rows={3}
                            className="w-full bg-[#0F172A] border border-slate-700 rounded-lg p-2 text-xs text-white outline-none focus:border-sky-500 leading-relaxed font-sans"
                          />
                          <div className="flex gap-1.5 justify-end">
                            <button
                              onClick={() => setEditingIndex(null)}
                              className="px-2.5 py-1 text-[10px] font-bold text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => {
                                onEditMessage(chat.id, idx, editText);
                                setEditingIndex(null);
                              }}
                              className="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-white rounded text-[10px] font-bold cursor-pointer"
                            >
                              Save Edits
                            </button>
                          </div>
                        </div>
                      ) : (
                        renderMessageContent(message.content)
                      )}

                      {/* Failover Path Badging */}
                      {!isUser && message.isFallback && (
                        <div className="mt-4 pt-3 border-t border-slate-700/50 flex items-center gap-2 text-[10px] text-purple-400 font-mono leading-relaxed bg-purple-950/10 p-2.5 rounded-lg border border-purple-900/20">
                          <ShieldAlert className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                          <div>
                            <span className="font-semibold block mb-0.5">Automated Reroute Successful</span>
                            Failed Path:{' '}
                            {message.fallbackChain?.map((p, pIdx) => (
                              <span key={pIdx}>
                                <span className="underline uppercase font-bold">{p}</span>
                                {pIdx < (message.fallbackChain?.length || 0) - 1 ? ' ➔ ' : ''}
                              </span>
                            ))}
                            {' '}➔ Active Backup: <span className="font-bold underline uppercase text-emerald-400">{message.provider}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Bubble Interactive Actions */}
                    <div className="flex items-center gap-3 text-[10px] text-slate-500 font-mono px-1">
                      <button
                        onClick={() => copyToClipboard(message.content, `msg-text-${idx}`)}
                        className="hover:text-slate-300 flex items-center gap-0.5 cursor-pointer"
                      >
                        {copiedId === `msg-text-${idx}` ? 'Copied' : 'Copy'}
                      </button>
                      {isUser && (
                        <button
                          onClick={() => { setEditingIndex(idx); setEditText(message.content); }}
                          className="hover:text-slate-300 flex items-center gap-0.5 cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteMessage(chat.id, idx)}
                        className="hover:text-red-400 text-slate-600 flex items-center gap-0.5 cursor-pointer"
                      >
                        Delete
                      </button>
                      {!isUser && idx === chat.messages.length - 1 && (
                        <button
                          onClick={() => onRegenerateResponse(chat.id)}
                          className="hover:text-slate-300 flex items-center gap-0.5 cursor-pointer"
                        >
                          Regenerate
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Simulated Loading/Typing animation */}
            {streamingActive && (
              <div className="flex gap-4 justify-start">
                <div className="h-10 w-10 bg-sky-500/10 border border-sky-500/20 rounded-xl flex items-center justify-center shrink-0 text-sm font-bold text-sky-400 font-mono animate-pulse">
                  Φ
                </div>
                <div className="space-y-1.5 max-w-[85%] text-left">
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                    <span>Assistant</span>
                    <span>•</span>
                    <span className="text-sky-400 font-bold uppercase animate-pulse">Streaming response chunks...</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/50 text-slate-400 text-xs italic flex items-center gap-2">
                    <StopCircle className="h-4 w-4 text-red-500 shrink-0 cursor-pointer animate-pulse" onClick={onStopStreaming} />
                    <span>Streaming response live from provider... Click red icon to Stop Generation.</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Dynamic Bottom Input Area */}
      <footer className="p-6 bg-[#0F172A] border-t border-slate-700 shrink-0">
        <div className="max-w-4xl mx-auto flex gap-4">
          <div className="flex-1 bg-slate-800 border border-slate-700 focus-within:border-sky-500/80 focus-within:ring-1 focus-within:ring-sky-500/40 rounded-2xl p-3 flex flex-col gap-2 transition-all shadow-xl">
            <textarea
              id="chat_input_field"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyPress}
              rows={2}
              className="w-full bg-transparent border-0 resize-none text-xs text-slate-200 placeholder-slate-500 outline-none p-1 leading-relaxed font-sans"
              placeholder={`Type a message... (sending via ${activeModel?.name || selectedModelId})`}
            />
            <div className="flex justify-between items-center text-[10px] text-slate-500 font-mono px-1 pt-1.5 border-t border-slate-700/40 gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 flex-wrap">
                <Sparkles className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                
                {/* Provider select input */}
                <div className="relative flex items-center bg-slate-900/80 border border-slate-700 hover:border-slate-600 rounded-md px-2 py-0.5 transition-colors">
                  <span className="text-slate-400 mr-1.5 font-bold uppercase text-[9px] select-none">Provider:</span>
                  <select
                    value={selectedProviderId}
                    onChange={handleProviderChange}
                    className="bg-transparent text-slate-100 font-semibold outline-none cursor-pointer font-sans border-none text-[10px] py-0.5 focus:ring-0"
                  >
                    {providers.map(p => (
                      <option key={p.id} value={p.id} className="bg-slate-850 text-slate-100 capitalize">
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Model select input */}
                <div className="relative flex items-center bg-slate-900/80 border border-slate-700 hover:border-slate-600 rounded-md px-2 py-0.5 transition-colors">
                  <span className="text-slate-400 mr-1.5 font-bold uppercase text-[9px] select-none">Model:</span>
                  <select
                    value={selectedModelId}
                    onChange={handleModelChange}
                    className="bg-transparent text-slate-100 font-semibold outline-none cursor-pointer font-sans border-none text-[10px] py-0.5 focus:ring-0"
                  >
                    {activeProvider.models.map(m => {
                      const isExhausted = m.remainingTokens !== undefined && m.remainingTokens <= 0;
                      return (
                        <option 
                          key={m.id} 
                          value={m.id} 
                          disabled={isExhausted}
                          className={`bg-slate-850 ${isExhausted ? 'text-rose-400 line-through' : 'text-slate-100'}`}
                        >
                          {m.name} {m.remainingTokens !== undefined ? `(${formatTokens(m.remainingTokens)} left)` : ''} {isExhausted ? '• EXHAUSTED' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              <span>{inputText.length} chars</span>
            </div>
          </div>

          <div className="flex flex-col justify-end gap-2 shrink-0">
            {streamingActive ? (
              <button
                id="btn_stop_generation"
                type="button"
                onClick={onStopStreaming}
                className="p-3 bg-red-600 hover:bg-red-500 text-white rounded-xl shadow-lg shadow-red-950/40 transition-all cursor-pointer flex items-center justify-center h-12 w-12"
                title="Stop Generation"
              >
                <StopCircle className="h-5 w-5" />
              </button>
            ) : (
              <button
                id="btn_send_message"
                type="button"
                disabled={!inputText.trim()}
                onClick={handleSend}
                className="p-3 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white rounded-xl shadow-lg shadow-sky-500/20 transition-all cursor-pointer flex items-center justify-center h-12 w-12"
                title="Send Message"
              >
                <Send className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
