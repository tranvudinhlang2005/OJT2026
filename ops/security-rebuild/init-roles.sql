\set ON_ERROR_STOP on
\getenv schema_password REBUILD_SCHEMA_PASSWORD
\getenv app_password REBUILD_APP_PASSWORD
SELECT format('CREATE ROLE rebuild_schema LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD %L', :'schema_password') \gexec
SELECT format('CREATE ROLE rebuild_app LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD %L', :'app_password') \gexec
REVOKE ALL ON DATABASE ojt_security_rebuild FROM PUBLIC;
GRANT CONNECT ON DATABASE ojt_security_rebuild TO rebuild_schema, rebuild_app;
ALTER SCHEMA public OWNER TO rebuild_schema;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO rebuild_app;
ALTER DEFAULT PRIVILEGES FOR ROLE rebuild_schema IN SCHEMA public
    GRANT SELECT, INSERT ON TABLES TO rebuild_app;
ALTER DEFAULT PRIVILEGES FOR ROLE rebuild_schema IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO rebuild_app;
