-- DB-SIMPLIFY-002 read-only owner verification for a separately approved primary-only Category correction.
-- Capture PRE output and compare with POST output before live synthetic operations.
-- All table and metadata digests are computed on ProductFlow_Dev; no business values are returned.
SET NOCOUNT ON;
SET IMPLICIT_TRANSACTIONS OFF;
DECLARE @starting_trancount int = @@TRANCOUNT;
DECLARE @starting_xact_state int = XACT_STATE();

-- SSMS inputs: PRE is the default. Change to POST only after a committed deployment.
-- In a fresh window, replace NULL with the actual verified backup_set_id.
-- When NULL, reuse the backup ID already recorded in the existing session context.
DECLARE @phase nvarchar(10) = N'PRE';
DECLARE @diagnostics_only bit = 0; -- Set to 1 to return only individual gate results.
DECLARE @backup_set_id int = NULL;
SET @backup_set_id = COALESCE(@backup_set_id, TRY_CONVERT(int, SESSION_CONTEXT(N'CATEGORY_API_001_verified_backup_set_id')));
DECLARE @approved_manifest nvarchar(64) = N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5';
DECLARE @supplied_manifest nvarchar(128) = TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'CATEGORY_API_001_approved_manifest'));

-- Materialize scalar and catalog values independently, then report every condition before stopping.
-- The approved owner transport policy permits local Shared Memory and certificate-validated encrypted TCP.
DECLARE @database_name sysname=DB_NAME(), @server_name nvarchar(128)=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName'));
DECLARE @major_version int=TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),
    @edition_id bigint=TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),
    @edition nvarchar(128)=CONVERT(nvarchar(128),SERVERPROPERTY('Edition'));
DECLARE @sysadmin int=IS_SRVROLEMEMBER(N'sysadmin'), @current_login sysname=SUSER_SNAME(), @original_login sysname=ORIGINAL_LOGIN();
DECLARE @transport_details nvarchar(max), @transport_pass bit=0;
SELECT @transport_details=STRING_AGG(CONVERT(nvarchar(max),CONCAT(net_transport COLLATE Latin1_General_100_BIN2,N' / encryption=',encrypt_option COLLATE Latin1_General_100_BIN2)) COLLATE Latin1_General_100_BIN2,N'; ' COLLATE Latin1_General_100_BIN2)
FROM sys.dm_exec_connections WHERE session_id=@@SPID;
IF EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
    AND (net_transport COLLATE Latin1_General_100_BIN2=N'Shared memory' COLLATE Latin1_General_100_BIN2
        OR (net_transport COLLATE Latin1_General_100_BIN2=N'TCP' COLLATE Latin1_General_100_BIN2
            AND encrypt_option COLLATE Latin1_General_100_BIN2=N'TRUE' COLLATE Latin1_General_100_BIN2)))
    SET @transport_pass=1;

DECLARE @compatibility int, @database_chaining bit, @trustworthy bit, @instance_chaining int;
SELECT @compatibility=compatibility_level,@database_chaining=is_db_chaining_on,@trustworthy=is_trustworthy_on
FROM sys.databases WHERE database_id=DB_ID();
SELECT @instance_chaining=TRY_CONVERT(int,value_in_use) FROM sys.configurations
WHERE name COLLATE Latin1_General_100_BIN2=N'cross db ownership chaining' COLLATE Latin1_General_100_BIN2;

-- The owner separately verifies the actual fresh backup file with RESTORE VERIFYONLY WITH CHECKSUM.
DECLARE @backup_database sysname,@backup_server nvarchar(128),@backup_type char(1),@copy_only bit,@checksums bit,
    @damaged bit,@backup_finished datetime,@backup_found bit=0;
SELECT @backup_found=1,@backup_database=b.database_name,@backup_server=b.server_name,@backup_type=b.type,
    @copy_only=b.is_copy_only,@checksums=b.has_backup_checksums,@damaged=b.is_damaged,@backup_finished=b.backup_finish_date
FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_set_id;

DECLARE @gates TABLE (sequence int PRIMARY KEY,error_number int,condition_name nvarchar(100) COLLATE Latin1_General_100_BIN2,
    expected_value nvarchar(300) COLLATE Latin1_General_100_BIN2,actual_value nvarchar(max) COLLATE Latin1_General_100_BIN2 NULL,passed bit NOT NULL);
