-- ============================================================================
-- Wholesale Link — Supabase PostgreSQL RLS & Privilege Hardening Script
-- ============================================================================
-- Purpose:
--   Resolves Supabase Security Advisor `rls_disabled_in_public` critical alerts
--   across all Prisma-managed tables and prevents future tables in `public`
--   from being exposed via Supabase's PostgREST Data API (`anon` / `authenticated`).
--
-- Why this is safe for Wholesale Link:
--   All application queries run through the Express backend via Prisma using
--   DATABASE_URL (database owner / `postgres` role, which bypasses RLS).
--   The React frontend does NOT use `@supabase/supabase-js` or PostgREST.
--
-- How to apply:
--   Option A (Recommended): Paste and run in Supabase Dashboard -> SQL Editor.
--   Option B (CLI): From `backend/`, run: npm run db:harden-rls
-- ============================================================================

BEGIN;

-- 1. Enable Row-Level Security (default-deny: no permissive policies for anon/authenticated)
ALTER TABLE public."User"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Profile"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Product"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Order"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OrderItem" ENABLE ROW LEVEL SECURITY;

-- 2. Defense-in-depth: revoke direct privileges from Supabase Data API roles
REVOKE ALL ON TABLE public."User"      FROM anon, authenticated;
REVOKE ALL ON TABLE public."Profile"   FROM anon, authenticated;
REVOKE ALL ON TABLE public."Product"   FROM anon, authenticated;
REVOKE ALL ON TABLE public."Order"     FROM anon, authenticated;
REVOKE ALL ON TABLE public."OrderItem" FROM anon, authenticated;

-- 3. Prevent future objects created in `public` from auto-granting access to anon/authenticated
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

-- 4. Guardrail: automatically enable RLS on any future table created in `public`
CREATE OR REPLACE FUNCTION public.auto_enable_rls_on_public_tables()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  obj record;
BEGIN
  FOR obj IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS')
      AND schema_name = 'public'
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', obj.object_identity);
  END LOOP;
END;
$$;

DROP EVENT TRIGGER IF EXISTS enforce_rls_on_public_tables;
CREATE EVENT TRIGGER enforce_rls_on_public_tables
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS')
  EXECUTE FUNCTION public.auto_enable_rls_on_public_tables();

COMMIT;
