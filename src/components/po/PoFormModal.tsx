'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileText,
  Upload,
  AlertTriangle,
  LoaderCircle,
  User as UserIcon,
  Mail,
  Phone,
  Briefcase,
  CalendarDays,
  GraduationCap,
  Users,
} from 'lucide-react';
import { PoPlacementRecord, User, W2EmploymentType } from '../../types';
import {
  W2_OPTIONS,
  validatePoForm,
  validatePoDocument,
  findRecentDuplicate,
  PoFieldErrors,
} from '../../lib/poData';

interface PoFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'CREATE' | 'EDIT';
  record: PoPlacementRecord | null; // EDIT source record
  currentUser: User;
  allRecords: PoPlacementRecord[]; // For the 90-day duplicate soft warning
  onSave: (
    draft: PoPlacementRecord,
    changedFieldKeys: string[],
    fileReplacements: Array<{ docType: 'placed_resume' | 'offer_letter' | 'agreement'; fileName: string }>
  ) => void;
}

const inputCls =
  'w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs';

const labelCls = 'block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5';

const errText = (msg?: string) =>
  msg ? <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1">{msg}</p> : null;

const Field: React.FC<{
  label: string;
  error?: string;
  required?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  highlight?: string | boolean;
}> = ({ label, error, required, icon, children, highlight }) => (
  <div>
    <label className={labelCls}>
      {label} {required && <span className="text-rose-500">*</span>}
    </label>
    <div
      className={`relative rounded-xl transition-colors ${
        highlight ? 'ring-2 ring-amber-400 bg-amber-50/60 dark:bg-amber-950/20' : ''
      }`}
    >
      {icon && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
          {icon}
        </span>
      )}
      <div className={icon ? '[&_input]:pl-9 [&_select]:pl-9' : ''}>{children}</div>
    </div>
    {errText(error)}
  </div>
);

