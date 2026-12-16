import {
  PoPlacementRecord,
  W2EmploymentType,
} from '../types';

// =====================================================================
// Marketing Manager PO Module — Pure helpers (validation, KPIs, analytics)
// =====================================================================

export const W2_OPTIONS: W2EmploymentType[] = [
  'W2-Internal',
  'W2-Vendor',
  'C2C',
  '1099',
];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const RESUME_ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'];

export const OFFER_LETTER_ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
];

export const AGREEMENT_ALLOWED_EXTENSIONS = OFFER_LETTER_ALLOWED_EXTENSIONS;

export interface PoFieldErrors {
  [fieldKey: string]: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const cleanName = (value: string): string => value.trim().replace(/\s+/g, ' ');

const isValidDateStr = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(value).getTime());

export interface PoFormInput {
  candidateName: string;
  seniorRecruiterName: string;
  recruiterName: string;
  teamLeadName: string;
  w2Name: W2EmploymentType;
  technology: string;
  rolePlaced: string;
  university: string;
  dateOfEnrollment: string;
  dateOfPlacement: string;
  dateOfJoining?: string;
  contactNumber: string;
  personalEmail: string;
  hasPlacedResume: boolean;
  hasOfferLetter: boolean;
  hasAgreement: boolean;
  // BGC fields filled inside the PO form (shared BGC record)
  upfrontAmount?: number;
  bgcOfferAmount?: number;
  totalSlotAmount?: number;
  isOneShotPayment?: boolean;
  bgcSlots?: Array<{ number: number; amount: number; dueDate: string }>;
}

/**
 * Validates the 15 PO form fields. Returns a map of fieldKey -> error message.
 * An empty map means the submission is valid.
 */
