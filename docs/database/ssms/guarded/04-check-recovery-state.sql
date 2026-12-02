-- Inspect an approved isolated session after a deployment interruption.
-- A transaction left open by a batch error is rolled back on closing the dedicated connection.
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')),N'') COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL'
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
       AND (
           net_transport = N'Shared memory'
           OR (
               net_transport = N'TCP'
               AND encrypt_option = N'TRUE'
           )
       )
       AND (net_transport <> N'Shared memory'
            OR (IS_SRVROLEMEMBER(N'sysadmin') = 1 AND SUSER_SNAME() = ORIGINAL_LOGIN())))
    THROW 51325, 'Use the approved ADR-26 isolated restore.', 1;
SELECT XACT_STATE() AS transaction_state, @@TRANCOUNT AS transaction_depth,
    SCHEMA_ID(N'guarded') AS guarded_schema_id,
    OBJECT_ID(N'dbo.guarded_operation_receipts', N'U') AS receipt_table_id;
SELECT migration_name, checksum, finished_at, rolled_back_at FROM dbo._prisma_migrations ORDER BY started_at;
