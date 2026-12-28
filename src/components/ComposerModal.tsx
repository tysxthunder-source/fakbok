import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FileText,
  Image as ImageIcon,
  Music,
  Paperclip,
  Send,
  ShieldAlert,
  Video,
  X,
} from 'lucide-react';
import { RulesContent } from './RulesView';
import {
  ATTACHMENT_ACCEPT_ATTR,
  ATTACHMENT_LIMITS,
  formatFileSize,
  formatStorageErrorMessage,
  getAttachmentKindLabel,
  validateAttachmentFile,
} from '../lib/attachments';
import { sendRoomMessage, validateSendInput } from '../lib/boardService';
import { checkFieldsModeration } from '../lib/moderation';
import { formatSendErrorMessage } from '../lib/sendErrors';
import {
  deletePostAttachments,
  uploadPostAttachments,
} from '../lib/storageService';
import {
  buildRoomId,
  DEFAULT_CATEGORY_FOR_TARGET,
  formatBoardTitle,
  formatRoomLabel,
  getBoardTargetType,
  getRoomCountForGrade,
  LIMITS,
  NOTE_CATEGORIES,
  SCHOOL_GRADES,
  type AttachmentKind,
  type BoardTargetType,
  type NoteCategory,
  type PostAttachment,
} from '../types/board';

interface ComposerModalProps {
  open: boolean;
  defaultGrade: number;
  defaultRoomNumber: number;
  defaultUserName: string;
  onClose: () => void;
  onSent: (grade: number, roomNumber: number) => void;
}

interface PendingAttachment {
  id: string;
  file: File;
  safeName: string;
  kind: AttachmentKind;
  previewUrl: string | null;
}

const TARGET_TABS: { id: BoardTargetType; label: string; hint: string }[] = [
  { id: 'all', label: 'ทั้งโรงเรียน', hint: 'ขายของ · ประชาสัมพันธ์ · ตามหาคน' },
  { id: 'teachers', label: 'คุณครู', hint: 'ส่งถึงคุณครูหรือกลุ่มสาระ' },
  { id: 'room', label: 'เจาะจงห้อง', hint: 'เลือกชั้นและห้อง 1–81' },
];

function KindIcon({ kind }: { kind: AttachmentKind }) {
  if (kind === 'image') return <ImageIcon className="w-4 h-4 text-cobalt shrink-0" />;
  if (kind === 'video') return <Video className="w-4 h-4 text-cobalt shrink-0" />;
  if (kind === 'audio') return <Music className="w-4 h-4 text-cobalt shrink-0" />;
  return <FileText className="w-4 h-4 text-cobalt shrink-0" />;
}

