-- INV-ADJUST-001 read-only PRE (default) or POST verifier.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @manifest_hash varchar(64)='4af95becf7c9229056fcfbe943d1e7b3ea6122a6e5916b8923953638afeaa313';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'INV_ADJUST_001_verified_backup_set_id'));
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
  THROW 51990,'Inventory adjustment target or owner gate failed.',1;
IF ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'INV_ADJUST_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
   OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'INV_ADJUST_001_backup_verified')),0)<>1
   OR NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>4012
      AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
      AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
  THROW 51991,'Inventory adjustment exact approval or verified backup prerequisite failed.',1;


DECLARE @phase nvarchar(4)=COALESCE(TRY_CONVERT(nvarchar(4),SESSION_CONTEXT(N'INV_ADJUST_001_phase')),N'PRE');
IF @phase NOT IN(N'PRE',N'POST') THROW 51990,'Unknown phase.',1;
DECLARE @actual table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @actual VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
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
(N'inventory_stock_postings',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_stock_postings ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
IF @phase=N'PRE' BEGIN
IF NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=383 AND action_code=N'inventory-batch.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'9440054509ea05eacf190143a90a3229f62800f5adbebb5936eea65390d663e6' COLLATE Latin1_General_100_BIN2)
 OR NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND active=1 AND account_type_id=101)
 OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'))
 OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
 OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=2 AND code=N'CREATE' AND is_active=1)
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>124
 OR (SELECT COUNT(*) FROM dbo.permissions)<>69 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>80 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>98 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>49
 OR EXISTS(SELECT 1 FROM dbo.permissions WHERE code=N'inventory.adjustments.create') OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code=N'inventory.adjustments.create') OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key=N'inv-adjust.create.post')
 OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'inventory-adjust.registryDeploy') OR OBJECT_ID(N'guarded.AdjustInventoryStock',N'P') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id=48)
 OR (SELECT COUNT(*) FROM dbo.inventory_batches)<>24 OR (SELECT COUNT(*) FROM dbo.seller_allocations)<>72 OR (SELECT COUNT(*) FROM dbo.inventory_movements)<>0 OR (SELECT COUNT(*) FROM dbo.variant_units)<>34 OR (SELECT COUNT(*) FROM dbo.product_prices)<>69 OR (SELECT COUNT(*) FROM dbo.order_items)<>18 OR (SELECT COUNT(*) FROM dbo.invoices)<>3
 OR EXISTS(SELECT 1 FROM dbo.central_batch_balances) OR EXISTS(SELECT 1 FROM dbo.inventory_stock_operations) OR EXISTS(SELECT 1 FROM dbo.inventory_stock_postings)
 OR EXISTS(SELECT 1 FROM dbo.inventory_batches WHERE supplier_id IS NOT NULL OR batch_number IS NOT NULL OR purchase_date IS NOT NULL)
 OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE parent_object_id IN(OBJECT_ID(N'dbo.central_batch_balances'),OBJECT_ID(N'dbo.inventory_stock_operations'),OBJECT_ID(N'dbo.inventory_stock_postings')) AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0)<>6
 OR (SELECT COUNT(*) FROM sys.check_constraints WHERE name IN(N'CK_central_balance',N'CK_inventory_stock_kind',N'CK_inventory_post_location',N'CK_inventory_post_values',N'CK_inventory_batches_number') AND is_disabled=0 AND is_not_trusted=0)<>5
 THROW 51992,'Inventory adjustment PRE dependency, registry or empty opening checkpoint differs.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C99FE2CAF8F98CB6961187095F17B2500895E88C57C62578EDB43721D1A7D646' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'DBA174113782297D9FD814E48FC5E44117CFEA4FCF35378D250B0C359CD1659D' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
