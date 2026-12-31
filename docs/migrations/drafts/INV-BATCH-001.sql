-- INV-BATCH-001: no opening stock registered by deployment. Ordinary SSMS.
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

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;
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
DECLARE @before table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @before VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT id,variant_id,received_at,expires_at,cost_per_base_unit FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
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
DECLARE @grants_before table(principal_id int,class_id int,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grants_before SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
EXEC sys.sp_executesql N'ALTER TABLE dbo.inventory_batches ADD supplier_id int NULL,batch_number nvarchar(60) COLLATE Latin1_General_100_BIN2 NULL,purchase_date date NULL;';
EXEC sys.sp_executesql N'ALTER TABLE dbo.inventory_batches WITH CHECK ADD CONSTRAINT FK_inventory_batches_supplier FOREIGN KEY(supplier_id) REFERENCES dbo.suppliers(id);';
EXEC sys.sp_executesql N'ALTER TABLE dbo.inventory_batches WITH CHECK ADD CONSTRAINT CK_inventory_batches_number CHECK(batch_number IS NULL OR (DATALENGTH(batch_number) BETWEEN 2 AND 120 AND DATALENGTH(batch_number)=DATALENGTH(TRIM(batch_number))));';
EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_inventory_batches_variant_number ON dbo.inventory_batches(variant_id,batch_number) WHERE batch_number IS NOT NULL;';
EXEC sys.sp_executesql N'CREATE INDEX IX_inventory_batches_supplier ON dbo.inventory_batches(supplier_id);';
EXEC sys.sp_executesql N'CREATE TABLE dbo.central_batch_balances(batch_id int NOT NULL PRIMARY KEY,remaining decimal(19,6) NOT NULL,version bigint NOT NULL,CONSTRAINT FK_central_batch FOREIGN KEY(batch_id) REFERENCES dbo.inventory_batches(id),CONSTRAINT CK_central_balance CHECK(remaining>=0 AND version>=0));';
EXEC sys.sp_executesql N'CREATE TABLE dbo.inventory_stock_operations(id int IDENTITY(1,1) NOT NULL PRIMARY KEY,kind nvarchar(24) COLLATE Latin1_General_100_BIN2 NOT NULL,actor_id int NOT NULL,audit_id int NOT NULL UNIQUE,occurred_at datetime2(7) NOT NULL,counted_on date NULL,evidence nvarchar(240) NOT NULL,CONSTRAINT FK_inventory_stock_actor FOREIGN KEY(actor_id) REFERENCES dbo.users(id),CONSTRAINT FK_inventory_stock_audit FOREIGN KEY(audit_id) REFERENCES dbo.authorization_audit(id),CONSTRAINT CK_inventory_stock_kind CHECK(kind IN(N''OPENING'',N''BASELINE_COMPLETE'',N''ADJUSTMENT'') AND (kind=N''ADJUSTMENT'' OR counted_on IS NOT NULL) AND DATALENGTH(evidence)>0));';
EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_inventory_stock_complete ON dbo.inventory_stock_operations(kind) WHERE kind=N''BASELINE_COMPLETE'';';
EXEC sys.sp_executesql N'CREATE INDEX IX_inventory_stock_actor ON dbo.inventory_stock_operations(actor_id);';
EXEC sys.sp_executesql N'CREATE TABLE dbo.inventory_stock_postings(id int IDENTITY(1,1) NOT NULL PRIMARY KEY,operation_id int NOT NULL,central_batch_id int NULL,seller_allocation_id int NULL,direction nvarchar(12) COLLATE Latin1_General_100_BIN2 NOT NULL,quantity decimal(19,6) NOT NULL,unit_cost bigint NOT NULL,cost bigint NOT NULL,CONSTRAINT FK_inventory_post_operation FOREIGN KEY(operation_id) REFERENCES dbo.inventory_stock_operations(id),CONSTRAINT FK_inventory_post_central FOREIGN KEY(central_batch_id) REFERENCES dbo.central_batch_balances(batch_id),CONSTRAINT FK_inventory_post_seller FOREIGN KEY(seller_allocation_id) REFERENCES dbo.seller_allocations(id),CONSTRAINT CK_inventory_post_location CHECK((central_batch_id IS NOT NULL AND seller_allocation_id IS NULL) OR (central_batch_id IS NULL AND seller_allocation_id IS NOT NULL)),CONSTRAINT CK_inventory_post_values CHECK(direction IN(N''OBSERVE'',N''IN'',N''OUT'') AND quantity>=0 AND (direction=N''OBSERVE'' OR quantity>0) AND unit_cost>=0 AND cost>=0));';
EXEC sys.sp_executesql N'CREATE INDEX IX_inventory_post_operation ON dbo.inventory_stock_postings(operation_id);';
EXEC sys.sp_executesql N'CREATE INDEX IX_inventory_post_central ON dbo.inventory_stock_postings(central_batch_id);';
EXEC sys.sp_executesql N'CREATE INDEX IX_inventory_post_seller ON dbo.inventory_stock_postings(seller_allocation_id);';
ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure CHECK(procedure_id IN(1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47));
EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.RegisterInventoryOpening
 @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
 @actor int,@actor_session nvarchar(64),@payload nvarchar(max)
AS
BEGIN
 SET NOCOUNT ON;
 SET LOCK_TIMEOUT 4000;
 EXEC guarded.LockBoundary 1;
 DECLARE @handled bit;
 EXEC guarded.ClaimReceipt 47,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
 IF @handled=1 RETURN;
 DECLARE @now datetime2(7)=SYSUTCDATETIME();
 IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
   OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
   OR guarded.StaffAction(@actor,N''inventory.stock.read'',N''inventory.stock.read'',@now)=0
   OR guarded.StaffAction(@actor,N''inventory.stock.read.all'',N''inventory.stock.read.all'',@now)=0
   OR guarded.StaffAction(@actor,N''inventory.batches.create'',N''inventory.batches.create'',@now)=0
 BEGIN SELECT 1 contract_version,3 outcome,N''FORBIDDEN'' reason; RETURN; END;
 IF @payload IS NULL OR DATALENGTH(@payload)>8192 OR ISJSON(@payload,OBJECT)<>1
 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 DECLARE @kind nvarchar(4000)=JSON_VALUE(@payload,''$.kind''),@evidence nvarchar(4000)=JSON_VALUE(@payload,''$.evidence''),@counted_text nvarchar(4000)=JSON_VALUE(@payload,''$.countedOn'');
 DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
 DECLARE @counted_on date=TRY_CONVERT(date,@counted_text,23);
 DECLARE @allowed table(field nvarchar(64) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,type int,nullable bit);
 INSERT @allowed VALUES(N''kind'',1,0),(N''evidence'',1,0),(N''countedOn'',1,0);
 IF DATALENGTH(@kind)=16 AND @kind COLLATE Latin1_General_100_BIN2=N''existing'' INSERT @allowed VALUES(N''batchId'',2,0),(N''quantity'',1,0);
 ELSE IF DATALENGTH(@kind)=6 AND @kind COLLATE Latin1_General_100_BIN2=N''new'' INSERT @allowed VALUES(N''variantId'',2,0),(N''batchNumber'',1,0),(N''supplierId'',2,1),(N''purchaseDate'',1,1),(N''receivedOn'',1,0),(N''expiresOn'',1,1),(N''cost'',1,0),(N''quantity'',1,0);
 ELSE IF DATALENGTH(@kind)=16 AND @kind COLLATE Latin1_General_100_BIN2=N''complete'' INSERT @allowed VALUES(N''complete'',3,0);
 ELSE BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 IF (SELECT COUNT(*) FROM OPENJSON(@payload))<>(SELECT COUNT(*) FROM @allowed)
 OR EXISTS(SELECT 1 FROM @allowed e WHERE (SELECT COUNT(*) FROM OPENJSON(@payload) j WHERE j.[key] COLLATE Latin1_General_100_BIN2=e.field AND (j.type=e.type OR (e.nullable=1 AND j.type=0)))<>1)
 OR @evidence IS NULL OR DATALENGTH(@evidence) NOT BETWEEN 2 AND 480 OR DATALENGTH(@evidence)<>DATALENGTH(TRIM(@whitespace FROM @evidence COLLATE Latin1_General_100_BIN2))
 OR @counted_on IS NULL OR CONVERT(char(10),@counted_on,23) COLLATE Latin1_General_100_BIN2<>@counted_text COLLATE Latin1_General_100_BIN2 OR DATALENGTH(@counted_text)<>20 OR @counted_on>CONVERT(date,@now)
 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
 IF EXISTS(SELECT 1 FROM dbo.inventory_stock_operations WITH (UPDLOCK,HOLDLOCK) WHERE kind=N''BASELINE_COMPLETE'') BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
 DECLARE @batch int,@variant int,@unit_cost bigint,@quantity decimal(19,6),@cost bigint,@precision int,@audit int,@operation int;
 IF @kind=N''complete''
 BEGIN
   IF JSON_VALUE(@payload,''$.complete'')<>N''true'' OR EXISTS(SELECT 1 FROM dbo.inventory_batches b WHERE NOT EXISTS(SELECT 1 FROM dbo.central_batch_balances c WHERE c.batch_id=b.id))
    OR EXISTS(SELECT 1 FROM dbo.inventory_stock_operations WHERE counted_on>@counted_on)
    OR (SELECT COUNT(*) FROM dbo.seller_allocations)>200
    OR EXISTS(SELECT 1 FROM dbo.seller_allocations a JOIN dbo.inventory_batches b ON b.id=a.batch_id JOIN dbo.product_variants v ON v.id=b.variant_id JOIN dbo.units u ON u.id=v.base_unit_id WHERE a.remaining<0 OR u.max_decimals NOT BETWEEN 0 AND 3 OR a.remaining<>ROUND(a.remaining,u.max_decimals,1) OR TRY_CONVERT(bigint,ROUND(a.remaining*CONVERT(decimal(19,0),b.cost_per_base_unit),0)) IS NULL)
   BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
 END
 ELSE
 BEGIN
   DECLARE @quantity_text nvarchar(4000)=JSON_VALUE(@payload,''$.quantity''),@dot int;
   SET @dot=CHARINDEX(N''.'',@quantity_text);
   SET @quantity=TRY_CONVERT(decimal(19,6),@quantity_text);
   IF @quantity IS NULL OR DATALENGTH(@quantity_text)<>2*LEN(@quantity_text) OR LEN(@quantity_text)=0 OR @quantity<0 OR @quantity_text COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9.]%'' OR @dot=1 OR (@dot=0 AND LEN(@quantity_text)>13) OR (@dot>0 AND (@dot>14 OR LEN(@quantity_text)-@dot NOT BETWEEN 1 AND 3 OR CHARINDEX(N''.'',@quantity_text,@dot+1)>0))
   BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
   IF @kind=N''existing''
   BEGIN
     SET @batch=TRY_CONVERT(int,JSON_VALUE(@payload,''$.batchId''));
     SELECT @variant=b.variant_id,@unit_cost=b.cost_per_base_unit FROM dbo.inventory_batches b WITH (UPDLOCK,HOLDLOCK) WHERE b.id=@batch AND CONVERT(date,b.received_at)<=@counted_on;
     IF @variant IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''NOT_FOUND'' reason; RETURN; END;
     IF EXISTS(SELECT 1 FROM dbo.central_batch_balances WITH (UPDLOCK,HOLDLOCK) WHERE batch_id=@batch) BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
     SELECT @precision=u.max_decimals FROM dbo.product_variants v JOIN dbo.units u ON u.id=v.base_unit_id WHERE v.id=@variant;
   END
   ELSE
   BEGIN
     SET @variant=TRY_CONVERT(int,JSON_VALUE(@payload,''$.variantId''));
     DECLARE @number nvarchar(4000)=JSON_VALUE(@payload,''$.batchNumber''),@supplier_text nvarchar(4000)=JSON_VALUE(@payload,''$.supplierId''),@supplier int=TRY_CONVERT(int,JSON_VALUE(@payload,''$.supplierId'')),
       @received_text nvarchar(4000)=JSON_VALUE(@payload,''$.receivedOn''),@expiry_text nvarchar(4000)=JSON_VALUE(@payload,''$.expiresOn''),@purchase_text nvarchar(4000)=JSON_VALUE(@payload,''$.purchaseDate''),@cost_text nvarchar(4000)=JSON_VALUE(@payload,''$.cost'');
     DECLARE @received date=TRY_CONVERT(date,@received_text,23),@expiry date=TRY_CONVERT(date,@expiry_text,23),@purchase date=TRY_CONVERT(date,@purchase_text,23);
     SET @unit_cost=TRY_CONVERT(bigint,@cost_text);
     SELECT @precision=u.max_decimals FROM dbo.product_variants v WITH (UPDLOCK,HOLDLOCK) JOIN dbo.products p ON p.id=v.product_id JOIN dbo.units u ON u.id=v.base_unit_id WHERE v.id=@variant AND v.active=1 AND p.active=1;
     IF @precision IS NULL OR @quantity<=0 OR @number IS NULL OR DATALENGTH(@number) NOT BETWEEN 2 AND 120 OR DATALENGTH(@number)<>DATALENGTH(TRIM(@whitespace FROM @number COLLATE Latin1_General_100_BIN2))
       OR @cost_text IS NULL OR @cost_text COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9]%'' OR LEN(@cost_text) NOT BETWEEN 1 AND 19 OR @unit_cost IS NULL OR @unit_cost<0
       OR @received IS NULL OR DATALENGTH(@received_text)<>20 OR CONVERT(char(10),@received,23) COLLATE Latin1_General_100_BIN2<>@received_text COLLATE Latin1_General_100_BIN2 OR @received>@counted_on
       OR (@expiry_text IS NOT NULL AND (@expiry IS NULL OR DATALENGTH(@expiry_text)<>20 OR CONVERT(char(10),@expiry,23) COLLATE Latin1_General_100_BIN2<>@expiry_text COLLATE Latin1_General_100_BIN2 OR @expiry<=@received))
       OR (@purchase_text IS NOT NULL AND (@purchase IS NULL OR DATALENGTH(@purchase_text)<>20 OR CONVERT(char(10),@purchase,23) COLLATE Latin1_General_100_BIN2<>@purchase_text COLLATE Latin1_General_100_BIN2 OR @purchase>@counted_on))
       OR (@supplier_text IS NOT NULL AND (@supplier IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.suppliers WITH (UPDLOCK,HOLDLOCK) WHERE id=@supplier AND active=1)))
     BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
     IF EXISTS(SELECT 1 FROM dbo.inventory_batches WITH(UPDLOCK,HOLDLOCK) WHERE variant_id=@variant AND batch_number=@number COLLATE Latin1_General_100_BIN2) BEGIN SELECT 1 contract_version,3 outcome,N''CONFLICT'' reason; RETURN; END;
   END;
   IF @precision IS NULL OR @precision NOT BETWEEN 0 AND 3 OR @quantity<>ROUND(@quantity,@precision,1) OR @unit_cost<0 BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
   SET @cost=TRY_CONVERT(bigint,ROUND(@quantity*CONVERT(decimal(19,0),@unit_cost),0));
   IF @cost IS NULL BEGIN SELECT 1 contract_version,3 outcome,N''INVALID_INPUT'' reason; RETURN; END;
   IF @kind=N''new''
   BEGIN
     INSERT dbo.inventory_batches(variant_id,received_at,expires_at,cost_per_base_unit,supplier_id,batch_number,purchase_date) VALUES(@variant,@received,@expiry,@unit_cost,@supplier,@number,@purchase);
     SET @batch=CONVERT(int,SCOPE_IDENTITY());
   END;
   INSERT dbo.central_batch_balances(batch_id,remaining,version) VALUES(@batch,@quantity,0);
 END;
 DECLARE @delta nvarchar(max)=(SELECT @kind AS kind,@batch AS batchId,@quantity AS quantity,@counted_on AS countedOn FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
 INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta) VALUES(@actor,N''inventory.batches.create'',N''applied'',@now,@delta);
 SET @audit=CONVERT(int,SCOPE_IDENTITY());
 INSERT dbo.inventory_stock_operations(kind,actor_id,audit_id,occurred_at,counted_on,evidence) VALUES(CASE WHEN @kind=N''complete'' THEN N''BASELINE_COMPLETE'' ELSE N''OPENING'' END,@actor,@audit,@now,@counted_on,@evidence);
 SET @operation=CONVERT(int,SCOPE_IDENTITY());
 IF @kind=N''complete''
   INSERT dbo.inventory_stock_postings(operation_id,central_batch_id,seller_allocation_id,direction,quantity,unit_cost,cost) SELECT @operation,NULL,a.id,N''OBSERVE'',a.remaining,b.cost_per_base_unit,CONVERT(bigint,ROUND(a.remaining*CONVERT(decimal(19,0),b.cost_per_base_unit),0)) FROM dbo.seller_allocations a JOIN dbo.inventory_batches b ON b.id=a.batch_id;
 ELSE INSERT dbo.inventory_stock_postings(operation_id,central_batch_id,seller_allocation_id,direction,quantity,unit_cost,cost) VALUES(@operation,@batch,NULL,N''OBSERVE'',@quantity,@unit_cost,@cost);
 EXEC guarded.WriteReceipt 47,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@operation;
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
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move''),(31,N''catalog.units.create''),(32,N''catalog.units.update''),(33,N''catalog.units.remove''),(34,N''catalog.products.create''),(35,N''catalog.products.update''),(36,N''catalog.products.publish''),(37,N''catalog.variants.update''),(38,N''catalog.variants.create''),(39,N''catalog.variants.units.update''),(40,N''catalog.prices.create''),(41,N''catalog.prices.update''),(42,N''catalog.prices.remove''),(43,N''catalog.suppliers.create''),(44,N''catalog.suppliers.update''),(45,N''catalog.suppliers.archive''),(46,N''catalog.suppliers.restore''),(47,N''inventory.batches.create'')) actions(id,code)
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
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';
DECLARE @codes table(code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,type_id int); INSERT @codes VALUES(N'inventory.batches.create',2),(N'inventory.suppliers.lookup',1);
INSERT dbo.permissions(permission_type_id,code,label,description,active) SELECT type_id,code,code,code,1 FROM @codes;
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) SELECT p.code,p.id,101,1,N'INV-BATCH-001' FROM dbo.permissions p JOIN @codes c ON p.code COLLATE Latin1_General_100_BIN2=c.code;
INSERT dbo.role_permissions(role_id,permission_id,granted_at) SELECT 201,p.id,SYSUTCDATETIME() FROM dbo.permissions p JOIN @codes c ON p.code COLLATE Latin1_General_100_BIN2=c.code;
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) SELECT a.id,N'REST',e.route,e.method,e.entry_key FROM dbo.trusted_actions a JOIN (VALUES
(N'inventory.batches.create',N'/api/v1/staff/inventory/opening',N'POST',N'inv-batch.opening.post'),(N'inventory.suppliers.lookup',N'/api/v1/staff/inventory/suppliers',N'GET',N'inv-batch.suppliers.get'),(N'inventory.movements.read',N'/api/v1/staff/inventory/journal',N'GET',N'inv-batch.journal.get')) e(code,route,method,entry_key) ON a.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2;
GRANT SELECT ON OBJECT::dbo.central_batch_balances TO ProductFlow_Runtime;
GRANT SELECT ON OBJECT::dbo.inventory_stock_operations TO ProductFlow_Runtime;
GRANT SELECT ON OBJECT::dbo.inventory_stock_postings TO ProductFlow_Runtime;
GRANT EXECUTE ON OBJECT::guarded.RegisterInventoryOpening TO ProductFlow_GuardedExecutor;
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
DECLARE @grants_after table(principal_id int,class_id int,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grants_after SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
INSERT @grants_before VALUES(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),1,OBJECT_ID(N'dbo.central_batch_balances'),0,N'SELECT','G'),(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),1,OBJECT_ID(N'dbo.inventory_stock_operations'),0,N'SELECT','G'),(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),1,OBJECT_ID(N'dbo.inventory_stock_postings'),0,N'SELECT','G'),(DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),1,OBJECT_ID(N'guarded.RegisterInventoryOpening'),0,N'EXECUTE','G');
IF EXISTS(SELECT * FROM @grants_before EXCEPT SELECT * FROM @grants_after) OR EXISTS(SELECT * FROM @grants_after EXCEPT SELECT * FROM @grants_before) THROW 51995,'Unexpected restricted permission difference.',1;
DECLARE @app_select int,@app_execute int,@app_write int,@writer_execute int,@writer_write int;
EXECUTE AS USER=N'ProductFlow_App'; SELECT @app_select=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'SELECT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'SELECT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'SELECT'),0),@app_execute=HAS_PERMS_BY_NAME(N'guarded.RegisterInventoryOpening',N'OBJECT',N'EXECUTE'),@app_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0); REVERT;
EXECUTE AS USER=N'ProductFlow_GuardedWriter'; SELECT @writer_execute=HAS_PERMS_BY_NAME(N'guarded.RegisterInventoryOpening',N'OBJECT',N'EXECUTE'),@writer_write=ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_stock_postings',N'OBJECT',N'DELETE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'DELETE'),0); REVERT;
IF ISNULL(@app_select,0)<>3 OR ISNULL(@app_execute,-1)<>0 OR @app_write<>0 OR ISNULL(@writer_execute,0)<>1 OR @writer_write<>0 THROW 51996,'Restricted runtime effective opening permission differs.',1;
DECLARE @after table(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @after VALUES (N'inventory_batches',HASHBYTES('SHA2_256',(SELECT id,variant_id,received_at,expires_at,cost_per_base_unit FROM dbo.inventory_batches ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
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
IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @after) OR EXISTS(SELECT * FROM @after EXCEPT SELECT * FROM @before) THROW 51997,'Historical business digest differs.',1;
INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta) SELECT N'inventory-batch.registryDeploy',N'applied',SYSUTCDATETIME(),(SELECT ORIGINAL_LOGIN() executionLogin,N'INV-BATCH-001' approval,@manifest_hash manifestSha256,@backup_id backupSetId,JSON_QUERY((SELECT table_name,CONVERT(varchar(64),digest,2) sha256 FROM @before ORDER BY table_name FOR JSON PATH)) businessDigests FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
COMMIT TRANSACTION;
SELECT id deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'inventory-batch.registryDeploy';
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK TRANSACTION; THROW; END CATCH;
