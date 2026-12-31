-- VARIANT-LIFECYCLE-001 exact owner-approved lifecycle deployment; ordinary SSMS.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @manifest_hash varchar(64)='e38c4ea96fbe08c8f5d0b7cda0ee298bd5780309feb61d9e783ae79fe1074fba';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'VARIANT_LIFECYCLE_001_verified_backup_set_id'));
DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();
IF @starting_count<>0 OR @starting_state<>0
   OR DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
   OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
   OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1
   OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2<>N'sa' COLLATE Latin1_General_100_BIN2
   OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2<>ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
   OR NOT EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
   OR NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
   OR EXISTS(SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
  THROW 51990,'VARIANT-LIFECYCLE-001 target or owner gate failed.',1;
IF ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'VARIANT_LIFECYCLE_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
   OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'VARIANT_LIFECYCLE_001_backup_verified')),0)<>1
   OR NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>4017
      AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
      AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
  THROW 51991,'VARIANT-LIFECYCLE-001 exact approval or verified backup prerequisite failed.',1;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;
IF (SELECT COUNT(*) FROM dbo.permissions)<>72 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>83
 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>101 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>52
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>127
 THROW 51992,'Lifecycle registry or restricted grant baseline differs.',1;
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo'))<>48
 OR (SELECT COUNT(*) FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id WHERE t.schema_id=SCHEMA_ID(N'dbo'))<>335
 THROW 51992,'Lifecycle business schema count differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.products') AND name=N'deleted_at' AND TYPE_NAME(user_type_id)=N'datetime2' AND scale=7 AND is_nullable=1)
 OR NOT EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.products') AND name=N'deleted_by' AND TYPE_NAME(user_type_id)=N'int' AND is_nullable=1)
 OR NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id WHERE f.name=N'FK_products_deleted_by' AND f.parent_object_id=OBJECT_ID(N'dbo.products') AND f.referenced_object_id=OBJECT_ID(N'dbo.users') AND COL_NAME(fc.parent_object_id,fc.parent_column_id)=N'deleted_by' AND COL_NAME(fc.referenced_object_id,fc.referenced_column_id)=N'id' AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0)
 OR NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.products') AND name=N'CK_products_archive_state' AND is_disabled=0 AND is_not_trusted=0)
 OR NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id WHERE i.object_id=OBJECT_ID(N'dbo.products') AND i.name=N'IX_products_deleted_by' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'deleted_by')
 THROW 51994,'Product archive provenance schema differs.',1;
EXEC sys.sp_executesql N'IF EXISTS(SELECT 1 FROM dbo.products WHERE deleted_at IS NOT NULL OR deleted_by IS NOT NULL) THROW 51997,''Product archive provenance unexpectedly populated.'',1;';
DECLARE @pre_archive_definition nvarchar(max),@pre_archive_differences int,@pre_archive_comparison nvarchar(max);
SELECT @pre_archive_definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.products') AND name=N'CK_products_archive_state' AND is_disabled=0 AND is_not_trusted=0;
SET @pre_archive_comparison=N'SELECT @difference=SUM(CASE WHEN CASE WHEN ('+@pre_archive_definition+N') THEN 1 ELSE 0 END <> CASE WHEN (d=0 AND u=0) OR (d=1 AND u=1 AND active=0 AND published=0) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM (VALUES(0),(1)) x(d) CROSS JOIN (VALUES(0),(1)) y(u) CROSS JOIN (VALUES(CONVERT(bit,0)),(CONVERT(bit,1))) a(active) CROSS JOIN (VALUES(CONVERT(bit,0)),(CONVERT(bit,1))) p(published) CROSS APPLY(SELECT CASE WHEN d=1 THEN CONVERT(datetime2(7),N''2000-01-01'') ELSE NULL END deleted_at,CASE WHEN u=1 THEN CONVERT(int,1) ELSE NULL END deleted_by) v;';
EXEC sys.sp_executesql @pre_archive_comparison,N'@difference int OUTPUT',@difference=@pre_archive_differences OUTPUT;
IF ISNULL(@pre_archive_differences,-1)<>0 THROW 51994,'Product archive CHECK truth table differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.product_variants') AND i.name=N'IX_product_variants_product_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'product_id') THROW 51992,'Required lifecycle index differs: IX_product_variants_product_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.inventory_batches') AND i.name=N'IX_inventory_batches_variant_id_received_at_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'variant_id') THROW 51992,'Required lifecycle index differs: IX_inventory_batches_variant_id_received_at_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.seller_allocations') AND i.name=N'IX_seller_allocations_batch_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'batch_id') THROW 51992,'Required lifecycle index differs: IX_seller_allocations_batch_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.order_items') AND i.name=N'IX_order_items_product_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'product_id') THROW 51992,'Required lifecycle index differs: IX_order_items_product_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.order_items') AND i.name=N'IX_order_items_variant_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'variant_id') THROW 51992,'Required lifecycle index differs: IX_order_items_variant_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND i.name=N'PK_unit_compatibilities' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'base_unit_id') THROW 51992,'Required lifecycle index differs: PK_unit_compatibilities.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.variant_units') AND i.name=N'UQ_variant_units_variant_id_unit_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'variant_id') THROW 51992,'Required lifecycle index differs: UQ_variant_units_variant_id_unit_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.inventory_stock_operations') AND i.name=N'UX_inventory_stock_complete' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'kind') THROW 51992,'Required lifecycle index differs: UX_inventory_stock_complete.',1;
IF (SELECT COUNT(*) FROM sys.foreign_keys WHERE name IN(N'FK_central_batch',N'FK_inventory_batches_supplier',N'FK_inventory_batches_variant_id',N'FK_order_items_product_id',N'FK_order_items_revision_id',N'FK_order_items_unit_id',N'FK_order_items_variant_id',N'FK_order_revisions_customer_id',N'FK_order_revisions_order_id',N'FK_product_variants_base_unit_id',N'FK_product_variants_product_id',N'FK_products_category_id',N'FK_seller_allocations_batch_id',N'FK_seller_allocations_seller_id',N'FK_unit_compatibilities_base_unit_id',N'FK_unit_compatibilities_selling_unit_id',N'FK_variant_units_unit_id',N'FK_variant_units_variant_id') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0)<>18 THROW 51992,'Reference safeguard inventory differs.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=384 AND action_code=N'inventory-adjust.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'4af95becf7c9229056fcfbe943d1e7b3ea6122a6e5916b8923953638afeaa313' COLLATE Latin1_General_100_BIN2)
 OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'))
 OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
 OR NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND active=1 AND account_type_id=101)
 OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=3 AND code=N'UPDATE' AND is_active=1)
 OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=4 AND code=N'DELETE' AND is_active=1)
 OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'variant-lifecycle.registryDeploy')
 THROW 51992,'Lifecycle predecessor, owner role or initial execution state differs.',1;
