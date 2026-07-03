CREATE TABLE IF NOT EXISTS "Question" (
  "id" TEXT NOT NULL,
  "stem" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "options" JSONB NOT NULL,
  "answer" JSONB NOT NULL,
  "knowledgePoint" TEXT,
  "category" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" BIGINT NOT NULL,
  "updatedAt" BIGINT NOT NULL,
  CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "category" TEXT;

CREATE TABLE IF NOT EXISTS "AnonymousUser" (
  "id" TEXT NOT NULL,
  "username" TEXT,
  "displayName" TEXT,
  "passwordHash" TEXT,
  "isRegistered" BOOLEAN NOT NULL DEFAULT false,
  "registeredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastActiveAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AnonymousUser_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "AnonymousUser" ADD COLUMN IF NOT EXISTS "username" TEXT;
ALTER TABLE "AnonymousUser" ADD COLUMN IF NOT EXISTS "displayName" TEXT;
ALTER TABLE "AnonymousUser" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
ALTER TABLE "AnonymousUser" ADD COLUMN IF NOT EXISTS "isRegistered" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnonymousUser" ADD COLUMN IF NOT EXISTS "registeredAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "AnswerRecord" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "questionType" TEXT NOT NULL,
  "knowledgePoint" TEXT,
  "userAnswer" JSONB NOT NULL,
  "correctAnswer" JSONB NOT NULL,
  "isCorrect" BOOLEAN NOT NULL,
  "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnswerRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WrongQuestion" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "wrongCount" INTEGER NOT NULL DEFAULT 1,
  "reviewCount" INTEGER NOT NULL DEFAULT 0,
  "lastWrongAnswer" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'unmastered',
  "masteredAt" TIMESTAMP(3),
  "nextReviewAt" TIMESTAMP(3),
  "lastWrongAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WrongQuestion_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "WrongQuestion" ADD COLUMN IF NOT EXISTS "reviewCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "WrongQuestion" ADD COLUMN IF NOT EXISTS "masteredAt" TIMESTAMP(3);
ALTER TABLE "WrongQuestion" ADD COLUMN IF NOT EXISTS "nextReviewAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "PracticeSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "totalCount" INTEGER NOT NULL,
  "correctCount" INTEGER NOT NULL,
  "wrongCount" INTEGER NOT NULL,
  "accuracy" DOUBLE PRECISION NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  CONSTRAINT "PracticeSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "TestSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "totalCount" INTEGER NOT NULL,
  "correctCount" INTEGER NOT NULL,
  "wrongCount" INTEGER NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "accuracy" DOUBLE PRECISION NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "answers" JSONB NOT NULL,
  CONSTRAINT "TestSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "detail" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AnonymousUser_username_key" ON "AnonymousUser"("username");
CREATE INDEX IF NOT EXISTS "Question_enabled_type_idx" ON "Question"("enabled", "type");
CREATE INDEX IF NOT EXISTS "Question_knowledgePoint_idx" ON "Question"("knowledgePoint");
CREATE INDEX IF NOT EXISTS "Question_category_idx" ON "Question"("category");
CREATE INDEX IF NOT EXISTS "AnswerRecord_userId_idx" ON "AnswerRecord"("userId");
CREATE INDEX IF NOT EXISTS "AnswerRecord_questionId_idx" ON "AnswerRecord"("questionId");
CREATE UNIQUE INDEX IF NOT EXISTS "WrongQuestion_userId_questionId_key" ON "WrongQuestion"("userId", "questionId");
CREATE INDEX IF NOT EXISTS "WrongQuestion_userId_idx" ON "WrongQuestion"("userId");
CREATE INDEX IF NOT EXISTS "WrongQuestion_userId_status_idx" ON "WrongQuestion"("userId", "status");
CREATE INDEX IF NOT EXISTS "WrongQuestion_userId_nextReviewAt_idx" ON "WrongQuestion"("userId", "nextReviewAt");
CREATE INDEX IF NOT EXISTS "PracticeSession_userId_idx" ON "PracticeSession"("userId");
CREATE INDEX IF NOT EXISTS "TestSession_userId_idx" ON "TestSession"("userId");
CREATE INDEX IF NOT EXISTS "AuditLog_actor_createdAt_idx" ON "AuditLog"("actor", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'AnswerRecord_userId_fkey'
      AND conrelid = '"AnswerRecord"'::regclass
  ) THEN
    ALTER TABLE "AnswerRecord"
      ADD CONSTRAINT "AnswerRecord_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "AnonymousUser"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'AnswerRecord_questionId_fkey'
      AND conrelid = '"AnswerRecord"'::regclass
  ) THEN
    ALTER TABLE "AnswerRecord"
      ADD CONSTRAINT "AnswerRecord_questionId_fkey"
      FOREIGN KEY ("questionId") REFERENCES "Question"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'WrongQuestion_userId_fkey'
      AND conrelid = '"WrongQuestion"'::regclass
  ) THEN
    ALTER TABLE "WrongQuestion"
      ADD CONSTRAINT "WrongQuestion_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "AnonymousUser"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'WrongQuestion_questionId_fkey'
      AND conrelid = '"WrongQuestion"'::regclass
  ) THEN
    ALTER TABLE "WrongQuestion"
      ADD CONSTRAINT "WrongQuestion_questionId_fkey"
      FOREIGN KEY ("questionId") REFERENCES "Question"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'PracticeSession_userId_fkey'
      AND conrelid = '"PracticeSession"'::regclass
  ) THEN
    ALTER TABLE "PracticeSession"
      ADD CONSTRAINT "PracticeSession_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "AnonymousUser"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'TestSession_userId_fkey'
      AND conrelid = '"TestSession"'::regclass
  ) THEN
    ALTER TABLE "TestSession"
      ADD CONSTRAINT "TestSession_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "AnonymousUser"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
