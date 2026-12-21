import { NextResponse } from 'next/server';
import { PoPlacementRecord, User } from '@/types';
import { validatePoDocument } from '@/lib/poData';

export const dynamic = 'force-dynamic';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gtnrebymewbljohmfeya.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0bnJlYnltZXdibGpvaG1mZXlhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NDQyMTE5NCwiZXhwIjoyMTA5OTk3MTk0fQ.mYjkN9DAitH025GeXxLABk0CmXe0Rq0_lDkvZFifei0';
const BUCKET = 'po-documents';

const STORAGE_HEADERS = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
};

// ---------------------------------------------------------------------------
// Access control (mirrors /api/po-records scoping):
// - A valid scopeUserId is always required.
// - Marketing Managers can only reach their own PO records' documents.
// - ADMIN / COMPLIANCE_MANAGER / ACCOUNT_MANAGER have global read access.
// ---------------------------------------------------------------------------
async function loadCloudJson(actionType: string): Promise<any> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/audit_entries?action_type=eq.${actionType}&order=created_at.desc&limit=1`,
      { headers: STORAGE_HEADERS, cache: 'no-store' }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0 && data[0]?.remarks) {
      return JSON.parse(data[0].remarks);
    }
  } catch (e) {}
  return null;
}

async function getCloudUser(scopeUserId?: string): Promise<User | null> {
  if (!scopeUserId) return null;
  const usersSnap = await loadCloudJson('USERS_CLOUD_STATE');
  const users: User[] = Array.isArray(usersSnap?.users) ? usersSnap.users : Array.isArray(usersSnap) ? usersSnap : [];
  const user = users.find((u) => u.id === scopeUserId);
  if (!user || user.status === 'INACTIVE') return null;
  return user;
}

async function getCloudPoRecords(): Promise<PoPlacementRecord[]> {
  const poSnap = await loadCloudJson('PO_RECORDS_CLOUD_STATE');
  return Array.isArray(poSnap?.poRecords) ? poSnap.poRecords : Array.isArray(poSnap) ? poSnap : [];
}

async function getAccessiblePoRecord(poId: string, scopeUserId?: string): Promise<PoPlacementRecord | null> {
  const user = await getCloudUser(scopeUserId);
  if (!user) return null;
  const records = await getCloudPoRecords();
  const record = records.find((r) => r.id === poId);
  if (!record) return null;
  if (user.role === 'MARKETING_MANAGER' && record.marketingManagerId !== user.id) return null;
  return record;
}

/**
 * Upload access: a valid user is required. If the PO record already exists,
 * Marketing Managers may only touch their own records. If the record does not
 * exist yet (MM is creating it), only Marketing Managers may upload — the path
 * carries their new record id, so no other user's data is exposed.
 */
async function getUploadAccess(poId: string, scopeUserId?: string): Promise<boolean> {
  const user = await getCloudUser(scopeUserId);
  if (!user) return false;
  const records = await getCloudPoRecords();
  const record = records.find((r) => r.id === poId);
  if (!record) return user.role === 'MARKETING_MANAGER';
  return user.role !== 'MARKETING_MANAGER' || record.marketingManagerId === user.id;
}

/**
 * POST /api/po-docs — create a signed upload URL for a PO document.
 * JSON body: { poId, docType, scopeUserId, fileName, fileSize, fileType }.
 * Returns { success, path, uploadUrl }. The file itself is NOT sent through
 * this function — the browser PUTs it straight to Supabase Storage using the
 * signed URL, so large files never hit the hosting payload limit (HTTP 413).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const poId = String(body?.poId || '');
    const docType = String(body?.docType || '');
    const scopeUserId = String(body?.scopeUserId || '') || undefined;
    const fileName = String(body?.fileName || '');
    const fileSize = Number(body?.fileSize || 0);

    if (!poId || !docType || !fileName) {
      return NextResponse.json({ success: false, reason: 'INVALID_UPLOAD' }, { status: 400 });
    }
    if (!(await getUploadAccess(poId, scopeUserId))) {
      return NextResponse.json({ success: false, reason: 'FORBIDDEN' }, { status: 403 });
    }
    const fileError = validatePoDocument(fileName, fileSize, docType as 'placed_resume' | 'offer_letter' | 'agreement');
    if (fileError) {
      return NextResponse.json({ success: false, reason: fileError }, { status: 400 });
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${poId}/${docType}-${Date.now()}-${safeName}`;
    const signRes = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { ...STORAGE_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ upsert: true }),
    });
    const signData = await signRes.json().catch(() => null);
    // Storage returns the signed path as `url` ("/object/upload/sign/...")
    // or `signedURL`, depending on server version — normalize to a full URL.
    let uploadUrl: string = signData?.url || signData?.signedURL || '';
    if (uploadUrl.startsWith('/object/')) uploadUrl = `${SUPABASE_URL}/storage/v1${uploadUrl}`;
    else if (uploadUrl.startsWith('/')) uploadUrl = `${SUPABASE_URL}${uploadUrl}`;
    if (!signRes.ok || !uploadUrl) {
      console.warn('Signed upload URL failed:', signRes.status, JSON.stringify(signData));
      return NextResponse.json({ success: false, reason: 'SIGN_URL_FAILED' }, { status: 502 });
    }
    return NextResponse.json({ success: true, path, uploadUrl });
  } catch (error: any) {
    console.error('Error in POST /api/po-docs:', error);
    return NextResponse.json({ success: false, reason: 'UPLOAD_ERROR' }, { status: 500 });
  }
}

/**
 * GET /api/po-docs?path=<poId/docType-...>&scopeUserId=<userId>
 * Streams the stored document after the same role-based access check.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const path = searchParams.get('path') || '';
    const scopeUserId = searchParams.get('scopeUserId') || undefined;
    const poId = path.split('/')[0];
    if (!path.includes('/') || path.includes('..')) {
      return NextResponse.json({ success: false, reason: 'INVALID_PATH' }, { status: 400 });
    }
    const record = await getAccessiblePoRecord(poId, scopeUserId);
    if (!record) {
      return NextResponse.json({ success: false, reason: 'FORBIDDEN' }, { status: 403 });
    }
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
      headers: STORAGE_HEADERS,
      cache: 'no-store',
    });
    if (!res.ok || !res.body) {
      return NextResponse.json({ success: false, reason: 'NOT_FOUND' }, { status: 404 });
    }
    return new Response(res.body, {
      headers: {
        'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream',
        'Cache-Control': 'private, max-age=300',
        'Content-Disposition': `inline; filename="${path.split('/').pop()}"`,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/po-docs:', error);
    return NextResponse.json({ success: false, reason: 'DOWNLOAD_ERROR' }, { status: 500 });
  }
}
