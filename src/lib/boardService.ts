import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  buildHeartKey,
  buildRoomId,
  getRoomCountForGrade,
  LIMITS,
  ROOM_ID_PATTERN,
  type AttachmentKind,
  type MessageReply,
  type NoteCategory,
  type PostAttachment,
  type RoomMessage,
  type RoomStats,
  type SentNoteRef,
} from '../types/board';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  checkContentModeration,
  checkFieldsModeration,
  checkRateLimit,
  recordSubmission,
} from './moderation';
import {
  clampCodePoints,
  computeNextCount,
  isPermissionDeniedError,
} from './sendErrors';
import { deletePostAttachments } from './storageService';

export interface SendMessageInput {
  grade: number;
  roomNumber: number;
  recipientName: string;
  message: string;
  category: NoteCategory;
  isAnonymous: boolean;
  senderDisplay: string;
  senderGrade: number;
  senderRoom: number;
  attachments?: PostAttachment[];
}

export interface SendReplyInput {
  roomId: string;
  messageId: string;
  message: string;
  isAnonymous: boolean;
  senderDisplay: string;
  senderGrade: number;
  senderRoom: number;
}

function parseAttachments(raw: unknown): PostAttachment[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const list: PostAttachment[] = [];
  for (const item of raw.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = String(obj.url ?? '');
    if (
      !url.startsWith('https://firebasestorage.googleapis.com/') &&
      !url.startsWith('https://storage.googleapis.com/')
    ) {
      continue;
    }
    const kindRaw = String(obj.kind ?? 'file');
    const kind: AttachmentKind =
      kindRaw === 'image' || kindRaw === 'video' || kindRaw === 'audio' ? kindRaw : 'file';
    list.push({
      id: String(obj.id ?? ''),
      name: String(obj.name ?? 'file'),
      kind,
      contentType: String(obj.contentType ?? 'application/octet-stream'),
      size: Number(obj.size ?? 0),
      url,
      storagePath: String(obj.storagePath ?? ''),
    });
  }
  return list.length > 0 ? list : undefined;
}

function mapMessageDoc(snap: QueryDocumentSnapshot): RoomMessage {
  const data = snap.data();
  const attachments = parseAttachments(data.attachments);
  return {
    id: snap.id,
    roomId: String(data.roomId ?? ''),
    grade: Number(data.grade ?? 1),
    roomNumber: Number(data.roomNumber ?? 1),
    recipientName: String(data.recipientName ?? ''),
    message: String(data.message ?? ''),
    category: (data.category as NoteCategory) ?? 'whisper',
    isAnonymous: Boolean(data.isAnonymous),
    senderDisplay: String(data.senderDisplay ?? 'ไม่ระบุชื่อ'),
    senderGrade: Number(data.senderGrade ?? 0),
    senderRoom: Number(data.senderRoom ?? 0),
    senderUid: String(data.senderUid ?? ''),
    heartCount: Number(data.heartCount ?? 0),
    replyCount: Number(data.replyCount ?? 0),
    ...(attachments ? { attachments } : {}),
    createdAt: data.createdAt ?? null,
  };
}

function mapReplyDoc(snap: QueryDocumentSnapshot): MessageReply {
  const data = snap.data();
  return {
    id: snap.id,
    roomId: String(data.roomId ?? ''),
    messageId: String(data.messageId ?? ''),
    message: String(data.message ?? ''),
    isAnonymous: Boolean(data.isAnonymous),
    senderDisplay: String(data.senderDisplay ?? 'ไม่ระบุชื่อ'),
    senderGrade: Number(data.senderGrade ?? 0),
    senderRoom: Number(data.senderRoom ?? 0),
    senderUid: String(data.senderUid ?? ''),
    createdAt: data.createdAt ?? null,
  };
}

export { mapMessageDoc, mapReplyDoc };

