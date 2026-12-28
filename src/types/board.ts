import type { Timestamp } from 'firebase/firestore';

export type NoteCategory =
  | 'whisper'
  | 'crush'
  | 'praise'
  | 'study'
  | 'funny'
  | 'announce'
  | 'market'
  | 'find';

export type BoardTargetType = 'all' | 'teachers' | 'room';

export const ALL_BOARD_ID = 'all';
export const TEACHERS_BOARD_ID = 'teachers';

export interface BoardSelection {
  grade: number;
  roomNumber: number;
}

export interface GradeConfig {
  grade: number;
  label: string;
  shortLabel: string;
  roomCount: number;
  groupLabel: string;
}

// Verbatim school structure: M.1-M.3 have 14 rooms, M.4-M.6 have 13 rooms (81 classroom boards total)
export const SCHOOL_GRADES: GradeConfig[] = [
  { grade: 1, label: 'ม.1', shortLabel: 'ม.1', roomCount: 14, groupLabel: 'มัธยมต้น' },
  { grade: 2, label: 'ม.2', shortLabel: 'ม.2', roomCount: 14, groupLabel: 'มัธยมต้น' },
  { grade: 3, label: 'ม.3', shortLabel: 'ม.3', roomCount: 14, groupLabel: 'มัธยมต้น' },
  { grade: 4, label: 'ม.4', shortLabel: 'ม.4', roomCount: 13, groupLabel: 'มัธยมปลาย' },
  { grade: 5, label: 'ม.5', shortLabel: 'ม.5', roomCount: 13, groupLabel: 'มัธยมปลาย' },
  { grade: 6, label: 'ม.6', shortLabel: 'ม.6', roomCount: 13, groupLabel: 'มัธยมปลาย' },
];

export const TOTAL_ROOMS = SCHOOL_GRADES.reduce((sum, item) => sum + item.roomCount, 0);

export const SCHOOL_NAME_TH = 'โรงเรียนสมุทรสาครวิทยาลัย';
export const SCHOOL_NAME_EN = 'Samutsakhonwittayalai School';
export const SCHOOL_LOGO_PATH = '/assets/skw-logo.png';

// Validation constants synced verbatim with firebase-blueprint.json and firestore.rules
export const ROOM_ID_PATTERN = /^(all|teachers|m[1-3]-([1-9]|1[0-4])|m[4-6]-([1-9]|1[0-3]))$/;
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const LIMITS = {
  recipientMin: 1,
  recipientMax: 60,
  messageMin: 1,
  messageMax: 400,
  replyMin: 1,
  replyMax: 250,
  senderDisplayMin: 1,
  senderDisplayMax: 60,
} as const;

export const ADMIN_EMAIL = 'tysxthunder@gmail.com';

export interface CategoryMeta {
  id: NoteCategory;
  label: string;
  accentText: string;
  surfaceTint: string;
}

export const NOTE_CATEGORIES: CategoryMeta[] = [
  {
    id: 'announce',
    label: 'ประชาสัมพันธ์',
    accentText: 'text-cobalt',
    surfaceTint: 'bg-cobalt-soft',
  },
  {
    id: 'market',
    label: 'ขายของ/ซื้อขาย',
    accentText: 'text-cobalt-deep',
    surfaceTint: 'bg-surface-muted',
  },
  {
    id: 'find',
    label: 'ตามหาคน',
    accentText: 'text-cobalt',
    surfaceTint: 'bg-cobalt-soft',
  },
  {
    id: 'whisper',
    label: 'ฝากบอก',
    accentText: 'text-ink',
    surfaceTint: 'bg-surface-muted',
  },
  {
    id: 'praise',
    label: 'ชมเชย',
    accentText: 'text-cobalt-deep',
    surfaceTint: 'bg-surface-muted',
  },
  {
    id: 'study',
    label: 'เรียน/งาน',
    accentText: 'text-ink-muted',
    surfaceTint: 'bg-surface-muted',
  },
  {
    id: 'crush',
    label: 'แอบปลื้ม',
    accentText: 'text-rose',
    surfaceTint: 'bg-rose-soft',
  },
  {
    id: 'funny',
    label: 'เรื่องฮา',
    accentText: 'text-ink-muted',
    surfaceTint: 'bg-surface-muted',
  },
];

export const CATEGORY_MAP: Record<NoteCategory, CategoryMeta> = {
  whisper: NOTE_CATEGORIES[3],
  crush: NOTE_CATEGORIES[6],
  praise: NOTE_CATEGORIES[4],
  study: NOTE_CATEGORIES[5],
  funny: NOTE_CATEGORIES[7],
  announce: NOTE_CATEGORIES[0],
  market: NOTE_CATEGORIES[1],
  find: NOTE_CATEGORIES[2],
};

export const DEFAULT_CATEGORY_FOR_TARGET: Record<BoardTargetType, NoteCategory> = {
  all: 'announce',
  teachers: 'praise',
  room: 'whisper',
};

