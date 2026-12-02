-- SQLCMD mode. Run from the repository root in an approved owner session.
-- The migration accepts local Shared Memory or encrypted TCP with client certificate validation.
:ON ERROR EXIT
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
    THROW 51320, 'Connect to the separately approved isolated restore.', 1;
EXEC sys.sp_set_session_context N'ADR26_approved_target', N'ProductFlow_Dev_ADR26_Isolated';
GO
:r docs/database/migrations/20261202000100_adr26_guarded_writes/migration.sql
EXEC sys.sp_set_session_context N'ADR26_approved_target', NULL;
GO
