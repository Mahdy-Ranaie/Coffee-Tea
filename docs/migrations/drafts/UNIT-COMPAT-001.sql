-- UNIT-COMPAT-DEP-01 conditional deployment after VARIANT-DEP-01 technical closure.
-- Explicit approval of exact SQL and manifest and current verified recovery are required. Ordinary T-SQL.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET IMPLICIT_TRANSACTIONS OFF;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
DECLARE @manifest nvarchar(max)=N'{"approval":"UNIT-COMPAT-001","proposedExecutionApproval":"UNIT-COMPAT-DEP-01","mode":"EXECUTION_APPROVAL_PENDING_VARIANT_TECHNICAL_CLOSURE","approvedOwnerDecisions":{"approvedOn":"2026-12-19","source":"docs/use-cases/UNIT-COMPAT-001.md","maintenance":"OWNER_APPROVED_EXACT_SQL_PER_PAIR","readOnlyApplication":true,"applicationWriteAuthority":false,"compositeReceipt":false,"initialPairs":[{"baseUnitId":1,"sellingUnitId":2},{"baseUnitId":1,"sellingUnitId":3}]},"target":{"instance":"c23018\\MYSQL","database":"ProductFlow_Dev","compatibilityLevel":160},"predecessor":{"artifact":"VARIANT-API-001.sql","sqlSha256":"0f9d4d591748af0f54dc463e635dda0ff044875d8c37bfb9315782961f8e15c4","manifestSha256":"b5ea0f6c41c2b5bd46a6f20eedf21e7f634b72f03f4b4e670bd34497d4acb9f8","auditAction":"variant-api.registryDeploy","technicalClosureRequired":true},"baseline":{"permissions":53,"actions":64,"rolePermissions":77,"endpoints":30,"tables":42,"foreignKeys":72,"unitForeignKeys":4},"post":{"permissions":53,"actions":64,"rolePermissions":77,"endpoints":31,"tables":43,"foreignKeys":74,"unitForeignKeys":6},"incomingForeignKeys":[{"name":"FK_order_items_unit_id","parent_schema":"dbo","parent_table":"order_items","parent_column":"unit_id","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0,"range_index":"IX_order_items_unit_id","newDependency":false},{"name":"FK_product_prices_unit_id","parent_schema":"dbo","parent_table":"product_prices","parent_column":"unit_id","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0,"range_index":"IX_product_prices_unit_id","newDependency":false},{"name":"FK_product_variants_base_unit_id","parent_schema":"dbo","parent_table":"product_variants","parent_column":"base_unit_id","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0,"range_index":"IX_product_variants_base_unit_id","newDependency":false},{"name":"FK_variant_units_unit_id","parent_schema":"dbo","parent_table":"variant_units","parent_column":"unit_id","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0,"range_index":"IX_variant_units_unit_id","newDependency":false},{"name":"FK_unit_compatibilities_base_unit_id","parent_schema":"dbo","parent_table":"unit_compatibilities","parent_column":"base_unit_id","referenced_column":"id","range_index":"PK_unit_compatibilities","newDependency":true},{"name":"FK_unit_compatibilities_selling_unit_id","parent_schema":"dbo","parent_table":"unit_compatibilities","parent_column":"selling_unit_id","referenced_column":"id","range_index":"IX_unit_compatibilities_selling_unit_id","newDependency":true}],"units":[{"id":1,"code":"g","max_decimals":0},{"id":2,"code":"kg","max_decimals":3},{"id":3,"code":"pack","max_decimals":0},{"id":4,"code":"piece","max_decimals":0}],"conversionBaseline":{"variants":12,"relations":34,"nonbaseRelations":22,"observedFactors":[{"base_unit_id":1,"selling_unit_id":2,"base_factor":1000,"conversion_references":11},{"base_unit_id":1,"selling_unit_id":3,"base_factor":250,"conversion_references":11}]},"readEndpoint":{"actionCode":"catalog.management.read","actionId":52,"permissionId":41,"entryKey":"unit-compat-001.list.get","method":"GET","kind":"REST","route":"/api/v1/staff/catalog/management/unit-compatibilities"},"runtimeReadGrant":{"principal":"ProductFlow_Runtime","permission":"SELECT","object":"dbo.unit_compatibilities","approvedOn":"2026-12-19","member":"ProductFlow_App","priorReadObject":"dbo.units"},"receiptConstraint":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37],"receiptRead":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,27,28,29,30,31,32,33,34,35,36,37],"priorExecuteGrants":["ActivateInvitation","ChangeRolePermissionAssignment","ChangeUserRoleAssignment","CompleteOwnPasswordChange","CompletePasswordSignIn","CreateCategory","CreateRole","CreateUnit","DeactivateAccount","DeactivateRole","EditCategoryMetadata","EditRoleMetadata","EditUnitMetadata","IssueChallenge","MoveCategorySubtree","ProvisionCustomer","ProvisionStaff","ReactivateAccount","ReadChallengeVerifier","ReadOperationReceipt","ReadOwnPasswordVerifier","ReadPasswordVerifier","RecordVerifiedRejection","RegisterCustomer","RemoveUnusedUnit","RenameAccount","RenewInvitation","ReplaceRecoveredCredential","ResolveSession","RestorePendingActivation","RevokeSession","RotateRefresh","SetSuperAdminFlag","VerifyChallenge","CreateProduct","EditProductMetadata","SetProductPublication","EditVariantMetadata"],"priorModuleHashes":{"CreateCategory":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53","EditCategoryMetadata":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455","MoveCategorySubtree":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED","RecordVerifiedRejection":"D749F6D889FBF20EC91444E096F5E58EDB3B4C2AAE069096C620097D6B66DC91","ReadOperationReceipt":"3F21A5DA7A1A8815DF98F4C9F022D225EFB992B5AC1D746CC61C69EA6627E15C","CreateUnit":"3CE3E55DE02F8CE40A20D3895F692497E0C4E67E8067E2582BD56995CAE0EB44","EditUnitMetadata":"1429F5EB6511C1C1E097BC0BB49C0C4C01046D45424EB7E1421A05C889088D59","RemoveUnusedUnit":"C30FF05FA8A509FFA7F1755231179C8726503B1A2A7861CD8A269C451351507C","CreateProduct":"FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243","EditProductMetadata":"12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512","SetProductPublication":"BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D","EditVariantMetadata":"4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8"},"postModuleHashes":{"CreateCategory":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53","EditCategoryMetadata":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455","MoveCategorySubtree":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED","RecordVerifiedRejection":"D749F6D889FBF20EC91444E096F5E58EDB3B4C2AAE069096C620097D6B66DC91","ReadOperationReceipt":"3F21A5DA7A1A8815DF98F4C9F022D225EFB992B5AC1D746CC61C69EA6627E15C","CreateUnit":"3CE3E55DE02F8CE40A20D3895F692497E0C4E67E8067E2582BD56995CAE0EB44","EditUnitMetadata":"A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB","RemoveUnusedUnit":"731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7","CreateProduct":"FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243","EditProductMetadata":"12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512","SetProductPublication":"BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D","EditVariantMetadata":"4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8"},"seedPairs":[{"baseUnitId":1,"sellingUnitId":2},{"baseUnitId":1,"sellingUnitId":3}],"auditAction":"unit-compatibility.registryDeploy","seedAuditAction":"unit-compatibility.pair.add","ownerUat":"DEFERRED"}';
DECLARE @manifest_hash varchar(64)='9f632aef7149dbdfd1ccb5f2905e51de2071a1545aaae5650703689453010980';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'UNIT_COMPAT_001_verified_backup_set_id'));
DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();
IF @starting_count<>0 OR @starting_state<>0 THROW 51960,'Owner session must have zero open transactions.',1;
IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
    OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
    OR COALESCE(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN(-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2<>ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2<>N'sa' COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'UNIT_COMPAT_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'UNIT_COMPAT_001_backup_verified')),0)<>1
    OR NOT EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    OR NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
    OR EXISTS(SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51960,'Unit compatibility owner, target, transport or approval gate failed.',1;
-- Current full COPY_ONLY CHECKSUM backup file must have passed VERIFYONLY WITH CHECKSUM after Variant closure.
IF NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>3010
    AND b.backup_set_id>ISNULL((SELECT MAX(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.backupSetId')))
      FROM dbo.authorization_audit WHERE action_code=N'variant-api.registryDeploy' AND outcome=N'applied'),2147483647)
    AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
    AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
    AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
    THROW 51961,'Verified current backup-file prerequisite failed.',1;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC guarded.LockBoundary 1;
    IF (SELECT COUNT(*) FROM dbo._prisma_migrations)<>3 OR EXISTS (
      SELECT name,checksum FROM (VALUES
      (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
      (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
      (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')) expected(name,checksum)
      EXCEPT SELECT migration_name COLLATE Latin1_General_100_BIN2,checksum COLLATE Latin1_General_100_BIN2 FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)
      OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>42
      OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>72
       OR (SELECT COUNT(*) FROM dbo.permissions)<>53 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>64
       OR (SELECT COUNT(*) FROM dbo.role_permissions)<>77 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>30
       OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'variant-api.registryDeploy' AND outcome=N'applied'
  AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'b5ea0f6c41c2b5bd46a6f20eedf21e7f634b72f03f4b4e670bd34497d4acb9f8' COLLATE Latin1_General_100_BIN2)
       OR NOT EXISTS(SELECT 1 FROM dbo.trusted_actions a JOIN dbo.permissions p ON p.id=a.permission_id JOIN dbo.role_permissions rp ON rp.permission_id=p.id
  WHERE a.id=52 AND p.id=41 AND a.code=N'catalog.management.read' AND p.code=a.code AND a.active=1 AND p.active=1 AND a.account_type_id=101 AND rp.role_id=201 AND rp.revoked_at IS NULL)
       OR NOT (EXISTS(SELECT 1 FROM sys.database_role_members rm
       JOIN sys.database_principals r ON r.principal_id=rm.role_principal_id
       JOIN sys.database_principals m ON m.principal_id=rm.member_principal_id
       WHERE r.name=N'ProductFlow_Runtime' AND r.type=N'R' AND m.name=N'ProductFlow_App')
       AND EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime')
         AND dp.class=1 AND dp.major_id=OBJECT_ID(N'dbo.units') AND dp.minor_id=0 AND dp.permission_name=N'SELECT' AND dp.state=N'G'))
       OR EXISTS(SELECT 1 FROM dbo.role_permissions WHERE role_id=208)
       OR OBJECT_ID(N'dbo.unit_compatibilities') IS NOT NULL
       OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key=N'unit-compat-001.list.get' OR route_template=N'/api/v1/staff/catalog/management/unit-compatibilities')
       OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code IN(N'unit-compatibility.registryDeploy',N'unit-compatibility.pair.add',N'unit-compatibility.pair.remove'))
       THROW 51962,'Reviewed primary baseline or Variant predecessor differs.',1;

    IF NOT ((SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.units'))=4
       AND NOT EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.incomingForeignKeys') WITH(name sysname,parent_table sysname,parent_column sysname,range_index sysname,new_dependency bit '$.newDependency') e
       WHERE (0=1 OR e.new_dependency=0) AND NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
        JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
        JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id
        JOIN sys.indexes i ON i.object_id=f.parent_object_id
        JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.column_id=pc.column_id AND ic.key_ordinal=1
        WHERE f.referenced_object_id=OBJECT_ID(N'dbo.units') AND f.parent_object_id=OBJECT_ID(N'dbo.'+e.parent_table)
          AND f.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
          AND pc.name COLLATE Latin1_General_100_BIN2=e.parent_column COLLATE Latin1_General_100_BIN2 AND rc.name=N'id'
          AND i.name COLLATE Latin1_General_100_BIN2=e.range_index COLLATE Latin1_General_100_BIN2
          AND i.is_disabled=0 AND i.has_filter=0 AND i.is_hypothetical=0 AND i.type IN(1,2)
          AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0))) THROW 51962,'Existing Unit FK/index baseline differs.',1;
    IF NOT ((SELECT COUNT(*) FROM dbo.product_variants)=12 AND (SELECT COUNT(*) FROM dbo.variant_units)=34
      AND NOT EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.units') WITH(id int,code nvarchar(24),max_decimals int) e
        WHERE NOT EXISTS(SELECT 1 FROM dbo.units u WHERE u.id=e.id AND u.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2 AND u.max_decimals=e.max_decimals))
      AND NOT EXISTS(SELECT v.base_unit_id,vu.unit_id,vu.base_factor,COUNT(*) FROM dbo.product_variants v JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id GROUP BY v.base_unit_id,vu.unit_id,vu.base_factor
        EXCEPT SELECT base_unit_id,selling_unit_id,base_factor,conversion_references FROM OPENJSON(@manifest,'$.conversionBaseline.observedFactors') WITH(base_unit_id int,selling_unit_id int,base_factor int,conversion_references int))
      AND NOT EXISTS(SELECT base_unit_id,selling_unit_id,base_factor,conversion_references FROM OPENJSON(@manifest,'$.conversionBaseline.observedFactors') WITH(base_unit_id int,selling_unit_id int,base_factor int,conversion_references int)
        EXCEPT SELECT v.base_unit_id,vu.unit_id,vu.base_factor,COUNT(*) FROM dbo.product_variants v JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id GROUP BY v.base_unit_id,vu.unit_id,vu.base_factor)
      AND NOT EXISTS(SELECT 1 FROM dbo.product_variants v WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=v.id AND vu.unit_id=v.base_unit_id AND vu.base_factor=1))
      AND NOT EXISTS(SELECT 1 FROM dbo.variant_units vu JOIN dbo.product_variants v ON v.id=vu.variant_id JOIN dbo.units b ON b.id=v.base_unit_id JOIN dbo.units s ON s.id=vu.unit_id
        WHERE vu.base_factor<=0 OR vu.base_factor % POWER(CONVERT(int,10),CASE WHEN s.max_decimals>b.max_decimals THEN s.max_decimals-b.max_decimals ELSE 0 END)<>0)
      AND NOT EXISTS(SELECT 1 FROM dbo.product_prices p WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=p.variant_id AND vu.unit_id=p.unit_id))
      AND NOT EXISTS(SELECT 1 FROM dbo.order_items i LEFT JOIN dbo.variant_units vu ON vu.variant_id=i.variant_id AND vu.unit_id=i.unit_id WHERE vu.id IS NULL
        OR ISNULL(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.baseFactor')),-1)<>vu.base_factor)) THROW 51962,'Existing approved conversion references or precision/history requirements differ.',1;
    IF EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priorModuleHashes') e
        CROSS APPLY(SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+e.[key],N'P')),NCHAR(13),N'')) AS definition) d
        CROSS APPLY(SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2 THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h
        WHERE ISNULL(h.actual_hash,'') COLLATE Latin1_General_100_BIN2<>e.value COLLATE Latin1_General_100_BIN2)
        THROW 51967,'Reviewed priorModuleHashes module definitions differ.',1;
    DECLARE @executor_id int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor');
    IF @executor_id IS NULL THROW 51962,'Expected guarded executor is missing.',1;
    DECLARE @expected_grants TABLE(name sysname COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
    INSERT @expected_grants SELECT value FROM OPENJSON(@manifest,'$.priorExecuteGrants');
    IF EXISTS(SELECT 1 FROM @expected_grants e WHERE NOT EXISTS(SELECT 1 FROM sys.database_permissions dp
        WHERE dp.grantee_principal_id=@executor_id AND dp.class=1 AND dp.minor_id=0 AND dp.state=N'G'
          AND dp.permission_name=N'EXECUTE' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        OR EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.grantee_principal_id=@executor_id AND dp.permission_name=N'EXECUTE'
          AND NOT EXISTS(SELECT 1 FROM @expected_grants e WHERE dp.class=1 AND dp.minor_id=0 AND dp.state=N'G' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        THROW 51967,'Guarded EXECUTE inventory differs.',1;
    IF EXISTS(SELECT 1 FROM sys.database_permissions dp
      WHERE dp.grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),@executor_id,DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')) AND dp.state IN(N'G',N'W')
        AND ((dp.permission_name IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP') AND (dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded'))) OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'dbo.unit_compatibilities'),OBJECT_ID(N'dbo.units'),OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units'),OBJECT_ID(N'dbo.product_categories'),OBJECT_ID(N'dbo.guarded_operation_receipts'),OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit')))))
          OR (dp.permission_name=N'EXECUTE' AND (dp.class=0 OR (dp.class=3 AND dp.major_id=SCHEMA_ID(N'guarded'))))))
      THROW 51967,'Unexpected scoped direct write or broad EXECUTE grant.',1;
    DECLARE @definition nvarchar(max),@tokens nvarchar(max),@trusted bit,@differences int,@comparison nvarchar(max);
    SET @definition=NULL; SET @trusted=0; SET @differences=NULL;
    SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
    FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure';
    SET @tokens=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
    SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
    IF @trusted<>1 OR @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
        THROW 51962,'Receipt constraint is not trusted or reviewable.',1;
    SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37) THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences=@differences OUTPUT;
    IF ISNULL(@differences,-1)<>0 THROW 51962,'Receipt SMALLINT allowlist differs.',1;
    DECLARE @conversion_digest varbinary(32)=HASHBYTES('SHA2_256',(SELECT id,variant_id,unit_id,base_factor FROM dbo.variant_units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES));
    DECLARE @variant_digest varbinary(32)=HASHBYTES('SHA2_256',(SELECT id,base_unit_id FROM dbo.product_variants ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES));

    CREATE TABLE dbo.unit_compatibilities (
        base_unit_id int NOT NULL,
        selling_unit_id int NOT NULL,
        CONSTRAINT PK_unit_compatibilities PRIMARY KEY CLUSTERED(base_unit_id,selling_unit_id),
        CONSTRAINT CK_unit_compatibilities_distinct CHECK (base_unit_id<>selling_unit_id)
    );
    CREATE INDEX IX_unit_compatibilities_selling_unit_id ON dbo.unit_compatibilities(selling_unit_id,base_unit_id);
    -- Extend the Unit guards before introducing either new FK. All DDL remains within this transaction.
    EXEC sys.sp_executesql N'ALTER PROCEDURE guarded.EditUnitMetadata
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@unit int,@expected_state varchar(64),@label nvarchar(4000),@precision int
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 32,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.units.update'',N''catalog.units.update'',@now)=0
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @label IS NULL OR DATALENGTH(@label) NOT BETWEEN 2 AND 200 OR DATALENGTH(@label)<>DATALENGTH(TRIM(@whitespace FROM @label))
        OR @precision IS NULL OR @precision NOT BETWEEN 0 AND 3
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@before_label nvarchar(100),@before_precision int;
    -- Hold the parent key before indexed dependent ranges. FK validation and competing Unit writes serialize on this key.
    SELECT @before_label=u.label,@before_precision=u.max_decimals,
        @state=CONVERT(varchar(64), HASHBYTES(''SHA2_256'',
          (SELECT u.id AS id,u.code AS code,u.label AS label,u.max_decimals AS maxDecimals
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.units u WITH (XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE u.id=@unit;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @expected_state IS NULL OR @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF @before_precision<>@precision
    BEGIN
      IF EXISTS(SELECT 1 FROM dbo.order_items WITH (UPDLOCK,HOLDLOCK,INDEX(IX_order_items_unit_id)) WHERE unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.product_prices WITH (UPDLOCK,HOLDLOCK,INDEX(IX_product_prices_unit_id)) WHERE unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.product_variants WITH (UPDLOCK,HOLDLOCK,INDEX(IX_product_variants_base_unit_id)) WHERE base_unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.variant_units WITH (UPDLOCK,HOLDLOCK,INDEX(IX_variant_units_unit_id)) WHERE unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.unit_compatibilities WITH (UPDLOCK,HOLDLOCK,INDEX(PK_unit_compatibilities)) WHERE base_unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.unit_compatibilities WITH (UPDLOCK,HOLDLOCK,INDEX(IX_unit_compatibilities_selling_unit_id)) WHERE selling_unit_id=@unit)
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    END;
    UPDATE dbo.units SET label=@label,max_decimals=@precision WHERE id=@unit;
    IF @@ROWCOUNT<>1 THROW 51966,''Unit edit affected an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @unit AS unitId,@before_label AS beforeLabel,@label AS afterLabel,@before_precision AS beforeMaxDecimals,@precision AS afterMaxDecimals FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.units.update'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 32,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@unit;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@unit AS resource_id;
END;';
    EXEC sys.sp_executesql N'ALTER PROCEDURE guarded.RemoveUnusedUnit
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@unit int,@expected_state varchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 33,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.units.remove'',N''catalog.units.remove'',@now)=0
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@before_label nvarchar(100),@before_precision int,@before_code nvarchar(24);
    -- Hold the parent key before indexed dependent ranges. FK validation and competing Unit writes serialize on this key.
    SELECT @before_label=u.label,@before_precision=u.max_decimals,@before_code=u.code,
        @state=CONVERT(varchar(64), HASHBYTES(''SHA2_256'',
          (SELECT u.id AS id,u.code AS code,u.label AS label,u.max_decimals AS maxDecimals
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.units u WITH (XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE u.id=@unit;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @expected_state IS NULL OR @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF EXISTS(SELECT 1 FROM dbo.order_items WITH (UPDLOCK,HOLDLOCK,INDEX(IX_order_items_unit_id)) WHERE unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.product_prices WITH (UPDLOCK,HOLDLOCK,INDEX(IX_product_prices_unit_id)) WHERE unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.product_variants WITH (UPDLOCK,HOLDLOCK,INDEX(IX_product_variants_base_unit_id)) WHERE base_unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.variant_units WITH (UPDLOCK,HOLDLOCK,INDEX(IX_variant_units_unit_id)) WHERE unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.unit_compatibilities WITH (UPDLOCK,HOLDLOCK,INDEX(PK_unit_compatibilities)) WHERE base_unit_id=@unit)
        OR EXISTS(SELECT 1 FROM dbo.unit_compatibilities WITH (UPDLOCK,HOLDLOCK,INDEX(IX_unit_compatibilities_selling_unit_id)) WHERE selling_unit_id=@unit)
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    DELETE dbo.units WHERE id=@unit;
    IF @@ROWCOUNT<>1 THROW 51966,''Unit removal affected an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @unit AS unitId,@before_code AS code,@before_label AS label,@before_precision AS maxDecimals FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.units.remove'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 33,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@unit;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@unit AS resource_id;
END;';
    ALTER TABLE dbo.unit_compatibilities WITH CHECK ADD CONSTRAINT FK_unit_compatibilities_base_unit_id FOREIGN KEY(base_unit_id) REFERENCES dbo.units(id) ON DELETE NO ACTION ON UPDATE NO ACTION;
    ALTER TABLE dbo.unit_compatibilities WITH CHECK ADD CONSTRAINT FK_unit_compatibilities_selling_unit_id FOREIGN KEY(selling_unit_id) REFERENCES dbo.units(id) ON DELETE NO ACTION ON UPDATE NO ACTION;

    -- Owner-approved IDs are locked in ascending order before any pair insertion.
    DECLARE @held_unit int;
    SELECT @held_unit=id FROM dbo.units WITH(XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE id=1;
    SELECT @held_unit=id FROM dbo.units WITH(XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE id=2;
    SELECT @held_unit=id FROM dbo.units WITH(XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE id=3;
    INSERT dbo.unit_compatibilities(base_unit_id,selling_unit_id)
      SELECT baseUnitId,sellingUnitId FROM OPENJSON(@manifest,'$.seedPairs') WITH(baseUnitId int,sellingUnitId int);
    IF @@ROWCOUNT<>2 THROW 51967,'Expected exactly two approved seed pairs.',1;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
    SELECT N'unit-compatibility.pair.add',N'applied',@now,
       (SELECT c.base_unit_id AS baseUnitId,c.selling_unit_id AS sellingUnitId,
               N'UNIT-COMPAT-DEP-01' AS approval,@manifest_hash AS manifestSha256,ORIGINAL_LOGIN() AS executionLogin,@backup_id AS backupSetId FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)
    FROM dbo.unit_compatibilities c;
    IF @@ROWCOUNT<>2 THROW 51967,'Seed pair audit count differs.',1;

    -- Reuse the current catalog read action. No new trusted action, role assignment or application write authority.
    INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key)
      VALUES(52,N'REST',N'/api/v1/staff/catalog/management/unit-compatibilities',N'GET',N'unit-compat-001.list.get');
    IF @@ROWCOUNT<>1 THROW 51967,'Read endpoint insert failed.',1;
    GRANT SELECT ON OBJECT::dbo.unit_compatibilities TO [ProductFlow_Runtime];

    IF NOT ((SELECT COUNT(*) FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.unit_compatibilities'))=2
      AND (SELECT COUNT(*) FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND name IN(N'base_unit_id',N'selling_unit_id') AND TYPE_NAME(user_type_id)=N'int' AND is_nullable=0)=2
      AND EXISTS(SELECT 1 FROM sys.indexes i WHERE i.object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND i.name=N'PK_unit_compatibilities' AND i.is_primary_key=1 AND i.is_unique=1 AND i.is_disabled=0
        AND (SELECT COUNT(*) FROM sys.index_columns ic WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal>0)=2
        AND EXISTS(SELECT 1 FROM sys.index_columns ic JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal=1 AND c.name=N'base_unit_id')
        AND EXISTS(SELECT 1 FROM sys.index_columns ic JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal=2 AND c.name=N'selling_unit_id'))
      AND EXISTS(SELECT 1 FROM sys.indexes i WHERE i.object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND i.name=N'IX_unit_compatibilities_selling_unit_id' AND i.is_disabled=0 AND i.has_filter=0
        AND EXISTS(SELECT 1 FROM sys.index_columns ic JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal=1 AND c.name=N'selling_unit_id')
        AND EXISTS(SELECT 1 FROM sys.index_columns ic JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal=2 AND c.name=N'base_unit_id'))
      AND EXISTS(SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND name=N'CK_unit_compatibilities_distinct'
         AND is_disabled=0 AND is_not_trusted=0 AND REPLACE(REPLACE(REPLACE(definition,N' ',N''),N'(',N''),N')',N'') COLLATE Latin1_General_100_BIN2=N'[base_unit_id]<>[selling_unit_id]')) OR NOT ((SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.units'))=6
       AND NOT EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.incomingForeignKeys') WITH(name sysname,parent_table sysname,parent_column sysname,range_index sysname,new_dependency bit '$.newDependency') e
       WHERE (1=1 OR e.new_dependency=0) AND NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
        JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
        JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id
        JOIN sys.indexes i ON i.object_id=f.parent_object_id
        JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.column_id=pc.column_id AND ic.key_ordinal=1
        WHERE f.referenced_object_id=OBJECT_ID(N'dbo.units') AND f.parent_object_id=OBJECT_ID(N'dbo.'+e.parent_table)
          AND f.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
          AND pc.name COLLATE Latin1_General_100_BIN2=e.parent_column COLLATE Latin1_General_100_BIN2 AND rc.name=N'id'
          AND i.name COLLATE Latin1_General_100_BIN2=e.range_index COLLATE Latin1_General_100_BIN2
          AND i.is_disabled=0 AND i.has_filter=0 AND i.is_hypothetical=0 AND i.type IN(1,2)
          AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0))) OR NOT ((SELECT COUNT(*) FROM dbo.unit_compatibilities)=2
     AND NOT EXISTS(SELECT baseUnitId,sellingUnitId FROM OPENJSON(@manifest,'$.seedPairs') WITH(baseUnitId int,sellingUnitId int)
       EXCEPT SELECT base_unit_id,selling_unit_id FROM dbo.unit_compatibilities)
     AND NOT EXISTS(SELECT 1 FROM dbo.product_variants v JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id
       WHERE NOT EXISTS(SELECT 1 FROM dbo.unit_compatibilities c WHERE c.base_unit_id=v.base_unit_id AND c.selling_unit_id=vu.unit_id)))
        THROW 51967,'Compatibility table, trusted FK/index or exact pair reconciliation failed.',1;
    IF NOT ((SELECT COUNT(*) FROM dbo.product_variants)=12 AND (SELECT COUNT(*) FROM dbo.variant_units)=34
      AND NOT EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.units') WITH(id int,code nvarchar(24),max_decimals int) e
        WHERE NOT EXISTS(SELECT 1 FROM dbo.units u WHERE u.id=e.id AND u.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2 AND u.max_decimals=e.max_decimals))
      AND NOT EXISTS(SELECT v.base_unit_id,vu.unit_id,vu.base_factor,COUNT(*) FROM dbo.product_variants v JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id GROUP BY v.base_unit_id,vu.unit_id,vu.base_factor
        EXCEPT SELECT base_unit_id,selling_unit_id,base_factor,conversion_references FROM OPENJSON(@manifest,'$.conversionBaseline.observedFactors') WITH(base_unit_id int,selling_unit_id int,base_factor int,conversion_references int))
      AND NOT EXISTS(SELECT base_unit_id,selling_unit_id,base_factor,conversion_references FROM OPENJSON(@manifest,'$.conversionBaseline.observedFactors') WITH(base_unit_id int,selling_unit_id int,base_factor int,conversion_references int)
        EXCEPT SELECT v.base_unit_id,vu.unit_id,vu.base_factor,COUNT(*) FROM dbo.product_variants v JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id GROUP BY v.base_unit_id,vu.unit_id,vu.base_factor)
      AND NOT EXISTS(SELECT 1 FROM dbo.product_variants v WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=v.id AND vu.unit_id=v.base_unit_id AND vu.base_factor=1))
      AND NOT EXISTS(SELECT 1 FROM dbo.variant_units vu JOIN dbo.product_variants v ON v.id=vu.variant_id JOIN dbo.units b ON b.id=v.base_unit_id JOIN dbo.units s ON s.id=vu.unit_id
        WHERE vu.base_factor<=0 OR vu.base_factor % POWER(CONVERT(int,10),CASE WHEN s.max_decimals>b.max_decimals THEN s.max_decimals-b.max_decimals ELSE 0 END)<>0)
      AND NOT EXISTS(SELECT 1 FROM dbo.product_prices p WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=p.variant_id AND vu.unit_id=p.unit_id))
      AND NOT EXISTS(SELECT 1 FROM dbo.order_items i LEFT JOIN dbo.variant_units vu ON vu.variant_id=i.variant_id AND vu.unit_id=i.unit_id WHERE vu.id IS NULL
        OR ISNULL(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.baseFactor')),-1)<>vu.base_factor))
       OR @conversion_digest<>HASHBYTES('SHA2_256',(SELECT id,variant_id,unit_id,base_factor FROM dbo.variant_units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))
       OR @variant_digest<>HASHBYTES('SHA2_256',(SELECT id,base_unit_id FROM dbo.product_variants ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))
       THROW 51967,'Existing conversion/Variant references changed.',1;
    IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>43
       OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>74
       OR (SELECT COUNT(*) FROM dbo.permissions)<>53 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>64
       OR (SELECT COUNT(*) FROM dbo.role_permissions)<>77 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>31
       OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e WHERE e.action_id=52 AND e.entry_key=N'unit-compat-001.list.get'
       AND e.kind=N'REST' AND e.http_method=N'GET' AND e.route_template=N'/api/v1/staff/catalog/management/unit-compatibilities')
       OR NOT (EXISTS(SELECT 1 FROM sys.database_role_members rm
       JOIN sys.database_principals r ON r.principal_id=rm.role_principal_id
       JOIN sys.database_principals m ON m.principal_id=rm.member_principal_id
       WHERE r.name=N'ProductFlow_Runtime' AND r.type=N'R' AND m.name=N'ProductFlow_App')
       AND EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime')
         AND dp.class=1 AND dp.major_id=OBJECT_ID(N'dbo.units') AND dp.minor_id=0 AND dp.permission_name=N'SELECT' AND dp.state=N'G'))
       OR NOT ((SELECT COUNT(*) FROM sys.database_permissions WHERE class=1 AND major_id=OBJECT_ID(N'dbo.unit_compatibilities'))=1
       AND EXISTS(SELECT 1 FROM sys.database_permissions WHERE class=1 AND major_id=OBJECT_ID(N'dbo.unit_compatibilities') AND minor_id=0
         AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND permission_name=N'SELECT' AND state=N'G'))
       OR NOT (NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE class=1 AND major_id=OBJECT_ID(N'dbo.unit_compatibilities') AND permission_name IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP') AND state IN(N'G',N'W')))
       THROW 51967,'Registry, read privilege or exact physical scope differs.',1;
    IF EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.postModuleHashes') e
        CROSS APPLY(SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+e.[key],N'P')),NCHAR(13),N'')) AS definition) d
        CROSS APPLY(SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2 THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h
        WHERE ISNULL(h.actual_hash,'') COLLATE Latin1_General_100_BIN2<>e.value COLLATE Latin1_General_100_BIN2)
        THROW 51967,'Reviewed priorModuleHashes module definitions differ.',1;
    IF NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure'
        AND definition COLLATE Latin1_General_100_BIN2=@definition COLLATE Latin1_General_100_BIN2 AND is_disabled=0 AND is_not_trusted=0)
       THROW 51967,'Previously verified receipt constraint changed.',1;

    INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
    SELECT N'unit-compatibility.registryDeploy',N'applied',@now,
      (SELECT N'UNIT-COMPAT-DEP-01' AS approval,ORIGINAL_LOGIN() AS executionLogin,@manifest_hash AS manifestSha256,@backup_id AS backupSetId,
       JSON_QUERY((SELECT base_unit_id AS baseUnitId,selling_unit_id AS sellingUnitId FROM dbo.unit_compatibilities ORDER BY base_unit_id,selling_unit_id FOR JSON PATH)) AS seedPairs,
       JSON_QUERY(@manifest,'$.runtimeReadGrant') AS runtimeReadGrant,
       JSON_QUERY((SELECT id,entry_key AS entryKey FROM dbo.action_endpoints WHERE entry_key=N'unit-compat-001.list.get' FOR JSON PATH)) AS endpoints FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    DECLARE @audit int=CONVERT(int,SCOPE_IDENTITY()),@final_count int=@@TRANCOUNT,@final_state int=XACT_STATE();
    IF @final_count<>1 OR @final_state<>1 THROW 51968,'Compatibility deployment transaction is invalid.',1;
    COMMIT TRANSACTION;
    SELECT N'applied' AS outcome,@audit AS auditId,2 AS seededPairs,22 AS preservedNonbaseConversions,6 AS incomingUnitFkColumns;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