export function validateSendInput(input: SendMessageInput): string | null {
  const isAllBoard = input.grade === 0 && input.roomNumber === 0;
  const isTeachersBoard = input.grade === 0 && input.roomNumber === 1;

  if (!isAllBoard && !isTeachersBoard) {
    if (!Number.isInteger(input.grade) || input.grade < 1 || input.grade > 6) {
      return 'กรุณาเลือกชั้นเรียนระหว่าง ม.1 ถึง ม.6';
    }
    const maxRoom = getRoomCountForGrade(input.grade);
    if (!Number.isInteger(input.roomNumber) || input.roomNumber < 1 || input.roomNumber > maxRoom) {
      return `ชั้น ม.${input.grade} มีทั้งหมด ${maxRoom} ห้อง`;
    }
  }

  const roomId = buildRoomId(input.grade, input.roomNumber);
  if (!ROOM_ID_PATTERN.test(roomId)) {
    return 'รหัสช่องทางไม่ถูกต้อง';
  }
  const recipient = input.recipientName.trim();
  if (recipient.length < LIMITS.recipientMin || recipient.length > LIMITS.recipientMax) {
    return `กรุณาระบุชื่อผู้รับหรือหัวข้อ (ไม่เกิน ${LIMITS.recipientMax} ตัวอักษร)`;
  }
  const body = input.message.trim();
  if (body.length < LIMITS.messageMin || body.length > LIMITS.messageMax) {
    return `กรุณากรอกข้อความ (ไม่เกิน ${LIMITS.messageMax} ตัวอักษร)`;
  }
  if (!input.isAnonymous) {
    const sender = input.senderDisplay.trim();
    if (sender.length < LIMITS.senderDisplayMin || sender.length > LIMITS.senderDisplayMax) {
      return `กรุณาระบุชื่อผู้ฝาก (ไม่เกิน ${LIMITS.senderDisplayMax} ตัวอักษร)`;
    }
  }

  const modCheck = checkFieldsModeration({
    recipientName: recipient,
    message: body,
    senderDisplay: input.isAnonymous ? undefined : input.senderDisplay.trim(),
  });
  if (!modCheck.ok) {
    return modCheck.message ?? 'ข้อความไม่ผ่านการตรวจสอบความเหมาะสม';
  }

  return null;
}

export function validateReplyInput(input: SendReplyInput): string | null {
  if (!ROOM_ID_PATTERN.test(input.roomId)) {
    return 'รหัสช่องทางไม่ถูกต้อง';
  }
  if (!input.messageId.trim()) {
    return 'ไม่พบโพสต์ที่ต้องการตอบกลับ';
  }
  const body = input.message.trim();
  if (body.length < LIMITS.replyMin || body.length > LIMITS.replyMax) {
    return `กรุณากรอกข้อความตอบกลับ (ไม่เกิน ${LIMITS.replyMax} ตัวอักษร)`;
  }
  if (!input.isAnonymous) {
    const sender = input.senderDisplay.trim();
    if (sender.length < LIMITS.senderDisplayMin || sender.length > LIMITS.senderDisplayMax) {
      return `กรุณาระบุชื่อผู้ตอบกลับ (ไม่เกิน ${LIMITS.senderDisplayMax} ตัวอักษร)`;
    }
    const senderMod = checkContentModeration(sender);
    if (!senderMod.ok) {
      return senderMod.message ?? 'ชื่อผู้ตอบกลับไม่เหมาะสม';
    }
  }
  const bodyMod = checkContentModeration(body);
  if (!bodyMod.ok) {
    return bodyMod.message ?? 'ข้อความตอบกลับไม่ผ่านการตรวจสอบความเหมาะสม';
  }
  return null;
}

