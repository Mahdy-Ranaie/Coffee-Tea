-- CATEGORY-API-001 primary-only SSMS successor candidate. Separate exact execution approval required.
-- Conditional clean-baseline recovery path under DB-SIMPLIFY-002. Run as one ordinary T-SQL batch.

SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET IMPLICIT_TRANSACTIONS OFF;

DECLARE @manifest nvarchar(max) = N'{"approval":"CATEGORY-API-001","decisions":["CATEGORY-API-D01","CATEGORY-API-D02","CATEGORY-API-D03","CATEGORY-API-D04","CATEGORY-API-D05"],"mode":"EXECUTION_APPROVAL_PENDING","target":{"instance":"c23018\\MYSQL","database":"ProductFlow_Dev","compatibilityLevel":160},"baseline":{"catalogReadAuditId":99,"permissions":43,"actions":54,"rolePermissions":67,"endpoints":20,"tables":42,"foreignKeys":72},"referenceIds":{"staff":101,"admin":201,"protectedNavigationRole":208,"createType":2,"updateType":3},"operations":[{"code":"catalog.categories.create","permissionTypeId":2,"label":"Create category","entryKey":"category-api.create.post","method":"POST","route":"/api/v1/staff/catalog/management/categories","procedureId":28,"procedure":"guarded.CreateCategory"},{"code":"catalog.categories.update","permissionTypeId":3,"label":"Edit category metadata","entryKey":"category-api.update.patch","method":"PATCH","route":"/api/v1/staff/catalog/management/categories/[id]","procedureId":29,"procedure":"guarded.EditCategoryMetadata"},{"code":"catalog.categories.move","permissionTypeId":3,"label":"Move category subtree","entryKey":"category-api.move.post","method":"POST","route":"/api/v1/staff/catalog/management/categories/[id]/move","procedureId":30,"procedure":"guarded.MoveCategorySubtree"}],"executeRole":"ProductFlow_GuardedExecutor","receiptConstraint":"CK_guarded_receipt_procedure","extendedProcedures":["guarded.RecordVerifiedRejection","guarded.ReadOperationReceipt"],"auditAction":"category-api.registryDeploy","titleMode":"LEGACY_ONLY","prerequisites":{"CAT-READ-DEP-01.registry-owner-gate-fix.sql":"f317384ae00bdcdc1f3322e68f7e8effda7bf725d09f1d09423c7b12549cbb2b","0027_account_lifecycle_primary_batch_fix.sql":"768db459b063f336fc56b8f40acba42c38b06b6c4ea0a66a68b384daa3737a14","0028_own_password_change_primary.sql":"385b9afb83ecff94a72942d77e617eb19b12fe02fb0c64d4974bf0924b7cf2f2"}}';
DECLARE @manifestHash nvarchar(64) = N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5';
DECLARE @backup_set_id int = TRY_CONVERT(int, SESSION_CONTEXT(N'CATEGORY_API_001_verified_backup_set_id'));

DECLARE @starting_count int = @@TRANCOUNT;
DECLARE @starting_state int = XACT_STATE();
IF @starting_count <> 0 OR @starting_state <> 0
    THROW 51960, 'CATEGORY-API-001 owner session has an open transaction.', 1;

IF ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC
        <> JSON_VALUE(@manifest, '$.target.instance') COLLATE Latin1_General_100_CI_AS_SC
    OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> JSON_VALUE(@manifest, '$.target.database') COLLATE Latin1_General_100_BIN2
    OR COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
    OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2 <> ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'CATEGORY_API_001_approved_manifest')), N'')
        COLLATE Latin1_General_100_BIN2 <> @manifestHash COLLATE Latin1_General_100_BIN2
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
        AND (net_transport = N'Shared memory' OR (net_transport = N'TCP' AND encrypt_option = N'TRUE')))
    OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID()
        AND compatibility_level = 160 AND is_db_chaining_on = 0 AND is_trustworthy_on = 0)
    OR EXISTS (SELECT 1 FROM sys.configurations WHERE name = N'cross db ownership chaining' AND value_in_use <> 0)
    THROW 51960, 'CATEGORY-API-001 owner, target, transport or approval gate failed.', 1;

