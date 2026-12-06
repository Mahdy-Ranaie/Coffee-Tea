:ON ERROR EXIT
-- Connect directly to the approved isolated catalog before running.
EXEC sys.sp_set_session_context @key=N'ML001_approved_target', @value=N'ProductFlow_Dev_ADR26_Isolated', @read_only=1;
GO
:r docs/database/migrations/20261206000100_multilingual_titles/migration.sql
GO
