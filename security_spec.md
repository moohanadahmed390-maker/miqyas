# Security Specification — Miqyas Exam Simulator

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be read, created, or updated by its owner (`userId == request.auth.uid`) or a verified admin. No client can inject `role` or `isAdmin` fields.
2. Only verified admins (bootstrapped email `moohanadahmed390@gmail.com` with `email_verified == true`, or listed in `/admins/{uid}`) may create, update, publish, or delete exams and questions.
3. Students may only read/list exams with `status == 'published'` and questions belonging to a published parent exam (checked via parent `get()`).
4. Every question must strictly be either `mcq` (exactly 4 options, `correctIndex` 0–3) or `true_false` (exactly 2 options, `correctIndex` 0–1).
5. Student attempts at `/attempts/{attemptId}` must reference an existing exam, carry `userId == request.auth.uid`, use server timestamp `request.time` for `submittedAt`, and restrict `allow list` to owner (`resource.data.userId == request.auth.uid`) or admin.
6. Non-admin users may only update `aiFeedback` on their own attempt (strict action-based `affectedKeys().hasOnly(['aiFeedback'])`) and cannot alter `score`, `passed`, `correctCount`, or `answers`.
7. PII (`email`, `universityId`, `fullName`) is strictly isolated to the owner and admins; blanket signed-in reads are prohibited.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Admin Spoof**: Token `{ email: "moohanadahmed390@gmail.com", email_verified: false }` attempts to create `/exams/ex1`.
2. **Self-Assigned Role Field**: Student creates `/users/{uid}` with extra field `{ isAdmin: true }`.
3. **Cross-User PII Read**: Student A calls `get('/users/studentB')` or `list('/users')`.
4. **Shadow Field Injection on Exam**: Admin creates `/exams/ex1` with unexpected field `{ overrideScore: 100 }`.
5. **Draft Exam Leak**: Student queries `/exams` with `status == 'draft'` or calls `get('/exams/draft1')`.
6. **Invalid Question Type**: Admin writes question with `{ type: "essay", options: [] }`.
7. **MCQ Wrong Option Count**: Admin writes MCQ question with only 3 options or `correctIndex: 4`.
8. **Score Tampering on Attempt Update**: Student updates their own attempt setting `{ score: 100, passed: true }`.
9. **Identity Spoofing on Attempt Create**: Student A creates attempt with `{ userId: "studentB" }`.
10. **Forged Timestamp**: Student creates attempt with client-forged `{ submittedAt: "2020-01-01T00:00:00Z" }`.
11. **Oversized ID Poisoning**: Client writes to `/attempts/${'a'.repeat(500)}`.
12. **Cross-User Attempt Scraping**: Student A calls `list('/attempts')` without `where('userId', '==', uid)`.