-- Owner records VERIFYONLY WITH CHECKSUM for the fresh backup file before setting this context.
IF @backup_set_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM msdb.dbo.backupset b
    WHERE b.backup_set_id = @backup_set_id AND b.[type] = 'D'
      AND b.database_name COLLATE Latin1_General_100_BIN2 = DB_NAME() COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC = CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
      AND b.is_copy_only = 1 AND b.has_backup_checksums = 1 AND b.is_damaged = 0 AND b.backup_finish_date IS NOT NULL
      AND b.backup_set_id = (SELECT TOP (1) backup_set_id FROM msdb.dbo.backupset
          WHERE database_name COLLATE Latin1_General_100_BIN2 = DB_NAME() COLLATE Latin1_General_100_BIN2 AND [type] = 'D'
          ORDER BY backup_finish_date DESC, backup_set_id DESC))
    THROW 51961, 'CATEGORY-API-001 verified primary backup-file gate failed.', 1;

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @opened_count int = @@TRANCOUNT;
DECLARE @opened_state int = XACT_STATE();
IF @opened_count <> 1 OR @opened_state <> 1 THROW 51968,'Category deployment transaction is invalid.',1;
EXEC guarded.LockBoundary 1;
IF (SELECT COUNT(*) FROM dbo._prisma_migrations)<>3 OR EXISTS (
 SELECT name,checksum FROM (VALUES
 (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
 (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
 (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')) expected(name,checksum)
 EXCEPT SELECT migration_name COLLATE Latin1_General_100_BIN2,checksum COLLATE Latin1_General_100_BIN2
 FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)
 OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>42
 OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>72
 OR (SELECT COUNT(*) FROM dbo.permissions)<>43
 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>54
 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>67
 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>20
 OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=99 AND action_code=N'cat-read.registryDeploy' AND outcome=N'applied')
 OR NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND account_type_id=101 AND active=1)
 OR NOT EXISTS(SELECT 1 FROM dbo.account_types WHERE id=101 AND code=N'STAFF' AND is_system=1 AND active=1)
 OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=2 AND code=N'CREATE' AND is_active=1)
 OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=3 AND code=N'UPDATE' AND is_active=1)
 OR NOT EXISTS(SELECT 1 FROM dbo.trusted_actions a JOIN dbo.permissions p ON p.id=a.permission_id
    JOIN dbo.role_permissions rp ON rp.permission_id=p.id
    WHERE a.code=N'catalog.management.read' AND p.code=a.code AND a.active=1 AND p.active=1
    AND a.account_type_id=101 AND rp.role_id=201 AND rp.revoked_at IS NULL)
 OR EXISTS(SELECT 1 FROM dbo.role_permissions WHERE role_id=208)
 OR NOT EXISTS (SELECT 1 FROM sys.triggers WHERE parent_id=OBJECT_ID(N'dbo.role_menus')
    AND name=N'TR_role_menus_protected_navigation' AND is_disabled=0)
 OR NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.role_permissions')
    AND is_unique=1 AND has_filter=1 AND is_disabled=0)
 OR OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL
 OR OBJECT_ID(N'guarded.ReadOwnPasswordVerifier',N'P') IS NULL
 OR OBJECT_ID(N'guarded.CompleteOwnPasswordChange',N'P') IS NULL
 OR OBJECT_ID(N'guarded.RecordVerifiedRejection',N'P') IS NULL
 OR OBJECT_ID(N'guarded.ReadOperationReceipt',N'P') IS NULL
 OR ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')),NCHAR(13),N''))),2),'')
    <> '8ED0252E273454F252F4A960053B1C54DFD69F859C96A1522EDA9DB74E05CB75'
 OR ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')),NCHAR(13),N''))),2),'')
    <> '313ABFCB1E620FEEC1B1B42E81BD191EB973931CFED7423276B86AD37D6512A1'
 OR COL_LENGTH(N'dbo.product_categories',N'title_fa') IS NOT NULL OR COL_LENGTH(N'dbo.product_categories',N'title_en') IS NOT NULL
 OR DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') IS NULL
 OR OBJECT_ID(N'guarded.CreateCategory',N'P') IS NOT NULL
 OR OBJECT_ID(N'guarded.EditCategoryMetadata',N'P') IS NOT NULL
 OR OBJECT_ID(N'guarded.MoveCategorySubtree',N'P') IS NOT NULL
 OR EXISTS(SELECT 1 FROM dbo.permissions WHERE code LIKE N'catalog.categories.%')
 OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code LIKE N'catalog.categories.%')
 OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key LIKE N'category-api.%' OR
    (http_method IN(N'POST',N'PATCH') AND route_template LIKE N'/api/v1/staff/catalog/management/categories%'))
 OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'category-api.registryDeploy')
 OR NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE name=N'CK_guarded_receipt_procedure'
    AND parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND is_disabled=0 AND is_not_trusted=0
    AND CHARINDEX(N'(27)',definition)>0 AND CHARINDEX(N'(28)',definition)=0)
 THROW 51962,'CATEGORY-API-001 reviewed primary baseline differs.',1;

ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure
 CHECK (procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26,27,28,29,30) OR procedure_id BETWEEN 14 AND 23);

EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.CreateCategory
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64), @code nvarchar(4000),@label nvarchar(4000),@parent int
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 28,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.categories.create'',N''catalog.categories.create'',@now)=0
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @lock_status int;
    EXEC @lock_status=sys.sp_getapplock @Resource=N''product-flow:category-hierarchy'',@LockMode=N''Exclusive'',
        @LockOwner=N''Transaction'',@LockTimeout=4000,@DbPrincipal=N''public'';
    IF @lock_status<0 THROW 51963,''Category hierarchy lock could not be acquired.'',1;
    IF @label IS NULL OR LEN(@label) NOT BETWEEN 1 AND 100 OR DATALENGTH(@label)>200 OR DATALENGTH(@label)<>DATALENGTH(TRIM(@label))
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF @code IS NULL OR LEN(@code) NOT BETWEEN 1 AND 60 OR DATALENGTH(@code)>120
        OR DATALENGTH(@code)<>DATALENGTH(TRIM(@code)) OR @code COLLATE Latin1_General_100_BIN2 LIKE N''%[^a-z0-9-]%''
        OR (@parent IS NOT NULL AND @parent<=0)
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF EXISTS(SELECT 1 FROM dbo.product_categories WHERE code=@code COLLATE Latin1_General_100_BIN2)
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    DECLARE @parent_path hierarchyid=hierarchyid::GetRoot(), @last_child hierarchyid, @new_path hierarchyid;
    IF @parent IS NOT NULL
    BEGIN
        SET @parent_path=NULL;
        SELECT @parent_path=hierarchy_path FROM dbo.product_categories WHERE id=@parent;
        IF @parent_path IS NULL
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    END;
    IF EXISTS (SELECT 1 FROM dbo.product_categories c LEFT JOIN dbo.product_categories p ON p.id=c.parent_id
        WHERE (@parent IS NULL AND c.parent_id IS NULL OR c.parent_id=@parent OR c.id=@parent)
          AND c.hierarchy_path.GetAncestor(1)<>ISNULL(p.hierarchy_path,hierarchyid::GetRoot()))
        THROW 51964,''Existing category parent/path parity differs.'',1;
    SELECT TOP(1) @last_child=hierarchy_path FROM dbo.product_categories
      WHERE (@parent IS NULL AND parent_id IS NULL) OR parent_id=@parent ORDER BY hierarchy_path DESC;
    SET @new_path=@parent_path.GetDescendant(@last_child,NULL);
    IF @new_path IS NULL OR DATALENGTH(@new_path)>892 THROW 51965,''Category hierarchy path limit exceeded.'',1;
    INSERT dbo.product_categories(code,label,parent_id,hierarchy_path) VALUES(@code,@label,@parent,@new_path);
    DECLARE @category int=CONVERT(int,SCOPE_IDENTITY());
    DECLARE @delta nvarchar(max)=(SELECT @category AS categoryId,@code AS code,@label AS label,@parent AS parentId
        FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);

    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.categories.create'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 28,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@category;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@category AS resource_id;
