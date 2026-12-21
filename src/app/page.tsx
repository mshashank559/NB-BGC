'use client';

import React, { useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, ArrowRight } from 'lucide-react';
import { ParallaxContainer } from '../components/ParallaxContainer';
import { Sidebar } from '../components/Sidebar';
import { Header } from '../components/Header';
import { MetricCards } from '../components/MetricCards';
import { CollectionGauge } from '../components/CollectionGauge';
import { CashFlowChart } from '../components/CashFlowChart';
import { OperationsCenter } from '../components/OperationsCenter';
import { PaymentLedger } from '../components/PaymentLedger';
import { PoDetailFormModal } from '../components/PoDetailFormModal';
import { BgcFormModal } from '../components/BgcFormModal';
import { CandidateDetailModal } from '../components/CandidateDetailModal';
import { BgcCandidateDetailModal } from '../components/BgcCandidateDetailModal';
import { MarkBgcPaidModal } from '../components/MarkBgcPaidModal';
import { ProofViewerModal } from '../components/ProofViewerModal';
import { SendPaymentReminderModal } from '../components/SendPaymentReminderModal';
import { MarkPaidModal } from '../components/MarkPaidModal';
import { EditDateAmountModal } from '../components/EditDateAmountModal';
import { CustomPaymentWindowModal } from '../components/CustomPaymentWindowModal';
import { AuditTrailModal } from '../components/AuditTrailModal';
import { ReportsModal } from '../components/ReportsModal';
import { LoginScreen } from '@/components/ui/login-form';
import { UserManagement } from '../components/UserManagement';
import { UserModal } from '../components/UserModal';
import { MarketingManagerHub } from '../components/po/MarketingManagerHub';
import { supabase } from '@/lib/supabaseClient';

import {
  CandidateRecord,
  UserRole,
  User,
  Installment,
  AuditEntry,
  InvoiceRecord,
  ReminderLog,
  JoiningDateReminder,
  DeductionRecord,
  PoPlacementRecord,
} from '../types';
import { MOCK_USERS, getInitialCandidates } from '../lib/mockData';
import {
  generateStandardInstallments,
  generateCustomSplitInstallments,
  generateOneShotInstallment,
  calculateReminderDate,
} from '../lib/paymentEngine';
import { generateMcpInvoice } from '../lib/mcpInvoice';

