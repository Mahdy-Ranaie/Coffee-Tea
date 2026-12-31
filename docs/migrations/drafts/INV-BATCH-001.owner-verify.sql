-- INV-BATCH-001 read-only PRE (default) or POST.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @manifest_hash varchar(64)='9440054509ea05eacf190143a90a3229f62800f5adbebb5936eea65390d663e6';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'INV_BATCH_001_verified_backup_set_id'));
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
  THROW 51990,'Inventory batch target or owner gate failed.',1;
IF ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'INV_BATCH_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
   OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'INV_BATCH_001_backup_verified')),0)<>1
   OR NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>4010
      AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
      AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
  THROW 51991,'Inventory batch exact approval or verified backup prerequisite failed.',1;

DECLARE @phase nvarchar(4)=COALESCE(TRY_CONVERT(nvarchar(4),SESSION_CONTEXT(N'INV_BATCH_001_phase')),N'PRE');
IF @phase NOT IN(N'PRE',N'POST') THROW 51990,'Unknown phase.',1;
DECLARE @actual table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @actual VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT id,variant_id,received_at,expires_at,cost_per_base_unit FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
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
IF @phase=N'PRE' BEGIN
IF NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=382 AND action_code=N'inventory-read.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'63f82620894effe916abb5187af1e5d95c4481984a6351284251b1c60061f9aa' COLLATE Latin1_General_100_BIN2)
 OR NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND active=1 AND account_type_id=101)
 OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'))
 OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
 OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=1 AND code=N'READ' AND is_active=1) OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=2 AND code=N'CREATE' AND is_active=1)
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>120
 OR (SELECT COUNT(*) FROM dbo.permissions)<>67 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>78 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>96 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>46
 OR EXISTS(SELECT 1 FROM dbo.permissions WHERE code IN(N'inventory.batches.create',N'inventory.suppliers.lookup')) OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code IN(N'inventory.batches.create',N'inventory.suppliers.lookup'))
 OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key IN(N'inv-batch.opening.post',N'inv-batch.suppliers.get',N'inv-batch.journal.get'))
 OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'inventory-batch.registryDeploy')
 OR OBJECT_ID(N'dbo.central_batch_balances',N'U') IS NOT NULL OR OBJECT_ID(N'dbo.inventory_stock_operations',N'U') IS NOT NULL OR OBJECT_ID(N'dbo.inventory_stock_postings',N'U') IS NOT NULL OR OBJECT_ID(N'guarded.RegisterInventoryOpening',N'P') IS NOT NULL
 OR COL_LENGTH(N'dbo.inventory_batches',N'supplier_id') IS NOT NULL OR COL_LENGTH(N'dbo.inventory_batches',N'batch_number') IS NOT NULL OR COL_LENGTH(N'dbo.inventory_batches',N'purchase_date') IS NOT NULL
 OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id=47)
 OR (SELECT COUNT(*) FROM dbo.inventory_batches)<>24 OR (SELECT COUNT(*) FROM dbo.seller_allocations)<>72 OR (SELECT COUNT(*) FROM dbo.inventory_movements)<>0 OR (SELECT COUNT(*) FROM dbo.variant_units)<>34 OR (SELECT COUNT(*) FROM dbo.product_prices)<>69 OR (SELECT COUNT(*) FROM dbo.order_items)<>18 OR (SELECT COUNT(*) FROM dbo.invoices)<>3
 THROW 51992,'Inventory opening PRE dependency, registry or schema differs.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'7EA7743BA1ACBDCD0FCB09F34EB79E12C2CECCEDB7BB34C8CB573AE8579FA329' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'21425A292373A0D218C745B203055750F76807F5DF1ED5EB25E2DA6560B52337' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