INSERT @gates VALUES
    (1,51980,N'Transaction count',N'0',CONVERT(nvarchar(30),@starting_trancount),CASE WHEN @starting_trancount=0 THEN 1 ELSE 0 END),
    (2,51980,N'Transaction state',N'0',CONVERT(nvarchar(30),@starting_xact_state),CASE WHEN @starting_xact_state=0 THEN 1 ELSE 0 END),
    (3,51981,N'Verification phase',N'PRE',@phase,CASE WHEN @phase COLLATE Latin1_General_100_BIN2 IN(N'PRE' COLLATE Latin1_General_100_BIN2,N'POST' COLLATE Latin1_General_100_BIN2) THEN 1 ELSE 0 END),
    (4,51982,N'Target database',N'ProductFlow_Dev',@database_name,CASE WHEN @database_name COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END),
    (5,51982,N'Server instance',N'c23018\MYSQL',@server_name,CASE WHEN @server_name COLLATE Latin1_General_100_CI_AS_SC=N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC THEN 1 ELSE 0 END),
    (6,51982,N'SQL Server major version',N'16',CONVERT(nvarchar(30),@major_version),CASE WHEN @major_version=16 THEN 1 ELSE 0 END),
    (7,51982,N'Approved edition ID',N'-2117995310, 1804890536 or 1872460670',CONCAT(@edition_id,N' / ',@edition),CASE WHEN @edition_id IN(-2117995310,1804890536,1872460670) THEN 1 ELSE 0 END),
    (8,51982,N'Sysadmin role membership',N'1',CONVERT(nvarchar(30),@sysadmin),CASE WHEN @sysadmin=1 THEN 1 ELSE 0 END),
    (9,51982,N'Direct owner identity',N'Current login equals original login',CONCAT(@current_login,N' / ',@original_login),CASE WHEN @current_login COLLATE Latin1_General_100_BIN2=@original_login COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END),
    (10,51982,N'Approved owner login',N'sa',@original_login,CASE WHEN @original_login COLLATE Latin1_General_100_BIN2=N'sa' COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END),
    (11,51982,N'Approved owner transport and encryption',N'Local Shared memory (encryption optional), or TCP / encryption=TRUE',@transport_details,@transport_pass),
    (12,51982,N'Database compatibility level',N'160',CONVERT(nvarchar(30),@compatibility),CASE WHEN @compatibility=160 THEN 1 ELSE 0 END),
    (13,51982,N'Database ownership chaining',N'0',CONVERT(nvarchar(30),@database_chaining),CASE WHEN @database_chaining=0 THEN 1 ELSE 0 END),
    (14,51982,N'Database trustworthy setting',N'0',CONVERT(nvarchar(30),@trustworthy),CASE WHEN @trustworthy=0 THEN 1 ELSE 0 END),
    (15,51982,N'Instance cross-database ownership chaining',N'0',CONVERT(nvarchar(30),@instance_chaining),CASE WHEN @instance_chaining=0 THEN 1 ELSE 0 END),
    (16,51982,N'Approved manifest context',CONCAT(N'Unspecified or ',@approved_manifest),
        CASE WHEN SESSION_CONTEXT(N'CATEGORY_API_001_approved_manifest') IS NULL THEN N'Unspecified; embedded approved hash used' ELSE @supplied_manifest END,
        CASE WHEN SESSION_CONTEXT(N'CATEGORY_API_001_approved_manifest') IS NULL OR @supplied_manifest COLLATE Latin1_General_100_BIN2=@approved_manifest COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END),
    (17,51983,N'Declared verified backup-set ID exists',N'Existing backup_set_id after owner VERIFYONLY',CONCAT(N'ID=',COALESCE(CONVERT(nvarchar(30),@backup_set_id),N'NULL'),N'; found=',@backup_found),@backup_found),
    (18,51983,N'Backup database',N'ProductFlow_Dev',@backup_database,CASE WHEN @backup_database COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END),
    (19,51983,N'Backup server',N'c23018\MYSQL',@backup_server,CASE WHEN @backup_server COLLATE Latin1_General_100_CI_AS_SC=N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC THEN 1 ELSE 0 END),
    (20,51983,N'Full backup type',N'D',@backup_type,CASE WHEN @backup_type COLLATE Latin1_General_100_BIN2='D' COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END),
    (21,51983,N'Copy-only backup',N'1',CONVERT(nvarchar(30),@copy_only),CASE WHEN @copy_only=1 THEN 1 ELSE 0 END),
    (22,51983,N'Backup checksums present',N'1',CONVERT(nvarchar(30),@checksums),CASE WHEN @checksums=1 THEN 1 ELSE 0 END),
    (23,51983,N'Backup marked damaged',N'0',CONVERT(nvarchar(30),@damaged),CASE WHEN @damaged=0 THEN 1 ELSE 0 END),
    (24,51983,N'Backup finish time',N'Completed (non-NULL)',CONVERT(nvarchar(30),@backup_finished,126),CASE WHEN @backup_finished IS NOT NULL THEN 1 ELSE 0 END);