END;';

EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.EditCategoryMetadata
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64), @category int,@expected_state varchar(64),@label nvarchar(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 29,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.categories.update'',N''catalog.categories.update'',@now)=0
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @lock_status int;
    EXEC @lock_status=sys.sp_getapplock @Resource=N''product-flow:category-hierarchy'',@LockMode=N''Exclusive'',
        @LockOwner=N''Transaction'',@LockTimeout=4000,@DbPrincipal=N''public'';
    IF @lock_status<0 THROW 51963,''Category hierarchy lock could not be acquired.'',1;
    IF @label IS NULL OR LEN(@label) NOT BETWEEN 1 AND 100 OR DATALENGTH(@label)>200 OR DATALENGTH(@label)<>DATALENGTH(TRIM(@label))
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64), @before nvarchar(100);
    SELECT @before=c.label,@state=CONVERT(varchar(64), HASHBYTES(''SHA2_256'',
          (SELECT c.id AS id,c.code AS code,c.label AS label,c.parent_id AS parentId,
            c.hierarchy_path.ToString() AS path,CAST(0 AS bit) AS titleCapability
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.product_categories c WHERE id=@category;
    IF @state IS NULL
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @expected_state IS NULL OR @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    UPDATE dbo.product_categories SET label=@label WHERE id=@category;
    IF @@ROWCOUNT<>1 THROW 51966,''Category edit affected an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @category AS categoryId,@before AS beforeLabel,@label AS afterLabel
        FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);

    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.categories.update'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 29,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@category;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@category AS resource_id;
END;';

EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.MoveCategorySubtree
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64), @category int,@expected_state varchar(64),@expected_parent int,@parent int
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 30,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.categories.move'',N''catalog.categories.move'',@now)=0
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @lock_status int;
    EXEC @lock_status=sys.sp_getapplock @Resource=N''product-flow:category-hierarchy'',@LockMode=N''Exclusive'',
        @LockOwner=N''Transaction'',@LockTimeout=4000,@DbPrincipal=N''public'';
    IF @lock_status<0 THROW 51963,''Category hierarchy lock could not be acquired.'',1;

    DECLARE @state varchar(64),@old_path hierarchyid,@old_parent int;
    SELECT @old_path=c.hierarchy_path,@old_parent=c.parent_id,@state=CONVERT(varchar(64), HASHBYTES(''SHA2_256'',
          (SELECT c.id AS id,c.code AS code,c.label AS label,c.parent_id AS parentId,
            c.hierarchy_path.ToString() AS path,CAST(0 AS bit) AS titleCapability
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.product_categories c WHERE id=@category;
    IF @old_path IS NULL
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @expected_state IS NULL OR @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2
        OR ISNULL(@expected_parent,0)<>ISNULL(@old_parent,0)
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF @parent=@category OR (@parent IS NOT NULL AND @parent<=0)
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @parent_path hierarchyid=hierarchyid::GetRoot(), @last_child hierarchyid, @new_path hierarchyid;
    IF @parent IS NOT NULL
    BEGIN
        SET @parent_path=NULL;
        SELECT @parent_path=hierarchy_path FROM dbo.product_categories WHERE id=@parent;
        IF @parent_path IS NULL
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    END;
    IF EXISTS (SELECT 1 FROM dbo.product_categories c LEFT JOIN dbo.product_categories p ON p.id=c.parent_id
        WHERE (@parent IS NULL AND c.parent_id IS NULL OR c.parent_id=@parent OR c.id=@parent)
          AND c.hierarchy_path.GetAncestor(1)<>ISNULL(p.hierarchy_path,hierarchyid::GetRoot()))
        THROW 51964,''Existing category parent/path parity differs.'',1;

    IF @parent_path.IsDescendantOf(@old_path)=1
    BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF EXISTS(SELECT 1 FROM dbo.product_categories c LEFT JOIN dbo.product_categories p ON p.id=c.parent_id
        WHERE c.hierarchy_path.IsDescendantOf(@old_path)=1
        AND c.hierarchy_path.GetAncestor(1)<>ISNULL(p.hierarchy_path,hierarchyid::GetRoot()))
        THROW 51964,''Existing subtree parent/path parity differs.'',1;
    DECLARE @changed bigint=0;
    IF ISNULL(@old_parent,0)<>ISNULL(@parent,0)
    BEGIN
    SELECT TOP(1) @last_child=hierarchy_path FROM dbo.product_categories
      WHERE (@parent IS NULL AND parent_id IS NULL) OR parent_id=@parent ORDER BY hierarchy_path DESC;
    SET @new_path=@parent_path.GetDescendant(@last_child,NULL);
    IF @new_path IS NULL OR DATALENGTH(@new_path)>892 THROW 51965,''Category hierarchy path limit exceeded.'',1;

        DECLARE @expected_rows bigint=(SELECT COUNT_BIG(*) FROM dbo.product_categories WHERE hierarchy_path.IsDescendantOf(@old_path)=1);
        UPDATE c SET hierarchy_path=c.hierarchy_path.GetReparentedValue(@old_path,@new_path),
            parent_id=CASE WHEN c.id=@category THEN @parent ELSE c.parent_id END
        FROM dbo.product_categories c WHERE c.hierarchy_path.IsDescendantOf(@old_path)=1;
        SET @changed=@@ROWCOUNT;
        IF @changed<>@expected_rows OR EXISTS(SELECT 1 FROM dbo.product_categories c LEFT JOIN dbo.product_categories p ON p.id=c.parent_id
            WHERE c.hierarchy_path.IsDescendantOf(@new_path)=1
            AND c.hierarchy_path.GetAncestor(1)<>ISNULL(p.hierarchy_path,hierarchyid::GetRoot()))
            THROW 51966,''Category subtree reconciliation failed.'',1;
    END;
    DECLARE @delta nvarchar(max)=(SELECT @category AS categoryId,@old_parent AS beforeParentId,@parent AS afterParentId,@changed AS movedRows
        FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);

    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.categories.move'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 30,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@category;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@category AS resource_id;
END;';

EXEC sys.sp_executesql N'ALTER PROCEDURE guarded.RecordVerifiedRejection
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64), @original_id smallint, @action nvarchar(100), @reason nvarchar(24)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @reason IS NULL OR @reason NOT IN (N''INVALID_INPUT'',N''UNAUTHENTICATED'',N''FORBIDDEN'',N''NOT_FOUND'',N''CONFLICT'',N''EXPIRED'')
        OR @action IS NULL OR NOT EXISTS (
        SELECT 1 FROM (VALUES (1,N''account.provisionStaff''),(2,N''account.provisionCustomer''),(5,N''account.update''),
            (6,N''account.renewInvitation''),(7,N''account.deactivate''),(8,N''account.reactivate''),(26,N''account.restorePendingActivation''),(18,N''role.create''),
            (19,N''role.update''),(20,N''role.deactivate''),(21,N''assignment.userRoleGrant''),(21,N''assignment.userRoleRevoke''),
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move'')) actions(id,code)
        WHERE id=@original_id AND code=@action COLLATE Latin1_General_100_BIN2) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit,@audit int;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''UNAUTHENTICATED'' AS reason; RETURN; END;
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES (@actor,@action,N''rejected'',@now,N''{"reason":"''+@reason+N''"}'');
    SET @audit=CONVERT(int,SCOPE_IDENTITY());
    EXEC guarded.WriteReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,3,@reason;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@audit AS audit_id;
END;';

EXEC sys.sp_executesql N'ALTER PROCEDURE guarded.ReadOperationReceipt
    @request_id uniqueidentifier, @issued_at datetime2(7), @original_id smallint, @binding varbinary(32), @request varbinary(32), @key_version smallint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';

-- Every nested DDL batch must succeed and match the pinned definition before registry writes.
IF EXISTS (SELECT 1 FROM (VALUES
        (N'CreateCategory','3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53'),
        (N'EditCategoryMetadata','6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455'),
        (N'MoveCategorySubtree','53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED'),
        (N'RecordVerifiedRejection','A5C9BF34307547549311E4C4B7FCE147D3E0968990BD577D39D1B2644D42F91C'),
        (N'ReadOperationReceipt','D4308B0F52666079C1412310B3C253AC44A3599895D6D6B09662CF4D954D9099')
    ) expected(procedure_name,expected_hash)
    CROSS APPLY (SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+expected.procedure_name,N'P')),NCHAR(13),N'')) AS definition) d
    WHERE ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15)=N'ALTER PROCEDURE' THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2),'') <> expected.expected_hash)
    THROW 51966,'Category procedure definition verification failed.',1;