export function validatePoForm(
  input: PoFormInput,
  today: Date = new Date()
): PoFieldErrors {
  const errors: PoFieldErrors = {};

  const candidateName = cleanName(input.candidateName);
  if (!candidateName) {
    errors.candidateName = 'Candidate name is required.';
  } else if (candidateName.length < 2 || candidateName.length > 100) {
    errors.candidateName = 'Candidate name must be 2-100 characters.';
  } else if (!/^[a-zA-Z][a-zA-Z .'-]*$/.test(candidateName)) {
    errors.candidateName = 'Candidate name contains invalid characters.';
  }

  if (!cleanName(input.seniorRecruiterName)) {
    errors.seniorRecruiterName = 'Senior recruiter name is required.';
  }
  if (!cleanName(input.recruiterName)) {
    errors.recruiterName = 'Recruiter name is required.';
  }
  if (!cleanName(input.teamLeadName)) {
    errors.teamLeadName = 'Team lead is required.';
  }
  if (!W2_OPTIONS.includes(input.w2Name)) {
    errors.w2Name = 'Select a valid employment type.';
  }
  if (!cleanName(input.technology)) {
    errors.technology = 'Technology is required.';
  }
  if (!cleanName(input.rolePlaced)) {
    errors.rolePlaced = 'Role placed is required.';
  }
  if (!cleanName(input.university)) {
    errors.university = 'University is required.';
  }

  const todayStr = today.toISOString().slice(0, 10);
  if (!isValidDateStr(input.dateOfEnrollment)) {
    errors.dateOfEnrollment = 'Enrollment date is required.';
  } else if (input.dateOfEnrollment > todayStr) {
    errors.dateOfEnrollment = 'Enrollment date cannot be in the future.';
  }

  if (!isValidDateStr(input.dateOfPlacement)) {
    errors.dateOfPlacement = 'Placement date is required.';
  } else if (
    !errors.dateOfEnrollment &&
    input.dateOfPlacement < input.dateOfEnrollment
  ) {
    errors.dateOfPlacement =
      'Placement date must be on or after the enrollment date.';
  }

  if (input.dateOfJoining) {
    if (!isValidDateStr(input.dateOfJoining)) {
      errors.dateOfJoining = 'Joining date must be a valid date.';
    } else if (
      !errors.dateOfEnrollment &&
      input.dateOfJoining < input.dateOfEnrollment
    ) {
      errors.dateOfJoining =
        'Joining date cannot be before the enrollment date.';
    }
  } else {
    errors.dateOfJoining = 'Joining date is required.';
  }

  // BGC financials (always required — the PO form carries the shared BGC record)
  if (input.upfrontAmount === undefined || Number.isNaN(input.upfrontAmount) || input.upfrontAmount <= 0) {
    errors.upfrontAmount = 'Upfront amount is required.';
  }
  if (input.bgcOfferAmount === undefined || Number.isNaN(input.bgcOfferAmount) || input.bgcOfferAmount <= 0) {
    errors.bgcOfferAmount = 'BGC/Offer amount is required.';
  }
  if (input.totalSlotAmount === undefined || Number.isNaN(input.totalSlotAmount) || input.totalSlotAmount <= 0) {
    errors.totalSlotAmount = 'Total slot amount is required.';
  }
  if (!input.isOneShotPayment) {
    const slots = input.bgcSlots || [];
    if (slots.length === 0) {
      errors.bgcSlots = 'Add at least one installment slot.';
    } else if (slots.some((s) => (Number(s.amount) || 0) <= 0)) {
      errors.bgcSlots = 'Every slot amount must be greater than 0.';
    } else if (slots.some((s) => !s.dueDate || !isValidDateStr(s.dueDate))) {
      errors.bgcSlots = 'Every slot needs a valid due date.';
    } else {
      const allocated = slots.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      if (allocated !== input.totalSlotAmount) {
        errors.bgcSlots = `Slot amounts ($${allocated.toLocaleString()}) must match the total slot amount ($${(input.totalSlotAmount || 0).toLocaleString()}).`;
      }
    }
  }

  const digits = input.contactNumber.replace(/[^\d]/g, '');
  if (!input.contactNumber.trim()) {
    errors.contactNumber = 'Contact number is required.';
  } else if (digits.length < 10 || digits.length > 15) {
    errors.contactNumber =
      'Contact number must contain 10-15 digits (with country code).';
  }

  const email = input.personalEmail.trim().toLowerCase();
  if (!email) {
    errors.personalEmail = 'Personal email is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.personalEmail = 'Enter a valid email address.';
  }

  if (!input.hasPlacedResume) {
    errors.placedResume = 'Placed resume is required.';
  }
  if (!input.hasOfferLetter) {
    errors.offerLetter = 'Offer letter is required.';
  }
  if (!input.hasAgreement) {
    errors.agreement = 'Agreement is required.';
  }

  return errors;
}

/**
 * Validates an uploaded document by extension + size.
 * Returns an error message, or null when the file is acceptable.
 */
export function validatePoDocument(
  fileName: string,
  fileSize: number,
  docKind: 'placed_resume' | 'offer_letter' | 'agreement'
): string | null {
  const allowed =
    docKind === 'placed_resume'
      ? RESUME_ALLOWED_EXTENSIONS
      : AGREEMENT_ALLOWED_EXTENSIONS;
  const lower = fileName.toLowerCase();
  const hasValidExtension = allowed.some((ext) => lower.endsWith(ext));
  if (!hasValidExtension) {
    return `Allowed formats: ${allowed.join(', ')}.`;
  }
  if (fileSize > MAX_FILE_SIZE_BYTES) {
    return 'File size must be 10MB or less.';
  }
  if (fileSize <= 0) {
    return 'File appears to be empty.';
  }
  return null;
}

/**
 * Soft duplicate check: same candidate name + personal email placed within
 * the last 90 days. Returns the conflicting record, or null.
 */
export function findRecentDuplicate(
  records: PoPlacementRecord[],
  candidateName: string,
  personalEmail: string,
  excludeId?: string,
  now: Date = new Date()
): PoPlacementRecord | null {
  const name = cleanName(candidateName).toLowerCase();
  const email = personalEmail.trim().toLowerCase();
  if (!name || !email) return null;
  const ninetyDaysAgo = now.getTime() - 90 * 24 * 60 * 60 * 1000;
  return (
    records.find((r) => {
      if (excludeId && r.id === excludeId) return false;
      if (
        cleanName(r.candidateName).toLowerCase() !== name ||
        r.personalEmail.trim().toLowerCase() !== email
      ) {
        return false;
      }
      const placedAt = new Date(r.dateOfPlacement).getTime();
      return placedAt >= ninetyDaysAgo && placedAt <= now.getTime();
    }) || null
  );
}

export interface PoTeamScope {
  /** Team Lead filter: 'ALL' or a specific TL name. */
  teamLead: string;
  /** MM owner filter (Admin view): 'ALL' or the MM user id. */
  marketingManagerId?: string;
}

/** Team-scoped visibility filter. MM isolation is enforced by caller (role check). */
export function filterPoRecords(
  records: PoPlacementRecord[],
  scope: PoTeamScope
): PoPlacementRecord[] {
  return records.filter((r) => {
    if (scope.marketingManagerId && r.marketingManagerId !== scope.marketingManagerId) {
      return false;
    }
    if (scope.teamLead && scope.teamLead !== 'ALL' && r.teamLeadName !== scope.teamLead) {
      return false;
    }
    return true;
  });
}

/** Records placed within the current calendar month. */
export function poRecordsThisMonth(
  records: PoPlacementRecord[],
  now: Date = new Date()
): PoPlacementRecord[] {
  const year = now.getFullYear();
  const month = now.getMonth();
  return records.filter((r) => {
    const d = new Date(r.dateOfPlacement);
    return d.getFullYear() === year && d.getMonth() === month;
  });
}

export interface PoKpiSummary {
  posThisMonth: number;
  totalPos: number;
  seniorRecruiterCount: number;
  recruiterCount: number;
}

/** The 4 dynamic KPI cards on the MM dashboard. */
export function computePoKpis(
  records: PoPlacementRecord[],
  now: Date = new Date()
): PoKpiSummary {
  const uniqueUpper = (values: string[]): number =>
    new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean)).size;

  return {
    posThisMonth: poRecordsThisMonth(records, now).length,
    totalPos: records.length,
    seniorRecruiterCount: uniqueUpper(records.map((r) => r.seniorRecruiterName)),
    recruiterCount: uniqueUpper(records.map((r) => r.recruiterName)),
  };
}

