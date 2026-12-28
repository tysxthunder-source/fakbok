import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCodePoints,
  computeNextCount,
  formatSendErrorMessage,
  isPermissionDeniedError,
  parseFirestoreError,
} from './sendErrors';
import {
  ALL_BOARD_ID,
  buildRoomId,
  formatBoardTitle,
  formatRoomLabel,
  getBoardTargetType,
  isSpecialBoard,
  parseRoomId,
  ROOM_ID_PATTERN,
  SCHOOL_GRADES,
  TEACHERS_BOARD_ID,
} from '../types/board';

test('clampCodePoints trims and never splits emoji surrogate pairs', () => {
  assert.equal(clampCodePoints('  สวัสดีครับ  ', 20), 'สวัสดีครับ');
  assert.equal(clampCodePoints('😊😊😊', 2), '😊😊');
  assert.equal(clampCodePoints('abcdef', 4), 'abcd');
});

test('computeNextCount safely increments and floors decrements at zero', () => {
  assert.equal(computeNextCount(0, 1), 1);
  assert.equal(computeNextCount(4, 1), 5);
  assert.equal(computeNextCount(3, -1), 2);
  assert.equal(computeNextCount(0, -1), 0);
  assert.equal(computeNextCount(undefined, 1), 1);
  assert.equal(computeNextCount(-5, 1), 1);
  assert.equal(computeNextCount(2.9, 1), 3);
});

test('formatSendErrorMessage distinguishes unverified email vs other permission denials', () => {
  const unverifiedErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'rooms/all/messages',
      authInfo: { userId: 'u123', emailVerified: false },
    })
  );
  assert.match(formatSendErrorMessage(unverifiedErr), /ยังไม่ได้ยืนยันอีเมล/);

  const verifiedPermErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'roomStats/teachers',
      authInfo: { userId: 'u123', emailVerified: true },
    })
  );
  const msg = formatSendErrorMessage(verifiedPermErr);
  assert.match(msg, /roomStats\/teachers/);
  assert.doesNotMatch(msg, /ยังไม่ได้ยืนยันอีเมล/);

  const expiredErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'rooms/m5-1/messages',
      authInfo: { userId: null, emailVerified: null },
    })
  );
  assert.match(formatSendErrorMessage(expiredErr), /เซสชันหมดอายุ/);
});

test('formatSendErrorMessage handles quota, network, validation, and unknown errors', () => {
  assert.match(
    formatSendErrorMessage(new Error('Quota exceeded for metric')),
    /โควต้าฐานข้อมูล/
  );
  assert.match(
    formatSendErrorMessage(new Error('Failed to get document because the client is offline.')),
    /เชื่อมต่อฐานข้อมูลไม่ได้/
  );
  assert.equal(
    formatSendErrorMessage(new Error('กรุณาระบุชื่อผู้รับหรือหัวข้อ (ไม่เกิน 60 ตัวอักษร)')),
    'กรุณาระบุชื่อผู้รับหรือหัวข้อ (ไม่เกิน 60 ตัวอักษร)'
  );
  assert.equal(
    formatSendErrorMessage('raw unknown'),
    'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
  );
});

test('parseFirestoreError and isPermissionDeniedError behave reliably', () => {
  assert.equal(parseFirestoreError(new Error('plain')), null);
  assert.equal(parseFirestoreError(new Error('{invalid json')), null);
  assert.equal(isPermissionDeniedError(new Error('permission-denied')), true);
  assert.equal(isPermissionDeniedError(new Error('Missing or insufficient permissions.')), true);
  assert.equal(isPermissionDeniedError(new Error('network error')), false);
});

test('ROOM_ID_PATTERN and helpers support all, teachers, and 81 classrooms', () => {
  assert.equal(ROOM_ID_PATTERN.test(ALL_BOARD_ID), true);
  assert.equal(ROOM_ID_PATTERN.test(TEACHERS_BOARD_ID), true);
  assert.equal(buildRoomId(0, 0), 'all');
  assert.equal(buildRoomId(0, 1), 'teachers');
  assert.deepEqual(parseRoomId('all'), { grade: 0, roomNumber: 0 });
  assert.deepEqual(parseRoomId('teachers'), { grade: 0, roomNumber: 1 });
  assert.equal(isSpecialBoard('all'), true);
  assert.equal(isSpecialBoard('teachers'), true);
  assert.equal(isSpecialBoard('m5-1'), false);
  assert.equal(getBoardTargetType(0, 0), 'all');
  assert.equal(getBoardTargetType(0, 1), 'teachers');
  assert.equal(getBoardTargetType(5, 1), 'room');
  assert.equal(formatRoomLabel(0, 0), 'ทั้งโรงเรียน');
  assert.equal(formatRoomLabel(0, 1), 'คุณครู');
  assert.equal(formatRoomLabel(5, 1), 'ม.5/1');
  assert.equal(formatBoardTitle(0, 0), 'บอร์ดรวมทั้งโรงเรียน');
  assert.equal(formatBoardTitle(0, 1), 'ฝากบอกคุณครู');
  assert.equal(formatBoardTitle(5, 1), 'ห้อง ม.5/1');

  let validCount = 0;
  for (const gradeInfo of SCHOOL_GRADES) {
    for (let room = 1; room <= gradeInfo.roomCount; room++) {
      const id = buildRoomId(gradeInfo.grade, room);
      assert.equal(ROOM_ID_PATTERN.test(id), true, `Expected ${id} to be valid`);
      validCount++;
    }
  }
  assert.equal(validCount, 81);
  for (const invalid of ['m1-0', 'm1-15', 'm4-14', 'm5-14', 'm6-14', 'm0-1', 'm7-1', 'teacher', 'global']) {
    assert.equal(ROOM_ID_PATTERN.test(invalid), false, `Expected ${invalid} to be rejected`);
  }
});
