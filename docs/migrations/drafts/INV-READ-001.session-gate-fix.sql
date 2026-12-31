-- INV-READ-001: exact owner-approved registry/read permission migration; ordinary SSMS.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @manifest_hash varchar(64)='63f82620894effe916abb5187af1e5d95c4481984a6351284251b1c60061f9aa';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'INV_READ_001_verified_backup_set_id'));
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
  THROW 51990,'Inventory read target or owner gate failed.',1;
IF ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'INV_READ_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
   OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'INV_READ_001_backup_verified')),0)<>1
   OR NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>4008
      AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
      AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
  THROW 51991,'Inventory read exact approval or verified backup prerequisite failed.',1;
DECLARE @codes table(code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
INSERT @codes VALUES (N'inventory.stock.read'),(N'inventory.stock.read.all'),(N'inventory.cost.read'),(N'inventory.movements.read');
DECLARE @roles table(id int PRIMARY KEY, code nvarchar(100) COLLATE Latin1_General_100_BIN2);
INSERT @roles VALUES (201,N'Admin'),(202,N'Seller'),(204,N'Accountant');
DECLARE @assignments table(role_id int, code nvarchar(100) COLLATE Latin1_General_100_BIN2, PRIMARY KEY(role_id,code));
INSERT @assignments VALUES (201,N'inventory.stock.read'),(201,N'inventory.stock.read.all'),(201,N'inventory.cost.read'),(201,N'inventory.movements.read'),(202,N'inventory.stock.read'),(204,N'inventory.stock.read'),(204,N'inventory.stock.read.all'),(204,N'inventory.cost.read'),(204,N'inventory.movements.read');
DECLARE @endpoints table(code nvarchar(100) COLLATE Latin1_General_100_BIN2, entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2 PRIMARY KEY, route_template nvarchar(300) COLLATE Latin1_General_100_BIN2);
INSERT @endpoints VALUES (N'inventory.stock.read',N'inv-read.stock.get',N'/api/v1/staff/inventory/stock'),
  (N'inventory.stock.read',N'inv-read.batches.get',N'/api/v1/staff/inventory/batches'),
  (N'inventory.stock.read',N'inv-read.allocations.get',N'/api/v1/staff/inventory/allocations'),
  (N'inventory.movements.read',N'inv-read.movements.get',N'/api/v1/staff/inventory/movements');
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
  BEGIN TRANSACTION;
  EXEC guarded.LockBoundary 1;
  IF NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=333 AND action_code=N'supplier-api.registryDeploy' AND outcome=N'applied'
  AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'602c52257a1e7fcf220f75191f49be5f13ef5d1a8da2cce7505ddb85539ce8ae' COLLATE Latin1_General_100_BIN2)
  OR EXISTS(SELECT 1 FROM @roles e WHERE NOT EXISTS(SELECT 1 FROM dbo.roles r WHERE r.id=e.id AND r.code COLLATE Latin1_General_100_BIN2=e.code AND r.account_type_id=101 AND r.active=1))
  OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'))
  OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
  OR NOT EXISTS(SELECT 1 FROM dbo.permission_types WHERE id=1 AND code=N'READ' AND is_active=1)
  OR (SELECT COUNT(*) FROM dbo.inventory_batches)<>24 OR (SELECT COUNT(*) FROM dbo.seller_allocations)<>72
  OR (SELECT COUNT(*) FROM dbo.inventory_movements)<>0 OR (SELECT COUNT(*) FROM dbo.variant_units)<>34
  OR (SELECT COUNT(*) FROM dbo.variant_units vu JOIN dbo.product_variants v ON v.id=vu.variant_id WHERE vu.unit_id<>v.base_unit_id)<>22
  OR (SELECT COUNT(*) FROM dbo.product_prices)<>69 OR (SELECT COUNT(*) FROM dbo.order_items)<>18 OR (SELECT COUNT(*) FROM dbo.invoices)<>3
  OR EXISTS(SELECT 1 FROM dbo.seller_allocations WHERE remaining<0)
  OR EXISTS(SELECT 1 FROM dbo.seller_allocations a JOIN dbo.inventory_batches b ON b.id=a.batch_id JOIN dbo.product_variants v ON v.id=b.variant_id JOIN dbo.units u ON u.id=v.base_unit_id WHERE a.remaining<>ROUND(a.remaining,u.max_decimals,1))
  THROW 51992,'Inventory dependency, role or physical baseline differs.',1;
  IF (SELECT COUNT(*) FROM dbo.permissions)<>63 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>74 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>87 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>42
  OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN @codes c ON p.code COLLATE Latin1_General_100_BIN2=c.code)
  OR EXISTS(SELECT 1 FROM dbo.trusted_actions a JOIN @codes c ON a.code COLLATE Latin1_General_100_BIN2=c.code)
  OR EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN @endpoints d ON e.entry_key COLLATE Latin1_General_100_BIN2=d.entry_key)
  OR EXISTS(SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND class=1 AND major_id=OBJECT_ID(N'dbo.inventory_movements') AND minor_id=0 AND permission_name=N'SELECT' AND state=N'G') OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'inventory-read.registryDeploy')
  THROW 51993,'Inventory read PRE registry or grant differs. Reconcile before execution.',1;
  DECLARE @pre_movement int,@pre_batches int,@pre_allocations int;
  EXECUTE AS USER=N'ProductFlow_App';
  SELECT @pre_movement=HAS_PERMS_BY_NAME(N'dbo.inventory_movements',N'OBJECT',N'SELECT'),@pre_batches=HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'SELECT'),@pre_allocations=HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'SELECT');
  REVERT;
  IF ISNULL(@pre_batches,0)<>1 OR ISNULL(@pre_allocations,0)<>1 OR ISNULL(@pre_movement,-1)<>0 THROW 51996,'Inventory PRE effective runtime permission differs.',1;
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
  (N'invoices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.invoices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
  DECLARE @grants_before table(principal_id int,class_id int,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grants_before SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
  DECLARE @now datetime2=SYSUTCDATETIME();
  INSERT dbo.permissions(permission_type_id,code,label,description,active) SELECT 1,code,code,code,1 FROM @codes;
  INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) SELECT p.code,p.id,101,1,N'INV-READ-001' FROM dbo.permissions p JOIN @codes c ON p.code COLLATE Latin1_General_100_BIN2=c.code;
  INSERT dbo.role_permissions(role_id,permission_id,granted_at) SELECT e.role_id,p.id,@now FROM @assignments e JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code;
  INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) SELECT a.id,N'REST',e.route_template,N'GET',e.entry_key FROM @endpoints e JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2=e.code;
  GRANT SELECT ON OBJECT::dbo.inventory_movements TO ProductFlow_Runtime;
  IF (SELECT COUNT(*) FROM dbo.permissions)<>67 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>78 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>96 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>46
  OR EXISTS(SELECT 1 FROM @codes c WHERE NOT EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id WHERE p.code COLLATE Latin1_General_100_BIN2=c.code AND p.permission_type_id=1 AND p.active=1 AND a.code COLLATE Latin1_General_100_BIN2=c.code AND a.account_type_id=101 AND a.active=1 AND a.registry_version=N'INV-READ-001'))
  OR EXISTS(SELECT 1 FROM @assignments e WHERE NOT EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code COLLATE Latin1_General_100_BIN2=e.code AND rp.role_id=e.role_id AND rp.revoked_at IS NULL))
  OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN @codes c ON p.code COLLATE Latin1_General_100_BIN2=c.code JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE NOT EXISTS(SELECT 1 FROM @assignments e WHERE e.code=c.code AND e.role_id=rp.role_id))
  OR EXISTS(SELECT 1 FROM @endpoints d WHERE NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code COLLATE Latin1_General_100_BIN2=d.code AND e.entry_key COLLATE Latin1_General_100_BIN2=d.entry_key AND e.route_template COLLATE Latin1_General_100_BIN2=d.route_template AND e.kind=N'REST' AND e.http_method=N'GET'))
  OR NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND class=1 AND major_id=OBJECT_ID(N'dbo.inventory_movements') AND minor_id=0 AND permission_name=N'SELECT' AND state=N'G')
  THROW 51994,'Inventory read POST registry or permission differs.',1;
  DECLARE @grants_after table(principal_id int,class_id int,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @grants_after SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
INSERT @grants_before VALUES(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),1,OBJECT_ID(N'dbo.inventory_movements'),0,N'SELECT','G');
IF EXISTS(SELECT * FROM @grants_before EXCEPT SELECT * FROM @grants_after) OR EXISTS(SELECT * FROM @grants_after EXCEPT SELECT * FROM @grants_before) THROW 51995,'Unexpected runtime or guarded permission difference.',1;
  DECLARE @app_select int,@app_batches int,@app_allocations int;