IF (SELECT CASE WHEN COUNT(*)=1 AND MAX(id)=385 THEN 1 ELSE 0 END FROM dbo.authorization_audit WHERE action_code=N'product-lifecycle.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'1f58bde40fb7b4b9351359b5063745aaa652cc78d768188f13154ee113e02da1' COLLATE Latin1_General_100_BIN2 AND TRY_CONVERT(int,JSON_VALUE(safe_delta,'$.backupSetId'))<@backup_id)<>1
 THROW 51992,'Exact Product lifecycle dependency or recovery sequence missing.',1;
IF EXISTS(SELECT 1 FROM dbo.permissions WHERE code=N'catalog.variants.archive') OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code=N'catalog.variants.archive') OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key=N'lifecycle.variants.archive.post') OR OBJECT_ID(N'guarded.ArchiveVariant',N'P') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id=51) THROW 51992,'Existing or partial lifecycle execution.',1;
IF EXISTS(SELECT 1 FROM dbo.permissions WHERE code=N'catalog.variants.restore') OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code=N'catalog.variants.restore') OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key=N'lifecycle.variants.restore.post') OR OBJECT_ID(N'guarded.RestoreVariant',N'P') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id=52) THROW 51992,'Existing or partial lifecycle execution.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F7F8CE69A976C04F3A529E86B4F52A570C2073C74B1DBAC69433EA3FDEBE3D38' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'E0C1C347DD969EA2DDE79E7666C4F45753D3586314CD65458AA4B948E591A87C' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.AdjustInventoryStock')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C7EB560A4678F4292C0AA5497E47D02B410C24E06252377FB7398228D6AF1892' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: AdjustInventoryStock.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditProductMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditProductMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.SetProductPublication')))),2),'') COLLATE Latin1_General_100_BIN2<>N'BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: SetProductPublication.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'99E8787A102F11B260265CE27A3A2C85DCFA8A28A58A19F7BADB102AEE9D7CE6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantUnits')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1899B7B116A09E78534DB5CE4F18B7E56A1581C817E7EBFEA9CCB95CAE48A6E8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantUnits.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditUnitMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditUnitMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RemoveUnusedUnit')))),2),'') COLLATE Latin1_General_100_BIN2<>N'731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RemoveUnusedUnit.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'5725ABA19ACF5BF4444B366E9269994886FC683E49D93697B2024E075AD28BA5' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1ADCAE7AF729C02FFFA52A471F7F155BF20FE8A3AD421DA4F29593FFF4B2F71C' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreProduct.',1;
DECLARE @pre_definition nvarchar(max),@pre_differences int,@pre_comparison nvarchar(max);
SELECT @pre_definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @pre_definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @pre_comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@pre_definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @pre_comparison,N'@differences int OUTPUT',@differences=@pre_differences OUTPUT;
IF ISNULL(@pre_differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DECLARE @before table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @before VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'seller_allocations',HASHBYTES('SHA2_256',(SELECT * FROM dbo.seller_allocations ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_movements',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_movements ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_variants',HASHBYTES('SHA2_256',(SELECT * FROM dbo.product_variants ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'variant_units',HASHBYTES('SHA2_256',(SELECT * FROM dbo.variant_units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_prices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.product_prices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'orders',HASHBYTES('SHA2_256',(SELECT * FROM dbo.orders ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'order_revisions',HASHBYTES('SHA2_256',(SELECT * FROM dbo.order_revisions ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'order_items',HASHBYTES('SHA2_256',(SELECT * FROM dbo.order_items ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'invoices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.invoices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'suppliers',HASHBYTES('SHA2_256',(SELECT * FROM dbo.suppliers ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'central_batch_balances',HASHBYTES('SHA2_256',(SELECT * FROM dbo.central_batch_balances ORDER BY batch_id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_stock_operations',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_stock_operations ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_stock_postings',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_stock_postings ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'products',HASHBYTES('SHA2_256',(SELECT id,category_id,name,description,active,published,media_key FROM dbo.products ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'units',HASHBYTES('SHA2_256',(SELECT * FROM dbo.units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'unit_compatibilities',HASHBYTES('SHA2_256',(SELECT * FROM dbo.unit_compatibilities ORDER BY base_unit_id,selling_unit_id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_categories',HASHBYTES('SHA2_256',(SELECT id,code,label,parent_id,hierarchy_path.ToString() AS hierarchy_path FROM dbo.product_categories ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
DECLARE @inventory_expected table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @inventory_expected SELECT j.table_name,TRY_CONVERT(binary(32),j.sha256,2) FROM dbo.authorization_audit a CROSS APPLY OPENJSON(a.safe_delta,'$.businessDigests') WITH(table_name sysname,sha256 varchar(64)) j WHERE a.id=384 AND a.action_code=N'inventory-adjust.registryDeploy';
IF EXISTS(SELECT * FROM @before WHERE table_name IN(N'inventory_batches',N'seller_allocations',N'inventory_movements',N'product_variants',N'variant_units',N'product_prices',N'orders',N'order_revisions',N'order_items',N'invoices',N'suppliers',N'central_batch_balances',N'inventory_stock_operations',N'inventory_stock_postings') EXCEPT SELECT * FROM @inventory_expected)
 OR EXISTS(SELECT * FROM @inventory_expected EXCEPT SELECT * FROM @before WHERE table_name IN(N'inventory_batches',N'seller_allocations',N'inventory_movements',N'product_variants',N'variant_units',N'product_prices',N'orders',N'order_revisions',N'order_items',N'invoices',N'suppliers',N'central_batch_balances',N'inventory_stock_operations',N'inventory_stock_postings'))
 OR NOT EXISTS(SELECT 1 FROM @before WHERE table_name=N'products' AND CONVERT(varchar(64),digest,2) COLLATE Latin1_General_100_BIN2=N'14DC24B71D00C36003C73C1E3617B37D2CB5A5EC07F67F345BA2CAFCEFF43133' COLLATE Latin1_General_100_BIN2)
 THROW 51997,'Inventory or Product business checkpoint differs.',1;
DECLARE @product_expected table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @product_expected SELECT j.table_name,TRY_CONVERT(binary(32),j.sha256,2) FROM dbo.authorization_audit a CROSS APPLY OPENJSON(a.safe_delta,'$.businessDigests') WITH(table_name sysname,sha256 varchar(64)) j WHERE a.id=385 AND a.action_code=N'product-lifecycle.registryDeploy' AND a.outcome=N'applied';
IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @product_expected) OR EXISTS(SELECT * FROM @product_expected EXCEPT SELECT * FROM @before) THROW 51997,'Product lifecycle predecessor business checkpoint differs.',1;
DECLARE @grant_before TABLE(grantee_principal_id int,class tinyint,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grant_before SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure CHECK(procedure_id IN(1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52));
EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.ArchiveVariant
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@variant int,@expected_state varchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    -- The exclusive authorization boundary serializes with Order''s shared boundary and all guarded stock writes.
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 51,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
       OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
       OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
       OR guarded.StaffAction(@actor,N''catalog.variants.archive'',N''catalog.variants.archive'',@now)=0
        BEGIN SELECT 1 contract_version,3 outcome,N''FORBIDDEN'' reason; RETURN; END;
    IF @variant IS NULL OR @variant<=0 OR @expected_state IS NULL OR DATALENGTH(@expected_state)<>64
       OR @expected_state COLLATE Latin1_General_100_BIN2 LIKE ''%[^0-9A-F]%''
        BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
    DECLARE @product int,@base int,@active bit,@parent_active bit,@parent_deleted_at datetime2(7),@parent_deleted_by int,@state varchar(64);
    SELECT @product=product_id,@base=base_unit_id FROM dbo.product_variants WHERE id=@variant;
    IF @product IS NULL OR @base IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''NOT_FOUND'' reason; RETURN; END;
    SELECT @parent_active=active,@parent_deleted_at=deleted_at,@parent_deleted_by=deleted_by FROM dbo.products WITH(UPDLOCK,HOLDLOCK,INDEX(PK_products)) WHERE id=@product;
    SELECT @active=v.active,@state=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',
        (SELECT v.id AS id,v.product_id AS productId,v.sku AS sku,v.name AS name,v.barcode AS barcode,v.active AS active,v.base_unit_id AS baseUnitId,
          JSON_QUERY((SELECT vu.unit_id AS unitId,vu.base_factor AS baseFactor FROM dbo.variant_units vu WITH(HOLDLOCK) WHERE vu.variant_id=v.id ORDER BY vu.unit_id FOR JSON PATH,INCLUDE_NULL_VALUES)) AS sellingUnits
          FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES)),2)
      FROM dbo.product_variants v WITH(XLOCK,HOLDLOCK,INDEX(PK_product_variants)) WHERE v.id=@variant AND v.product_id=@product AND v.base_unit_id=@base;
    IF @state IS NULL OR @parent_active IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''NOT_FOUND'' reason; RETURN; END;
    IF @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2 BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
    IF @active<>1 BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
    IF NOT EXISTS(SELECT 1 FROM dbo.inventory_stock_operations WITH(HOLDLOCK) WHERE kind=N''BASELINE_COMPLETE'')
       OR EXISTS(SELECT 1 FROM dbo.inventory_batches b WITH(UPDLOCK,HOLDLOCK,INDEX(IX_inventory_batches_variant_id_received_at_id))
          LEFT JOIN dbo.central_batch_balances c WITH(UPDLOCK,HOLDLOCK) ON c.batch_id=b.id WHERE b.variant_id=@variant AND (c.batch_id IS NULL OR c.remaining<>0))
       OR EXISTS(SELECT 1 FROM dbo.inventory_batches b WITH(UPDLOCK,HOLDLOCK,INDEX(IX_inventory_batches_variant_id_received_at_id))
          JOIN dbo.seller_allocations a WITH(UPDLOCK,HOLDLOCK,INDEX(IX_seller_allocations_batch_id)) ON a.batch_id=b.id WHERE b.variant_id=@variant AND a.remaining<>0)
       OR EXISTS(SELECT 1 FROM dbo.order_items oi WITH(UPDLOCK,HOLDLOCK,INDEX(IX_order_items_variant_id))
          JOIN dbo.order_revisions r WITH(HOLDLOCK) ON r.id=oi.revision_id JOIN dbo.orders o WITH(HOLDLOCK) ON o.id=r.order_id
          WHERE oi.variant_id=@variant AND o.status COLLATE Latin1_General_100_BIN2 NOT IN(N''COMPLETED'',N''CANCELLED''))
        BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
    UPDATE dbo.product_variants SET active=0 WHERE id=@variant;
    IF @@ROWCOUNT<>1 THROW 51966,''Lifecycle transition changed an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @variant AS variantId,@product AS productId,@active AS beforeActive,CONVERT(bit,0) AS afterActive FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      VALUES(@actor,N''catalog.variants.archive'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 51,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@variant;
    SELECT 1 contract_version,1 outcome,N''OK'' reason,@variant resource_id;
END;';
EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.RestoreVariant
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@variant int,@expected_state varchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    -- The exclusive authorization boundary serializes with Order''s shared boundary and all guarded stock writes.
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 52,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
       OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
       OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
       OR guarded.StaffAction(@actor,N''catalog.variants.restore'',N''catalog.variants.restore'',@now)=0
        BEGIN SELECT 1 contract_version,3 outcome,N''FORBIDDEN'' reason; RETURN; END;
    IF @variant IS NULL OR @variant<=0 OR @expected_state IS NULL OR DATALENGTH(@expected_state)<>64
       OR @expected_state COLLATE Latin1_General_100_BIN2 LIKE ''%[^0-9A-F]%''
        BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
    DECLARE @product int,@base int,@active bit,@parent_active bit,@parent_deleted_at datetime2(7),@parent_deleted_by int,@state varchar(64);
    SELECT @product=product_id,@base=base_unit_id FROM dbo.product_variants WHERE id=@variant;
    IF @product IS NULL OR @base IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''NOT_FOUND'' reason; RETURN; END;
    -- Match the ascending Unit-key order of conversion maintenance before acquiring Product/Variant locks.
    DECLARE @held TABLE(id int PRIMARY KEY,max_decimals int NULL);
    INSERT @held(id) SELECT unit_id FROM dbo.variant_units WHERE variant_id=@variant UNION SELECT @base;
    DECLARE @unit_id int=(SELECT MIN(id) FROM @held),@scale int;
    WHILE @unit_id IS NOT NULL
    BEGIN
      SET @scale=NULL;
      SELECT @scale=max_decimals FROM dbo.units WITH(XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE id=@unit_id;
      IF @scale IS NULL OR @scale NOT BETWEEN 0 AND 3 BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
      UPDATE @held SET max_decimals=@scale WHERE id=@unit_id;
      SELECT @unit_id=MIN(id) FROM @held WHERE id>@unit_id;
    END;
    SELECT @parent_active=active,@parent_deleted_at=deleted_at,@parent_deleted_by=deleted_by FROM dbo.products WITH(UPDLOCK,HOLDLOCK,INDEX(PK_products)) WHERE id=@product;
    SELECT @active=v.active,@state=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',
        (SELECT v.id AS id,v.product_id AS productId,v.sku AS sku,v.name AS name,v.barcode AS barcode,v.active AS active,v.base_unit_id AS baseUnitId,
          JSON_QUERY((SELECT vu.unit_id AS unitId,vu.base_factor AS baseFactor FROM dbo.variant_units vu WITH(HOLDLOCK) WHERE vu.variant_id=v.id ORDER BY vu.unit_id FOR JSON PATH,INCLUDE_NULL_VALUES)) AS sellingUnits
          FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES)),2)
      FROM dbo.product_variants v WITH(XLOCK,HOLDLOCK,INDEX(PK_product_variants)) WHERE v.id=@variant AND v.product_id=@product AND v.base_unit_id=@base;
    IF @state IS NULL OR @parent_active IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''NOT_FOUND'' reason; RETURN; END;
    IF @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2 BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
    IF @active<>0 OR @parent_active<>1 OR @parent_deleted_at IS NOT NULL OR @parent_deleted_by IS NOT NULL BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
    DECLARE @current TABLE(unit_id int PRIMARY KEY,base_factor int NOT NULL);
    INSERT @current SELECT unit_id,base_factor FROM dbo.variant_units WITH(UPDLOCK,HOLDLOCK,INDEX(UQ_variant_units_variant_id_unit_id)) WHERE variant_id=@variant;
    DECLARE @base_scale int=(SELECT max_decimals FROM @held WHERE id=@base);
    IF @base_scale IS NULL
       OR NOT EXISTS(SELECT 1 FROM @current WHERE unit_id=@base AND base_factor=1)
       OR EXISTS(SELECT 1 FROM @current c LEFT JOIN @held h ON h.id=c.unit_id
          WHERE h.id IS NULL OR c.base_factor<=0
             OR c.base_factor % POWER(CONVERT(int,10),CASE WHEN h.max_decimals>@base_scale THEN h.max_decimals-@base_scale ELSE 0 END)<>0)
       OR EXISTS(SELECT 1 FROM @current d WHERE d.unit_id<>@base AND NOT EXISTS(SELECT 1 FROM dbo.unit_compatibilities c WITH(UPDLOCK,HOLDLOCK,INDEX(PK_unit_compatibilities)) WHERE c.base_unit_id=@base AND c.selling_unit_id=d.unit_id))
       OR EXISTS(SELECT 1 FROM dbo.product_prices p WITH(HOLDLOCK) WHERE p.variant_id=@variant AND NOT EXISTS(SELECT 1 FROM @current c WHERE c.unit_id=p.unit_id))
        BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
    UPDATE dbo.product_variants SET active=1 WHERE id=@variant;
    IF @@ROWCOUNT<>1 THROW 51966,''Lifecycle transition changed an unexpected row count.'',1;
    DECLARE @delta nvarchar(max)=(SELECT @variant AS variantId,@product AS productId,@active AS beforeActive,CONVERT(bit,1) AS afterActive FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      VALUES(@actor,N''catalog.variants.restore'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 52,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@variant;
    SELECT 1 contract_version,1 outcome,N''OK'' reason,@variant resource_id;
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
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move''),(31,N''catalog.units.create''),(32,N''catalog.units.update''),(33,N''catalog.units.remove''),(34,N''catalog.products.create''),(35,N''catalog.products.update''),(36,N''catalog.products.publish''),(37,N''catalog.variants.update''),(38,N''catalog.variants.create''),(39,N''catalog.variants.units.update''),(40,N''catalog.prices.create''),(41,N''catalog.prices.update''),(42,N''catalog.prices.remove''),(43,N''catalog.suppliers.create''),(44,N''catalog.suppliers.update''),(45,N''catalog.suppliers.archive''),(46,N''catalog.suppliers.restore''),(47,N''inventory.batches.create''),(48,N''inventory.adjustments.create''),(49,N''catalog.products.archive''),(50,N''catalog.products.restore''),(51,N''catalog.variants.archive''),(52,N''catalog.variants.restore'')) actions(id,code)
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
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';
DECLARE @permission_id int,@action_id int;
INSERT dbo.permissions(permission_type_id,code,label,description,active) VALUES(4,N'catalog.variants.archive',N'catalog.variants.archive',N'catalog.variants.archive',1);
SET @permission_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) VALUES(N'catalog.variants.archive',@permission_id,101,1,N'VARIANT-LIFECYCLE-001');
SET @action_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES(201,@permission_id,SYSUTCDATETIME());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/catalog/management/variants/[id]/archive',N'POST',N'lifecycle.variants.archive.post');
GRANT EXECUTE ON OBJECT::guarded.ArchiveVariant TO ProductFlow_GuardedExecutor;
INSERT dbo.permissions(permission_type_id,code,label,description,active) VALUES(3,N'catalog.variants.restore',N'catalog.variants.restore',N'catalog.variants.restore',1);
SET @permission_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) VALUES(N'catalog.variants.restore',@permission_id,101,1,N'VARIANT-LIFECYCLE-001');
SET @action_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES(201,@permission_id,SYSUTCDATETIME());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/catalog/management/variants/[id]/restore',N'POST',N'lifecycle.variants.restore.post');
GRANT EXECUTE ON OBJECT::guarded.RestoreVariant TO ProductFlow_GuardedExecutor;
IF (SELECT COUNT(*) FROM dbo.permissions)<>74 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>85
 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>103 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>54
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>129
 THROW 51992,'Lifecycle registry or restricted grant baseline differs.',1;
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo'))<>48
 OR (SELECT COUNT(*) FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id WHERE t.schema_id=SCHEMA_ID(N'dbo'))<>335
 THROW 51992,'Lifecycle business schema count differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.products') AND name=N'deleted_at' AND TYPE_NAME(user_type_id)=N'datetime2' AND scale=7 AND is_nullable=1)
 OR NOT EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.products') AND name=N'deleted_by' AND TYPE_NAME(user_type_id)=N'int' AND is_nullable=1)
 OR NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id WHERE f.name=N'FK_products_deleted_by' AND f.parent_object_id=OBJECT_ID(N'dbo.products') AND f.referenced_object_id=OBJECT_ID(N'dbo.users') AND COL_NAME(fc.parent_object_id,fc.parent_column_id)=N'deleted_by' AND COL_NAME(fc.referenced_object_id,fc.referenced_column_id)=N'id' AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0)
 OR NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.products') AND name=N'CK_products_archive_state' AND is_disabled=0 AND is_not_trusted=0)
 OR NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id WHERE i.object_id=OBJECT_ID(N'dbo.products') AND i.name=N'IX_products_deleted_by' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'deleted_by')
 THROW 51994,'Product archive provenance schema differs.',1;
EXEC sys.sp_executesql N'IF EXISTS(SELECT 1 FROM dbo.products WHERE deleted_at IS NOT NULL OR deleted_by IS NOT NULL) THROW 51997,''Product archive provenance unexpectedly populated.'',1;';
DECLARE @post_archive_definition nvarchar(max),@post_archive_differences int,@post_archive_comparison nvarchar(max);
SELECT @post_archive_definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.products') AND name=N'CK_products_archive_state' AND is_disabled=0 AND is_not_trusted=0;
SET @post_archive_comparison=N'SELECT @difference=SUM(CASE WHEN CASE WHEN ('+@post_archive_definition+N') THEN 1 ELSE 0 END <> CASE WHEN (d=0 AND u=0) OR (d=1 AND u=1 AND active=0 AND published=0) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM (VALUES(0),(1)) x(d) CROSS JOIN (VALUES(0),(1)) y(u) CROSS JOIN (VALUES(CONVERT(bit,0)),(CONVERT(bit,1))) a(active) CROSS JOIN (VALUES(CONVERT(bit,0)),(CONVERT(bit,1))) p(published) CROSS APPLY(SELECT CASE WHEN d=1 THEN CONVERT(datetime2(7),N''2000-01-01'') ELSE NULL END deleted_at,CASE WHEN u=1 THEN CONVERT(int,1) ELSE NULL END deleted_by) v;';
EXEC sys.sp_executesql @post_archive_comparison,N'@difference int OUTPUT',@difference=@post_archive_differences OUTPUT;
IF ISNULL(@post_archive_differences,-1)<>0 THROW 51994,'Product archive CHECK truth table differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.product_variants') AND i.name=N'IX_product_variants_product_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'product_id') THROW 51992,'Required lifecycle index differs: IX_product_variants_product_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.inventory_batches') AND i.name=N'IX_inventory_batches_variant_id_received_at_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'variant_id') THROW 51992,'Required lifecycle index differs: IX_inventory_batches_variant_id_received_at_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.seller_allocations') AND i.name=N'IX_seller_allocations_batch_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'batch_id') THROW 51992,'Required lifecycle index differs: IX_seller_allocations_batch_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.order_items') AND i.name=N'IX_order_items_product_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'product_id') THROW 51992,'Required lifecycle index differs: IX_order_items_product_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.order_items') AND i.name=N'IX_order_items_variant_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'variant_id') THROW 51992,'Required lifecycle index differs: IX_order_items_variant_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND i.name=N'PK_unit_compatibilities' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'base_unit_id') THROW 51992,'Required lifecycle index differs: PK_unit_compatibilities.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.variant_units') AND i.name=N'UQ_variant_units_variant_id_unit_id' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'variant_id') THROW 51992,'Required lifecycle index differs: UQ_variant_units_variant_id_unit_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.inventory_stock_operations') AND i.name=N'UX_inventory_stock_complete' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'kind') THROW 51992,'Required lifecycle index differs: UX_inventory_stock_complete.',1;
IF (SELECT COUNT(*) FROM sys.foreign_keys WHERE name IN(N'FK_central_batch',N'FK_inventory_batches_supplier',N'FK_inventory_batches_variant_id',N'FK_order_items_product_id',N'FK_order_items_revision_id',N'FK_order_items_unit_id',N'FK_order_items_variant_id',N'FK_order_revisions_customer_id',N'FK_order_revisions_order_id',N'FK_product_variants_base_unit_id',N'FK_product_variants_product_id',N'FK_products_category_id',N'FK_seller_allocations_batch_id',N'FK_seller_allocations_seller_id',N'FK_unit_compatibilities_base_unit_id',N'FK_unit_compatibilities_selling_unit_id',N'FK_variant_units_unit_id',N'FK_variant_units_variant_id') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0)<>18 THROW 51992,'Reference safeguard inventory differs.',1;
IF (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'catalog.variants.archive' AND a.code=p.code AND p.permission_type_id=4 AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'VARIANT-LIFECYCLE-001' AND rp.role_id=201 AND rp.revoked_at IS NULL)<>1
 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'catalog.variants.archive' AND rp.role_id<>201)
 OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'catalog.variants.archive' AND e.entry_key=N'lifecycle.variants.archive.post' AND e.route_template=N'/api/v1/staff/catalog/management/variants/[id]/archive' AND e.http_method=N'POST' AND e.kind=N'REST')
 OR NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND class=1 AND major_id=OBJECT_ID(N'guarded.ArchiveVariant') AND permission_name=N'EXECUTE' AND state=N'G' AND minor_id=0)
 THROW 51995,'Lifecycle authorization registration differs: ArchiveVariant.',1;
