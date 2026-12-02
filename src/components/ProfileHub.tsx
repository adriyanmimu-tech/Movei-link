import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Download, Film, Loader2, Send, Server, ShieldCheck } from 'lucide-react';
import type { ServerNodeStatus } from '../types/cinema';
import { universalApiFetch } from '../services/liveClientEngine';

interface ProfileHubProps {
  activeNodeId: string;
  watchlistCount: number;
  historyCount: number;
  pushEnabled: boolean;
  adultUnlocked: boolean;
  onSelectNode: (nodeId: string) => void;
  onTogglePushAlerts: () => void;
  onToggleAdultGate: () => void;
  onOpenRequestModal: () => void;
  onOpenInstallModal: () => void;
}

const FALLBACK_NODES: ServerNodeStatus[] = [
  { id: 'node-alpha', name: 'Node Alpha', region: 'BD-Fast Edge', latencyMs: 42, online: true },
  { id: 'node-beta', name: 'Node Beta', region: 'SG-Ultra CDN', latencyMs: 58, online: true },
  { id: 'node-gamma', name: 'Node Gamma', region: 'Global Stream', latencyMs: 74, online: true },
  { id: 'node-delta', name: 'Node Delta', region: 'Backup Core', latencyMs: 89, online: true },
  { id: 'node-myflix', name: 'Node MyFlix', region: 'BD-Dual Hub', latencyMs: 95, online: true },
];

export const ProfileHub: React.FC<ProfileHubProps> = ({
  activeNodeId,
  watchlistCount,
  historyCount,
  pushEnabled,
  adultUnlocked,
  onSelectNode,
  onTogglePushAlerts,
  onToggleAdultGate,
  onOpenRequestModal,
  onOpenInstallModal,
}) => {
  const [nodes, setNodes] = useState<ServerNodeStatus[]>(FALLBACK_NODES);
  const [loadingNodes, setLoadingNodes] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingNodes(true);
    universalApiFetch('/api/server-health')
      .then((d) => {
        if (!cancelled && Array.isArray(d?.nodes) && d.nodes.length > 0) {
          setNodes(d.nodes);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingNodes(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="px-3.5 sm:px-8 pt-3 space-y-5 max-w-4xl mx-auto">
      {/* Header Summary */}
      <div className="rounded-3xl glass-panel p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#fb7185] to-[#e11d48] flex items-center justify-center text-white shadow-[0_8px_24px_rgba(225,29,72,0.4)] shrink-0">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-white">CinePulse Control Hub</h1>
            <p className="text-xs text-slate-400">
              সার্ভার স্পিড, নোটিফিকেশন, মুভি রিকোয়েস্ট ও অ্যাপ সেটিংস
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="px-3.5 py-2 rounded-2xl bg-[#161923] border border-white/10 text-center">
            <div className="text-base font-extrabold text-white font-mono">{watchlistCount}</div>
            <div className="text-[10px] text-slate-400">Saved</div>
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-[#161923] border border-white/10 text-center">
            <div className="text-base font-extrabold text-white font-mono">{historyCount}</div>
            <div className="text-[10px] text-slate-400">Watched</div>
          </div>
        </div>
      </div>

      {/* Server Nodes */}
      <section className="rounded-3xl glass-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <Server className="w-4 h-4 text-rose-400" />
            <span>ক্লাউড সার্ভার সুইচার (Server Nodes)</span>
          </div>
          {loadingNodes && <Loader2 className="w-4 h-4 animate-spin text-rose-400" />}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {nodes.map((node) => {
            const isSelected = activeNodeId === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectNode(node.id)}
                className={`min-h-[56px] px-4 py-2.5 rounded-2xl border text-left flex items-center justify-between transition-all ${
                  isSelected
                    ? 'bg-[#e11d48]/18 border-[#e11d48] text-white shadow-[0_4px_16px_rgba(225,29,72,0.2)]'
                    : 'bg-[#12151f] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white">{node.name}</div>
                  <div className="text-[11px] text-slate-400">{node.region}</div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className={`text-xs font-bold ${node.online ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {node.online ? `${node.latencyMs} ms` : 'Standby'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {isSelected ? 'Active Node' : 'Tap to Switch'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Actions & Preferences */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenRequestModal}
          className="rounded-2xl glass-panel p-4 flex items-center gap-3.5 text-left hover:border-[#e11d48]/50 transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-[#e11d48]/15 border border-[#e11d48]/40 text-rose-400 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">মুভি রিকোয়েস্ট ও লিংক রিপোর্ট</div>
            <div className="text-xs text-slate-400">নতুন মুভি অনুরোধ করুন বা ভাঙা লিংক জানান</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenInstallModal}
          className="rounded-2xl glass-panel p-4 flex items-center gap-3.5 text-left hover:border-[#e11d48]/50 transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-[#e11d48]/15 border border-[#e11d48]/40 text-rose-400 flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">অ্যাপ ইনস্টল ও লিংক শেয়ার</div>
            <div className="text-xs text-slate-400">iPhone / Android হোম স্ক্রিনে ইনস্টল করুন</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onTogglePushAlerts}
          className="rounded-2xl glass-panel p-4 flex items-center justify-between gap-3 text-left hover:border-[#e11d48]/50 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#161923] border border-white/10 text-rose-400 flex items-center justify-center shrink-0">
              {pushEnabled ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5 text-slate-400" />}
            </div>
            <div>
              <div className="text-sm font-bold text-white">নতুন মুভি নোটিফিকেশন</div>
              <div className="text-xs text-slate-400">নতুন আপলোডের অ্যালার্ট চালু/বন্ধ করুন</div>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              pushEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'
            }`}
          >
            {pushEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleAdultGate}
          className="rounded-2xl glass-panel p-4 flex items-center justify-between gap-3 text-left hover:border-[#e11d48]/50 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#161923] border border-white/10 text-amber-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">18+ ক্যাটাগরি আনলক</div>
              <div className="text-xs text-slate-400">Explore ট্যাবে ১৮+ সেকশন অ্যাক্সেস</div>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              adultUnlocked ? 'bg-rose-500/20 text-rose-300' : 'bg-white/10 text-slate-400'
            }`}
          >
            {adultUnlocked ? 'Unlocked' : 'Locked'}
          </span>
        </button>
      </section>
    </main>
  );
};
