import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { PoPlacementRecord, User } from '@/types';

export const dynamic = 'force-dynamic';

// In-memory cache for serverless runtime fallback
let inMemoryPoRecords: PoPlacementRecord[] | null = null;

// Keep the newest N cloud snapshots for disaster recovery instead of deleting
// every older one (a buggy client once wiped the only copy).
const SNAPSHOT_HISTORY_KEEP = 5;

const DATA_DIR = path.join(process.cwd(), 'data');
const PO_FILE = path.join(DATA_DIR, 'po-records.json');
const TMP_FILE = path.join(os.tmpdir(), 'nb_po_records.json');

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gtnrebymewbljohmfeya.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0bnJlYnltZXdibGpvaG1mZXlhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NDQyMTE5NCwiZXhwIjoyMTA5OTk3MTk0fQ.mYjkN9DAitH025GeXxLABk0CmXe0Rq0_lDkvZFifei0';

const PO_CLOUD_ACTION_TYPE = 'PO_RECORDS_CLOUD_STATE';

// 1. Fetch latest PO records snapshot from Supabase Cloud DB
async function fetchFromSupabase(): Promise<PoPlacementRecord[] | null> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/audit_entries?action_type=eq.${PO_CLOUD_ACTION_TYPE}&order=created_at.desc&limit=1`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
        cache: 'no-store',
      }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && data[0]?.remarks) {
        const parsed = JSON.parse(data[0].remarks);
        if (Array.isArray(parsed?.poRecords)) {
          return parsed.poRecords;
        }
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch (err) {
    console.warn('Failed to fetch PO records from Supabase:', err);
  }
  return null;
}

// 2. Persist PO records snapshot to Supabase Cloud DB
// Returns true only when the cloud write actually succeeded — callers must
// surface failures instead of silently pretending the save worked.
async function saveToSupabase(poRecords: PoPlacementRecord[]): Promise<boolean> {
  try {
    const payload = JSON.stringify({ poRecords });

    // 1. Insert new snapshot first (NEVER delete before inserting, preventing race-condition empty states)
    const res = await fetch(`${SUPABASE_URL}/rest/v1/audit_entries`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
      },
      body: JSON.stringify({
        candidate_id: 'c1111111-1111-1111-1111-111111111111',
        action_type: PO_CLOUD_ACTION_TYPE,
        remarks: payload,
        changed_by: '00000000-0000-0000-0000-000000000001',
      }),
    });

    if (res.ok) {
      const inserted = await res.json();
      const newId = Array.isArray(inserted) && inserted[0]?.id ? inserted[0].id : null;
      if (newId) {
        // 2. Prune older snapshots but retain the newest few for recovery
        try {
          const listRes = await fetch(
            `${SUPABASE_URL}/rest/v1/audit_entries?action_type=eq.${PO_CLOUD_ACTION_TYPE}&order=created_at.desc&limit=50&select=id`,
            {
              headers: {
                apikey: SUPABASE_KEY,
                Authorization: `Bearer ${SUPABASE_KEY}`,
              },
              cache: 'no-store',
            }
          );
          if (listRes.ok) {
            const rows = await listRes.json();
            const staleIds = (Array.isArray(rows) ? rows : [])
              .map((r: { id?: string }) => r.id)
              .filter((id: string | undefined): id is string => typeof id === 'string' && id !== newId)
              .slice(SNAPSHOT_HISTORY_KEEP - 1);
            if (staleIds.length > 0) {
              await fetch(
                `${SUPABASE_URL}/rest/v1/audit_entries?id=in.(${staleIds.join(',')})`,
                {
                  method: 'DELETE',
                  headers: {
                    apikey: SUPABASE_KEY,
                    Authorization: `Bearer ${SUPABASE_KEY}`,
                  },
                }
              );
            }
          }
        } catch (e) {
          console.warn('Snapshot prune skipped:', e);
        }
      }
    } else {
      console.warn('Supabase PO records save returned status:', res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Failed to save PO records to Supabase:', err);
    return false;
  }
}

async function getStoredPoRecords(): Promise<PoPlacementRecord[]> {
  // 1. Supabase Cloud DB (highest priority for multi-device sync)
  const cloudData = await fetchFromSupabase();
  if (cloudData !== null) {
    inMemoryPoRecords = cloudData;
    try {
      await fs.writeFile(TMP_FILE, JSON.stringify(cloudData, null, 2), 'utf-8');
    } catch (e) {}
    return cloudData;
  }

  if (inMemoryPoRecords !== null) {
    return inMemoryPoRecords;
  }

  // 2. /tmp fallback
  try {
    const tmpContent = await fs.readFile(TMP_FILE, 'utf-8');
    const parsed = JSON.parse(tmpContent);
    if (Array.isArray(parsed)) {
      inMemoryPoRecords = parsed;
      return parsed;
    }
  } catch (err) {}

  // 3. Project data/ directory fallback
  try {
    const content = await fs.readFile(PO_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) {
      inMemoryPoRecords = parsed;
      return parsed;
    }
  } catch (err) {}

  inMemoryPoRecords = [];
  return inMemoryPoRecords;
}

async function saveStoredPoRecords(poRecords: PoPlacementRecord[]): Promise<boolean> {
  inMemoryPoRecords = poRecords;

  // 1. Supabase Cloud DB (all devices see updates immediately)
  const cloudOk = await saveToSupabase(poRecords);

  // 2. /tmp fallback
  try {
    await fs.writeFile(TMP_FILE, JSON.stringify(poRecords, null, 2), 'utf-8');
  } catch (e) {}

  // 3. Project data/ directory (local dev; skipped on read-only serverless)
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(PO_FILE, JSON.stringify(poRecords, null, 2), 'utf-8');
  } catch (e) {}

  return cloudOk;
}

/**
 * Row-level scope enforcement (REQ-RLS-01/02): when a request identifies itself
 * as a Marketing Manager via scopeUserId, only that MM's own records are served.
 * Any unknown scopeUserId yields an empty dataset (404-equivalent, no disclosure).
 */
async function scopeRecordsForUser(
  records: PoPlacementRecord[],
  scopeUserId?: string
): Promise<PoPlacementRecord[]> {
  if (!scopeUserId) {
    return records;
  }
  // Load the users snapshot from the same cloud store /api/users uses
  let users: User[] = [];
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/audit_entries?action_type=eq.USERS_CLOUD_STATE&order=created_at.desc&limit=1`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
        cache: 'no-store',
      }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && data[0]?.remarks) {
        const parsed = JSON.parse(data[0].remarks);
        if (Array.isArray(parsed?.users)) {
          users = parsed.users;
        } else if (Array.isArray(parsed)) {
          users = parsed;
        }
      }
    }
  } catch (e) {}

  // Local fallback (local dev)
  if (users.length === 0) {
    try {
      const content = await fs.readFile(path.join(DATA_DIR, 'users.json'), 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) users = parsed;
    } catch (e) {}
  }

  const user = users.find((u) => u.id === scopeUserId);
  if (!user || user.status === 'INACTIVE') {
    return [];
  }
  if (user.role === 'MARKETING_MANAGER') {
    return records.filter((r) => r.marketingManagerId === user.id);
  }
  // ADMIN / COMPLIANCE_MANAGER / ACCOUNT_MANAGER: global read
  return records;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scopeUserId = searchParams.get('scopeUserId') || undefined;
    let poRecords = await getStoredPoRecords();
    poRecords = await scopeRecordsForUser(poRecords, scopeUserId);
    return NextResponse.json({ success: true, poRecords });
  } catch (error: any) {
    console.error('Error in GET /api/po-records:', error);
    return NextResponse.json({ success: true, poRecords: inMemoryPoRecords || [] });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let currentRecords = await getStoredPoRecords();

    if (Array.isArray(body)) {
      // Direct full array update
      currentRecords = body;
    } else if (body.poRecords && Array.isArray(body.poRecords)) {
      const incoming: PoPlacementRecord[] = body.poRecords;
      const scopeUserId =
        typeof body.scopeUserId === 'string' && body.scopeUserId ? body.scopeUserId : undefined;
      const prevCount = Number.isFinite(Number(body.prevCount)) ? Number(body.prevCount) : -1;

      if (scopeUserId) {
        // Scoped write from a Marketing Manager client: replace ONLY that MM's own
        // records and keep every other user's records untouched (an MM's synced
        // list is scoped server-side, so a full replace would erase other MMs).
        const others = currentRecords.filter((r) => r.marketingManagerId !== scopeUserId);
        const ownCount = currentRecords.length - others.length;
        // Empty-wipe guard: an MM clearing its whole scoped list must prove it
        // actually saw the current records (prevCount matches).
        if (incoming.length === 0 && ownCount > 0 && prevCount !== ownCount) {
          return NextResponse.json(
            {
              success: false,
              reason: 'EMPTY_SCOPED_OVERWRITE_REJECTED',
              poRecords: currentRecords,
            },
            { status: 409 }
          );
        }
        currentRecords = [...incoming, ...others];
      } else {
        // Empty-wipe guard (global snapshot path)
        if (
          incoming.length === 0 &&
          currentRecords.length > 0 &&
          prevCount !== currentRecords.length
        ) {
          return NextResponse.json(
            {
              success: false,
              reason: 'EMPTY_OVERWRITE_REJECTED',
              poRecords: currentRecords,
            },
            { status: 409 }
          );
        }
        currentRecords = incoming;
      }
    } else if (body.action === 'UPSERT' && body.record) {
      const idx = currentRecords.findIndex((r) => r.id === body.record.id);
      if (idx >= 0) {
        currentRecords[idx] = body.record;
      } else {
        currentRecords = [body.record, ...currentRecords];
      }
    } else if (body.action === 'DELETE' && body.recordId) {
      currentRecords = currentRecords.filter((r) => r.id !== body.recordId);
    }

    const cloudOk = await saveStoredPoRecords(currentRecords);
    if (!cloudOk) {
      // Tell the client the cloud write failed so it can keep the local copy
      // and warn the user — never silently drop records on the next sync.
      return NextResponse.json(
        { success: false, reason: 'CLOUD_SAVE_FAILED', poRecords: currentRecords },
        { status: 502 }
      );
    }
    return NextResponse.json({ success: true, poRecords: currentRecords });
  } catch (error: any) {
    console.error('Error in POST /api/po-records:', error);
    return NextResponse.json({ success: true, poRecords: inMemoryPoRecords || [] });
  }
}
