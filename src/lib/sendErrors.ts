export interface ParsedFirestoreError {
  error?: string;
  operationType?: string;
  path?: string | null;
  authInfo?: {
    userId?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function clampCodePoints(value: string, maxLength: number): string {
  const trimmed = value.trim();
  const codePoints = Array.from(trimmed);
  if (codePoints.length <= maxLength) {
    return trimmed;
  }
  return codePoints.slice(0, maxLength).join('');
}

export function computeNextCount(current: unknown, delta: 1 | -1): number {
  const numeric = typeof current === 'number' ? current : Number(current ?? 0);
  const safeCurrent = Number.isFinite(numeric) && numeric >= 0 ? Math.trunc(numeric) : 0;
  return Math.max(0, safeCurrent + delta);
}

export function parseFirestoreError(err: unknown): ParsedFirestoreError | null {
  if (!(err instanceof Error)) return null;
  const raw = err.message.trim();
  if (!raw.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as ParsedFirestoreError;
    }
    return null;
  } catch {
    return null;
  }
}

export function isPermissionDeniedError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  const lower = message.toLowerCase();
  return (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied') ||
    lower.includes('permission_denied')
  );
}

export function formatSendErrorMessage(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : '';
  const parsed = parseFirestoreError(err);
  const detailText = parsed?.error ?? rawMessage;
  const lower = detailText.toLowerCase();

  if (lower.includes('quota exceeded')) {
    return 'โควต้าฐานข้อมูลวันนี้เต็มแล้ว กรุณาลองใหม่วันพรุ่งนี้';
  }

  if (isPermissionDeniedError(detailText)) {
    if (parsed?.authInfo?.emailVerified === false) {
      return 'บัญชีนี้ยังไม่ได้ยืนยันอีเมล กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่ด้วยบัญชี Google ที่ยืนยันแล้ว';
    }
    if (parsed?.authInfo && !parsed.authInfo.userId) {
      return 'เซสชันหมดอายุ กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่อีกครั้ง';
    }
    if (parsed?.path) {
      return `ส่งข้อความไม่สำเร็จ (ถูกปฏิเสธสิทธิ์ที่ ${parsed.path}) กรุณาลองออกจากระบบแล้วเข้าใหม่`;
    }
    return 'ส่งข้อความไม่สำเร็จ (สิทธิ์ฐานข้อมูลถูกปฏิเสธ) กรุณาลองออกจากระบบแล้วเข้าใหม่';
  }

  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'เชื่อมต่อฐานข้อมูลไม่ได้ชั่วคราว กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
  }

  if (lower.includes('unauthenticated')) {
    return 'เซสชันเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
  }

  if (!parsed && rawMessage.trim().length > 0) {
    return rawMessage;
  }

  return 'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}