EXECUTE AS USER=N'ProductFlow_App';
SELECT @app_select=HAS_PERMS_BY_NAME(N'dbo.inventory_movements',N'OBJECT',N'SELECT'),@app_batches=HAS_PERMS_BY_NAME(N'dbo.inventory_batches',N'OBJECT',N'SELECT'),@app_allocations=HAS_PERMS_BY_NAME(N'dbo.seller_allocations',N'OBJECT',N'SELECT');
REVERT;
IF ISNULL(@app_batches,0)<>1 OR ISNULL(@app_allocations,0)<>1 OR ISNULL(@app_select,0)<>1 THROW 51996,'Restricted runtime effective Inventory SELECT missing.',1;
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
  (N'invoices',HASHBYTES('SHA2_256',(SELECT * FROM dbo.invoices ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
  IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @after) OR EXISTS(SELECT * FROM @after EXCEPT SELECT * FROM @before) THROW 51997,'Inventory read business data changed.',1;
  INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta) SELECT N'inventory-read.registryDeploy',N'applied',@now,(SELECT ORIGINAL_LOGIN() AS executionLogin,N'INV-READ-001' AS approval,@manifest_hash AS manifestSha256,@backup_id AS backupSetId,JSON_QUERY((SELECT table_name,CONVERT(varchar(64),digest,2) AS sha256 FROM @before ORDER BY table_name FOR JSON PATH)) AS businessDigests FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
  COMMIT TRANSACTION;
  SELECT id AS deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'inventory-read.registryDeploy';
END TRY
BEGIN CATCH
  IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
