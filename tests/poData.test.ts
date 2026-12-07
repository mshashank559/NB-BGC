import { describe, it, expect } from 'vitest';
import {
  validatePoForm,
  validatePoDocument,
  findRecentDuplicate,
  computePoKpis,
  computeTopUniversity,
  computeTopRecruiter,
  computeTopTeam,
  filterPoRecords,
  poRecordsThisMonth,
  distinctTeamLeads,
} from '../src/lib/poData';
import { PoPlacementRecord } from '../src/types';

// Deterministic "today" to keep date assertions stable
const NOW = new Date('2026-12-05T12:00:00.000Z');

const makeRecord = (overrides: Partial<PoPlacementRecord> = {}): PoPlacementRecord => ({
  id: `po-${Math.random().toString(36).slice(2)}`,
  version: 1,
  marketingManagerId: 'mm-shilp',
  marketingManagerName: 'Shilp',
  candidateName: 'Rahul Verma',
  seniorRecruiterName: 'Vikram Singh',
  recruiterName: 'Ananya Sharma',
  teamLeadName: 'Shivam',
  w2Name: 'W2-Internal',
  technology: 'Java',
  rolePlaced: 'Sr. Backend Engineer',
  university: 'Northeastern University',
  dateOfEnrollment: '2026-11-01',
  dateOfPlacement: '2026-12-01',
  contactNumber: '+15551234567',
  personalEmail: 'rahul@example.com',
  placedResumeName: 'resume.pdf',
  placedResumeType: 'application/pdf',
  placedResumeDataUrl: 'data:application/pdf;base64,JVBERi0=',
  offerLetterName: 'offer.pdf',
  offerLetterType: 'application/pdf',
  offerLetterDataUrl: 'data:application/pdf;base64,JVBERi0=',
  documentVersions: [],
  auditTrail: [],
  changedFieldsByMarketing: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

const validInput = {
  candidateName: 'Rahul Verma',
  seniorRecruiterName: 'Vikram Singh',
  recruiterName: 'Ananya Sharma',
  teamLeadName: 'Shivam',
  w2Name: 'W2-Internal' as const,
  technology: 'Java',
  rolePlaced: 'Sr. Backend Engineer',
  university: 'Northeastern University',
  dateOfEnrollment: '2026-11-01',
  dateOfPlacement: '2026-12-01',
  contactNumber: '+15551234567',
  personalEmail: 'rahul@example.com',
  hasPlacedResume: true,
  hasOfferLetter: true,
};

describe('validatePoForm', () => {
  it('accepts a fully valid submission', () => {
    expect(validatePoForm(validInput, NOW)).toEqual({});
  });

  it('rejects missing required fields (all 13 required inputs)', () => {
    const errors = validatePoForm(
      {
        ...validInput,
        candidateName: '',
        seniorRecruiterName: '',
        recruiterName: '',
        teamLeadName: '',
        technology: '',
        rolePlaced: '',
        university: '',
        dateOfEnrollment: '',
        dateOfPlacement: '',
        contactNumber: '',
        personalEmail: '',
        hasPlacedResume: false,
        hasOfferLetter: false,
      },
      NOW
    );
    expect(Object.keys(errors).sort()).toEqual(
      [
        'candidateName',
        'contactNumber',
        'dateOfEnrollment',
        'dateOfPlacement',
        'offerLetter',
        'personalEmail',
        'placedResume',
        'recruiterName',
        'rolePlaced',
        'seniorRecruiterName',
        'teamLeadName',
        'technology',
        'university',
      ].sort()
    );
  });

  it('rejects a future enrollment date', () => {
    const errors = validatePoForm({ ...validInput, dateOfEnrollment: '2026-12-31' }, NOW);
    expect(errors.dateOfEnrollment).toBeTruthy();
  });

  it('rejects placement before enrollment', () => {
    const errors = validatePoForm({ ...validInput, dateOfPlacement: '2026-10-01' }, NOW);
    expect(errors.dateOfPlacement).toBeTruthy();
  });

  it('rejects a joining date before enrollment but allows a valid one', () => {
    const bad = validatePoForm({ ...validInput, dateOfJoining: '2026-10-15' }, NOW);
    expect(bad.dateOfJoining).toBeTruthy();
    const good = validatePoForm({ ...validInput, dateOfJoining: '2026-12-15' }, NOW);
    expect(good.dateOfJoining).toBeUndefined();
  });

  it('rejects invalid contact numbers and emails', () => {
    const errors = validatePoForm(
      { ...validInput, contactNumber: '12345', personalEmail: 'not-an-email' },
      NOW
    );
    expect(errors.contactNumber).toBeTruthy();
    expect(errors.personalEmail).toBeTruthy();
  });
});

describe('validatePoDocument', () => {
  it('accepts valid resume formats under 10MB', () => {
    expect(validatePoDocument('resume.PDF', 1024, 'placed_resume')).toBeNull();
    expect(validatePoDocument('resume.docx', 1024, 'placed_resume')).toBeNull();
  });

  it('rejects unsupported resume extensions', () => {
    expect(validatePoDocument('resume.png', 1024, 'placed_resume')).toBeTruthy();
  });

  it('accepts images for offer letters but rejects >10MB', () => {
    expect(validatePoDocument('offer.png', 1024, 'offer_letter')).toBeNull();
    expect(
      validatePoDocument('offer.pdf', 11 * 1024 * 1024, 'offer_letter')
    ).toBeTruthy();
  });
});

describe('findRecentDuplicate (90-day soft warning)', () => {
  it('flags a matching candidate within 90 days', () => {
    const records = [makeRecord()];
    const dup = findRecentDuplicate(
      records,
      'rahul  verma',
      'RAHUL@example.com',
      undefined,
      NOW
    );
    expect(dup).not.toBeNull();
  });

  it('ignores matches older than 90 days', () => {
    const records = [
      makeRecord({ dateOfPlacement: '2026-08-01' }),
    ];
    expect(
      findRecentDuplicate(records, 'Rahul Verma', 'rahul@example.com', undefined, NOW)
    ).toBeNull();
  });

  it('ignores the record being edited', () => {
    const records = [makeRecord({ id: 'po-self' })];
    expect(
      findRecentDuplicate(records, 'Rahul Verma', 'rahul@example.com', 'po-self', NOW)
    ).toBeNull();
  });
});

describe('MM dashboard KPIs', () => {
  const records = [
    makeRecord(),
    makeRecord({ id: 'po-2', dateOfPlacement: '2026-12-04', recruiterName: 'Different Rec' }),
    makeRecord({ id: 'po-3', dateOfPlacement: '2026-11-20', teamLeadName: 'Shilp', seniorRecruiterName: 'Vikram Singh' }),
  ];

  it('counts POs received in the current calendar month', () => {
    expect(poRecordsThisMonth(records, NOW)).toHaveLength(2);
  });

  it('computes the 4 KPI cards', () => {
    const kpis = computePoKpis(records, NOW);
    expect(kpis.posThisMonth).toBe(2);
    expect(kpis.totalPos).toBe(3);
    expect(kpis.recruiterCount).toBe(2);
    expect(kpis.seniorRecruiterCount).toBe(1); // Same SR across all 3 records
  });

  it('filters by team lead scope', () => {
    const scoped = filterPoRecords(records, { teamLead: 'Shilp' });
    expect(scoped).toHaveLength(1);
    expect(scoped[0].teamLeadName).toBe('Shilp');
  });

  it('isolates records by marketing manager id', () => {
    const mixed = [
      ...records,
      makeRecord({ id: 'po-rudra', marketingManagerId: 'mm-rudra', marketingManagerName: 'Rudra' }),
    ];
    const rudraView = filterPoRecords(mixed, { teamLead: 'ALL', marketingManagerId: 'mm-rudra' });
    expect(rudraView).toHaveLength(1);
    expect(rudraView[0].marketingManagerId).toBe('mm-rudra');
  });

  it('lists distinct team leads', () => {
    expect(distinctTeamLeads(records)).toEqual(['Shilp', 'Shivam']);
  });
});

describe('Admin executive analytics', () => {
  const records = [
    makeRecord(),
    makeRecord({ id: 'po-2', university: 'Northeastern University' }),
    makeRecord({ id: 'po-3', university: 'Illinois Tech', dateOfPlacement: '2026-12-02' }),
    makeRecord({
      id: 'po-4',
      marketingManagerId: 'mm-rudra',
      marketingManagerName: 'Rudra',
      recruiterName: 'Karan Malhotra',
      dateOfPlacement: '2026-12-03',
    }),
  ];

  it('ranks the highest PO university with percentage', () => {
    const stat = computeTopUniversity(records);
    // NEU: po-1, po-2, po-4 (default) = 3 of 4 records
    expect(stat?.university).toBe('Northeastern University');
    expect(stat?.poCount).toBe(3);
    expect(stat?.percentage).toBe(75);
  });

  it('finds the top performing recruiter for the current month', () => {
    const stat = computeTopRecruiter(records, new Date('2026-12-01T00:00:00Z'), NOW);
    // Dec placements: po-1 (Ananya), po-2 (Ananya), po-3 (Ananya), po-4 (Karan) -> Ananya wins with 3
    expect(stat?.recruiterName).toBe('Ananya Sharma');
    expect(stat?.poCountThisPeriod).toBe(3);
  });

  it('finds the top performing team with YTD count and headcount', () => {
    const stat = computeTopTeam(records, NOW);
    expect(stat?.marketingManagerName).toBe('Shilp');
    expect(stat?.poCountYtd).toBe(3);
    expect(stat?.recruiterHeadcount).toBe(1);
  });
});
