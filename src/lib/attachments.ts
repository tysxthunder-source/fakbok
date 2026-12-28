import type { AttachmentKind } from '../types/board';
import { checkContentModeration } from './moderation';

export const ATTACHMENT_LIMITS = {
  maxFiles: 3,
  maxNameLength: 100,
  imageMaxBytes: 10 * 1024 * 1024, // 10 MB
  videoMaxBytes: 25 * 1024 * 1024, // 25 MB
  audioMaxBytes: 15 * 1024 * 1024, // 15 MB
  fileMaxBytes: 15 * 1024 * 1024, // 15 MB
  maxBytesAny: 25 * 1024 * 1024, // 25 MB
} as const;

export const ATTACHMENT_ACCEPT_ATTR =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z';

const BLOCKED_EXTENSIONS = new Set([
  'exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'sh', 'bash', 'ps1', 'vbs',
  'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'html', 'htm', 'xhtml', 'svg',
  'php', 'asp', 'aspx', 'jsp', 'apk', 'ipa', 'dmg', 'pkg', 'deb', 'rpm',
  'jar', 'pif', 'reg', 'dll',
]);

const EXTENSION_MIME_MAP: Record<string, { kind: AttachmentKind; mime: string }> = {
  // Images
  jpg: { kind: 'image', mime: 'image/jpeg' },
  jpeg: { kind: 'image', mime: 'image/jpeg' },
  png: { kind: 'image', mime: 'image/png' },
  webp: { kind: 'image', mime: 'image/webp' },
  gif: { kind: 'image', mime: 'image/gif' },
  // Videos
  mp4: { kind: 'video', mime: 'video/mp4' },
  webm: { kind: 'video', mime: 'video/webm' },
  mov: { kind: 'video', mime: 'video/quicktime' },
  m4v: { kind: 'video', mime: 'video/mp4' },
  // Audio
  mp3: { kind: 'audio', mime: 'audio/mpeg' },
  m4a: { kind: 'audio', mime: 'audio/mp4' },
  wav: { kind: 'audio', mime: 'audio/wav' },
  ogg: { kind: 'audio', mime: 'audio/ogg' },
  aac: { kind: 'audio', mime: 'audio/aac' },
  weba: { kind: 'audio', mime: 'audio/webm' },
  // Documents & archives
  pdf: { kind: 'file', mime: 'application/pdf' },
  txt: { kind: 'file', mime: 'text/plain' },
  csv: { kind: 'file', mime: 'text/csv' },
  doc: { kind: 'file', mime: 'application/msword' },
  docx: {
    kind: 'file',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  xls: { kind: 'file', mime: 'application/vnd.ms-excel' },
  xlsx: {
    kind: 'file',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  ppt: { kind: 'file', mime: 'application/vnd.ms-powerpoint' },
  pptx: {
    kind: 'file',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  zip: { kind: 'file', mime: 'application/zip' },
  rar: { kind: 'file', mime: 'application/vnd.rar' },
  '7z': { kind: 'file', mime: 'application/x-7z-compressed' },
};

export interface FileLike {
  name: string;
  size: number;
  type: string;
}

export function getFileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function sanitizeFileName(rawName: string): string {
  const base = (rawName.split(/[\\/]/).pop() ?? 'file')
    .replace(/[\u0000-\u001F\u007F<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) return 'file';
  const chars = Array.from(base);
  if (chars.length <= ATTACHMENT_LIMITS.maxNameLength) return base;

  const ext = getFileExtension(base);
  if (ext && ext.length <= 8) {
    const keep = ATTACHMENT_LIMITS.maxNameLength - ext.length - 1;
    const stem = chars.slice(0, Math.max(1, keep)).join('').trim();
    return `${stem}.${ext}`;
  }
  return chars.slice(0, ATTACHMENT_LIMITS.maxNameLength).join('').trim();
}

export function classifyAttachment(file: Pick<FileLike, 'name' | 'type'>): AttachmentKind | null {
  const ext = getFileExtension(file.name);
  if (BLOCKED_EXTENSIONS.has(ext)) return null;

  const mime = (file.type || '').toLowerCase().split(';')[0].trim();
  if (mime === 'image/svg+xml' || mime === 'text/html' || mime === 'application/xhtml+xml') {
    return null;
  }

  if (ext && EXTENSION_MIME_MAP[ext]) {
    // Disambiguate .webm audio vs video if browser reports audio/webm
    if (ext === 'webm' && mime.startsWith('audio/')) return 'audio';
    return EXTENSION_MIME_MAP[ext].kind;
  }

  if (mime.startsWith('image/')) {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime)) return 'image';
    return null;
  }
  if (mime.startsWith('video/')) {
    if (['video/mp4', 'video/webm', 'video/quicktime'].includes(mime)) return 'video';
    return null;
  }
  if (mime.startsWith('audio/')) {
    if (
      ['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/aac', 'audio/webm'].includes(mime)
    ) {
      return 'audio';
    }
    return null;
  }
  return null;
}

export function resolveSafeContentType(
  file: Pick<FileLike, 'name' | 'type'>,
  kind: AttachmentKind
): string {
  const mime = (file.type || '').toLowerCase().split(';')[0].trim();
  const ext = getFileExtension(file.name);

  if (ext && EXTENSION_MIME_MAP[ext]) {
    if (ext === 'webm' && mime === 'audio/webm') return 'audio/webm';
    return EXTENSION_MIME_MAP[ext].mime;
  }
  if (mime) return mime;
  if (kind === 'image') return 'image/jpeg';
  if (kind === 'video') return 'video/mp4';
  if (kind === 'audio') return 'audio/mpeg';
  return 'application/octet-stream';
}

export function getMaxBytesForKind(kind: AttachmentKind): number {
  if (kind === 'image') return ATTACHMENT_LIMITS.imageMaxBytes;
  if (kind === 'video') return ATTACHMENT_LIMITS.videoMaxBytes;
  if (kind === 'audio') return ATTACHMENT_LIMITS.audioMaxBytes;
  return ATTACHMENT_LIMITS.fileMaxBytes;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

export function getAttachmentKindLabel(kind: AttachmentKind): string {
  switch (kind) {
    case 'image':
      return 'รูปภาพ';
    case 'video':
      return 'วิดีโอ';
    case 'audio':
      return 'ไฟล์เสียง';
    default:
      return 'ไฟล์แนบ';
  }
}

export function validateAttachmentFile(
  file: FileLike,
  existingCount: number
): { ok: true; kind: AttachmentKind; contentType: string; safeName: string } | { ok: false; error: string } {
  if (existingCount >= ATTACHMENT_LIMITS.maxFiles) {
    return {
      ok: false,
      error: `แนบไฟล์ได้สูงสุด ${ATTACHMENT_LIMITS.maxFiles} ไฟล์ต่อโพสต์`,
    };
  }

  const ext = getFileExtension(file.name);
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `ไม่อนุญาตให้แนบไฟล์ประเภท .${ext} เพื่อความปลอดภัยของระบบ`,
    };
  }

  const kind = classifyAttachment(file);
  if (!kind) {
    return {
      ok: false,
      error:
        'รองรับเฉพาะรูปภาพ (JPG/PNG/WEBP/GIF), วิดีโอ (MP4/WEBM/MOV), เสียง (MP3/M4A/WAV/OGG) และเอกสาร (PDF/DOC/XLS/PPT/TXT/CSV/ZIP/RAR/7Z)',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'ไฟล์ว่างเปล่าหรืออ่านขนาดไฟล์ไม่ได้' };
  }

  const maxBytes = getMaxBytesForKind(kind);
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `${getAttachmentKindLabel(kind)} "${sanitizeFileName(file.name)}" มีขนาดใหญ่เกินไป (สูงสุด ${formatFileSize(maxBytes)})`,
    };
  }

  const safeName = sanitizeFileName(file.name);
  const nameModeration = checkContentModeration(safeName.replace(/\.[^.]+$/, ''));
  if (!nameModeration.ok) {
    return {
      ok: false,
      error: `ชื่อไฟล์ "${safeName}" ไม่เหมาะสม กรุณาเปลี่ยนชื่อไฟล์ก่อนแนบ`,
    };
  }

  return {
    ok: true,
    kind,
    contentType: resolveSafeContentType(file, kind),
    safeName,
  };
}

