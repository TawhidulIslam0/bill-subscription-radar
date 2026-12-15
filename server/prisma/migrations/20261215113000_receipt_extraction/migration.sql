ALTER TABLE "Receipt"
ADD COLUMN "extractedText" TEXT,
ADD COLUMN "extractedJson" JSONB,
ADD COLUMN "extractedAt" TIMESTAMP(3);