export function ComposerModal({
  open,
  defaultGrade,
  defaultRoomNumber,
  defaultUserName,
  onClose,
  onSent,
}: ComposerModalProps) {
  const [targetType, setTargetType] = useState<BoardTargetType>(() =>
    getBoardTargetType(defaultGrade, defaultRoomNumber)
  );
  const [grade, setGrade] = useState(defaultGrade >= 1 ? defaultGrade : 5);
  const [roomNumber, setRoomNumber] = useState(defaultGrade >= 1 ? defaultRoomNumber : 1);
  const [recipientName, setRecipientName] = useState('');
  const [category, setCategory] = useState<NoteCategory>('announce');
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [senderDisplay, setSenderDisplay] = useState(defaultUserName);
  const [senderGrade, setSenderGrade] = useState(0);
  const [senderRoom, setSenderRoom] = useState(0);
  const [pendingFiles, setPendingFiles] = useState<PendingAttachment[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [showRulesPanel, setShowRulesPanel] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentBoard, setSentBoard] = useState<{ grade: number; roomNumber: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingFilesRef = useRef<PendingAttachment[]>([]);
  pendingFilesRef.current = pendingFiles;

  const revokeAllPreviews = (items: PendingAttachment[]) => {
    items.forEach((item) => {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
  };

  useEffect(() => {
    return () => {
      revokeAllPreviews(pendingFilesRef.current);
    };
  }, []);

  useEffect(() => {
    if (open) {
      const nextTarget = getBoardTargetType(defaultGrade, defaultRoomNumber);
      setTargetType(nextTarget);
      if (nextTarget === 'room') {
        setGrade(defaultGrade);
        setRoomNumber(defaultRoomNumber);
      } else {
        setGrade((prev) => (prev >= 1 && prev <= 6 ? prev : 5));
        setRoomNumber((prev) => (prev >= 1 ? prev : 1));
      }
      setRecipientName('');
      setMessage('');
      setCategory(DEFAULT_CATEGORY_FOR_TARGET[nextTarget]);
      setPendingFiles((prev) => {
        revokeAllPreviews(prev);
        return [];
      });
      setUploadProgress(null);
      setAcceptedRules(false);
      setShowRulesPanel(false);
      setError(null);
      setSentBoard(null);
      if (!senderDisplay && defaultUserName) {
        setSenderDisplay(defaultUserName);
      }
    }
  }, [open, defaultGrade, defaultRoomNumber, defaultUserName]);

  const liveModerationWarning = useMemo(() => {
    const r = recipientName.trim();
    const m = message.trim();
    const s = isAnonymous ? '' : senderDisplay.trim();
    if (!r && !m && !s) return null;
    const res = checkFieldsModeration({
      recipientName: r.length >= 2 ? r : undefined,
      message: m.length >= 2 ? m : '',
      senderDisplay: s.length >= 2 ? s : undefined,
    });
    return res.ok ? null : res.message;
  }, [recipientName, message, isAnonymous, senderDisplay]);

  if (!open) return null;

  const targetRoomCount = getRoomCountForGrade(grade);
  const targetRoomOptions = Array.from({ length: targetRoomCount }, (_, idx) => idx + 1);
  const senderRoomCount = senderGrade > 0 ? getRoomCountForGrade(senderGrade) : 0;
  const senderRoomOptions = Array.from({ length: senderRoomCount }, (_, idx) => idx + 1);

  const resolvedGrade = targetType === 'room' ? grade : 0;
  const resolvedRoomNumber = targetType === 'all' ? 0 : targetType === 'teachers' ? 1 : roomNumber;
  const resolvedRoomId = buildRoomId(resolvedGrade, resolvedRoomNumber);
  const destinationLabel = formatBoardTitle(resolvedGrade, resolvedRoomNumber);
  const destinationShort = formatRoomLabel(resolvedGrade, resolvedRoomNumber);

  const handleTargetChange = (next: BoardTargetType) => {
    setTargetType(next);
    setCategory(DEFAULT_CATEGORY_FOR_TARGET[next]);
    setError(null);
  };

  const handleGradeChange = (nextGrade: number) => {
    setGrade(nextGrade);
    const max = getRoomCountForGrade(nextGrade);
    if (roomNumber > max) {
      setRoomNumber(max);
    }
  };

  const handleSenderGradeChange = (nextGrade: number) => {
    setSenderGrade(nextGrade);
    if (nextGrade === 0) {
      setSenderRoom(0);
      return;
    }
    const max = getRoomCountForGrade(nextGrade);
    if (senderRoom === 0 || senderRoom > max) {
      setSenderRoom(1);
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    setError(null);
    const additions: PendingAttachment[] = [];
    let currentCount = pendingFiles.length;

    for (const file of selected) {
      const check = validateAttachmentFile(file, currentCount);
      if (!check.ok) {
        setError(check.error);
        break;
      }
      const previewUrl = check.kind === 'image' ? URL.createObjectURL(file) : null;
      additions.push({
        id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        safeName: check.safeName,
        kind: check.kind,
        previewUrl,
      });
      currentCount += 1;
    }

    if (additions.length > 0) {
      setPendingFiles((prev) => [...prev, ...additions]);
    }
  };

  const handleRemoveFile = (id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!acceptedRules) {
      setError('กรุณายอมรับกฎและกติกาในการส่งข้อความก่อนกดส่ง');
      return;
    }

    const basePayload = {
      grade: resolvedGrade,
      roomNumber: resolvedRoomNumber,
      recipientName,
      message,
      category,
      isAnonymous,
      senderDisplay: isAnonymous ? 'ไม่ระบุชื่อ' : senderDisplay,
      senderGrade,
      senderRoom: senderGrade > 0 ? senderRoom : 0,
    };

    const validationError = validateSendInput(basePayload);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    let uploadedAttachments: PostAttachment[] = [];

    try {
      if (pendingFiles.length > 0) {
        setUploadProgress(0);
        try {
          uploadedAttachments = await uploadPostAttachments(
            resolvedRoomId,
            pendingFiles.map((item) => item.file),
            (pct) => setUploadProgress(pct)
          );
        } catch (storageErr) {
          setError(formatStorageErrorMessage(storageErr));
          return;
        }
      }

      await sendRoomMessage({
        ...basePayload,
        attachments: uploadedAttachments,
      });

      setSentBoard({ grade: resolvedGrade, roomNumber: resolvedRoomNumber });
      setRecipientName('');
      setMessage('');
      setPendingFiles((prev) => {
        revokeAllPreviews(prev);
        return [];
      });
    } catch (err) {
      if (uploadedAttachments.length > 0) {
        await deletePostAttachments(uploadedAttachments);
      }
      setError(formatSendErrorMessage(err));
    } finally {
      setUploadProgress(null);
      setSubmitting(false);
    }
  };

  const recipientLabel =
    targetType === 'all'
      ? 'หัวข้อหรือถึงใคร (เช่น ทุกคนใน รร., ตามหาคน, ขายของ)'
      : targetType === 'teachers'
        ? 'ถึงคุณครูท่านใด / กลุ่มสาระวิชา'
        : 'ถึงชื่อ (ชื่อเล่นหรือชื่อเพื่อน/พี่/น้อง)';

  const recipientPlaceholder =
    targetType === 'all'
      ? 'เช่น ขายคุกกี้หน้าตึก 2, ตามหาพี่เสื้อน้ำเงินโรงอาหาร'
      : targetType === 'teachers'
        ? 'เช่น ครูสมชาย (คณิต), คุณครูแนะแนว, ฝ่ายปกครอง'
        : 'เช่น พี่ภูมิ, น้องมายด์, หัวหน้าห้อง';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-ink/55"
        onClick={() => {
          if (!submitting) onClose();
        }}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
        className="relative z-10 w-full max-w-xl max-h-[92vh] overflow-y-auto bg-surface border-2 border-line shadow-brutal-blue"
      >
        <div className="px-6 py-4 bg-cobalt text-white border-b-2 border-line flex items-center justify-between gap-4 sticky top-0 z-10">
          <h2 id="composer-title" className="font-display text-lg font-bold tracking-tight">
            {showRulesPanel ? 'กฎและกติกาในการส่งข้อความ' : 'เขียนฝากบอกใหม่'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={() => (showRulesPanel ? setShowRulesPanel(false) : onClose())}
            aria-label={showRulesPanel ? 'กลับไปหน้าเขียนข้อความ' : 'ปิดหน้าต่างฝากบอก'}
            className="p-1.5 -mr-1.5 text-white hover:bg-cobalt-hover cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {showRulesPanel ? (
          <div className="p-6 space-y-5">
            <RulesContent compact />
            <div className="flex items-center justify-end gap-3 pt-2 border-t-2 border-line">
              <button
                type="button"
                onClick={() => {
                  setAcceptedRules(true);
                  setShowRulesPanel(false);
                }}
                className="brutal-btn px-5 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap"
              >
                รับทราบและกลับไปส่งข้อความ
              </button>
            </div>
          </div>
        ) : sentBoard ? (
          <div className="p-8 text-center">
            <div className="w-14 h-14 bg-cobalt text-white border-2 border-line shadow-brutal-sm flex items-center justify-center mx-auto mb-5">
              <Check className="w-7 h-7 stroke-[2.5]" />
            </div>
            <h3 className="font-display text-2xl font-bold text-ink mb-2">
              ส่งไปที่ {formatBoardTitle(sentBoard.grade, sentBoard.roomNumber)} แล้ว
            </h3>
            <p className="text-sm text-ink-muted mb-7 leading-relaxed">
              ข้อความของคุณขึ้นแสดงที่ {formatBoardTitle(sentBoard.grade, sentBoard.roomNumber)} เรียบร้อยแล้ว
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onSent(sentBoard.grade, sentBoard.roomNumber);
                  onClose();
                }}
                className="brutal-btn px-5 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap"
              >
                ไปดูที่ {formatRoomLabel(sentBoard.grade, sentBoard.roomNumber)}
              </button>
              <button
                type="button"
                onClick={() => setSentBoard(null)}
                className="brutal-btn px-5 py-2.5 text-sm font-bold text-ink bg-surface border-2 border-line shadow-brutal-sm hover:bg-cobalt-soft cursor-pointer whitespace-nowrap"
              >
                ฝากบอกเพิ่ม
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
            <div>
              <p className="text-xs font-bold text-ink mb-2">ส่งถึงช่องทางไหน</p>
              <div
                className="grid grid-cols-3 border-2 border-line bg-surface"
                role="tablist"
                aria-label="เลือกช่องทางปลายทาง"
              >
                {TARGET_TABS.map((tab, idx) => {
                  const active = targetType === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleTargetChange(tab.id)}
                      className={`py-2.5 px-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        idx > 0 ? 'border-l-2 border-line' : ''
                      } ${
                        active
                          ? 'bg-ink text-white'
                          : 'text-ink hover:bg-cobalt-soft'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-ink-subtle mt-1.5">
                {TARGET_TABS.find((t) => t.id === targetType)?.hint}
              </p>
            </div>

            {targetType === 'room' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="target-grade" className="block text-xs font-bold text-ink mb-1.5">
                    ถึงชั้น
                  </label>
                  <select
                    id="target-grade"
                    value={grade}
                    onChange={(e) => handleGradeChange(Number(e.target.value))}
                    className="w-full h-11 px-3 text-sm font-medium bg-canvas border-2 border-line text-ink focus:bg-surface"
                  >
                    {SCHOOL_GRADES.map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.label} ({g.roomCount} ห้อง)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="target-room" className="block text-xs font-bold text-ink mb-1.5">
                    ห้อง
                  </label>
                  <select
                    id="target-room"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(Number(e.target.value))}
                    className="w-full h-11 px-3 text-sm font-mono font-medium tabular-nums bg-canvas border-2 border-line text-ink focus:bg-surface"
                  >
                    {targetRoomOptions.map((num) => (
                      <option key={num} value={num}>
                        ห้อง {num} ({formatRoomLabel(grade, num)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="recipient-name" className="block text-xs font-bold text-ink mb-1.5">
                {recipientLabel}
              </label>
              <input
                id="recipient-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                maxLength={LIMITS.recipientMax}
                placeholder={recipientPlaceholder}
                required
                className="w-full h-11 px-3.5 text-sm bg-canvas border-2 border-line text-ink placeholder:text-ink-subtle focus:bg-surface"
              />
            </div>

            <div>
              <p className="text-xs font-bold text-ink mb-1.5">หมวดข้อความ</p>
              <div className="flex flex-wrap gap-1.5">
                {NOTE_CATEGORIES.map((cat) => {
                  const active = cat.id === category;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-3 py-1.5 text-xs font-bold border-2 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-ink text-white border-line shadow-brutal-blue-sm'
                          : 'bg-surface border-line text-ink hover:bg-cobalt-soft'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="note-message" className="text-xs font-bold text-ink">
                  ข้อความฝากบอก
                </label>
                <span className="text-xs font-mono font-semibold tabular-nums text-ink-muted">
                  {message.length}/{LIMITS.messageMax}
                </span>
              </div>
              <textarea
                id="note-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={LIMITS.messageMax}
                rows={4}
                required
                placeholder={`พิมพ์ข้อความที่จะส่งไปยัง${destinationLabel}...`}
                className="w-full p-3.5 text-sm bg-canvas border-2 border-line text-ink placeholder:text-ink-subtle leading-relaxed focus:bg-surface resize-none"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">
                  แนบไฟล์ (ไม่บังคับ)
                </p>
                <span className="text-[11px] font-mono font-semibold text-ink-subtle tabular-nums">
                  {pendingFiles.length}/{ATTACHMENT_LIMITS.maxFiles} ไฟล์
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ATTACHMENT_ACCEPT_ATTR}
                onChange={handleFilesSelected}
                className="hidden"
              />

              <button
                type="button"
                disabled={submitting || pendingFiles.length >= ATTACHMENT_LIMITS.maxFiles}
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-line bg-canvas hover:bg-cobalt-soft disabled:opacity-50 transition-colors px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-ink cursor-pointer"
              >
                <Paperclip className="w-4 h-4 text-cobalt shrink-0" />
                <span>เพิ่มรูปภาพ · วิดีโอ · เสียง · เอกสาร</span>
              </button>

              <p className="text-[11px] text-ink-subtle leading-relaxed">
                รองรับ JPG/PNG/WEBP/GIF (≤10MB), MP4/WEBM/MOV (≤25MB), MP3/M4A/WAV/OGG (≤15MB) และ PDF/Office/TXT/ZIP (≤15MB)
              </p>

              {pendingFiles.length > 0 && (
                <div className="space-y-2 pt-1">
                  {pendingFiles.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 bg-surface border-2 border-line px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.safeName}
                            className="w-10 h-10 object-cover border border-line shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 bg-cobalt-soft border border-line flex items-center justify-center shrink-0">
                            <KindIcon kind={item.kind} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink truncate">
                            {item.safeName}
                          </p>
                          <p className="text-[11px] font-mono text-ink-subtle tabular-nums">
                            {getAttachmentKindLabel(item.kind)} · {formatFileSize(item.file.size)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleRemoveFile(item.id)}
                        aria-label={`ลบไฟล์ ${item.safeName}`}
                        className="p-1.5 text-ink-subtle hover:text-rose hover:bg-rose-soft cursor-pointer disabled:opacity-40 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {uploadProgress !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono font-bold text-cobalt tabular-nums">
                    <span>กำลังอัปโหลดไฟล์แนบ...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <progress
                    value={uploadProgress}
                    max={100}
                    aria-label="ความคืบหน้าการอัปโหลดไฟล์แนบ"
                    className="w-full h-3 border-2 border-line bg-canvas appearance-none [&::-webkit-progress-bar]:bg-canvas [&::-webkit-progress-value]:bg-cobalt [&::-moz-progress-bar]:bg-cobalt"
                  />
                </div>
              )}
            </div>

            <div className="pt-4 border-t-2 border-line space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-ink">ผู้ส่ง</p>
                  <p className="text-xs text-ink-subtle">
                    เลือกซ่อนชื่อได้ ระบบจะไม่แสดงตัวตนบนบอร์ด
                  </p>
                </div>
                <div className="flex items-center border-2 border-line bg-surface shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAnonymous(true)}
                    className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      isAnonymous ? 'bg-cobalt text-white' : 'text-ink hover:bg-cobalt-soft'
                    }`}
                  >
                    ไม่ระบุชื่อ
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAnonymous(false)}
                    className={`px-3 py-1.5 text-xs font-bold border-l-2 border-line transition-colors cursor-pointer whitespace-nowrap ${
                      !isAnonymous ? 'bg-cobalt text-white' : 'text-ink hover:bg-cobalt-soft'
                    }`}
                  >
                    แสดงชื่อ
                  </button>
                </div>
              </div>

              {!isAnonymous && (
                <div>
                  <label htmlFor="sender-display" className="block text-xs font-bold text-ink-muted mb-1">
                    ชื่อผู้ฝากที่แสดงบนบอร์ด
                  </label>
                  <input
                    id="sender-display"
                    type="text"
                    value={senderDisplay}
                    onChange={(e) => setSenderDisplay(e.target.value)}
                    maxLength={LIMITS.senderDisplayMax}
                    placeholder="เช่น น้องเฟิร์น"
                    required
                    className="w-full h-10 px-3 text-sm bg-canvas border-2 border-line text-ink placeholder:text-ink-subtle focus:bg-surface"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sender-grade" className="block text-xs font-bold text-ink-muted mb-1">
                    มาจากชั้น (ไม่บังคับ)
                  </label>
                  <select
                    id="sender-grade"
                    value={senderGrade}
                    onChange={(e) => handleSenderGradeChange(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm bg-canvas border-2 border-line text-ink focus:bg-surface"
                  >
                    <option value={0}>ไม่ระบุ</option>
                    {SCHOOL_GRADES.map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sender-room" className="block text-xs font-bold text-ink-muted mb-1">
                    มาจากห้อง (ไม่บังคับ)
                  </label>
                  <select
                    id="sender-room"
                    value={senderRoom}
                    disabled={senderGrade === 0}
                    onChange={(e) => setSenderRoom(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-canvas border-2 border-line text-ink disabled:opacity-50 focus:bg-surface"
                  >
                    {senderGrade === 0 ? (
                      <option value={0}>ไม่ระบุ</option>
                    ) : (
                      senderRoomOptions.map((num) => (
                        <option key={num} value={num}>
                          ห้อง {num}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-cobalt-soft border-2 border-line p-3.5 flex items-start gap-3">
              <input
                id="accept-rules"
                type="checkbox"
                checked={acceptedRules}
                onChange={(e) => setAcceptedRules(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-cobalt shrink-0 cursor-pointer"
              />
              <div className="text-xs leading-relaxed text-ink">
                <label htmlFor="accept-rules" className="font-semibold cursor-pointer">
                  ยืนยันว่าข้อความและไฟล์แนบนี้สุภาพ ไม่มีคำหยาบ ไม่บูลลี่ ไม่ละเมิดข้อมูลส่วนตัวผู้อื่น และไม่ผิดกติกา
                </label>{' '}
                <button
                  type="button"
                  onClick={() => setShowRulesPanel(true)}
                  className="inline-flex items-center gap-1 font-bold text-cobalt underline underline-offset-2 hover:text-cobalt-hover cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-3 h-3" />
                  อ่านกฎและกติกา
                </button>
              </div>
            </div>

            {(liveModerationWarning || error) && (
              <p
                className="flex items-start gap-2 text-sm text-rose font-semibold bg-rose-soft border-2 border-rose px-3.5 py-2.5"
                role="alert"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{liveModerationWarning ?? error}</span>
              </p>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting || Boolean(liveModerationWarning)}
                className="brutal-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? uploadProgress !== null
                    ? `กำลังอัปโหลด ${uploadProgress}%`
                    : 'กำลังส่ง...'
                  : `ส่งไปที่${destinationShort}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
