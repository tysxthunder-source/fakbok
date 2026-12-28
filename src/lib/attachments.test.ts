import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATTACHMENT_LIMITS,
  buildStoragePath,
  classifyAttachment,
  formatFileSize,
  formatStorageErrorMessage,
  sanitizeFileName,
  validateAttachmentFile,
} from './attachments';

test('classifies allowed image, video, audio, and document files accurately', () => {
  assert.equal(classifyAttachment({ name: 'photo.JPG', type: 'image/jpeg' }), 'image');
  assert.equal(classifyAttachment({ name: 'clip.mp4', type: 'video/mp4' }), 'video');
  assert.equal(classifyAttachment({ name: 'voice.m4a', type: '' }), 'audio');
  assert.equal(classifyAttachment({ name: 'sound.webm', type: 'audio/webm' }), 'audio');
  assert.equal(classifyAttachment({ name: 'clip.webm', type: 'video/webm' }), 'video');
  assert.equal(classifyAttachment({ name: 'homework.pdf', type: 'application/pdf' }), 'file');
  assert.equal(classifyAttachment({ name: 'slides.pptx', type: '' }), 'file');
  assert.equal(classifyAttachment({ name: 'notes.zip', type: 'application/zip' }), 'file');
});

test('blocks dangerous executables, HTML, SVG, and unsupported types', () => {
  const blocked = [
    { name: 'virus.exe', type: 'application/octet-stream' },
    { name: 'xss.svg', type: 'image/svg+xml' },
    { name: 'page.html', type: 'text/html' },
    { name: 'script.js', type: 'text/javascript' },
    { name: 'app.apk', type: 'application/vnd.android.package-archive' },
    { name: 'installer.bat', type: 'text/plain' },
  ];

  for (const file of blocked) {
    assert.equal(classifyAttachment(file), null, `Should block ${file.name}`);
    const res = validateAttachmentFile({ ...file, size: 1024 }, 0);
    assert.equal(res.ok, false);
  }
});

test('enforces max file count, zero-byte rejection, per-kind size limits, and filename moderation', () => {
  // Max count
  assert.equal(
    validateAttachmentFile(
      { name: 'a.png', type: 'image/png', size: 1024 },
      ATTACHMENT_LIMITS.maxFiles
    ).ok,
    false
  );

  // Zero-byte
  assert.equal(
    validateAttachmentFile({ name: 'a.png', type: 'image/png', size: 0 }, 0).ok,
    false
  );

  // Oversized image (> 10 MB)
  assert.equal(
    validateAttachmentFile(
      { name: 'big.png', type: 'image/png', size: ATTACHMENT_LIMITS.imageMaxBytes + 1 },
      0
    ).ok,
    false
  );

  // Valid 20 MB video (<= 25 MB)
  const validVideo = validateAttachmentFile(
    { name: 'school_event.mp4', type: 'video/mp4', size: 20 * 1024 * 1024 },
    0
  );
  assert.equal(validVideo.ok, true);

  // Profane filename rejected
  const badName = validateAttachmentFile(
    { name: 'ไอ้เหี้ย.jpg', type: 'image/jpeg', size: 2048 },
    0
  );
  assert.equal(badName.ok, false);
});

test('sanitizes filenames, builds safe storage paths, and formats sizes & errors', () => {
  assert.equal(sanitizeFileName('folder/evil:name?.pdf'), 'evil_name_.pdf');
  const longName = `${'ก'.repeat(130)}.pdf`;
  const trimmed = sanitizeFileName(longName);
  assert.ok(Array.from(trimmed).length <= ATTACHMENT_LIMITS.maxNameLength);
  assert.ok(trimmed.endsWith('.pdf'));

  assert.equal(
    buildStoragePath('all', 'user123', 'att1', 'รูปถ่ายงานโรงเรียน.JPG'),
    'attachments/all/user123/att1.jpg'
  );
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(5 * 1024 * 1024), '5.0 MB');
  assert.match(formatStorageErrorMessage(new Error('storage/bucket-not-found')), /Firebase Storage/);
  assert.match(formatStorageErrorMessage(new Error('storage/unauthorized')), /Storage Rules/);
});
