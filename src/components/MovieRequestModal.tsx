import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Film, Loader2, Send, Server, X } from 'lucide-react';
import type { ServerNodeStatus, UserMovieRequest } from '../types/cinema';
import { universalApiFetch } from '../services/liveClientEngine';

interface MovieRequestModalProps {
  isOpen: boolean;
  initialTitle?: string;
  initialType?: UserMovieRequest['type'];
  activeNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onClose: () => void;
}

const FALLBACK_NODES: ServerNodeStatus[] = [
  { id: 'node-alpha', name: 'Node Alpha', region: 'BD-Fast Edge', latencyMs: 42, online: true },
  { id: 'node-beta', name: 'Node Beta', region: 'SG-Ultra CDN', latencyMs: 58, online: true },
  { id: 'node-gamma', name: 'Node Gamma', region: 'Global Stream', latencyMs: 74, online: true },
  { id: 'node-delta', name: 'Node Delta', region: 'Backup Core', latencyMs: 89, online: true },
  { id: 'node-myflix', name: 'Node MyFlix', region: 'BD-Dual Hub', latencyMs: 95, online: true },
];

export const MovieRequestModal: React.FC<MovieRequestModalProps> = ({
  isOpen,
  initialTitle = '',
  initialType = 'MOVIE',
  activeNodeId,
  onSelectNode,
  onClose,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [type, setType] = useState<UserMovieRequest['type']>(initialType);
  const [language, setLanguage] = useState('Bangla Dubbed / Dual Audio');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [requests, setRequests] = useState<UserMovieRequest[]>([]);
  const [nodes, setNodes] = useState<ServerNodeStatus[]>(FALLBACK_NODES);
  const [loadingNodes, setLoadingNodes] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(initialTitle);
    setType(initialType);
    setLanguage('Bangla Dubbed / Dual Audio');
    setNotes('');
    setSubmittedMsg(false);
    setSubmitError('');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [initialTitle, initialType, isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    universalApiFetch('/api/requests')
      .then((d) => {
        if (!cancelled && d?.requests) setRequests(d.requests);
      })
      .catch(() => {});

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
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const data = await universalApiFetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, type, language, notes }),
      });
      if (data?.ok) {
        setRequests(data.requests || []);
        setTitle('');
        setNotes('');
        setSubmittedMsg(true);
        setTimeout(() => setSubmittedMsg(false), 3000);
      } else {
        setSubmitError('রিকোয়েস্ট পাঠানো যায়নি, অনুগ্রহ করে পরে চেষ্টা করুন।');
      }
    } catch {
      setSubmitError('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="req-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
            className="liquid-glass-strong border-t sm:border border-[#E5C17A]/25 rounded-t-[30px] sm:rounded-[30px] w-full max-w-2xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-6"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_8px_22px_rgba(229,193,122,0.35)] shrink-0">
                  <Film className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="req-modal-title"
                    className="text-base sm:text-lg font-black text-[#F5F2EB] font-display"
                  >
                    মুভি রিকোয়েস্ট ও সার্ভার কন্ট্রোল
                  </h3>
                  <p className="text-xs text-[#9E9AA6]">
                    পছন্দের মুভি/অ্যানিমে রিকোয়েস্ট করুন অথবা সার্ভার নোড পরিবর্তন করুন
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="min-h-[42px] min-w-[42px] rounded-full liquid-pill hover:bg-white/10 text-[#D6D1C7] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cloud Server Switcher */}
            <div className="rounded-2xl bg-[#050507]/65 border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#F5F2EB]">
                  <Server className="w-4 h-4 text-[#E5C17A]" />
                  <span>হাই-স্পিড ক্লাউড সার্ভার সুইচার (Server Nodes)</span>
                </div>
                {loadingNodes && <Loader2 className="w-4 h-4 animate-spin text-[#E5C17A]" />}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {nodes.map((node) => {
                  const isSelected = activeNodeId === node.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onSelectNode(node.id)}
                      className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#E5C17A]/16 border-[#E5C17A]/65 text-[#F5F2EB]'
                          : 'bg-white/[0.035] border-white/[0.08] text-[#B5B0BE] hover:border-[#E5C17A]/35'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[#F5F2EB]">{node.name}</div>
                        <div className="text-[11px] text-[#9E9AA6]">{node.region}</div>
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
                          className={`text-[10px] font-sans ${
                            isSelected ? 'text-[#F8E2B4] font-semibold' : 'text-[#8E8A98]'
                          }`}
                        >
                          {isSelected ? 'Active Node' : 'Tap to Switch'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Submit Request Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="text-sm font-bold text-[#F5F2EB]">
                নতুন মুভি / সিরিজ রিকোয়েস্ট অথবা লিংক রিপোর্ট
              </div>

              {submittedMsg && (
                <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/35 p-3 flex items-center gap-2 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>আপনার রিকোয়েস্ট সফলভাবে ক্লাউড কিউতে যুক্ত হয়েছে!</span>
                </div>
              )}

              {submitError && (
                <div className="rounded-2xl bg-red-950/60 border border-red-500/35 p-3 flex items-center gap-2 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="req-title-input" className="block text-xs text-[#9E9AA6] mb-1">
                    মুভি / অ্যানিমে / সিরিজের নাম *
                  </label>
                  <input
                    id="req-title-input"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="যেমন: Pushpa 2, Solo Leveling S02, Squid Game..."
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050507]/75 border border-white/10 text-xs sm:text-sm text-[#F5F2EB] placeholder-[#7B7786] focus:outline-none focus:border-[#E5C17A]"
                  />
                </div>

                <div>
                  <label htmlFor="req-type-select" className="block text-xs text-[#9E9AA6] mb-1">
                    ক্যাটাগরি
                  </label>
                  <select
                    id="req-type-select"
                    value={type}
                    onChange={(e) => setType(e.target.value as UserMovieRequest['type'])}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#050507]/75 border border-white/10 text-xs sm:text-sm text-[#F5F2EB] focus:outline-none focus:border-[#E5C17A]"
                  >
                    <option value="MOVIE" className="bg-[#0b0c10]">Movie Request</option>
                    <option value="SERIES" className="bg-[#0b0c10]">Web Series</option>
                    <option value="ANIME" className="bg-[#0b0c10]">Anime</option>
                    <option value="BROKEN_LINK" className="bg-[#0b0c10]">Broken Link Fix</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="req-lang-input" className="block text-xs text-[#9E9AA6] mb-1">
                    পছন্দের অডিও ভাষা
                  </label>
                  <input
                    id="req-lang-input"
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    placeholder="Bangla Dubbed / Hindi / Dual Audio"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050507]/75 border border-white/10 text-xs text-[#F5F2EB] placeholder-[#7B7786] focus:outline-none focus:border-[#E5C17A]"
                  />
                </div>
                <div>
                  <label htmlFor="req-notes-input" className="block text-xs text-[#9E9AA6] mb-1">
                    অতিরিক্ত তথ্য (ঐচ্ছিক)
                  </label>
                  <input
                    id="req-notes-input"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="1080p / 4K / Episode number..."
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050507]/75 border border-white/10 text-xs text-[#F5F2EB] placeholder-[#7B7786] focus:outline-none focus:border-[#E5C17A]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-full gold-btn disabled:opacity-60 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
              </button>
            </form>

            {/* Recent Community Requests Queue */}
            {requests.length > 0 && (
              <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
                <div className="text-xs font-bold text-[#D6D1C7]">
                  সাম্প্রতিক রিকোয়েস্ট কিউ ({requests.length})
                </div>
                <div className="space-y-2">
                  {requests.slice(0, 8).map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-2xl bg-[#050507]/60 border border-white/[0.07] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#F5F2EB] truncate">{r.title}</div>
                        <div className="text-[11px] text-[#9E9AA6] truncate mt-0.5">
                          <span>{r.type}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{r.language}</span>
                          {r.notes ? ` · ${r.notes}` : ''}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-[#E5C17A] shrink-0">
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
