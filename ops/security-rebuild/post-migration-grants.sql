\set ON_ERROR_STOP on
BEGIN;
DO $permissions$
DECLARE
    entry record;
BEGIN
    FOR entry IN
        SELECT tablename FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename NOT IN ('app_security_log', 'grade_audit_log', 'flyway_schema_history')
    LOOP
        EXECUTE format('GRANT UPDATE, DELETE ON TABLE public.%I TO rebuild_app', entry.tablename);
    END LOOP;
END;
$permissions$;
REVOKE ALL ON TABLE public.flyway_schema_history FROM rebuild_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.app_security_log, public.grade_audit_log FROM rebuild_app;
COMMIT;
