-- CATEGORY-DEP-02 read-only owner verification. This file is separate from the pinned migration.
-- Run in ProductFlow_Dev with the verified rehearsal and PRE or POST phase set via session context.
-- POST must run before any live synthetic operations. Output contains metadata and comparison results only.
SET NOCOUNT ON;
SET IMPLICIT_TRANSACTIONS OFF;
IF @@TRANCOUNT <> 0 OR XACT_STATE() <> 0
    THROW 51980, 'Owner verification requires zero open transactions.', 1;

DECLARE @phase nvarchar(10) = TRY_CONVERT(nvarchar(10), SESSION_CONTEXT(N'CATEGORY_API_001_verification_phase'));
DECLARE @rehearsal sysname = TRY_CONVERT(sysname, SESSION_CONTEXT(N'CATEGORY_API_001_verified_rehearsal'));
IF @phase IS NULL OR @phase COLLATE Latin1_General_100_BIN2 NOT IN (N'PRE', N'POST')
    THROW 51981, 'Set verification phase to PRE or POST.', 1;
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'
    OR CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
    OR TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) <> 16
    OR TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')) NOT IN (-2117995310, 1804890536, 1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2 <> ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2 <> N'sa'
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
        AND net_transport = N'TCP' AND encrypt_option = N'TRUE')
    OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID()
        AND compatibility_level = 160 AND is_db_chaining_on = 0 AND is_trustworthy_on = 0)
    OR EXISTS (SELECT 1 FROM sys.configurations WHERE name = N'cross db ownership chaining' AND value_in_use <> 0)
    OR ISNULL(TRY_CONVERT(nvarchar(64), SESSION_CONTEXT(N'CATEGORY_API_001_approved_manifest')), N'')
        COLLATE Latin1_General_100_BIN2 <> N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5'
    THROW 51982, 'Owner verification target, connection or approval gate failed.', 1;

IF @rehearsal IS NULL OR @rehearsal = DB_NAME() OR DB_ID(@rehearsal) IS NULL
    OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE name = @rehearsal AND state = 0)
    OR EXISTS (SELECT 1 FROM sys.master_files p JOIN sys.master_files r ON p.physical_name = r.physical_name
        WHERE p.database_id = DB_ID() AND r.database_id = DB_ID(@rehearsal))
    OR NOT EXISTS (
        SELECT 1 FROM (SELECT TOP (1) backup_set_id, restore_type, recovery
            FROM msdb.dbo.restorehistory WHERE destination_database_name = @rehearsal ORDER BY restore_history_id DESC) r
        JOIN msdb.dbo.backupset b ON b.backup_set_id = r.backup_set_id
        WHERE r.restore_type = 'D' AND r.recovery = 1 AND b.[type] = 'D'
            AND b.database_name COLLATE Latin1_General_100_BIN2 = N'ProductFlow_Dev'
            AND b.server_name COLLATE Latin1_General_100_CI_AS_SC = N'c23018\MYSQL'
            AND b.is_copy_only = 1 AND b.has_backup_checksums = 1 AND b.is_damaged = 0)
    THROW 51983, 'Verified separate recovery database required.', 1;

DECLARE @expected TABLE (
    code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    permission_type_id int, label nvarchar(100), entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2,
    http_method nvarchar(8), route_template nvarchar(300), procedure_name sysname, module_hash varchar(64)
);
INSERT @expected VALUES
    (N'catalog.categories.create',2,N'Create category',N'category-api.create.post',N'POST',N'/api/v1/staff/catalog/management/categories',N'CreateCategory','3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53'),
    (N'catalog.categories.update',3,N'Edit category metadata',N'category-api.update.patch',N'PATCH',N'/api/v1/staff/catalog/management/categories/[id]',N'EditCategoryMetadata','6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455'),
    (N'catalog.categories.move',3,N'Move category subtree',N'category-api.move.post',N'POST',N'/api/v1/staff/catalog/management/categories/[id]/move',N'MoveCategorySubtree','53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED');

