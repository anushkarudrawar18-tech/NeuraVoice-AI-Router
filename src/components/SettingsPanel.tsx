/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AppSettings, ProviderId } from '../types';
import { Save, RefreshCw, Key, Shield, HelpCircle, ToggleLeft, ToggleRight, Info } from 'lucide-react';

interface SettingsPanelProps {
  onClose: () => void;
}

export default function SettingsPanel({ onClose }: SettingsPanelProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'routing' | 'hyper'>('routing');

  useEffect(() => {
    // Fetch settings from server
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data.settings) setSettings(data.settings);
      })
      .catch(err => console.error('Error fetching settings:', err));
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      const data = await response.json();
      if (data.success) {
        alert('Settings saved successfully!');
        onClose();
      }
    } catch (err) {
      console.error('Error saving settings:', err);
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (key: keyof AppSettings, value: any) => {
    if (!settings) return;
    setSettings({
      ...settings,
      [key]: value
    });
  };

  if (!settings) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0F172A] text-white font-sans p-6">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-8 w-8 animate-spin text-sky-500" />
          <span>Loading settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div id="settings_panel" className="h-full bg-[#0F172A] text-slate-100 flex flex-col font-sans border-l border-slate-700">
      <div className="p-6 border-b border-slate-700 flex justify-between items-center bg-[#0F172A]/80 backdrop-blur-md">
        <div>
          <h2 className="text-sm font-semibold text-white tracking-tight flex items-center gap-2">
            ⚙️ App Configurations
          </h2>
          <p className="text-[10px] text-slate-400 mt-0.5">Customize LLM fallbacks and variables.</p>
        </div>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-white bg-slate-800/80 p-2 rounded-lg transition-colors cursor-pointer text-xs"
        >
          ✕ Close
        </button>
      </div>

      <div className="flex border-b border-slate-700 bg-slate-900/20 text-xs">
        <button
          onClick={() => setActiveTab('routing')}
          className={`flex-1 py-3 text-center font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'routing' ? 'border-sky-500 text-sky-400 bg-slate-800/20' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Routing & Switching
        </button>
        <button
          onClick={() => setActiveTab('hyper')}
          className={`flex-1 py-3 text-center font-bold border-b-2 transition-all cursor-pointer ${
            activeTab === 'hyper' ? 'border-sky-500 text-sky-400 bg-slate-800/20' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Hyperparameters
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {activeTab === 'routing' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
                Routing Mode <Info className="h-3.5 w-3.5 text-slate-500" />
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['manual', 'auto', 'cost_optimized'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateSetting('routingMode', mode)}
                    className={`py-2.5 px-3 rounded-xl text-[10px] font-bold border transition-all text-center capitalize cursor-pointer ${
                      settings.routingMode === mode
                        ? 'bg-sky-500/10 border-sky-500 text-sky-400'
                        : 'bg-slate-800/50 border-slate-700/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {mode.replace('_', ' ')}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 pt-1 leading-relaxed">
                {settings.routingMode === 'manual' && '• Manual: Always use your chosen provider. If offline, fails over only if Auto-Switch is checked.'}
                {settings.routingMode === 'auto' && '• Auto: Intelligent load balancing. Cycles starting from top priority (OpenAI) to first healthy.'}
                {settings.routingMode === 'cost_optimized' && '• Cost Optimized: Directs traffic to the cheapest healthy available model (e.g. Gemini Lite / Local).'}
              </p>
            </div>

            <div className="h-px bg-slate-700/50" />

            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  Automatic Provider Switching
                </label>
                <p className="text-[10px] text-slate-400 mt-0.5 max-w-[240px] leading-relaxed">
                  Trigger seamless failover when the current LLM reports rate-limits, quota issues or timeouts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateSetting('autoSwitch', !settings.autoSwitch)}
                className="text-sky-400 focus:outline-none cursor-pointer"
              >
                {settings.autoSwitch ? (
                  <ToggleRight className="h-10 w-10 text-sky-500" />
                ) : (
                  <ToggleLeft className="h-10 w-10 text-slate-600" />
                )}
              </button>
            </div>

            {settings.autoSwitch && (
              <div className="space-y-2 p-3.5 bg-slate-800/40 rounded-2xl border border-slate-700/50">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Maximum Failover Retry Tries: {settings.retryCount}
                </label>
                <input
                  type="range"
                  min="1"
                  max="5"
                  value={settings.retryCount}
                  onChange={(e) => updateSetting('retryCount', parseInt(e.target.value))}
                  className="w-full accent-sky-500 cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-slate-500 font-mono">
                  <span>1 Try</span>
                  <span>3 Tries (Default)</span>
                  <span>5 Tries</span>
                </div>
              </div>
            )}

            <div className="h-px bg-slate-700/50" />

            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Token Streaming Output
                </label>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                  Stream chunks of response as they are generated.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateSetting('streaming', !settings.streaming)}
                className="text-sky-400 focus:outline-none cursor-pointer"
              >
                {settings.streaming ? (
                  <ToggleRight className="h-10 w-10 text-sky-500" />
                ) : (
                  <ToggleLeft className="h-10 w-10 text-slate-600" />
                )}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'hyper' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="flex justify-between">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Temperature</label>
                <span className="text-xs text-sky-400 font-mono font-bold">{settings.temperature}</span>
              </div>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={settings.temperature}
                onChange={(e) => updateSetting('temperature', parseFloat(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
              <p className="text-[9px] text-slate-400 leading-relaxed">
                Higher values lead to creative responses, while lower values offer logical deterministic results.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Top-P</label>
                <span className="text-xs text-sky-400 font-mono font-bold">{settings.topP}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.topP}
                onChange={(e) => updateSetting('topP', parseFloat(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Max Tokens limit</label>
                <span className="text-xs text-sky-400 font-mono font-bold">{settings.maxTokens}</span>
              </div>
              <input
                type="range"
                min="256"
                max="8192"
                step="256"
                value={settings.maxTokens}
                onChange={(e) => updateSetting('maxTokens', parseInt(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Global Default System Prompt</label>
              <textarea
                value={settings.systemPrompt}
                onChange={(e) => updateSetting('systemPrompt', e.target.value)}
                rows={4}
                className="w-full text-xs p-3 bg-slate-800 border border-slate-700 rounded-xl text-slate-200 outline-none focus:border-sky-500 leading-relaxed resize-none font-mono"
              />
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-slate-700 bg-[#0F172A] flex items-center justify-end gap-2 shrink-0">
        <button
          onClick={onClose}
          className="px-4 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-xl transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          id="btn_save_settings"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 text-xs font-semibold text-white bg-sky-500 hover:bg-sky-400 disabled:opacity-50 rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-sky-500/20 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}