DECLARE @ddl_count int = @@TRANCOUNT;
DECLARE @ddl_state int = XACT_STATE();
IF @ddl_count <> 1 OR @ddl_state <> 1 THROW 51968,'Category deployment transaction is invalid.',1;

-- Compile the registry batch only after all five guarded definitions exist.
DECLARE @audit int;
EXEC sys.sp_executesql N'DECLARE @payload nvarchar(max)=N''{"approval":"CATEGORY-API-001","decisions":["CATEGORY-API-D01","CATEGORY-API-D02","CATEGORY-API-D03","CATEGORY-API-D04","CATEGORY-API-D05"],"mode":"EXECUTION_APPROVAL_PENDING","target":{"instance":"c23018\\MYSQL","database":"ProductFlow_Dev","compatibilityLevel":160},"baseline":{"catalogReadAuditId":99,"permissions":43,"actions":54,"rolePermissions":67,"endpoints":20,"tables":42,"foreignKeys":72},"referenceIds":{"staff":101,"admin":201,"protectedNavigationRole":208,"createType":2,"updateType":3},"operations":[{"code":"catalog.categories.create","permissionTypeId":2,"label":"Create category","entryKey":"category-api.create.post","method":"POST","route":"/api/v1/staff/catalog/management/categories","procedureId":28,"procedure":"guarded.CreateCategory"},{"code":"catalog.categories.update","permissionTypeId":3,"label":"Edit category metadata","entryKey":"category-api.update.patch","method":"PATCH","route":"/api/v1/staff/catalog/management/categories/[id]","procedureId":29,"procedure":"guarded.EditCategoryMetadata"},{"code":"catalog.categories.move","permissionTypeId":3,"label":"Move category subtree","entryKey":"category-api.move.post","method":"POST","route":"/api/v1/staff/catalog/management/categories/[id]/move","procedureId":30,"procedure":"guarded.MoveCategorySubtree"}],"executeRole":"ProductFlow_GuardedExecutor","receiptConstraint":"CK_guarded_receipt_procedure","extendedProcedures":["guarded.RecordVerifiedRejection","guarded.ReadOperationReceipt"],"auditAction":"category-api.registryDeploy","titleMode":"LEGACY_ONLY","prerequisites":{"CAT-READ-DEP-01.registry-owner-gate-fix.sql":"f317384ae00bdcdc1f3322e68f7e8effda7bf725d09f1d09423c7b12549cbb2b","0027_account_lifecycle_primary_batch_fix.sql":"768db459b063f336fc56b8f40acba42c38b06b6c4ea0a66a68b384daa3737a14","0028_own_password_change_primary.sql":"385b9afb83ecff94a72942d77e617eb19b12fe02fb0c64d4974bf0924b7cf2f2"}}'';
DECLARE @definitions TABLE(code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY, label nvarchar(100), permission_type_id int,
    entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2, http_method nvarchar(8), route_template nvarchar(300));