IF (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'catalog.variants.restore' AND a.code=p.code AND p.permission_type_id=3 AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'VARIANT-LIFECYCLE-001' AND rp.role_id=201 AND rp.revoked_at IS NULL)<>1
 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'catalog.variants.restore' AND rp.role_id<>201)
 OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'catalog.variants.restore' AND e.entry_key=N'lifecycle.variants.restore.post' AND e.route_template=N'/api/v1/staff/catalog/management/variants/[id]/restore' AND e.http_method=N'POST' AND e.kind=N'REST')
 OR NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND class=1 AND major_id=OBJECT_ID(N'guarded.RestoreVariant') AND permission_name=N'EXECUTE' AND state=N'G' AND minor_id=0)
 THROW 51995,'Lifecycle authorization registration differs: RestoreVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'8CB6D4B4CDFCA0FFF56A77483347302317EC9B64506AEE3B1A230FF7040717B6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'4688EC7ACAB22CB55C308E62A8AFC8767798B726E5FDC57B5D915A21C590B517' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.AdjustInventoryStock')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C7EB560A4678F4292C0AA5497E47D02B410C24E06252377FB7398228D6AF1892' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: AdjustInventoryStock.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditProductMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditProductMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.SetProductPublication')))),2),'') COLLATE Latin1_General_100_BIN2<>N'BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: SetProductPublication.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'99E8787A102F11B260265CE27A3A2C85DCFA8A28A58A19F7BADB102AEE9D7CE6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantUnits')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1899B7B116A09E78534DB5CE4F18B7E56A1581C817E7EBFEA9CCB95CAE48A6E8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantUnits.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditUnitMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditUnitMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RemoveUnusedUnit')))),2),'') COLLATE Latin1_General_100_BIN2<>N'731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RemoveUnusedUnit.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'5725ABA19ACF5BF4444B366E9269994886FC683E49D93697B2024E075AD28BA5' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1ADCAE7AF729C02FFFA52A471F7F155BF20FE8A3AD421DA4F29593FFF4B2F71C' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F51D960C87EBC179F205AE655695809F09A750A455FF471BC09C974896323E91' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'6DD3667DB88F267049AFAB6613127D061528A39033C0615C15E1EE35CE95673B' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreVariant.',1;
