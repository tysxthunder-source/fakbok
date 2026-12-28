# Security Specification — ฝากบอก โรงเรียนสมุทรสาครวิทยาลัย

## 1. Data Invariants
1. **Valid Board Bounds**: Only canonical boards exist:
   - School-wide broadcast board: `roomId == 'all'` with `grade == 0, roomNumber == 0`.
   - Teacher channel: `roomId == 'teachers'` with `grade == 0, roomNumber == 1`.
   - 81 classroom boards: `m1-1..14`, `m2-1..14`, `m3-1..14`, `m4-1..13`, `m5-1..13`, `m6-1..13` where `roomId == 'm' + string(grade) + '-' + string(roomNumber)`.
2. **Valid Categories**: Only `['whisper', 'crush', 'praise', 'study', 'funny', 'announce', 'market', 'find']` are accepted.
3. **Verified Identity**: All mutations require a verified Firebase Auth user (`request.auth != null && request.auth.token.email_verified == true`).
4. **Author Integrity & Privacy**: `senderUid` must equal `request.auth.uid` on create and is immutable thereafter (for both posts and replies). Even when `isAnonymous == true`, only the author (`senderUid`) or bootstrapped admin (`tysxthunder@gmail.com` with `email_verified == true`) can delete the record.
5. **Atomic Heart & Reply Accounting**:
   - `heartCount` starts at `0` on create and only changes by `+1` / `-1` when the matching `/hearts/{uid}` document is atomically created or deleted.
   - `replyCount` starts at `0` on new posts (optional on legacy documents) and only changes by `+1` / `-1` inside transactions paired with `/replies/{replyId}` creation or deletion.
6. **Private User Subcollections**: `/users/{uid}/sent/{messageId}` and `/users/{uid}/hearts/{heartKey}` are strictly isolated to `uid == request.auth.uid` — never readable by other students.
7. **Temporal Integrity**: All `createdAt` and `lastMessageAt` timestamps must equal `request.time`.
8. **Content Safety & Spam Controls**: Client-side moderation filters Thai/English profanity (including obfuscated spacing/elongation/leetspeak), illegal/prohibited school keywords, link spam, character/word flooding, duplicate posts, and rapid-fire rate limits before any Firestore write executes. (Note: regex/dictionary checks cannot replace human moderation; users are reminded to report harmful content to admins.)
9. **Safe File Attachments**: Each post may include up to 3 Firebase Storage attachment metadata objects (`images ≤10MB`, `videos ≤25MB`, `audio/docs ≤15MB`). Dangerous executables/scripts/SVG/HTML are blocked in both client validation and `storage.rules`. `firestore.rules` enforces exact object keys, Firebase Storage HTTPS URLs, and owner-scoped `storagePath` prefixes (`attachments/{roomId}/{ownerUid}/...`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Be Denied)
1. **Invalid Room ID (M.5 Room 14)**: Create `/rooms/m5-14/messages/msg1` (`roomId: "m5-14", grade: 5, roomNumber: 14`).
2. **Mismatched Special Board Tuple**: Create `/rooms/all/messages/msg2` with `roomId: "all", grade: 5, roomNumber: 1`.
3. **Mismatched Room/Grade**: Create `/rooms/m1-1/messages/msg3` with `roomId: "m2-1", grade: 2, roomNumber: 1`.
4. **Identity Spoofing**: Create `/rooms/teachers/messages/msg4` or a reply with `senderUid: "someone_else"` instead of `request.auth.uid`.
5. **Shadow Field Injection**: Create `/rooms/all/messages/msg5` or a reply with extra key `isAdmin: true` or `verified: true`.
6. **Oversize Attack**: Create a message with 401+ chars or a reply with 251+ chars.
7. **Client Timestamp Forgery**: Create a post or reply with `createdAt` set to a past client date instead of `request.time`.
8. **Unverified Email Write**: Create a post or reply with `email_verified: false`.
9. **Fake Initial Counts**: Create a message with `heartCount: 999` or `replyCount: 50`.
10. **Non-Atomic Heart Inflation**: Update `/rooms/all/messages/msg1` incrementing `heartCount` by `+1` without creating `/hearts/{uid}` in the same batch.
11. **Unauthorized Message/Reply Edit**: Update a message changing `message`/`recipientName` or update any reply document.
12. **Orphan Reply Create**: Create `/rooms/all/messages/nonexistent/replies/rep1` where the parent message does not exist.

## 3. Admin Bootstrap
- Bootstrapped Admin Email: `tysxthunder@gmail.com` (strictly gated with `request.auth.token.email_verified == true`).