export default function DashboardPage() {
  // Theme & 3D Cylindrical Roll States
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [countUpTrigger, setCountUpTrigger] = useState(0);

  // Sync document root class with theme state
  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
      }
    }
  }, [theme]);

  // User Accounts & Authentication State (Persisted in DB & localStorage)
  const [mounted, setMounted] = useState(false);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [users, setUsers] = useState<User[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nb_bgc_users_list');
        if (saved) return JSON.parse(saved);
      } catch (e) {}
    }
    return MOCK_USERS;
  });

  const [currentUser, setCurrentUser] = useState<User>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nb_bgc_current_user');
        if (saved) return JSON.parse(saved);
      } catch (e) {}
    }
    return MOCK_USERS[0]; // Default: Admin
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nb_bgc_is_authenticated');
        if (saved !== null) return saved === 'true';
      } catch (e) {}
    }
    return false; // Default to login page if no session
  });

  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nb_bgc_current_tab');
        if (saved) return saved;
      } catch (e) {}
    }
    return 'overview';
  });
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Guard: the PO Management desk ('po-hub') is for Marketing Manager & Admin only —
  // any other role (or a stale saved tab) falls back to the dashboard.
  React.useEffect(() => {
    if (
      currentTab === 'po-hub' &&
      currentUser.role !== 'MARKETING_MANAGER' &&
      currentUser.role !== 'ADMIN'
    ) {
      setCurrentTab('overview');
    }
  }, [currentTab, currentUser.role]);


  const currentUserRef = React.useRef(currentUser);
  currentUserRef.current = currentUser;
  const isAuthenticatedRef = React.useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const syncUsersFromDb = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/users?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.success && Array.isArray(data.users) && data.users.length > 0) {
        setUsers((prev) => {
          const prevStr = JSON.stringify(prev);
          const nextStr = JSON.stringify(data.users);
          if (prevStr === nextStr) return prev;
          try {
            localStorage.setItem('nb_bgc_users_list', nextStr);
          } catch (e) {}
          return data.users;
        });

        // Keep logged-in session synced if Admin edited/deactivated/removed the active account
        if (isAuthenticatedRef.current) {
          const activeId = currentUserRef.current?.id;
          const dbMatch = data.users.find((u: User) => u.id === activeId);
          if (!dbMatch || dbMatch.status === 'INACTIVE') {
            setIsAuthenticated(false);
            try {
              localStorage.setItem('nb_bgc_is_authenticated', 'false');
            } catch (e) {}
          } else if (JSON.stringify(dbMatch) !== JSON.stringify(currentUserRef.current)) {
            setCurrentUser(dbMatch);
            try {
              localStorage.setItem('nb_bgc_current_user', JSON.stringify(dbMatch));
            } catch (e) {}
          }
        }
        return data.users as User[];
      }
    } catch (err) {
      console.error('Failed to load users from DB:', err);
    }
    return null;
  }, []);

  // Hydration Mount Sync & Cloud Users Live Sync
  React.useEffect(() => {
    setMounted(true);
    syncUsersFromDb().finally(() => setUsersLoaded(true));

    const handleFocus = () => {
      syncUsersFromDb();
    };
    window.addEventListener('focus', handleFocus);
    const interval = setInterval(syncUsersFromDb, 10000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [syncUsersFromDb]);

  // Sync session state to localStorage across actions & reloads
  React.useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem('nb_bgc_is_authenticated', String(isAuthenticated));
    } catch (e) {}
  }, [isAuthenticated, mounted]);

  React.useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem('nb_bgc_current_user', JSON.stringify(currentUser));
    } catch (e) {}
  }, [currentUser, mounted]);

  React.useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem('nb_bgc_current_tab', currentTab);
    } catch (e) {}
  }, [currentTab, mounted]);

  React.useEffect(() => {
    if (!mounted || !usersLoaded) return;
    try {
      localStorage.setItem('nb_bgc_users_list', JSON.stringify(users));
    } catch (e) {}
  }, [users, mounted, usersLoaded]);

  // User Management Handlers (Admin Only) - with persistent Cloud DB updates
  const handleAddUser = async (newUserData: Omit<User, 'id'>) => {
    const id = `user-${Date.now()}`;
    const createdUser: User = {
      ...newUserData,
      id,
      email: newUserData.email.trim().toLowerCase(),
    };
    const nextUsers = [...users, createdUser];
    setUsers(nextUsers);
    try {
      localStorage.setItem('nb_bgc_users_list', JSON.stringify(nextUsers));
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE', user: createdUser }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.users)) {
        setUsers(data.users);
        localStorage.setItem('nb_bgc_users_list', JSON.stringify(data.users));
      }
    } catch (e) {
      console.error('Failed to persist user creation in DB:', e);
    }
  };

  const handleUpdateUser = async (updatedUser: User) => {
    const normalizedUser: User = {
      ...updatedUser,
      email: updatedUser.email.trim().toLowerCase(),
    };
    const nextUsers = users.map((u) => (u.id === normalizedUser.id ? normalizedUser : u));
    setUsers(nextUsers);
    if (currentUser.id === normalizedUser.id) {
      setCurrentUser(normalizedUser);
      try {
        localStorage.setItem('nb_bgc_current_user', JSON.stringify(normalizedUser));
      } catch (e) {}
    }
    try {
      localStorage.setItem('nb_bgc_users_list', JSON.stringify(nextUsers));
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UPDATE', user: normalizedUser }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.users)) {
        setUsers(data.users);
        localStorage.setItem('nb_bgc_users_list', JSON.stringify(data.users));
      }
    } catch (e) {
      console.error('Failed to persist user update in DB:', e);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    const nextUsers = users.filter((u) => u.id !== userId);
    setUsers(nextUsers);
    try {
      localStorage.setItem('nb_bgc_users_list', JSON.stringify(nextUsers));
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'DELETE', userId }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.users)) {
        setUsers(data.users);
        localStorage.setItem('nb_bgc_users_list', JSON.stringify(data.users));
      }
    } catch (e) {
      console.error('Failed to persist user deletion in DB:', e);
    }
  };

  // User Modal State (Root-level for proper viewport backdrop)
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [userModalMode, setUserModalMode] = useState<'ADD' | 'EDIT'>('ADD');
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const handleOpenAddUser = () => {
    setUserModalMode('ADD');
    setEditingUser(null);
    setIsUserModalOpen(true);
  };

  const handleOpenEditUser = (user: User) => {
    setUserModalMode('EDIT');
    setEditingUser(user);
    setIsUserModalOpen(true);
  };

  const handleSaveUserModal = (userData: {
    id?: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
    status: 'ACTIVE' | 'INACTIVE';
  }) => {
    if (userModalMode === 'ADD') {
      handleAddUser({
        name: userData.name,
        email: userData.email,
        password: userData.password,
        role: userData.role,
        status: userData.status,
        createdAt: new Date().toISOString().split('T')[0],
      });
      const newAudit: AuditEntry = {
        id: `aud-${Date.now()}`,
        candidateId: 'system-rbac',
        candidateName: userData.name,
        field: 'User Account Created',
        oldValue: '-',
        newValue: `${userData.role} | ${userData.email}`,
        remark: `Admin created new ${userData.role} user account for ${userData.name} (${userData.email}).`,
        userId: currentUser.id,
        userName: currentUser.name,
        roleAtTime: 'ADMIN',
        createdAt: new Date().toISOString(),
      };
      setAuditEntries((prev) => [newAudit, ...prev]);
    } else if (userData.id) {
      const existing = users.find((u) => u.id === userData.id);
      handleUpdateUser({
        id: userData.id,
        name: userData.name,
        email: userData.email,
        password: userData.password,
        role: userData.role,
        status: userData.status,
        createdAt: existing?.createdAt || new Date().toISOString().split('T')[0],
      });
      const newAudit: AuditEntry = {
        id: `aud-${Date.now()}`,
        candidateId: 'system-rbac',
        candidateName: userData.name,
        field: 'User Account Updated',
        oldValue: `${existing?.role} | ${existing?.email}`,
        newValue: `${userData.role} | ${userData.email}`,
        remark: `Admin updated credentials and profile for user ${userData.name} (${userData.email}). Role: ${userData.role}.`,
        userId: currentUser.id,
        userName: currentUser.name,
        roleAtTime: 'ADMIN',
        createdAt: new Date().toISOString(),
      };
      setAuditEntries((prev) => [newAudit, ...prev]);
    }
  };

  // 3D Cylindrical Flip Theme Toggle Handler
  const handleToggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    setCountUpTrigger((prev) => prev + 1);
  };

  // Core Data States (Server DB is single source of truth, localStorage for instant first paint)
  const [candidatesLoaded, setCandidatesLoaded] = useState(false);
  const [candidates, setCandidates] = useState<CandidateRecord[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nb_bgc_candidates_list');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map((c: CandidateRecord) => ({
              ...c,
              clientEmployerName: (c.clientEmployerName === 'Client US' || c.clientEmployerName === 'NetBounce Client') ? '' : c.clientEmployerName,
              endClient: (c.endClient === 'Client US' || c.endClient === 'NetBounce Client') ? '' : c.endClient,
              bgcCompanyName: c.bgcCompanyName === 'NetBounce Corp' || c.bgcCompanyName === 'NetBounce Verification Corp' ? '' : c.bgcCompanyName,
            }));
          }
        }
      } catch (e) {}
    }
    return [];
  });

  // In-flight mutation guards: while a local change is being persisted to the
  // cloud, polling syncs must NOT overwrite local state with the older server
  // snapshot (this caused newly added records to vanish for a few seconds).
  const poMutationInFlightRef = React.useRef(0);
  const candidatesMutationInFlightRef = React.useRef(0);
  // Monotonic counters bumped at the START of every mutation. A sync fetch that
  // was already in flight before the mutation began resolves with a snapshot
  // older than the mutation — it must be discarded, not applied.
  const poMutationSeqRef = React.useRef(0);
  // Records whose cloud save failed stay here so the 3s polling sync never
  // wipes them from the local view (they are kept on this device until a
  // later successful save clears the flag).
  const poUnsavedRef = React.useRef<Map<string, PoPlacementRecord>>(new Map());
  const candidatesMutationSeqRef = React.useRef(0);

  // Unified Candidate Mutation & Cloud Persistence Function (Direct, reliable, no auto-save race conditions)
  const updateAndPersistCandidates = async (
    updater: (prev: CandidateRecord[]) => CandidateRecord[]
  ) => {
    candidatesMutationInFlightRef.current += 1;
    candidatesMutationSeqRef.current += 1;
    let ok = false;
    try {
      let prevState: CandidateRecord[] = [];
      let nextState: CandidateRecord[] = [];
      setCandidates((prev) => {
        prevState = prev;
        nextState = updater(prev);
        return nextState;
      });
      setCountUpTrigger((c) => c + 1);

      try {
        localStorage.setItem('nb_bgc_candidates_list', JSON.stringify(nextState));
      } catch (e) {}

      try {
        // prevCount proves which snapshot this client based its change on; the
        // server rejects empty overwrites from clients that never loaded the
        // cloud list (that is how the ledger was once blanked).
        const res = await fetch('/api/candidates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ candidates: nextState, prevCount: prevState.length }),
        });
        ok = res.ok;
      } catch (e) {
        console.error('Failed to persist candidates to server:', e);
      }
    } finally {
      candidatesMutationInFlightRef.current -= 1;
    }
    return ok;
  };

  // Real-Time Live Sync: Supabase Realtime Channel + 3-sec Polling + Window Focus
  React.useEffect(() => {
    let isSubscribed = true;

    const syncCandidates = () => {
      // Skip while a local mutation is still persisting to the cloud —
      // otherwise the stale server snapshot reverts the optimistic update.
      if (candidatesMutationInFlightRef.current > 0) return;
      const seqAtStart = candidatesMutationSeqRef.current;
      fetch('/api/candidates')
        .then((res) => res.json())
        .then((data) => {
          if (!isSubscribed) return;
          // A mutation began after this fetch started: its snapshot is stale.
          if (candidatesMutationInFlightRef.current > 0 || candidatesMutationSeqRef.current !== seqAtStart) return;
          if (data?.success && Array.isArray(data.candidates)) {
            const sanitizedList = data.candidates.map((c: CandidateRecord) => ({
              ...c,
              clientEmployerName: (c.clientEmployerName === 'Client US' || c.clientEmployerName === 'NetBounce Client') ? '' : c.clientEmployerName,
              endClient: (c.endClient === 'Client US' || c.endClient === 'NetBounce Client') ? '' : c.endClient,
              bgcCompanyName: c.bgcCompanyName === 'NetBounce Corp' || c.bgcCompanyName === 'NetBounce Verification Corp' ? '' : c.bgcCompanyName,
            }));
            setCandidates((prev) => {
              const prevStr = JSON.stringify(prev);
              const nextStr = JSON.stringify(sanitizedList);
              if (prevStr === nextStr) {
                return prev; // No changes, prevent unnecessary re-render
              }
              // Data changed live! Trigger smooth count-up animation on KPI cards
              setCountUpTrigger((c) => c + 1);
              try {
                localStorage.setItem('nb_bgc_candidates_list', nextStr);
              } catch (e) {}
              return sanitizedList;
            });
          }
        })
        .catch((err) => console.error('Live sync error:', err))
        .finally(() => {
          if (isSubscribed) setCandidatesLoaded(true);
        });
    };

    // 1. Initial immediate sync
    syncCandidates();

    // 2. Real-time Supabase WebSocket Listener
    let channel: any = null;
    try {
      channel = supabase
        .channel('realtime_candidates_feed')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'audit_entries',
          },
          () => {
            syncCandidates();
            syncUsersFromDb();
          }
        )
        .subscribe();
    } catch (e) {
      console.warn('Realtime channel init warning:', e);
    }

    // 3. 3-Second Live Polling Heartbeat (Ensures real-time updates across all networks)
    const interval = setInterval(syncCandidates, 3000);

    // 4. Window focus listener
    window.addEventListener('focus', syncCandidates);

    return () => {
      isSubscribed = false;
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch (e) {}
      }
      clearInterval(interval);
      window.removeEventListener('focus', syncCandidates);
    };
  }, []);

  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [joiningDateReminders, setJoiningDateReminders] = useState<JoiningDateReminder[]>([]);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);

  // ===================================================================
  // Marketing Manager — PO Placement Intake Records (Cloud Synced)
  // ===================================================================
  const [poRecords, setPoRecords] = useState<PoPlacementRecord[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nb_bgc_po_records_list');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (e) {}
    }
    return [];
  });

  const persistPoRecords = async (next: PoPlacementRecord[]) => {
    poMutationInFlightRef.current += 1;
    poMutationSeqRef.current += 1;
    let ok = false;
    try {
      setPoRecords(next);
      try {
        localStorage.setItem('nb_bgc_po_records_list', JSON.stringify(next));
      } catch (e) {}
      try {
        // prevCount proves which snapshot this client based its change on; the
        // server rejects empty overwrites from clients that never loaded the
        // cloud list. scopeUserId makes an MM's write replace only its own records.
        const mmUser =
          currentUserRef.current?.role === 'MARKETING_MANAGER' ? currentUserRef.current : null;
        const res = await fetch('/api/po-records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            poRecords: next,
            prevCount: poRecords.length,
            scopeUserId: mmUser ? mmUser.id : undefined,
          }),
        });
        const data = await res.json().catch(() => null);
        ok = res.ok && data?.success !== false;
        if (!ok) {
          // Cloud save failed: keep this device's copies out of the sync wipe
          // and make the failure visible instead of silently losing records.
          next.forEach((r) => poUnsavedRef.current.set(r.id, r));
          alert(
            'Could not save PO records to the cloud. Your changes are kept on this device only — please check your connection and try again.'
          );
        } else {
          poUnsavedRef.current.clear();
        }
      } catch (e) {
        console.error('Failed to persist PO records:', e);
      }
    } finally {
      poMutationInFlightRef.current -= 1;
    }
    return ok;
  };

  // Real-Time Live Sync: 3-sec polling + window focus (po_records pipeline)
  React.useEffect(() => {
    let isSubscribed = true;

    const syncPoRecords = () => {
      // Skip while a local PO mutation is still persisting to the cloud —
      // otherwise the stale server snapshot reverts the optimistic update
      // and new records momentarily disappear.
      if (poMutationInFlightRef.current > 0) return;
      const seqAtStart = poMutationSeqRef.current;
      const scopeParam =
        currentUserRef.current?.role === 'MARKETING_MANAGER'
          ? `?scopeUserId=${encodeURIComponent(currentUserRef.current.id)}`
          : '';
      fetch(`/api/po-records${scopeParam}`, { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (!isSubscribed) return;
          // A mutation began after this fetch started: its snapshot is stale.
          if (poMutationInFlightRef.current > 0 || poMutationSeqRef.current !== seqAtStart) return;
          if (data?.success && Array.isArray(data.poRecords)) {
            // Re-attach records whose cloud save failed on this device so a
            // stale server snapshot cannot erase them from the local view.
            const unsaved = Array.from(poUnsavedRef.current.values()).filter(
              (u) => !data.poRecords.some((r: PoPlacementRecord) => r.id === u.id)
            );
            const merged: PoPlacementRecord[] =
              unsaved.length > 0 ? [...data.poRecords, ...unsaved] : data.poRecords;
            setPoRecords((prev) => {
              const prevStr = JSON.stringify(prev);
              const nextStr = JSON.stringify(merged);
              if (prevStr === nextStr) return prev;
              try {
                localStorage.setItem('nb_bgc_po_records_list', nextStr);
              } catch (e) {}
              return merged;
            });
          }
        })
        .catch((err) => console.error('PO records sync error:', err));
    };

    syncPoRecords();
    const interval = setInterval(syncPoRecords, 3000);
    window.addEventListener('focus', syncPoRecords);

    // Supabase Realtime WebSocket listener (same pattern as candidates sync):
    // every role's snapshot write lands in audit_entries, so a change made by
    // the MM / Compliance / Accounts appears on other dashboards instantly
    // instead of waiting for the 3-second polling heartbeat.
    let channel: any = null;
    try {
      channel = supabase
        .channel('realtime_po_records_feed')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'audit_entries',
          },
          () => {
            syncPoRecords();
          }
        )
        .subscribe();
    } catch (e) {
      console.warn('PO realtime channel init warning:', e);
    }

    return () => {
      isSubscribed = false;
      clearInterval(interval);
      window.removeEventListener('focus', syncPoRecords);
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch (e) {}
      }
    };
  }, []);

  // Client-side isolation (belt & suspenders over the server-side scoping)
  const scopedPoRecords = useMemo(() => {
    if (currentUser.role === 'MARKETING_MANAGER') {
      return poRecords.filter((r) => r.marketingManagerId === currentUser.id);
    }
    return poRecords;
  }, [poRecords, currentUser.role, currentUser.id]);

  // Stage 1: MM creates a PO record (flows to Compliance + Accounts instantly via polling sync)
  const handleCreatePoRecord = async (draft: PoPlacementRecord) => {
    await persistPoRecords([draft, ...poRecords]);
    // The Collection Hub mirror is created at save time so Compliance sees the
    // record + uploaded documents live, without waiting for the Send step.
    await updateAndPersistCandidates((prev) =>
      prev.some((c) => c.poRecordId === draft.id) ? prev : [buildPoMirrorCandidate(draft), ...prev]
    );
    const newAudit: AuditEntry = {
      id: `aud-${Date.now()}`,
      candidateId: draft.id,
      candidateName: draft.candidateName,
      field: 'PO Record Created',
      oldValue: '-',
      newValue: `PO intake by ${draft.marketingManagerName} | TL: ${draft.teamLeadName}`,
      remark: `Marketing Manager ${currentUser.name} created PO record for ${draft.candidateName}.`,
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // Stage 1 (edit): MM updates a PO record — Compliance sees yellow field highlights
  const handleUpdatePoRecord = async (
    draft: PoPlacementRecord,
    changedFieldKeys: string[]
  ) => {
    const nowIso = new Date().toISOString();
    const updated: PoPlacementRecord = {
      ...draft,
      updatedByMarketingAt: nowIso,
      changedFieldsByMarketing: changedFieldKeys,
    };
    await persistPoRecords(poRecords.map((r) => (r.id === draft.id ? updated : r)));
    // Keep the Collection Hub mirror in sync whenever it exists (it is created
    // at save time now, so MM edits — including document replacements — reach
    // Compliance/Accounts live without waiting for Send).
    if (candidates.some((c) => c.poRecordId === draft.id)) {
      await updateAndPersistCandidates((prev) =>
        prev.map((c) => (c.poRecordId === draft.id ? buildPoMirrorCandidate(updated, c) : c))
      );
    }
    const newAudit: AuditEntry = {
      id: `aud-${Date.now()}`,
      candidateId: draft.id,
      candidateName: draft.candidateName,
      field: 'PO Record Updated',
      oldValue: '-',
      newValue: changedFieldKeys.join(', ') || 'documents replaced',
      remark: `Marketing Manager ${currentUser.name} updated PO record for ${draft.candidateName}. Fields: ${changedFieldKeys.join(', ') || 'files'}.`,
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: nowIso,
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // ===================================================================
  // PO Intake → Collection Hub Mirror (MM "Send to Compliance" handoff).
  // A PO record reaches Compliance ONLY when the MM presses "Send to Compliance".
  // The mirror appears as a prefilled candidate row in the Collection Hub;
  // Accounts sees it only after Compliance clears the BGC (PaymentLedger gate).
  // ===================================================================
  const poMirrorCandidateId = (poRecordId: string) => `po-${poRecordId}`;

  const buildPoMirrorCandidate = (
    record: PoPlacementRecord,
    existing?: CandidateRecord
  ): CandidateRecord => {
    const nowIso = new Date().toISOString();
    const poMonth = record.dateOfPlacement
      ? new Date(`${record.dateOfPlacement}T00:00:00`).toLocaleString('en-US', {
          month: 'long',
          year: 'numeric',
        })
      : 'November 2026';

    // Fields the MM filled — these are the "prefilled" values for Compliance & Accounts
    const intakeFields = {
      candidateName: record.candidateName,
      personalEmail: record.personalEmail,
      personalPhone: record.contactNumber,
      teamLead: record.teamLeadName,
      seniorRecruiter: record.seniorRecruiterName,
      // Recruiter and Sales Person stay separate end-to-end (no mix-up)
      recruiter: record.recruiterName,
      salesPerson: record.salesPerson || existing?.salesPerson || '',
      manager: record.marketingManagerName,
      jobRole: record.rolePlaced,
      poMonth,
      // Fall back to the PO placement date: the MM table's "Joining" column
      // shows dateOfPlacement, and an empty joining date would hide the mirror
      // from the Collection Hub's month filter.
      joiningDateEndClient:
        record.dateOfJoining || existing?.joiningDateEndClient || record.dateOfPlacement || '',
      poRecordId: record.id,
      poIntakeW2: record.w2Name,
      poIntakeTechnology: record.technology,
      poIntakeUniversity: record.university,
      poIntakeDateOfEnrollment: record.dateOfEnrollment,
      poIntakeDateOfPlacement: record.dateOfPlacement,
      poIntakeResumeName: record.placedResumeName,
      poIntakeOfferLetterName: record.offerLetterName,
      poIntakeAgreementName: record.agreementName || existing?.poIntakeAgreementName || '',
      poIntakeMarketingManager: record.marketingManagerName,
    };

    // Refresh only the marketing intake fields — never overwrite compliance/accounts work
    if (existing) {
      return {
        ...existing,
        ...intakeFields,
        updatedAt: nowIso,
      };
    }

    return {
      id: poMirrorCandidateId(record.id),
      ...intakeFields,
      endClient: '',
      annualIncome: 0,
      upfrontAmount: 0,
      bgcOfferStatus: 'INITIATED',
      bgcPaymentStatus: 'PENDING',
      poType: '1 st',
      bgcOfferAmount: 0,
      finalAgreedPaymentCondition: 'Awaiting Accounts — payment terms to be defined by Accounts team.',
      numberOfInstallments: 0,
      remarks: `PO intake sent by Marketing Manager ${record.marketingManagerName}. Candidate & placement fields prefilled — Compliance & Accounts to complete BGC, client and payment details.`,
      status: 'SUBMITTED',
      createdBy: record.marketingManagerId,
      createdByName: record.marketingManagerName,
      submittedAt: record.submittedToAccountsAt || nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  };

  // Stage 1.5: MM presses "Send to Compliance" — record appears in the Collection Hub
  const handleSendPoToAccounts = async (recordId: string) => {
    const nowIso = new Date().toISOString();
    const target = poRecords.find((r) => r.id === recordId);
    if (!target || target.submittedToAccountsAt) return;

    const sent: PoPlacementRecord = {
      ...target,
      submittedToAccountsAt: nowIso,
      submittedByMarketingName: currentUser.name,
      version: target.version + 1,
      updatedAt: nowIso,
      auditTrail: [
        ...target.auditTrail,
        {
          logId: `poa-${Date.now().toString(36)}-send`,
          poId: target.id,
          actorUserId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          actionType: 'SENT_TO_ACCOUNTS' as const,
          fieldChanged: '__handoff__',
          oldValue: 'Marketing Desk (not shared)',
          newValue: 'Sent to Collection Hub',
          timestamp: nowIso,
        },
      ],
    };
    // Optimistic UI first (local state updates instantly), then BOTH cloud
    // persists are awaited. If either fails, the caller (PoSendModal) shows a
    // red error instead of a false "Sent" — and the self-heal effect below
    // recreates any lost mirror on the next sync.
    const poOk = await persistPoRecords(poRecords.map((r) => (r.id === recordId ? sent : r)));

    candidatesMutationInFlightRef.current += 1;
    candidatesMutationSeqRef.current += 1;
    let mirrorOk = false;
    try {
      const mirrorId = poMirrorCandidateId(recordId);
      const existing = candidates.find((c) => c.id === mirrorId);
      const nextCandidates = existing
        ? candidates.map((c) => (c.id === mirrorId ? buildPoMirrorCandidate(sent, c) : c))
        : [buildPoMirrorCandidate(sent), ...candidates];
      setCandidates(nextCandidates);
      setCountUpTrigger((c) => c + 1);
      try {
        localStorage.setItem('nb_bgc_candidates_list', JSON.stringify(nextCandidates));
      } catch (e) {}
      try {
        const res = await fetch('/api/candidates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ candidates: nextCandidates, prevCount: candidates.length }),
        });
        mirrorOk = res.ok;
      } catch (e) {
        console.error('Failed to persist PO mirror candidate:', e);
      }
    } finally {
      candidatesMutationInFlightRef.current -= 1;
    }

    const newAudit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId: target.id,
      candidateName: target.candidateName,
      field: 'PO Record Sent to Compliance',
      oldValue: 'Marketing Desk (not shared)',
      newValue: 'Collection Hub (Compliance — Accounts after BGC clear)',
      remark: `Marketing Manager ${currentUser.name} sent the PO record for ${target.candidateName} to Compliance. Accounts will see it only after Compliance clears the BGC.`,
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: nowIso,
    };
    setAuditEntries((prev) => [newAudit, ...prev]);

    if (!poOk || !mirrorOk) {
      throw new Error(
        'Save nahi ho paya (network issue). Record retry ho raha hai — kuch second me Compliance ko dikh jayega, ya dobara Send dabayein.'
      );
    }
  };

  // Self-Healing: if a PO record is marked "sent" but its Collection Hub mirror
  // candidate is missing from the list (a failed persist once silently lost it),
  // recreate the mirror. Re-verified against the cloud PO list first so a record
  // deleted by another client is never resurrected. Ids are deterministic
  // (`po-<recordId>`), so concurrent repairs from two clients converge.
  const mirrorRepairIdsRef = useRef<Set<string>>(new Set());
  React.useEffect(() => {
    if (!candidatesLoaded) return;
    if (candidatesMutationInFlightRef.current > 0) return;
    const missing = poRecords.filter(
      (r) => r.submittedToAccountsAt && !candidates.some((c) => c.poRecordId === r.id)
    );
    const toCheck = missing.filter((r) => !mirrorRepairIdsRef.current.has(r.id));
    if (toCheck.length === 0) return;
    toCheck.forEach((r) => mirrorRepairIdsRef.current.add(r.id));
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/po-records');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const fresh: PoPlacementRecord[] = Array.isArray(data?.poRecords) ? data.poRecords : [];
        const stillSent = toCheck.filter((r) =>
          fresh.some((p) => p.id === r.id && p.submittedToAccountsAt)
        );
        if (stillSent.length === 0) return;
        await updateAndPersistCandidates((prev) => {
          let next = prev;
          stillSent.forEach((r) => {
            if (next.some((c) => c.poRecordId === r.id)) return;
            const sent = fresh.find((p) => p.id === r.id) || r;
            next = [buildPoMirrorCandidate(sent), ...next];
          });
          return next;
        });
      } catch (e) {
        console.error('PO mirror self-heal failed:', e);
      } finally {
        // Allow a retry on a later sync if the repair POST failed and the
        // mirror is still missing (delay avoids hammering on failures).
        setTimeout(() => {
          toCheck.forEach((r) => mirrorRepairIdsRef.current.delete(r.id));
        }, 5000);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [poRecords, candidates]);

  // MM deletes a PO record — removes it from the Supabase cloud DB by record id
  // (dedicated DELETE action avoids stale-client-list races) plus the Collection Hub mirror
  const handleDeletePoRecord = async (recordId: string) => {
    const target = poRecords.find((r) => r.id === recordId);
    if (!target) return;

    poMutationInFlightRef.current += 1;
    poMutationSeqRef.current += 1;
    candidatesMutationInFlightRef.current += 1;
    candidatesMutationSeqRef.current += 1;
    try {
      let deletedOnServer = false;
      try {
        const res = await fetch('/api/po-records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'DELETE', recordId }),
        });
        const data = await res.json();
        if (data?.success && Array.isArray(data.poRecords)) {
          deletedOnServer = true;
          setPoRecords(data.poRecords);
          try {
            localStorage.setItem('nb_bgc_po_records_list', JSON.stringify(data.poRecords));
          } catch (e) {}
        }
      } catch (e) {
        console.error('Failed to delete PO record on server:', e);
      }

      // Fallback: persist the local filtered snapshot if the dedicated action failed
      if (!deletedOnServer) {
        await persistPoRecords(poRecords.filter((r) => r.id !== recordId));
      }

      // Remove the Collection Hub mirror row (if the record was already sent)
      await updateAndPersistCandidates((prev) => prev.filter((c) => c.poRecordId !== recordId));
    } finally {
      poMutationInFlightRef.current -= 1;
      candidatesMutationInFlightRef.current -= 1;
    }
    const newAudit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId: target.id,
      candidateName: target.candidateName,
      field: 'PO Record Deleted',
      oldValue: `v${target.version} | TL: ${target.teamLeadName}`,
      newValue: 'DELETED',
      remark: `Marketing Manager ${currentUser.name} deleted the PO record for ${target.candidateName} from the cloud database along with its Collection Hub entry.`,
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // Modals Visibility
  const [isNewPoModalOpen, setIsNewPoModalOpen] = useState(false);
  const [isCandidateDetailModalOpen, setIsCandidateDetailModalOpen] = useState(false);

  const [isBgcDetailModalOpen, setIsBgcDetailModalOpen] = useState(false);
  const [isMarkBgcPaidModalOpen, setIsMarkBgcPaidModalOpen] = useState(false);
  const [isMarkPaidModalOpen, setIsMarkPaidModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isCustomWindowOpen, setIsCustomWindowOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
  const [isSendReminderModalOpen, setIsSendReminderModalOpen] = useState(false);
  const [proofViewer, setProofViewer] = useState<{ isOpen: boolean; title: string; dataUrl?: string }>({
    isOpen: false,
    title: '',
    dataUrl: undefined,
  });

  // Selected Record Context
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateRecord | null>(null);
  const [selectedInstallment, setSelectedInstallment] = useState<Installment | null>(null);
  const [editingDraft, setEditingDraft] = useState<CandidateRecord | null>(null);

  // 1-Click Role Switcher Handler
  const handleRoleChange = (role: UserRole) => {
    const user = users.find((u) => u.role === role) || users[0];
    setCurrentUser(user);
    if (role === 'MARKETING_MANAGER') {
      setCurrentTab('po-hub');
    } else if (role !== 'ADMIN' && currentTab === 'users') {
      setCurrentTab('overview');
    }
  };

  // Compute Master KPIs across candidates (role-scoped for Accountant / Compliance / Admin)
  const { totalPayable, totalCollected, pendingBalance, overdueCount } = useMemo(() => {
    let payable = 0;
    let collected = 0;
    let overdue = 0;

    const visibleCandidates = candidates.filter((c) => {
      if (currentUser.role === 'ACCOUNT_MANAGER') {
        const isBgcCleared =
          c.bgcOfferStatus === 'CLEARED' ||
          c.bgcPaymentStatus === 'PAID' ||
          (c.paymentPlan?.installments || []).some((i) => i.status === 'PAID');
        return isBgcCleared && c.status !== 'DRAFT';
      }
      return true;
    });

    visibleCandidates.forEach((c) => {
      if (c.status === 'DRAFT') return;
      const plan = c.paymentPlan;
      if (plan) {
        payable += plan.totalPayable;
        plan.installments.forEach((inst) => {
          if (inst.status === 'PAID') {
            collected += inst.amount;
          } else if (inst.status === 'OVERDUE') {
            overdue += 1;
          }
        });
      } else {
        payable += c.upfrontAmount;
      }
    });

    const balance = Math.max(0, payable - collected);
    return {
      totalPayable: payable,
      totalCollected: collected,
      pendingBalance: balance,
      overdueCount: overdue,
    };
  }, [candidates, currentUser.role]);

  // Candidates scoped for Dashboard charts and cards
  const scopedForDashboard = useMemo(() => {
    if (currentUser.role === 'ACCOUNT_MANAGER') {
      return candidates.filter(
        (c) =>
          (c.bgcOfferStatus === 'CLEARED' ||
           c.bgcPaymentStatus === 'PAID' ||
           (c.paymentPlan?.installments || []).some((i) => i.status === 'PAID')) &&
          c.status !== 'DRAFT'
      );
    }
    return candidates;
  }, [candidates, currentUser.role]);

  // Active Joining Date Reminders
  const activeJoiningReminders = useMemo(() => {
    return joiningDateReminders.filter((r) => r.status === 'ACTIVE');
  }, [joiningDateReminders]);

  // Handler: Save PO / BGC Form as Draft
  const handleSaveDraft = (data: Partial<CandidateRecord>) => {
    if (data.id) {
      updateAndPersistCandidates((prev) =>
        prev.map((c) => {
          if (c.id !== data.id) return c;
          return {
            ...c,
            ...data,
            updatedAt: new Date().toISOString(),
          } as CandidateRecord;
        })
      );
      setEditingDraft(null);
      return;
    }

    const newDraft: CandidateRecord = {
      id: `cand-${Date.now().toString(36)}`,
      candidateName: data.candidateName || 'Draft Candidate',
      personalEmail: data.personalEmail || '',
      personalPhone: data.personalPhone || '',
      salesPerson: data.salesPerson || '',
      teamLead: data.teamLead || 'Rudra',
      jobRole: data.jobRole || 'Consultant',
      endClient: (data.clientEmployerName && data.clientEmployerName !== 'Client US' && data.clientEmployerName !== 'NetBounce Client')
        ? data.clientEmployerName
        : (data.endClient && data.endClient !== 'Client US' && data.endClient !== 'NetBounce Client' ? data.endClient : ''),
      poMonth: data.poMonth || 'November 2026',
      annualIncome: data.annualIncome ?? 0,
      upfrontAmount: data.upfrontAmount ?? 0,
      bgcOfferStatus: data.bgcOfferStatus || 'INITIATED',
      joiningDateEndClient: data.joiningDateEndClient || '',
      finalAgreedPaymentCondition: data.finalAgreedPaymentCondition || '',
      numberOfInstallments: data.totalSlotNumber ?? (data.bgcSlots ? data.bgcSlots.length : 0),
      remarks: data.remarks || 'Draft saved by compliance manager.',
      status: 'DRAFT',
      createdBy: currentUser.id,
      createdByName: currentUser.name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      // 20 BGC Fields
      poType: data.poType || '1 st',
      bgcOfferAmount: data.bgcOfferAmount ?? 2500,
      onOfferPaymentDate: data.onOfferPaymentDate || '',
      totalSlotAmount: data.totalSlotAmount ?? 0,
      totalSlotNumber: data.totalSlotNumber ?? (data.bgcSlots ? data.bgcSlots.length : 0),
      bgcDoneBy: data.bgcDoneBy || '',
      clientEmployerName: (data.clientEmployerName && data.clientEmployerName !== 'Client US' && data.clientEmployerName !== 'NetBounce Client')
        ? data.clientEmployerName
        : '',
      bgcCompanyName: (data.bgcCompanyName && data.bgcCompanyName !== 'NetBounce Corp' && data.bgcCompanyName !== 'NetBounce Verification Corp') ? data.bgcCompanyName : '',
      bgcStartDate: data.bgcStartDate || '',
      emailReferenceGiven: data.emailReferenceGiven || 'Yes',
      phoneReferenceGiven: data.phoneReferenceGiven || 'Yes',
      bgcEndDate: data.bgcEndDate || '',
      isOneShotPayment: data.isOneShotPayment || false,
      bgcSlots: data.bgcSlots,
      bgcOfferSplits: data.bgcOfferSplits,
      bgcPaymentStatus: data.bgcPaymentStatus || (data.bgcOfferStatus === 'CLEARED' ? 'PAID' : 'PENDING'),
      bgcPaymentProofName: data.bgcPaymentProofName,
      bgcPaymentProofDataUrl: data.bgcPaymentProofDataUrl,
      bgcPaymentProofSize: data.bgcPaymentProofSize,
      bgcPaymentProofType: data.bgcPaymentProofType,
      bgcPaymentPaidDate: data.bgcPaymentPaidDate || (data.bgcOfferStatus === 'CLEARED' ? new Date().toISOString().split('T')[0] : undefined),
      bgcPaymentRemarks: data.bgcPaymentRemarks,
    };

    updateAndPersistCandidates((prev) => [newDraft, ...prev]);
    setEditingDraft(null);
  };

  // Handler: Submit PO / BGC Form (Atomic Transition to SUBMITTED + Auto-Handoff)
  const handleSubmitPoForm = (data: Partial<CandidateRecord>) => {
    const joiningDate = data.joiningDateEndClient || new Date().toISOString().split('T')[0];
    const totalPayableAmount = data.totalSlotAmount !== undefined ? data.totalSlotAmount : (data.annualIncome ? data.annualIncome * 0.08 : 0);
    const targetId = data.id || `cand-${Date.now().toString(36)}`;

    // Build installments based on custom slots from BGC Form or One-Shot
    let installments: Installment[] = [];
    if (data.isOneShotPayment) {
      if (totalPayableAmount > 0) {
        installments = generateOneShotInstallment(totalPayableAmount, joiningDate);
      }
    } else if (data.bgcSlots !== undefined) {
      installments = data.bgcSlots.map((s) => ({
        id: `inst-${targetId}-${s.number}`,
        number: s.number,
        tier: 'STANDARD' as const,
        amount: s.amount,
        dueDate: s.dueDate || joiningDate,
        dueDateIsManual: true,
        status: 'PENDING' as const,
        reminderStatus: 'SCHEDULED' as const,
      }));
    } else if (data.totalSlotNumber === 0 || totalPayableAmount === 0) {
      installments = [];
    } else {
      const count = data.totalSlotNumber ?? (data.numberOfInstallments || 4);
      installments = generateStandardInstallments(totalPayableAmount, count, joiningDate, 30);
    }

    const count = installments.length;

    const newSubmittedCandidate: CandidateRecord = {
      id: targetId,
      candidateName: data.candidateName!,
      personalEmail: data.personalEmail!,
      personalPhone: data.personalPhone!,
      marketingEmail: data.marketingEmail,
      marketingPhone: data.marketingPhone,
      marketingStartDate: data.marketingStartDate,
      marketingEndDate: data.marketingEndDate,
      interviewSupportTaken: data.interviewSupportTaken,
      salesPerson: data.salesPerson!,
      recruiter: data.recruiter,
      manager: data.manager,
      teamLead: data.teamLead || 'Rudra',
      seniorRecruiter: data.seniorRecruiter,
      jobRole: data.jobRole || 'Consultant',
      jobLocation: data.jobLocation,
      endClient: (data.clientEmployerName && data.clientEmployerName !== 'Client US' && data.clientEmployerName !== 'NetBounce Client')
        ? data.clientEmployerName
        : (data.endClient && data.endClient !== 'Client US' && data.endClient !== 'NetBounce Client' ? data.endClient : ''),
      implementationPartner: data.implementationPartner,
      poMonth: data.poMonth || 'November 2026',
      packageRate: data.packageRate,
      annualIncome: data.annualIncome ?? (totalPayableAmount * 12.5),
      upfrontAmount: data.upfrontAmount ?? 0,
      bgcOfferStatus: data.bgcOfferStatus || 'INITIATED',
      joiningDateEndClient: joiningDate,
      joiningDateCompany: data.joiningDateCompany,
      agreementEndPercentMonths: data.agreementEndPercentMonths,
      finalAgreedPaymentCondition: data.finalAgreedPaymentCondition || (count > 0 ? `$${totalPayableAmount.toLocaleString()} in ${count} installments` : 'No installment payment scheduled'),
      numberOfInstallments: count,
      remarks: data.remarks || 'BGC / PO Record submitted. Payment schedule auto-generated.',
      status: 'SUBMITTED',
      createdBy: currentUser.id,
      createdByName: currentUser.name,
      submittedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      // 20 BGC Fields
      poType: data.poType || '1 st',
      bgcOfferAmount: data.bgcOfferAmount ?? 2500,
      onOfferPaymentDate: data.onOfferPaymentDate || '',
      totalSlotAmount: totalPayableAmount,
      totalSlotNumber: count,
      bgcDoneBy: data.bgcDoneBy || '',
      clientEmployerName: (data.clientEmployerName && data.clientEmployerName !== 'Client US' && data.clientEmployerName !== 'NetBounce Client')
        ? data.clientEmployerName
        : '',
      bgcCompanyName: (data.bgcCompanyName && data.bgcCompanyName !== 'NetBounce Corp' && data.bgcCompanyName !== 'NetBounce Verification Corp') ? data.bgcCompanyName : '',
      bgcStartDate: data.bgcStartDate || '',
      emailReferenceGiven: data.emailReferenceGiven || 'Yes',
      phoneReferenceGiven: data.phoneReferenceGiven || 'Yes',
      bgcEndDate: data.bgcEndDate || '',
      isOneShotPayment: data.isOneShotPayment || false,
      bgcSlots: data.bgcSlots,
      bgcOfferSplits: data.bgcOfferSplits,
      bgcPaymentStatus: data.bgcPaymentStatus || (data.bgcOfferStatus === 'CLEARED' ? 'PAID' : 'PENDING'),
      bgcPaymentProofName: data.bgcPaymentProofName,
      bgcPaymentProofDataUrl: data.bgcPaymentProofDataUrl,
      bgcPaymentProofSize: data.bgcPaymentProofSize,
      bgcPaymentProofType: data.bgcPaymentProofType,
      bgcPaymentPaidDate: data.bgcPaymentPaidDate || (data.bgcOfferStatus === 'CLEARED' ? new Date().toISOString().split('T')[0] : undefined),
      bgcPaymentRemarks: data.bgcPaymentRemarks,
      paymentPlan: {
        id: `plan-${Date.now().toString(36)}`,
        candidateId: targetId,
        totalPayable: totalPayableAmount,
        currency: 'USD',
        installmentCount: count,
        cycleGapDays: 30,
        isOneShot: !!data.isOneShotPayment,
        planType: data.isOneShotPayment ? 'STANDARD_4' : 'STANDARD_4',
        installments,
      },
    };

    updateAndPersistCandidates((prev) => {
      const existingCandidate = prev.find((c) => c.id === targetId);
      if (existingCandidate) {
        const updatedCandidate: CandidateRecord = {
          ...existingCandidate,
          ...newSubmittedCandidate,
          createdAt: existingCandidate.createdAt || newSubmittedCandidate.createdAt,
          createdBy: existingCandidate.createdBy || newSubmittedCandidate.createdBy,
          createdByName: existingCandidate.createdByName || newSubmittedCandidate.createdByName,
          submittedAt: existingCandidate.submittedAt || newSubmittedCandidate.submittedAt,
          updatedAt: new Date().toISOString(),
        };

        // If candidate already had paymentPlan with paid installments, preserve paid statuses
        if (existingCandidate.paymentPlan?.installments && updatedCandidate.paymentPlan?.installments) {
          const paidMap = new Map(
            existingCandidate.paymentPlan.installments
              .filter((i) => i.status === 'PAID')
              .map((i) => [i.number, i])
          );
          if (paidMap.size > 0) {
            updatedCandidate.paymentPlan.installments = updatedCandidate.paymentPlan.installments.map((inst) => {
              const paid = paidMap.get(inst.number);
              if (paid) {
                return {
                  ...inst,
                  status: 'PAID' as const,
                  paidDate: paid.paidDate,
                  netCollectedAmount: paid.netCollectedAmount,
                  invoiceNumber: paid.invoiceNumber,
                  invoiceStatus: paid.invoiceStatus,
                };
              }
              return inst;
            });
          }
        }

        return prev.map((c) => (c.id === targetId ? updatedCandidate : c));
      }
      return [newSubmittedCandidate, ...prev];
    });

    setEditingDraft(null);

    // Record audit entry
    const newAudit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId: newSubmittedCandidate.id,
      candidateName: newSubmittedCandidate.candidateName,
      field: 'Lifecycle Status & Payment Plan',
      oldValue: data.id ? 'DRAFT' : 'NEW_PROSPECT',
      newValue: `SUBMITTED (${count} installments generated)`,
      remark: 'Candidate BGC / PO Form submitted with 20 fields verified. Auto-handed to Accounts.',
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // Handler: Delete Candidate (Instantly removes from local state, localStorage, and Supabase cloud DB)
  const handleDeleteCandidate = (candidateId: string) => {
    updateAndPersistCandidates((prev) => prev.filter((c) => c.id !== candidateId));
  };

  // Handler: Collect Payment directly from Ledger
  const handleCollectPayment = (cand: CandidateRecord) => {
    const unpaid = cand.paymentPlan?.installments.find((i) => i.status !== 'PAID');
    if (unpaid) {
      setSelectedCandidate(cand);
      setSelectedInstallment(unpaid);
      setIsMarkPaidModalOpen(true);
    } else {
      setSelectedCandidate(cand);
      setIsCandidateDetailModalOpen(true);
    }
  };

  // Handler: Confirm BGC Payment Settlement (Compliance Desk with Mandatory Remark & Proof)
  const handleConfirmBgcPayment = (
    candidateId: string,
    paidDate: string,
    remarks: string,
    proofFile?: { name: string; dataUrl: string; size: string; type: string }
  ) => {
    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidateId) return c;
        return {
          ...c,
          bgcPaymentStatus: 'PAID',
          bgcOfferStatus: 'CLEARED',
          bgcPaymentPaidDate: paidDate,
          bgcPaymentRemarks: remarks,
          bgcPaymentProofName: proofFile?.name,
          bgcPaymentProofDataUrl: proofFile?.dataUrl,
          bgcPaymentProofSize: proofFile?.size,
          bgcPaymentProofType: proofFile?.type,
          bgcPaymentVerifiedBy: currentUser.id,
          bgcPaymentVerifiedByName: currentUser.name,
          bgcPaymentVerifiedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      })
    );

    setSelectedCandidate((prev) => {
      if (!prev || prev.id !== candidateId) return prev;
      return {
        ...prev,
        bgcPaymentStatus: 'PAID',
        bgcOfferStatus: 'CLEARED',
        bgcPaymentPaidDate: paidDate,
        bgcPaymentRemarks: remarks,
        bgcPaymentProofName: proofFile?.name,
        bgcPaymentProofDataUrl: proofFile?.dataUrl,
        bgcPaymentProofSize: proofFile?.size,
        bgcPaymentProofType: proofFile?.type,
        bgcPaymentVerifiedBy: currentUser.id,
        bgcPaymentVerifiedByName: currentUser.name,
        bgcPaymentVerifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });

    const cand = candidates.find((c) => c.id === candidateId);
    const newAudit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId,
      candidateName: cand?.candidateName || 'Candidate',
      field: 'BGC Payment Clearance',
      oldValue: 'PENDING',
      newValue: `PAID & VERIFIED (Proof: ${proofFile?.name || 'Attached'})`,
      remark: remarks,
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // Handler: Mark Installment Paid & Record Deductions
  const handleMarkPaid = (
    candidateId: string,
    installmentId: string,
    paidDate: string,
    deductionData?: DeductionRecord
  ) => {
    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidateId || !c.paymentPlan) return c;

        const updatedInstallments = c.paymentPlan.installments.map((inst) => {
          if (inst.id !== installmentId) return inst;
          const net = deductionData ? Math.max(0, inst.amount - deductionData.amount) : inst.amount;
          return {
            ...inst,
            status: 'PAID' as const,
            paidDate,
            reminderStatus: 'CANCELLED' as const,
            invoiceStatus: 'PAID' as const,
            deduction: deductionData,
            netCollectedAmount: net,
          };
        });

        // Check if all installments are now paid
        const allPaid = updatedInstallments.every((i) => i.status === 'PAID');
        const nextStatus = allPaid ? ('CLOSED' as const) : c.status;

        // Deductions & Referral tracking
        const newDeductions = deductionData ? [deductionData, ...(c.deductions || [])] : c.deductions;
        let refTotal = c.referralBonusTotal || (deductionData?.totalReferralBonus || 0);
        let refAllocated = (c.referralBonusAllocated || 0) + (deductionData?.amount || 0);
        let refRemaining = Math.max(0, refTotal - refAllocated);

        return {
          ...c,
          status: nextStatus,
          remarks: allPaid ? 'All installments settled. Account closed.' : c.remarks,
          updatedAt: new Date().toISOString(),
          deductions: newDeductions,
          referralBonusTotal: refTotal > 0 ? refTotal : undefined,
          referralBonusAllocated: refAllocated > 0 ? refAllocated : undefined,
          referralBonusRemaining: refTotal > 0 ? refRemaining : undefined,
          paymentPlan: {
            ...c.paymentPlan,
            installments: updatedInstallments,
          },
        };
      })
    );

    setSelectedCandidate((prev) => {
      if (!prev || prev.id !== candidateId || !prev.paymentPlan) return prev;
      const updatedInstallments = prev.paymentPlan.installments.map((inst) => {
        if (inst.id !== installmentId) return inst;
        const net = deductionData ? Math.max(0, inst.amount - deductionData.amount) : inst.amount;
        return {
          ...inst,
          status: 'PAID' as const,
          paidDate,
          reminderStatus: 'CANCELLED' as const,
          invoiceStatus: 'PAID' as const,
          deduction: deductionData,
          netCollectedAmount: net,
        };
      });
      const allPaid = updatedInstallments.every((i) => i.status === 'PAID');
      const newDeductions = deductionData ? [deductionData, ...(prev.deductions || [])] : prev.deductions;
      let refTotal = prev.referralBonusTotal || (deductionData?.totalReferralBonus || 0);
      let refAllocated = (prev.referralBonusAllocated || 0) + (deductionData?.amount || 0);
      let refRemaining = Math.max(0, refTotal - refAllocated);

      return {
        ...prev,
        status: allPaid ? ('CLOSED' as const) : prev.status,
        deductions: newDeductions,
        referralBonusTotal: refTotal > 0 ? refTotal : undefined,
        referralBonusAllocated: refAllocated > 0 ? refAllocated : undefined,
        referralBonusRemaining: refTotal > 0 ? refRemaining : undefined,
        paymentPlan: {
          ...prev.paymentPlan,
          installments: updatedInstallments,
        },
      };
    });

    // Audit Entry
    if (selectedCandidate && selectedInstallment) {
      let auditRemark = `Recorded receipt of $${selectedInstallment.amount.toLocaleString()} payment.`;
      if (deductionData) {
        if (deductionData.type === 'REFERRAL_BONUS') {
          auditRemark = `Payment collected with Referral Bonus deduction: -$${deductionData.amount.toLocaleString()}. Salesperson: ${deductionData.salesPerson}, Referees: ${deductionData.refereeNames.join(', ')}. Net: $${Math.max(0, selectedInstallment.amount - deductionData.amount)}. ${deductionData.remarks}`;
        } else {
          auditRemark = `Payment collected with ${deductionData.type.replace('_', ' ')} deduction: -$${deductionData.amount.toLocaleString()}. ${deductionData.remarks}`;
        }
      }

      const newAudit: AuditEntry = {
        id: `aud-${Date.now().toString(36)}`,
        candidateId,
        candidateName: selectedCandidate.candidateName,
        field: `Installment #${selectedInstallment.number} Payment`,
        oldValue: selectedInstallment.status,
        newValue: `PAID (on ${paidDate})`,
        remark: auditRemark,
        userId: currentUser.id,
        userName: currentUser.name,
        roleAtTime: currentUser.role,
        createdAt: new Date().toISOString(),
      };

      const candidateRecord = candidates.find((c) => c.id === candidateId);
      const remainingUnpaid = candidateRecord?.paymentPlan?.installments.filter(
        (i) => i.id !== installmentId && i.status !== 'PAID'
      ).length;

      if (remainingUnpaid === 0) {
        const closedAudit: AuditEntry = {
          id: `aud-closed-${Date.now().toString(36)}`,
          candidateId,
          candidateName: selectedCandidate.candidateName,
          field: 'Candidate Account Status',
          oldValue: 'SUBMITTED',
          newValue: 'CLOSED',
          remark: 'All installments fully paid and reconciled. Account automatically marked CLOSED.',
          userId: currentUser.id,
          userName: currentUser.name,
          roleAtTime: currentUser.role,
          createdAt: new Date().toISOString(),
        };
        setAuditEntries((prev) => [closedAudit, newAudit, ...prev]);
      } else {
        setAuditEntries((prev) => [newAudit, ...prev]);
      }
    }
  };

  // Handler: Update Joining Date
  const handleUpdateJoiningDate = (candidateId: string, newDate: string) => {
    const cand = candidates.find((c) => c.id === candidateId);
    const oldDate = cand?.joiningDateEndClient || 'Pending';

    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidateId) return c;
        return {
          ...c,
          joiningDateEndClient: newDate,
          joiningDateStatus: 'SET',
          joiningDateUpdatedBy: currentUser.id,
          joiningDateUpdatedByName: currentUser.name,
          joiningDateUpdatedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      })
    );

    setSelectedCandidate((prev) => {
      if (!prev || prev.id !== candidateId) return prev;
      return {
        ...prev,
        joiningDateEndClient: newDate,
        joiningDateStatus: 'SET',
        joiningDateUpdatedBy: currentUser.id,
        joiningDateUpdatedByName: currentUser.name,
        joiningDateUpdatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });

    // Two-way sync: if this candidate is a PO intake mirror, push the joining
    // date back to the source PO record so the Marketing Manager stays in sync.
    if (cand?.poRecordId) {
      const poId = cand.poRecordId;
      const poNowIso = new Date().toISOString();
      void persistPoRecords(
        poRecords.map((r) => {
          if (r.id !== poId) return r;
          return {
            ...r,
            dateOfJoining: newDate,
            joiningDateUpdatedBy: currentUser.name,
            joiningDateUpdatedAt: poNowIso,
            version: r.version + 1,
            updatedAt: poNowIso,
            auditTrail: [
              ...r.auditTrail,
              {
                logId: `poa-${Date.now().toString(36)}-joining`,
                poId: r.id,
                actorUserId: currentUser.id,
                actorName: currentUser.name,
                actorRole: currentUser.role,
                actionType: 'UPDATE_JOINING_DATE' as const,
                fieldChanged: 'dateOfJoining',
                oldValue: r.dateOfJoining || '',
                newValue: newDate,
                timestamp: poNowIso,
              },
            ],
          };
        })
      );
    }

    // Automatically resolve any active joining date reminder for this candidate
    setJoiningDateReminders((prev) =>
      prev.map((r) =>
        r.candidateId === candidateId && r.status === 'ACTIVE'
          ? { ...r, status: 'RESOLVED', resolvedAt: new Date().toISOString() }
          : r
      )
    );

    // Audit log
    const audit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId,
      candidateName: cand?.candidateName || 'Candidate',
      field: 'Joining Date',
      oldValue: oldDate,
      newValue: newDate,
      remark: `Joining date set to ${newDate}. Any pending dashboard reminders automatically resolved.`,
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [audit, ...prev]);
  };

  // Handler: Mark Joining Date as To Be Updated
  const handleMarkJoiningDatePending = (candidateId: string) => {
    const cand = candidates.find((c) => c.id === candidateId);
    if (!cand) return;

    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidateId) return c;
        return {
          ...c,
          joiningDateStatus: 'TO_BE_UPDATED',
          joiningDateUpdatedBy: currentUser.id,
          joiningDateUpdatedByName: currentUser.name,
          joiningDateUpdatedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      })
    );

    setSelectedCandidate((prev) => {
      if (!prev || prev.id !== candidateId) return prev;
      return {
        ...prev,
        joiningDateStatus: 'TO_BE_UPDATED',
        joiningDateUpdatedBy: currentUser.id,
        joiningDateUpdatedByName: currentUser.name,
        joiningDateUpdatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });

    // Create persistent reminder if one does not already exist
    setJoiningDateReminders((prev) => {
      const exists = prev.some((r) => r.candidateId === candidateId && r.status === 'ACTIVE');
      if (exists) return prev;
      const newRem: JoiningDateReminder = {
        id: `jrem-${candidateId}-${Date.now().toString(36)}`,
        candidateId,
        candidateName: cand.candidateName,
        message: "Joining Date Pending – Please update the candidate's joining date.",
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        createdBy: currentUser.id,
        createdByName: currentUser.name,
      };
      return [newRem, ...prev];
    });

    // Audit log
    const audit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId,
      candidateName: cand.candidateName,
      field: 'Joining Date Status',
      oldValue: cand.joiningDateStatus || 'Initial',
      newValue: 'TO_BE_UPDATED',
      remark: 'Marked joining date as pending. Persistent reminder generated for dashboard.',
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [audit, ...prev]);
  };

  // Handler: Unmark Paid (Admin Only with Mandatory Remark)
  const handleUnmarkPaid = (candidate: CandidateRecord, inst: Installment) => {
    const remark = prompt('Admin override: Enter mandatory remark to unmark paid installment:');
    if (!remark || remark.trim().length < 5) {
      alert('A mandatory remark of at least 5 characters is required to unmark payment.');
      return;
    }

    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidate.id || !c.paymentPlan) return c;
        const updated = c.paymentPlan.installments.map((i) => {
          if (i.id !== inst.id) return i;
          return {
            ...i,
            status: 'PENDING' as const,
            paidDate: undefined,
            reminderStatus: 'SCHEDULED' as const,
          };
        });
        return {
          ...c,
          status: 'SUBMITTED',
          paymentPlan: { ...c.paymentPlan, installments: updated },
        };
      })
    );

    const newAudit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId: candidate.id,
      candidateName: candidate.candidateName,
      field: `Installment #${inst.number} Status`,
      oldValue: 'PAID',
      newValue: 'PENDING (Unmarked)',
      remark: remark.trim(),
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // Handler: Edit Installment Date or Amount (Mandatory Remark)
  const handleSaveEditInstallment = (
    candidateId: string,
    installmentId: string,
    newAmount: number,
    newDueDate: string,
    remark: string
  ) => {
    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidateId || !c.paymentPlan) return c;

        const updatedInstallments = c.paymentPlan.installments.map((inst) => {
          if (inst.id !== installmentId) return inst;
          const isDateChanged = inst.dueDate !== newDueDate;
          const reminderDate = calculateReminderDate(newDueDate);

          return {
            ...inst,
            amount: newAmount,
            dueDate: newDueDate,
            dueDateIsManual: true,
            reminderScheduledFor: `${reminderDate}T09:00:00+05:30`,
            reminderStatus: isDateChanged ? ('RESCHEDULED' as const) : inst.reminderStatus,
          };
        });

        return {
          ...c,
          remarks: remark,
          updatedAt: new Date().toISOString(),
          paymentPlan: {
            ...c.paymentPlan,
            installments: updatedInstallments,
          },
        };
      })
    );

    // Record Audit Entry
    if (selectedCandidate && selectedInstallment) {
      const newAudit: AuditEntry = {
        id: `aud-${Date.now().toString(36)}`,
        candidateId,
        candidateName: selectedCandidate.candidateName,
        field: `Installment #${selectedInstallment.number} Amount & Date`,
        oldValue: `$${selectedInstallment.amount} (Due: ${selectedInstallment.dueDate})`,
        newValue: `$${newAmount} (Due: ${newDueDate})`,
        remark,
        userId: currentUser.id,
        userName: currentUser.name,
        roleAtTime: currentUser.role,
        createdAt: new Date().toISOString(),
      };
      setAuditEntries((prev) => [newAudit, ...prev]);
    }
  };

  // Handler: Apply Custom Payment Window (2-3 Upfront + 5-6 Remaining Split)
  const handleApplyCustomPlan = (
    candidateId: string,
    onOfferCount: number,
    remainingCount: number,
    remark: string
  ) => {
    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidateId || !c.paymentPlan) return c;

        const totalPayable = c.paymentPlan.totalPayable;
        const upfrontAmount = c.upfrontAmount;

        const newInstallments = generateCustomSplitInstallments(
          totalPayable,
          upfrontAmount,
          onOfferCount,
          remainingCount,
          c.joiningDateEndClient,
          c.paymentPlan.cycleGapDays
        );

        return {
          ...c,
          numberOfInstallments: newInstallments.length,
          remarks: remark,
          updatedAt: new Date().toISOString(),
          paymentPlan: {
            ...c.paymentPlan,
            installmentCount: newInstallments.length,
            planType: 'SPLIT_OFFER_REMAINING',
            onOfferCount,
            remainingCount,
            installments: newInstallments,
          },
        };
      })
    );

    // Record Audit Entry
    if (selectedCandidate) {
      const newAudit: AuditEntry = {
        id: `aud-${Date.now().toString(36)}`,
        candidateId,
        candidateName: selectedCandidate.candidateName,
        field: 'Custom Payment Schedule',
        oldValue: `${selectedCandidate.paymentPlan?.installmentCount || 4} parts standard`,
        newValue: `${onOfferCount} On-Offer + ${remainingCount} Remaining Monthly Parts`,
        remark,
        userId: currentUser.id,
        userName: currentUser.name,
        roleAtTime: currentUser.role,
        createdAt: new Date().toISOString(),
      };
      setAuditEntries((prev) => [newAudit, ...prev]);
    }
  };

  // Handler: One-Shot Payment Toggle
  const handleToggleOneShot = (candidate: CandidateRecord) => {
    const isCurrentlyOneShot = candidate.paymentPlan?.isOneShot || false;
    const remark = prompt(
      isCurrentlyOneShot
        ? 'Enter mandatory remark to revert from one-shot to standard installments:'
        : 'Enter mandatory remark to switch candidate to one-shot lump sum payment:'
    );

    if (!remark || remark.trim().length < 5) {
      alert('A mandatory remark of at least 5 characters is required for one-shot modifications.');
      return;
    }

    updateAndPersistCandidates((prev) =>
      prev.map((c) => {
        if (c.id !== candidate.id || !c.paymentPlan) return c;

        const total = c.paymentPlan.totalPayable;
        const newInstallments = isCurrentlyOneShot
          ? generateStandardInstallments(total, 4, c.joiningDateEndClient, 30)
          : generateOneShotInstallment(total, c.joiningDateEndClient);

        return {
          ...c,
          remarks: remark.trim(),
          updatedAt: new Date().toISOString(),
          paymentPlan: {
            ...c.paymentPlan,
            isOneShot: !isCurrentlyOneShot,
            installmentCount: newInstallments.length,
            installments: newInstallments,
          },
        };
      })
    );

    const newAudit: AuditEntry = {
      id: `aud-${Date.now().toString(36)}`,
      candidateId: candidate.id,
      candidateName: candidate.candidateName,
      field: 'Payment Mode',
      oldValue: isCurrentlyOneShot ? 'One-Shot' : 'Installments',
      newValue: isCurrentlyOneShot ? 'Standard 4 Installments' : 'One-Shot Single Payment',
      remark: remark.trim(),
      userId: currentUser.id,
      userName: currentUser.name,
      roleAtTime: currentUser.role,
      createdAt: new Date().toISOString(),
    };
    setAuditEntries((prev) => [newAudit, ...prev]);
  };

  // Handler: Generate MCP Invoice & Redirect to DocSign Dashboard
  const handleGenerateInvoice = (candidate: CandidateRecord, inst?: Installment) => {
    const invoiceType = inst ? 'INSTALLMENT' : 'ON_OFFER';
    const newInvoice = generateMcpInvoice(
      candidate,
      inst,
      invoiceType,
      currentUser.id,
      currentUser.name
    );

    setInvoices((prev) => [newInvoice, ...prev]);

    // Update candidate installment row with invoice reference
    if (inst) {
      updateAndPersistCandidates((prev) =>
        prev.map((c) => {
          if (c.id !== candidate.id || !c.paymentPlan) return c;
          const updated = c.paymentPlan.installments.map((i) => {
            if (i.id !== inst.id) return i;
            return {
              ...i,
              invoiceNumber: newInvoice.invoiceNumber,
              invoiceStatus: newInvoice.status,
            };
          });
          return {
            ...c,
            paymentPlan: {
              ...c.paymentPlan,
              installments: updated,
            },
          };
        })
      );
    }

    // Direct redirect to NetBounce DocSign Dashboard
    const docsignUrl = 'https://netbounceplacement-docsign.vercel.app/dashboard';
    if (typeof window !== 'undefined') {
      const opened = window.open(docsignUrl, '_blank');
      if (!opened || opened.closed || typeof opened.closed === 'undefined') {
        window.location.href = docsignUrl;
      }
    }
  };

  // Prevent hydration flash before reading persisted localStorage session
  if (!mounted) {
    return (
      <div className="min-h-screen w-full bg-[#070b14] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        availableUsers={users}
        onSubmit={async ({ email, password }) => {
          const cleanEmail = email.trim().toLowerCase();
          // Always pull freshest user list from Cloud DB so any browser/device sees updated credentials
          const freshUsers = (await syncUsersFromDb()) || users;
          const matched = freshUsers.find((u) => {
            const uEmail = u.email.trim().toLowerCase();
            return uEmail === cleanEmail && u.password === password;
          });
          if (!matched) {
            throw new Error("Invalid email or password. Please verify your credentials.");
          }
          if (matched.status === 'INACTIVE') {
            throw new Error('This user account has been deactivated by Admin.');
          }
          setCurrentUser(matched);
          setIsAuthenticated(true);
          if (matched.role === 'MARKETING_MANAGER') {
            setCurrentTab('po-hub');
          }
          try {
            localStorage.setItem('nb_bgc_is_authenticated', 'true');
            localStorage.setItem('nb_bgc_current_user', JSON.stringify(matched));
          } catch (e) {}
        }}
        onGoogleSignIn={async () => {
          const adminUser = users.find((u) => u.role === 'ADMIN') || users[0];
          setCurrentUser(adminUser);
          setIsAuthenticated(true);
          try {
            localStorage.setItem('nb_bgc_is_authenticated', 'true');
            localStorage.setItem('nb_bgc_current_user', JSON.stringify(adminUser));
          } catch (e) {}
        }}
      />
    );
  }

  return (
    <ParallaxContainer theme={theme}>
      <div className="flex h-screen w-full overflow-hidden bg-transparent">
        {/* Full-Height Left Sidebar: Spans 100% from Top to Bottom */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          userRole={currentUser.role}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onLogOut={() => {
            setIsAuthenticated(false);
            try {
              localStorage.setItem('nb_bgc_is_authenticated', 'false');
            } catch (e) {}
          }}
          onOpenNewPoModal={() => {
            setEditingDraft(null);
            setIsNewPoModalOpen(true);
          }}
          onOpenReportsModal={() => setIsReportsModalOpen(true)}
          onOpenAuditModal={() => setIsAuditModalOpen(true)}
          pendingCount={overdueCount}
        />

        {/* Right Content Area: 3D Cylindrical Roll Container */}
        <div
          style={{ perspective: 1200 }}
          className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden"
        >
          <motion.div
            key={`cylinder-roll-${theme}`}
            initial={{ rotateX: -360, scale: 0.94, opacity: 0.85 }}
            animate={{ rotateX: 0, scale: 1, opacity: 1 }}
            transition={{
              duration: 0.72,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{
              transformStyle: 'preserve-3d',
              transformOrigin: '50% 50% -80px',
            }}
            className="flex-1 flex flex-col h-screen min-w-0 overflow-y-auto"
          >
            {/* Top Header with Glass Translucency */}
            <div
              className={`px-6 pt-4 backdrop-blur-xl sticky top-0 z-20 border-b transition-colors duration-300 ${
                theme === 'dark'
                  ? 'bg-slate-900/60 border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
                  : 'bg-white/40 border-white/60 shadow-[0_4px_20px_rgba(24,39,75,0.02)]'
              }`}
            >
              <Header
                currentTab={currentTab}
                onSelectTab={setCurrentTab}
                userRole={currentUser.role}
                currentUser={currentUser}
                onChangeRole={handleRoleChange}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onOpenNewPoModal={() => {
                  setEditingDraft(null);
                  setIsNewPoModalOpen(true);
                }}
                onOpenAuditModal={() => setIsAuditModalOpen(true)}
              />
            </div>

            {/* Content Canvas */}
            <main className="flex-1 p-6 space-y-6">
              {/* Active Joining Date Reminders Alert Banner (Hidden on User Management & MM Desk) */}
              {currentTab !== 'users' && currentUser.role !== 'MARKETING_MANAGER' && activeJoiningReminders.length > 0 && (
                <div className="bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border border-amber-300 dark:border-amber-500/40 rounded-2xl p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-amber-600 animate-pulse" />
                      <span className="font-extrabold text-xs text-amber-950 dark:text-amber-200">
                        Joining Date Action Required ({activeJoiningReminders.length} Pending)
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      Persistent Reminder
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {activeJoiningReminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="bg-white/95 dark:bg-slate-800/90 p-3 rounded-xl border border-amber-200/90 dark:border-slate-700 flex items-center justify-between gap-3 shadow-xs"
                      >
                        <div className="min-w-0">
                          <strong className="text-xs text-slate-900 dark:text-white block truncate">{rem.candidateName}</strong>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 truncate">
                            Joining Date Pending – Please update the candidate&apos;s joining date.
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            const target = candidates.find(
                              (c) => c.id === rem.candidateId || c.candidateName.toLowerCase() === rem.candidateName.toLowerCase()
                            );
                            if (target) {
                              setSelectedCandidate(target);
                              setIsCandidateDetailModalOpen(true);
                            }
                          }}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-xs transition-all cursor-pointer flex-shrink-0"
                        >
                          Update Date <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top 4 Bento KPI Metric Cards (Hidden on User Management, MM Desk & Admin PO Desk) */}
              {currentTab !== 'users' &&
              currentTab !== 'po-hub' &&
              currentUser.role !== 'MARKETING_MANAGER' && (
                <MetricCards
                  totalPayable={totalPayable}
                  totalCollected={totalCollected}
                  pendingBalance={pendingBalance}
                  overdueCount={overdueCount}
                  userRole={currentUser.role}
                  countUpTrigger={countUpTrigger}
                  scopedCandidates={scopedForDashboard}
                />
              )}

            {/* Middle Section: Genie-Effect Animated Panels */}
            <AnimatePresence mode="wait">
              {currentUser.role === 'MARKETING_MANAGER' ||
              (currentUser.role === 'ADMIN' && currentTab === 'po-hub') ? (
                <motion.div
                  key="mm-po-hub-panel"
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } }}
                  exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
                  className="w-full"
                >
                  <MarketingManagerHub
                    currentUser={currentUser}
                    poRecords={scopedPoRecords}
                    readOnly={currentUser.role === 'ADMIN'}
                    onCreateRecord={handleCreatePoRecord}
                    onUpdateRecord={handleUpdatePoRecord}
                    onDeleteRecord={handleDeletePoRecord}
                    onSendToAccounts={handleSendPoToAccounts}
                  />
                </motion.div>
              ) : currentTab === 'users' && currentUser.role === 'ADMIN' ? (
                <motion.div
                  key="users-genie-panel"
                  initial={{
                    opacity: 0,
                    scale: 0.95,
                    y: 12,
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    transition: {
                      type: 'spring',
                      stiffness: 260,
                      damping: 22,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.95,
                    transition: {
                      duration: 0.2,
                    },
                  }}
                  className="w-full"
                >
                  <UserManagement
                    users={users}
                    currentUserId={currentUser.id}
                    onOpenAddUser={handleOpenAddUser}
                    onOpenEditUser={handleOpenEditUser}
                    onDeleteUser={handleDeleteUser}
                    onSwitchUser={(targetUser) => {
                      setCurrentUser(targetUser);
                      if (targetUser.role !== 'ADMIN') {
                        setCurrentTab('overview');
                      }
                    }}
                  />
                </motion.div>
              ) : currentTab === 'overview' ? (
                <motion.div
                  key="overview-genie-panel"
                  initial={{
                    opacity: 0,
                    scale: 0.82,
                    scaleY: 0.5,
                    transformOrigin: 'top left',
                    x: -24,
                    y: 12,
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    scaleY: 1,
                    transformOrigin: 'top left',
                    x: 0,
                    y: 0,
                    transition: {
                      type: 'spring',
                      stiffness: 260,
                      damping: 22,
                      mass: 0.9,
                      staggerChildren: 0.08,
                      delayChildren: 0.04,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.88,
                    scaleY: 0.6,
                    transformOrigin: 'top left',
                    x: -20,
                    transition: {
                      duration: 0.22,
                      ease: [0.4, 0, 1, 1],
                    },
                  }}
                  className="grid grid-cols-1 lg:grid-cols-3 gap-6"
                >
                  <motion.div
                    variants={{
                      initial: { opacity: 0, y: 24, scale: 0.94 },
                      animate: {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: { type: 'spring', stiffness: 280, damping: 24 },
                      },
                    }}
                  >
                    <CollectionGauge
                      collected={totalCollected}
                      total={totalPayable}
                      userRole={currentUser.role}
                      countUpTrigger={countUpTrigger}
                      scopedCandidates={scopedForDashboard}
                    />
                  </motion.div>
                  <motion.div
                    variants={{
                      initial: { opacity: 0, y: 24, scale: 0.94 },
                      animate: {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: { type: 'spring', stiffness: 280, damping: 24 },
                      },
                    }}
                  >
                    <CashFlowChart
                      candidates={candidates}
                      totalCollected={totalCollected}
                      totalPayable={totalPayable}
                      userRole={currentUser.role}
                      countUpTrigger={countUpTrigger}
                      scopedCandidates={scopedForDashboard}
                    />
                  </motion.div>
                  <motion.div
                    variants={{
                      initial: { opacity: 0, y: 24, scale: 0.94 },
                      animate: {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: { type: 'spring', stiffness: 280, damping: 24 },
                      },
                    }}
                  >
                    <OperationsCenter userRole={currentUser.role} />
                  </motion.div>
                </motion.div>
              ) : (
                <motion.div
                  key="ledger-genie-panel"
                  initial={{
                    opacity: 0,
                    scale: 0.82,
                    scaleY: 0.5,
                    transformOrigin: 'top left',
                    x: -24,
                    y: 12,
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    scaleY: 1,
                    transformOrigin: 'top left',
                    x: 0,
                    y: 0,
                    transition: {
                      type: 'spring',
                      stiffness: 260,
                      damping: 22,
                      mass: 0.9,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.88,
                    scaleY: 0.6,
                    transformOrigin: 'top left',
                    x: -20,
                    transition: {
                      duration: 0.22,
                      ease: [0.4, 0, 1, 1],
                    },
                  }}
                  className="w-full"
                >
                  <PaymentLedger
                    candidates={candidates}
                    userRole={currentUser.role}
                    currentUserId={currentUser.id}
                    searchQuery={searchQuery}
                    poRecords={poRecords}
                    onOpenCandidateDetail={(cand) => {
                      setSelectedCandidate(cand);
                      setIsCandidateDetailModalOpen(true);
                    }}
                    onOpenNewPoModal={() => {
                      setEditingDraft(null);
                      setIsNewPoModalOpen(true);
                    }}
                    onEditDraft={(cand) => {
                      setEditingDraft(cand);
                      setIsNewPoModalOpen(true);
                    }}
                    onDeleteCandidate={handleDeleteCandidate}
                    onCollectPayment={(cand) => {
                      setSelectedCandidate(cand);
                      if (currentUser.role === 'COMPLIANCE_MANAGER') {
                        setIsMarkBgcPaidModalOpen(true);
                      } else {
                        handleCollectPayment(cand);
                      }
                    }}
                    onViewProof={(dataUrl, title) => {
                      setProofViewer({ isOpen: true, title, dataUrl });
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </motion.div>
      </div>
    </div>

      {/* Modals & Dialogs: BGC Form (PO Detail Form for Admin, BGC Form for Compliance) */}
      <BgcFormModal
        isOpen={isNewPoModalOpen}
        onClose={() => {
          setIsNewPoModalOpen(false);
          setEditingDraft(null);
        }}
        initialData={editingDraft}
        onSaveDraft={handleSaveDraft}
        onSubmitForm={handleSubmitPoForm}
        formTitle={
          currentUser.role === 'ADMIN'
            ? 'PO Detail Form'
            : currentUser.role === 'MARKETING_MANAGER'
              ? 'BGC Form'
              : 'Compliance BGC Entry Form'
        }
        isMarketingManager={currentUser.role === 'MARKETING_MANAGER'}
        showPlacementIntake={currentUser.role === 'ADMIN'}
        formSubtitle={
          currentUser.role === 'ADMIN'
            ? 'Placement Order & Onboarding Master Ledger Record'
            : currentUser.role === 'MARKETING_MANAGER'
              ? 'Shared BGC record — Compliance reviews and verifies after you save'
              : 'Standard Background Verification & Onboarding Ledger Record'
        }
      />

      {/* Modals & Dialogs */}
      {(() => {
        const activeCandidate = candidates.find((c) => c.id === selectedCandidate?.id) || selectedCandidate;
        return (
          <>
            <CandidateDetailModal
              isOpen={isCandidateDetailModalOpen}
              onClose={() => setIsCandidateDetailModalOpen(false)}
              candidate={activeCandidate}
              userRole={currentUser.role}
              currentUserId={currentUser.id}
              poRecord={
                activeCandidate?.poRecordId
                  ? poRecords.find((r) => r.id === activeCandidate.poRecordId) || null
                  : null
              }
              onViewPoDocument={(dataUrl, title) => {
                setProofViewer({ isOpen: true, title, dataUrl });
              }}
              onMarkPaid={(cand, inst) => {
                setSelectedCandidate(cand);
                setSelectedInstallment(inst);
                setIsMarkPaidModalOpen(true);
              }}
              onEditInst={(cand, inst) => {
                setSelectedCandidate(cand);
                setSelectedInstallment(inst);
                setIsEditModalOpen(true);
              }}
              onOpenCustomWindow={(cand) => {
                setSelectedCandidate(cand);
                setIsCustomWindowOpen(true);
              }}
              onToggleOneShot={handleToggleOneShot}
              onGenerateInvoice={handleGenerateInvoice}
              onUnmarkPaid={handleUnmarkPaid}
              onSendReminder={(cand, inst) => {
                setSelectedCandidate(cand);
                setSelectedInstallment(inst);
                setIsSendReminderModalOpen(true);
              }}
              onViewProof={(dataUrl, title) => {
                setProofViewer({ isOpen: true, title, dataUrl });
              }}
              onUpdateJoiningDate={handleUpdateJoiningDate}
              onMarkJoiningDatePending={handleMarkJoiningDatePending}
              onOpenBgcDetail={(cand) => {
                setSelectedCandidate(cand);
                setIsBgcDetailModalOpen(true);
              }}
              onOpenMarkPaid={(cand) => {
                setSelectedCandidate(cand);
                setIsMarkBgcPaidModalOpen(true);
              }}
            />

            {activeCandidate && selectedInstallment && (
              <SendPaymentReminderModal
                isOpen={isSendReminderModalOpen}
                onClose={() => setIsSendReminderModalOpen(false)}
                candidate={activeCandidate}
                installment={selectedInstallment}
                currentUser={currentUser}
                onSuccess={() => {
                  updateAndPersistCandidates((prev) =>
                    prev.map((c) => {
                      if (c.id !== activeCandidate.id) return c;
                      const updatedInsts = c.paymentPlan?.installments?.map((inst) =>
                        inst.id === selectedInstallment.id
                          ? {
                              ...inst,
                              reminderStatus: 'SENT' as const,
                              reminderSentAt: new Date().toISOString(),
                            }
                          : inst
                      );
                      return {
                        ...c,
                        paymentPlan: c.paymentPlan
                          ? { ...c.paymentPlan, installments: updatedInsts || [] }
                          : undefined,
                      };
                    })
                  );
                }}
              />
            )}

            <MarkPaidModal
              isOpen={isMarkPaidModalOpen}
              onClose={() => setIsMarkPaidModalOpen(false)}
              candidate={activeCandidate}
              installment={selectedInstallment}
              onConfirmPaid={handleMarkPaid}
            />

            <EditDateAmountModal
              isOpen={isEditModalOpen}
              onClose={() => setIsEditModalOpen(false)}
              candidate={activeCandidate}
              installment={selectedInstallment}
              onSaveEdit={handleSaveEditInstallment}
            />

            <CustomPaymentWindowModal
              isOpen={isCustomWindowOpen}
              onClose={() => setIsCustomWindowOpen(false)}
              candidate={activeCandidate}
              onApplyCustomPlan={handleApplyCustomPlan}
            />

            {/* Dedicated BGC Candidate Detail Drawer (Compliance Desk: All 20 Fields A to Z) */}
            <BgcCandidateDetailModal
              isOpen={isBgcDetailModalOpen}
              onClose={() => setIsBgcDetailModalOpen(false)}
              candidate={activeCandidate}
              onOpenEdit={(cand) => {
                setIsBgcDetailModalOpen(false);
                setEditingDraft(cand);
                setIsNewPoModalOpen(true);
              }}
              onOpenMarkPaid={(cand) => {
                setSelectedCandidate(cand);
                setIsMarkBgcPaidModalOpen(true);
              }}
              onViewProof={(dataUrl, title) => {
                setProofViewer({ isOpen: true, title, dataUrl });
              }}
              onOpenLedgerDetail={(cand) => {
                setIsBgcDetailModalOpen(false);
                setSelectedCandidate(cand);
                setIsCandidateDetailModalOpen(true);
              }}
            />

            {/* Record BGC Payment Clearance Modal with Proof Upload & Remarks */}
            <MarkBgcPaidModal
              isOpen={isMarkBgcPaidModalOpen}
              onClose={() => setIsMarkBgcPaidModalOpen(false)}
              candidate={activeCandidate}
              onConfirmBgcPayment={handleConfirmBgcPayment}
            />

            {/* Proof Lightbox / Document Viewer */}
            <ProofViewerModal
              isOpen={proofViewer.isOpen}
              onClose={() => setProofViewer((prev) => ({ ...prev, isOpen: false }))}
              title={proofViewer.title}
              dataUrl={proofViewer.dataUrl}
            />
          </>
        );
      })()}

      <AuditTrailModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        auditEntries={auditEntries}
      />

      <ReportsModal
        isOpen={isReportsModalOpen}
        onClose={() => setIsReportsModalOpen(false)}
        candidates={candidates}
        auditEntries={auditEntries}
        userRole={currentUser.role}
      />

      {/* Admin User Management Modal (Root level for proper viewport backdrop) */}
      <UserModal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        mode={userModalMode}
        user={editingUser}
        users={users}
        onSave={handleSaveUserModal}
      />
    </ParallaxContainer>
  );
}

