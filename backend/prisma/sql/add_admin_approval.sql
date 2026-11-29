-- ============================================================================
-- Wholesale Link — Admin Role & Account Approval Migration (PostgreSQL/Supabase)
-- ============================================================================
-- Purpose:
--   1. Adds ADMIN to the Role enum.
--   2. Adds ApprovalStatus enum (PENDING, APPROVED, REJECTED).
--   3. Adds approvalStatus, reviewedAt, reviewedById, and rejectionReason to public."User".
--      Existing users are backfilled as APPROVED so live accounts keep working,
--      while all newly registered farmers and vendors default to PENDING.
--
-- How to apply:
--   Option A: Paste and run in Supabase Dashboard -> SQL Editor.
--   Option B: From `backend/`, run: npm run db:migrate-admin
-- ============================================================================

-- 1. Add ADMIN to Role enum (safe to re-run)
ALTER TYPE public."Role" ADD VALUE IF NOT EXISTS 'ADMIN';

-- 2. Create ApprovalStatus enum if it does not already exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'ApprovalStatus' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public."ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
  END IF;
END
$$;

-- 3. Add approval workflow columns to public."User"
--    Default existing rows to APPROVED first, then switch default to PENDING for new signups.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'approvalStatus'
  ) THEN
    ALTER TABLE public."User"
      ADD COLUMN "approvalStatus" public."ApprovalStatus" NOT NULL DEFAULT 'APPROVED';
  END IF;
END
$$;

ALTER TABLE public."User"
  ALTER COLUMN "approvalStatus" SET DEFAULT 'PENDING';

ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reviewedById" TEXT,
  ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT;

-- 4. Index for fast admin filtering by role and approval status
CREATE INDEX IF NOT EXISTS "User_role_approvalStatus_idx"
  ON public."User" ("role", "approvalStatus");