SELECT condition_name,expected_value,COALESCE(actual_value,N'<NULL>') AS actual_value,
    CASE WHEN passed=1 THEN N'PASS' ELSE N'FAIL' END AS result,error_number
FROM @gates ORDER BY sequence;
IF @diagnostics_only=1 RETURN;
DECLARE @failed_gate int=(SELECT TOP(1) error_number FROM @gates WHERE passed=0 ORDER BY sequence);
IF @failed_gate=51980 THROW 51980,'Owner verification requires zero open transactions; see gate results.',1;
IF @failed_gate=51981 THROW 51981,'Set verification phase to PRE or POST; see gate results.',1;
IF @failed_gate=51982 THROW 51982,'Owner verification gate failed; see individual gate results.',1;
IF @failed_gate=51983 THROW 51983,'Verified primary backup-file gate failed; see individual gate results.',1;

-- All expected text uses the same binary collation; all cross-source comparisons below
-- explicitly normalize both operands even if the current physical column is already BIN2.
DECLARE @expected TABLE (
    code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    permission_type_id int, label nvarchar(100) COLLATE Latin1_General_100_BIN2,
    entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2,
    http_method nvarchar(8) COLLATE Latin1_General_100_BIN2,
    route_template nvarchar(300) COLLATE Latin1_General_100_BIN2,
    procedure_name nvarchar(128) COLLATE Latin1_General_100_BIN2,
    module_hash varchar(64) COLLATE Latin1_General_100_BIN2
);
INSERT @expected VALUES
    (N'catalog.categories.create',2,N'Create category',N'category-api.create.post',N'POST',N'/api/v1/staff/catalog/management/categories',N'CreateCategory','3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53'),
    (N'catalog.categories.update',3,N'Edit category metadata',N'category-api.update.patch',N'PATCH',N'/api/v1/staff/catalog/management/categories/[id]',N'EditCategoryMetadata','6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455'),
    (N'catalog.categories.move',3,N'Move category subtree',N'category-api.move.post',N'POST',N'/api/v1/staff/catalog/management/categories/[id]/move',N'MoveCategorySubtree','53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED');

DECLARE @extension TABLE (procedure_name nvarchar(128) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    pre_hash varchar(64) COLLATE Latin1_General_100_BIN2, post_hash varchar(64) COLLATE Latin1_General_100_BIN2);
INSERT @extension VALUES
    (N'RecordVerifiedRejection','8ED0252E273454F252F4A960053B1C54DFD69F859C96A1522EDA9DB74E05CB75','A5C9BF34307547549311E4C4B7FCE147D3E0968990BD577D39D1B2644D42F91C'),
    (N'ReadOperationReceipt','313ABFCB1E620FEEC1B1B42E81BD191EB973931CFED7423276B86AD37D6512A1','D4308B0F52666079C1412310B3C253AC44A3599895D6D6B09662CF4D954D9099');

