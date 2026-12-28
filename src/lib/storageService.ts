import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import type { PostAttachment } from '../types/board';
import {
  buildStoragePath,
  validateAttachmentFile,
} from './attachments';
import { app, auth } from './firebase';

const storage = getStorage(app);

function generateAttachmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export async function uploadPostAttachments(
  roomId: string,
  files: File[],
  onProgress?: (percent: number) => void
): Promise<PostAttachment[]> {
  if (files.length === 0) return [];
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนอัปโหลดไฟล์แนบ');
  }

  // Validate all files up front before uploading anything
  const validated = files.map((file, idx) => {
    const res = validateAttachmentFile(file, idx);
    if (!res.ok) {
      throw new Error(res.error);
    }
    return { file, ...res };
  });

  const totalBytes = validated.reduce((sum, item) => sum + item.file.size, 0);
  const loadedByFile = new Array<number>(validated.length).fill(0);
  const uploaded: PostAttachment[] = [];

  try {
    for (let i = 0; i < validated.length; i++) {
      const item = validated[i];
      const attachmentId = generateAttachmentId();
      const storagePath = buildStoragePath(roomId, user.uid, attachmentId, item.safeName);
      const fileRef = ref(storage, storagePath);

      const url = await new Promise<string>((resolve, reject) => {
        const task = uploadBytesResumable(fileRef, item.file, {
          contentType: item.contentType,
          customMetadata: {
            originalName: item.safeName,
            ownerUid: user.uid,
          },
        });

        task.on(
          'state_changed',
          (snapshot) => {
            loadedByFile[i] = snapshot.bytesTransferred;
            if (onProgress && totalBytes > 0) {
              const totalLoaded = loadedByFile.reduce((sum, v) => sum + v, 0);
              onProgress(Math.min(100, Math.round((totalLoaded / totalBytes) * 100)));
            }
          },
          (error) => reject(error),
          async () => {
            try {
              const downloadUrl = await getDownloadURL(task.snapshot.ref);
              resolve(downloadUrl);
            } catch (err) {
              reject(err);
            }
          }
        );
      });

      uploaded.push({
        id: attachmentId,
        name: item.safeName,
        kind: item.kind,
        contentType: item.contentType,
        size: item.file.size,
        url,
        storagePath,
      });
    }

    onProgress?.(100);
    return uploaded;
  } catch (err) {
    // Roll back any already-uploaded files so no orphaned blobs are left behind
    await deletePostAttachments(uploaded);
    throw err;
  }
}

export async function deletePostAttachments(
  attachments: PostAttachment[] | undefined
): Promise<void> {
  if (!attachments || attachments.length === 0) return;
  await Promise.allSettled(
    attachments.map(async (item) => {
      if (!item.storagePath) return;
      const fileRef = ref(storage, item.storagePath);
      await deleteObject(fileRef);
    })
  );
}
