import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Heart,
  MessageSquare,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { AttachmentViewer } from './AttachmentViewer';
import {
  deleteMessageReply,
  mapReplyDoc,
  sendMessageReply,
  validateReplyInput,
} from '../lib/boardService';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { checkContentModeration } from '../lib/moderation';
import { formatSendErrorMessage } from '../lib/sendErrors';
import {
  CATEGORY_MAP,
  formatRelativeThai,
  formatSenderLine,
  getRoomCountForGrade,
  LIMITS,
  SCHOOL_GRADES,
  type MessageReply,
  type RoomMessage,
} from '../types/board';

interface NoteCardProps {
  note: RoomMessage;
  isHearted: boolean;
  canDelete: boolean;
  currentUserUid: string;
  defaultUserName: string;
  isAdmin: boolean;
  isJustArrived: boolean;
  onToggleHeart: (note: RoomMessage) => Promise<void>;
  onDelete: (note: RoomMessage) => Promise<void>;
}

export function NoteCard({
  note,
  isHearted,
  canDelete,
  currentUserUid,
  defaultUserName,
  isAdmin,
  isJustArrived,
  onToggleHeart,
  onDelete,
}: NoteCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busyHeart, setBusyHeart] = useState(false);
  const [busyDelete, setBusyDelete] = useState(false);

  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replies, setReplies] = useState<MessageReply[]>([]);
  const [repliesLoaded, setRepliesLoaded] = useState(false);
  const [replyLoadError, setReplyLoadError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [replyAnon, setReplyAnon] = useState(true);
  const [replyDisplay, setReplyDisplay] = useState(defaultUserName);
  const [replyGrade, setReplyGrade] = useState(0);
  const [replyRoom, setReplyRoom] = useState(0);
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<string | null>(null);
  const [busyReplyDeleteId, setBusyReplyDeleteId] = useState<string | null>(null);

  const category = CATEGORY_MAP[note.category] ?? CATEGORY_MAP.whisper;

  // Lazy live listener: only subscribe to replies when the user opens this thread (saves Firestore read units)
  useEffect(() => {
    if (!repliesOpen) return;

    setReplyLoadError(null);
    const path = `rooms/${note.roomId}/messages/${note.id}/replies`;
    const repliesQuery = query(
      collection(db, 'rooms', note.roomId, 'messages', note.id, 'replies'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );

    const unsub = onSnapshot(
      repliesQuery,
      (snapshot) => {
        setReplies(snapshot.docs.map(mapReplyDoc));
        setRepliesLoaded(true);
      },
      (err) => {
        setReplyLoadError('โหลดคำตอบกลับไม่สำเร็จ กรุณาลองเปิดใหม่อีกครั้ง');
        setRepliesLoaded(true);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsub;
  }, [repliesOpen, note.roomId, note.id]);

  const liveModerationWarning = useMemo(() => {
    const trimmedBody = replyText.trim();
    if (trimmedBody.length >= 2) {
      const check = checkContentModeration(trimmedBody);
      if (!check.ok) return check.message;
    }
    if (!replyAnon && replyDisplay.trim().length >= 2) {
      const nameCheck = checkContentModeration(replyDisplay.trim());
      if (!nameCheck.ok) return nameCheck.message;
    }
    return null;
  }, [replyText, replyAnon, replyDisplay]);

  const displayedReplyCount = repliesLoaded
    ? Math.max(replies.length, 0)
    : Math.max(note.replyCount ?? 0, 0);

  const replyRoomCount = replyGrade > 0 ? getRoomCountForGrade(replyGrade) : 0;
  const replyRoomOptions = Array.from({ length: replyRoomCount }, (_, i) => i + 1);

  const handleHeart = async () => {
    if (busyHeart) return;
    setBusyHeart(true);
    try {
      await onToggleHeart(note);
    } finally {
      setBusyHeart(false);
    }
  };

  const handleDelete = async () => {
    if (busyDelete) return;
    setBusyDelete(true);
    try {
      await onDelete(note);
    } finally {
      setBusyDelete(false);
      setConfirmingDelete(false);
    }
  };

  const handleReplyGradeChange = (nextGrade: number) => {
    setReplyGrade(nextGrade);
    if (nextGrade === 0) {
      setReplyRoom(0);
      return;
    }
    const max = getRoomCountForGrade(nextGrade);
    if (replyRoom === 0 || replyRoom > max) {
      setReplyRoom(1);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReplyError(null);

    const payload = {
      roomId: note.roomId,
      messageId: note.id,
      message: replyText,
      isAnonymous: replyAnon,
      senderDisplay: replyAnon ? 'ไม่ระบุชื่อ' : replyDisplay,
      senderGrade: replyGrade,
      senderRoom: replyGrade > 0 ? replyRoom : 0,
    };

    const validationError = validateReplyInput(payload);
    if (validationError) {
      setReplyError(validationError);
      return;
    }

    setReplySubmitting(true);
    try {
      await sendMessageReply(payload);
      setReplyText('');
    } catch (err) {
      setReplyError(formatSendErrorMessage(err));
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleDeleteReply = async (replyId: string) => {
    if (busyReplyDeleteId) return;
    setBusyReplyDeleteId(replyId);
    setReplyError(null);
    try {
      await deleteMessageReply(note.roomId, note.id, replyId);
    } catch {
      setReplyError('ลบคำตอบกลับไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setBusyReplyDeleteId(null);
      setConfirmDeleteReplyId(null);
    }
  };

  return (
    <article
      className={`bg-surface border-2 transition-transform ${
        isJustArrived
          ? 'border-cobalt shadow-brutal-blue animate-note-arrive'
          : 'border-line shadow-brutal-sm hover:shadow-brutal'
      }`}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-3.5 pb-3 border-b border-line-soft">
          <div className="flex items-center gap-2 text-xs text-ink-subtle min-w-0">
            <span className={`font-semibold whitespace-nowrap ${category.accentText}`}>
              {category.label}
            </span>
            <span aria-hidden="true">/</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {formatRelativeThai(note.createdAt)}
            </span>
            {isJustArrived && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-bold text-cobalt whitespace-nowrap">มาใหม่</span>
              </>
            )}
          </div>

          {canDelete && (
            <div className="flex items-center gap-2 shrink-0">
              {confirmingDelete ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={busyDelete}
                    className="text-xs font-medium text-ink-muted hover:text-ink px-2 py-1 cursor-pointer whitespace-nowrap"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={busyDelete}
                    className="text-xs font-bold text-rose hover:underline px-2 py-1 cursor-pointer whitespace-nowrap"
                  >
                    {busyDelete ? 'กำลังลบ...' : 'ยืนยันลบ'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="ลบข้อความนี้"
                  className="p-1.5 text-ink-subtle hover:text-rose hover:bg-rose-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        <h3 className="font-display text-xl font-bold text-ink mb-2.5 leading-snug tracking-tight">
          ถึง {note.recipientName}
        </h3>

        <p className="text-[15px] text-ink leading-[1.7] whitespace-pre-wrap break-words max-w-[68ch] mb-5">
          {note.message}
        </p>

        {note.attachments && note.attachments.length > 0 && (
          <AttachmentViewer attachments={note.attachments} />
        )}

        <div className="pt-3.5 border-t border-line-soft flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-ink-muted truncate">
            จาก {formatSenderLine(note)}
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRepliesOpen((prev) => !prev)}
              aria-expanded={repliesOpen}
              aria-label={repliesOpen ? 'ซ่อนการตอบกลับ' : 'เปิดดูและตอบกลับโพสต์นี้'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums font-mono ${
                repliesOpen
                  ? 'bg-cobalt text-white border-line'
                  : 'bg-surface text-ink border-line hover:bg-cobalt-soft hover:border-cobalt hover:text-cobalt'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="font-sans">ตอบกลับ</span>
              <span>{displayedReplyCount}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleHeart()}
              disabled={busyHeart}
              aria-pressed={isHearted}
              aria-label={isHearted ? 'ยกเลิกถูกใจ' : 'กดถูกใจข้อความ'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums font-mono ${
                isHearted
                  ? 'bg-rose-soft text-rose border-rose'
                  : 'bg-surface text-ink border-line hover:bg-cobalt-soft hover:border-cobalt hover:text-cobalt'
              }`}
            >
              <Heart
                className="w-3.5 h-3.5"
                fill={isHearted ? 'currentColor' : 'none'}
              />
              {note.heartCount}
            </button>
          </div>
        </div>
      </div>

      {repliesOpen && (
        <div className="border-t-2 border-line bg-canvas p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-ink">
              คำตอบกลับ ({displayedReplyCount})
            </p>
            <button
              type="button"
              onClick={() => setRepliesOpen(false)}
              className="text-xs font-semibold text-ink-muted hover:text-cobalt cursor-pointer"
            >
              พับเก็บ
            </button>
          </div>

          {replyLoadError && (
            <p className="text-xs text-rose font-semibold bg-rose-soft border-2 border-rose px-3 py-2" role="alert">
              {replyLoadError}
            </p>
          )}

          {!repliesLoaded ? (
            <p className="text-xs text-ink-muted py-2">กำลังโหลดคำตอบกลับ...</p>
          ) : replies.length === 0 ? (
            <p className="text-xs text-ink-subtle py-2">
              ยังไม่มีคำตอบกลับ เป็นคนแรกที่ตอบกลับโพสต์นี้ได้เลย
            </p>
          ) : (
            <div className="space-y-2.5">
              {replies.map((reply) => {
                const canDeleteReply = reply.senderUid === currentUserUid || isAdmin;
                const isConfirming = confirmDeleteReplyId === reply.id;
                const isBusy = busyReplyDeleteId === reply.id;

                return (
                  <div
                    key={reply.id}
                    className="bg-surface border-2 border-line px-3.5 py-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-ink-subtle">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-ink truncate">
                          {formatSenderLine(reply)}
                        </span>
                        <span aria-hidden="true">/</span>
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {formatRelativeThai(reply.createdAt)}
                        </span>
                      </div>

                      {canDeleteReply && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReplyId(null)}
                                disabled={isBusy}
                                className="text-[11px] font-medium text-ink-muted hover:text-ink cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteReply(reply.id)}
                                disabled={isBusy}
                                className="text-[11px] font-bold text-rose hover:underline cursor-pointer"
                              >
                                {isBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReplyId(reply.id)}
                              aria-label="ลบคำตอบกลับนี้"
                              className="p-1 text-ink-subtle hover:text-rose hover:bg-rose-soft cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="text-sm text-ink leading-relaxed whitespace-pre-wrap break-words">
                      {reply.message}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={(e) => void handleReplySubmit(e)} className="pt-3 border-t border-line-soft space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center border-2 border-line bg-surface shrink-0">
                <button
                  type="button"
                  onClick={() => setReplyAnon(true)}
                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                    replyAnon ? 'bg-cobalt text-white' : 'text-ink hover:bg-cobalt-soft'
                  }`}
                >
                  ไม่ระบุชื่อ
                </button>
                <button
                  type="button"
                  onClick={() => setReplyAnon(false)}
                  className={`px-2.5 py-1 text-[11px] font-bold border-l-2 border-line cursor-pointer whitespace-nowrap ${
                    !replyAnon ? 'bg-cobalt text-white' : 'text-ink hover:bg-cobalt-soft'
                  }`}
                >
                  แสดงชื่อ
                </button>
              </div>

              <span className="text-[11px] font-mono font-semibold tabular-nums text-ink-subtle">
                {replyText.length}/{LIMITS.replyMax}
              </span>
            </div>

            {!replyAnon && (
              <input
                type="text"
                value={replyDisplay}
                onChange={(e) => setReplyDisplay(e.target.value)}
                maxLength={LIMITS.senderDisplayMax}
                placeholder="ชื่อที่แสดงในคำตอบกลับ"
                aria-label="ชื่อผู้ตอบกลับ"
                required
                className="w-full h-9 px-3 text-xs bg-surface border-2 border-line text-ink placeholder:text-ink-subtle"
              />
            )}

            <div className="grid grid-cols-2 gap-2">
              <select
                value={replyGrade}
                onChange={(e) => handleReplyGradeChange(Number(e.target.value))}
                aria-label="ชั้นเรียนผู้ตอบกลับ (ไม่บังคับ)"
                className="h-9 px-2.5 text-xs bg-surface border-2 border-line text-ink"
              >
                <option value={0}>ชั้น (ไม่ระบุ)</option>
                {SCHOOL_GRADES.map((g) => (
                  <option key={g.grade} value={g.grade}>
                    {g.label}
                  </option>
                ))}
              </select>

              <select
                value={replyRoom}
                disabled={replyGrade === 0}
                onChange={(e) => setReplyRoom(Number(e.target.value))}
                aria-label="ห้องผู้ตอบกลับ (ไม่บังคับ)"
                className="h-9 px-2.5 text-xs font-mono tabular-nums bg-surface border-2 border-line text-ink disabled:opacity-50"
              >
                {replyGrade === 0 ? (
                  <option value={0}>ห้อง (ไม่ระบุ)</option>
                ) : (
                  replyRoomOptions.map((num) => (
                    <option key={num} value={num}>
                      ห้อง {num}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                value={replyText}
                onChange={(e) => {
                  setReplyText(e.target.value);
                  if (replyError) setReplyError(null);
                }}
                maxLength={LIMITS.replyMax}
                rows={2}
                required
                placeholder="พิมพ์คำตอบกลับอย่างสุภาพ..."
                aria-label="ข้อความตอบกลับ"
                className="flex-1 p-2.5 text-sm bg-surface border-2 border-line text-ink placeholder:text-ink-subtle resize-none leading-snug"
              />

              <button
                type="submit"
                disabled={replySubmitting || Boolean(liveModerationWarning)}
                className="brutal-btn sm:self-end inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {replySubmitting ? 'กำลังส่ง...' : 'ส่งคำตอบ'}
              </button>
            </div>

            {(liveModerationWarning || replyError) && (
              <p
                className="flex items-start gap-2 text-xs text-rose font-semibold bg-rose-soft border-2 border-rose px-3 py-2"
                role="alert"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{liveModerationWarning ?? replyError}</span>
              </p>
            )}
          </form>
        </div>
      )}
    </article>
  );
}
