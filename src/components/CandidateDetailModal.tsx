'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Receipt,
  Sliders,
  Zap,
  Edit2,
  Undo2,
  Mail,
  FileCheck,
  Gift,
  Tag,
  CalendarCheck,
  CalendarX,
  Users,
  Check,
  RotateCcw,
  Layers,
  History,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { CandidateRecord, Installment, UserRole, DeductionRecord, PoPlacementRecord } from '../types';

interface CandidateDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: CandidateRecord | null;
  userRole: UserRole;
  /** The candidate's PO intake record — carries the MM-uploaded documents. */
  poRecord?: PoPlacementRecord | null;
  /** Logged-in user id — needed to role-check Storage-streamed document URLs. */
  currentUserId?: string;
  /** Opens the existing document viewer (preview + download) for a PO document. */
  onViewPoDocument?: (dataUrl: string, title: string) => void;
  onMarkPaid: (candidate: CandidateRecord, inst: Installment) => void;
  onEditInst: (candidate: CandidateRecord, inst: Installment) => void;
  onOpenCustomWindow: (candidate: CandidateRecord) => void;
  onToggleOneShot: (candidate: CandidateRecord) => void;
  onGenerateInvoice: (candidate: CandidateRecord, inst?: Installment) => void;
  onUnmarkPaid?: (candidate: CandidateRecord, inst: Installment) => void;
  onSendReminder?: (candidate: CandidateRecord, inst: Installment) => void;
  onViewProof?: (url: string, name: string) => void;
  onUpdateJoiningDate?: (candidateId: string, newDate: string) => void;
  onMarkJoiningDatePending?: (candidateId: string) => void;
  onOpenBgcDetail?: (candidate: CandidateRecord) => void;
  onOpenMarkPaid?: (candidate: CandidateRecord) => void;
}

