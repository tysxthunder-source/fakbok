import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContentSignature,
  checkContentModeration,
  checkFieldsModeration,
  evaluateRateLimit,
  RATE_LIMIT_CONFIG,
} from './moderation';

test('allows polite Thai and English school messages without false positives', () => {
  const safeMessages = [
    'สวัสดีครับพี่ ม.6/1 ขอฝากขอบคุณที่ช่วยติวคณิตให้นะครับ',
    'ขายคุกกี้โฮมเมดหน้าตึก 2 ชิ้นละ 15 บาท ติดต่อที่ห้อง ม.5/3 ได้เลย',
    'ตามหาพี่ที่ลืมกระเป๋าดินสอสีน้ำเงินไว้ที่โรงอาหารครับ',
    'We will pass the math class tomorrow! Let us study together.',
    'เก็บหีบเครื่องมือและพัดลมไว้ที่ห้องพักครูแล้วนะคะ',
    'ครูสมชายใจดีมาก สอนเข้าใจง่ายขึ้นเยอะเลย',
  ];

  for (const text of safeMessages) {
    const res = checkContentModeration(text);
    assert.equal(res.ok, true, `Expected safe message to pass: "${text}" (got ${res.reason})`);
  }
});

test('blocks Thai and English profanity including obfuscated forms', () => {
  const badMessages = [
    'ไอ้เหี้ยเอ้ย',
    'เ*หี้*ย มากเลย',
    'ค . ว . ย',
    'เหี้ยยยยยย',
    'สัส มาคุยกันหน่อย',
    'มึง อย่ามายุ่ง',
    'what the f u c k',
    'you are a f*u*c*k*i*n*g idiot',
    'sh1t post',
  ];

  for (const text of badMessages) {
    const res = checkContentModeration(text);
    assert.equal(res.ok, false, `Expected profane message to be blocked: "${text}"`);
    assert.equal(res.reason, 'profanity');
  }
});

test('blocks illicit school items and harassment threats', () => {
  assert.equal(checkContentModeration('ขายพอต ราคาถูก ส่งหน้าโรงเรียน').reason, 'illicit');
  assert.equal(checkContentModeration('แนะนำเว็บพนัน สล็อตออนไลน์ แตกง่าย').reason, 'illicit');
  assert.equal(checkContentModeration('ไปตายซะเถอะ').reason, 'harassment');
  assert.equal(checkContentModeration('เดี๋ยวกูกระทืบหน้าโรงเรียน').reason, 'harassment');
});

test('blocks link spam, repeated characters, word floods, and symbol spam', () => {
  assert.equal(checkContentModeration('กดลิงก์นี้เลย bit.ly/abc123').reason, 'spam_links');
  assert.equal(
    checkContentModeration('ดูเพิ่ม https://a.com กับ https://b.com ได้เลย').reason,
    'spam_links'
  );
  assert.equal(checkContentModeration('ช่วยด้วยครับบบบบบบบบ').reason, 'spam_repeat');
  assert.equal(checkContentModeration('ดัน ดัน ดัน ดัน').reason, 'spam_repeat');
  assert.equal(checkContentModeration('!!!!!!!!!!!!!!!!!!!!').reason, 'spam_repeat');
  assert.equal(checkContentModeration('!@# $%^ &*() !@# $%^ &*()').reason, 'spam_flood');
  assert.equal(
    checkContentModeration('a\nb\nc\nd\ne\nf\ng\nh\ni').reason,
    'spam_flood'
  );
});

test('checks recipientName, senderDisplay, and message fields together', () => {
  const badRecipient = checkFieldsModeration({
    recipientName: 'ไอ้ควาย ม.5/1',
    message: 'สวัสดีครับ',
  });
  assert.equal(badRecipient.ok, false);
  assert.equal(badRecipient.reason, 'profanity');

  const badSender = checkFieldsModeration({
    recipientName: 'เพื่อนทุกคน',
    message: 'ฝากบอกหน่อย',
    senderDisplay: 'ขายบุหรี่ไฟฟ้า',
  });
  assert.equal(badSender.ok, false);
  assert.equal(badSender.reason, 'illicit');
});

test('enforces cooldown, sliding-window flood cap, and duplicate detection', () => {
  const now = 1_000_000;
  const sig = buildContentSignature('ขายหนังสือเตรียมสอบครับ');

  // Cooldown violation (post)
  const cooldownRes = evaluateRateLimit([{ ts: now - 5_000, sig: 'other' }], 'ข้อความใหม่', now, 'post');
  assert.equal(cooldownRes.ok, false);
  assert.equal(cooldownRes.reason, 'rate_limit');
  assert.ok((cooldownRes.retryAfterSec ?? 0) >= 9);

  // Duplicate violation (past cooldown but within duplicate window)
  const dupRes = evaluateRateLimit(
    [{ ts: now - 30_000, sig }],
    'ขายหนังสือเตรียมสอบครับ!!',
    now,
    'post'
  );
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.reason, 'duplicate');

  // Sliding window max count violation
  const many = Array.from({ length: RATE_LIMIT_CONFIG.post.maxInWindow }, (_, i) => ({
    ts: now - (20_000 + i * 20_000),
    sig: `msg_${i}`,
  }));
  const capRes = evaluateRateLimit(many, 'ข้อความที่หก', now, 'post');
  assert.equal(capRes.ok, false);
  assert.equal(capRes.reason, 'rate_limit');

  // Valid reply after cooldown
  const okReply = evaluateRateLimit(
    [{ ts: now - 10_000, sig: 'prev_reply' }],
    'ขอบคุณมากครับ',
    now,
    'reply'
  );
  assert.equal(okReply.ok, true);
});
