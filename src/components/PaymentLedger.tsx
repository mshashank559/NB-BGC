'use client';

import React, { useEffect, useState } from 'react';
import {
  CandidateRecord,
  PoPlacementRecord,
  UserRole,
} from '../types';
import {
  Eye,
  CreditCard,
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  Paperclip,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { DeleteCandidateModal } from './DeleteCandidateModal';

/** Joining date used for month/calendar filtering (YYYY-MM-DD or empty). */
const getJoiningDate = (cand: CandidateRecord): string =>
  cand.joiningDateEndClient || cand.joiningDateCompany || '';

/**
 * System Addition Date (YYYY-MM part of createdAt): when the candidate was
 * actually added to the system. Independent of the joining date — a candidate
 * added in December with a January joining date belongs to December's
 * addition-month filter. Editing a record never changes this value.
 */
const getAdditionMonth = (cand: CandidateRecord): string =>
  (cand.createdAt || '').slice(0, 7);

const ADDITION_MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface PaymentLedgerProps {
  candidates: CandidateRecord[];
  userRole: UserRole;
  currentUserId: string;
  onOpenCandidateDetail: (cand: CandidateRecord) => void;
  onOpenNewPoModal: () => void;
  onEditDraft?: (cand: CandidateRecord) => void;
  onDeleteCandidate?: (id: string) => void;
  onCollectPayment?: (cand: CandidateRecord) => void;
  onViewProof?: (url: string, name: string) => void;
  searchQuery: string;
  /** PO intake records — power the Recruiter column + document View links. */
  poRecords?: PoPlacementRecord[];
}

export const PaymentLedger: React.FC<PaymentLedgerProps> = ({
  candidates,
  userRole,
  currentUserId,
  onOpenCandidateDetail,
  onOpenNewPoModal,
  onEditDraft,
  onDeleteCandidate,
  onCollectPayment,
  onViewProof,
  searchQuery,
  poRecords,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'SUBMITTED' | 'CLOSED' | 'OVERDUE'>('ALL');
  // 'ALL' = no month filter (default). Otherwise a 'YYYY-MM' value filters by
  // the System Addition Date (createdAt), month AND year both.
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [candidateToDelete, setCandidateToDelete] = useState<CandidateRecord | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Back to page 1 whenever the visible record set changes (filters, month,
  // date or search), so the user never lands on an empty/out-of-range page.
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, monthFilter, dateFilter, searchQuery, userRole]);

  const scopedCandidates = candidates.filter((cand) => {
    if (userRole === 'ACCOUNT_MANAGER') {
      // Mandatory Gate: Candidate is handed off to Accountant when BGC is CLEARED/PAID or payment installments have started!
      // This includes PO intake mirrors sent by a Marketing Manager — they stay
      // hidden from Accounts until Compliance clears the BGC.
      const isBgcCleared =
        cand.bgcOfferStatus === 'CLEARED' ||
        cand.bgcPaymentStatus === 'PAID' ||
        (cand.paymentPlan?.installments || []).some((i) => i.status === 'PAID');
      return isBgcCleared && (cand.status === 'SUBMITTED' || cand.status === 'CLOSED');
    }
    if (userRole === 'COMPLIANCE_MANAGER') {
      // Compliance Desk sees all candidates in the compliance & onboarding pipeline
      return true;
    }
    return true; // Admin sees all candidates across all stages
  });

  // PO documents (Resume / Agreement / Offer Letter) for a candidate's mirror
  // record. New uploads live in Supabase Storage -> streamed via /api/po-docs
  // (role-checked); legacy records keep their base64 dataUrl.
  const poDocEntries = (cand: CandidateRecord): { label: string; url: string }[] => {
    const rec = poRecords?.find((r) => r.id === cand.poRecordId);
    if (!rec) return [];
    const scope = `scopeUserId=${encodeURIComponent(currentUserId)}`;
    const entries: { label: string; url: string }[] = [];
    const push = (label: string, path?: string | null, dataUrl?: string | null) => {
      if (path) entries.push({ label, url: `/api/po-docs?path=${encodeURIComponent(path)}&${scope}` });
      else if (dataUrl) entries.push({ label, url: dataUrl });
    };
    push('Resume', rec.placedResumePath, rec.placedResumeDataUrl);
    push('Agreement', rec.agreementPath, rec.agreementDataUrl);
    push('Offer Letter', rec.offerLetterPath, rec.offerLetterDataUrl);
    return entries;
  };

  const filteredCandidates = scopedCandidates.filter((cand) => {
    if (statusFilter === 'OVERDUE') {
      const hasOverdue = (cand.paymentPlan?.installments || []).some((i) => i.status === 'OVERDUE');
      if (!hasOverdue) return false;
    } else if (statusFilter !== 'ALL') {
      if (cand.status !== statusFilter) return false;
    }

    // Addition-month filter on the System Addition Date (createdAt) — the
    // month the candidate/record was actually added to the system, independent
    // of the joining date. Both month AND year are considered (YYYY-MM).
    // The calendar filter below keeps using the joining date (unchanged).
    if (dateFilter) {
      if (getJoiningDate(cand) !== dateFilter) return false;
    } else if (monthFilter !== 'ALL') {
      if (getAdditionMonth(cand) !== monthFilter) {
        return false;
      }
    }

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (cand.candidateName || '').toLowerCase().includes(q);
      const matchClient = (cand.endClient || cand.clientEmployerName || '').toLowerCase().includes(q);
      const matchSales = (cand.salesPerson || '').toLowerCase().includes(q);
      const matchRole = (cand.jobRole || '').toLowerCase().includes(q);
      return matchName || matchClient || matchSales || matchRole;
    }

    return true;
  });

  // Newest-first ledger: the most recently created/updated candidate (e.g. a PO
  // mirror the moment a Marketing Manager presses Send) always sits on top and
  // older rows shift down.
  const sortedCandidates = [...filteredCandidates].sort((a, b) => {
    const ts = (c: CandidateRecord) =>
      new Date(c.updatedAt || c.submittedAt || c.createdAt || 0).getTime();
    return ts(b) - ts(a);
  });

  // Pagination: 10 records per page over the sorted, filtered list.
  const PAGE_SIZE = 10;
  const totalPages = Math.max(1, Math.ceil(sortedCandidates.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCandidates = sortedCandidates.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const pageStart = sortedCandidates.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(safePage * PAGE_SIZE, sortedCandidates.length);

  // Addition-month dropdown options: every month that actually has records in
  // the system (by creation date), newest first. Month + year are both shown
  // and both are used when filtering.
  const additionMonthOptions = Array.from(
    new Set(
      scopedCandidates
        .map((cand) => getAdditionMonth(cand))
        .filter(Boolean)
    )
  )
    .sort()
    .reverse();

  return (
    <div className="glass-card rounded-[26px] p-6 ambient-blue">
      {/* Table Header & Filter Capsules */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span>
              {userRole === 'COMPLIANCE_MANAGER'
                ? 'Candidate BGC & Compliance Ledger'
                : 'Candidate Compliance & Payment Ledger'}
            </span>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700">
              {sortedCandidates.length} Records
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            {userRole === 'ACCOUNT_MANAGER'
              ? 'Collection view (Sensitive marketing & income details excluded as per privacy matrix)'
              : userRole === 'COMPLIANCE_MANAGER'
                ? 'Compliance View (Exact 20 BGC Record Fields + Verification Status)'
                : 'Master System Ledger (All roles and lifecycle stages)'}
          </p>
        </div>

        {/* Month + Calendar Filters (Joining Date, all roles) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <CalendarDays className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by system addition month"
              title="Filters by the month the record was added to the system (not the joining date)"
              className="pl-8 pr-7 py-1.5 rounded-full text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer appearance-none"
            >
              <option value="ALL">All Months</option>
              {additionMonthOptions.map((ym) => {
                const [year, month] = ym.split('-');
                const label = `${ADDITION_MONTH_LABELS[Number(month) - 1] || month} ${year}`;
                return (
                  <option key={ym} value={ym}>{label}</option>
                );
              })}
            </select>
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by joining date"
            title="Filters by the candidate's joining date (unchanged)"
            className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
          />
          {(dateFilter || monthFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => { setDateFilter(''); setMonthFilter('ALL'); }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <X className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 glass-pill p-1 rounded-full text-xs">
          {(['ALL', 'SUBMITTED', 'DRAFT', 'CLOSED', 'OVERDUE'] as const).map((filter) => {
            if (userRole === 'ACCOUNT_MANAGER' && filter === 'DRAFT') return null;
            if (userRole === 'COMPLIANCE_MANAGER' && filter === 'OVERDUE') return null;

            return (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${statusFilter === filter
                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
                  }`}
              >
                {filter === 'OVERDUE' ? '⚠️ Overdue' : filter}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto shadow-2xs">
        <table className="w-full text-left text-xs whitespace-nowrap min-w-full">
          {userRole === 'COMPLIANCE_MANAGER' ? (
            /* COMPLIANCE VIEW TABLE HEAD: Exact 20 BGC Form Fields from Excel Sheet */
            <thead className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-300 text-[11px] font-bold border-b border-slate-200/80 dark:border-slate-800 uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 sticky left-0 z-20 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md shadow-[4px_0_10px_rgba(0,0,0,0.06)]">
                  Candidate Name
                </th>
                <th className="py-3 px-3.5">Team Leader</th>
                <th className="py-3 px-3.5">PO Type</th>
                <th className="py-3 px-3.5">Sales Person</th>
                <th className="py-3 px-3.5">Recruiter</th>
                <th className="py-3 px-3.5">Email</th>
                <th className="py-3 px-3.5">Mobile</th>
                <th className="py-3 px-3.5">Joining Date</th>
                <th className="py-3 px-3.5">Upfront amount</th>
                <th className="py-3 px-3.5">BGC/OFFER Amount</th>
                <th className="py-3 px-3.5">On offer payment date</th>
                <th className="py-3 px-3.5">Total Slot Amount</th>
                <th className="py-3 px-3.5">Total Slot number</th>
                <th className="py-3 px-3.5">BGC Done By</th>
                <th className="py-3 px-3.5">Client/employer name</th>
                <th className="py-3 px-3.5">BGC company name</th>
                <th className="py-3 px-3.5">BGC start date</th>
                <th className="py-3 px-3.5">Email refrence given</th>
                <th className="py-3 px-3.5">Phone refrence</th>
                <th className="py-3 px-3.5">BGC End date</th>
                <th className="py-3 px-3.5">BGC status</th>
                <th className="py-3 px-3.5">Documents</th>
                <th className="py-3 px-4 text-right sticky right-0 z-20 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md shadow-[-4px_0_10px_rgba(0,0,0,0.06)]">
                  Action
                </th>
              </tr>
            </thead>
          ) : userRole === 'ACCOUNT_MANAGER' ? (
            /* ACCOUNTANT VIEW TABLE HEAD: BGC Fields, BGC Clearance & Slots */
            <thead className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-300 text-[11px] font-bold border-b border-slate-200/80 dark:border-slate-800 uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-3.5">Team Leader</th>
                <th className="py-3 px-3.5">PO Type</th>
                <th className="py-3 px-3.5">Sales Person</th>
                <th className="py-3 px-3.5">Recruiter</th>
                <th className="py-3 px-3.5">Client / Employer</th>
                <th className="py-3 px-3.5">Joining Date</th>
                <th className="py-3 px-3.5">BGC / Offer Amt</th>
                <th className="py-3 px-3.5">BGC Clearance</th>
                <th className="py-3 px-3.5">Payment Structure</th>
                <th className="py-3 px-3.5">Installments (Slots)</th>
                <th className="py-3 px-3.5">Status</th>
                <th className="py-3 px-3.5">Documents</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
          ) : (
            /* ADMIN VIEW TABLE HEAD: COMBINED COMPLIANCE + ACCOUNTANT SUPERPOWER VIEW */
            <thead className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-300 text-[11px] font-bold border-b border-slate-200/80 dark:border-slate-800 uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-3.5">Team Leader</th>
                <th className="py-3 px-3.5">PO Type</th>
                <th className="py-3 px-3.5">Sales Person</th>
                <th className="py-3 px-3.5">Recruiter</th>
                <th className="py-3 px-3.5">Client / Employer</th>
                <th className="py-3 px-3.5">Joining Date</th>
                <th className="py-3 px-3.5">Upfront Amt</th>
                <th className="py-3 px-3.5">BGC / Offer Amt</th>
                <th className="py-3 px-3.5">BGC Clearance</th>
                <th className="py-3 px-3.5">Payment Structure</th>
                <th className="py-3 px-3.5">Installments (Slots)</th>
                <th className="py-3 px-3.5">Status</th>
                <th className="py-3 px-3.5">Documents</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
          )}

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedCandidates.length === 0 ? (
              <tr>
                <td colSpan={userRole === 'COMPLIANCE_MANAGER' ? 23 : 14} className="py-12 text-center text-slate-400 font-medium">
                  No candidate records found in your current scope.
                </td>
              </tr>
            ) : (
              paginatedCandidates.map((cand) => {
                const installments = cand.paymentPlan?.installments || [];
                const docEntries = poDocEntries(cand);

                if (userRole === 'COMPLIANCE_MANAGER') {
                  /* COMPLIANCE VIEW ROW: EXACT 20 BGC FORM FIELDS */
                  return (
                    <tr key={cand.id} className="hover:bg-blue-50/40 dark:hover:bg-blue-900/20 transition-colors group">
                      {/* 1. Candidate Name (Sticky Left) */}
                      <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors sticky left-0 z-10 bg-white/95 dark:bg-slate-900/95 shadow-[4px_0_10px_rgba(0,0,0,0.06)]">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold">{cand.candidateName}</span>
                          {cand.status === 'DRAFT' && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-md font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                              Draft
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Team Leader */}
                      <td className="py-3.5 px-3.5">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${(cand.teamLead === 'Rudra')
                          ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                          }`}>
                          {cand.teamLead || 'Rudra'}
                        </span>
                      </td>

                      {/* 3. PO Type */}
                      <td className="py-3.5 px-3.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold border border-slate-200 dark:border-slate-700">
                          {cand.poType || '1 st'}
                        </span>
                      </td>

                      {/* 4. Sales Person */}
                      <td className="py-3.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {cand.salesPerson || '—'}
                      </td>

                      {/* Recruiter (separate from Sales Person) */}
                      <td className="py-3.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {cand.recruiter || '—'}
                      </td>

                      {/* 5. Email */}
                      <td className="py-3.5 px-3.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {cand.personalEmail || '—'}
                      </td>

                      {/* 6. Mobile */}
                      <td className="py-3.5 px-3.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {cand.personalPhone || '—'}
                      </td>

                      {/* 7. Joining Date */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-800 dark:text-slate-200">
                        {cand.joiningDateEndClient || '—'}
                      </td>

                      {/* 8. Upfront amount */}
                      <td className="py-3.5 px-3.5 font-extrabold text-blue-700 dark:text-cyan-400 font-tabular">
                        ${(cand.upfrontAmount ?? 2000).toLocaleString()}
                      </td>

                      {/* 9. BGC/OFFER Amount */}
                      <td className="py-3.5 px-3.5 font-bold text-slate-900 dark:text-slate-100 font-tabular">
                        ${(cand.bgcOfferAmount ?? 2500).toLocaleString()}
                        {cand.bgcOfferSplits && cand.bgcOfferSplits.length > 1 && (
                          <span className="block text-[9px] text-indigo-600 dark:text-indigo-400 font-semibold font-sans">
                            ({cand.bgcOfferSplits.length} splits)
                          </span>
                        )}
                      </td>

                      {/* 10. On offer payment date */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-700 dark:text-slate-300">
                        {cand.onOfferPaymentDate || '—'}
                      </td>

                      {/* 11. Total Slot Amount */}
                      <td className="py-3.5 px-3.5 font-extrabold text-emerald-700 dark:text-emerald-400 font-tabular">
                        ${(cand.totalSlotAmount ?? (cand.paymentPlan?.totalPayable ?? 0)).toLocaleString()}
                      </td>

                      {/* 12. Total Slot number */}
                      <td className="py-3.5 px-3.5 text-center font-bold text-slate-800 dark:text-slate-200">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-cyan-400 border border-blue-200 dark:border-blue-800 font-bold">
                          {cand.totalSlotNumber ?? (cand.paymentPlan?.installments?.length ?? (cand.numberOfInstallments || 0))}
                        </span>
                      </td>

                      {/* 13. BGC Done By */}
                      <td className="py-3.5 px-3.5">
                        {cand.bgcDoneBy ? (
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${(cand.bgcDoneBy === 'Imran')
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                            }`}>
                            {cand.bgcDoneBy}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-medium">—</span>
                        )}
                      </td>

                      {/* 14. Client/employer name */}
                      <td className="py-3.5 px-3.5 font-semibold text-slate-900 dark:text-white">
                        {(cand.clientEmployerName && cand.clientEmployerName !== 'Client US' && cand.clientEmployerName !== 'NetBounce Client')
                          ? cand.clientEmployerName
                          : (cand.endClient && cand.endClient !== 'Client US' && cand.endClient !== 'NetBounce Client' ? cand.endClient : '—')}
                      </td>

                      {/* 15. BGC company name */}
                      <td className="py-3.5 px-3.5 text-slate-700 dark:text-slate-300">
                        {cand.bgcCompanyName && cand.bgcCompanyName !== 'NetBounce Corp' && cand.bgcCompanyName !== 'NetBounce Verification Corp'
                          ? cand.bgcCompanyName
                          : '—'}
                      </td>

                      {/* 16. BGC start date */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-700 dark:text-slate-300">
                        {cand.bgcStartDate || '—'}
                      </td>

                      {/* 17. Email refrence given */}
                      <td className="py-3.5 px-3.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${cand.emailReferenceGiven === 'No'
                          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                          }`}>
                          {cand.emailReferenceGiven || 'Yes'}
                        </span>
                      </td>

                      {/* 18. Phone refrence */}
                      <td className="py-3.5 px-3.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${cand.phoneReferenceGiven === 'No'
                          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                          }`}>
                          {cand.phoneReferenceGiven || 'Yes'}
                        </span>
                      </td>

                      {/* 19. BGC End date */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-700 dark:text-slate-300">
                        {cand.bgcEndDate || '—'}
                      </td>

                      {/* 20. BGC status */}
                      <td className="py-3.5 px-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${cand.bgcOfferStatus === 'CLEARED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                            : cand.bgcOfferStatus === 'IN_PROGRESS'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-cyan-400 dark:border-blue-800'
                              : cand.bgcOfferStatus === 'FLAGGED'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800'
                                : 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                            }`}>
                            {cand.bgcOfferStatus || 'INITIATED'}
                          </span>

                          {/* Attachment Badge / Link */}
                          {cand.bgcPaymentProofDataUrl ? (
                            <button
                              type="button"
                              onClick={() => onViewProof && onViewProof(cand.bgcPaymentProofDataUrl!, cand.bgcPaymentProofName || 'BGC Verification Proof')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-cyan-300 border border-blue-200 dark:border-blue-800 transition-all cursor-pointer shadow-2xs"
                              title="View Uploaded Attachment / Verification Document"
                            >
                              <Paperclip className="w-3 h-3 text-blue-600 dark:text-cyan-400" />
                              <span className="truncate max-w-[90px]">{cand.bgcPaymentProofName || 'Attached Proof'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onCollectPayment ? onCollectPayment(cand) : onOpenCandidateDetail(cand)}
                              className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-blue-600 dark:hover:text-cyan-400 font-medium transition-colors cursor-pointer"
                              title="Upload Proof & Clear BGC"
                            >
                              <Paperclip className="w-2.5 h-2.5" />
                              Attach Proof
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Documents (MM-uploaded PO documents) */}
                      <td className="py-3.5 px-3.5">
                        {docEntries.length === 0 ? (
                          <span className="text-slate-400 dark:text-slate-500 font-medium">No documents uploaded</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            {docEntries.map((d) => (
                              <button
                                key={d.label}
                                type="button"
                                onClick={() => onViewProof && onViewProof(d.url, `${cand.candidateName} — ${d.label}`)}
                                className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 dark:text-cyan-400 dark:hover:text-cyan-300 font-bold underline cursor-pointer"
                              >
                                <Paperclip className="w-2.5 h-2.5" />
                                {d.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* 21. Action (Sticky Right) */}
                      <td className="py-3.5 px-4 text-right sticky right-0 z-10 bg-white/95 dark:bg-slate-900/95 shadow-[-4px_0_10px_rgba(0,0,0,0.06)]">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View */}
                          <button
                            onClick={() => onOpenCandidateDetail(cand)}
                            title="View Details"
                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-cyan-400 border border-blue-200/80 dark:border-blue-800 transition-all cursor-pointer shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit */}
                          <button
                            onClick={() => (onEditDraft ? onEditDraft(cand) : onOpenNewPoModal())}
                            title="Edit Record"
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-2xs"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Collect */}
                          <button
                            onClick={() => (onCollectPayment ? onCollectPayment(cand) : onOpenCandidateDetail(cand))}
                            title={cand.bgcPaymentStatus === 'PAID' ? "BGC Payment Already Cleared & Verified" : "Collect / Mark BGC Payment"}
                            className={`px-2.5 py-1.5 rounded-lg text-white font-bold text-[10px] shadow-xs transition-all flex items-center gap-1 cursor-pointer active:scale-95 ${cand.bgcPaymentStatus === 'PAID'
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-blue-600 hover:bg-blue-700'
                              }`}
                          >
                            {cand.bgcPaymentStatus === 'PAID' ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                Cleared
                              </>
                            ) : (
                              <>
                                <CreditCard className="w-3 h-3" />
                                Collect
                              </>
                            )}
                          </button>

                          {/* Delete */}
                          {onDeleteCandidate && (
                            <button
                              onClick={() => setCandidateToDelete(cand)}
                              title="Delete Record"
                              className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800 transition-all cursor-pointer shadow-2xs"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (userRole === 'ACCOUNT_MANAGER') {
                  /* ACCOUNTANT VIEW ROW: BGC Fields, Clearance Status & Custom Slots */
                  return (
                    <tr key={cand.id} className="hover:bg-blue-50/40 dark:hover:bg-blue-900/20 transition-colors group">
                      {/* 1. Candidate Name */}
                      <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">
                        {cand.candidateName}
                      </td>

                      {/* 2. Team Leader */}
                      <td className="py-3.5 px-3.5">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${cand.teamLead === 'Rudra'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400'
                          }`}>
                          {cand.teamLead || 'Rudra'}
                        </span>
                      </td>

                      {/* 3. PO Type */}
                      <td className="py-3.5 px-3.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold border border-slate-200 dark:border-slate-700">
                          {cand.poType || '1 st'}
                        </span>
                      </td>

                      {/* 4. Sales Person */}
                      <td className="py-3.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {cand.salesPerson || '—'}
                      </td>

                      {/* Recruiter (separate from Sales Person) */}
                      <td className="py-3.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {cand.recruiter || '—'}
                      </td>

                      {/* 5. Client / Employer */}
                      <td className="py-3.5 px-3.5 font-semibold text-slate-900 dark:text-white">
                        {(cand.clientEmployerName && cand.clientEmployerName !== 'Client US' && cand.clientEmployerName !== 'NetBounce Client')
                          ? cand.clientEmployerName
                          : (cand.endClient && cand.endClient !== 'Client US' && cand.endClient !== 'NetBounce Client' ? cand.endClient : '—')}
                      </td>

                      {/* 6. Joining Date */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-800 dark:text-slate-200">
                        {cand.joiningDateEndClient}
                      </td>

                      {/* 7. BGC / Offer Amount */}
                      <td className="py-3.5 px-3.5 font-bold text-slate-900 dark:text-slate-100 font-tabular">
                        ${(cand.bgcOfferAmount ?? 2500).toLocaleString()}
                      </td>

                      {/* 8. BGC Clearance */}
                      <td className="py-3.5 px-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${cand.bgcPaymentStatus === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                            : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'
                            }`}>
                            {cand.bgcPaymentStatus === 'PAID' ? '✅ Cleared' : '⏳ Pending'}
                          </span>

                          {cand.bgcPaymentProofDataUrl ? (
                            <button
                              type="button"
                              onClick={() => onViewProof && onViewProof(cand.bgcPaymentProofDataUrl!, cand.bgcPaymentProofName || 'BGC Payment Proof')}
                              className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 dark:text-cyan-400 dark:hover:text-cyan-300 font-bold underline cursor-pointer"
                              title="View Compliance Verification Document / Proof"
                            >
                              <Paperclip className="w-2.5 h-2.5" />
                              <span className="truncate max-w-[85px]">{cand.bgcPaymentProofName || 'View Proof'}</span>
                            </button>
                          ) : (
                            <span className="text-[9px] text-slate-400 italic">No attachment</span>
                          )}
                        </div>
                      </td>

                      {/* 9. Payment Structure (One-Shot vs Custom Slots) */}
                      <td className="py-3.5 px-3.5">
                        {cand.isOneShotPayment || cand.paymentPlan?.isOneShot ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-cyan-400 border border-blue-200 dark:border-blue-800">
                            ⚡ One-Shot
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold border border-slate-200 dark:border-slate-700">
                            {cand.totalSlotNumber || installments.length || 4} Slots
                          </span>
                        )}
                      </td>

                      {/* 10. Installment Slots Schedule Chips */}
                      <td className="py-3.5 px-3.5">
                        {cand.isOneShotPayment || cand.paymentPlan?.isOneShot ? (
                          <span className="text-[11px] font-mono text-blue-700 dark:text-cyan-400 font-bold">
                            ${(cand.paymentPlan?.totalPayable ?? (cand.totalSlotAmount ?? 0)).toLocaleString()} (Full)
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {installments.map((inst) => (
                              <span
                                key={inst.id}
                                title={`Slot #${inst.number}: $${inst.amount} - ${inst.status} (Due: ${inst.dueDate})`}
                                className={`h-5 w-5 rounded-md flex items-center justify-center text-[9px] font-black cursor-pointer transition-transform hover:scale-125 ${inst.status === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : inst.status === 'OVERDUE'
                                    ? 'bg-rose-100 text-rose-800 border border-rose-300 animate-pulse'
                                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                                  }`}
                              >
                                {inst.number}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* 11. Status */}
                      <td className="py-3.5 px-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${cand.status === 'CLOSED'
                          ? 'bg-purple-50 text-purple-700 border border-purple-200'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                          {cand.status}
                        </span>
                      </td>

                      {/* Documents (MM-uploaded PO documents) */}
                      <td className="py-3.5 px-3.5">
                        {docEntries.length === 0 ? (
                          <span className="text-slate-400 dark:text-slate-500 font-medium">No documents uploaded</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            {docEntries.map((d) => (
                              <button
                                key={d.label}
                                type="button"
                                onClick={() => onViewProof && onViewProof(d.url, `${cand.candidateName} — ${d.label}`)}
                                className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 dark:text-cyan-400 dark:hover:text-cyan-300 font-bold underline cursor-pointer"
                              >
                                <Paperclip className="w-2.5 h-2.5" />
                                {d.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* 12. Action */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onOpenCandidateDetail(cand)}
                            title="View Details"
                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-cyan-400 border border-blue-200/80 dark:border-blue-800 transition-all cursor-pointer shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => (onCollectPayment ? onCollectPayment(cand) : onOpenCandidateDetail(cand))}
                            title="Collect / Mark Payment"
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] shadow-xs transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <CreditCard className="w-3 h-3" />
                            Collect
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                /* COMBINED ROW FOR ADMIN (COMPLIANCE + ACCOUNTANT VIEW) */
                return (
                  <tr key={cand.id} className="hover:bg-blue-50/40 dark:hover:bg-blue-900/20 transition-colors group">
                    {/* Candidate Name */}
                    <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">
                      <div>{cand.candidateName}</div>
                      <div className="text-[10px] text-slate-400 font-normal">{cand.personalEmail}</div>
                    </td>

                    {/* Team Leader */}
                    <td className="py-3.5 px-3.5 font-semibold text-slate-800 dark:text-slate-200">
                      {cand.teamLead || 'Rudra'}
                    </td>

                    {/* PO Type */}
                    <td className="py-3.5 px-3.5">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-cyan-400 font-bold text-[10px] border border-blue-200 dark:border-blue-800">
                        {cand.poType || '1 st'}
                      </span>
                    </td>

                    {/* Sales Person */}
                    <td className="py-3.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                      {cand.salesPerson || '—'}
                    </td>

                    {/* Recruiter (separate from Sales Person) */}
                    <td className="py-3.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                      {cand.recruiter || '—'}
                    </td>

                    {/* Client / Employer */}
                    <td className="py-3.5 px-3.5">
                      <div className="font-bold text-slate-900 dark:text-white text-xs">
                        {(cand.clientEmployerName && cand.clientEmployerName !== 'Client US' && cand.clientEmployerName !== 'NetBounce Client')
                          ? cand.clientEmployerName
                          : (cand.endClient && cand.endClient !== 'Client US' && cand.endClient !== 'NetBounce Client' ? cand.endClient : '—')}
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium">{cand.jobRole}</div>
                    </td>

                    {/* Joining Date */}
                    <td className="py-3.5 px-3.5 font-mono text-slate-800 dark:text-slate-200 font-medium text-[11px]">
                      {cand.joiningDateEndClient || '—'}
                    </td>

                    {/* Upfront Amount */}
                    <td className="py-3.5 px-3.5 font-extrabold text-blue-700 dark:text-cyan-400 font-tabular text-xs">
                      ${cand.upfrontAmount.toLocaleString()}
                    </td>

                    {/* BGC / Offer Amount */}
                    <td className="py-3.5 px-3.5 font-extrabold text-slate-900 dark:text-white font-tabular text-xs">
                      ${(cand.bgcOfferAmount ?? 2500).toLocaleString()}
                    </td>

                    {/* BGC Clearance Status */}
                    <td className="py-3.5 px-3.5">
                      <div className="flex flex-col gap-1 items-start">
                        {cand.bgcPaymentStatus === 'PAID' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Cleared
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Pending
                          </span>
                        )}

                        {cand.bgcPaymentProofDataUrl && (
                          <button
                            type="button"
                            onClick={() => onViewProof && onViewProof(cand.bgcPaymentProofDataUrl!, cand.bgcPaymentProofName || 'BGC Payment Proof')}
                            className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 dark:text-cyan-400 font-bold underline cursor-pointer"
                            title="View Attached Proof Document"
                          >
                            <Paperclip className="w-2.5 h-2.5" />
                            <span className="truncate max-w-[85px]">{cand.bgcPaymentProofName || 'Proof'}</span>
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Payment Structure */}
                    <td className="py-3.5 px-3.5">
                      {cand.isOneShotPayment ? (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-extrabold text-[10px] border border-amber-200">
                          ⚡ One-Shot
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 font-extrabold text-[10px] border border-purple-200">
                          {installments.length || cand.totalSlotNumber || 4} Slots
                        </span>
                      )}
                    </td>

                    {/* Installment Schedule Chips */}
                    <td className="py-3.5 px-3.5">
                      {cand.status === 'DRAFT' ? (
                        <span className="text-[10px] text-slate-400 italic">No schedule (Draft)</span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          {installments.map((inst) => (
                            <span
                              key={inst.id}
                              title={`Slot #${inst.number}: $${inst.amount} - ${inst.status} (Due: ${inst.dueDate})`}
                              className={`h-5 w-5 rounded-md flex items-center justify-center text-[9px] font-black cursor-pointer transition-transform hover:scale-125 ${inst.status === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : inst.status === 'OVERDUE'
                                  ? 'bg-rose-100 text-rose-800 border border-rose-300 animate-pulse'
                                  : 'bg-amber-100 text-amber-800 border border-amber-300'
                                }`}
                            >
                              {inst.number}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Lifecycle Status */}
                    <td className="py-3.5 px-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${cand.status === 'CLOSED'
                          ? 'bg-purple-50 text-purple-700 border border-purple-200'
                          : cand.status === 'SUBMITTED'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                      >
                        {cand.status}
                      </span>
                    </td>

                    {/* Documents (MM-uploaded PO documents) */}
                    <td className="py-3.5 px-3.5">
                      {docEntries.length === 0 ? (
                        <span className="text-slate-400 dark:text-slate-500 font-medium">No documents uploaded</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          {docEntries.map((d) => (
                            <button
                              key={d.label}
                              type="button"
                              onClick={() => onViewProof && onViewProof(d.url, `${cand.candidateName} — ${d.label}`)}
                              className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 dark:text-cyan-400 dark:hover:text-cyan-300 font-bold underline cursor-pointer"
                            >
                              <Paperclip className="w-2.5 h-2.5" />
                              {d.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* 1. View Button */}
                        <button
                          onClick={() => onOpenCandidateDetail(cand)}
                          title="View Details"
                          className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-cyan-400 border border-blue-200/80 dark:border-blue-800 transition-all cursor-pointer shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* 2. Edit Button */}
                        <button
                          onClick={() => (onEditDraft ? onEditDraft(cand) : onOpenNewPoModal())}
                          title="Edit Record"
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-2xs"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {/* 3. Collect Button */}
                        <button
                          onClick={() => (onCollectPayment ? onCollectPayment(cand) : onOpenCandidateDetail(cand))}
                          title="Collect / Mark Payment"
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] shadow-xs transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <CreditCard className="w-3 h-3" />
                          Collect
                        </button>

                        {/* 4. Delete Button */}
                        {onDeleteCandidate && (
                          <button
                            onClick={() => setCandidateToDelete(cand)}
                            title="Delete Record"
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800 transition-all cursor-pointer shadow-2xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls — 10 records per page */}
      {sortedCandidates.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 px-1">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Showing <span className="text-slate-800 dark:text-slate-200">{pageStart}–{pageEnd}</span> of{' '}
            <span className="text-slate-800 dark:text-slate-200">{sortedCandidates.length}</span> records
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
              disabled={safePage === 1}
              aria-label="Previous page"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                aria-label={`Page ${page}`}
                aria-current={page === safePage ? 'page' : undefined}
                className={`min-w-[28px] px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${page === safePage
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
              >
                {page}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage === totalPages}
              aria-label="Next page"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Modern High-End Delete Confirmation Modal */}
      <DeleteCandidateModal
        isOpen={candidateToDelete !== null}
        candidate={candidateToDelete}
        onClose={() => setCandidateToDelete(null)}
        onConfirmDelete={(id) => {
          if (onDeleteCandidate) {
            onDeleteCandidate(id);
          }
        }}
      />
    </div>
  );
};