export interface TopUniversityStat {
  university: string;
  poCount: number;
  percentage: number;
}

export interface TopRecruiterStat {
  recruiterName: string;
  seniorRecruiterName: string;
  teamLeadName: string;
  poCountThisPeriod: number;
}

export interface TopTeamStat {
  marketingManagerName: string;
  poCountYtd: number;
  monthlyVelocity: number;
  recruiterHeadcount: number;
}

const countBy = (
  records: PoPlacementRecord[],
  keyFn: (r: PoPlacementRecord) => string
): Map<string, PoPlacementRecord[]> => {
  const map = new Map<string, PoPlacementRecord[]>();
  records.forEach((r) => {
    const key = keyFn(r).trim().toLowerCase();
    if (!key) return;
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(r);
    } else {
      map.set(key, [r]);
    }
  });
  return map;
};

/** Highest PO University: ranked by placement count with % contribution. */
export function computeTopUniversity(
  records: PoPlacementRecord[]
): TopUniversityStat | null {
  if (records.length === 0) return null;
  const buckets = countBy(records, (r) => r.university);
  let bestKey = '';
  let bestList: PoPlacementRecord[] = [];
  buckets.forEach((list, key) => {
    if (list.length > bestList.length) {
      bestList = list;
      bestKey = key;
    }
  });
  const displayName = bestList[0].university;
  return {
    university: displayName,
    poCount: bestList.length,
    percentage: Math.round((bestList.length / records.length) * 1000) / 10,
  };
}

/** Top Performing Recruiter within the selected period (by placement date). */
export function computeTopRecruiter(
  records: PoPlacementRecord[],
  periodStart?: Date,
  periodEnd?: Date
): TopRecruiterStat | null {
  const inPeriod = records.filter((r) => {
    const d = new Date(r.dateOfPlacement).getTime();
    if (periodStart && d < periodStart.getTime()) return false;
    if (periodEnd && d > periodEnd.getTime()) return false;
    return true;
  });
  if (inPeriod.length === 0) return null;
  const buckets = countBy(inPeriod, (r) => r.recruiterName);
  let bestList: PoPlacementRecord[] = [];
  buckets.forEach((list) => {
    if (list.length > bestList.length) {
      bestList = list;
    }
  });
  const best = bestList[0];
  return {
    recruiterName: best.recruiterName,
    seniorRecruiterName: best.seniorRecruiterName,
    teamLeadName: best.teamLeadName,
    poCountThisPeriod: bestList.length,
  };
}

/**
 * Top Performing Team: MM units compared by YTD PO count,
 * monthly velocity (POs in current month) and recruiter headcount.
 */
export function computeTopTeam(
  records: PoPlacementRecord[],
  now: Date = new Date()
): TopTeamStat | null {
  if (records.length === 0) return null;
  const year = now.getFullYear();
  const buckets = countBy(
    records.filter((r) => new Date(r.dateOfPlacement).getFullYear() === year),
    (r) => r.marketingManagerName || r.marketingManagerId
  );
  if (buckets.size === 0) return null;
  let bestName = '';
  let bestList: PoPlacementRecord[] = [];
  buckets.forEach((list, name) => {
    if (list.length > bestList.length) {
      bestList = list;
      bestName = name;
    }
  });
  return {
    marketingManagerName: bestList[0].marketingManagerName || bestName,
    poCountYtd: bestList.length,
    monthlyVelocity: poRecordsThisMonth(bestList, now).length,
    recruiterHeadcount: new Set(
      bestList.map((r) => r.recruiterName.trim().toLowerCase()).filter(Boolean)
    ).size,
  };
}

/** All distinct Team Leads under the given records (for TL selector). */
export function distinctTeamLeads(records: PoPlacementRecord[]): string[] {
  return Array.from(
    new Set(records.map((r) => r.teamLeadName.trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
}

/** All distinct MM owners (for Admin top-level filter). */
export function distinctMarketingManagers(
  records: PoPlacementRecord[]
): Array<{ id: string; name: string }> {
  const map = new Map<string, string>();
  records.forEach((r) => {
    if (r.marketingManagerId && r.marketingManagerName) {
      map.set(r.marketingManagerId, r.marketingManagerName);
    }
  });
  return Array.from(map.entries())
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Case-insensitive multi-select match helper for text filters. */
export function matchesMultiSelect(
  selected: string[],
  value: string
): boolean {
  if (selected.length === 0) return true;
  const v = value.trim().toLowerCase();
  return selected.some((s) => s.trim().toLowerCase() === v);
}
