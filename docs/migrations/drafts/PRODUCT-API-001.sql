-- PRODUCT-DEP-01 conditional deployment. Separate approval of the exact SQL and manifest is required.
-- Ordinary SSMS T-SQL mode; execute the complete batch once on ProductFlow_Dev after the recovery runbook.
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
DECLARE @manifest nvarchar(max)=N'{"approval":"PRODUCT-API-001","proposedExecutionApproval":"PRODUCT-DEP-01","mode":"EXECUTION_APPROVAL_PENDING","decisions":["PRODUCT-API-D01","PRODUCT-API-D02","PRODUCT-API-D03","PRODUCT-API-D04","PRODUCT-API-D05"],"target":{"instance":"c23018\\MYSQL","database":"ProductFlow_Dev","compatibilityLevel":160},"baseline":{"permissions":49,"actions":60,"rolePermissions":73,"endpoints":26},"post":{"permissions":52,"actions":63,"rolePermissions":76,"endpoints":29},"tables":42,"foreignKeysCount":72,"referenceIds":{"staff":101,"admin":201,"protectedNavigationRole":208,"createType":2,"updateType":3,"deleteType":4},"columns":[{"table_name":"product_variants","name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"table_name":"product_variants","name":"product_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"sku","type":"nvarchar","max_length":200,"collation_name":"Latin1_General_100_BIN2","is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"barcode","type":"nvarchar","max_length":200,"collation_name":"Latin1_General_100_BIN2","is_nullable":true,"is_identity":false},{"table_name":"product_variants","name":"name","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"active","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"base_unit_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"table_name":"products","name":"category_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"name","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"table_name":"products","name":"description","type":"nvarchar","max_length":-1,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"table_name":"products","name":"active","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"published","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"media_key","type":"nvarchar","max_length":520,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":true,"is_identity":false},{"table_name":"variant_units","name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"table_name":"variant_units","name":"variant_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"variant_units","name":"unit_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"variant_units","name":"base_factor","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false}],"foreignKeys":[{"name":"FK_inventory_batches_variant_id","parent_table":"inventory_batches","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_inventory_movements_variant_id","parent_table":"inventory_movements","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_order_items_product_id","parent_table":"order_items","parent_column":"product_id","referenced_table":"products","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_order_items_variant_id","parent_table":"order_items","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_prices_variant_id","parent_table":"product_prices","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_variants_base_unit_id","parent_table":"product_variants","parent_column":"base_unit_id","referenced_table":"units","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_variants_product_id","parent_table":"product_variants","parent_column":"product_id","referenced_table":"products","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_products_category_id","parent_table":"products","parent_column":"category_id","referenced_table":"product_categories","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_variant_units_unit_id","parent_table":"variant_units","parent_column":"unit_id","referenced_table":"units","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_variant_units_variant_id","parent_table":"variant_units","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0}],"indexes":[{"table_name":"product_variants","name":"PK_product_variants","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"id","key_ordinal":1},{"table_name":"product_variants","name":"UQ_product_variants_sku","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"sku","key_ordinal":1},{"table_name":"product_variants","name":"IX_product_variants_product_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"product_id","key_ordinal":1},{"table_name":"product_variants","name":"IX_product_variants_base_unit_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"base_unit_id","key_ordinal":1},{"table_name":"products","name":"PK_products","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"id","key_ordinal":1},{"table_name":"products","name":"IX_products_category_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"category_id","key_ordinal":1},{"table_name":"variant_units","name":"PK_variant_units","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"id","key_ordinal":1},{"table_name":"variant_units","name":"UQ_variant_units_variant_id_unit_id","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"variant_id","key_ordinal":1},{"table_name":"variant_units","name":"UQ_variant_units_variant_id_unit_id","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"unit_id","key_ordinal":2},{"table_name":"variant_units","name":"IX_variant_units_variant_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"variant_id","key_ordinal":1},{"table_name":"variant_units","name":"IX_variant_units_unit_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"unit_id","key_ordinal":1}],"checks":[{"table_name":"product_variants","name":"CK_product_variants_barcode_trim","definition":"(datalength([barcode])=datalength(Trim([barcode])))","is_disabled":false,"is_not_trusted":false},{"table_name":"product_variants","name":"CK_product_variants_sku_trim","definition":"(datalength([sku])=datalength(Trim([sku])))","is_disabled":false,"is_not_trusted":false},{"table_name":"variant_units","name":"CK_variant_units_factor","definition":"([base_factor]>(0))","is_disabled":false,"is_not_trusted":false}],"operations":[{"code":"catalog.products.create","label":"Create product","permissionTypeId":2,"method":"POST","entryKey":"product-api.create.post","route":"/api/v1/staff/catalog/management/products","procedureId":34,"procedure":"guarded.CreateProduct"},{"code":"catalog.products.update","label":"Edit product metadata","permissionTypeId":3,"method":"PATCH","entryKey":"product-api.update.patch","route":"/api/v1/staff/catalog/management/products/[id]","procedureId":35,"procedure":"guarded.EditProductMetadata"},{"code":"catalog.products.publish","label":"Set product publication","permissionTypeId":3,"method":"POST","entryKey":"product-api.publish.post","route":"/api/v1/staff/catalog/management/products/[id]/publication","procedureId":36,"procedure":"guarded.SetProductPublication"}],"priorExecuteGrants":["ActivateInvitation","ChangeRolePermissionAssignment","ChangeUserRoleAssignment","CompleteOwnPasswordChange","CompletePasswordSignIn","CreateCategory","CreateRole","CreateUnit","DeactivateAccount","DeactivateRole","EditCategoryMetadata","EditRoleMetadata","EditUnitMetadata","IssueChallenge","MoveCategorySubtree","ProvisionCustomer","ProvisionStaff","ReactivateAccount","ReadChallengeVerifier","ReadOperationReceipt","ReadOwnPasswordVerifier","ReadPasswordVerifier","RecordVerifiedRejection","RegisterCustomer","RemoveUnusedUnit","RenameAccount","RenewInvitation","ReplaceRecoveredCredential","ResolveSession","RestorePendingActivation","RevokeSession","RotateRefresh","SetSuperAdminFlag","VerifyChallenge"],"receiptConstraint":{"name":"CK_guarded_receipt_procedure","before":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33],"after":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36]},"receiptRead":{"before":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,27,28,29,30,31,32,33],"after":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,27,28,29,30,31,32,33,34,35,36]},"priorModuleHashes":{"CreateCategory":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53","EditCategoryMetadata":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455","MoveCategorySubtree":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED","RecordVerifiedRejection":"08DAF9FB9805288FAA0090DA5324886A89E2B97526AABC2FF22F9366A751E921","ReadOperationReceipt":"9488F6DFAFD8926FB43D51D19BFE4EFEB252AEB657D01E004FA7381DF3455C23","CreateUnit":"3CE3E55DE02F8CE40A20D3895F692497E0C4E67E8067E2582BD56995CAE0EB44","EditUnitMetadata":"1429F5EB6511C1C1E097BC0BB49C0C4C01046D45424EB7E1421A05C889088D59","RemoveUnusedUnit":"C30FF05FA8A509FFA7F1755231179C8726503B1A2A7861CD8A269C451351507C"},"postModuleHashes":{"CreateCategory":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53","EditCategoryMetadata":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455","MoveCategorySubtree":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED","RecordVerifiedRejection":"6E7DE845711C85A5A456F1AC5518D35DA6109D2F385C370803E5CB095F9D429A","ReadOperationReceipt":"9B47DAD32704E590BAC8388BBEBD6B061B48F2FC5E17F5CDB217DE26DB5C5A97","CreateUnit":"3CE3E55DE02F8CE40A20D3895F692497E0C4E67E8067E2582BD56995CAE0EB44","EditUnitMetadata":"1429F5EB6511C1C1E097BC0BB49C0C4C01046D45424EB7E1421A05C889088D59","RemoveUnusedUnit":"C30FF05FA8A509FFA7F1755231179C8726503B1A2A7861CD8A269C451351507C","CreateProduct":"FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243","EditProductMetadata":"12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512","SetProductPublication":"BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D"},"predecessor":{"artifact":"UNIT-API-001.sql","sqlSha256":"3f70b94b4448d84018afcfe99a769d85f59da3109fed313fe22e8c58e4d3d103","manifestSha256":"7372efd62353f349be95f733392dc9100c230369dc9254c1235d2bda16bbb4c8","auditAction":"unit-api.registryDeploy","technicalClosureRequired":true},"auditAction":"product-api.registryDeploy","titleMode":"LEGACY_ONLY","requestBytes":131072,"ownerUat":"DEFERRED","gated":["variant creation","variant conversion","product archive/restore","variant archive/restore","unit compatibility","localized titles","gallery"]}';
DECLARE @manifest_hash varchar(64)='120299a83e128f1a31fd6626eca996fb71e6c756bf0bef937d7d655f845726f8';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'PRODUCT_API_001_verified_backup_set_id'));
DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();
IF @starting_count<>0 OR @starting_state<>0 THROW 51960,'Owner session must have zero open transactions.',1;
IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
    OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
    OR COALESCE(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN(-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2<>ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2<>N'sa' COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'PRODUCT_API_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'PRODUCT_API_001_backup_verified')),0)<>1
    OR NOT EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    OR NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
    OR EXISTS(SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51960,'Product owner, target, transport or approval gate failed.',1;
-- Owner verifies the fresh backup file with CHECKSUM and certifies the current quiesced checkpoint.
IF NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>3008 AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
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
       OR (SELECT COUNT(*) FROM dbo.permissions)<>49 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>60 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>73 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>26
       OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'unit-api.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'7372efd62353f349be95f733392dc9100c230369dc9254c1235d2bda16bbb4c8' COLLATE Latin1_General_100_BIN2)
       OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=116 AND action_code=N'unit-api.registryDeploy' AND outcome=N'applied')
      OR NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND account_type_id=101 AND active=1)
      OR NOT EXISTS(SELECT 1 FROM dbo.account_types WHERE id=101 AND code=N'STAFF' AND is_system=1 AND active=1)
      OR EXISTS(SELECT id,code FROM (VALUES(2,N'CREATE'),(3,N'UPDATE'),(4,N'DELETE')) e(id,code) EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM dbo.permission_types WHERE is_active=1)
      OR NOT EXISTS(SELECT 1 FROM dbo.trusted_actions a JOIN dbo.permissions p ON p.id=a.permission_id JOIN dbo.role_permissions rp ON rp.permission_id=p.id
         WHERE a.code=N'catalog.management.read' AND p.code=a.code AND a.active=1 AND p.active=1 AND a.account_type_id=101 AND rp.role_id=201 AND rp.revoked_at IS NULL)
      OR EXISTS(SELECT 1 FROM dbo.role_permissions WHERE role_id=208)
      OR NOT EXISTS(SELECT 1 FROM sys.triggers WHERE parent_id=OBJECT_ID(N'dbo.role_menus') AND name=N'TR_role_menus_protected_navigation' AND is_disabled=0)
       OR EXISTS(SELECT 1 FROM dbo.permissions WHERE code LIKE N'catalog.products.%' OR code LIKE N'catalog.variants.%')
       OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code LIKE N'catalog.products.%' OR code LIKE N'catalog.variants.%')
       OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key LIKE N'product-api.%' OR (http_method IN(N'POST',N'PATCH',N'DELETE') AND route_template LIKE N'/api/v1/staff/catalog/management/products%'))
       OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'product-api.registryDeploy')
       OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id IN(34,35,36))
       OR EXISTS(SELECT 1 FROM sys.objects WHERE schema_id=SCHEMA_ID(N'guarded') AND name IN(N'CreateProduct',N'EditProductMetadata',N'SetProductPublication'))
       THROW 51962,'Reviewed primary baseline differs.',1;


    -- Match the reviewed physical columns, keys, constraints and supporting indexes.
    IF (SELECT COUNT(*) FROM sys.columns WHERE object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')))<>18
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.columns') WITH(table_name sysname,name sysname,type sysname,max_length int,collation_name sysname,is_nullable bit,is_identity bit) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'dbo.'+e.table_name)
           AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND TYPE_NAME(c.user_type_id) COLLATE Latin1_General_100_BIN2=e.type COLLATE Latin1_General_100_BIN2
           AND c.max_length=e.max_length AND ISNULL(c.collation_name,N'') COLLATE Latin1_General_100_BIN2=ISNULL(e.collation_name,N'') COLLATE Latin1_General_100_BIN2
           AND c.is_nullable=e.is_nullable AND c.is_identity=e.is_identity))
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE parent_object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')) OR referenced_object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')))<>10
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.foreignKeys') WITH(name sysname,parent_table sysname,parent_column sysname,referenced_table sysname,referenced_column sysname) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
           JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
           JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id
           WHERE f.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND f.parent_object_id=OBJECT_ID(N'dbo.'+e.parent_table)
           AND f.referenced_object_id=OBJECT_ID(N'dbo.'+e.referenced_table) AND pc.name COLLATE Latin1_General_100_BIN2=e.parent_column COLLATE Latin1_General_100_BIN2
           AND rc.name COLLATE Latin1_General_100_BIN2=e.referenced_column COLLATE Latin1_General_100_BIN2
           AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0))
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.indexes') WITH(table_name sysname,name sysname,column_name sysname,key_ordinal int,is_unique bit) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
           JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
           WHERE i.object_id=OBJECT_ID(N'dbo.'+e.table_name) AND i.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND c.name COLLATE Latin1_General_100_BIN2=e.column_name COLLATE Latin1_General_100_BIN2 AND ic.key_ordinal=e.key_ordinal
           AND i.is_unique=e.is_unique AND i.is_disabled=0 AND i.has_filter=0 AND i.ignore_dup_key=0 AND i.is_hypothetical=0))
       OR (SELECT COUNT(*) FROM sys.check_constraints WHERE parent_object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')))<>3
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.checks') WITH(table_name sysname,name sysname,definition nvarchar(max)) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.check_constraints c WHERE c.parent_object_id=OBJECT_ID(N'dbo.'+e.table_name)
           AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND c.definition COLLATE Latin1_General_100_BIN2=e.definition COLLATE Latin1_General_100_BIN2 AND c.is_disabled=0 AND c.is_not_trusted=0))
       OR OBJECT_ID(N'dbo.unit_compatibilities') IS NOT NULL
       THROW 51962,'Reviewed Product/Variant physical baseline differs.',1;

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
        AND ((dp.permission_name IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP') AND (dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded'))) OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'dbo.units'),OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units'),OBJECT_ID(N'dbo.product_categories'),OBJECT_ID(N'dbo.guarded_operation_receipts'),OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit')))))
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
    SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33) THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences=@differences OUTPUT;
    IF ISNULL(@differences,-1)<>0 THROW 51962,'Receipt SMALLINT allowlist differs.',1;

    ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
    ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure
        CHECK (procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26,27,28,29,30,31,32,33,34,35,36) OR procedure_id BETWEEN 14 AND 23);

    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.CreateProduct
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@category int,@name nvarchar(4000),@description nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 34,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.products.create'',N''catalog.products.create'',@now)=0
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @name IS NULL OR DATALENGTH(@name) NOT BETWEEN 2 AND 320 OR DATALENGTH(@name)<>DATALENGTH(TRIM(@whitespace FROM @name)) OR @description IS NULL OR DATALENGTH(@description)>32000 OR DATALENGTH(@description)<>DATALENGTH(TRIM(@whitespace FROM @description))
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF NOT EXISTS(SELECT 1 FROM dbo.product_categories WITH (HOLDLOCK) WHERE id=@category)
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    INSERT dbo.products(category_id,name,description,active,published,media_key) VALUES(@category,@name,@description,1,0,NULL);
    DECLARE @product int=CONVERT(int,SCOPE_IDENTITY());
    DECLARE @delta nvarchar(max)=(SELECT @product AS productId,@category AS categoryId,@name AS name FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.products.create'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 34,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@product;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@product AS resource_id;
END;';

    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.EditProductMetadata
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@product int,@expected_state varchar(64),@category int,@name nvarchar(4000),@description nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 35,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.products.update'',N''catalog.products.update'',@now)=0
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @name IS NULL OR DATALENGTH(@name) NOT BETWEEN 2 AND 320 OR DATALENGTH(@name)<>DATALENGTH(TRIM(@whitespace FROM @name)) OR (DATALENGTH(@description)>32000 OR DATALENGTH(@description)<>DATALENGTH(TRIM(@whitespace FROM @description)))
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@old_category int,@old_name nvarchar(160),@old_description nvarchar(max);
    SELECT @old_category=p.category_id,@old_name=p.name,@old_description=p.description,@state=CONVERT(varchar(64), HASHBYTES(''SHA2_256'',
          (SELECT p.id AS id,p.category_id AS categoryId,p.name AS name,p.description AS description,p.active AS active,p.published AS published
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.products p WITH (XLOCK,HOLDLOCK,INDEX(PK_products)) WHERE p.id=@product;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @expected_state IS NULL OR @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF NOT EXISTS(SELECT 1 FROM dbo.product_categories WITH (HOLDLOCK) WHERE id=@category)
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    UPDATE dbo.products SET category_id=@category,name=@name,description=COALESCE(@description,description) WHERE id=@product;
    IF @@ROWCOUNT<>1 THROW 51966,''Product metadata edit affected an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @product AS productId,@old_category AS beforeCategoryId,@category AS afterCategoryId,@old_name AS beforeName,@name AS afterName,
      CONVERT(bit,CASE WHEN @description IS NOT NULL AND (DATALENGTH(@description)<>DATALENGTH(@old_description) OR @description COLLATE Latin1_General_100_BIN2<>@old_description COLLATE Latin1_General_100_BIN2) THEN 1 ELSE 0 END) AS descriptionChanged FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.products.update'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 35,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@product;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@product AS resource_id;
END;';

    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.SetProductPublication
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@product int,@expected_state varchar(64),@published bit
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 36,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
        OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
        OR guarded.StaffAction(@actor,N''catalog.products.publish'',N''catalog.products.publish'',@now)=0
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    IF @published IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@active bit,@old_published bit;
    SELECT @active=p.active,@old_published=p.published,@state=CONVERT(varchar(64), HASHBYTES(''SHA2_256'',
          (SELECT p.id AS id,p.category_id AS categoryId,p.name AS name,p.description AS description,p.active AS active,p.published AS published
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.products p WITH (XLOCK,HOLDLOCK,INDEX(PK_products)) WHERE p.id=@product;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @expected_state IS NULL OR @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF @published=1 AND @active=0 BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    UPDATE dbo.products SET published=@published WHERE id=@product;
    IF @@ROWCOUNT<>1 THROW 51966,''Product publication affected an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @product AS productId,@old_published AS beforePublished,@published AS afterPublished FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES(@actor,N''catalog.products.publish'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 36,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@product;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@product AS resource_id;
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
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move''),(31,N''catalog.units.create''),(32,N''catalog.units.update''),(33,N''catalog.units.remove''),(34,N''catalog.products.create''),(35,N''catalog.products.update''),(36,N''catalog.products.publish'')) actions(id,code)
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
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30,31,32,33,34,35,36) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';

    DECLARE @definitions TABLE(code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,label nvarchar(100),permission_type_id int,entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2,http_method nvarchar(8),route_template nvarchar(300));
    INSERT @definitions SELECT code,label,permission_type_id,entry_key,http_method,route_template FROM OPENJSON(@manifest,'$.operations') WITH(code nvarchar(100),label nvarchar(100),permission_type_id int '$.permissionTypeId',entry_key nvarchar(150) '$.entryKey',http_method nvarchar(8) '$.method',route_template nvarchar(300) '$.route');
    DECLARE @permissions TABLE(id int,code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
    DECLARE @actions TABLE(id int,code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
    DECLARE @now datetime2=SYSUTCDATETIME();
    INSERT dbo.permissions(permission_type_id,code,label,description,active) OUTPUT inserted.id,inserted.code INTO @permissions SELECT permission_type_id,code,label,label,1 FROM @definitions;
    INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) OUTPUT inserted.id,inserted.code INTO @actions SELECT code,id,101,1,N'PRODUCT-API-001' FROM @permissions;
    INSERT dbo.role_permissions(role_id,permission_id,granted_at) SELECT 201,id,@now FROM @permissions;
    INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) SELECT a.id,N'REST',d.route_template,d.http_method,d.entry_key FROM @definitions d JOIN @actions a ON a.code=d.code;

    GRANT EXECUTE ON OBJECT::guarded.CreateProduct TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.EditProductMetadata TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.SetProductPublication TO [ProductFlow_GuardedExecutor];
    INSERT @expected_grants VALUES (N'CreateProduct'),(N'EditProductMetadata'),(N'SetProductPublication');
    IF EXISTS(SELECT 1 FROM @expected_grants e WHERE NOT EXISTS(SELECT 1 FROM sys.database_permissions dp
        WHERE dp.grantee_principal_id=@executor_id AND dp.class=1 AND dp.minor_id=0 AND dp.state=N'G'
          AND dp.permission_name=N'EXECUTE' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        OR EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.grantee_principal_id=@executor_id AND dp.permission_name=N'EXECUTE'
          AND NOT EXISTS(SELECT 1 FROM @expected_grants e WHERE dp.class=1 AND dp.minor_id=0 AND dp.state=N'G' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        THROW 51967,'Guarded EXECUTE inventory differs.',1;
    IF EXISTS(SELECT 1 FROM sys.database_permissions dp
      WHERE dp.grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),@executor_id,DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')) AND dp.state IN(N'G',N'W')
        AND ((dp.permission_name IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP') AND (dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded'))) OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'dbo.units'),OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units'),OBJECT_ID(N'dbo.product_categories'),OBJECT_ID(N'dbo.guarded_operation_receipts'),OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit')))))
          OR (dp.permission_name=N'EXECUTE' AND (dp.class=0 OR (dp.class=3 AND dp.major_id=SCHEMA_ID(N'guarded'))))))
      THROW 51967,'Unexpected scoped direct write or broad EXECUTE grant.',1;

    IF (SELECT COUNT(*) FROM @permissions)<>3 OR (SELECT COUNT(*) FROM @actions)<>3
       OR (SELECT COUNT(*) FROM dbo.permissions)<>52 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>63 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>76 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>29
       OR EXISTS (SELECT 1 FROM @definitions d WHERE NOT EXISTS(
          SELECT 1 FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id
          JOIN dbo.role_permissions rp ON rp.permission_id=p.id JOIN dbo.action_endpoints ep ON ep.action_id=a.id
          WHERE p.code COLLATE Latin1_General_100_BIN2=d.code COLLATE Latin1_General_100_BIN2
            AND a.code COLLATE Latin1_General_100_BIN2=d.code COLLATE Latin1_General_100_BIN2 AND p.permission_type_id=d.permission_type_id AND p.active=1
            AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'PRODUCT-API-001' AND rp.role_id=201 AND rp.revoked_at IS NULL
            AND ep.kind=N'REST' AND ep.entry_key COLLATE Latin1_General_100_BIN2=d.entry_key COLLATE Latin1_General_100_BIN2
            AND ep.http_method COLLATE Latin1_General_100_BIN2=d.http_method COLLATE Latin1_General_100_BIN2 AND ep.route_template COLLATE Latin1_General_100_BIN2=d.route_template COLLATE Latin1_General_100_BIN2))
       OR EXISTS(SELECT 1 FROM dbo.role_permissions rp JOIN @permissions p ON p.id=rp.permission_id WHERE rp.role_id<>201 OR rp.revoked_at IS NOT NULL)
       OR EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.class=1 AND dp.major_id IN(OBJECT_ID(N'guarded.CreateProduct'),OBJECT_ID(N'guarded.EditProductMetadata'),OBJECT_ID(N'guarded.SetProductPublication')) AND NOT(dp.grantee_principal_id=@executor_id AND dp.minor_id=0 AND dp.state=N'G' AND dp.permission_name=N'EXECUTE'))
       THROW 51967,'Registry or grant reconciliation failed.',1;

    SET @definition=NULL; SET @trusted=0; SET @differences=NULL;
    SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
    FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure';
    SET @tokens=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
    SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
    IF @trusted<>1 OR @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
        THROW 51962,'Receipt constraint is not trusted or reviewable.',1;
    SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36) THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences=@differences OUTPUT;
    IF ISNULL(@differences,-1)<>0 THROW 51962,'Receipt SMALLINT allowlist differs.',1;

    IF EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.postModuleHashes') e
        CROSS APPLY(SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+e.[key],N'P')),NCHAR(13),N'')) AS definition) d
        CROSS APPLY(SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2 THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h
        WHERE ISNULL(h.actual_hash,'') COLLATE Latin1_General_100_BIN2<>e.value COLLATE Latin1_General_100_BIN2)
        THROW 51967,'Reviewed postModuleHashes module definitions differ.',1;

    INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
    SELECT N'product-api.registryDeploy',N'applied',@now,(SELECT ORIGINAL_LOGIN() AS executionLogin,N'PRODUCT-API-001' AS approval,@manifest_hash AS manifestSha256,@backup_id AS backupSetId,
      JSON_QUERY((SELECT id,code FROM @permissions ORDER BY code FOR JSON PATH)) AS permissions,
      JSON_QUERY((SELECT id,code FROM @actions ORDER BY code FOR JSON PATH)) AS actions,
      JSON_QUERY((SELECT rp.id,rp.role_id AS roleId,p.code FROM dbo.role_permissions rp JOIN @permissions p ON p.id=rp.permission_id ORDER BY p.code FOR JSON PATH)) AS rolePermissions,
      JSON_QUERY((SELECT e.id,e.entry_key AS entryKey FROM dbo.action_endpoints e JOIN @actions a ON a.id=e.action_id ORDER BY e.entry_key FOR JSON PATH)) AS endpoints FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    DECLARE @audit int=CONVERT(int,SCOPE_IDENTITY()),@final_count int=@@TRANCOUNT,@final_state int=XACT_STATE();
    IF @final_count<>1 OR @final_state<>1 THROW 51968,'Product deployment transaction is invalid.',1;
    COMMIT TRANSACTION;
    SELECT N'applied' AS outcome,@audit AS auditId,@trusted AS receiptConstraintTrusted,@differences AS receiptConstraintDifferences;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