export async function sendRoomMessage(input: SendMessageInput): Promise<{ roomId: string; messageId: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนส่งข้อความฝากบอก');
  }
  const validationError = validateSendInput(input);
  if (validationError) {
    throw new Error(validationError);
  }
  const rateLimit = checkRateLimit('post', `${input.recipientName} ${input.message}`);
  if (!rateLimit.ok) {
    throw new Error(rateLimit.message ?? 'กรุณารอสักครู่ก่อนส่งข้อความใหม่');
  }

  const roomId = buildRoomId(input.grade, input.roomNumber);
  const recipientName = clampCodePoints(input.recipientName, LIMITS.recipientMax);
  const message = clampCodePoints(input.message, LIMITS.messageMax);
  const senderDisplay = input.isAnonymous
    ? 'ไม่ระบุชื่อ'
    : clampCodePoints(input.senderDisplay, LIMITS.senderDisplayMax) || 'เพื่อนร่วมโรงเรียน';
  const senderGrade =
    input.senderGrade >= 1 && input.senderGrade <= 6 ? input.senderGrade : 0;
  const senderRoomMax = senderGrade > 0 ? getRoomCountForGrade(senderGrade) : 0;
  const senderRoom =
    senderGrade > 0 && input.senderRoom >= 1 && input.senderRoom <= senderRoomMax
      ? input.senderRoom
      : 0;

  const messageRef = doc(collection(db, 'rooms', roomId, 'messages'));
  const sentRef = doc(db, 'users', user.uid, 'sent', messageRef.id);
  const statsRef = doc(db, 'roomStats', roomId);

  const attachments = input.attachments?.slice(0, 3) ?? [];

  const executeWrite = async () => {
    await runTransaction(db, async (tx) => {
      const statsSnap = await tx.get(statsRef);

      tx.set(messageRef, {
        roomId,
        grade: input.grade,
        roomNumber: input.roomNumber,
        recipientName,
        message,
        category: input.category,
        isAnonymous: input.isAnonymous,
        senderDisplay,
        senderGrade,
        senderRoom,
        senderUid: user.uid,
        heartCount: 0,
        replyCount: 0,
        ...(attachments.length > 0 ? { attachments } : {}),
        createdAt: serverTimestamp(),
      });

      tx.set(sentRef, {
        messageId: messageRef.id,
        roomId,
        grade: input.grade,
        roomNumber: input.roomNumber,
        recipientName,
        message,
        category: input.category,
        isAnonymous: input.isAnonymous,
        ...(attachments.length > 0 ? { attachmentCount: attachments.length } : {}),
        createdAt: serverTimestamp(),
      });

      if (statsSnap.exists()) {
        tx.update(statsRef, {
          messageCount: computeNextCount(statsSnap.data().messageCount, 1),
          lastMessageAt: serverTimestamp(),
          lastRecipient: recipientName,
        });
      } else {
        tx.set(statsRef, {
          roomId,
          grade: input.grade,
          roomNumber: input.roomNumber,
          isActive: true,
          messageCount: 1,
          lastMessageAt: serverTimestamp(),
          lastRecipient: recipientName,
        });
      }
    });
  };

  try {
    try {
      await executeWrite();
    } catch (firstError) {
      if (!isPermissionDeniedError(firstError)) {
        throw firstError;
      }
      await user.reload();
      await user.getIdToken(true);
      await executeWrite();
    }

    recordSubmission('post', `${recipientName} ${message}`);
    return { roomId, messageId: messageRef.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}/messages`);
  }
}

export async function sendMessageReply(input: SendReplyInput): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนตอบกลับโพสต์');
  }
  const validationError = validateReplyInput(input);
  if (validationError) {
    throw new Error(validationError);
  }
  const rateLimit = checkRateLimit('reply', `${input.messageId}:${input.message}`);
  if (!rateLimit.ok) {
    throw new Error(rateLimit.message ?? 'กรุณารอสักครู่ก่อนตอบกลับอีกครั้ง');
  }

  const message = clampCodePoints(input.message, LIMITS.replyMax);
  const senderDisplay = input.isAnonymous
    ? 'ไม่ระบุชื่อ'
    : clampCodePoints(input.senderDisplay, LIMITS.senderDisplayMax) || 'เพื่อนร่วมโรงเรียน';
  const senderGrade =
    input.senderGrade >= 1 && input.senderGrade <= 6 ? input.senderGrade : 0;
  const senderRoomMax = senderGrade > 0 ? getRoomCountForGrade(senderGrade) : 0;
  const senderRoom =
    senderGrade > 0 && input.senderRoom >= 1 && input.senderRoom <= senderRoomMax
      ? input.senderRoom
      : 0;

  const msgRef = doc(db, 'rooms', input.roomId, 'messages', input.messageId);
  const replyRef = doc(collection(db, 'rooms', input.roomId, 'messages', input.messageId, 'replies'));

  const executeWrite = async () => {
    await runTransaction(db, async (tx) => {
      const msgSnap = await tx.get(msgRef);
      if (!msgSnap.exists()) {
        throw new Error('โพสต์นี้ถูกลบไปแล้ว ไม่สามารถตอบกลับได้');
      }

      tx.set(replyRef, {
        roomId: input.roomId,
        messageId: input.messageId,
        message,
        isAnonymous: input.isAnonymous,
        senderDisplay,
        senderGrade,
        senderRoom,
        senderUid: user.uid,
        createdAt: serverTimestamp(),
      });

      tx.update(msgRef, {
        replyCount: computeNextCount(msgSnap.data().replyCount, 1),
      });
    });
  };

  try {
    try {
      await executeWrite();
    } catch (firstError) {
      if (!isPermissionDeniedError(firstError)) {
        throw firstError;
      }
      await user.reload();
      await user.getIdToken(true);
      await executeWrite();
    }

    recordSubmission('reply', `${input.messageId}:${message}`);
    return replyRef.id;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `rooms/${input.roomId}/messages/${input.messageId}/replies`
    );
  }
}

export async function deleteMessageReply(
  roomId: string,
  messageId: string,
  replyId: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนลบคำตอบกลับ');
  }

  const msgRef = doc(db, 'rooms', roomId, 'messages', messageId);
  const replyRef = doc(db, 'rooms', roomId, 'messages', messageId, 'replies', replyId);

  try {
    await runTransaction(db, async (tx) => {
      const msgSnap = await tx.get(msgRef);
      const replySnap = await tx.get(replyRef);
      if (!replySnap.exists()) return;

      tx.delete(replyRef);
      if (msgSnap.exists() && Number(msgSnap.data().replyCount ?? 0) > 0) {
        tx.update(msgRef, {
          replyCount: computeNextCount(msgSnap.data().replyCount, -1),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `rooms/${roomId}/messages/${messageId}/replies/${replyId}`
    );
  }
}

export async function toggleMessageHeart(
  roomId: string,
  messageId: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนกดถูกใจ');
  }

  const msgRef = doc(db, 'rooms', roomId, 'messages', messageId);
  const heartRef = doc(db, 'rooms', roomId, 'messages', messageId, 'hearts', user.uid);
  const heartKey = buildHeartKey(roomId, messageId);
  const userHeartRef = doc(db, 'users', user.uid, 'hearts', heartKey);

  try {
    return await runTransaction(db, async (tx) => {
      const msgSnap = await tx.get(msgRef);
      if (!msgSnap.exists()) {
        return false;
      }
      const heartSnap = await tx.get(heartRef);

      if (heartSnap.exists()) {
        const currentCount = Number(msgSnap.data().heartCount ?? 0);
        tx.delete(heartRef);
        tx.delete(userHeartRef);
        if (currentCount > 0) {
          tx.update(msgRef, { heartCount: computeNextCount(currentCount, -1) });
        }
        return false;
      }

      tx.set(heartRef, {
        uid: user.uid,
        createdAt: serverTimestamp(),
      });
      tx.set(userHeartRef, {
        roomId,
        messageId,
        createdAt: serverTimestamp(),
      });
      tx.update(msgRef, { heartCount: computeNextCount(msgSnap.data().heartCount, 1) });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/messages/${messageId}`);
  }
}