export const PoFormModal: React.FC<PoFormModalProps> = ({
  isOpen,
  onClose,
  mode,
  record,
  currentUser,
  allRecords,
  onSave,
}) => {
  const [candidateName, setCandidateName] = useState('');
  const [seniorRecruiterName, setSeniorRecruiterName] = useState('');
  const [recruiterName, setRecruiterName] = useState('');
  const [teamLeadName, setTeamLeadName] = useState('');
  const [salesPerson, setSalesPerson] = useState('');
  const [w2Name, setW2Name] = useState<W2EmploymentType>('W2-Internal');
  const [technology, setTechnology] = useState('');
  const [rolePlaced, setRolePlaced] = useState('');
  const [university, setUniversity] = useState('');
  const [dateOfEnrollment, setDateOfEnrollment] = useState('');
  const [dateOfPlacement, setDateOfPlacement] = useState('');
  const [dateOfJoining, setDateOfJoining] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [offerLetterFile, setOfferLetterFile] = useState<File | null>(null);
  const [agreementFile, setAgreementFile] = useState<File | null>(null);
  const [fileErrors, setFileErrors] = useState<{ resume?: string; offer?: string; agreement?: string }>({});
  const [readingFiles, setReadingFiles] = useState(false);

  const [errors, setErrors] = useState<PoFieldErrors>({});
  const [duplicateWarning, setDuplicateWarning] = useState<PoPlacementRecord | null>(null);
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);

  const resumeInputRef = useRef<HTMLInputElement>(null);
  const offerInputRef = useRef<HTMLInputElement>(null);
  const agreementInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setFileErrors({});
    setDuplicateWarning(null);
    setDuplicateConfirmed(false);
    setResumeFile(null);
    setOfferLetterFile(null);
    setAgreementFile(null);
    if (mode === 'EDIT' && record) {
      setCandidateName(record.candidateName);
      setSeniorRecruiterName(record.seniorRecruiterName);
      setRecruiterName(record.recruiterName);
      setTeamLeadName(record.teamLeadName);
      setSalesPerson(record.salesPerson || '');
      setW2Name(record.w2Name);
      setTechnology(record.technology);
      setRolePlaced(record.rolePlaced);
      setUniversity(record.university);
      setDateOfEnrollment(record.dateOfEnrollment);
      setDateOfPlacement(record.dateOfPlacement);
      setDateOfJoining(record.dateOfJoining || '');
      setContactNumber(record.contactNumber);
      setPersonalEmail(record.personalEmail);
    } else {
      setCandidateName('');
      setSeniorRecruiterName('');
      setRecruiterName('');
      setTeamLeadName('');
      setSalesPerson('');
      setW2Name('W2-Internal');
      setTechnology('');
      setRolePlaced('');
      setUniversity('');
      setDateOfEnrollment('');
      setDateOfPlacement('');
      setDateOfJoining('');
      setContactNumber('');
      setPersonalEmail('');
    }
  }, [isOpen, mode, record]);

  if (!isOpen) return null;

  const handleFilePick = (docKind: 'resume' | 'offer' | 'agreement', file: File | null) => {
    if (!file) return;
    const kind =
      docKind === 'resume' ? 'placed_resume' : docKind === 'offer' ? 'offer_letter' : 'agreement';
    const fileError = validatePoDocument(file.name, file.size, kind);
    setFileErrors((prev) => ({
      ...prev,
      [docKind]: fileError || undefined,
    }));
    if (fileError) {
      if (docKind === 'resume') {
        setResumeFile(null);
        if (resumeInputRef.current) resumeInputRef.current.value = '';
      } else if (docKind === 'offer') {
        setOfferLetterFile(null);
        if (offerInputRef.current) offerInputRef.current.value = '';
      } else {
        setAgreementFile(null);
        if (agreementInputRef.current) agreementInputRef.current.value = '';
      }
      return;
    }
    if (docKind === 'resume') {
      setResumeFile(file);
    } else if (docKind === 'offer') {
      setOfferLetterFile(file);
    } else {
      setAgreementFile(file);
    }
  };

  // New uploads go straight to Supabase Storage (never base64 in the JSON
  // snapshot — that exceeded the hosting payload limit and broke PO saves).
  // Two steps so large files never transit the app server:
  // 1) POST small JSON -> server validates access/size, returns a signed URL.
  // 2) PUT the file directly to Supabase Storage via that signed URL.
  const uploadDocument = async (
    file: File,
    poId: string,
    docType: 'placed_resume' | 'offer_letter' | 'agreement'
  ): Promise<string> => {
    const res = await fetch('/api/po-docs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poId,
        docType,
        scopeUserId: currentUser.id,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      throw new Error(data?.reason || 'Document upload failed. Please retry.');
    }
    const putRes = await fetch(data.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (!putRes.ok) {
      throw new Error('Document upload failed. Please retry.');
    }
    return String(data.path);
  };

  const checkDuplicate = (): boolean => {
    const dup = findRecentDuplicate(
      allRecords,
      candidateName,
      personalEmail,
      mode === 'EDIT' ? record?.id : undefined
    );
    if (dup && !duplicateConfirmed) {
      setDuplicateWarning(dup);
      return true;
    }
    setDuplicateWarning(null);
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const fieldErrors = validatePoForm({
      candidateName,
      seniorRecruiterName,
      recruiterName,
      teamLeadName,
      w2Name,
      technology,
      rolePlaced,
      university,
      dateOfEnrollment,
      dateOfPlacement,
      dateOfJoining: dateOfJoining || undefined,
      contactNumber,
      personalEmail,
      hasPlacedResume: mode === 'EDIT' ? !!record?.placedResumeDataUrl || !!resumeFile : !!resumeFile,
      hasOfferLetter: mode === 'EDIT' ? !!record?.offerLetterDataUrl || !!offerLetterFile : !!offerLetterFile,
      hasAgreement: mode === 'EDIT' ? !!record?.agreementDataUrl || !!agreementFile : !!agreementFile,
    });
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    if (fileErrors.resume || fileErrors.offer || fileErrors.agreement) {
      return;
    }

    if (checkDuplicate()) {
      return;
    }

    setReadingFiles(true);
    try {
      const nowIso = new Date().toISOString();
      const isEdit = mode === 'EDIT' && record;
      const documentVersions = isEdit ? [...record.documentVersions] : [];
      const fileReplacements: Array<{ docType: 'placed_resume' | 'offer_letter' | 'agreement'; fileName: string }> = [];
      const targetPoId = isEdit ? record.id : `po-${Date.now().toString(36)}`;

      // Archive + replace resume (new files go to Supabase Storage)
      let placedResumeName = isEdit ? record.placedResumeName : '';
      let placedResumeType = isEdit ? record.placedResumeType : '';
      let placedResumeDataUrl = isEdit ? record.placedResumeDataUrl : '';
      let placedResumePath = isEdit ? record.placedResumePath || '' : '';
      if (resumeFile) {
        if (isEdit && (record.placedResumeDataUrl || record.placedResumePath)) {
          documentVersions.push({
            docType: 'placed_resume',
            version: documentVersions.filter((v) => v.docType === 'placed_resume').length + 1,
            fileName: record.placedResumeName,
            fileType: record.placedResumeType,
            uploadedAt: nowIso,
            uploadedByName: currentUser.name,
            uploadedByRole: currentUser.role,
            dataUrl: record.placedResumeDataUrl || '',
            path: record.placedResumePath,
          });
        }
        placedResumePath = await uploadDocument(resumeFile, targetPoId, 'placed_resume');
        placedResumeDataUrl = '';
        placedResumeName = resumeFile.name;
        placedResumeType = resumeFile.type || 'application/octet-stream';
        fileReplacements.push({ docType: 'placed_resume', fileName: resumeFile.name });
      }

      // Archive + replace offer letter (new files go to Supabase Storage)
      let offerLetterName = isEdit ? record.offerLetterName : '';
      let offerLetterType = isEdit ? record.offerLetterType : '';
      let offerLetterDataUrl = isEdit ? record.offerLetterDataUrl : '';
      let offerLetterPath = isEdit ? record.offerLetterPath || '' : '';
      if (offerLetterFile) {
        if (isEdit && (record.offerLetterDataUrl || record.offerLetterPath)) {
          documentVersions.push({
            docType: 'offer_letter',
            version: documentVersions.filter((v) => v.docType === 'offer_letter').length + 1,
            fileName: record.offerLetterName,
            fileType: record.offerLetterType,
            uploadedAt: nowIso,
            uploadedByName: currentUser.name,
            uploadedByRole: currentUser.role,
            dataUrl: record.offerLetterDataUrl || '',
            path: record.offerLetterPath,
          });
        }
        offerLetterPath = await uploadDocument(offerLetterFile, targetPoId, 'offer_letter');
        offerLetterDataUrl = '';
        offerLetterName = offerLetterFile.name;
        offerLetterType = offerLetterFile.type || 'application/octet-stream';
        fileReplacements.push({ docType: 'offer_letter', fileName: offerLetterFile.name });
      }

      // Archive + replace agreement (new files go to Supabase Storage)
      let agreementName = isEdit ? record.agreementName || '' : '';
      let agreementType = isEdit ? record.agreementType || '' : '';
      let agreementDataUrl = isEdit ? record.agreementDataUrl || '' : '';
      let agreementPath = isEdit ? record.agreementPath || '' : '';
      if (agreementFile) {
        if (isEdit && (record.agreementDataUrl || record.agreementPath)) {
          documentVersions.push({
            docType: 'agreement',
            version: documentVersions.filter((v) => v.docType === 'agreement').length + 1,
            fileName: record.agreementName || '',
            fileType: record.agreementType || '',
            uploadedAt: nowIso,
            uploadedByName: currentUser.name,
            uploadedByRole: currentUser.role,
            dataUrl: record.agreementDataUrl || '',
            path: record.agreementPath,
          });
        }
        agreementPath = await uploadDocument(agreementFile, targetPoId, 'agreement');
        agreementDataUrl = '';
        agreementName = agreementFile.name;
        agreementType = agreementFile.type || 'application/octet-stream';
        fileReplacements.push({ docType: 'agreement', fileName: agreementFile.name });
      }

      // Detect changed fields (field-level merge + audit trail)
      const draftBase: PoPlacementRecord = isEdit
        ? { ...record }
        : ({
            id: targetPoId,
            version: 1,
            marketingManagerId: currentUser.id,
            marketingManagerName: currentUser.name,
            candidateName: '',
            seniorRecruiterName: '',
            recruiterName: '',
            teamLeadName: '',
            w2Name: 'W2-Internal',
            technology: '',
            rolePlaced: '',
            university: '',
            dateOfEnrollment: '',
            dateOfPlacement: '',
            contactNumber: '',
            personalEmail: '',
            placedResumeName: '',
            placedResumeType: '',
            placedResumeDataUrl: '',
            offerLetterName: '',
            offerLetterType: '',
            offerLetterDataUrl: '',
            agreementName: '',
            agreementType: '',
            agreementDataUrl: '',
            documentVersions,
            auditTrail: [],
            changedFieldsByMarketing: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          } as PoPlacementRecord);

      const nextValues: Array<[string, string]> = [
        ['candidateName', candidateName.trim().replace(/\s+/g, ' ')],
        ['seniorRecruiterName', seniorRecruiterName.trim()],
        ['recruiterName', recruiterName.trim()],
        ['teamLeadName', teamLeadName.trim()],
        ['w2Name', w2Name],
        ['technology', technology.trim()],
        ['rolePlaced', rolePlaced.trim()],
        ['university', university.trim()],
        ['dateOfEnrollment', dateOfEnrollment],
        ['dateOfPlacement', dateOfPlacement],
        ['dateOfJoining', dateOfJoining],
        ['contactNumber', contactNumber.trim()],
        ['personalEmail', personalEmail.trim().toLowerCase()],
        ['salesPerson', salesPerson.trim()],
      ];

      const changedFieldKeys: string[] = [];
      const newAudit: PoPlacementRecord['auditTrail'] = [];
      if (isEdit) {
        nextValues.forEach(([key, value]) => {
          const prevValue = (record as any)[key] ?? '';
          if (String(prevValue) !== String(value)) {
            changedFieldKeys.push(key);
            newAudit.push({
              logId: `poa-${Date.now().toString(36)}-${key}`,
              poId: record.id,
              actorUserId: currentUser.id,
              actorName: currentUser.name,
              actorRole: currentUser.role,
              actionType: 'UPDATE_FIELD',
              fieldChanged: key,
              oldValue: String(prevValue),
              newValue: String(value),
              timestamp: nowIso,
            });
          }
        });
        fileReplacements.forEach((fr) => {
          newAudit.push({
            logId: `poa-${Date.now().toString(36)}-${fr.docType}`,
            poId: record.id,
            actorUserId: currentUser.id,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            actionType: 'REPLACE_FILE',
            fieldChanged: fr.docType,
            oldValue: fr.docType === 'placed_resume' ? record.placedResumeName : record.offerLetterName,
            newValue: fr.fileName,
            timestamp: nowIso,
          });
        });
      }

      const draft: PoPlacementRecord = {
        ...draftBase,
        candidateName: nextValues[0][1],
        seniorRecruiterName: nextValues[1][1],
        recruiterName: nextValues[2][1],
        teamLeadName: nextValues[3][1],
        w2Name: nextValues[4][1] as W2EmploymentType,
        technology: nextValues[5][1],
        rolePlaced: nextValues[6][1],
        university: nextValues[7][1],
        dateOfEnrollment: nextValues[8][1],
        dateOfPlacement: nextValues[9][1],
        dateOfJoining: nextValues[10][1] || undefined,
        contactNumber: nextValues[11][1],
        personalEmail: nextValues[12][1],
        salesPerson: nextValues[13][1] || undefined,
        placedResumeName,
        placedResumeType,
        placedResumeDataUrl,
        placedResumePath: placedResumePath || undefined,
        offerLetterName,
        offerLetterType,
        offerLetterDataUrl,
        offerLetterPath: offerLetterPath || undefined,
        agreementName,
        agreementType,
        agreementDataUrl,
        agreementPath: agreementPath || undefined,
        documentVersions,
        auditTrail: isEdit ? [...record.auditTrail, ...newAudit] : [
          {
            logId: `poa-${Date.now().toString(36)}-create`,
            poId: draftBase.id,
            actorUserId: currentUser.id,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            actionType: 'CREATE',
            fieldChanged: '__record__',
            oldValue: '',
            newValue: `PO created for ${candidateName.trim()}`,
            timestamp: nowIso,
          },
        ],
        updatedAt: nowIso,
        version: isEdit ? record.version + 1 : 1,
      };

      onSave(draft, changedFieldKeys, fileReplacements);
      onClose();
    } catch (err: any) {
      // Network/read failure: form inputs are retained so the user can retry
      setFileErrors((prev) => ({
        ...prev,
        resume: prev.resume || err?.message || 'File processing failed. Please retry.',
      }));
    } finally {
      setReadingFiles(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-[28px] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-cyan-400 border border-blue-200 dark:border-blue-800">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight">
                {mode === 'CREATE' ? 'New PO Placement Record' : 'Edit PO Placement Record'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Non-financial placement intake — syncs to Compliance instantly; Accounts after BGC clear.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Duplicate soft warning (90-day rule) */}
        {duplicateWarning && (
          <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  Possible duplicate placement
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-1">
                  <strong>{duplicateWarning.candidateName}</strong> ({duplicateWarning.personalEmail}) was
                  already placed on {duplicateWarning.dateOfPlacement} by{' '}
                  {duplicateWarning.marketingManagerName} under TL {duplicateWarning.teamLeadName}.
                  You can still submit if this is confirmed.
                </p>
                <div className="flex items-center gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDuplicateConfirmed(true);
                      setDuplicateWarning(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] cursor-pointer"
                  >
                    It&apos;s a different placement — Continue
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateWarning(null)}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px] cursor-pointer"
                  >
                    Go back & review
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-5" autoComplete="off">
          {/* Section: Candidate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Candidate Name" required error={errors.candidateName} icon={<UserIcon className="w-3.5 h-3.5" />} highlight={errors.candidateName}>
              <input type="text" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} placeholder="Legal full name" className={inputCls} maxLength={100} />
            </Field>
            <Field label="Personal Email ID" required error={errors.personalEmail} icon={<Mail className="w-3.5 h-3.5" />} highlight={errors.personalEmail}>
              <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} placeholder="candidate@email.com" className={inputCls} />
            </Field>
            <Field label="Contact Number" required error={errors.contactNumber} icon={<Phone className="w-3.5 h-3.5" />} highlight={errors.contactNumber}>
              <input type="tel" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} placeholder="+1 555 123 4567" className={inputCls} />
            </Field>
            <Field label="W2 / Employment Type" required error={errors.w2Name} highlight={errors.w2Name}>
              <select value={w2Name} onChange={(e) => setW2Name(e.target.value as W2EmploymentType)} className={inputCls}>
                {W2_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </Field>
          </div>

          {/* Section: People */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Team Lead (TL)" required error={errors.teamLeadName} icon={<Users className="w-3.5 h-3.5" />} highlight={errors.teamLeadName}>
              <input type="text" value={teamLeadName} onChange={(e) => setTeamLeadName(e.target.value)} placeholder="e.g. Shivam" className={inputCls} />
            </Field>
            <Field label="Senior Recruiter Name" required error={errors.seniorRecruiterName} highlight={errors.seniorRecruiterName}>
              <input type="text" value={seniorRecruiterName} onChange={(e) => setSeniorRecruiterName(e.target.value)} placeholder="Full name" className={inputCls} />
            </Field>
            <Field label="Recruiter Name" required error={errors.recruiterName} highlight={errors.recruiterName}>
              <input type="text" value={recruiterName} onChange={(e) => setRecruiterName(e.target.value)} placeholder="Full name" className={inputCls} />
            </Field>
            <Field label="Sales Person" error={errors.salesPerson} highlight={errors.salesPerson}>
              <input type="text" value={salesPerson} onChange={(e) => setSalesPerson(e.target.value)} placeholder="e.g. Vikram Joshi" className={inputCls} />
            </Field>
          </div>

          {/* Section: Placement */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Technology" required error={errors.technology} icon={<Briefcase className="w-3.5 h-3.5" />} highlight={errors.technology}>
              <input type="text" value={technology} onChange={(e) => setTechnology(e.target.value)} placeholder="e.g. Java, Data Engineering" className={inputCls} />
            </Field>
            <Field label="Role Placed" required error={errors.rolePlaced} highlight={errors.rolePlaced}>
              <input type="text" value={rolePlaced} onChange={(e) => setRolePlaced(e.target.value)} placeholder="e.g. Sr. Full Stack Engineer" className={inputCls} />
            </Field>
            <Field label="University" required error={errors.university} icon={<GraduationCap className="w-3.5 h-3.5" />} highlight={errors.university}>
              <input type="text" value={university} onChange={(e) => setUniversity(e.target.value)} placeholder="e.g. Northeastern University" className={inputCls} />
            </Field>
          </div>

          {/* Section: Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Date of Enrollment" required error={errors.dateOfEnrollment} icon={<CalendarDays className="w-3.5 h-3.5" />} highlight={errors.dateOfEnrollment}>
              <input type="date" value={dateOfEnrollment} max={todayStr} onChange={(e) => setDateOfEnrollment(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Date of Placement" required error={errors.dateOfPlacement} highlight={errors.dateOfPlacement}>
              <input type="date" value={dateOfPlacement} min={dateOfEnrollment || undefined} onChange={(e) => setDateOfPlacement(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Date of Joining (Optional)" error={errors.dateOfJoining} highlight={errors.dateOfJoining}>
              <input type="date" value={dateOfJoining} min={dateOfEnrollment || undefined} onChange={(e) => setDateOfJoining(e.target.value)} className={inputCls} />
            </Field>
          </div>

          {/* Section: Documents */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                {
                  key: 'resume' as const,
                  label: 'Placed Resume',
                  requiredText: 'PDF, DOC, DOCX — max 10MB',
                  accept: '.pdf,.doc,.docx',
                  file: resumeFile,
                  existingName: mode === 'EDIT' ? record?.placedResumeName : undefined,
                  error: errors.placedResume || fileErrors.resume,
                  inputRef: resumeInputRef,
                  onPick: (f: File | null) => handleFilePick('resume', f),
                },
                {
                  key: 'offer' as const,
                  label: 'Offer Letter',
                  requiredText: 'PDF, DOC, DOCX, PNG, JPG — max 10MB',
                  accept: '.pdf,.doc,.docx,.png,.jpg,.jpeg',
                  file: offerLetterFile,
                  existingName: mode === 'EDIT' ? record?.offerLetterName : undefined,
                  error: errors.offerLetter || fileErrors.offer,
                  inputRef: offerInputRef,
                  onPick: (f: File | null) => handleFilePick('offer', f),
                },
                {
                  key: 'agreement' as const,
                  label: 'Agreement',
                  requiredText: 'PDF, DOC, DOCX, PNG, JPG — max 10MB',
                  accept: '.pdf,.doc,.docx,.png,.jpg,.jpeg',
                  file: agreementFile,
                  existingName: mode === 'EDIT' ? record?.agreementName : undefined,
                  error: errors.agreement || fileErrors.agreement,
                  inputRef: agreementInputRef,
                  onPick: (f: File | null) => handleFilePick('agreement', f),
                },
              ]
            ).map((doc) => (
              <div key={doc.key}>
                <label className={labelCls}>
                  {doc.label} <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => doc.inputRef.current?.click()}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl border-2 border-dashed text-left transition-all cursor-pointer ${
                    doc.error
                      ? 'border-rose-400 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-400'
                  }`}
                >
                  <Upload className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold truncate">
                      {doc.file ? doc.file.name : doc.existingName || 'Click to upload'}
                    </span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                      {doc.file ? 'New file ready' : doc.requiredText}
                      {doc.existingName && !doc.file ? ' (replacing archives the old version)' : ''}
                    </span>
                  </span>
                </button>
                <input
                  ref={doc.inputRef}
                  type="file"
                  accept={doc.accept}
                  className="hidden"
                  onChange={(e) => doc.onPick(e.target.files?.[0] || null)}
                />
                {errText(doc.error)}
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={readingFiles}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 transition-all active:scale-95 cursor-pointer flex items-center gap-2 disabled:opacity-70"
            >
              {readingFiles && <LoaderCircle className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'CREATE' ? 'Submit PO Record' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