INSERT @definitions SELECT code,label,permission_type_id,entry_key,http_method,route_template
FROM OPENJSON(@payload,''$.operations'') WITH(code nvarchar(100),label nvarchar(100),permission_type_id int ''$.permissionTypeId'',
    entry_key nvarchar(150) ''$.entryKey'',http_method nvarchar(8) ''$.method'',route_template nvarchar(300) ''$.route'');
DECLARE @permissions TABLE(id int,code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
DECLARE @actions TABLE(id int,code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
DECLARE @now datetime2=SYSUTCDATETIME();
INSERT dbo.permissions(permission_type_id,code,label,description,active)
OUTPUT inserted.id,inserted.code INTO @permissions SELECT permission_type_id,code,label,label,1 FROM @definitions;
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version)
OUTPUT inserted.id,inserted.code INTO @actions SELECT code,id,101,1,N''CATEGORY-API-001'' FROM @permissions;
INSERT dbo.role_permissions(role_id,permission_id,granted_at) SELECT 201,id,@now FROM @permissions;
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key)
SELECT a.id,N''REST'',d.route_template,d.http_method,d.entry_key FROM @definitions d JOIN @actions a ON a.code=d.code;
GRANT EXECUTE ON OBJECT::guarded.CreateCategory TO [ProductFlow_GuardedExecutor];
GRANT EXECUTE ON OBJECT::guarded.EditCategoryMetadata TO [ProductFlow_GuardedExecutor];
GRANT EXECUTE ON OBJECT::guarded.MoveCategorySubtree TO [ProductFlow_GuardedExecutor];

