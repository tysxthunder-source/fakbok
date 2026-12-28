import { useState } from 'react';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import {
  CATEGORY_MAP,
  formatRelativeThai,
  formatRoomLabel,
  type SentNoteRef,
} from '../types/board';

interface SentHistoryViewProps {
  notes: SentNoteRef[];
  loading: boolean;
  onOpenRoom: (grade: number, roomNumber: number) => void;
  onDelete: (note: SentNoteRef) => Promise<void>;
  onOpenComposer: () => void;
}

export function SentHistoryView({
  notes,
  loading,
  onOpenRoom,
  onDelete,
  onOpenComposer,
}: SentHistoryViewProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleConfirmDelete = async (note: SentNoteRef) => {
    setBusyId(note.messageId);
    try {
      await onDelete(note);
    } finally {
      setBusyId(null);
      setConfirmingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b-2 border-line pb-5">
        <div>
          <p className="text-xs font-mono font-semibold text-cobalt mb-1">
            คลังส่วนตัว
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            ข้อความที่ฉันส่ง
          </h1>
          <p className="text-sm text-ink-muted mt-1.5">
            เห็นได้เฉพาะคุณคนเดียว แม้ข้อความที่ส่งแบบไม่ระบุชื่อ
          </p>
        </div>
        <p className="text-sm font-mono font-bold tabular-nums text-ink">
          {notes.length} รายการ
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 bg-surface border-2 border-line shadow-brutal-sm animate-pulse"
            />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <div className="bg-surface border-2 border-line shadow-brutal p-10 text-center">
          <h2 className="font-display text-xl font-bold text-ink mb-2">
            คุณยังไม่เคยฝากบอกใคร
          </h2>
          <p className="text-sm text-ink-muted mb-6">
            ลองส่งข้อความแรกไปหาเพื่อน รุ่นพี่ หรือรุ่นน้องสักห้องดูสิ
          </p>
          <button
            type="button"
            onClick={onOpenComposer}
            className="brutal-btn px-5 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap"
          >
            ฝากบอกข้อความแรก
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {notes.map((note) => {
            const cat = CATEGORY_MAP[note.category] ?? CATEGORY_MAP.whisper;
            const isConfirming = confirmingId === note.messageId;
            const isBusy = busyId === note.messageId;

            return (
              <article
                key={note.messageId}
                className="bg-surface border-2 border-line shadow-brutal-sm p-5 sm:p-6 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line-soft">
                  <div className="flex items-center gap-2 text-xs text-ink-subtle">
                    <span className="font-mono tabular-nums font-bold text-ink">
                      {formatRoomLabel(note.grade, note.roomNumber, note.roomId)}
                    </span>
                    <span aria-hidden="true">/</span>
                    <span className={`font-semibold ${cat.accentText}`}>{cat.label}</span>
                    <span aria-hidden="true">/</span>
                    <span>{note.isAnonymous ? 'ไม่ระบุชื่อ' : 'แสดงชื่อ'}</span>
                    {(note.attachmentCount ?? 0) > 0 && (
                      <>
                        <span aria-hidden="true">/</span>
                        <span className="font-mono font-semibold text-cobalt tabular-nums whitespace-nowrap">
                          แนบ {note.attachmentCount} ไฟล์
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">/</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeThai(note.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenRoom(note.grade, note.roomNumber)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-cobalt hover:underline underline-offset-4 decoration-2 px-2 py-1 cursor-pointer whitespace-nowrap"
                    >
                      เปิดห้อง
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          disabled={isBusy}
                          className="text-xs font-medium text-ink-muted hover:text-ink px-1.5 py-1 cursor-pointer whitespace-nowrap"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(note)}
                          disabled={isBusy}
                          className="text-xs font-bold text-rose hover:underline px-1.5 py-1 cursor-pointer whitespace-nowrap"
                        >
                          {isBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingId(note.messageId)}
                        aria-label="ลบข้อความนี้"
                        className="p-1.5 text-ink-subtle hover:text-rose hover:bg-rose-soft cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-ink">
                    ถึง {note.recipientName}
                  </h3>
                  <p className="text-sm text-ink mt-1.5 leading-relaxed whitespace-pre-wrap break-words max-w-[68ch]">
                    {note.message}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
