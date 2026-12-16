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
  ShieldCheck,
  Plus,
  Trash2,
  CheckCircle2,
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
  const [w2Name, setW2Name] = useState<W2EmploymentType>('W2-Internal');
  const [technology, setTechnology] = useState('');
  const [rolePlaced, setRolePlaced] = useState('');
  const [university, setUniversity] = useState('');
  const [dateOfEnrollment, setDateOfEnrollment] = useState('');
  const [dateOfPlacement, setDateOfPlacement] = useState('');
  const [dateOfJoining, setDateOfJoining] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');

  // BGC fields — same shared BGC record Compliance reviews (mirrored on send)
  const [poType, setPoType] = useState('1 st');
  const [upfrontAmount, setUpfrontAmount] = useState('');
  const [bgcOfferAmount, setBgcOfferAmount] = useState('');
  const [isBgcOfferSplitOpen, setIsBgcOfferSplitOpen] = useState(false);
  const [bgcOfferSplits, setBgcOfferSplits] = useState<Array<{ number: number; amount: number; dueDate: string }>>([]);
  const [onOfferPaymentDate, setOnOfferPaymentDate] = useState('');
  const [totalSlotAmount, setTotalSlotAmount] = useState('');
  const [isOneShot, setIsOneShot] = useState(false);
  const [bgcSlots, setBgcSlots] = useState<Array<{ number: number; amount: number; dueDate: string }>>([]);
  const [bgcDoneBy, setBgcDoneBy] = useState('');
  const [clientEmployerName, setClientEmployerName] = useState('');
  const [bgcCompanyName, setBgcCompanyName] = useState('');
  const [bgcStartDate, setBgcStartDate] = useState('');
  const [bgcEndDate, setBgcEndDate] = useState('');
  const [emailReferenceGiven, setEmailReferenceGiven] = useState<'Yes' | 'No'>('Yes');
  const [phoneReferenceGiven, setPhoneReferenceGiven] = useState<'Yes' | 'No'>('Yes');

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
      setW2Name(record.w2Name);
      setTechnology(record.technology);
      setRolePlaced(record.rolePlaced);
      setUniversity(record.university);
      setDateOfEnrollment(record.dateOfEnrollment);
      setDateOfPlacement(record.dateOfPlacement);
      setDateOfJoining(record.dateOfJoining || '');
      setContactNumber(record.contactNumber);
      setPersonalEmail(record.personalEmail);
      setPoType(record.poType || '1 st');
      setUpfrontAmount(record.upfrontAmount !== undefined ? String(record.upfrontAmount) : '');
      setBgcOfferAmount(record.bgcOfferAmount !== undefined ? String(record.bgcOfferAmount) : '');
      setIsBgcOfferSplitOpen(!!record.bgcOfferSplits && record.bgcOfferSplits.length > 0);
      setBgcOfferSplits(
        record.bgcOfferSplits
          ? record.bgcOfferSplits.map((s) => ({ number: s.number, amount: s.amount, dueDate: s.dueDate }))
          : []
      );
      setOnOfferPaymentDate(record.onOfferPaymentDate || '');
      setTotalSlotAmount(record.totalSlotAmount !== undefined ? String(record.totalSlotAmount) : '');
      setIsOneShot(!!record.isOneShotPayment);
      setBgcSlots(
        record.bgcSlots
          ? record.bgcSlots.map((s) => ({ number: s.number, amount: s.amount, dueDate: s.dueDate }))
          : []
      );
      setBgcDoneBy(record.bgcDoneBy || '');
      setClientEmployerName(record.clientEmployerName || '');
      setBgcCompanyName(record.bgcCompanyName || '');
      setBgcStartDate(record.bgcStartDate || '');
      setBgcEndDate(record.bgcEndDate || '');
      setEmailReferenceGiven(record.emailReferenceGiven === 'No' ? 'No' : 'Yes');
      setPhoneReferenceGiven(record.phoneReferenceGiven === 'No' ? 'No' : 'Yes');
    } else {
      setCandidateName('');
      setSeniorRecruiterName('');
      setRecruiterName('');
      setTeamLeadName('');
      setW2Name('W2-Internal');
      setTechnology('');
      setRolePlaced('');
      setUniversity('');
      setDateOfEnrollment('');
      setDateOfPlacement('');
      setDateOfJoining('');
      setContactNumber('');
      setPersonalEmail('');
      setPoType('1 st');
      setUpfrontAmount('');
      setBgcOfferAmount('');
      setIsBgcOfferSplitOpen(false);
      setBgcOfferSplits([]);
      setOnOfferPaymentDate('');
      setTotalSlotAmount('');
      setIsOneShot(false);
      setBgcSlots([]);
      setBgcDoneBy('');
      setClientEmployerName('');
      setBgcCompanyName('');
      setBgcStartDate('');
      setBgcEndDate('');
      setEmailReferenceGiven('Yes');
      setPhoneReferenceGiven('Yes');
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

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the file. Please retry.'));
      reader.readAsDataURL(file);
    });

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

  // --- BGC slot helpers (same structure as the Compliance BGC form) ---
  const baseSlotDate = dateOfJoining || dateOfPlacement || new Date().toISOString().slice(0, 10);

  const autoSplitSlots = (count: number) => {
    const total = Number(totalSlotAmount) || 0;
    const per = count > 0 ? Math.round((total / count) * 100) / 100 : 0;
    const start = new Date(`${baseSlotDate}T00:00:00`);
    setBgcSlots(
      Array.from({ length: count }, (_, i) => {
        const due = new Date(start);
        due.setMonth(due.getMonth() + i);
        return {
          number: i + 1,
          amount: per,
          dueDate: Number.isNaN(due.getTime()) ? '' : due.toISOString().slice(0, 10),
        };
      })
    );
  };

  const addSlot = () => {
    setBgcSlots((prev) => [
      ...prev,
      { number: prev.length + 1, amount: prev.length === 0 ? Number(totalSlotAmount) || 0 : 0, dueDate: '' },
    ]);
  };

  const removeSlot = (index: number) => {
    setBgcSlots((prev) => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, number: i + 1 })));
  };

  const handleSlotChange = (index: number, field: 'amount' | 'dueDate', value: string) => {
    setBgcSlots((prev) =>
      prev.map((s, i) =>
        i === index ? { ...s, [field]: field === 'amount' ? Number(value) || 0 : value } : s
      )
    );
  };

  const bgcOfferSplitsTotal = () => bgcOfferSplits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);

  const autoSplitBgcOffer = (count: number) => {
    const target = Number(bgcOfferAmount) || 0;
    const per = count > 0 ? Math.round((target / count) * 100) / 100 : 0;
    setBgcOfferSplits(Array.from({ length: count }, (_, i) => ({ number: i + 1, amount: per, dueDate: '' })));
  };

  const addBgcOfferSplit = () => {
    setBgcOfferSplits((prev) => [
      ...prev,
      { number: prev.length + 1, amount: prev.length === 0 ? Number(bgcOfferAmount) || 0 : 0, dueDate: '' },
    ]);
  };

  const removeBgcOfferSplit = (index: number) => {
    setBgcOfferSplits((prev) => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, number: i + 1 })));
  };

  const handleBgcOfferSplitChange = (index: number, field: 'amount' | 'dueDate', value: string) => {
    setBgcOfferSplits((prev) =>
      prev.map((s, i) =>
        i === index ? { ...s, [field]: field === 'amount' ? Number(value) || 0 : value } : s
      )
    );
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
      upfrontAmount: upfrontAmount === '' ? undefined : Number(upfrontAmount),
      bgcOfferAmount: bgcOfferAmount === '' ? undefined : Number(bgcOfferAmount),
      totalSlotAmount: totalSlotAmount === '' ? undefined : Number(totalSlotAmount),
      isOneShotPayment: isOneShot,
      bgcSlots,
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

      // Archive + replace resume
      let placedResumeName = isEdit ? record.placedResumeName : '';
      let placedResumeType = isEdit ? record.placedResumeType : '';
      let placedResumeDataUrl = isEdit ? record.placedResumeDataUrl : '';
      if (resumeFile) {
        if (isEdit && record.placedResumeDataUrl) {
          documentVersions.push({
            docType: 'placed_resume',
            version: documentVersions.filter((v) => v.docType === 'placed_resume').length + 1,
            fileName: record.placedResumeName,
            fileType: record.placedResumeType,
            uploadedAt: nowIso,
            uploadedByName: currentUser.name,
            uploadedByRole: currentUser.role,
            dataUrl: record.placedResumeDataUrl,
          });
        }
        placedResumeDataUrl = await readFileAsDataUrl(resumeFile);
        placedResumeName = resumeFile.name;
        placedResumeType = resumeFile.type || 'application/octet-stream';
        fileReplacements.push({ docType: 'placed_resume', fileName: resumeFile.name });
      }

      // Archive + replace offer letter
      let offerLetterName = isEdit ? record.offerLetterName : '';
      let offerLetterType = isEdit ? record.offerLetterType : '';
      let offerLetterDataUrl = isEdit ? record.offerLetterDataUrl : '';
      if (offerLetterFile) {
        if (isEdit && record.offerLetterDataUrl) {
          documentVersions.push({
            docType: 'offer_letter',
            version: documentVersions.filter((v) => v.docType === 'offer_letter').length + 1,
            fileName: record.offerLetterName,
            fileType: record.offerLetterType,
            uploadedAt: nowIso,
            uploadedByName: currentUser.name,
            uploadedByRole: currentUser.role,
            dataUrl: record.offerLetterDataUrl,
          });
        }
        offerLetterDataUrl = await readFileAsDataUrl(offerLetterFile);
        offerLetterName = offerLetterFile.name;
        offerLetterType = offerLetterFile.type || 'application/octet-stream';
        fileReplacements.push({ docType: 'offer_letter', fileName: offerLetterFile.name });
      }

      // Archive + replace agreement
      let agreementName = isEdit ? record.agreementName || '' : '';
      let agreementType = isEdit ? record.agreementType || '' : '';
      let agreementDataUrl = isEdit ? record.agreementDataUrl || '' : '';
      if (agreementFile) {
        if (isEdit && record.agreementDataUrl) {
          documentVersions.push({
            docType: 'agreement',
            version: documentVersions.filter((v) => v.docType === 'agreement').length + 1,
            fileName: record.agreementName || '',
            fileType: record.agreementType || '',
            uploadedAt: nowIso,
            uploadedByName: currentUser.name,
            uploadedByRole: currentUser.role,
            dataUrl: record.agreementDataUrl,
          });
        }
        agreementDataUrl = await readFileAsDataUrl(agreementFile);
        agreementName = agreementFile.name;
        agreementType = agreementFile.type || 'application/octet-stream';
        fileReplacements.push({ docType: 'agreement', fileName: agreementFile.name });
      }

      // Detect changed fields (field-level merge + audit trail)
      const draftBase: PoPlacementRecord = isEdit
        ? { ...record }
        : ({
            id: `po-${Date.now().toString(36)}`,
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
        ['poType', poType],
        ['upfrontAmount', String(Number(upfrontAmount) || 0)],
        ['bgcOfferAmount', String(Number(bgcOfferAmount) || 0)],
        ['onOfferPaymentDate', onOfferPaymentDate],
        ['totalSlotAmount', String(Number(totalSlotAmount) || 0)],
        ['totalSlotNumber', String(isOneShot ? 1 : bgcSlots.length)],
        ['isOneShotPayment', String(isOneShot)],
        ['bgcSlots', JSON.stringify(bgcSlots)],
        ['bgcOfferSplits', JSON.stringify(bgcOfferSplits)],
        ['bgcDoneBy', bgcDoneBy],
        ['clientEmployerName', clientEmployerName.trim()],
        ['bgcCompanyName', bgcCompanyName.trim()],
        ['bgcStartDate', bgcStartDate],
        ['bgcEndDate', bgcEndDate],
        ['emailReferenceGiven', emailReferenceGiven],
        ['phoneReferenceGiven', phoneReferenceGiven],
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
        poType: nextValues[13][1],
        upfrontAmount: Number(nextValues[14][1]),
        bgcOfferAmount: Number(nextValues[15][1]),
        onOfferPaymentDate: nextValues[16][1],
        totalSlotAmount: Number(nextValues[17][1]),
        totalSlotNumber: Number(nextValues[18][1]),
        isOneShotPayment: nextValues[19][1] === 'true',
        bgcSlots,
        bgcOfferSplits,
        bgcDoneBy: nextValues[21][1],
        clientEmployerName: nextValues[22][1],
        bgcCompanyName: nextValues[23][1],
        bgcStartDate: nextValues[24][1],
        bgcEndDate: nextValues[25][1],
        emailReferenceGiven: nextValues[26][1] as 'Yes' | 'No',
        phoneReferenceGiven: nextValues[27][1] as 'Yes' | 'No',
        placedResumeName,
        placedResumeType,
        placedResumeDataUrl,
        offerLetterName,
        offerLetterType,
        offerLetterDataUrl,
        agreementName,
        agreementType,
        agreementDataUrl,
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Team Lead (TL)" required error={errors.teamLeadName} icon={<Users className="w-3.5 h-3.5" />} highlight={errors.teamLeadName}>
              <input type="text" value={teamLeadName} onChange={(e) => setTeamLeadName(e.target.value)} placeholder="e.g. Shivam" className={inputCls} />
            </Field>
            <Field label="Senior Recruiter Name" required error={errors.seniorRecruiterName} highlight={errors.seniorRecruiterName}>
              <input type="text" value={seniorRecruiterName} onChange={(e) => setSeniorRecruiterName(e.target.value)} placeholder="Full name" className={inputCls} />
            </Field>
            <Field label="Recruiter Name" required error={errors.recruiterName} highlight={errors.recruiterName}>
              <input type="text" value={recruiterName} onChange={(e) => setRecruiterName(e.target.value)} placeholder="Full name" className={inputCls} />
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
            <Field label="Date of Joining" required error={errors.dateOfJoining} highlight={errors.dateOfJoining}>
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

          {/* Section: BGC & Financial Details (shared BGC record — Compliance & Accounts see this) */}
          <div className="pt-3 mt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <h4 className="text-xs font-black tracking-wide text-slate-800 dark:text-slate-200 uppercase">
                BGC &amp; Financial Details
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-900">
                Shared with Compliance &amp; Accounts
              </span>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="PO Type" required error={errors.poType} highlight={errors.poType}>
                  <select value={poType} onChange={(e) => setPoType(e.target.value)} className={inputCls}>
                    <option value="1 st">1 st</option>
                    <option value="2 nd">2 nd</option>
                    <option value="3 rd">3 rd</option>
                    <option value="BGC">BGC</option>
                  </select>
                </Field>
                <Field label="Upfront Amount ($)" required error={errors.upfrontAmount} highlight={errors.upfrontAmount}>
                  <input type="number" min={0} value={upfrontAmount} onChange={(e) => setUpfrontAmount(e.target.value)} placeholder="e.g. 2500" className={inputCls} />
                </Field>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={`${labelCls} mb-0`}>
                      BGC / OFFER Amount ($) <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsBgcOfferSplitOpen((v) => !v)}
                      className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {isBgcOfferSplitOpen ? 'Hide Splits' : 'Add Split'}
                    </button>
                  </div>
                  <input type="number" min={0} value={bgcOfferAmount} onChange={(e) => setBgcOfferAmount(e.target.value)} placeholder="e.g. 2000" className={inputCls} />
                  {errText(errors.bgcOfferAmount)}
                  {isBgcOfferSplitOpen && bgcOfferSplits.length > 0 && (
                    <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                      Split into {bgcOfferSplits.length} parts (${bgcOfferSplitsTotal().toLocaleString()})
                    </p>
                  )}
                </div>
              </div>

              {/* BGC / Offer Amount Splits Panel */}
              {isBgcOfferSplitOpen && (
                <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-indigo-900 dark:text-indigo-300">
                      BGC / Offer Amount Splits
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 font-semibold mr-1">Presets:</span>
                      <button type="button" onClick={() => autoSplitBgcOffer(2)} className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-indigo-50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold border border-indigo-200 dark:border-indigo-800 cursor-pointer">
                        2 Splits
                      </button>
                      <button type="button" onClick={() => autoSplitBgcOffer(3)} className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-indigo-50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold border border-indigo-200 dark:border-indigo-800 cursor-pointer">
                        3 Splits
                      </button>
                      <button type="button" onClick={addBgcOfferSplit} className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer">
                        <Plus className="w-3 h-3" /> Add Split
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {bgcOfferSplits.map((split, index) => (
                      <div key={index} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-950 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold text-indigo-900 dark:text-indigo-300">Split #{split.number}</span>
                          <button type="button" onClick={() => removeBgcOfferSplit(index)} title="Remove split" className="text-slate-400 hover:text-rose-500 cursor-pointer">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Split Amount ($)</label>
                          <input type="number" min={0} value={split.amount ?? ''} onChange={(e) => handleBgcOfferSplitChange(index, 'amount', e.target.value)} className="w-full px-2 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Due Date</label>
                          <input type="date" value={split.dueDate || ''} onChange={(e) => handleBgcOfferSplitChange(index, 'dueDate', e.target.value)} className="w-full px-2 py-1 text-[11px] rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white" />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between text-[11px] px-3 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-indigo-200/60 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      Total Allocated: <strong className="text-indigo-700 dark:text-indigo-300">${bgcOfferSplitsTotal().toLocaleString()}</strong>
                    </span>
                    {bgcOfferSplitsTotal() === (Number(bgcOfferAmount) || 0) ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Splits Match BGC Amount
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setBgcOfferAmount(String(bgcOfferSplitsTotal()))}
                        className="px-2 py-0.5 rounded-md bg-indigo-100 hover:bg-indigo-200 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-bold cursor-pointer"
                      >
                        Sync BGC Amount to Splits
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="On Offer Payment Date" error={errors.onOfferPaymentDate}>
                  <input type="date" value={onOfferPaymentDate} onChange={(e) => setOnOfferPaymentDate(e.target.value)} className={inputCls} />
                </Field>
                <Field label="Total Slot Amount ($)" required error={errors.totalSlotAmount} highlight={errors.totalSlotAmount}>
                  <input type="number" min={0} value={totalSlotAmount} onChange={(e) => setTotalSlotAmount(e.target.value)} placeholder="e.g. 8800" className={inputCls} />
                </Field>
                <Field label="Total Slot Number">
                  <input type="number" value={isOneShot ? 1 : bgcSlots.length} readOnly className={`${inputCls} bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400`} />
                </Field>
              </div>

              {/* Payment Structure: Multi-Slot vs One-Shot */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Payment Structure:</span>
                    <div className="flex items-center gap-1 bg-slate-200/80 dark:bg-slate-700/80 p-0.5 rounded-xl text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          setIsOneShot(false);
                          if (bgcSlots.length === 0) autoSplitSlots(4);
                        }}
                        className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${!isOneShot ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
                      >
                        Multi-Slot Installments
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsOneShot(true)}
                        className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${isOneShot ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
                      >
                        One-Shot Full Payment
                      </button>
                    </div>
                  </div>
                  {!isOneShot && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 font-semibold">Presets:</span>
                      {[2, 3, 4, 5].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => autoSplitSlots(cnt)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            bgcSlots.length === cnt
                              ? 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950 dark:text-cyan-400'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {cnt} Slots
                        </button>
                      ))}
                      <button type="button" onClick={addSlot} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer ml-1">
                        <Plus className="w-3 h-3" /> Add Slot
                      </button>
                    </div>
                  )}
                </div>

                {isOneShot ? (
                  <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-blue-950 dark:text-cyan-300 block">Single Lump Sum Payment</span>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">Due Date: {dateOfJoining || baseSlotDate}</span>
                    </div>
                    <span className="text-base font-black text-blue-700 dark:text-cyan-400">
                      ${(Number(totalSlotAmount) || 0).toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {bgcSlots.length === 0 ? (
                      <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-center">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          No installment slots configured — use a preset or Add Slot.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                        {bgcSlots.map((slot, index) => (
                          <div key={index} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-cyan-400 border border-blue-200 dark:border-blue-800">
                                Slot #{slot.number}
                              </span>
                              <button type="button" onClick={() => removeSlot(index)} title="Delete slot" className="text-slate-400 hover:text-rose-500 cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 font-medium mb-0.5">Amount ($)</label>
                              <input type="number" min={0} value={slot.amount ?? ''} onChange={(e) => handleSlotChange(index, 'amount', e.target.value)} className="w-full px-2 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold" />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-400 font-medium mb-0.5">Due Date</label>
                              <input type="date" value={slot.dueDate} onChange={(e) => handleSlotChange(index, 'dueDate', e.target.value)} className="w-full px-2 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between text-[11px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">
                        Total Allocated: <strong>${bgcSlots.reduce((s, i) => s + (Number(i.amount) || 0), 0).toLocaleString()}</strong> across {bgcSlots.length} slot{bgcSlots.length === 1 ? '' : 's'}
                      </span>
                      {bgcSlots.length > 0 &&
                      bgcSlots.reduce((s, i) => s + (Number(i.amount) || 0), 0) === (Number(totalSlotAmount) || 0) &&
                      bgcSlots.every((s) => s.dueDate) ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Slots Match Total Amount
                        </span>
                      ) : (
                        errText(errors.bgcSlots)
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* BGC Agency, Employer & Reference Checks (optional) */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-2">
                  <h5 className="text-[11px] font-black tracking-wide text-amber-700 dark:text-amber-400 uppercase">
                    BGC Agency, Employer &amp; Reference Checks
                  </h5>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Optional</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="BGC Done By">
                    <select value={bgcDoneBy} onChange={(e) => setBgcDoneBy(e.target.value)} className={inputCls}>
                      <option value="">Select</option>
                      <option value="Imran">Imran</option>
                      <option value="Deepak">Deepak</option>
                    </select>
                  </Field>
                  <Field label="Client / Employer Name">
                    <input type="text" value={clientEmployerName} onChange={(e) => setClientEmployerName(e.target.value)} placeholder="e.g. Morgan Stanley / Citi" className={inputCls} />
                  </Field>
                  <Field label="BGC Company Name">
                    <input type="text" value={bgcCompanyName} onChange={(e) => setBgcCompanyName(e.target.value)} placeholder="e.g. FirstAdvantage / HireRight" className={inputCls} />
                  </Field>
                  <Field label="BGC Start Date">
                    <input type="date" value={bgcStartDate} onChange={(e) => setBgcStartDate(e.target.value)} className={inputCls} />
                  </Field>
                  <Field label="BGC End Date">
                    <input type="date" value={bgcEndDate} onChange={(e) => setBgcEndDate(e.target.value)} className={inputCls} />
                  </Field>
                  <Field label="Email Reference Given">
                    <select value={emailReferenceGiven} onChange={(e) => setEmailReferenceGiven(e.target.value as 'Yes' | 'No')} className={inputCls}>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </Field>
                  <Field label="Phone Reference Given">
                    <select value={phoneReferenceGiven} onChange={(e) => setPhoneReferenceGiven(e.target.value as 'Yes' | 'No')} className={inputCls}>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </Field>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-2">
                  BGC Status is read-only for Marketing Managers — Compliance verifies and updates it after review.
                </p>
              </div>
            </div>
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
