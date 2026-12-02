import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { MOCK_USERS } from '@/lib/mockData';
import { User } from '@/types';

export const dynamic = 'force-dynamic';

// In-memory cache for serverless runtime fallback
let inMemoryUsers: User[] | null = null;

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const TMP_USERS_FILE = path.join(os.tmpdir(), 'nb_users.json');

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gtnrebymewbljohmfeya.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0bnJlYnltZXdibGpvaG1mZXlhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NDQyMTE5NCwiZXhwIjoyMTA5OTk3MTk0fQ.mYjkN9DAitH025GeXxLABk0CmXe0Rq0_lDkvZFifei0';

const USERS_CLOUD_ACTION_TYPE = 'USERS_CLOUD_STATE';

// 1. Fetch latest users snapshot from Supabase Cloud DB
async function fetchFromSupabase(): Promise<User[] | null> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/audit_entries?action_type=eq.${USERS_CLOUD_ACTION_TYPE}&order=created_at.desc&limit=1`,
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
          return parsed.users;
        }
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch (err) {
    console.warn('Failed to fetch users from Supabase:', err);
  }
  return null;
}

// 2. Persist users snapshot to Supabase Cloud DB
async function saveToSupabase(users: User[]): Promise<boolean> {
  try {
    const payload = JSON.stringify({ users });

    const res = await fetch(`${SUPABASE_URL}/rest/v1/audit_entries`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        candidate_id: 'c1111111-1111-1111-1111-111111111111',
        action_type: USERS_CLOUD_ACTION_TYPE,
        remarks: payload,
        changed_by: '00000000-0000-0000-0000-000000000001',
      }),
    });

    if (res.ok) {
      const inserted = await res.json();
      const newId = Array.isArray(inserted) && inserted[0]?.id ? inserted[0].id : null;
      if (newId) {
        await fetch(
          `${SUPABASE_URL}/rest/v1/audit_entries?action_type=eq.${USERS_CLOUD_ACTION_TYPE}&id=neq.${newId}`,
          {
            method: 'DELETE',
            headers: {
              apikey: SUPABASE_KEY,
              Authorization: `Bearer ${SUPABASE_KEY}`,
            },
          }
        );
      }
      return true;
    } else {
      console.warn('Supabase users save returned status:', res.status);
    }
  } catch (err) {
    console.warn('Failed to save users to Supabase:', err);
  }
  return false;
}

async function getStoredUsers(): Promise<User[]> {
  // 1. Always read from Supabase Cloud DB first (single source of truth across all devices & lambdas)
  const cloudUsers = await fetchFromSupabase();
  if (cloudUsers !== null) {
    inMemoryUsers = cloudUsers;
    try {
      await fs.writeFile(TMP_USERS_FILE, JSON.stringify(cloudUsers, null, 2), 'utf-8');
    } catch (e) {}
    return cloudUsers;
  }

  if (inMemoryUsers !== null) {
    return inMemoryUsers;
  }

  // 2. Fallback: read from project data/users.json
  try {
    const content = await fs.readFile(USERS_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed) && parsed.length > 0) {
      inMemoryUsers = parsed;
      await saveToSupabase(parsed);
      return parsed;
    }
  } catch (err) {
    // Project file not found / not readable
  }

  // 3. Fallback: read from /tmp/nb_users.json
  try {
    const tmpContent = await fs.readFile(TMP_USERS_FILE, 'utf-8');
    const parsed = JSON.parse(tmpContent);
    if (Array.isArray(parsed) && parsed.length > 0) {
      inMemoryUsers = parsed;
      await saveToSupabase(parsed);
      return parsed;
    }
  } catch (err) {
    // /tmp file not initialized yet
  }

  // 4. Default to MOCK_USERS and seed Supabase
  inMemoryUsers = MOCK_USERS;
  await saveToSupabase(MOCK_USERS);
  return inMemoryUsers;
}

async function saveStoredUsers(users: User[]): Promise<void> {
  inMemoryUsers = users;

  // 1. Save to Supabase Cloud DB so all laptops/browsers sync immediately
  await saveToSupabase(users);

  // 2. Fallback to /tmp directory
  try {
    await fs.writeFile(TMP_USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
  } catch (e) {
    console.warn('Failed to write users to /tmp:', e);
  }

  // 3. Local data/ directory (works in local dev, skipped in read-only serverless)
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
  } catch (e) {
    // Read-only filesystem in Vercel serverless environment
  }
}

export async function GET() {
  try {
    const users = await getStoredUsers();
    return NextResponse.json(
      { success: true, users },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error: any) {
    console.error('Error in GET /api/users:', error);
    return NextResponse.json(
      { success: true, users: inMemoryUsers || MOCK_USERS },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let currentUsers = await getStoredUsers();

    if (body.users && Array.isArray(body.users)) {
      currentUsers = body.users;
    } else if (body.action === 'CREATE' && body.user) {
      const normalizedEmail = String(body.user.email || '').trim().toLowerCase();
      const newUser: User = {
        ...body.user,
        id: body.user.id || `user-${Date.now()}`,
        email: normalizedEmail,
      };
      const existsIdx = currentUsers.findIndex(
        (u) => u.id === newUser.id || u.email.trim().toLowerCase() === normalizedEmail
      );
      if (existsIdx >= 0) {
        currentUsers = currentUsers.map((u, idx) => (idx === existsIdx ? { ...u, ...newUser } : u));
      } else {
        currentUsers = [...currentUsers, newUser];
      }
    } else if (body.action === 'UPDATE' && body.user) {
      const normalizedEmail = String(body.user.email || '').trim().toLowerCase();
      currentUsers = currentUsers.map((u) =>
        u.id === body.user.id ? { ...u, ...body.user, email: normalizedEmail || u.email } : u
      );
    } else if (body.action === 'DELETE' && body.userId) {
      currentUsers = currentUsers.filter((u) => u.id !== body.userId);
    } else if (body.id) {
      const existingIdx = currentUsers.findIndex((u) => u.id === body.id);
      if (existingIdx >= 0) {
        currentUsers[existingIdx] = { ...currentUsers[existingIdx], ...body };
      } else {
        currentUsers.push(body);
      }
    }

    await saveStoredUsers(currentUsers);
    return NextResponse.json(
      { success: true, users: currentUsers },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error: any) {
    console.error('Error in POST /api/users:', error);
    return NextResponse.json(
      { success: false, users: inMemoryUsers || MOCK_USERS, error: error?.message || 'Failed to update users' },
      { status: 500 }
    );
  }
}