export function buildStoragePath(
  roomId: string,
  uid: string,
  attachmentId: string,
  rawName: string
): string {
  const ext = getFileExtension(rawName);
  const safeExt = ext ? `.${ext}` : '';
  return `attachments/${roomId}/${uid}/${attachmentId}${safeExt}`;
}

export function formatStorageErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : String(err);

  if (raw.includes('storage/bucket-not-found') || raw.includes('storage/project-not-found')) {
    return 'ยังไม่ได้เปิดใช้งาน Firebase Storage ในโปรเจกต์ กรุณาเปิดใช้งานใน Firebase Console → Build → Storage ก่อนอัปโหลดไฟล์';
  }
  if (raw.includes('storage/unauthorized')) {
    return 'อัปโหลดไฟล์ไม่สำเร็จ (storage/unauthorized) กรุณาตรวจสอบว่าเข้าสู่ระบบด้วยบัญชี Google ที่ยืนยันแล้ว และตั้งค่า Storage Rules ใน Firebase Console แล้ว';
  }
  if (raw.includes('storage/quota-exceeded')) {
    return 'พื้นที่เก็บไฟล์เต็มชั่วคราว (quota exceeded) กรุณาลบไฟล์เก่าหรือลองใหม่ภายหลัง';
  }
  if (raw.includes('storage/canceled')) {
    return 'ยกเลิกการอัปโหลดไฟล์แล้ว';
  }
  if (raw.includes('storage/retry-limit-exceeded') || raw.includes('network')) {
    return 'อัปโหลดไฟล์ไม่สำเร็จเนื่องจากเครือข่ายขัดข้อง กรุณาลองอีกครั้ง';
  }
  if (raw.includes('storage/invalid-checksum') || raw.includes('storage/unknown')) {
    return 'อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองเลือกไฟล์ใหม่อีกครั้ง หรือตรวจสอบว่าเปิดใช้งาน Firebase Storage แล้ว';
  }
  return `อัปโหลดไฟล์ไม่สำเร็จ: ${raw}`;
}