IF (SELECT COUNT(*) FROM dbo._prisma_migrations) <> 3 OR EXISTS (
    SELECT migration_name COLLATE Latin1_General_100_BIN2, checksum COLLATE Latin1_General_100_BIN2 FROM (VALUES
        (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
        (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
        (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')) expected(migration_name,checksum)
    EXCEPT SELECT migration_name COLLATE Latin1_General_100_BIN2, checksum COLLATE Latin1_General_100_BIN2
    FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)
    OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name COLLATE Latin1_General_100_BIN2 <> N'_prisma_migrations' COLLATE Latin1_General_100_BIN2) <> 42
    OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo')) <> 72
    OR (SELECT COUNT(*) FROM dbo.menus) <> 14
    OR (SELECT COUNT(*) FROM dbo.role_menus WHERE revoked_at IS NULL) <> 26
    OR (SELECT COUNT(*) FROM dbo.user_roles WHERE role_id = 208 AND revoked_at IS NULL) <> 2
    OR EXISTS (SELECT 1 FROM dbo.role_permissions WHERE role_id = 208)
    OR NOT EXISTS (SELECT 1 FROM dbo.roles WHERE id = 201 AND code COLLATE Latin1_General_100_BIN2 = N'Admin' COLLATE Latin1_General_100_BIN2 AND account_type_id = 101 AND active = 1)
    OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id = 101 AND code COLLATE Latin1_General_100_BIN2 = N'STAFF' COLLATE Latin1_General_100_BIN2 AND is_system = 1 AND active = 1)
    OR NOT EXISTS (SELECT 1 FROM dbo.permission_types WHERE id = 2 AND code COLLATE Latin1_General_100_BIN2 = N'CREATE' COLLATE Latin1_General_100_BIN2 AND is_active = 1)
    OR NOT EXISTS (SELECT 1 FROM dbo.permission_types WHERE id = 3 AND code COLLATE Latin1_General_100_BIN2 = N'UPDATE' COLLATE Latin1_General_100_BIN2 AND is_active = 1)
    OR (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2=p.code COLLATE Latin1_General_100_BIN2 AND a.permission_id=p.id
        JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.active=1 AND a.active=1 AND a.account_type_id=101
        AND p.permission_type_id=1 AND rp.revoked_at IS NULL AND (rp.role_id=201 AND p.code COLLATE Latin1_General_100_BIN2 IN (N'catalog.management.read' COLLATE Latin1_General_100_BIN2,N'catalog.prices.list.read' COLLATE Latin1_General_100_BIN2,N'catalog.prices.customer.read' COLLATE Latin1_General_100_BIN2)
        OR rp.role_id=204 AND p.code COLLATE Latin1_General_100_BIN2 IN (N'catalog.prices.list.read' COLLATE Latin1_General_100_BIN2,N'catalog.prices.customer.read' COLLATE Latin1_General_100_BIN2))) <> 5
    OR NOT EXISTS (SELECT 1 FROM dbo.authorization_audit WHERE id = 99 AND action_code COLLATE Latin1_General_100_BIN2 = N'cat-read.registryDeploy' COLLATE Latin1_General_100_BIN2 AND outcome COLLATE Latin1_General_100_BIN2 = N'applied' COLLATE Latin1_General_100_BIN2)
    OR NOT EXISTS (SELECT 1 FROM sys.triggers WHERE parent_id = OBJECT_ID(N'dbo.role_menus') AND name COLLATE Latin1_General_100_BIN2 = N'TR_role_menus_protected_navigation' COLLATE Latin1_General_100_BIN2 AND is_disabled = 0)
    OR COL_LENGTH(N'dbo.product_categories',N'title_fa') IS NOT NULL OR COL_LENGTH(N'dbo.product_categories',N'title_en') IS NOT NULL
    THROW 51984, 'Migration, navigation, schema or prior catalog baseline differs.', 1;

DECLARE @audit_id int = NULL;
IF @phase COLLATE Latin1_General_100_BIN2 = N'PRE' COLLATE Latin1_General_100_BIN2
BEGIN
    IF (SELECT COUNT(*) FROM dbo.permissions) <> 43 OR (SELECT COUNT(*) FROM dbo.trusted_actions) <> 54
        OR (SELECT COUNT(*) FROM dbo.role_permissions) <> 67 OR (SELECT COUNT(*) FROM dbo.action_endpoints) <> 20
        OR EXISTS (SELECT 1 FROM dbo.permissions WHERE code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2)
        OR EXISTS (SELECT 1 FROM dbo.trusted_actions WHERE code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2)
        OR EXISTS (SELECT 1 FROM dbo.action_endpoints WHERE entry_key COLLATE Latin1_General_100_BIN2 LIKE N'category-api.%' COLLATE Latin1_General_100_BIN2)
        OR EXISTS (SELECT 1 FROM dbo.authorization_audit WHERE action_code COLLATE Latin1_General_100_BIN2 = N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2)
        OR EXISTS (SELECT 1 FROM @expected WHERE OBJECT_ID(N'guarded.' + procedure_name, N'P') IS NOT NULL)
        THROW 51985, 'Predeployment registry differs.', 1;
END
ELSE
BEGIN
    IF (SELECT COUNT(*) FROM dbo.permissions) <> 46 OR (SELECT COUNT(*) FROM dbo.trusted_actions) <> 57
        OR (SELECT COUNT(*) FROM dbo.role_permissions) <> 70 OR (SELECT COUNT(*) FROM dbo.action_endpoints) <> 23
        OR (SELECT COUNT(*) FROM @expected e JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2 = e.code COLLATE Latin1_General_100_BIN2
            JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2 = e.code COLLATE Latin1_General_100_BIN2 AND a.permission_id = p.id
            JOIN dbo.role_permissions rp ON rp.permission_id = p.id
            JOIN dbo.action_endpoints ep ON ep.action_id = a.id AND ep.entry_key COLLATE Latin1_General_100_BIN2 = e.entry_key COLLATE Latin1_General_100_BIN2
            WHERE p.permission_type_id = e.permission_type_id AND p.active = 1
                AND p.label COLLATE Latin1_General_100_BIN2 = e.label COLLATE Latin1_General_100_BIN2
                AND p.description COLLATE Latin1_General_100_BIN2 = e.label COLLATE Latin1_General_100_BIN2
                AND a.active = 1 AND a.account_type_id = 101 AND a.registry_version COLLATE Latin1_General_100_BIN2 = N'CATEGORY-API-001' COLLATE Latin1_General_100_BIN2
                AND rp.role_id = 201 AND rp.revoked_at IS NULL AND rp.granted_by IS NULL
                AND ep.kind COLLATE Latin1_General_100_BIN2 = N'REST' COLLATE Latin1_General_100_BIN2
                AND ep.http_method COLLATE Latin1_General_100_BIN2 = e.http_method COLLATE Latin1_General_100_BIN2
                AND ep.route_template COLLATE Latin1_General_100_BIN2 = e.route_template COLLATE Latin1_General_100_BIN2) <> 3
        THROW 51986, 'Postdeployment category registry differs.', 1;

    IF (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code COLLATE Latin1_General_100_BIN2 = N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2) <> 1
        THROW 51987, 'Expected exactly one category deployment audit.', 1;
    SELECT @audit_id = id FROM dbo.authorization_audit
    WHERE action_code COLLATE Latin1_General_100_BIN2 = N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2
        AND outcome COLLATE Latin1_General_100_BIN2 = N'applied' COLLATE Latin1_General_100_BIN2 AND actor_id IS NULL AND target_id IS NULL
        AND ISJSON(safe_delta) = 1 AND JSON_VALUE(safe_delta,'$.executionLogin') COLLATE Latin1_General_100_BIN2 = N'sa' COLLATE Latin1_General_100_BIN2
        AND JSON_VALUE(safe_delta,'$.approval') COLLATE Latin1_General_100_BIN2 = N'CATEGORY-API-001' COLLATE Latin1_General_100_BIN2
        AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2 = @approved_manifest COLLATE Latin1_General_100_BIN2;
    IF @audit_id IS NULL THROW 51987, 'Category deployment audit binding differs.', 1;

    DECLARE @audit_delta nvarchar(max) = (SELECT safe_delta FROM dbo.authorization_audit WHERE id = @audit_id);
    IF (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.permissions')) <> 3
        OR (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.actions')) <> 3
        OR (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.rolePermissions')) <> 3
        OR (SELECT COUNT(*) FROM OPENJSON(@audit_delta,'$.endpoints')) <> 3
        OR EXISTS (SELECT p.id,p.code COLLATE Latin1_General_100_BIN2 FROM @expected e JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
            EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.permissions') WITH(id int,code nvarchar(100)))
        OR EXISTS (SELECT a.id,a.code COLLATE Latin1_General_100_BIN2 FROM @expected e JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
            EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.actions') WITH(id int,code nvarchar(100)))
        OR EXISTS (SELECT rp.id,rp.role_id,p.code COLLATE Latin1_General_100_BIN2 FROM @expected e JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
            JOIN dbo.role_permissions rp ON rp.permission_id=p.id AND rp.role_id=201
            EXCEPT SELECT id,roleId,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.rolePermissions') WITH(id int,roleId int,code nvarchar(100)))
        OR EXISTS (SELECT ep.id,ep.entry_key COLLATE Latin1_General_100_BIN2 FROM @expected e JOIN dbo.action_endpoints ep ON ep.entry_key COLLATE Latin1_General_100_BIN2=e.entry_key COLLATE Latin1_General_100_BIN2
            EXCEPT SELECT id,entryKey COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@audit_delta,'$.endpoints') WITH(id int,entryKey nvarchar(150)))
        THROW 51987, 'Deployment audit registry identifiers differ.', 1;

    IF EXISTS (SELECT 1 FROM @expected e
        WHERE NOT EXISTS (SELECT 1 FROM sys.database_permissions dp
            WHERE dp.grantee_principal_id = DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
                AND dp.major_id = OBJECT_ID(N'guarded.' + e.procedure_name) AND dp.class = 1
                AND dp.minor_id = 0 AND dp.permission_name COLLATE Latin1_General_100_BIN2 = N'EXECUTE' COLLATE Latin1_General_100_BIN2
                AND dp.state COLLATE Latin1_General_100_BIN2 = N'G' COLLATE Latin1_General_100_BIN2))
        THROW 51988, 'Expected individual guarded EXECUTE grants are missing.', 1;
END;

-- Definition equality uses the normalized stored representation established during CATEGORY-DEP-01.
-- SQL Server may retain an ALTER header. Canonicalize only that header for the successor comparison.
DECLARE @modules TABLE (procedure_name nvarchar(128) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    expected_hash varchar(64) COLLATE Latin1_General_100_BIN2);
INSERT @modules SELECT procedure_name, CASE WHEN @phase COLLATE Latin1_General_100_BIN2 = N'PRE' COLLATE Latin1_General_100_BIN2 THEN pre_hash ELSE post_hash END FROM @extension;
IF @phase COLLATE Latin1_General_100_BIN2 = N'POST' COLLATE Latin1_General_100_BIN2 INSERT @modules SELECT procedure_name, module_hash FROM @expected;
IF EXISTS (
    SELECT 1 FROM @modules m
    CROSS APPLY (SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+m.procedure_name)),NCHAR(13),N'')) AS definition) d
    CROSS APPLY (SELECT CASE WHEN @phase COLLATE Latin1_General_100_BIN2 = N'POST' COLLATE Latin1_General_100_BIN2 AND LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2 = N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2
        THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END AS canonical_definition) n
    WHERE ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',n.canonical_definition),2),'') COLLATE Latin1_General_100_BIN2 <> m.expected_hash COLLATE Latin1_General_100_BIN2)
    THROW 51989, 'Guarded module definition differs from the approved source.', 1;

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name COLLATE Latin1_General_100_BIN2 = N'CK_guarded_receipt_procedure' COLLATE Latin1_General_100_BIN2
    AND parent_object_id = OBJECT_ID(N'dbo.guarded_operation_receipts') AND is_disabled = 0 AND is_not_trusted = 0
    AND CHARINDEX(N'(27)' COLLATE Latin1_General_100_BIN2,definition COLLATE Latin1_General_100_BIN2) > 0 AND CHARINDEX(N'(26)' COLLATE Latin1_General_100_BIN2,definition COLLATE Latin1_General_100_BIN2) > 0
    AND ((@phase COLLATE Latin1_General_100_BIN2 = N'PRE' COLLATE Latin1_General_100_BIN2 AND CHARINDEX(N'(28)' COLLATE Latin1_General_100_BIN2,definition COLLATE Latin1_General_100_BIN2) = 0)
        OR (@phase COLLATE Latin1_General_100_BIN2 = N'POST' COLLATE Latin1_General_100_BIN2
        AND CHARINDEX(N'(28)' COLLATE Latin1_General_100_BIN2,definition COLLATE Latin1_General_100_BIN2) > 0
        AND CHARINDEX(N'(29)' COLLATE Latin1_General_100_BIN2,definition COLLATE Latin1_General_100_BIN2) > 0
        AND CHARINDEX(N'(30)' COLLATE Latin1_General_100_BIN2,definition COLLATE Latin1_General_100_BIN2) > 0)))
    THROW 51990, 'Trusted receipt procedure constraint differs.', 1;

-- The owner compares the PRE/POST digests and row counts. Every table is projected in
-- primary-key order with binary values serialized inside SQL Server. Only SHA-256 and counts leave SQL.
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo'))<>43
    THROW 51991,'Expected 43 dbo tables including Prisma history.',1;
DECLARE @table sysname,@columns nvarchar(max),@order nvarchar(max),@predicate nvarchar(max),@sql nvarchar(max),@rows bigint,@digest varchar(64);
DECLARE @snapshots TABLE (table_name nvarchar(128) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    row_count bigint,sha256 varchar(64) COLLATE Latin1_General_100_BIN2);
DECLARE table_cursor CURSOR LOCAL FAST_FORWARD FOR SELECT name FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') ORDER BY name;
OPEN table_cursor;
FETCH NEXT FROM table_cursor INTO @table;
WHILE @@FETCH_STATUS=0
BEGIN
    SELECT @columns=STRING_AGG(CONVERT(nvarchar(max),N'CONVERT(varbinary(max),'+QUOTENAME(name) COLLATE Latin1_General_100_BIN2+N') AS '+QUOTENAME(N'c'+CONVERT(nvarchar(10),column_id))) COLLATE Latin1_General_100_BIN2,N',' COLLATE Latin1_General_100_BIN2)
        WITHIN GROUP (ORDER BY column_id) FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.'+QUOTENAME(@table));
    SELECT @order=STRING_AGG(CONVERT(nvarchar(max),QUOTENAME(c.name)) COLLATE Latin1_General_100_BIN2,N',' COLLATE Latin1_General_100_BIN2) WITHIN GROUP (ORDER BY ic.key_ordinal)
    FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id
    JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
    WHERE i.object_id=OBJECT_ID(N'dbo.'+QUOTENAME(@table)) AND i.is_primary_key=1 AND ic.key_ordinal>0;
    IF @order IS NULL THROW 51992,'Expected primary key for stable baseline comparison.',1;
    SET @predicate=CASE WHEN @phase COLLATE Latin1_General_100_BIN2=N'PRE' COLLATE Latin1_General_100_BIN2 THEN N''
        WHEN @table COLLATE Latin1_General_100_BIN2 IN(N'permissions' COLLATE Latin1_General_100_BIN2,N'trusted_actions' COLLATE Latin1_General_100_BIN2) THEN N' WHERE code COLLATE Latin1_General_100_BIN2 NOT IN (N''catalog.categories.create'' COLLATE Latin1_General_100_BIN2,N''catalog.categories.update'' COLLATE Latin1_General_100_BIN2,N''catalog.categories.move'' COLLATE Latin1_General_100_BIN2)'
        WHEN @table COLLATE Latin1_General_100_BIN2=N'role_permissions' COLLATE Latin1_General_100_BIN2 THEN N' WHERE permission_id NOT IN (SELECT id FROM dbo.permissions WHERE code COLLATE Latin1_General_100_BIN2 IN (N''catalog.categories.create'' COLLATE Latin1_General_100_BIN2,N''catalog.categories.update'' COLLATE Latin1_General_100_BIN2,N''catalog.categories.move'' COLLATE Latin1_General_100_BIN2))'
        WHEN @table COLLATE Latin1_General_100_BIN2=N'action_endpoints' COLLATE Latin1_General_100_BIN2 THEN N' WHERE entry_key COLLATE Latin1_General_100_BIN2 NOT IN (N''category-api.create.post'' COLLATE Latin1_General_100_BIN2,N''category-api.update.patch'' COLLATE Latin1_General_100_BIN2,N''category-api.move.post'' COLLATE Latin1_General_100_BIN2)'
        WHEN @table COLLATE Latin1_General_100_BIN2=N'authorization_audit' COLLATE Latin1_General_100_BIN2 THEN N' WHERE id<>@audit_id' ELSE N'' END;
    SET @sql=N'SELECT @rows=COUNT_BIG(*) FROM dbo.'+QUOTENAME(@table)+@predicate
        +N'; SELECT @digest=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',(SELECT '+@columns+N' FROM dbo.'+QUOTENAME(@table)+@predicate+N' ORDER BY '+@order+N' FOR JSON PATH, INCLUDE_NULL_VALUES)),2);';
    EXEC sys.sp_executesql @sql,N'@audit_id int,@rows bigint OUTPUT,@digest varchar(64) OUTPUT',@audit_id=@audit_id,@rows=@rows OUTPUT,@digest=@digest OUTPUT;
    INSERT @snapshots VALUES(@table,@rows,@digest);
    FETCH NEXT FROM table_cursor INTO @table;
END;
CLOSE table_cursor;
DEALLOCATE table_cursor;
SELECT table_name,row_count,sha256 FROM @snapshots ORDER BY table_name;

-- Compare the two emitted metadata digests across PRE/POST. Exclude only the approved delta.
SELECT N'preexisting_database_grants' AS evidence,CONVERT(varchar(64),HASHBYTES('SHA2_256',(
    SELECT class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state FROM sys.database_permissions
    WHERE @phase COLLATE Latin1_General_100_BIN2=N'PRE' COLLATE Latin1_General_100_BIN2 OR NOT (class=1 AND minor_id=0
        AND state COLLATE Latin1_General_100_BIN2=N'G' COLLATE Latin1_General_100_BIN2
        AND permission_name COLLATE Latin1_General_100_BIN2=N'EXECUTE' COLLATE Latin1_General_100_BIN2
        AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
        AND major_id IN(OBJECT_ID(N'guarded.CreateCategory'),OBJECT_ID(N'guarded.EditCategoryMetadata'),OBJECT_ID(N'guarded.MoveCategorySubtree')))
    ORDER BY class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state FOR JSON PATH,INCLUDE_NULL_VALUES)),2) AS sha256;
SELECT N'unchanged_sql_modules' AS evidence,CONVERT(varchar(64),HASHBYTES('SHA2_256',(
    SELECT m.object_id,m.definition,m.uses_ansi_nulls,m.uses_quoted_identifier,m.is_schema_bound,m.execute_as_principal_id
    FROM sys.sql_modules m JOIN sys.objects o ON o.object_id=m.object_id JOIN sys.schemas sc ON sc.schema_id=o.schema_id
    WHERE NOT (sc.name COLLATE Latin1_General_100_BIN2=N'guarded' COLLATE Latin1_General_100_BIN2 AND (o.name COLLATE Latin1_General_100_BIN2 IN(N'RecordVerifiedRejection' COLLATE Latin1_General_100_BIN2,N'ReadOperationReceipt' COLLATE Latin1_General_100_BIN2)
        OR (@phase COLLATE Latin1_General_100_BIN2=N'POST' COLLATE Latin1_General_100_BIN2 AND o.name COLLATE Latin1_General_100_BIN2 IN(N'CreateCategory' COLLATE Latin1_General_100_BIN2,N'EditCategoryMetadata' COLLATE Latin1_General_100_BIN2,N'MoveCategorySubtree' COLLATE Latin1_General_100_BIN2))))
    ORDER BY m.object_id FOR JSON PATH,INCLUDE_NULL_VALUES)),2) AS sha256;
SELECT N'unchanged_table_columns' AS evidence,CONVERT(varchar(64),HASHBYTES('SHA2_256',(
    SELECT c.object_id,c.column_id,c.name,c.system_type_id,c.user_type_id,c.max_length,c.precision,c.scale,c.is_nullable,c.is_identity,c.is_computed,c.collation_name
    FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id WHERE t.schema_id=SCHEMA_ID(N'dbo')
    ORDER BY c.object_id,c.column_id FOR JSON PATH,INCLUDE_NULL_VALUES)),2) AS sha256;
SELECT N'unchanged_foreign_keys' AS evidence,CONVERT(varchar(64),HASHBYTES('SHA2_256',(
    SELECT f.object_id,f.parent_object_id,f.referenced_object_id,f.is_disabled,f.is_not_trusted,f.delete_referential_action,f.update_referential_action,
        c.constraint_column_id,c.parent_column_id,c.referenced_column_id
    FROM sys.foreign_keys f JOIN sys.foreign_key_columns c ON c.constraint_object_id=f.object_id
    ORDER BY f.object_id,c.constraint_column_id FOR JSON PATH,INCLUDE_NULL_VALUES)),2) AS sha256;
SELECT N'unchanged_check_constraints' AS evidence,CONVERT(varchar(64),HASHBYTES('SHA2_256',(
    SELECT object_id,parent_object_id,name,definition,is_disabled,is_not_trusted FROM sys.check_constraints
    WHERE name COLLATE Latin1_General_100_BIN2<>N'CK_guarded_receipt_procedure' COLLATE Latin1_General_100_BIN2 ORDER BY object_id FOR JSON PATH,INCLUDE_NULL_VALUES)),2) AS sha256;

IF @phase COLLATE Latin1_General_100_BIN2 = N'POST' COLLATE Latin1_General_100_BIN2
    SELECT p.code, p.id AS permission_id, a.id AS action_id, rp.id AS role_permission_id, ep.id AS endpoint_id
    FROM @expected e JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2 JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
        JOIN dbo.role_permissions rp ON rp.permission_id=p.id AND rp.role_id=201
        JOIN dbo.action_endpoints ep ON ep.entry_key COLLATE Latin1_General_100_BIN2=e.entry_key COLLATE Latin1_General_100_BIN2 ORDER BY p.code;
SELECT @phase AS verification_phase, N'INVENTORY_CHECKS_PASSED_COMPARE_PRE_POST_DIGESTS' AS outcome, @audit_id AS deployment_audit_id,
    (SELECT COUNT(*) FROM @snapshots) AS snapshot_tables, @backup_set_id AS backup_set_id;