DECLARE @definition nvarchar(max),@differences int,@comparison nvarchar(max);
SELECT @definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences OUTPUT;
IF ISNULL(@differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DECLARE @legacy_actual table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @legacy_actual VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT id,variant_id,received_at,expires_at,cost_per_base_unit FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'seller_allocations',HASHBYTES('SHA2_256',(SELECT * FROM dbo.seller_allocations ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'inventory_movements',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_movements ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_variants',HASHBYTES('SHA2_256',(SELECT * FROM dbo.product_variants ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'variant_units',HASHBYTES('SHA2_256',(SELECT * FROM dbo.variant_units ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'product_prices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.product_prices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'orders',HASHBYTES('SHA2_256',(SELECT * FROM dbo.orders ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'order_revisions',HASHBYTES('SHA2_256',(SELECT * FROM dbo.order_revisions ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'order_items',HASHBYTES('SHA2_256',(SELECT * FROM dbo.order_items ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'invoices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.invoices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'suppliers',HASHBYTES('SHA2_256',(SELECT * FROM dbo.suppliers ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
DECLARE @legacy_expected table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @legacy_expected SELECT j.table_name,TRY_CONVERT(binary(32),j.sha256,2) FROM dbo.authorization_audit a CROSS APPLY OPENJSON(a.safe_delta,'$.businessDigests') WITH(table_name sysname,sha256 varchar(64)) j WHERE a.id=383 AND a.action_code=N'inventory-batch.registryDeploy';
IF EXISTS(SELECT * FROM @legacy_actual EXCEPT SELECT * FROM @legacy_expected) OR EXISTS(SELECT * FROM @legacy_expected EXCEPT SELECT * FROM @legacy_actual) THROW 51997,'Prior Inventory batch business checkpoint differs.',1;
END ELSE BEGIN
IF (SELECT COUNT(*) FROM dbo.permissions)<>70 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>81 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>99 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>50
 OR (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'inventory.adjustments.create' AND a.code=p.code AND p.permission_type_id=2 AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'INV-ADJUST-001' AND rp.role_id=201 AND rp.revoked_at IS NULL)<>1
 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'inventory.adjustments.create' AND rp.role_id<>201)
 OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'inventory.adjustments.create' AND e.entry_key=N'inv-adjust.create.post' AND e.route_template=N'/api/v1/staff/inventory/adjustments' AND e.http_method=N'POST' AND e.kind=N'REST')
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>125
 OR NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND class=1 AND major_id=OBJECT_ID(N'guarded.AdjustInventoryStock') AND permission_name=N'EXECUTE' AND state=N'G' AND minor_id=0)
 OR EXISTS(SELECT 1 FROM dbo.central_batch_balances) OR EXISTS(SELECT 1 FROM dbo.inventory_stock_operations) OR EXISTS(SELECT 1 FROM dbo.inventory_stock_postings) OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id=48)
 OR EXISTS(SELECT 1 FROM dbo.inventory_batches WHERE supplier_id IS NOT NULL OR batch_number IS NOT NULL OR purchase_date IS NOT NULL)
 THROW 51995,'Inventory adjustment POST registry, permission or initial state differs.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F0EB38A46F8D8BC6AB140CCC3833F2EAACB7F9ECDD65FA75249D47A8DD4F44D6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'095594004FB65BB01C0605CD7A775FF472935A55974455C7127ABC78C9E3E038' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.AdjustInventoryStock')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C7EB560A4678F4292C0AA5497E47D02B410C24E06252377FB7398228D6AF1892' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: AdjustInventoryStock.',1;
SET @definition=NULL; SET @differences=NULL;
SELECT @definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences OUTPUT;
IF ISNULL(@differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DECLARE @app_execute int,@writer_execute int,@app_write int,@writer_write int;
EXECUTE AS USER=N'ProductFlow_App'; SELECT @app_execute=HAS_PERMS_BY_NAME(N'guarded.AdjustInventoryStock',N'OBJECT',N'EXECUTE'),@app_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0); REVERT;
EXECUTE AS USER=N'ProductFlow_GuardedWriter'; SELECT @writer_execute=HAS_PERMS_BY_NAME(N'guarded.AdjustInventoryStock',N'OBJECT',N'EXECUTE'),@writer_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'DELETE'),0); REVERT;
IF ISNULL(@app_execute,-1)<>0 OR ISNULL(@writer_execute,0)<>1 OR @app_write<>0 OR @writer_write<>0 THROW 51996,'Restricted adjustment execution boundary differs.',1;
IF (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code=N'inventory-adjust.registryDeploy')<>1 OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'inventory-adjust.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=@manifest_hash COLLATE Latin1_General_100_BIN2 AND TRY_CONVERT(int,JSON_VALUE(safe_delta,'$.backupSetId'))=@backup_id) THROW 51998,'Deployment audit differs.',1;
DECLARE @expected table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @expected SELECT j.table_name,TRY_CONVERT(binary(32),j.sha256,2) FROM dbo.authorization_audit a CROSS APPLY OPENJSON(a.safe_delta,'$.businessDigests') WITH(table_name sysname,sha256 varchar(64)) j WHERE a.action_code=N'inventory-adjust.registryDeploy';
IF EXISTS(SELECT * FROM @actual EXCEPT SELECT * FROM @expected) OR EXISTS(SELECT * FROM @expected EXCEPT SELECT * FROM @actual) THROW 51997,'Inventory adjustment business parity differs.',1;
SELECT id deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'inventory-adjust.registryDeploy';
END;
SELECT @phase AS phase,N'PASS' AS outcome,N'UNRECONCILED' AS central_status;
SELECT table_name,CONVERT(varchar(64),digest,2) sha256 FROM @actual ORDER BY table_name;
