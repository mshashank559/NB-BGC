'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  GraduationCap,
  Trophy,
  Building2,
  CalendarDays,
  RefreshCw,
  Eye,
  FileText,
  BadgeCheck,
} from 'lucide-react';
import { PoPlacementRecord, User, UserRole } from '../../types';
import {
  computeTopRecruiter,
  computeTopTeam,
  computeTopUniversity,
  distinctMarketingManagers,
  distinctTeamLeads,
  filterPoRecords,
} from '../../lib/poData';
import { PoRecordDetailModal } from './MarketingManagerHub';

interface PoRecordsDeskProps {
  currentUser: User;
  poRecords: PoPlacementRecord[]; // Already role-scoped
  onUpdateJoiningDate: (recordId: string, joiningDate: string | undefined) => void;
}

const canEditJoiningDate = (role: UserRole): boolean =>
  role === 'COMPLIANCE_MANAGER' || role === 'ADMIN';

export const PoRecordsDesk: React.FC<PoRecordsDeskProps> = ({
  currentUser,
  poRecords,
  onUpdateJoiningDate,
}) => {
  const isAdmin = currentUser.role === 'ADMIN';
  const [mmFilter, setMmFilter] = useState<string>('ALL');
  const [teamLeadFilter, setTeamLeadFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [detailRecord, setDetailRecord] = useState<PoPlacementRecord | null>(null);
  const [joiningDraft, setJoiningDraft] = useState<Record<string, string>>({});

  const mmOptions = useMemo(() => distinctMarketingManagers(poRecords), [poRecords]);
  const teamLeads = useMemo(() => distinctTeamLeads(poRecords), [poRecords]);

  const scoped = useMemo(
    () =>
      filterPoRecords(poRecords, {
        teamLead: teamLeadFilter,
        marketingManagerId: isAdmin && mmFilter !== 'ALL' ? mmFilter : undefined,
      }),
    [poRecords, teamLeadFilter, mmFilter, isAdmin]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped
      .filter((r) => {
        if (!q) return true;
        return [
          r.candidateName,
          r.marketingManagerName,
          r.teamLeadName,
          r.recruiterName,
          r.technology,
          r.university,
          r.personalEmail,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [scoped, search]);

  const topUniversity = useMemo(() => computeTopUniversity(scoped), [scoped]);
  const monthStart = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, []);
  const topRecruiter = useMemo(
    () => computeTopRecruiter(scoped, monthStart),
    [scoped, monthStart]
  );
  const topTeam = useMemo(() => computeTopTeam(scoped), [scoped]);

  const showExecutiveCards = isAdmin;

  return (
    <div className="space-y-6">
      {/* Admin: Executive highlight cards + MM filter */}
      {showExecutiveCards && (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Marketing Manager Scope:</span>
            <select
              value={mmFilter}
              onChange={(e) => setMmFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Marketing Managers</option>
              {mmOptions.map((mm) => (
                <option key={mm.id} value={mm.id}>{mm.name}&apos;s Team</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <ExecutiveCard
              icon={<GraduationCap className="w-5 h-5 text-purple-600" />}
              title="Highest PO University"
              main={topUniversity?.university || '—'}
              line1={topUniversity ? `${topUniversity.poCount} Confirmed POs` : 'No data yet'}
              line2={topUniversity ? `${topUniversity.percentage}% of Total Placements` : ''}
              tint="from-purple-500/15 via-purple-500/5 to-transparent border-purple-300 dark:border-purple-800"
            />
            <ExecutiveCard
              icon={<Trophy className="w-5 h-5 text-amber-500" />}
              title="Top Performing Recruiter"
              main={topRecruiter?.recruiterName || '—'}
              line1={
                topRecruiter
                  ? `(Senior Recruiter: ${topRecruiter.seniorRecruiterName} | TL: ${topRecruiter.teamLeadName})`
                  : 'No data yet'
              }
              line2={topRecruiter ? `${topRecruiter.poCountThisPeriod} POs Placed This Month` : ''}
              tint="from-amber-500/15 via-amber-500/5 to-transparent border-amber-300 dark:border-amber-800"
            />
            <ExecutiveCard
              icon={<Building2 className="w-5 h-5 text-blue-600" />}
              title="Top Performing Team"
              main={topTeam ? `${topTeam.marketingManagerName}'s Team` : '—'}
              line1={topTeam ? `${topTeam.poCountYtd} POs YTD` : 'No data yet'}
              line2={
                topTeam
                  ? `${topTeam.monthlyVelocity} POs/Month Velocity | ${topTeam.recruiterHeadcount} Recruiters Headcount`
                  : ''
              }
              tint="from-blue-500/15 via-blue-500/5 to-transparent border-blue-300 dark:border-blue-800"
            />
          </div>
        </>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        {currentUser.role !== 'MARKETING_MANAGER' && (
          <>
            <select
              value={teamLeadFilter}
              onChange={(e) => setTeamLeadFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Team Leads</option>
              {teamLeads.map((tl) => (
                <option key={tl} value={tl}>{tl}</option>
              ))}
            </select>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidate, MM, TL, tech, university..."
              className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-medium w-72 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </>
        )}
        <span className="text-[11px] font-bold text-slate-400">
          {currentUser.role === 'ACCOUNT_MANAGER'
            ? 'Read-only — financial fields are managed in the Collection Hub.'
            : currentUser.role === 'COMPLIANCE_MANAGER'
            ? 'You can update Date of Joining. All other fields are managed by Marketing.'
            : 'Global PO records view.'}
        </span>
      </div>

      {/* Data grid */}
      <div className="bg-white/85 dark:bg-slate-900/70 backdrop-blur-xl rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-[0_10px_35px_rgba(17,27,69,0.06)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/95 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                {['Candidate', 'Marketing Mgr', 'TL', 'W2', 'Technology', 'Role', 'University', 'Placed', 'Date of Joining', 'Documents', 'Actions'].map((h) => (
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
                      No PO records yet. Records placed by Marketing Managers appear here instantly.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const hasMarketingUpdate = !!r.updatedByMarketingAt && r.changedFieldsByMarketing.length > 0;
                  const draftJoining = joiningDraft[r.id];
                  return (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-3.5 py-3">
                        <p className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">{r.candidateName}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">{r.personalEmail}</p>
                        {hasMarketingUpdate && (
                          <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black">
                            <RefreshCw className="w-2.5 h-2.5" /> Updated by Marketing
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">{r.marketingManagerName}</td>
                      <td className="px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">{r.teamLeadName}</td>
                      <td className="px-3.5 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {r.w2Name}
                        </span>
                      </td>
                      <td className={`px-3.5 py-3 text-xs whitespace-nowrap ${highlightCls(r, 'technology')}`}>{r.technology}</td>
                      <td className={`px-3.5 py-3 text-xs whitespace-nowrap ${highlightCls(r, 'rolePlaced')}`}>{r.rolePlaced}</td>
                      <td className={`px-3.5 py-3 text-xs whitespace-nowrap ${highlightCls(r, 'university')}`}>{r.university}</td>
                      <td className={`px-3.5 py-3 text-xs tabular-nums whitespace-nowrap ${highlightCls(r, 'dateOfPlacement')}`}>{r.dateOfPlacement}</td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        {canEditJoiningDate(currentUser.role) ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="date"
                              value={draftJoining ?? r.dateOfJoining ?? ''}
                              onChange={(e) => setJoiningDraft((prev) => ({ ...prev, [r.id]: e.target.value }))}
                              className="px-2 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            {draftJoining !== undefined && draftJoining !== (r.dateOfJoining ?? '') && (
                              <button
                                onClick={() => {
                                  onUpdateJoiningDate(r.id, draftJoining || undefined);
                                  setJoiningDraft((prev) => {
                                    const next = { ...prev };
                                    delete next[r.id];
                                    return next;
                                  });
                                }}
                                title="Save joining date (syncs to Marketing & Accounts instantly)"
                                className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                              >
                                <BadgeCheck className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className={`text-xs font-bold tabular-nums ${r.dateOfJoining ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {r.dateOfJoining || 'Pending'}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <button
                          onClick={() => setDetailRecord(r)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-cyan-300 text-[10px] font-bold border border-blue-200 dark:border-blue-800 hover:bg-blue-100 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> View
                        </button>
                      </td>
                      <td className="px-3.5 py-3">
                        <button
                          onClick={() => setDetailRecord(r)}
                          title="View Details & Audit Trail"
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-100 hover:text-blue-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detailRecord && (
        <PoRecordDetailModal record={detailRecord} onClose={() => setDetailRecord(null)} />
      )}
    </div>
  );
};

/** Light-yellow highlight for fields changed in the last Marketing edit. */
const highlightCls = (record: PoPlacementRecord, fieldKey: string): string => {
  if (!record.updatedByMarketingAt) return 'text-slate-700 dark:text-slate-300';
  if (!record.changedFieldsByMarketing.includes(fieldKey)) {
    return 'text-slate-700 dark:text-slate-300';
  }
  return 'text-slate-900 dark:text-white bg-amber-100/80 dark:bg-amber-900/30 rounded-md px-1.5 -mx-1.5 ring-1 ring-amber-300 dark:ring-amber-700';
};

const ExecutiveCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  main: string;
  line1: string;
  line2: string;
  tint: string;
}> = ({ icon, title, main, line1, line2, tint }) => (
  <motion.div
    initial={{ opacity: 0, y: 16 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
    className={`bg-gradient-to-r ${tint} backdrop-blur-xl rounded-3xl border p-5 shadow-[0_10px_35px_rgba(17,27,69,0.06)]`}
  >
    <div className="flex items-center gap-2">
      {icon}
      <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
        {title}
      </span>
    </div>
    <p className="text-xl font-black text-slate-900 dark:text-white mt-2.5 leading-tight">{main}</p>
    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-1">{line1}</p>
    {line2 && (
      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
        <CalendarDays className="w-3 h-3" /> {line2}
      </p>
    )}
  </motion.div>
);
