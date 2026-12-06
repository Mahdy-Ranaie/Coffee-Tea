-- MULTILINGUAL-001. Owner-operated isolated deployment only.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF @@TRANCOUNT <> 0 OR COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
   OR ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'ML001_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
       AND (
           net_transport = N'Shared memory'
           OR (
               net_transport = N'TCP'
               AND encrypt_option = N'TRUE'
           )
       ))
   OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID() AND
      (compatibility_level <> 160 OR is_db_chaining_on = 1 OR is_trustworthy_on = 1))
   OR EXISTS (SELECT 1 FROM sys.configurations WHERE name = N'cross db ownership chaining' AND value_in_use <> 0)
    THROW 51500, 'Unapproved MULTILINGUAL-001 migration session or target.', 1;
IF OBJECT_ID(N'dbo._prisma_migrations', N'U') IS NULL
    THROW 51501, 'Prisma migration history is required.', 1;


BEGIN TRY
    BEGIN TRANSACTION;
    IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 3 OR EXISTS (
        SELECT 1 FROM (VALUES
          (N'20261201000100_db001_initial', N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
          (N'20261202000100_adr26_guarded_writes', N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
          (N'20261203000100_db_r06_refresh_eligibility', N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')
        ) expected(migration_name, checksum)
        WHERE NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations m
          WHERE m.migration_name COLLATE Latin1_General_100_BIN2 = expected.migration_name COLLATE Latin1_General_100_BIN2
            AND m.checksum COLLATE Latin1_General_100_BIN2 = expected.checksum COLLATE Latin1_General_100_BIN2
            AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL)
    ) THROW 51502, 'Expected exactly three reconciled migrations with approved checksums.', 1;
    IF EXISTS (
        SELECT 1 FROM (VALUES (N'products'), (N'product_categories'), (N'product_variants'), (N'units'), (N'menus'), (N'trusted_actions'), (N'permissions'), (N'roles'), (N'account_types'), (N'menu_types'), (N'permission_types'), (N'price_lists')) targets(table_name)
        WHERE OBJECT_ID(N'dbo.' + targets.table_name, N'U') IS NULL
           OR COL_LENGTH(N'dbo.' + targets.table_name, N'title_fa') IS NOT NULL
           OR COL_LENGTH(N'dbo.' + targets.table_name, N'title_en') IS NOT NULL
    ) THROW 51503, 'Expected all 12 target tables without either title column.', 1;

    ALTER TABLE dbo.[products] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[product_categories] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[product_variants] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[units] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[menus] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[trusted_actions] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[permissions] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[roles] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[account_types] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[menu_types] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[permission_types] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;
    ALTER TABLE dbo.[price_lists] ADD [title_fa] NVARCHAR(160) NULL, [title_en] NVARCHAR(160) NULL;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
