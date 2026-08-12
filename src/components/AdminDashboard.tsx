/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AdminMetrics, ProviderId, ProviderStatus } from '../types';
import { Activity, ShieldAlert, Zap, Layers, Cpu, Terminal, RefreshCw, AlertTriangle, AlertCircle, BarChart3 } from 'lucide-react';

interface AdminDashboardProps {
  onClose: () => void;
  metricsTick: number; // triggers re-fetch on state updates
}

export default function AdminDashboard({ onClose, metricsTick }: AdminDashboardProps) {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState<Record<string, boolean>>({});

  const fetchMetrics = async () => {
    try {
      const res = await fetch('/api/provider-status');
      const data = await res.json();
      if (data.metrics) {
        setMetrics(data.metrics);
      }
    } catch (err) {
      console.error('Error fetching dashboard metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    // Auto-refresh metrics every 5 seconds to show live updates
    const interval = setInterval(fetchMetrics, 5000);
    return () => clearInterval(interval);
  }, [metricsTick]);

  const toggleOutage = async (providerId: ProviderId) => {
    setToggling(prev => ({ ...prev, [providerId]: true }));
    try {
      const res = await fetch('/api/provider-status/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId })
      });
      const data = await res.json();
      if (data.success) {
        await fetchMetrics();
      }
    } catch (err) {
      console.error('Error toggling outage:', err);
    } finally {
      setToggling(prev => ({ ...prev, [providerId]: false }));
    }
  };

  const getStatusBadge = (status: ProviderStatus) => {
    switch (status) {
      case 'healthy':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">● Healthy</span>;
      case 'degraded':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">▲ Degraded</span>;
      case 'down':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/10 text-red-400 border border-red-500/20">■ Offline</span>;
      case 'simulated_outage':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">☠️ Outage Active</span>;
      default:
        return null;
    }
  };

  if (loading || !metrics) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0F172A] text-white font-sans">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-8 w-8 animate-spin text-sky-500" />
          <span>Syncing telemetry...</span>
        </div>
      </div>
    );
  }

  // Calculate stats
  const totalRequests = (Object.values(metrics.providerUsage || {}) as number[]).reduce((a: number, b: number) => a + b, 0);
  const successRate = totalRequests > 0 ? Math.round(((totalRequests - metrics.failedRequests) / totalRequests) * 100) : 100;

  return (
    <div id="admin_dashboard" className="h-full bg-[#0F172A] text-slate-100 flex flex-col font-sans border-l border-slate-700">
      {/* Header */}
      <div className="p-6 border-b border-slate-700 flex justify-between items-center bg-[#0F172A]/80 backdrop-blur-md shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-white tracking-tight flex items-center gap-2">
            📊 Operations & Telemetry
          </h2>
          <p className="text-[10px] text-slate-400 mt-0.5">Real-time status of multi-provider routing and failovers.</p>
        </div>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-white bg-slate-800/80 p-2 rounded-lg transition-colors cursor-pointer text-xs"
        >
          ✕ Close
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Playpen instructions */}
        <div className="p-4 bg-sky-950/10 border border-sky-500/20 rounded-2xl leading-relaxed text-xs text-sky-300">
          <span className="font-semibold block mb-0.5 text-sky-400">⚡ Interactive Failover Playground</span>
          Toggle <span className="font-semibold text-sky-200">"Simulate Outage"</span> on a provider, then try chatting with it! The smart router will automatically catch the rate-limit/quota failure, log the error, choose the next healthy model, insert a system banner, and stream the response!
        </div>

        {/* Live Provider Health Grid */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-emerald-400 animate-pulse" />
            Live Provider Grid
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {(Object.keys(metrics.providerStatus || {}) as ProviderId[]).map(pid => {
              const status = metrics.providerStatus[pid];
              const isSimulated = status === 'simulated_outage';
              const usageCount = metrics.providerUsage[pid] || 0;

              return (
                <div
                  key={pid}
                  className={`p-4 rounded-2xl border flex flex-col md:flex-row justify-between md:items-center gap-4 transition-all ${
                    isSimulated
                      ? 'bg-purple-950/5 border-purple-900/40'
                      : status === 'down'
                      ? 'bg-red-950/5 border-red-900/40'
                      : 'bg-slate-800/40 border-slate-700/50 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="text-2xl pt-0.5">
                      {pid === 'gemini' ? '🪐' : pid === 'openai' ? '🤖' : pid === 'anthropic' ? '🦉' : pid === 'groq' ? '⚡' : pid === 'openrouter' ? '🔗' : pid === 'deepseek' ? '🐙' : '🏠'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white capitalize">{pid}</span>
                        {getStatusBadge(status)}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[10px] text-slate-400 font-mono">
                        <span>Latency: {status === 'down' ? 'N/A' : pid === 'gemini' ? '245ms' : pid === 'openai' ? '420ms' : pid === 'anthropic' ? '680ms' : pid === 'groq' ? '98ms' : '510ms'}</span>
                        <span>Usage: {usageCount} reqs</span>
                        <span>Priority: #{pid === 'openai' ? 1 : pid === 'anthropic' ? 2 : pid === 'gemini' ? 3 : pid === 'groq' ? 4 : pid === 'openrouter' ? 5 : pid === 'deepseek' ? 6 : 7}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    id={`btn_toggle_outage_${pid}`}
                    type="button"
                    disabled={toggling[pid]}
                    onClick={() => toggleOutage(pid)}
                    className={`py-1.5 px-3 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                      isSimulated
                        ? 'bg-sky-500/10 border-sky-500 text-sky-400 hover:bg-sky-500/20'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {toggling[pid] ? 'Syncing...' : isSimulated ? 'Restore Provider' : 'Simulate Outage'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Telemetry Numbers Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 bg-slate-800/40 border border-slate-700/50 rounded-2xl space-y-1">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Average Latency</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-white font-mono">{metrics.averageResponseTime}</span>
              <span className="text-xs text-slate-400">ms</span>
            </div>
            <div className="text-[10px] text-slate-500">Global across all active models</div>
          </div>

          <div className="p-4 bg-slate-800/40 border border-slate-700/50 rounded-2xl space-y-1">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Smart Failovers</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-white font-mono">{metrics.fallbackCount}</span>
              <span className="text-xs text-slate-400">events</span>
            </div>
            <div className="text-[10px] text-slate-500">Auto-routes to healthy backup</div>
          </div>

          <div className="p-4 bg-slate-800/40 border border-slate-700/50 rounded-2xl space-y-1">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Failed Requests</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-red-400 font-mono">{metrics.failedRequests}</span>
              <span className="text-xs text-slate-400">errors</span>
            </div>
            <div className="text-[10px] text-slate-500">Resolved via dynamic rerouting</div>
          </div>

          <div className="p-4 bg-slate-800/40 border border-slate-700/50 rounded-2xl space-y-1">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">System Health</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-emerald-400 font-mono">{successRate}%</span>
              <span className="text-xs text-slate-400">success</span>
            </div>
            <div className="text-[10px] text-slate-500">Total requests: {totalRequests}</div>
          </div>
        </div>

        {/* Token Accumulator */}
        <div className="p-4 bg-slate-800/40 border border-slate-700/50 rounded-2xl space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total Token Consumption</span>
            <span className="text-xs font-mono text-slate-300">In: {metrics.tokenUsage?.input || 0} / Out: {metrics.tokenUsage?.output || 0}</span>
          </div>
          <div className="w-full bg-slate-900 rounded-full h-2 flex overflow-hidden">
            <div className="bg-sky-500 h-full" style={{ width: '65%' }}></div>
            <div className="bg-emerald-500 h-full" style={{ width: '35%' }}></div>
          </div>
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>Input (65%)</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Output (35%)</span>
          </div>
        </div>

        {/* Daily Stats Visual SVG Bar Graph */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            7-Day Traffic Analysis (Requests & Failovers)
          </h3>
          <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-4 space-y-4">
            <div className="h-28 flex items-end gap-3.5 pt-2 border-b border-slate-700/50">
              {metrics.dailyStats.map((stat, idx) => {
                const maxReq = Math.max(...metrics.dailyStats.map(s => s.requests), 1);
                const reqHeight = (stat.requests / maxReq) * 80; // max 80px
                const fallbackHeight = (stat.fallbacks / maxReq) * 80;

                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1 group relative">
                    <div className="w-full flex justify-center gap-1 items-end h-20">
                      {/* Requests Bar */}
                      <div
                        className="w-3 bg-sky-500 rounded-t-sm hover:bg-sky-400 transition-all cursor-pointer relative"
                        style={{ height: `${reqHeight}px` }}
                        title={`${stat.requests} Requests`}
                      ></div>
                      {/* Fallbacks Bar */}
                      <div
                        className="w-3 bg-rose-500 rounded-t-sm hover:bg-rose-400 transition-all cursor-pointer"
                        style={{ height: `${Math.max(2, fallbackHeight)}px` }}
                        title={`${stat.fallbacks} Fallbacks`}
                      ></div>
                    </div>
                    <span className="text-[9px] font-mono text-slate-500">{stat.date.split('-')[2]}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-sky-500"></span>Requests</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-500"></span>Failovers / Outages</span>
            </div>
          </div>
        </div>

        {/* Live Error Logs Console */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-slate-400 font-mono" />
            System Console Logs
          </h3>
          <div className="bg-[#0B1120] border border-slate-700 rounded-2xl p-4 font-mono text-xs text-slate-300 max-h-56 overflow-y-auto space-y-2">
            {metrics.errorLogs.length === 0 ? (
              <div className="text-slate-500 text-center py-6">Console is clean. No system errors reported.</div>
            ) : (
              metrics.errorLogs.map((log, idx) => (
                <div key={idx} className="text-[11px] leading-relaxed border-b border-slate-800/40 pb-2 flex gap-1.5 items-start">
                  <span className="text-slate-500 shrink-0 font-medium">{log.timestamp.split('T')[1].split('.')[0]}</span>
                  <div className="flex-1">
                    <span className="text-purple-400 font-semibold uppercase shrink-0">[{log.provider}]</span>{' '}
                    <span className="text-slate-200">{log.error}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