DECLARE @post_definition nvarchar(max),@post_differences int,@post_comparison nvarchar(max);
SELECT @post_definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @post_definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @post_comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@post_definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @post_comparison,N'@differences int OUTPUT',@differences=@post_differences OUTPUT;
IF ISNULL(@post_differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DECLARE @app_exec int,@writer_exec int,@app_dml int,@writer_dml int;
EXECUTE AS USER=N'ProductFlow_App';
SELECT @app_exec=ISNULL(HAS_PERMS_BY_NAME(N'guarded.ArchiveVariant',N'OBJECT',N'EXECUTE'),-10) + ISNULL(HAS_PERMS_BY_NAME(N'guarded.RestoreVariant',N'OBJECT',N'EXECUTE'),-10), @app_dml=ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.product_variants',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.product_variants',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.product_variants',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0);
REVERT;
EXECUTE AS USER=N'ProductFlow_GuardedWriter';
SELECT @writer_exec=ISNULL(HAS_PERMS_BY_NAME(N'guarded.ArchiveVariant',N'OBJECT',N'EXECUTE'),-10) + ISNULL(HAS_PERMS_BY_NAME(N'guarded.RestoreVariant',N'OBJECT',N'EXECUTE'),-10), @writer_dml=ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.product_variants',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.product_variants',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.product_variants',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0) + ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0);
REVERT;
IF @app_exec<>0 OR @writer_exec<>2 OR @app_dml<>0 OR @writer_dml<>0 THROW 51996,'Restricted lifecycle boundary differs.',1;
IF EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id IN(51,52)) THROW 51995,'Unexpected lifecycle operation receipt.',1;
DECLARE @grant_expected TABLE(grantee_principal_id int,class tinyint,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grant_expected SELECT * FROM @grant_before;
INSERT @grant_expected VALUES (DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),1,OBJECT_ID(N'guarded.ArchiveVariant'),0,N'EXECUTE','G'),(DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),1,OBJECT_ID(N'guarded.RestoreVariant'),0,N'EXECUTE','G');
DECLARE @grant_after TABLE(grantee_principal_id int,class tinyint,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grant_after SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
IF EXISTS(SELECT * FROM @grant_expected EXCEPT SELECT * FROM @grant_after) OR EXISTS(SELECT * FROM @grant_after EXCEPT SELECT * FROM @grant_expected)
 THROW 51996,'Restricted grant delta differs.',1;
DECLARE @after table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @after VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'seller_allocations',HASHBYTES('SHA2_256',(SELECT * FROM dbo.seller_allocations ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_movements',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_movements ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_variants',HASHBYTES('SHA2_256',(SELECT * FROM dbo.product_variants ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'variant_units',HASHBYTES('SHA2_256',(SELECT * FROM dbo.variant_units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_prices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.product_prices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'orders',HASHBYTES('SHA2_256',(SELECT * FROM dbo.orders ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'order_revisions',HASHBYTES('SHA2_256',(SELECT * FROM dbo.order_revisions ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'order_items',HASHBYTES('SHA2_256',(SELECT * FROM dbo.order_items ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'invoices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.invoices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'suppliers',HASHBYTES('SHA2_256',(SELECT * FROM dbo.suppliers ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'central_batch_balances',HASHBYTES('SHA2_256',(SELECT * FROM dbo.central_batch_balances ORDER BY batch_id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_stock_operations',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_stock_operations ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_stock_postings',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_stock_postings ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'products',HASHBYTES('SHA2_256',(SELECT id,category_id,name,description,active,published,media_key FROM dbo.products ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'units',HASHBYTES('SHA2_256',(SELECT * FROM dbo.units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'unit_compatibilities',HASHBYTES('SHA2_256',(SELECT * FROM dbo.unit_compatibilities ORDER BY base_unit_id,selling_unit_id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_categories',HASHBYTES('SHA2_256',(SELECT id,code,label,parent_id,hierarchy_path.ToString() AS hierarchy_path FROM dbo.product_categories ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @after) OR EXISTS(SELECT * FROM @after EXCEPT SELECT * FROM @before) THROW 51997,'Lifecycle deployment business data differs.',1;
INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
 SELECT N'variant-lifecycle.registryDeploy',N'applied',SYSUTCDATETIME(),(SELECT ORIGINAL_LOGIN() executionLogin,N'VARIANT-LIFECYCLE-001' approval,@manifest_hash manifestSha256,@backup_id backupSetId,JSON_QUERY((SELECT table_name,CONVERT(varchar(64),digest,2) sha256 FROM @before ORDER BY table_name FOR JSON PATH)) businessDigests FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
COMMIT TRANSACTION;
SELECT id deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'variant-lifecycle.registryDeploy';
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK TRANSACTION; THROW; END CATCH;
