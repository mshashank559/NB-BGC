'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Inbox,
  Layers,
  Users,
  UserCheck,
  Plus,
  Pencil,
  History,
  FileText,
  X,
  Filter,
  Send,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { PoPlacementRecord, User } from '../../types';
import {
  computePoKpis,
  filterPoRecords,
  distinctTeamLeads,
  matchesMultiSelect,
} from '../../lib/poData';
import { PoFormModal } from './PoFormModal';
import { PoDeleteModal } from './PoDeleteModal';
import { PoSendModal } from './PoSendModal';

interface MarketingManagerHubProps {
  currentUser: User;
  poRecords: PoPlacementRecord[]; // Already scoped server-side + client-side to this MM
  onCreateRecord: (
    draft: PoPlacementRecord,
    changedFieldKeys: string[],
    fileReplacements: Array<{ docType: 'placed_resume' | 'offer_letter' | 'agreement'; fileName: string }>
  ) => void;
  onUpdateRecord: (
    draft: PoPlacementRecord,
    changedFieldKeys: string[],
    fileReplacements: Array<{ docType: 'placed_resume' | 'offer_letter' | 'agreement'; fileName: string }>
  ) => void;
  onDeleteRecord: (recordId: string) => void;
  onSendToAccounts: (recordId: string) => void;
  /** Read-only oversight mode (Admin): hides create/edit/delete/send actions. */
  readOnly?: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const kpiCardCls =
  'bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-[0_10px_35px_rgba(17,27,69,0.06)]';

export const MarketingManagerHub: React.FC<MarketingManagerHubProps> = ({
  currentUser,
  poRecords,
  onCreateRecord,
  onUpdateRecord,
  onDeleteRecord,
  onSendToAccounts,
  readOnly = false,
}) => {
  const [teamLeadFilter, setTeamLeadFilter] = useState<string>('ALL');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PoPlacementRecord | null>(null);
  const [detailRecord, setDetailRecord] = useState<PoPlacementRecord | null>(null);
  const [search, setSearch] = useState('');
  const [w2Filter, setW2Filter] = useState<string[]>([]);
  const [techFilter, setTechFilter] = useState<string[]>([]);
  const [seniorFilter, setSeniorFilter] = useState<string[]>([]);
  const [recruiterFilter, setRecruiterFilter] = useState<string[]>([]);
  const [joiningStatusFilter, setJoiningStatusFilter] = useState<'ALL' | 'JOINED' | 'PENDING'>('ALL');
  const [showFilters, setShowFilters] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PoPlacementRecord | null>(null);
  const [sendTarget, setSendTarget] = useState<PoPlacementRecord | null>(null);
  // Admin oversight (readOnly): filter records by System Addition Date (createdAt).
  const [monthFilter, setMonthFilter] = useState<string>('ALL'); // 'ALL' | '01'..'12'
  const [yearFilter, setYearFilter] = useState<string>('ALL'); // 'ALL' | 'YYYY'

  const teamLeads = useMemo(() => distinctTeamLeads(poRecords), [poRecords]);

  const yearOptions = useMemo(
    () =>
      Array.from(
        new Set(poRecords.map((r) => (r.createdAt || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))
      )
        .sort()
        .reverse(),
    [poRecords]
  );

  const scoped = useMemo(
    () =>
      filterPoRecords(poRecords, { teamLead: teamLeadFilter }).filter((r) => {
        const created = r.createdAt || '';
        if (monthFilter !== 'ALL' && created.slice(5, 7) !== monthFilter) return false;
        if (yearFilter !== 'ALL' && created.slice(0, 4) !== yearFilter) return false;
        return true;
      }),
    [poRecords, teamLeadFilter, monthFilter, yearFilter]
  );

  const kpis = useMemo(() => computePoKpis(scoped), [scoped]);

  const techOptions = useMemo(
    () => Array.from(new Set(poRecords.map((r) => r.technology.trim()).filter(Boolean))).sort(),
    [poRecords]
  );
  const seniorOptions = useMemo(
    () => Array.from(new Set(poRecords.map((r) => r.seniorRecruiterName.trim()).filter(Boolean))).sort(),
    [poRecords]
  );
  const recruiterOptions = useMemo(
    () => Array.from(new Set(poRecords.map((r) => r.recruiterName.trim()).filter(Boolean))).sort(),
    [poRecords]
  );

  const toggleValue = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped
      .filter((r) => matchesMultiSelect(w2Filter, r.w2Name))
      .filter((r) => matchesMultiSelect(techFilter, r.technology))
      .filter((r) => matchesMultiSelect(seniorFilter, r.seniorRecruiterName))
      .filter((r) => matchesMultiSelect(recruiterFilter, r.recruiterName))
      .filter((r) => {
        if (joiningStatusFilter === 'JOINED') return !!r.dateOfJoining;
        if (joiningStatusFilter === 'PENDING') return !r.dateOfJoining;
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return [
          r.candidateName,
          r.recruiterName,
          r.seniorRecruiterName,
          r.teamLeadName,
          r.technology,
          r.rolePlaced,
          r.university,
          r.personalEmail,
          r.contactNumber,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => (b.dateOfPlacement || '').localeCompare(a.dateOfPlacement || ''));
  }, [scoped, search, w2Filter, techFilter, seniorFilter, recruiterFilter, joiningStatusFilter]);

  const openCreate = () => {
    setEditingRecord(null);
    setIsFormOpen(true);
  };

  const openEdit = (record: PoPlacementRecord) => {
    setEditingRecord(record);
    setIsFormOpen(true);
  };

  const handleSend = (record: PoPlacementRecord) => {
    if (record.submittedToAccountsAt) return;
    setSendTarget(record);
  };

  const handleSave = (
    draft: PoPlacementRecord,
    changedFieldKeys: string[],
    fileReplacements: Array<{ docType: 'placed_resume' | 'offer_letter' | 'agreement'; fileName: string }>
  ) => {
    if (editingRecord) {
      onUpdateRecord(draft, changedFieldKeys, fileReplacements);
    } else {
      onCreateRecord(draft, changedFieldKeys, fileReplacements);
    }
  };

  const isFilterActive =
    w2Filter.length > 0 ||
    techFilter.length > 0 ||
    seniorFilter.length > 0 ||
    recruiterFilter.length > 0 ||
    joiningStatusFilter !== 'ALL' ||
    search.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* TL Selector + New PO */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Team Scope:</span>
          <select
            value={teamLeadFilter}
            onChange={(e) => setTeamLeadFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Team ({currentUser.name})</option>
            {teamLeads.map((tl) => (
              <option key={tl} value={tl}>{tl}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isFilterActive
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white/90 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            Filters {isFilterActive ? '(On)' : ''}
          </button>
          {readOnly && (
            <div className="flex items-center gap-2">
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                title="Filter by System Addition Month (record createdAt)"
                className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Months</option>
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
                ))}
              </select>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                title="Filter by System Addition Year (record createdAt)"
                className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Years</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              {(monthFilter !== 'ALL' || yearFilter !== 'ALL') && (
                <button
                  onClick={() => {
                    setMonthFilter('ALL');
                    setYearFilter('ALL');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          )}
          {!readOnly && (
            <button
              onClick={openCreate}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New PO Record
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            icon: <Inbox className="w-4 h-4 text-blue-600" />,
            label: 'POs Received This Month',
            value: kpis.posThisMonth,
            sub: 'Current calendar month',
          },
          {
            icon: <Layers className="w-4 h-4 text-purple-600" />,
            label: 'Total POs (All-Time)',
            value: kpis.totalPos,
            sub: 'Cumulative history',
          },
          {
            icon: <UserCheck className="w-4 h-4 text-emerald-600" />,
            label: 'Senior Recruiters',
            value: kpis.seniorRecruiterCount,
            sub: 'Active under scope',
          },
          {
            icon: <Users className="w-4 h-4 text-amber-600" />,
            label: 'Recruiters',
            value: kpis.recruiterCount,
            sub: 'Active under scope',
          },
        ].map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, type: 'spring', stiffness: 260, damping: 24 }}
            className={kpiCardCls}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {card.label}
              </span>
              {card.icon}
            </div>
            <p className="text-3xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">{card.value}</p>
            <p className="text-[10px] text-slate-400 font-semibold mt-1">{card.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="bg-white/85 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200">Universal Filters</span>
            <button
              onClick={() => {
                setW2Filter([]);
                setTechFilter([]);
                setSeniorFilter([]);
                setRecruiterFilter([]);
                setJoiningStatusFilter('ALL');
                setSearch('');
              }}
              className="text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              Clear all
            </button>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate, recruiter, tech, university, email, phone..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'W2 Status', options: ['W2-Internal', 'W2-Vendor', 'C2C', '1099'], value: w2Filter, set: setW2Filter },
              { label: 'Technology', options: techOptions, value: techFilter, set: setTechFilter },
              { label: 'Senior Recruiter', options: seniorOptions, value: seniorFilter, set: setSeniorFilter },
              { label: 'Recruiter', options: recruiterOptions, value: recruiterFilter, set: setRecruiterFilter },
            ].map((f) => (
              <div key={f.label}>
                <span className="block text-[10px] font-black uppercase text-slate-500 mb-1.5">{f.label}</span>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {f.options.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => f.set(toggleValue(f.value, opt))}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                        f.value.includes(opt)
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <span className="block text-[10px] font-black uppercase text-slate-500 mb-1.5">Date of Joining</span>
              <div className="flex gap-1.5">
                {(['ALL', 'JOINED', 'PENDING'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setJoiningStatusFilter(s)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      joiningStatusFilter === s
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {s === 'ALL' ? 'All' : s === 'JOINED' ? 'Joined' : 'Pending'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Data Grid */}
      <div className="bg-white/85 dark:bg-slate-900/70 backdrop-blur-xl rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-[0_10px_35px_rgba(17,27,69,0.06)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/95 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                {['Candidate', 'TL', 'Recruiter', 'W2', 'Technology', 'Role', 'University', 'Placement', 'Joining', 'Documents', 'Actions'].map((h) => (
                  <th key={h} className="px-3.5 py-3 text-[10px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      No PO records found for this scope.
                      {!readOnly && ' Click "New PO Record" to capture the first placement.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-3.5 py-3">
                      <p className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">{r.candidateName}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">{r.personalEmail}</p>
                      {r.submittedToAccountsAt && (
                        <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[9px] font-black">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Sent to Compliance
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">{r.teamLeadName}</td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <p className="text-[11px] text-slate-700 dark:text-slate-300">{r.recruiterName}</p>
                      <p className="text-[10px] text-slate-400">SR: {r.seniorRecruiterName}</p>
                    </td>
                    <td className="px-3.5 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r.w2Name}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">{r.technology}</td>
                    <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">{r.rolePlaced}</td>
                    <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">{r.university}</td>
                    <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">{r.dateOfPlacement}</td>
                    <td className="px-3.5 py-3 tabular-nums whitespace-nowrap">
                      {r.dateOfJoining ? (
                        <span className="text-xs font-bold text-emerald-600">{r.dateOfJoining}</span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">Pending</span>
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setDetailRecord(r)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-cyan-300 text-[10px] font-bold border border-blue-200 dark:border-blue-800 hover:bg-blue-100 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> View
                        </button>
                      </div>
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="flex items-center gap-1.5">
                        {r.submittedToAccountsAt ? (
                          <>
                            <span
                              title="Sent to Compliance (Collection Hub) — reaches Accounts after BGC is cleared"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Sent
                            </span>
                          </>
                        ) : readOnly ? (
                          <span
                            title="Not yet sent to Compliance"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold border border-amber-200 dark:border-amber-800"
                          >
                            Pending
                          </span>
                        ) : (
                          <button
                            onClick={() => handleSend(r)}
                            title="Send to Compliance — appears in their Collection Hub; Accounts sees it after BGC is cleared"
                            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold shadow-sm transition-all cursor-pointer"
                          >
                            <Send className="w-3 h-3" /> Send
                          </button>
                        )}
                        {!readOnly && (
                          <button
                            onClick={() => openEdit(r)}
                            title="Edit Record"
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-100 hover:text-blue-700 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => setDetailRecord(r)}
                          title="View Audit Trail"
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100 hover:text-amber-700 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        {!readOnly && (
                          <button
                            onClick={() => setDeleteTarget(r)}
                            title="Delete Record"
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form modal */}
      <PoFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        mode={editingRecord ? 'EDIT' : 'CREATE'}
        record={editingRecord}
        currentUser={currentUser}
        allRecords={poRecords}
        onSave={handleSave}
      />

      {/* Detail / audit modal */}
      {detailRecord && (
        <PoRecordDetailModal record={detailRecord} onClose={() => setDetailRecord(null)} currentUserId={currentUser.id} />
      )}

      {/* Styled delete confirmation (removes from cloud DB + Collection Hub) */}
      <PoDeleteModal
        isOpen={!!deleteTarget}
        record={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={(recordId) => onDeleteRecord(recordId)}
      />

      {/* Styled send confirmation (hands off to Compliance & Accounts Collection Hub) */}
      <PoSendModal
        isOpen={!!sendTarget}
        record={sendTarget}
        onClose={() => setSendTarget(null)}
        onConfirmSend={(recordId) => onSendToAccounts(recordId)}
      />
    </div>
  );
};

/** Read-only record detail incl. document viewer links and full audit trail. */
export const PoRecordDetailModal: React.FC<{
  record: PoPlacementRecord;
  onClose: () => void;
  currentUserId: string;
}> = ({ record, onClose, currentUserId }) => {
  const [tab, setTab] = useState<'details' | 'audit'>('details');

  const rows: Array<[string, string]> = [
    ['Candidate Name', record.candidateName],
    ['Senior Recruiter', record.seniorRecruiterName],
    ['Recruiter', record.recruiterName],
    ['Team Lead', record.teamLeadName],
    ['W2 / Employment Type', record.w2Name],
    ['Technology', record.technology],
    ['Role Placed', record.rolePlaced],
    ['University', record.university],
    ['Date of Enrollment', record.dateOfEnrollment],
    ['Date of Placement', record.dateOfPlacement],
    ['Date of Joining', record.dateOfJoining || 'Pending'],
    ['Contact Number', record.contactNumber],
    ['Personal Email', record.personalEmail],
    ['Marketing Manager', record.marketingManagerName],
  ];

  // Documents are either legacy base64 dataUrls or Storage object paths
  // (streamed through the role-checked /api/po-docs route).
  const docUrl = (path?: string | null, dataUrl?: string | null): string => {
    if (path) {
      return `/api/po-docs?path=${encodeURIComponent(path)}&scopeUserId=${encodeURIComponent(currentUserId)}`;
    }
    return dataUrl || '';
  };

  const openDoc = (name: string, source: string) => {
    if (!source) return;
    if (!source.startsWith('data:')) {
      window.open(source, '_blank');
      return;
    }
    try {
      const byteString = atob(source.split(',')[1] || '');
      const mime = source.slice(5, source.indexOf(';')) || 'application/octet-stream';
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      const blob = new Blob([ab], { type: mime });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      void name;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-[28px] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-black">{record.candidateName}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              PO Record · v{record.version} · Created {record.createdAt.slice(0, 10)}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2 mt-4">
          <button
            onClick={() => setTab('details')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${tab === 'details' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
          >
            Details
          </button>
          <button
            onClick={() => setTab('audit')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${tab === 'audit' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
          >
            Audit Trail ({record.auditTrail.length})
          </button>
        </div>

        {tab === 'details' ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {rows.map(([k, v]) => (
                <div key={k} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                  <p className="text-[10px] font-black uppercase text-slate-400">{k}</p>
                  <p className="text-xs font-bold mt-0.5 break-words">{v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => openDoc(record.placedResumeName, docUrl(record.placedResumePath, record.placedResumeDataUrl))}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> View Resume
              </button>
              <button
                onClick={() => openDoc(record.offerLetterName, docUrl(record.offerLetterPath, record.offerLetterDataUrl))}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> View Offer Letter
              </button>
              {(record.agreementPath || record.agreementDataUrl) && (
                <button
                  onClick={() => openDoc(record.agreementName || '', docUrl(record.agreementPath, record.agreementDataUrl))}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> View Agreement
                </button>
              )}
            </div>
            {record.documentVersions.length > 0 && (
              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 mb-1.5">
                  Archived Document Versions ({record.documentVersions.length})
                </p>
                <div className="space-y-1.5">
                  {record.documentVersions.map((v, i) => (
                    <div key={`${v.docType}-${v.version}-${i}`} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <span className="text-[11px] font-bold truncate">{v.fileName}</span>
                      <span className="text-[10px] text-slate-400 ml-2 flex-shrink-0">
                        {v.docType === 'placed_resume' ? 'Resume' : v.docType === 'agreement' ? 'Agreement' : 'Offer'} v{v.version} · {v.uploadedAt.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {record.auditTrail.length === 0 ? (
              <p className="text-xs text-slate-500 font-medium py-6 text-center">No changes recorded yet.</p>
            ) : (
              [...record.auditTrail].reverse().map((log) => (
                <div key={log.logId} className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      {log.actionType.replace('_', ' ')} · {log.fieldChanged === '__record__' ? 'Record' : log.fieldChanged}
                    </span>
                    <span className="text-[10px] text-slate-400 flex-shrink-0">{log.timestamp.replace('T', ' ').slice(0, 19)} UTC</span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    By <strong>{log.actorName}</strong> ({log.actorRole})
                    {log.oldValue ? ` — "${log.oldValue}" → "${log.newValue}"` : ` — ${log.newValue}`}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