export const CandidateDetailModal: React.FC<CandidateDetailModalProps> = ({
  isOpen,
  onClose,
  candidate,
  userRole,
  poRecord,
  currentUserId,
  onViewPoDocument,
  onMarkPaid,
  onEditInst,
  onOpenCustomWindow,
  onToggleOneShot,
  onGenerateInvoice,
  onUnmarkPaid,
  onSendReminder,
  onViewProof,
  onUpdateJoiningDate,
  onMarkJoiningDatePending,
  onOpenBgcDetail,
  onOpenMarkPaid,
}) => {
  if (!isOpen || !candidate) return null;

  const installments = candidate.paymentPlan?.installments || [];
  const totalPayable = candidate.paymentPlan?.totalPayable || candidate.upfrontAmount;
  const totalPaid = installments
    .filter((i) => i.status === 'PAID')
    .reduce((sum, i) => sum + i.amount, 0);
  const balance = Math.max(0, totalPayable - totalPaid);
  const isOneShot = candidate.paymentPlan?.isOneShot || false;
  const hasPaidInstallment = installments.some((i) => i.status === 'PAID');

  // New PO documents live in Supabase Storage -> stream via /api/po-docs
  // (role-checked with the logged-in user's scopeUserId); legacy records
  // keep their base64 dataUrl.
  const poDocUrl = (path?: string | null, dataUrl?: string | null): string => {
    if (path && currentUserId) {
      return `/api/po-docs?path=${encodeURIComponent(path)}&scopeUserId=${encodeURIComponent(currentUserId)}`;
    }
    return dataUrl || '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-hidden">
      <div className="relative w-full max-w-5xl bg-white border border-slate-200 rounded-[32px] shadow-2xl h-[90vh] max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-900">
        {/* Header (Sticky / Fixed) */}
        <div className="px-7 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 flex-shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">{candidate.candidateName}</h2>
                <span
                  className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    candidate.status === 'CLOSED'
                      ? 'bg-purple-100 text-purple-700 border border-purple-300'
                      : candidate.status === 'SUBMITTED'
                      ? 'bg-blue-100 text-blue-700 border border-blue-300'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {candidate.status}
                </span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-300">
                  BGC: {candidate.bgcOfferStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Client: <strong className="text-slate-800">{candidate.endClient}</strong> • Joining:{' '}
                <strong className="text-blue-600 font-mono">{candidate.joiningDateEndClient}</strong> • Role:{' '}
                <span className="text-slate-700 font-medium">{candidate.jobRole}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Scrollable Body (Internal Smooth Scroller) */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-4">
          {/* Compliance BGC Clearance & Verification Handoff Banner */}
          {candidate.bgcPaymentStatus === 'PAID' ? (
            <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-emerald-900 dark:text-emerald-300">
                      BGC Payment Cleared & Verified by Compliance
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                      ${(candidate.bgcOfferAmount ?? 2500).toLocaleString()} Settled
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Receipt Date: <strong>{candidate.bgcPaymentPaidDate || 'Recent'}</strong>
                    {candidate.bgcPaymentRemarks && (
                      <span> • Remark: &ldquo;{candidate.bgcPaymentRemarks}&rdquo;</span>
                    )}
                  </p>
                </div>
              </div>

              {candidate.bgcPaymentProofDataUrl && (
                <button
                  onClick={() => onViewProof && onViewProof(candidate.bgcPaymentProofDataUrl!, candidate.bgcPaymentProofName || 'BGC Payment Proof')}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-slate-700 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-300 dark:border-emerald-700 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer text-xs"
                >
                  <FileCheck className="h-4 w-4 text-emerald-600" />
                  View Compliance Proof / SS ({candidate.bgcPaymentProofName || 'Receipt'})
                </button>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0" />
                <div>
                  <span className="font-extrabold text-amber-900 dark:text-amber-300">
                    BGC Payment Pending Compliance Clearance (${(candidate.bgcOfferAmount ?? 2500).toLocaleString()})
                  </span>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    Compliance Desk has not yet verified the BGC payment proof. Verification unlocks full scheduled installment settlements.
                  </p>
                </div>
              </div>
              {onOpenMarkPaid && (userRole === 'COMPLIANCE_MANAGER' || userRole === 'ADMIN') && (
                <button
                  onClick={() => onOpenMarkPaid(candidate)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer flex-shrink-0 active:scale-95"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Verify & Clear BGC
                </button>
              )}
            </div>
          )}

          {/* Financial Header Bento Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Payable</span>
              <p className="text-2xl font-black text-slate-900 mt-1">${totalPayable.toLocaleString()}</p>
            </div>
            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Total Paid</span>
              <p className="text-2xl font-black text-emerald-700 mt-1">${totalPaid.toLocaleString()}</p>
            </div>
            <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Outstanding Balance</span>
              <p className="text-2xl font-black text-amber-700 mt-1">${balance.toLocaleString()}</p>
            </div>
          </div>

          {/* PO Intake — fields prefilled by the Marketing Manager (read-only) */}
          {candidate.poRecordId && (
            <div className="p-4 rounded-2xl bg-cyan-50/50 border border-cyan-100 text-xs">
              <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-cyan-100/60">
                <span className="font-extrabold text-cyan-900 tracking-tight text-[11px]">
                  PO Intake — Prefilled by Marketing Manager
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-700">
                  {candidate.poIntakeMarketingManager || 'Marketing'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px]">Employment Type</span>
                  <strong className="text-slate-800">{candidate.poIntakeW2 || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Technology</span>
                  <strong className="text-slate-800">{candidate.poIntakeTechnology || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">University</span>
                  <strong className="text-slate-800">{candidate.poIntakeUniversity || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Date of Enrollment</span>
                  <strong className="text-slate-800">{candidate.poIntakeDateOfEnrollment || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Date of Placement</span>
                  <strong className="text-slate-800">{candidate.poIntakeDateOfPlacement || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Senior Recruiter</span>
                  <strong className="text-slate-800">{candidate.seniorRecruiter || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Placed Resume</span>
                  {poRecord && (poRecord.placedResumePath || poRecord.placedResumeDataUrl) ? (
                    <button
                      type="button"
                      onClick={() =>
                        onViewPoDocument?.(
                          poDocUrl(poRecord.placedResumePath, poRecord.placedResumeDataUrl),
                          `${candidate.candidateName} — Placed Resume (${poRecord.placedResumeName})`
                        )
                      }
                      title="View / download the resume uploaded by Marketing (existing document viewer)"
                      className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold hover:bg-blue-100 cursor-pointer max-w-full"
                    >
                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate max-w-[140px]">{poRecord.placedResumeName || 'View Resume'}</span>
                    </button>
                  ) : (
                    <strong className="text-slate-800 break-all">{candidate.poIntakeResumeName || 'Not uploaded'}</strong>
                  )}
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Offer Letter</span>
                  {poRecord && (poRecord.offerLetterPath || poRecord.offerLetterDataUrl) ? (
                    <button
                      type="button"
                      onClick={() =>
                        onViewPoDocument?.(
                          poDocUrl(poRecord.offerLetterPath, poRecord.offerLetterDataUrl),
                          `${candidate.candidateName} — Offer Letter (${poRecord.offerLetterName})`
                        )
                      }
                      title="View / download the offer letter uploaded by Marketing (existing document viewer)"
                      className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer max-w-full"
                    >
                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate max-w-[140px]">{poRecord.offerLetterName || 'View Offer Letter'}</span>
                    </button>
                  ) : (
                    <strong className="text-slate-800 break-all">{candidate.poIntakeOfferLetterName || 'Not uploaded'}</strong>
                  )}
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Agreement</span>
                  {poRecord && (poRecord.agreementPath || poRecord.agreementDataUrl) ? (
                    <button
                      type="button"
                      onClick={() =>
                        onViewPoDocument?.(
                          poDocUrl(poRecord.agreementPath, poRecord.agreementDataUrl),
                          `${candidate.candidateName} — Agreement (${poRecord.agreementName})`
                        )
                      }
                      title="View / download the agreement uploaded by Marketing (existing document viewer)"
                      className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-bold hover:bg-violet-100 cursor-pointer max-w-full"
                    >
                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate max-w-[140px]">{poRecord.agreementName || 'View Agreement'}</span>
                    </button>
                  ) : (
                    <strong className="text-slate-800 break-all">{candidate.poIntakeAgreementName || 'Not uploaded'}</strong>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* BGC Excel Specifications Strip */}
          <div className="p-4 rounded-2xl bg-blue-50/40 border border-blue-100 text-xs">
            <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-blue-100/60">
              <span className="font-extrabold text-blue-900 tracking-tight flex items-center gap-1.5 text-[11px]">
                📋 BGC & Compliance Verification Specifications
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                PO Type: {candidate.poType || '1 st'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 text-[11px]">
              <div>
                <span className="text-slate-400 block text-[10px]">Team Leader</span>
                <strong className="text-slate-800">{candidate.teamLead || 'Rudra'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Sales Person</span>
                <strong className="text-slate-800">{candidate.salesPerson || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">BGC Done By</span>
                <strong className="text-blue-700">{candidate.bgcDoneBy || 'Imran'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">BGC / Offer Amt</span>
                <strong className="text-slate-800">
                  ${(candidate.bgcOfferAmount ?? 2500).toLocaleString()}
                  {candidate.bgcOfferSplits && candidate.bgcOfferSplits.length > 1 && (
                    <span className="ml-1 text-[9px] text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-full border border-indigo-200">
                      {candidate.bgcOfferSplits.length} splits
                    </span>
                  )}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Offer Pay Date</span>
                <strong className="text-slate-800">{candidate.onOfferPaymentDate || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Total Slot Amt</span>
                <strong className="text-emerald-700">${(candidate.totalSlotAmount ?? totalPayable).toLocaleString()} ({candidate.totalSlotNumber || 4} slots)</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">BGC Company</span>
                <strong className="text-slate-800">{candidate.bgcCompanyName || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">BGC Start Date</span>
                <strong className="text-slate-800">{candidate.bgcStartDate || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">BGC End Date</span>
                <strong className="text-slate-800">{candidate.bgcEndDate || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Email Ref</span>
                <strong className="text-slate-800">{candidate.emailReferenceGiven || 'Yes'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Phone Ref</span>
                <strong className="text-slate-800">{candidate.phoneReferenceGiven || 'Yes'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Status</span>
                <strong className="text-blue-600">{candidate.bgcOfferStatus || 'INITIATED'}</strong>
              </div>
            </div>
          </div>

          {/* Action Controls Bar */}
          <div className="py-1 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              {/* Custom Payment Schedule Window */}
              {candidate.status !== 'CLOSED' && (
                <button
                  onClick={() => onOpenCustomWindow(candidate)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold border border-blue-200 transition-all shadow-sm cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Special Payment Window (Custom Split)
                </button>
              )}

              {/* One-Shot Toggle */}
              {candidate.status !== 'CLOSED' && (
                <button
                  disabled={hasPaidInstallment}
                  onClick={() => onToggleOneShot(candidate)}
                  title={hasPaidInstallment ? 'Cannot switch to one-shot after an installment is paid' : ''}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                    hasPaidInstallment
                      ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  {isOneShot ? 'Revert to Multi-Installments' : 'Switch to One-Shot Payment'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {onOpenBgcDetail && (
                <button
                  onClick={() => onOpenBgcDetail(candidate)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold border border-emerald-200 transition-all shadow-sm cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  BGC Details & Proofs
                </button>
              )}

              {/* Trigger On-Offer Invoice */}
              <button
                onClick={() => onGenerateInvoice(candidate)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold border border-slate-200 transition-all shadow-sm cursor-pointer"
              >
                <Receipt className="h-3.5 w-3.5 text-blue-600" />
                Generate On-Offer Invoice (MCP)
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </button>
            </div>
          </div>

          {/* Installment Table */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 text-[11px] font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Slot</th>
                  <th className="py-3 px-4">Tier / Type</th>
                  <th className="py-3 px-4">Amount ($)</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Paid Date</th>
                  <th className="py-3 px-4">Slot Status</th>
                  <th className="py-3 px-4">Invoice (MCP)</th>
                  <th className="py-3 px-4">Reminders</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {installments.map((inst) => {
                  const isPaid = inst.status === 'PAID';
                  const isOverdue = inst.status === 'OVERDUE';

                  return (
                    <tr key={inst.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900">#{inst.number}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[10px] px-2.5 py-0.5 rounded-md font-bold ${
                            inst.tier === 'UPFRONT'
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : inst.tier === 'REMAINING'
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {inst.tier === 'UPFRONT'
                            ? 'On-Offer Split'
                            : inst.tier === 'REMAINING'
                            ? 'Monthly Split'
                            : 'Standard'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-slate-900 text-sm">${inst.amount.toLocaleString()}</div>
                        {inst.deduction && (
                          <div className="text-[10px] text-amber-700 font-bold flex items-center gap-1 mt-0.5">
                            <span>-${inst.deduction.amount.toLocaleString()}</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] uppercase font-bold">
                              {inst.deduction.type.replace('_', ' ')}
                            </span>
                          </div>
                        )}
                        {inst.netCollectedAmount !== undefined && (
                          <div className="text-[10px] text-emerald-700 font-extrabold mt-0.5">
                            Net: ${inst.netCollectedAmount.toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-800 flex items-center gap-1.5 font-medium">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        {inst.dueDate}
                        {inst.dueDateIsManual && (
                          <span className="text-[9px] text-amber-600 font-bold ml-1">(Manual)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-500 font-medium">{inst.paidDate || '—'}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : isOverdue
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : isOverdue ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {inst.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {inst.invoiceNumber ? (
                          <span className="text-[11px] font-mono text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-bold">
                            {inst.invoiceNumber} ({inst.invoiceStatus})
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Pending</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        {inst.reminderStatus === 'SENT' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            <Mail className="h-2.5 w-2.5" /> Sent
                          </span>
                        ) : (inst.reminderDate || inst.reminderScheduledFor) ? (
                          <span className="text-slate-500">T-3: {inst.reminderDate || inst.reminderScheduledFor}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isPaid && onSendReminder && (
                            <button
                              onClick={() => onSendReminder(candidate, inst)}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-all text-[11px] flex items-center gap-1 shadow-sm cursor-pointer"
                              title="Send payment reminder email with custom payment link via Gmail"
                            >
                              <Mail className="h-3 w-3" />
                              Send Link
                            </button>
                          )}
                          {!isPaid && (
                            <button
                              onClick={() => onMarkPaid(candidate, inst)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all text-[11px] shadow-sm cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                          {userRole === 'ADMIN' && isPaid && onUnmarkPaid && (
                            <button
                              onClick={() => onUnmarkPaid(candidate, inst)}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 transition-all text-[10px] flex items-center gap-1 cursor-pointer"
                              title="Revert payment to pending (Requires reason)"
                            >
                              <Undo2 className="h-3 w-3" />
                              Unmark
                            </button>
                          )}
                          <button
                            onClick={() => onEditInst(candidate, inst)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 transition-all cursor-pointer"
                            title="Edit amount or date (Enforces min 5-character reason)"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* REFERRAL BONUS & PAYMENT DEDUCTION LEDGER */}
          {((candidate.deductions && candidate.deductions.length > 0) || candidate.referralBonusTotal) && (
            <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-200 text-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-purple-200/80">
                <div className="flex items-center gap-2">
                  <Gift className="h-4 w-4 text-purple-700" />
                  <h4 className="font-extrabold text-purple-950 text-xs">Referral Bonus & Deduction Ledger</h4>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold text-[10px] border border-purple-300">
                  Total Referral: ${(candidate.referralBonusTotal || 0).toLocaleString()} • Remaining: ${(candidate.referralBonusRemaining ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="space-y-2">
                {candidate.deductions?.map((ded) => (
                  <div key={ded.id} className="p-3 bg-white rounded-xl border border-purple-200/80 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">${ded.amount.toLocaleString()}</span>
                        <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">
                          {ded.type.replace('_', ' ')}
                        </span>
                        {ded.allocationStatus && (
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            ded.allocationStatus === 'FULLY_ALLOCATED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {ded.allocationStatus.replace('_', ' ')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Salesperson: <strong>{ded.salesPerson}</strong>
                        {ded.refereeNames && ded.refereeNames.length > 0 && (
                          <span> • Referees: <strong>{ded.refereeNames.join(', ')}</strong></span>
                        )}
                        {ded.remarks && <span> • &ldquo;{ded.remarks}&rdquo;</span>}
                      </div>
                    </div>
                    <div className="text-right text-[10px] text-slate-400">
                      <div>Logged by {ded.createdByName}</div>
                      <div>{new Date(ded.createdAt).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer (Sticky / Fixed at Bottom) */}
        <div className="px-7 py-4 border-t border-slate-200 bg-slate-50/90 flex items-center justify-between text-xs text-slate-500 flex-shrink-0">
          <span>
            Candidate ID: <span className="font-mono text-slate-700 font-semibold">{candidate.id}</span>
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold transition-all border border-slate-300 cursor-pointer"
          >
            Close Drawer
          </button>
        </div>
      </div>
    </div>
  );
};