IF (SELECT COUNT(*) FROM @permissions)<>3 OR (SELECT COUNT(*) FROM @actions)<>3
 OR (SELECT COUNT(*) FROM dbo.role_permissions rp JOIN @permissions p ON p.id=rp.permission_id WHERE rp.role_id=201 AND rp.revoked_at IS NULL)<>3
 OR (SELECT COUNT(*) FROM dbo.action_endpoints e JOIN @actions a ON a.id=e.action_id)<>3
 OR (SELECT COUNT(*) FROM dbo.permissions)<>46 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>57
 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>70 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>23
 OR EXISTS(SELECT 1 FROM dbo.role_permissions WHERE role_id=208)
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedExecutor'')
    AND class=1 AND minor_id=0 AND state=N''G'' AND permission_name=N''EXECUTE''
    AND major_id IN (OBJECT_ID(N''guarded.CreateCategory''),OBJECT_ID(N''guarded.EditCategoryMetadata''),OBJECT_ID(N''guarded.MoveCategorySubtree'')))<>3
 THROW 51967,''Category write registry reconciliation failed.'',1;
INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
SELECT N''category-api.registryDeploy'',N''applied'',@now,
 (SELECT ORIGINAL_LOGIN() AS executionLogin,N''CATEGORY-API-001'' AS approval,N''7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5'' AS manifestSha256,
 JSON_QUERY((SELECT id,code FROM @permissions ORDER BY code FOR JSON PATH)) AS permissions,
 JSON_QUERY((SELECT id,code FROM @actions ORDER BY code FOR JSON PATH)) AS actions,
 JSON_QUERY((SELECT rp.id,rp.role_id AS roleId,p.code FROM dbo.role_permissions rp JOIN @permissions p ON p.id=rp.permission_id ORDER BY p.code FOR JSON PATH)) AS rolePermissions,
 JSON_QUERY((SELECT e.id,e.entry_key AS entryKey FROM dbo.action_endpoints e JOIN @actions a ON a.id=e.action_id ORDER BY e.entry_key FOR JSON PATH)) AS endpoints
 FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
SET @audit = CONVERT(int,SCOPE_IDENTITY());', N'@audit int OUTPUT', @audit=@audit OUTPUT;
DECLARE @final_count int = @@TRANCOUNT;
DECLARE @final_state int = XACT_STATE();
IF @final_count <> 1 OR @final_state <> 1 THROW 51968,'Category deployment transaction is invalid.',1;
COMMIT TRANSACTION;
SELECT N'applied' AS outcome,@audit AS auditId;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