export type AttachmentKind = 'image' | 'video' | 'audio' | 'file';

export interface PostAttachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  contentType: string;
  size: number;
  url: string;
  storagePath: string;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  grade: number;
  roomNumber: number;
  recipientName: string;
  message: string;
  category: NoteCategory;
  isAnonymous: boolean;
  senderDisplay: string;
  senderGrade: number;
  senderRoom: number;
  senderUid: string;
  heartCount: number;
  replyCount: number;
  attachments?: PostAttachment[];
  createdAt: Timestamp | null;
}

export interface MessageReply {
  id: string;
  roomId: string;
  messageId: string;
  message: string;
  isAnonymous: boolean;
  senderDisplay: string;
  senderGrade: number;
  senderRoom: number;
  senderUid: string;
  createdAt: Timestamp | null;
}

export interface RoomStats {
  roomId: string;
  grade: number;
  roomNumber: number;
  isActive: boolean;
  messageCount: number;
  lastMessageAt: Timestamp | null;
  lastRecipient: string;
}

export interface SentNoteRef {
  messageId: string;
  roomId: string;
  grade: number;
  roomNumber: number;
  recipientName: string;
  message: string;
  category: NoteCategory;
  isAnonymous: boolean;
  attachmentCount?: number;
  createdAt: Timestamp | null;
}

export interface UserHeartRef {
  heartKey: string;
  roomId: string;
  messageId: string;
}

export function getRoomCountForGrade(grade: number): number {
  const found = SCHOOL_GRADES.find((g) => g.grade === grade);
  return found ? found.roomCount : 0;
}

export function getBoardTargetType(grade: number, roomNumber: number, roomId?: string): BoardTargetType {
  if (roomId === ALL_BOARD_ID || (grade === 0 && roomNumber === 0)) {
    return 'all';
  }
  if (roomId === TEACHERS_BOARD_ID || (grade === 0 && roomNumber === 1)) {
    return 'teachers';
  }
  return 'room';
}

export function isSpecialBoard(roomId: string): boolean {
  return roomId === ALL_BOARD_ID || roomId === TEACHERS_BOARD_ID;
}

export function buildRoomId(grade: number, roomNumber: number): string {
  if (grade === 0 && roomNumber === 0) return ALL_BOARD_ID;
  if (grade === 0 && roomNumber === 1) return TEACHERS_BOARD_ID;
  return `m${grade}-${roomNumber}`;
}

export function parseRoomId(roomId: string): BoardSelection | null {
  if (!ROOM_ID_PATTERN.test(roomId)) return null;
  if (roomId === ALL_BOARD_ID) return { grade: 0, roomNumber: 0 };
  if (roomId === TEACHERS_BOARD_ID) return { grade: 0, roomNumber: 1 };
  const [gradePart, roomPart] = roomId.slice(1).split('-');
  const grade = Number(gradePart);
  const roomNumber = Number(roomPart);
  if (!Number.isInteger(grade) || !Number.isInteger(roomNumber)) return null;
  return { grade, roomNumber };
}

export function formatRoomLabel(grade: number, roomNumber: number, roomId?: string): string {
  const type = getBoardTargetType(grade, roomNumber, roomId);
  if (type === 'all') return 'ทั้งโรงเรียน';
  if (type === 'teachers') return 'คุณครู';
  return `ม.${grade}/${roomNumber}`;
}

export function formatBoardTitle(grade: number, roomNumber: number, roomId?: string): string {
  const type = getBoardTargetType(grade, roomNumber, roomId);
  if (type === 'all') return 'บอร์ดรวมทั้งโรงเรียน';
  if (type === 'teachers') return 'ฝากบอกคุณครู';
  return `ห้อง ม.${grade}/${roomNumber}`;
}

export function buildHeartKey(roomId: string, messageId: string): string {
  return `${roomId}_${messageId}`;
}

export function formatRelativeThai(timestamp: Timestamp | null | undefined): string {
  if (!timestamp) return 'กำลังส่ง...';
  const date = timestamp.toDate();
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);

  if (diffSec < 10) return 'เมื่อสักครู่';
  if (diffSec < 60) return `${diffSec} วิที่แล้ว`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} ชม.ที่แล้ว`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} วันที่แล้ว`;

  return date.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatSenderLine(
  msg: Pick<RoomMessage, 'isAnonymous' | 'senderDisplay' | 'senderGrade' | 'senderRoom'>
): string {
  const roomSuffix =
    msg.senderGrade >= 1 && msg.senderRoom >= 1
      ? ` ม.${msg.senderGrade}/${msg.senderRoom}`
      : '';

  if (msg.isAnonymous) {
    return roomSuffix ? `ไม่ระบุชื่อ ·${roomSuffix}` : 'ไม่ระบุชื่อ';
  }
  return `${msg.senderDisplay}${roomSuffix}`;
}