export async function deleteRoomMessage(
  roomId: string,
  messageId: string,
  isOwnMessage: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนลบข้อความ');
  }

  const msgRef = doc(db, 'rooms', roomId, 'messages', messageId);
  const sentRef = doc(db, 'users', user.uid, 'sent', messageId);
  const statsRef = doc(db, 'roomStats', roomId);

  try {
    let attachmentsToDelete: PostAttachment[] | undefined;

    await runTransaction(db, async (tx) => {
      const msgSnap = await tx.get(msgRef);
      const statsSnap = await tx.get(statsRef);

      if (msgSnap.exists()) {
        attachmentsToDelete = parseAttachments(msgSnap.data().attachments);
        tx.delete(msgRef);
        if (statsSnap.exists() && Number(statsSnap.data().messageCount ?? 0) > 0) {
          tx.update(statsRef, {
            messageCount: computeNextCount(statsSnap.data().messageCount, -1),
          });
        }
      }

      if (isOwnMessage) {
        tx.delete(sentRef);
      }
    });

    if (attachmentsToDelete && attachmentsToDelete.length > 0) {
      void deletePostAttachments(attachmentsToDelete);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}/messages/${messageId}`);
  }
}

export async function fetchRoomStats(): Promise<Record<string, RoomStats>> {
  const path = 'roomStats';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    const map: Record<string, RoomStats> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      map[docSnap.id] = {
        roomId: String(data.roomId ?? docSnap.id),
        grade: Number(data.grade ?? 1),
        roomNumber: Number(data.roomNumber ?? 1),
        isActive: Boolean(data.isActive),
        messageCount: Number(data.messageCount ?? 0),
        lastMessageAt: data.lastMessageAt ?? null,
        lastRecipient: String(data.lastRecipient ?? ''),
      };
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyHearts(uid: string): Promise<Set<string>> {
  const path = `users/${uid}/hearts`;
  try {
    const q = query(collection(db, 'users', uid, 'hearts'), limit(200));
    const snap = await getDocs(q);
    const keys = new Set<string>();
    snap.forEach((docSnap) => keys.add(docSnap.id));
    return keys;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMySentNotes(uid: string): Promise<SentNoteRef[]> {
  const path = `users/${uid}/sent`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sent'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        messageId: String(data.messageId ?? docSnap.id),
        roomId: String(data.roomId ?? ''),
        grade: Number(data.grade ?? 1),
        roomNumber: Number(data.roomNumber ?? 1),
        recipientName: String(data.recipientName ?? ''),
        message: String(data.message ?? ''),
        category: (data.category as NoteCategory) ?? 'whisper',
        isAnonymous: Boolean(data.isAnonymous),
        attachmentCount: Number(data.attachmentCount ?? 0),
        createdAt: data.createdAt ?? null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