DECLARE @extension TABLE (procedure_name sysname PRIMARY KEY, pre_hash varchar(64), post_hash varchar(64));
INSERT @extension VALUES
    (N'RecordVerifiedRejection','8ED0252E273454F252F4A960053B1C54DFD69F859C96A1522EDA9DB74E05CB75','A5C9BF34307547549311E4C4B7FCE147D3E0968990BD577D39D1B2644D42F91C'),
    (N'ReadOperationReceipt','313ABFCB1E620FEEC1B1B42E81BD191EB973931CFED7423276B86AD37D6512A1','D4308B0F52666079C1412310B3C253AC44A3599895D6D6B09662CF4D954D9099');

IF (SELECT COUNT(*) FROM dbo._prisma_migrations) <> 3 OR EXISTS (
    SELECT migration_name, checksum FROM (VALUES
        (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
        (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
        (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')) expected(migration_name,checksum)
    EXCEPT SELECT migration_name COLLATE Latin1_General_100_BIN2, checksum COLLATE Latin1_General_100_BIN2
    FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)
    OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name <> N'_prisma_migrations') <> 42
    OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo')) <> 72
    OR (SELECT COUNT(*) FROM dbo.menus) <> 14
    OR (SELECT COUNT(*) FROM dbo.role_menus WHERE revoked_at IS NULL) <> 26
    OR (SELECT COUNT(*) FROM dbo.user_roles WHERE role_id = 208 AND revoked_at IS NULL) <> 2
    OR EXISTS (SELECT 1 FROM dbo.role_permissions WHERE role_id = 208)
    OR NOT EXISTS (SELECT 1 FROM dbo.roles WHERE id = 201 AND code = N'Admin' AND account_type_id = 101 AND active = 1)
    OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id = 101 AND code = N'STAFF' AND is_system = 1 AND active = 1)
    OR NOT EXISTS (SELECT 1 FROM dbo.permission_types WHERE id = 2 AND code = N'CREATE' AND is_active = 1)
    OR NOT EXISTS (SELECT 1 FROM dbo.permission_types WHERE id = 3 AND code = N'UPDATE' AND is_active = 1)
    OR (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.code=p.code AND a.permission_id=p.id
        JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.active=1 AND a.active=1 AND a.account_type_id=101
        AND p.permission_type_id=1 AND rp.revoked_at IS NULL AND (rp.role_id=201 AND p.code IN (N'catalog.management.read',N'catalog.prices.list.read',N'catalog.prices.customer.read')
        OR rp.role_id=204 AND p.code IN (N'catalog.prices.list.read',N'catalog.prices.customer.read'))) <> 5
    OR NOT EXISTS (SELECT 1 FROM dbo.authorization_audit WHERE id = 99 AND action_code = N'cat-read.registryDeploy' AND outcome = N'applied')
    OR NOT EXISTS (SELECT 1 FROM sys.triggers WHERE parent_id = OBJECT_ID(N'dbo.role_menus') AND name = N'TR_role_menus_protected_navigation' AND is_disabled = 0)
    OR COL_LENGTH(N'dbo.product_categories',N'title_fa') IS NOT NULL OR COL_LENGTH(N'dbo.product_categories',N'title_en') IS NOT NULL
    THROW 51984, 'Migration, navigation, schema or prior catalog baseline differs.', 1;

DECLARE @audit_id int = NULL;
IF @phase = N'PRE'
BEGIN
    IF (SELECT COUNT(*) FROM dbo.permissions) <> 43 OR (SELECT COUNT(*) FROM dbo.trusted_actions) <> 54
        OR (SELECT COUNT(*) FROM dbo.role_permissions) <> 67 OR (SELECT COUNT(*) FROM dbo.action_endpoints) <> 20
        OR EXISTS (SELECT 1 FROM dbo.permissions WHERE code LIKE N'catalog.categories.%')
        OR EXISTS (SELECT 1 FROM dbo.trusted_actions WHERE code LIKE N'catalog.categories.%')
        OR EXISTS (SELECT 1 FROM dbo.action_endpoints WHERE entry_key LIKE N'category-api.%')
        OR EXISTS (SELECT 1 FROM dbo.authorization_audit WHERE action_code = N'category-api.registryDeploy')
        OR EXISTS (SELECT 1 FROM @expected WHERE OBJECT_ID(N'guarded.' + procedure_name, N'P') IS NOT NULL)
        THROW 51985, 'Predeployment registry differs.', 1;
END
ELSE
BEGIN
    IF (SELECT COUNT(*) FROM dbo.permissions) <> 46 OR (SELECT COUNT(*) FROM dbo.trusted_actions) <> 57
        OR (SELECT COUNT(*) FROM dbo.role_permissions) <> 70 OR (SELECT COUNT(*) FROM dbo.action_endpoints) <> 23
        OR (SELECT COUNT(*) FROM @expected e JOIN dbo.permissions p ON p.code = e.code
            JOIN dbo.trusted_actions a ON a.code = e.code AND a.permission_id = p.id
            JOIN dbo.role_permissions rp ON rp.permission_id = p.id
            JOIN dbo.action_endpoints ep ON ep.action_id = a.id AND ep.entry_key = e.entry_key
            WHERE p.permission_type_id = e.permission_type_id AND p.active = 1 AND p.label = e.label AND p.description = e.label
                AND a.active = 1 AND a.account_type_id = 101 AND a.registry_version = N'CATEGORY-API-001'
                AND rp.role_id = 201 AND rp.revoked_at IS NULL AND rp.granted_by IS NULL
                AND ep.kind = N'REST' AND ep.http_method = e.http_method
                AND ep.route_template COLLATE Latin1_General_100_BIN2 = e.route_template COLLATE Latin1_General_100_BIN2) <> 3
        THROW 51986, 'Postdeployment category registry differs.', 1;

    IF (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code = N'category-api.registryDeploy') <> 1
        THROW 51987, 'Expected exactly one category deployment audit.', 1;
    SELECT @audit_id = id FROM dbo.authorization_audit
    WHERE action_code = N'category-api.registryDeploy' AND outcome = N'applied' AND actor_id IS NULL AND target_id IS NULL
        AND ISJSON(safe_delta) = 1 AND JSON_VALUE(safe_delta,'$.executionLogin') = N'sa'
        AND JSON_VALUE(safe_delta,'$.approval') = N'CATEGORY-API-001'
        AND JSON_VALUE(safe_delta,'$.manifestSha256') = N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5';
    IF @audit_id IS NULL THROW 51987, 'Category deployment audit binding differs.', 1;

    DECLARE @audit_delta nvarchar(max) = (SELECT safe_delta FROM dbo.authorization_audit WHERE id = @audit_id);
    IF (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.permissions')) <> 3
        OR (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.actions')) <> 3
        OR (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.rolePermissions')) <> 3
        OR (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.endpoints')) <> 3
        OR EXISTS (SELECT p.id,p.code FROM @expected e JOIN dbo.permissions p ON p.code=e.code
            EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.permissions') WITH(id int,code nvarchar(100)))
        OR EXISTS (SELECT a.id,a.code FROM @expected e JOIN dbo.trusted_actions a ON a.code=e.code
            EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.actions') WITH(id int,code nvarchar(100)))
        OR EXISTS (SELECT rp.id,rp.role_id,p.code FROM @expected e JOIN dbo.permissions p ON p.code=e.code
            JOIN dbo.role_permissions rp ON rp.permission_id=p.id AND rp.role_id=201
            EXCEPT SELECT id,roleId,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.rolePermissions') WITH(id int,roleId int,code nvarchar(100)))
        OR EXISTS (SELECT ep.id,ep.entry_key FROM @expected e JOIN dbo.action_endpoints ep ON ep.entry_key=e.entry_key
            EXCEPT SELECT id,entryKey COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.endpoints') WITH(id int,entryKey nvarchar(150)))
        THROW 51987, 'Deployment audit registry identifiers differ.', 1;

    IF EXISTS (SELECT 1 FROM @expected e
        WHERE NOT EXISTS (SELECT 1 FROM sys.database_permissions dp
            WHERE dp.grantee_principal_id = DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
                AND dp.major_id = OBJECT_ID(N'guarded.' + e.procedure_name) AND dp.class = 1
                AND dp.minor_id = 0 AND dp.permission_name = N'EXECUTE' AND dp.state = N'G'))
        THROW 51988, 'Expected individual guarded EXECUTE grants are missing.', 1;
END;

-- Definition equality uses the normalized stored representation established during CATEGORY-DEP-01.
-- SQL Server may retain an ALTER header. Canonicalize only that header for the successor comparison.
DECLARE @modules TABLE (procedure_name sysname PRIMARY KEY, expected_hash varchar(64));
INSERT @modules SELECT procedure_name, CASE WHEN @phase = N'PRE' THEN pre_hash ELSE post_hash END FROM @extension;
IF @phase = N'POST' INSERT @modules SELECT procedure_name, module_hash FROM @expected;
IF EXISTS (
    SELECT 1 FROM @modules m
    CROSS APPLY (SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+m.procedure_name)),NCHAR(13),N'')) AS definition) d
    CROSS APPLY (SELECT CASE WHEN @phase = N'POST' AND LEFT(d.definition,15) = N'ALTER PROCEDURE'
        THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END AS canonical_definition) n
    WHERE ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',n.canonical_definition),2),'') <> m.expected_hash)
    THROW 51989, 'Guarded module definition differs from the approved source.', 1;

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_guarded_receipt_procedure'
    AND parent_object_id = OBJECT_ID(N'dbo.guarded_operation_receipts') AND is_disabled = 0 AND is_not_trusted = 0
    AND CHARINDEX(N'(27)',definition) > 0 AND CHARINDEX(N'(26)',definition) > 0
    AND ((@phase = N'PRE' AND CHARINDEX(N'(28)',definition) = 0)
        OR (@phase = N'POST' AND CHARINDEX(N'(28)',definition) > 0 AND CHARINDEX(N'(29)',definition) > 0 AND CHARINDEX(N'(30)',definition) > 0)))
    THROW 51990, 'Trusted receipt procedure constraint differs.', 1;

-- Compare every dbo table with the verified restore. Binary projections avoid collation-insensitive
-- comparisons and neither business values nor credentials are returned to the owner output.
DECLARE @restore_prefix nvarchar(258) = QUOTENAME(@rehearsal) + N'.dbo.';
DECLARE @table_count int, @sql nvarchar(max);
SET @sql = N'SELECT @count = COUNT(*) FROM ' + QUOTENAME(@rehearsal) + N'.sys.tables t JOIN '
    + QUOTENAME(@rehearsal) + N'.sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N''dbo'';';
EXEC sys.sp_executesql @sql, N'@count int OUTPUT', @count = @table_count OUTPUT;
IF @table_count <> 43 OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo')) <> 43
    THROW 51991, 'Expected 43 dbo tables including Prisma history.', 1;

DECLARE @table sysname, @columns nvarchar(max), @predicate nvarchar(max), @different bit;
DECLARE @comparisons TABLE (table_name sysname PRIMARY KEY, matches bit NOT NULL);
DECLARE table_cursor CURSOR LOCAL FAST_FORWARD FOR SELECT name FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') ORDER BY name;
OPEN table_cursor;
FETCH NEXT FROM table_cursor INTO @table;
WHILE @@FETCH_STATUS = 0
BEGIN
    SELECT @columns = STRING_AGG(CONVERT(nvarchar(max), N'CONVERT(varbinary(max),' + QUOTENAME(name) + N')'),N',')
        WITHIN GROUP (ORDER BY column_id) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.' + QUOTENAME(@table));
    SET @predicate = CASE WHEN @phase = N'PRE' THEN N''
        WHEN @table IN (N'permissions',N'trusted_actions') THEN N' WHERE code NOT IN (N''catalog.categories.create'',N''catalog.categories.update'',N''catalog.categories.move'')'
        WHEN @table = N'role_permissions' THEN N' WHERE permission_id NOT IN (SELECT id FROM dbo.permissions WHERE code IN (N''catalog.categories.create'',N''catalog.categories.update'',N''catalog.categories.move''))'
        WHEN @table = N'action_endpoints' THEN N' WHERE entry_key NOT IN (N''category-api.create.post'',N''category-api.update.patch'',N''category-api.move.post'')'
        WHEN @table = N'authorization_audit' THEN N' WHERE id <> @audit_id' ELSE N'' END;
    DECLARE @primary_select nvarchar(max) = N'SELECT ' + @columns + N' FROM dbo.' + QUOTENAME(@table) + @predicate;
    DECLARE @restore_select nvarchar(max) = N'SELECT ' + @columns + N' FROM ' + @restore_prefix + QUOTENAME(@table);
    SET @sql = N'SELECT @different=CASE WHEN EXISTS (' + @primary_select + N' EXCEPT ' + @restore_select
        + N') OR EXISTS (' + @restore_select + N' EXCEPT ' + @primary_select + N') THEN 1 ELSE 0 END;';
    EXEC sys.sp_executesql @sql, N'@audit_id int, @different bit OUTPUT', @audit_id = @audit_id, @different = @different OUTPUT;
    INSERT @comparisons VALUES (@table, 1 - @different);
    FETCH NEXT FROM table_cursor INTO @table;
END;
CLOSE table_cursor;
DEALLOCATE table_cursor;

SELECT table_name, matches FROM @comparisons ORDER BY table_name;
IF EXISTS (SELECT 1 FROM @comparisons WHERE matches = 0)
    THROW 51992, 'Business or preexisting registry rows differ from verified recovery baseline.', 1;

-- Preserve every preexisting database grant. Only the three explicitly approved object grants may be added.
DECLARE @grant_filter nvarchar(max) = CASE WHEN @phase = N'PRE' THEN N'' ELSE N' WHERE NOT (
    class=1 AND minor_id=0 AND state=N''G'' AND permission_name=N''EXECUTE''
    AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedExecutor'')
    AND major_id IN (OBJECT_ID(N''guarded.CreateCategory''),OBJECT_ID(N''guarded.EditCategoryMetadata''),OBJECT_ID(N''guarded.MoveCategorySubtree'')))' END;
DECLARE @grant_columns nvarchar(200) = N'class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state';
SET @primary_select = N'SELECT ' + @grant_columns + N' FROM sys.database_permissions' + @grant_filter;
SET @restore_select = N'SELECT ' + @grant_columns + N' FROM ' + QUOTENAME(@rehearsal) + N'.sys.database_permissions';
SET @sql = N'SELECT @different=CASE WHEN EXISTS (' + @primary_select + N' EXCEPT ' + @restore_select
    + N') OR EXISTS (' + @restore_select + N' EXCEPT ' + @primary_select + N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql, N'@different bit OUTPUT', @different = @different OUTPUT;
IF @different = 1 THROW 51993, 'Database grants differ beyond the approved additions.', 1;

-- Preserve SQL module definitions beyond the five approved additions/alterations.
DECLARE @module_columns nvarchar(300) = N'm.object_id,CONVERT(varbinary(max),m.definition),m.uses_ansi_nulls,m.uses_quoted_identifier,m.is_schema_bound,m.execute_as_principal_id';
DECLARE @module_filter nvarchar(max) = CASE WHEN @phase = N'PRE' THEN N'' ELSE N' WHERE NOT (s.name=N''guarded'' AND o.name IN (
    N''CreateCategory'',N''EditCategoryMetadata'',N''MoveCategorySubtree'',N''RecordVerifiedRejection'',N''ReadOperationReceipt''))' END;
SET @primary_select = N'SELECT ' + @module_columns + N' FROM sys.sql_modules m JOIN sys.objects o ON o.object_id=m.object_id JOIN sys.schemas s ON s.schema_id=o.schema_id' + @module_filter;
SET @restore_select = N'SELECT ' + @module_columns + N' FROM ' + QUOTENAME(@rehearsal) + N'.sys.sql_modules m JOIN '
    + QUOTENAME(@rehearsal) + N'.sys.objects o ON o.object_id=m.object_id JOIN ' + QUOTENAME(@rehearsal) + N'.sys.schemas s ON s.schema_id=o.schema_id' + @module_filter;
SET @sql = N'SELECT @different=CASE WHEN EXISTS (' + @primary_select + N' EXCEPT ' + @restore_select
    + N') OR EXISTS (' + @restore_select + N' EXCEPT ' + @primary_select + N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql, N'@different bit OUTPUT', @different = @different OUTPUT;
IF @different = 1 THROW 51994, 'SQL modules differ beyond the approved changes.', 1;

IF @phase = N'POST'
    SELECT p.code, p.id AS permission_id, a.id AS action_id, rp.id AS role_permission_id, ep.id AS endpoint_id
    FROM @expected e JOIN dbo.permissions p ON p.code=e.code JOIN dbo.trusted_actions a ON a.code=e.code
        JOIN dbo.role_permissions rp ON rp.permission_id=p.id AND rp.role_id=201
        JOIN dbo.action_endpoints ep ON ep.entry_key=e.entry_key ORDER BY p.code;
SELECT @phase AS verification_phase, N'PASS' AS outcome, @audit_id AS deployment_audit_id,
    (SELECT COUNT(*) FROM @comparisons WHERE matches = 1) AS matching_tables;
