'use client';

import React, { useState } from 'react';
import { Send, X, Users, FileText } from 'lucide-react';
import { PoPlacementRecord } from '../../types';

interface PoSendModalProps {
  isOpen: boolean;
  record: PoPlacementRecord | null;
  onClose: () => void;
  onConfirmSend: (recordId: string) => Promise<void> | void;
}

/**
 * Styled send confirmation for PO records (replaces the browser confirm()).
 * Explains that the record is handed off to Compliance & Accounts and appears
 * in their Collection Hub with all non-financial fields prefilled.
 */
export const PoSendModal: React.FC<PoSendModalProps> = ({
  isOpen,
  record,
  onClose,
  onConfirmSend,
}) => {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !record) return null;

  const handleConfirm = async () => {
    try {
      setIsSending(true);
      setError(null);
      await onConfirmSend(record.id);
      setIsSending(false);
      onClose();
    } catch (e: any) {
      console.error('PO record send failed:', e);
      setError(e?.message || 'Save nahi ho paya. Please try again.');
      setIsSending(false);
    }
  };

  const initialLetter = (record.candidateName || 'P').charAt(0).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-white/45 dark:bg-slate-950/45 backdrop-blur-md animate-in fade-in duration-200"
      onClick={isSending ? undefined : onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white/95 dark:bg-[#0b1329]/95 backdrop-blur-2xl border border-white/90 dark:border-slate-800/80 rounded-[32px] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.14)] p-7 overflow-hidden text-slate-900 dark:text-white animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Soft Ambient Blue Glow */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-40 bg-gradient-to-b from-blue-500/20 to-transparent rounded-full blur-2xl pointer-events-none" />

        {/* Header Bar */}
        <div className="flex items-center justify-between mb-5 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="relative flex-shrink-0">
              <div className="absolute inset-0 rounded-2xl bg-blue-500/30 blur-md animate-pulse" />
              <div className="relative h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-blue-600/30">
                <Send className="h-6 w-6" />
              </div>
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 dark:text-cyan-400">
                One-Way Handoff
              </span>
              <h3 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                Send to Collection Hub
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSending}
            className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer flex-shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Record Detail Card */}
        <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 text-xs shadow-inner">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 dark:border-slate-800/60">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-cyan-300 flex items-center justify-center font-black text-sm flex-shrink-0">
                {initialLetter}
              </div>
              <div className="min-w-0">
                <div className="text-base font-black text-slate-900 dark:text-white truncate">
                  {record.candidateName}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                  {record.personalEmail || '—'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border flex-shrink-0 bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80">
              Pending Send
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">
                Team Lead
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                {record.teamLeadName}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">
                Technology
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                {record.technology}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">
                W2 Status
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                {record.w2Name || '—'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">
                Joining Date
              </span>
              <span className="font-bold text-blue-600 dark:text-cyan-400 tabular-nums block">
                {record.dateOfJoining || record.dateOfPlacement}
              </span>
            </div>
          </div>
        </div>

        {/* Info Notes */}
        <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400 my-4 px-1">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-500 dark:text-cyan-400 flex-shrink-0" />
            <span>
              Compliance will see this record in their Collection Hub with all
              non-financial fields prefilled. Accounts gets it only after
              Compliance clears the BGC.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-500 dark:text-cyan-400 flex-shrink-0" />
            <span>
              Your financial details stay private on the Marketing Desk — Accounts never sees
              them.
            </span>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="my-3 px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-start gap-2">
            <span className="mt-0.5">⚠</span>
            <span>{error}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="flex-1 py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-xs transition-all cursor-pointer border border-slate-200/80 dark:border-slate-700/80 active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSending}
            className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 active:scale-[0.98] text-white font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSending ? (
              <>
                <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Yes, Send Record
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