DECLARE @definition nvarchar(max),@differences int,@comparison nvarchar(max);
SELECT @definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences OUTPUT;
IF ISNULL(@differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
END ELSE BEGIN
EXEC sys.sp_executesql N'IF (SELECT COUNT(*) FROM dbo.permissions)<>69 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N''ProductFlow_Runtime''),DATABASE_PRINCIPAL_ID(N''ProductFlow_App''),DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedExecutor''),DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedWriter'')))<>124 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>80 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>98 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>49
 OR (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code IN(N''inventory.batches.create'',N''inventory.suppliers.lookup'') AND a.code=p.code AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND rp.role_id=201 AND rp.revoked_at IS NULL)<>2
 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code IN(N''inventory.batches.create'',N''inventory.suppliers.lookup'') AND rp.role_id<>201)
 OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N''inventory.batches.create'' AND e.entry_key=N''inv-batch.opening.post'' AND e.route_template=N''/api/v1/staff/inventory/opening'' AND e.http_method=N''POST'' AND e.kind=N''REST'')
 OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N''inventory.suppliers.lookup'' AND e.entry_key=N''inv-batch.suppliers.get'' AND e.route_template=N''/api/v1/staff/inventory/suppliers'' AND e.http_method=N''GET'' AND e.kind=N''REST'')
 OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N''inventory.movements.read'' AND e.entry_key=N''inv-batch.journal.get'' AND e.route_template=N''/api/v1/staff/inventory/journal'' AND e.http_method=N''GET'' AND e.kind=N''REST'')
 OR (SELECT COUNT(*) FROM dbo.central_batch_balances)<>0 OR (SELECT COUNT(*) FROM dbo.inventory_stock_operations)<>0 OR (SELECT COUNT(*) FROM dbo.inventory_stock_postings)<>0
 OR EXISTS(SELECT 1 FROM dbo.inventory_batches WHERE supplier_id IS NOT NULL OR batch_number IS NOT NULL OR purchase_date IS NOT NULL)
 OR (SELECT COUNT(*) FROM sys.check_constraints WHERE name IN(N''CK_inventory_batches_number'',N''CK_central_balance'',N''CK_inventory_stock_kind'',N''CK_inventory_post_location'',N''CK_inventory_post_values'') AND is_disabled=0 AND is_not_trusted=0)<>5
 OR NOT EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N''dbo.inventory_batches'') AND name=N''batch_number'' AND max_length=120 AND is_nullable=1 AND collation_name=N''Latin1_General_100_BIN2'')
 OR NOT EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N''dbo.central_batch_balances'') AND name=N''remaining'' AND precision=19 AND scale=6 AND is_nullable=0)
 OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE parent_object_id IN(OBJECT_ID(N''dbo.central_batch_balances''),OBJECT_ID(N''dbo.inventory_stock_operations''),OBJECT_ID(N''dbo.inventory_stock_postings'')) AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0)<>6
 OR NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE parent_object_id=OBJECT_ID(N''dbo.inventory_batches'') AND name=N''FK_inventory_batches_supplier'' AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0)
 OR NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N''dbo.inventory_batches'') AND name=N''UX_inventory_batches_variant_number'' AND is_unique=1 AND has_filter=1 AND is_disabled=0)
 OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_Runtime'') AND class=1 AND major_id IN(OBJECT_ID(N''dbo.central_batch_balances''),OBJECT_ID(N''dbo.inventory_stock_operations''),OBJECT_ID(N''dbo.inventory_stock_postings'')) AND permission_name=N''SELECT'' AND state=N''G'' AND minor_id=0)<>3
 OR NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedExecutor'') AND class=1 AND major_id=OBJECT_ID(N''guarded.RegisterInventoryOpening'') AND permission_name=N''EXECUTE'' AND state=N''G'')
 THROW 51995,''Inventory opening POST object, registry, permission or initial state differs.'',1;';
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C99FE2CAF8F98CB6961187095F17B2500895E88C57C62578EDB43721D1A7D646' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'DBA174113782297D9FD814E48FC5E44117CFEA4FCF35378D250B0C359CD1659D' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
SET @definition=NULL; SET @differences=NULL;
SELECT @definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences OUTPUT;
IF ISNULL(@differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DECLARE @app_select int,@app_execute int,@app_write int,@writer_execute int,@writer_write int;
EXECUTE AS USER=N'ProductFlow_App'; SELECT @app_select=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'SELECT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'SELECT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'SELECT'),0),@app_execute=HAS_PERMS_BY_NAME(N'guarded.RegisterInventoryOpening',N'OBJECT',N'EXECUTE'),@app_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0); REVERT;
EXECUTE AS USER=N'ProductFlow_GuardedWriter'; SELECT @writer_execute=HAS_PERMS_BY_NAME(N'guarded.RegisterInventoryOpening',N'OBJECT',N'EXECUTE'),@writer_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0); REVERT;
IF ISNULL(@app_select,0)<>3 OR ISNULL(@app_execute,-1)<>0 OR @app_write<>0 OR ISNULL(@writer_execute,0)<>1 OR @writer_write<>0 THROW 51996,'Restricted runtime effective opening permission differs.',1;
IF (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code=N'inventory-batch.registryDeploy')<>1 OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'inventory-batch.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=@manifest_hash COLLATE Latin1_General_100_BIN2 AND TRY_CONVERT(int,JSON_VALUE(safe_delta,'$.backupSetId'))=@backup_id) THROW 51998,'Deployment audit differs.',1;
DECLARE @expected table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @expected SELECT j.table_name,TRY_CONVERT(binary(32),j.sha256,2) FROM dbo.authorization_audit a CROSS APPLY OPENJSON(a.safe_delta,'$.businessDigests') WITH(table_name sysname,sha256 varchar(64)) j WHERE a.action_code=N'inventory-batch.registryDeploy';
IF EXISTS(SELECT * FROM @actual EXCEPT SELECT * FROM @expected) OR EXISTS(SELECT * FROM @expected EXCEPT SELECT * FROM @actual) THROW 51997,'Historical business parity differs.',1;
SELECT id deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'inventory-batch.registryDeploy';
END;
SELECT @phase AS phase,N'PASS' AS outcome,N'UNRECONCILED' AS central_status;
SELECT table_name,CONVERT(varchar(64),digest,2) sha256 FROM @actual ORDER BY table_name;
