export type ModerationReason =
  | 'profanity'
  | 'harassment'
  | 'illicit'
  | 'spam_repeat'
  | 'spam_links'
  | 'spam_flood'
  | 'duplicate'
  | 'rate_limit';

export interface ModerationResult {
  ok: boolean;
  reason: ModerationReason | null;
  message: string | null;
  retryAfterSec?: number;
}

export type SubmissionKind = 'post' | 'reply';

export interface SubmissionRecord {
  ts: number;
  sig: string;
}

const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const SEPARATORS_RE = /[\s.\-_*~`'"+|\\/()[\]{}<>:;,!?@#$%^&]+/g;
const REPEATED_CHAR_COLLAPSE_RE = /(.)\1{1,}/g;
const URL_RE = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|co|io|me|ly|gg|info|xyz|vip|bet|club|online|shop|site)\b(?:\/\S*)?/gi;

// Carefully curated strong terms avoiding ambiguous 2-char Thai syllables that appear inside normal words
const THAI_PROFANITY_TERMS: string[] = [
  'เหี้ย',
  'เชี่ย',
  'เxี้ย',
  'ควย',
  'ค*ย',
  'เย็ด',
  'ส้นตีน',
  'ไอ้สัตว์',
  'ไอสัตว์',
  'อีสัตว์',
  'ไอ้สัส',
  'ไอสัส',
  'อีสัส',
  'ไอ้เหี้ย',
  'อีเหี้ย',
  'อีดอก',
  'ดอกทอง',
  'ระยำ',
  'จัญไร',
  'สถุน',
  'กระหรี่',
  'กะหรี่',
  'โสเภณี',
  'ชักว่าว',
  'หีแตด',
  'ไอ้หน้าหี',
  'อีหน้าหี',
  'หน้าหี',
  'อมควย',
  'แม่มึง',
  'พ่อมึง',
  'พ่อง',
  'เสือก',
  'อีห่า',
  'ไอ้ห่า',
  'ชาติหมา',
  'หน้าตัวเมีย',
  'ควายเอ้ย',
  'อีควาย',
  'ไอ้ควาย',
  'โง่ฉิบหาย',
  'ฉิบหาย',
  'ชิบหาย',
  'สัดหมา',
];

const THAI_PROFANITY_EXACT_TOKENS: string[] = [
  'สัส',
  'สัด',
  'หำ',
  'แตด',
  'หี',
  'เงี่ยน',
  'มึง',
  'กู',
];

const THAI_HARASSMENT_TERMS: string[] = [
  'ไปตายซะ',
  'ไปตายเถอะ',
  'ฆ่าตัวตาย',
  'เดี๋ยวกูกระทืบ',
  'จะกระทืบ',
  'ดักกระทืบ',
  'ตบให้คว่ำ',
  'หน้าด้าน',
  'น่าสมเพช',
  'ไม่มีคนคบ',
  'ตัวประหลาด',
  'ขยะสังคม',
];

const ILLICIT_TERMS: string[] = [
  'บุหรี่ไฟฟ้า',
  'ขายพอต',
  'รับหิ้วพอต',
  'หัวพอต',
  'น้ำยาพอต',
  'ยาเสพติด',
  'ขายยาบ้า',
  'ขายยาไอซ์',
  'ขายกัญชา',
  'เว็บพนัน',
  'พนันออนไลน์',
  'บาคาร่า',
  'สล็อตออนไลน์',
  'แจกเครดิตฟรี',
  'แทงบอล',
  'ปั่นสล็อต',
  'คลิปหลุด',
  'รับงานไซด์ไลน์',
  'ขายตัว',
  'รับปั๊มผู้ติดตาม',
  'หลอกโอน',
  'เว็บตรงไม่ผ่านเอเย่นต์',
];

const ENGLISH_PROFANITY_RE =
  /\b(?:fuck(?:ing|er|ed|s)?|shit(?:ty|head)?|bitch(?:es)?|asshole(?:s)?|bastard|dickhead|motherfucker|cunt|slut|whore|porn|hentai|nudes?|nsfw|retard(?:ed)?|kys|kill\s*yourself)\b/i;

const SUSPICIOUS_DOMAINS_RE =
  /(?:bit\.ly|tinyurl\.com|cutt\.ly|shorturl\.at|t\.me|telegram\.me|discord\.gg|ufa\w*|pgslot\w*|joker\w*|sbobet\w*|slot\w*\.(?:com|net|xyz|bet|vip))/i;

export const RATE_LIMIT_CONFIG: Record<
  SubmissionKind,
  { cooldownMs: number; windowMs: number; maxInWindow: number; duplicateWindowMs: number }
> = {
  post: {
    cooldownMs: 15_000,
    windowMs: 5 * 60_000,
    maxInWindow: 5,
    duplicateWindowMs: 10 * 60_000,
  },
  reply: {
    cooldownMs: 6_000,
    windowMs: 3 * 60_000,
    maxInWindow: 8,
    duplicateWindowMs: 5 * 60_000,
  },
};

const OK_RESULT: ModerationResult = { ok: true, reason: null, message: null };

export function normalizeText(raw: string): string {
  return raw
    .replace(ZERO_WIDTH_RE, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCompact(raw: string): string {
  return raw
    .replace(ZERO_WIDTH_RE, '')
    .toLowerCase()
    .replace(SEPARATORS_RE, '');
}

export function collapseRepeatedChars(text: string): string {
  return text.replace(REPEATED_CHAR_COLLAPSE_RE, '$1');
}

const ENGLISH_PUNCT_JOIN_RE = /[a-z](?:[.*_\-]+[a-z]){2,}/gi;
const ENGLISH_SPACED_LETTERS_RE = /\b(?![ai]\s)[a-z](?:\s+[a-z]){2,}\b/gi;

export function normalizeLeetspeak(raw: string): string {
  const mapped = raw
    .replace(ZERO_WIDTH_RE, '')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
  return mapped
    .replace(ENGLISH_PUNCT_JOIN_RE, (match) => match.replace(/[.*_\-]+/g, ''))
    .replace(ENGLISH_SPACED_LETTERS_RE, (match) => match.replace(/\s+/g, ''));
}

function hasRepeatedCharFlood(text: string): boolean {
  // 7 or more identical non-whitespace characters in a row (e.g., กกกกกกก, !!!!!!!!!!, aaaaaaaa)
  return /([^\s])\1{6,}/.test(text);
}

function hasRepeatedWordFlood(text: string): boolean {
  const words = text.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length < 4) return false;
  let run = 1;
  for (let i = 1; i < words.length; i++) {
    if (words[i] === words[i - 1]) {
      run += 1;
      if (run >= 4) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

function hasExcessiveLineBreaks(text: string): boolean {
  const breaks = text.match(/\r?\n/g);
  return Boolean(breaks && breaks.length >= 8);
}

function hasSymbolSpam(text: string): boolean {
  const trimmed = text.replace(/\s+/g, '');
  if (trimmed.length < 16) return false;
  const meaningful = trimmed.match(/[\u0E00-\u0E7Fa-zA-Z0-9]/g)?.length ?? 0;
  return meaningful / trimmed.length < 0.35;
}

function containsThaiExactToken(normalized: string, tokens: string[]): boolean {
  // Split by whitespace and punctuation; also check compact single-token match
  const parts = normalized.split(/[\s.,!?;:'"()[\]{}<>/\\|_\-*~]+/).filter(Boolean);
  for (const part of parts) {
    const collapsed = collapseRepeatedChars(part);
    for (const token of tokens) {
      const tokenCollapsed = collapseRepeatedChars(token);
      if (part === token || collapsed === tokenCollapsed) {
        return true;
      }
    }
  }
  return false;
}

function containsAnyTerm(compact: string, collapsedCompact: string, terms: string[]): boolean {
  for (const term of terms) {
    const termCompact = normalizeCompact(term);
    if (!termCompact) continue;
    if (compact.includes(termCompact)) {
      return true;
    }
    const termCollapsed = collapseRepeatedChars(termCompact);
    if (termCollapsed.length >= 3 && collapsedCompact.includes(termCollapsed)) {
      return true;
    }
  }
  return false;
}

export function checkContentModeration(rawText: string): ModerationResult {
  if (!rawText || !rawText.trim()) return OK_RESULT;

  const cleaned = rawText.replace(ZERO_WIDTH_RE, '');
  const normalized = normalizeText(cleaned);
  const compact = normalizeCompact(cleaned);
  const collapsedCompact = collapseRepeatedChars(compact);
  const leet = normalizeLeetspeak(cleaned);
  const leetCollapsed = collapseRepeatedChars(leet);

  // 1. Illicit / prohibited school content
  if (containsAnyTerm(compact, collapsedCompact, ILLICIT_TERMS)) {
    return {
      ok: false,
      reason: 'illicit',
      message: 'พบคำที่เกี่ยวกับสินค้าผิดกฎหมาย การพนัน หรือเนื้อหาต้องห้ามในโรงเรียน จึงไม่สามารถส่งได้',
    };
  }

  // 2. Strong profanity & vulgarity (Thai + English + obfuscation)
  if (
    containsAnyTerm(compact, collapsedCompact, THAI_PROFANITY_TERMS) ||
    containsThaiExactToken(normalized, THAI_PROFANITY_EXACT_TOKENS) ||
    ENGLISH_PROFANITY_RE.test(normalized) ||
    ENGLISH_PROFANITY_RE.test(leet) ||
    ENGLISH_PROFANITY_RE.test(leetCollapsed)
  ) {
    return {
      ok: false,
      reason: 'profanity',
      message: 'พบคำหยาบคายหรือถ้อยคำไม่สุภาพ กรุณาปรับข้อความให้สุภาพก่อนส่ง',
    };
  }

  // 3. Harassment / bullying / violent threats
  if (containsAnyTerm(compact, collapsedCompact, THAI_HARASSMENT_TERMS)) {
    return {
      ok: false,
      reason: 'harassment',
      message: 'พบถ้อยคำที่อาจเป็นการข่มขู่ บูลลี่ หรือทำร้ายผู้อื่น กรุณาแก้ไขข้อความก่อนส่ง',
    };
  }

  // 4. Suspicious or excessive links (spam / phishing / gambling)
  if (SUSPICIOUS_DOMAINS_RE.test(normalized)) {
    return {
      ok: false,
      reason: 'spam_links',
      message: 'ไม่อนุญาตให้แนบลิงก์ย่อหรือลิงก์ที่อาจไม่ปลอดภัยบนบอร์ดโรงเรียน',
    };
  }
  const urls = cleaned.match(URL_RE);
  if (urls && urls.length >= 2) {
    return {
      ok: false,
      reason: 'spam_links',
      message: 'ตรวจพบลิงก์จำนวนมากเกินไป (อาจเป็นสแปม) กรุณาลดให้เหลือไม่เกิน 1 ลิงก์',
    };
  }

  // 5. Flood & spam patterns
  if (hasRepeatedCharFlood(cleaned)) {
    return {
      ok: false,
      reason: 'spam_repeat',
      message: 'ข้อความมีตัวอักษรหรือสัญลักษณ์ซ้ำติดกันมากเกินไป (อาจเป็นสแปม)',
    };
  }
  if (hasRepeatedWordFlood(normalized)) {
    return {
      ok: false,
      reason: 'spam_repeat',
      message: 'ข้อความมีคำซ้ำติดกันมากเกินไป กรุณาพิมพ์ให้กระชับและเป็นธรรมชาติ',
    };
  }
  if (hasExcessiveLineBreaks(cleaned) || hasSymbolSpam(cleaned)) {
    return {
      ok: false,
      reason: 'spam_flood',
      message: 'รูปแบบข้อความดูคล้ายสแปม (ขึ้นบรรทัดใหม่หรือใช้สัญลักษณ์มากเกินไป)',
    };
  }

  return OK_RESULT;
}

export function checkFieldsModeration(fields: {
  recipientName?: string;
  message: string;
  senderDisplay?: string;
}): ModerationResult {
  const parts: string[] = [];
  if (fields.recipientName) parts.push(fields.recipientName);
  if (fields.senderDisplay) parts.push(fields.senderDisplay);
  parts.push(fields.message);

  for (const part of parts) {
    const result = checkContentModeration(part);
    if (!result.ok) {
      return result;
    }
  }
  return OK_RESULT;
}

export function buildContentSignature(rawText: string): string {
  return collapseRepeatedChars(normalizeCompact(rawText)).slice(0, 120);
}

export function evaluateRateLimit(
  history: SubmissionRecord[],
  rawText: string,
  nowMs: number,
  kind: SubmissionKind
): ModerationResult {
  const cfg = RATE_LIMIT_CONFIG[kind];
  const recent = history
    .filter((entry) => nowMs - entry.ts < Math.max(cfg.windowMs, cfg.duplicateWindowMs))
    .sort((a, b) => b.ts - a.ts);

  const label = kind === 'post' ? 'ส่งโพสต์' : 'ส่งคำตอบกลับ';

  // Cooldown check
  if (recent.length > 0) {
    const elapsed = nowMs - recent[0].ts;
    if (elapsed >= 0 && elapsed < cfg.cooldownMs) {
      const waitSec = Math.ceil((cfg.cooldownMs - elapsed) / 1000);
      return {
        ok: false,
        reason: 'rate_limit',
        retryAfterSec: waitSec,
        message: `ส่งเร็วเกินไป กรุณารออีก ${waitSec} วินาทีก่อน${label}อีกครั้ง`,
      };
    }
  }

  // Max submissions in sliding window
  const inWindow = recent.filter((entry) => nowMs - entry.ts < cfg.windowMs);
  if (inWindow.length >= cfg.maxInWindow) {
    const oldestInWindow = inWindow[inWindow.length - 1];
    const waitSec = Math.max(1, Math.ceil((cfg.windowMs - (nowMs - oldestInWindow.ts)) / 1000));
    const waitMin = Math.ceil(waitSec / 60);
    return {
      ok: false,
      reason: 'rate_limit',
      retryAfterSec: waitSec,
      message: `คุณ${label}ถี่เกินไปในช่วงนี้ กรุณารอประมาณ ${waitMin} นาทีแล้วลองใหม่`,
    };
  }

  // Duplicate message check
  const sig = buildContentSignature(rawText);
  if (sig.length >= 3) {
    const hasDuplicate = recent.some(
      (entry) => nowMs - entry.ts < cfg.duplicateWindowMs && entry.sig === sig
    );
    if (hasDuplicate) {
      return {
        ok: false,
        reason: 'duplicate',
        message: 'ตรวจพบข้อความซ้ำกับที่คุณเพิ่งส่งไป กรุณาหลีกเลี่ยงการส่งข้อความซ้ำ',
      };
    }
  }

  return OK_RESULT;
}

function getStorageKey(kind: SubmissionKind): string {
  return kind === 'post' ? 'fakbok_skw_rl_post' : 'fakbok_skw_rl_reply';
}

function readHistory(kind: SubmissionKind): SubmissionRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(getStorageKey(kind));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SubmissionRecord =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.ts === 'number' &&
        typeof item.sig === 'string'
    );
  } catch {
    return [];
  }
}

export function checkRateLimit(kind: SubmissionKind, rawText: string): ModerationResult {
  return evaluateRateLimit(readHistory(kind), rawText, Date.now(), kind);
}

export function recordSubmission(kind: SubmissionKind, rawText: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const nowMs = Date.now();
    const cfg = RATE_LIMIT_CONFIG[kind];
    const cutoff = Math.max(cfg.windowMs, cfg.duplicateWindowMs);
    const next = readHistory(kind)
      .filter((entry) => nowMs - entry.ts < cutoff)
      .concat([{ ts: nowMs, sig: buildContentSignature(rawText) }])
      .slice(-20);
    localStorage.setItem(getStorageKey(kind), JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
