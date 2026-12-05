import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellOff,
  Download,
  Film,
  Loader2,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="px-3.5 sm:px-6 lg:px-10 pt-4 space-y-5 max-w-4xl mx-auto"
    >
      {/* Executive Header Summary */}
      <div className="relative rounded-[28px] liquid-glass p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-12 w-56 h-56 rounded-full bg-[#E5C17A]/12 blur-3xl"
        />
        <div className="relative flex items-center gap-4">
          <div className="w-13 h-13 rounded-2xl gold-gradient-bg flex items-center justify-center text-[#050507] shadow-[0_10px_28px_rgba(229,193,122,0.4)] shrink-0">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-[#F5F2EB] tracking-tight">
                CinePulse Control Hub
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#E5C17A]/15 border border-[#E5C17A]/35 text-[10px] font-bold text-[#F8E2B4] flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                VIP
              </span>
            </div>
            <p className="text-xs text-[#9E9AA6] mt-0.5">
              সার্ভার স্পিড, নোটিফিকেশন, মুভি রিকোয়েস্ট ও অ্যাপ সেটিংস
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-2.5 text-xs">
          <div className="px-4 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.09] text-center min-w-[78px]">
            <div className="text-lg font-black text-[#F8E2B4] font-mono tabular-nums">
              {watchlistCount}
            </div>
            <div className="text-[10px] text-[#9E9AA6] uppercase tracking-wider">Saved</div>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.09] text-center min-w-[78px]">
            <div className="text-lg font-black text-[#F5F2EB] font-mono tabular-nums">
              {historyCount}
            </div>
            <div className="text-[10px] text-[#9E9AA6] uppercase tracking-wider">Watched</div>
          </div>
        </div>
      </div>

      {/* Server Nodes */}
      <section className="rounded-[28px] liquid-glass p-5 sm:p-7 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-sm sm:text-base font-extrabold text-[#F5F2EB]">
            <div className="w-8 h-8 rounded-xl bg-[#E5C17A]/14 border border-[#E5C17A]/30 flex items-center justify-center text-[#E5C17A]">
              <Server className="w-4 h-4" />
            </div>
            <span>ক্লাউড সার্ভার সুইচার (Server Nodes)</span>
          </div>
          {loadingNodes && <Loader2 className="w-4 h-4 animate-spin text-[#E5C17A]" />}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {nodes.map((node) => {
            const isSelected = activeNodeId === node.id;
            return (
              <motion.button
                key={node.id}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onSelectNode(node.id)}
                className={`min-h-[62px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#E5C17A]/14 border-[#E5C17A]/65 text-[#F5F2EB] shadow-[0_10px_28px_-10px_rgba(229,193,122,0.38)]'
                    : 'bg-white/[0.03] border-white/[0.08] text-[#C8C3B8] hover:border-[#E5C17A]/35 hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isSelected
                        ? 'bg-[#E5C17A] shadow-[0_0_10px_#E5C17A]'
                        : node.online
                          ? 'bg-emerald-400/80'
                          : 'bg-amber-400/80'
                    }`}
                  />
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-[#F5F2EB]">{node.name}</div>
                    <div className="text-[11px] text-[#9E9AA6]">{node.region}</div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div
                    className={`text-xs font-bold ${
                      node.online ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {node.online ? `${node.latencyMs} ms` : 'Standby'}
                  </div>
                  <div
                    className={`text-[10px] font-sans font-semibold ${
                      isSelected ? 'text-[#F8E2B4]' : 'text-[#8E8A98]'
                    }`}
                  >
                    {isSelected ? 'Active Node' : 'Tap to Switch'}
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Quick Actions & Preferences */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={onOpenRequestModal}
          className="rounded-[24px] liquid-glass p-4 sm:p-5 flex items-center gap-4 text-left hover:border-[#E5C17A]/45 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#E5C17A]/14 border border-[#E5C17A]/35 text-[#E5C17A] flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#F5F2EB]">মুভি রিকোয়েস্ট ও লিংক রিপোর্ট</div>
            <div className="text-xs text-[#9E9AA6] mt-0.5">
              নতুন মুভি অনুরোধ করুন বা ভাঙা লিংক জানান
            </div>
          </div>
        </motion.button>

        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={onOpenInstallModal}
          className="rounded-[24px] liquid-glass p-4 sm:p-5 flex items-center gap-4 text-left hover:border-[#E5C17A]/45 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#E5C17A]/14 border border-[#E5C17A]/35 text-[#E5C17A] flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#F5F2EB]">অ্যাপ ইনস্টল ও লিংক শেয়ার</div>
            <div className="text-xs text-[#9E9AA6] mt-0.5">
              iPhone / Android হোম স্ক্রিনে ইনস্টল করুন
            </div>
          </div>
        </motion.button>

        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={onTogglePushAlerts}
          className="rounded-[24px] liquid-glass p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:border-[#E5C17A]/45 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.09] text-[#E5C17A] flex items-center justify-center shrink-0">
              {pushEnabled ? (
                <Bell className="w-5 h-5" />
              ) : (
                <BellOff className="w-5 h-5 text-[#8E8A98]" />
              )}
            </div>
            <div>
              <div className="text-sm font-bold text-[#F5F2EB]">নতুন মুভি নোটিফিকেশন</div>
              <div className="text-xs text-[#9E9AA6] mt-0.5">
                নতুন আপলোডের অ্যালার্ট চালু/বন্ধ করুন
              </div>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
              pushEnabled
                ? 'gold-gradient-bg text-[#050507]'
                : 'bg-white/[0.07] text-[#9E9AA6]'
            }`}
          >
            {pushEnabled ? 'ON' : 'OFF'}
          </span>
        </motion.button>

        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={onToggleAdultGate}
          className="rounded-[24px] liquid-glass p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:border-[#E5C17A]/45 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.09] text-[#E5C17A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#F5F2EB]">18+ ক্যাটাগরি আনলক</div>
              <div className="text-xs text-[#9E9AA6] mt-0.5">
                Explore ট্যাবে ১৮+ সেকশন অ্যাক্সেস
              </div>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
              adultUnlocked
                ? 'bg-[#E5C17A]/20 border border-[#E5C17A]/45 text-[#F8E2B4]'
                : 'bg-white/[0.07] text-[#9E9AA6]'
            }`}
          >
            {adultUnlocked ? 'Unlocked' : 'Locked'}
          </span>
        </motion.button>
      </section>
    </motion.main>
  );
};
