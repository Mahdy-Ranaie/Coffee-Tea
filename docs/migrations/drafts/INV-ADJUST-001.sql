-- INV-ADJUST-001: registry and guarded correction procedure only; no actual stock changes. Ordinary SSMS.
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


SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;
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
DECLARE @before table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @before VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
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
DECLARE @grants_before table(principal_id int,class_id int,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grants_before SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure CHECK(procedure_id IN(1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48));
EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.AdjustInventoryStock
 @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
 @actor int,@actor_session nvarchar(64),@payload nvarchar(max)
AS
BEGIN
 SET NOCOUNT ON;
 SET LOCK_TIMEOUT 4000;
 EXEC guarded.LockBoundary 1;
 DECLARE @handled bit;
 EXEC guarded.ClaimReceipt 48,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
 IF @handled=1 RETURN;
 DECLARE @now datetime2(7)=SYSUTCDATETIME();
 IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
   OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
   OR guarded.StaffAction(@actor,N''inventory.stock.read'',N''inventory.stock.read'',@now)=0
   OR guarded.StaffAction(@actor,N''inventory.stock.read.all'',N''inventory.stock.read.all'',@now)=0
   OR guarded.StaffAction(@actor,N''inventory.adjustments.create'',N''inventory.adjustments.create'',@now)=0
 BEGIN SELECT 1 contract_version,3 outcome,N''FORBIDDEN'' reason; RETURN; END;
 IF @payload IS NULL OR DATALENGTH(@payload)>8192 OR ISJSON(@payload,OBJECT)<>1
 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 DECLARE @location nvarchar(4000)=JSON_VALUE(@payload,''$.location''),@kind nvarchar(4000)=JSON_VALUE(@payload,''$.kind''),@reason nvarchar(4000)=JSON_VALUE(@payload,''$.reason''),@verified nvarchar(4000)=JSON_VALUE(@payload,''$.verifiedCorrection'');
 DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
 DECLARE @allowed table(field nvarchar(64) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,type int);
 INSERT @allowed VALUES(N''location'',1),(N''kind'',1),(N''batchId'',2),(N''quantity'',1),(N''reason'',1),(N''expectedBalance'',1),(N''expectedVersion'',1),(N''verifiedCorrection'',3);
 IF DATALENGTH(@location)=12 AND @location COLLATE Latin1_General_100_BIN2=N''seller'' INSERT @allowed VALUES(N''allocationId'',2);
 ELSE IF @location IS NULL OR DATALENGTH(@location)<>14 OR @location COLLATE Latin1_General_100_BIN2<>N''central'' BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 IF (SELECT COUNT(*) FROM OPENJSON(@payload))<>(SELECT COUNT(*) FROM @allowed)
 OR EXISTS(SELECT 1 FROM @allowed e WHERE (SELECT COUNT(*) FROM OPENJSON(@payload) j WHERE j.[key] COLLATE Latin1_General_100_BIN2=e.field AND j.type=e.type)<>1)
 OR @kind IS NULL OR DATALENGTH(@kind)<>2*LEN(@kind) OR @kind COLLATE Latin1_General_100_BIN2 NOT IN(N''increase'',N''decrease'',N''damage'',N''expiry'')
 OR @reason IS NULL OR DATALENGTH(@reason) NOT BETWEEN 2 AND 480 OR DATALENGTH(@reason)<>DATALENGTH(TRIM(@whitespace FROM @reason COLLATE Latin1_General_100_BIN2))
 OR (@kind=N''increase'' AND @verified<>N''true'') OR (@kind<>N''increase'' AND @verified<>N''false'')
 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 DECLARE @batch int=TRY_CONVERT(int,JSON_VALUE(@payload,''$.batchId'')),@allocation int=TRY_CONVERT(int,JSON_VALUE(@payload,''$.allocationId''));
 DECLARE @quantity_text nvarchar(4000)=JSON_VALUE(@payload,''$.quantity''),@balance_text nvarchar(4000)=JSON_VALUE(@payload,''$.expectedBalance''),@version_text nvarchar(4000)=JSON_VALUE(@payload,''$.expectedVersion'');
 DECLARE @texts table(value nvarchar(4000),max_fraction int); INSERT @texts VALUES(@quantity_text,3),(@balance_text,6);
 IF @batch IS NULL OR @batch<=0 OR (@location=N''seller'' AND (@allocation IS NULL OR @allocation<=0))
 OR EXISTS(SELECT 1 FROM @texts t CROSS APPLY(SELECT CHARINDEX(N''.'',t.value) dot) d WHERE t.value IS NULL OR LEN(t.value)=0 OR DATALENGTH(t.value)<>2*LEN(t.value) OR t.value COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9.]%'' OR d.dot=1 OR (d.dot=0 AND LEN(t.value)>13) OR (d.dot>0 AND (d.dot>14 OR LEN(t.value)-d.dot NOT BETWEEN 1 AND t.max_fraction OR CHARINDEX(N''.'',t.value,d.dot+1)>0)))
 OR @version_text IS NULL OR LEN(@version_text) NOT BETWEEN 1 AND 19 OR DATALENGTH(@version_text)<>2*LEN(@version_text) OR @version_text COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9]%''
 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 DECLARE @quantity decimal(19,6)=TRY_CONVERT(decimal(19,6),@quantity_text),@expected_balance decimal(19,6)=TRY_CONVERT(decimal(19,6),@balance_text),@expected_version bigint=TRY_CONVERT(bigint,@version_text);
 IF @quantity IS NULL OR @quantity<=0 OR @expected_balance IS NULL OR @expected_balance<0 OR @expected_version IS NULL OR @expected_version<0 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 -- The exclusive authorization boundary precedes deterministic Unit/Product/Variant, batch and location revalidation.
 DECLARE @variant int,@base int,@product int,@precision int,@variant_active bit,@product_active bit,@received datetime2(7),@expiry datetime2(7),@unit_cost bigint;
 SELECT @variant=variant_id FROM dbo.inventory_batches WHERE id=@batch;
 SELECT @base=base_unit_id,@product=product_id FROM dbo.product_variants WHERE id=@variant;
 SELECT @precision=max_decimals FROM dbo.units WITH(UPDLOCK,HOLDLOCK) WHERE id=@base;
 SELECT @product_active=active FROM dbo.products WITH(UPDLOCK,HOLDLOCK) WHERE id=@product;
 SELECT @variant_active=active FROM dbo.product_variants WITH(UPDLOCK,HOLDLOCK) WHERE id=@variant AND base_unit_id=@base AND product_id=@product;
 SELECT @received=received_at,@expiry=expires_at,@unit_cost=cost_per_base_unit FROM dbo.inventory_batches WITH(UPDLOCK,HOLDLOCK) WHERE id=@batch AND variant_id=@variant;
 IF @variant IS NULL OR @precision IS NULL OR @variant_active IS NULL OR @product_active IS NULL OR @received IS NULL OR @unit_cost IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''NOT_FOUND'' reason; RETURN; END;
 IF @precision NOT BETWEEN 0 AND 3 OR @quantity<>ROUND(@quantity,@precision,1) OR @unit_cost<0 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 IF (@kind=N''increase'' AND (@variant_active=0 OR @product_active=0 OR @received>@now OR (@expiry IS NOT NULL AND @expiry<=@now))) OR (@kind=N''expiry'' AND (@expiry IS NULL OR @expiry>@now)) BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
 DECLARE @remaining decimal(19,6),@version bigint,@next decimal(19,6),@cost bigint,@audit int,@operation int;
 IF @location=N''central''
 BEGIN
   IF NOT EXISTS(SELECT 1 FROM dbo.inventory_stock_operations WITH (HOLDLOCK) WHERE kind=N''BASELINE_COMPLETE'') BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
   SELECT @remaining=remaining,@version=version FROM dbo.central_batch_balances WITH(UPDLOCK,HOLDLOCK) WHERE batch_id=@batch;
 END
 ELSE SELECT @remaining=remaining,@version=version FROM dbo.seller_allocations WITH(UPDLOCK,HOLDLOCK) WHERE id=@allocation AND batch_id=@batch;
 IF @remaining IS NULL OR @version IS NULL BEGIN SELECT 1 contract_version,3 outcome,CASE WHEN @location=N''central'' THEN N''CONFLICT'' ELSE N''NOT_FOUND'' END reason; RETURN; END;
 IF @remaining<>@expected_balance OR @version<>@expected_version OR @version=9223372036854775807 OR @remaining<0 OR @remaining<>ROUND(@remaining,@precision,1) BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
 SET @next=TRY_CONVERT(decimal(19,6),CONVERT(decimal(20,6),@remaining)+CASE WHEN @kind=N''increase'' THEN @quantity ELSE -@quantity END);
 SET @cost=TRY_CONVERT(bigint,ROUND(@quantity*CONVERT(decimal(19,0),@unit_cost),0));
 IF @next IS NULL OR @next<0 OR @cost IS NULL OR TRY_CONVERT(bigint,ROUND(@next*CONVERT(decimal(19,0),@unit_cost),0)) IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
 DECLARE @updated int;
 IF @location=N''central'' BEGIN UPDATE dbo.central_batch_balances SET remaining=@next,version=version+1 WHERE batch_id=@batch AND version=@expected_version AND remaining=@expected_balance; SET @updated=@@ROWCOUNT; END
 ELSE BEGIN UPDATE dbo.seller_allocations SET remaining=@next,version=version+1 WHERE id=@allocation AND batch_id=@batch AND version=@expected_version AND remaining=@expected_balance; SET @updated=@@ROWCOUNT; END;
 IF @updated<>1 BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
 DECLARE @delta nvarchar(max)=(SELECT @kind AS adjustment,@batch AS batchId,@location AS location,@allocation AS allocationId,@quantity AS quantity,@remaining AS previousBalance,@next AS resultingBalance,CONVERT(varchar(20),@version) AS previousVersion,CONVERT(varchar(20),@version+1) AS resultingVersion FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
 INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta) VALUES(@actor,N''inventory.adjustments.create'',N''applied'',@now,@delta);
 SET @audit=CONVERT(int,SCOPE_IDENTITY());
 INSERT dbo.inventory_stock_operations(kind,actor_id,audit_id,occurred_at,counted_on,evidence) VALUES(N''ADJUSTMENT'',@actor,@audit,@now,NULL,@reason);
 SET @operation=CONVERT(int,SCOPE_IDENTITY());
 INSERT dbo.inventory_stock_postings(operation_id,central_batch_id,seller_allocation_id,direction,quantity,unit_cost,cost) VALUES(@operation,CASE WHEN @location=N''central'' THEN @batch ELSE NULL END,@allocation,CASE WHEN @kind=N''increase'' THEN N''IN'' ELSE N''OUT'' END,@quantity,@unit_cost,@cost);
 EXEC guarded.WriteReceipt 48,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@operation;
 SELECT 1 contract_version,1 outcome,N''OK'' reason,@operation resource_id;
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
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move''),(31,N''catalog.units.create''),(32,N''catalog.units.update''),(33,N''catalog.units.remove''),(34,N''catalog.products.create''),(35,N''catalog.products.update''),(36,N''catalog.products.publish''),(37,N''catalog.variants.update''),(38,N''catalog.variants.create''),(39,N''catalog.variants.units.update''),(40,N''catalog.prices.create''),(41,N''catalog.prices.update''),(42,N''catalog.prices.remove''),(43,N''catalog.suppliers.create''),(44,N''catalog.suppliers.update''),(45,N''catalog.suppliers.archive''),(46,N''catalog.suppliers.restore''),(47,N''inventory.batches.create''),(48,N''inventory.adjustments.create'')) actions(id,code)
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
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';
DECLARE @permission_id int,@action_id int;
INSERT dbo.permissions(permission_type_id,code,label,description,active) VALUES(2,N'inventory.adjustments.create',N'inventory.adjustments.create',N'inventory.adjustments.create',1); SET @permission_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) VALUES(N'inventory.adjustments.create',@permission_id,101,1,N'INV-ADJUST-001'); SET @action_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES(201,@permission_id,SYSUTCDATETIME());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/inventory/adjustments',N'POST',N'inv-adjust.create.post');
GRANT EXECUTE ON OBJECT::guarded.AdjustInventoryStock TO ProductFlow_GuardedExecutor;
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
DECLARE @grants_after table(principal_id int,class_id int,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grants_after SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
INSERT @grants_before VALUES(DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),1,OBJECT_ID(N'guarded.AdjustInventoryStock'),0,N'EXECUTE','G');
IF EXISTS(SELECT * FROM @grants_before EXCEPT SELECT * FROM @grants_after) OR EXISTS(SELECT * FROM @grants_after EXCEPT SELECT * FROM @grants_before) THROW 51995,'Unexpected restricted permission difference.',1;
DECLARE @app_execute int,@writer_execute int,@app_write int,@writer_write int;
EXECUTE AS USER=N'ProductFlow_App'; SELECT @app_execute=HAS_PERMS_BY_NAME(N'guarded.AdjustInventoryStock',N'OBJECT',N'EXECUTE'),@app_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0); REVERT;
EXECUTE AS USER=N'ProductFlow_GuardedWriter'; SELECT @writer_execute=HAS_PERMS_BY_NAME(N'guarded.AdjustInventoryStock',N'OBJECT',N'EXECUTE'),@writer_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'DELETE'),0); REVERT;
IF ISNULL(@app_execute,-1)<>0 OR ISNULL(@writer_execute,0)<>1 OR @app_write<>0 OR @writer_write<>0 THROW 51996,'Restricted adjustment execution boundary differs.',1;
DECLARE @after table(table_name sysname PRIMARY KEY,digest binary(32)); INSERT @after VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT * FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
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
IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @after) OR EXISTS(SELECT * FROM @after EXCEPT SELECT * FROM @before) THROW 51997,'Inventory adjustment business data changed.',1;
INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta) SELECT N'inventory-adjust.registryDeploy',N'applied',SYSUTCDATETIME(),(SELECT ORIGINAL_LOGIN() executionLogin,N'INV-ADJUST-001' approval,@manifest_hash manifestSha256,@backup_id backupSetId,JSON_QUERY((SELECT table_name,CONVERT(varchar(64),digest,2) sha256 FROM @before ORDER BY table_name FOR JSON PATH)) businessDigests FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
COMMIT TRANSACTION;
SELECT id deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'inventory-adjust.registryDeploy';
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK TRANSACTION; THROW; END CATCH;
