-- CUSTOMER-MASTER-001 draft Customer master deployment; separate exact execution approval required; ordinary SSMS.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @manifest_hash varchar(64)='d50f10b48fc864268179d217cbaa3501e6997a6a3d620f174e4728fd8c322f7a';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'CUSTOMER_MASTER_001_verified_backup_set_id'));
DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();
SET IMPLICIT_TRANSACTIONS OFF;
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
  THROW 51990,'CUSTOMER-MASTER-001 target or owner gate failed.',1;
IF ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'CUSTOMER_MASTER_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
   OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'CUSTOMER_MASTER_001_backup_verified')),0)<>1
   OR NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>4019
      AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
      AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
  THROW 51991,'CUSTOMER-MASTER-001 exact approval or verified backup prerequisite failed.',1;
IF EXISTS(SELECT 1 FROM sys.dm_exec_sessions WHERE is_user_process=1 AND session_id<>@@SPID AND database_id=DB_ID()) OR EXISTS(SELECT 1 FROM sys.dm_exec_requests WHERE session_id<>@@SPID AND database_id=DB_ID()) THROW 51990,'Customer maintenance quiescence gate failed.',1;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo'))<>48 OR (SELECT COUNT(*) FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id WHERE t.schema_id=SCHEMA_ID(N'dbo'))<>335 THROW 51992,'Business schema count differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.customers') AND i.name=N'UQ_customers_code' AND i.is_unique=1 AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'code') THROW 51992,'Customer code uniqueness differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.customers') AND name=N'CK_customers_status_id' AND is_disabled=0 AND is_not_trusted=0) OR EXISTS(SELECT 1 FROM dbo.customers WHERE status_id NOT IN(1,2)) THROW 51992,'Customer status constraint differs.',1;
IF EXISTS(SELECT 1 FROM dbo.customers WHERE mobile IS NOT NULL GROUP BY CASE WHEN LEN(mobile)=11 AND mobile LIKE N'09%' THEN N'+98'+SUBSTRING(mobile,2,10) ELSE mobile END HAVING COUNT(*)>1) THROW 51992,'Normalized Customer mobile duplicates exist.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND active=1 AND account_type_id=101) OR (SELECT COUNT(*) FROM dbo.permission_types WHERE is_active=1 AND ((id=1 AND code=N'READ') OR (id=2 AND code=N'CREATE') OR (id=3 AND code=N'UPDATE')))<>3 THROW 51992,'Admin role or operation permission types differ.',1;
IF NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App')) OR NOT EXISTS(SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')) THROW 51992,'Restricted principals differ.',1;
IF (SELECT CASE WHEN COUNT(*)=1 AND MAX(id)=386 THEN 1 ELSE 0 END FROM dbo.authorization_audit WHERE action_code=N'variant-lifecycle.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(safe_delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'e38c4ea96fbe08c8f5d0b7cda0ee298bd5780309feb61d9e783ae79fe1074fba' COLLATE Latin1_General_100_BIN2 AND TRY_CONVERT(int,JSON_VALUE(safe_delta,'$.backupSetId'))<@backup_id)<>1 THROW 51992,'Variant lifecycle dependency differs.',1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_customers_price_list_id' AND parent_object_id=OBJECT_ID(N'dbo.customers') AND referenced_object_id=OBJECT_ID(N'dbo.price_lists') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0) THROW 51992,'Customer reference safeguard differs: FK_customers_price_list_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_order_revisions_customer_id' AND parent_object_id=OBJECT_ID(N'dbo.order_revisions') AND referenced_object_id=OBJECT_ID(N'dbo.customers') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0) THROW 51992,'Customer reference safeguard differs: FK_order_revisions_customer_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_orders_customer_id' AND parent_object_id=OBJECT_ID(N'dbo.orders') AND referenced_object_id=OBJECT_ID(N'dbo.customers') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0) THROW 51992,'Customer reference safeguard differs: FK_orders_customer_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_product_prices_customer_id' AND parent_object_id=OBJECT_ID(N'dbo.product_prices') AND referenced_object_id=OBJECT_ID(N'dbo.customers') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0) THROW 51992,'Customer reference safeguard differs: FK_product_prices_customer_id.',1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_users_customer_id' AND parent_object_id=OBJECT_ID(N'dbo.users') AND referenced_object_id=OBJECT_ID(N'dbo.customers') AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0) THROW 51992,'Customer reference safeguard differs: FK_users_customer_id.',1;
DECLARE @expected_columns TABLE(name sysname COLLATE Latin1_General_100_BIN2,type_name sysname COLLATE Latin1_General_100_BIN2,max_length smallint,is_nullable bit,collation_name sysname COLLATE Latin1_General_100_BIN2 NULL);
INSERT @expected_columns VALUES (N'id',N'int',4,0,NULL),
(N'code',N'nvarchar',120,0,N'Latin1_General_100_BIN2'),
(N'name',N'nvarchar',200,0,N'Latin1_General_100_CI_AS_SC'),
(N'business_name',N'nvarchar',320,1,N'Latin1_General_100_CI_AS_SC'),
(N'mobile',N'nvarchar',32,1,N'Latin1_General_100_BIN2'),
(N'type',N'nvarchar',120,0,N'Latin1_General_100_CI_AS_SC'),
(N'group',N'nvarchar',120,0,N'Latin1_General_100_CI_AS_SC'),
(N'price_list_id',N'int',4,0,NULL),
(N'debt',N'bigint',8,0,NULL),
(N'credit_limit',N'bigint',8,0,NULL),
(N'offer_bps',N'int',4,0,NULL),
(N'status_id',N'int',4,0,NULL);
DECLARE @actual_columns TABLE(name sysname COLLATE Latin1_General_100_BIN2,type_name sysname COLLATE Latin1_General_100_BIN2,max_length smallint,is_nullable bit,collation_name sysname COLLATE Latin1_General_100_BIN2 NULL);
INSERT @actual_columns SELECT name,TYPE_NAME(user_type_id),max_length,is_nullable,collation_name FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.customers');
IF EXISTS(SELECT * FROM @expected_columns EXCEPT SELECT * FROM @actual_columns) OR EXISTS(SELECT * FROM @actual_columns EXCEPT SELECT * FROM @expected_columns) THROW 51992,'Customer physical columns differ.',1;
DECLARE @expected_grants TABLE(grantee_principal_id int,class tinyint,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
INSERT @expected_grants VALUES (5,0,0,0,N'CONNECT','G'),
(5,1,18099105,0,N'INSERT','G'),
(5,1,18099105,0,N'SELECT','G'),
(5,1,50099219,0,N'INSERT','G'),
(5,1,50099219,0,N'SELECT','G'),
(5,1,82099333,0,N'INSERT','G'),
(5,1,82099333,0,N'SELECT','G'),
(5,1,114099447,0,N'INSERT','G'),
(5,1,114099447,0,N'SELECT','G'),
(5,1,146099561,0,N'INSERT','G'),
(5,1,146099561,0,N'SELECT','G'),
(5,1,178099675,0,N'SELECT','G'),
(5,1,210099789,0,N'SELECT','G'),
(5,1,210099789,4,N'UPDATE','G'),
(5,1,210099789,5,N'UPDATE','G'),
(5,1,251147940,0,N'SELECT','G'),
(5,1,258099960,0,N'INSERT','G'),
(5,1,258099960,0,N'SELECT','G'),
(5,1,267147997,0,N'SELECT','G'),
(5,1,283148054,0,N'SELECT','G'),
(5,1,290100074,0,N'INSERT','G'),
(5,1,750625717,0,N'ALTER','D'),
(5,1,750625717,0,N'CONTROL','D'),
(5,1,750625717,0,N'DELETE','D'),
(5,1,750625717,0,N'INSERT','D'),
(5,1,750625717,0,N'REFERENCES','D'),
(5,1,750625717,0,N'SELECT','D'),
(5,1,750625717,0,N'UPDATE','D'),
(5,1,750625717,0,N'VIEW DEFINITION','D'),
(5,1,795149878,0,N'SELECT','G'),
(5,1,901578250,0,N'SELECT','G'),
(5,1,949578421,0,N'SELECT','G'),
(5,1,997578592,0,N'SELECT','G'),
(5,1,1061578820,0,N'SELECT','G'),
(5,1,1109578991,0,N'SELECT','G'),
(5,1,1157579162,0,N'SELECT','G'),
(5,1,1205579333,0,N'SELECT','G'),
(5,1,1237579447,0,N'SELECT','G'),
(5,1,1243151474,0,N'SELECT','G'),
(5,1,1269579561,0,N'SELECT','G'),
(5,1,1515152443,0,N'SELECT','G'),
(5,1,1579152671,0,N'SELECT','G'),
(5,1,1675153013,0,N'SELECT','G'),
(5,1,1733581214,2,N'SELECT','G'),
(5,1,1733581214,3,N'SELECT','G'),
(5,1,1733581214,4,N'SELECT','G'),
(5,1,1733581214,6,N'SELECT','G'),
(5,1,1733581214,7,N'SELECT','G'),
(5,1,1733581214,8,N'SELECT','G'),
(5,1,1797581442,0,N'SELECT','G'),
(5,1,1829581556,0,N'SELECT','G'),
(5,1,1861581670,0,N'SELECT','G'),
(5,1,1909581841,0,N'SELECT','G'),
(5,1,1941581955,0,N'SELECT','G'),
(5,1,1989582126,0,N'SELECT','G'),
(5,1,2021582240,0,N'SELECT','G'),
(5,1,2053582354,0,N'SELECT','G'),
(5,1,2085582468,0,N'SELECT','G'),
(5,1,2117582582,0,N'INSERT','G'),
(5,1,2117582582,0,N'SELECT','G'),
(5,1,2117582582,6,N'UPDATE','G'),
(5,1,2117582582,7,N'UPDATE','G'),
(5,1,2117582582,8,N'UPDATE','G'),
(5,1,2117582582,10,N'UPDATE','G'),
(5,1,2117582582,11,N'UPDATE','G'),
(5,1,2117582582,12,N'UPDATE','G'),
(9,0,0,0,N'CONNECT','G'),
(9,1,235147883,0,N'EXECUTE','G'),
(9,1,331148225,0,N'EXECUTE','G'),
(9,1,347148282,0,N'EXECUTE','G'),
(9,1,523148909,0,N'EXECUTE','G'),
(9,1,539148966,0,N'EXECUTE','G'),
(9,1,555149023,0,N'EXECUTE','G'),
(9,1,651149365,0,N'EXECUTE','G'),
(9,1,667149422,0,N'EXECUTE','G'),
(9,1,683149479,0,N'EXECUTE','G'),
(9,1,715149593,0,N'EXECUTE','G'),
(9,1,731149650,0,N'EXECUTE','G'),
(9,1,747149707,0,N'EXECUTE','G'),
(9,1,750625717,0,N'ALTER','D'),
(9,1,750625717,0,N'CONTROL','D'),
(9,1,750625717,0,N'DELETE','D'),
(9,1,750625717,0,N'INSERT','D'),
(9,1,750625717,0,N'REFERENCES','D'),
(9,1,750625717,0,N'SELECT','D'),
(9,1,750625717,0,N'UPDATE','D'),
(9,1,750625717,0,N'VIEW DEFINITION','D'),
(9,1,779149821,0,N'EXECUTE','G'),
(9,1,891150220,0,N'EXECUTE','G'),
(9,1,907150277,0,N'EXECUTE','G'),
(9,1,1179151246,0,N'EXECUTE','G'),
(9,1,1195151303,0,N'EXECUTE','G'),
(9,1,1211151360,0,N'EXECUTE','G'),
(9,1,1419152101,0,N'EXECUTE','G'),
(9,1,1435152158,0,N'EXECUTE','G'),
(9,1,1451152215,0,N'EXECUTE','G'),
(9,1,1467152272,0,N'EXECUTE','G'),
(9,1,1550628567,0,N'EXECUTE','G'),
(9,1,1566628624,0,N'EXECUTE','G'),
(9,1,1582628681,0,N'EXECUTE','G'),
(9,1,1598628738,0,N'EXECUTE','G'),
(9,1,1614628795,0,N'EXECUTE','G'),
(9,1,1646628909,0,N'EXECUTE','G'),
(9,1,1662628966,0,N'EXECUTE','G'),
(9,1,1678629023,0,N'EXECUTE','G'),
(9,1,1694629080,0,N'EXECUTE','G'),
(9,1,1742629251,0,N'EXECUTE','G'),
(9,1,1758629308,0,N'EXECUTE','G'),
(9,1,1774629365,0,N'EXECUTE','G'),
(9,1,1790629422,0,N'EXECUTE','G'),
(9,1,1803153469,0,N'EXECUTE','G'),
(9,1,1806629479,0,N'EXECUTE','G'),
(9,1,1822629536,0,N'EXECUTE','G'),
(9,1,1835153583,0,N'EXECUTE','G'),
(9,1,1838629593,0,N'EXECUTE','G'),
(9,1,1854629650,0,N'EXECUTE','G'),
(9,1,1870629707,0,N'EXECUTE','G'),
(9,1,1886629764,0,N'EXECUTE','G'),
(9,1,1899153811,0,N'EXECUTE','G'),
(9,1,1902629821,0,N'EXECUTE','G'),
(9,1,1915153868,0,N'EXECUTE','G'),
(9,1,1918629878,0,N'EXECUTE','G'),
(9,1,1934629935,0,N'EXECUTE','G'),
(9,1,1947153982,0,N'EXECUTE','G'),
(9,1,1950629992,0,N'EXECUTE','G'),
(9,1,1963154039,0,N'EXECUTE','G'),
(9,1,1966630049,0,N'EXECUTE','G'),
(9,1,1982630106,0,N'EXECUTE','G'),
(10,0,0,0,N'CONNECT','G');
DECLARE @actual_grants TABLE(grantee_principal_id int,class tinyint,major_id int,minor_id int,permission_name nvarchar(128),state char(1));
IF (SELECT COUNT(*) FROM dbo.permissions)<>74 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>85 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>103 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>54 THROW 51992,'Customer registry differs.',1;
IF EXISTS(SELECT 1 FROM dbo.permissions WHERE code IN(N'customers.read',N'customers.create',N'customers.update')) OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code IN(N'customers.read',N'customers.create',N'customers.update')) OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key IN(N'customers.master.list.get',N'customers.master.options.get',N'customers.master.create.post',N'customers.master.update.patch')) OR OBJECT_ID(N'guarded.CreateCustomerMaster',N'P') IS NOT NULL OR OBJECT_ID(N'guarded.EditCustomerMaster',N'P') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'customer-master.registryDeploy') OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id IN(53,54)) THROW 51992,'Customer master already deployed or partially present.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.AdjustInventoryStock')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C7EB560A4678F4292C0AA5497E47D02B410C24E06252377FB7398228D6AF1892' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: AdjustInventoryStock.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'5725ABA19ACF5BF4444B366E9269994886FC683E49D93697B2024E075AD28BA5' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F51D960C87EBC179F205AE655695809F09A750A455FF471BC09C974896323E91' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'99E8787A102F11B260265CE27A3A2C85DCFA8A28A58A19F7BADB102AEE9D7CE6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditProductMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditProductMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditUnitMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditUnitMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantUnits')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1899B7B116A09E78534DB5CE4F18B7E56A1581C817E7EBFEA9CCB95CAE48A6E8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantUnits.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'4688EC7ACAB22CB55C308E62A8AFC8767798B726E5FDC57B5D915A21C590B517' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'8CB6D4B4CDFCA0FFF56A77483347302317EC9B64506AEE3B1A230FF7040717B6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RemoveUnusedUnit')))),2),'') COLLATE Latin1_General_100_BIN2<>N'731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RemoveUnusedUnit.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1ADCAE7AF729C02FFFA52A471F7F155BF20FE8A3AD421DA4F29593FFF4B2F71C' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'6DD3667DB88F267049AFAB6613127D061528A39033C0615C15E1EE35CE95673B' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.SetProductPublication')))),2),'') COLLATE Latin1_General_100_BIN2<>N'BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: SetProductPublication.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ClaimReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'DE57ACEAAFB500FC1852A360C91BE9D413805C30720ACCA873ABC53159C201FC' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ClaimReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CustomerByMobile')))),2),'') COLLATE Latin1_General_100_BIN2<>N'49457671B6BB719AED36C8A9A4739B29E37A7C8E04141666D516D31F94151574' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CustomerByMobile.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.LockBoundary')))),2),'') COLLATE Latin1_General_100_BIN2<>N'3362CA8BA4BD1AE8CD600300B43D0195CDB43878A44416B2779F96029E13BA7E' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: LockBoundary.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ProvisionCustomer')))),2),'') COLLATE Latin1_General_100_BIN2<>N'2F97D69321543FF0F12D2F3EB4F4379385783F75810C7D8F24B1E59950646C6A' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ProvisionCustomer.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterCustomer')))),2),'') COLLATE Latin1_General_100_BIN2<>N'593C6E85D20E74A7E33B85EB2BBDC867FAB2646685D828329F241C2940C272E4' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterCustomer.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.StaffAction')))),2),'') COLLATE Latin1_General_100_BIN2<>N'B8B39EB6B8EF89A0A2BFBFEC4D4592E0741A7CEE4F2D5B983A73CC2013E2110F' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: StaffAction.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ValidMobile')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F775FEDE560A87CBB238C964ACD99C2FA0BAB662A097B51A6CC19A411426EBBE' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ValidMobile.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.WriteReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'6077F013ADFABC27E25E2756AF01F2F0B43F9535252313F7A5FF6408D6BDF337' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: WriteReceipt.',1;
DECLARE @pre_definition nvarchar(max),@pre_differences int,@pre_comparison nvarchar(max);
SELECT @pre_definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @pre_definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @pre_comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@pre_definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @pre_comparison,N'@differences int OUTPUT',@differences=@pre_differences OUTPUT;
IF ISNULL(@pre_differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DELETE FROM @actual_grants;
INSERT @actual_grants SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
IF EXISTS(SELECT * FROM @expected_grants EXCEPT SELECT * FROM @actual_grants) OR EXISTS(SELECT * FROM @actual_grants EXCEPT SELECT * FROM @expected_grants) THROW 51996,'Restricted grant inventory differs.',1;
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
(N'product_categories',HASHBYTES('SHA2_256',(SELECT id,code,label,parent_id,hierarchy_path.ToString() AS hierarchy_path FROM dbo.product_categories ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'customers',HASHBYTES('SHA2_256',(SELECT * FROM dbo.customers ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'price_lists',HASHBYTES('SHA2_256',(SELECT * FROM dbo.price_lists ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'users',HASHBYTES('SHA2_256',(SELECT * FROM dbo.users ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
DECLARE @expected_digests TABLE(table_name sysname PRIMARY KEY,digest binary(32));
INSERT @expected_digests VALUES (N'central_batch_balances',NULL),
(N'inventory_batches',CONVERT(binary(32),'66A86DDF03539FF460C785F59B12584637BDBA41739450152391A26A24A24FB0',2)),
(N'inventory_movements',NULL),
(N'inventory_stock_operations',NULL),
(N'inventory_stock_postings',NULL),
(N'invoices',CONVERT(binary(32),'7363F359C76411659E370094E0567E4AA44B659D3736075C51EF583E6F67FA09',2)),
(N'order_items',CONVERT(binary(32),'729289E17383CA94F408E597709CB5D4CA46F73F01F1499BDA329457E4DAAA32',2)),
(N'order_revisions',CONVERT(binary(32),'F158D3F0F22C59CCA4A61C0826930EEC799C56DEE6959C0487B7DAEFD3E1E0CA',2)),
(N'orders',CONVERT(binary(32),'77B26708C9C4F22E092112317327D22258D745EBDA83F0815B3D513E9815B517',2)),
(N'product_categories',CONVERT(binary(32),'33626FC242863B89F5052C9EF903C5B15D8852C812DF87D245A08CFFA9297010',2)),
(N'product_prices',CONVERT(binary(32),'2EC43824E9545923A1E311B7287A518BF3FF86CD8B91827818AB29043A489566',2)),
(N'product_variants',CONVERT(binary(32),'5FC9EB8D960E6FDB2E99725F377C811B847496DE917520A22D46B249DDC28502',2)),
(N'products',CONVERT(binary(32),'14DC24B71D00C36003C73C1E3617B37D2CB5A5EC07F67F345BA2CAFCEFF43133',2)),
(N'seller_allocations',CONVERT(binary(32),'9B4615A596C1229374B5BD33D81FD78530F989B30BB051DF11F35EDF603987D9',2)),
(N'suppliers',NULL),
(N'unit_compatibilities',CONVERT(binary(32),'821DAE925CD68EB3809DDFF58F76A181D970CC3A2A18EE4D5510F80FE2BC6DE9',2)),
(N'units',CONVERT(binary(32),'7661CF6F87971AEA5A6FBA96D7FFDC2D73FD5B30407B692D7074357510E7423C',2)),
(N'variant_units',CONVERT(binary(32),'5A00024953DEC543EE3D734F9A99311EA01EFFD940BF8163CD4473F225E41145',2)),
(N'customers',CONVERT(binary(32),'9CDE30F22EFA6A803E10C0EDC818627878CDEEC446F1A067FED72F38FFC49D9A',2)),
(N'price_lists',CONVERT(binary(32),'8058F86EF31E814011ACAA9CA1E50BEECBF89ED201CDCE6810E5C2130486CA65',2)),
(N'users',CONVERT(binary(32),'325E55DD189760AE7921EDE7F785DAD7B6A524EC3693B7AF33D3626B34C66464',2));
IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @expected_digests) OR EXISTS(SELECT * FROM @expected_digests EXCEPT SELECT * FROM @before) THROW 51997,'Business checkpoint differs.',1;
ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure CHECK (procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54));
EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.CreateCustomerMaster
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@name nvarchar(4000),@business_name nvarchar(4000),@mobile nvarchar(4000),@type nvarchar(4000),@group nvarchar(4000),@price_list int
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 53,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
      OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
      OR guarded.StaffAction(@actor,N''customers.read'',N''customers.read'',@now)=0
      OR guarded.StaffAction(@actor,N''customers.create'',N''customers.create'',@now)=0
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @name IS NULL OR DATALENGTH(@name) NOT BETWEEN 2 AND 200 OR DATALENGTH(@name)<>DATALENGTH(TRIM(@whitespace FROM @name COLLATE Latin1_General_100_BIN2))
      OR (@business_name IS NOT NULL AND (DATALENGTH(@business_name) NOT BETWEEN 2 AND 320 OR DATALENGTH(@business_name)<>DATALENGTH(TRIM(@whitespace FROM @business_name COLLATE Latin1_General_100_BIN2))))
      OR @group IS NULL OR DATALENGTH(@group) NOT BETWEEN 2 AND 120 OR DATALENGTH(@group)<>DATALENGTH(TRIM(@whitespace FROM @group COLLATE Latin1_General_100_BIN2))
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF NOT EXISTS(SELECT 1 FROM dbo.customers WITH(UPDLOCK,HOLDLOCK) WHERE [group] COLLATE Latin1_General_100_BIN2=@group COLLATE Latin1_General_100_BIN2)
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF @mobile IS NULL OR DATALENGTH(@mobile) NOT BETWEEN 6 AND 32 OR guarded.ValidMobile(CONVERT(nvarchar(16),@mobile))=0 OR @type IS NULL OR @type COLLATE Latin1_General_100_BIN2 NOT IN(N''individual'',N''business'')
      OR DATALENGTH(@type)<>DATALENGTH(TRIM(@type))
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF @price_list IS NULL SELECT @price_list=id FROM dbo.price_lists WHERE code=N''retail'';
    IF @price_list IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.price_lists WITH(UPDLOCK,HOLDLOCK) WHERE id=@price_list)
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    DECLARE @national nvarchar(16)=CASE WHEN LEN(@mobile)=13 AND @mobile LIKE N''+989%'' THEN N''0''+SUBSTRING(@mobile,4,10) END;
    -- ProvisionCustomer and RegisterCustomer use this same exclusive LockBoundary and alias-aware lookup.
    IF EXISTS(SELECT 1 FROM guarded.CustomerByMobile(CONVERT(nvarchar(16),@mobile)))
      OR EXISTS(SELECT 1 FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE mobile IN(@mobile,@national))
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    DECLARE @code nvarchar(60)=N''PF-''+CONVERT(nvarchar(36),@request_id);
    IF EXISTS(SELECT 1 FROM dbo.customers WITH(UPDLOCK,HOLDLOCK,INDEX(UQ_customers_code)) WHERE code=@code)
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    INSERT dbo.customers(code,name,business_name,mobile,type,[group],status_id,price_list_id,debt,credit_limit,offer_bps)
      VALUES(@code,@name,@business_name,@mobile,@type,@group,1,@price_list,0,0,0);
    DECLARE @customer int=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      SELECT @actor,N''customers.create'',N''applied'',@now,(SELECT @customer customerId FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 53,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@customer,0;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@customer AS resource_id,CONVERT(bigint,0) AS resource_version;
END;';
EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.EditCustomerMaster
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@customer int,@expected_state nvarchar(4000),@name nvarchar(4000),@business_name nvarchar(4000),@has_mobile bit,@mobile nvarchar(4000),@group nvarchar(4000),@price_list int
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 54,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
      OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
      OR guarded.StaffAction(@actor,N''customers.read'',N''customers.read'',@now)=0
      OR guarded.StaffAction(@actor,N''customers.update'',N''customers.update'',@now)=0
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @name IS NULL OR DATALENGTH(@name) NOT BETWEEN 2 AND 200 OR DATALENGTH(@name)<>DATALENGTH(TRIM(@whitespace FROM @name COLLATE Latin1_General_100_BIN2))
      OR (@business_name IS NOT NULL AND (DATALENGTH(@business_name) NOT BETWEEN 2 AND 320 OR DATALENGTH(@business_name)<>DATALENGTH(TRIM(@whitespace FROM @business_name COLLATE Latin1_General_100_BIN2))))
      OR @group IS NULL OR DATALENGTH(@group) NOT BETWEEN 2 AND 120 OR DATALENGTH(@group)<>DATALENGTH(TRIM(@whitespace FROM @group COLLATE Latin1_General_100_BIN2))
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF NOT EXISTS(SELECT 1 FROM dbo.customers WITH(UPDLOCK,HOLDLOCK) WHERE [group] COLLATE Latin1_General_100_BIN2=@group COLLATE Latin1_General_100_BIN2)
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF @customer IS NULL OR @customer<=0 OR @expected_state IS NULL OR DATALENGTH(@expected_state)<>128
      OR @expected_state COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9A-F]%'' OR @has_mobile IS NULL OR (@has_mobile=0 AND @mobile IS NOT NULL)
      OR (@has_mobile=1 AND (@mobile IS NULL OR DATALENGTH(@mobile) NOT BETWEEN 6 AND 32 OR guarded.ValidMobile(CONVERT(nvarchar(16),@mobile))=0)) OR @price_list IS NULL
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@linked bit;
    SELECT @linked=link.linked,@state=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',(SELECT c.id,c.code,c.name,c.business_name,c.mobile,c.type,c.[group],c.status_id,c.price_list_id,link.linked FOR JSON PATH,INCLUDE_NULL_VALUES,WITHOUT_ARRAY_WRAPPER)),2)
    FROM dbo.customers c WITH(UPDLOCK,HOLDLOCK)
    CROSS APPLY(SELECT CONVERT(bit,CASE WHEN EXISTS(SELECT 1 FROM dbo.users u WITH(UPDLOCK,HOLDLOCK) WHERE u.customer_id=c.id) THEN 1 ELSE 0 END) AS linked) link WHERE c.id=@customer;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2 OR (@linked=1 AND @has_mobile=1)
      OR NOT EXISTS(SELECT 1 FROM dbo.price_lists WITH(UPDLOCK,HOLDLOCK) WHERE id=@price_list)
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    IF @has_mobile=1
    BEGIN
      DECLARE @national nvarchar(16)=CASE WHEN LEN(@mobile)=13 AND @mobile LIKE N''+989%'' THEN N''0''+SUBSTRING(@mobile,4,10) END;
      IF EXISTS(SELECT 1 FROM guarded.CustomerByMobile(CONVERT(nvarchar(16),@mobile)) WHERE id<>@customer)
        OR EXISTS(SELECT 1 FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE mobile IN(@mobile,@national))
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    END;
    UPDATE dbo.customers SET name=@name,business_name=@business_name,mobile=CASE WHEN @has_mobile=1 THEN @mobile ELSE mobile END,[group]=@group,price_list_id=@price_list WHERE id=@customer;
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      SELECT @actor,N''customers.update'',N''applied'',@now,(SELECT @customer customerId,@has_mobile mobileSupplied FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 54,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@customer,0;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@customer AS resource_id,CONVERT(bigint,0) AS resource_version;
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
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move''),(31,N''catalog.units.create''),(32,N''catalog.units.update''),(33,N''catalog.units.remove''),(34,N''catalog.products.create''),(35,N''catalog.products.update''),(36,N''catalog.products.publish''),(37,N''catalog.variants.update''),(38,N''catalog.variants.create''),(39,N''catalog.variants.units.update''),(40,N''catalog.prices.create''),(41,N''catalog.prices.update''),(42,N''catalog.prices.remove''),(43,N''catalog.suppliers.create''),(44,N''catalog.suppliers.update''),(45,N''catalog.suppliers.archive''),(46,N''catalog.suppliers.restore''),(47,N''inventory.batches.create''),(48,N''inventory.adjustments.create''),(49,N''catalog.products.archive''),(50,N''catalog.products.restore''),(51,N''catalog.variants.archive''),(52,N''catalog.variants.restore''),(53,N''customers.create''),(54,N''customers.update'')) actions(id,code)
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
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';
DECLARE @permission_id int,@action_id int;
INSERT dbo.permissions(permission_type_id,code,label,description,active) VALUES(1,N'customers.read',N'customers.read',N'customers.read',1);
SET @permission_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) VALUES(N'customers.read',@permission_id,101,1,N'CUSTOMER-MASTER-001');
SET @action_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES(201,@permission_id,SYSUTCDATETIME());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/customers',N'GET',N'customers.master.list.get');
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/customers/options',N'GET',N'customers.master.options.get');
INSERT dbo.permissions(permission_type_id,code,label,description,active) VALUES(2,N'customers.create',N'customers.create',N'customers.create',1);
SET @permission_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) VALUES(N'customers.create',@permission_id,101,1,N'CUSTOMER-MASTER-001');
SET @action_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES(201,@permission_id,SYSUTCDATETIME());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/customers',N'POST',N'customers.master.create.post');
GRANT EXECUTE ON OBJECT::guarded.CreateCustomerMaster TO ProductFlow_GuardedExecutor;
INSERT dbo.permissions(permission_type_id,code,label,description,active) VALUES(3,N'customers.update',N'customers.update',N'customers.update',1);
SET @permission_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) VALUES(N'customers.update',@permission_id,101,1,N'CUSTOMER-MASTER-001');
SET @action_id=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES(201,@permission_id,SYSUTCDATETIME());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES(@action_id,N'REST',N'/api/v1/staff/customers/[id]',N'PATCH',N'customers.master.update.patch');
GRANT EXECUTE ON OBJECT::guarded.EditCustomerMaster TO ProductFlow_GuardedExecutor;
IF (SELECT COUNT(*) FROM dbo.permissions)<>77 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>88 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>106 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>58 THROW 51992,'Customer registry differs.',1;
IF (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'customers.read' AND a.code=p.code AND p.permission_type_id=1 AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'CUSTOMER-MASTER-001' AND rp.role_id=201 AND rp.revoked_at IS NULL)<>1 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'customers.read' AND (rp.role_id<>201 OR rp.revoked_at IS NOT NULL)) THROW 51995,'Customer master authorization differs: customers.read.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'customers.read' AND e.entry_key=N'customers.master.list.get' AND e.route_template=N'/api/v1/staff/customers' AND e.http_method=N'GET' AND e.kind=N'REST') THROW 51995,'Customer endpoint differs: customers.master.list.get.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'customers.read' AND e.entry_key=N'customers.master.options.get' AND e.route_template=N'/api/v1/staff/customers/options' AND e.http_method=N'GET' AND e.kind=N'REST') THROW 51995,'Customer endpoint differs: customers.master.options.get.',1;
IF (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'customers.create' AND a.code=p.code AND p.permission_type_id=2 AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'CUSTOMER-MASTER-001' AND rp.role_id=201 AND rp.revoked_at IS NULL)<>1 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'customers.create' AND (rp.role_id<>201 OR rp.revoked_at IS NOT NULL)) THROW 51995,'Customer master authorization differs: customers.create.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'customers.create' AND e.entry_key=N'customers.master.create.post' AND e.route_template=N'/api/v1/staff/customers' AND e.http_method=N'POST' AND e.kind=N'REST') THROW 51995,'Customer endpoint differs: customers.master.create.post.',1;
IF (SELECT COUNT(*) FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'customers.update' AND a.code=p.code AND p.permission_type_id=3 AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'CUSTOMER-MASTER-001' AND rp.role_id=201 AND rp.revoked_at IS NULL)<>1 OR EXISTS(SELECT 1 FROM dbo.permissions p JOIN dbo.role_permissions rp ON rp.permission_id=p.id WHERE p.code=N'customers.update' AND (rp.role_id<>201 OR rp.revoked_at IS NOT NULL)) THROW 51995,'Customer master authorization differs: customers.update.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE a.code=N'customers.update' AND e.entry_key=N'customers.master.update.patch' AND e.route_template=N'/api/v1/staff/customers/[id]' AND e.http_method=N'PATCH' AND e.kind=N'REST') THROW 51995,'Customer endpoint differs: customers.master.update.patch.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.AdjustInventoryStock')))),2),'') COLLATE Latin1_General_100_BIN2<>N'C7EB560A4678F4292C0AA5497E47D02B410C24E06252377FB7398228D6AF1892' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: AdjustInventoryStock.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'5725ABA19ACF5BF4444B366E9269994886FC683E49D93697B2024E075AD28BA5' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ArchiveVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F51D960C87EBC179F205AE655695809F09A750A455FF471BC09C974896323E91' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ArchiveVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'99E8787A102F11B260265CE27A3A2C85DCFA8A28A58A19F7BADB102AEE9D7CE6' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditProductMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditProductMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditUnitMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditUnitMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantMetadata')))),2),'') COLLATE Latin1_General_100_BIN2<>N'4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantMetadata.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditVariantUnits')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1899B7B116A09E78534DB5CE4F18B7E56A1581C817E7EBFEA9CCB95CAE48A6E8' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditVariantUnits.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ReadOperationReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F1187442E9196D8D2DEA532FAF45AB6DACE619AF8D611FFD31A73C10EEB8C5B0' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ReadOperationReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RecordVerifiedRejection')))),2),'') COLLATE Latin1_General_100_BIN2<>N'D2CB8940195CD1049DFC910205B50E45397FD16A52483E8F8245BD14492C3A72' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RecordVerifiedRejection.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterInventoryOpening')))),2),'') COLLATE Latin1_General_100_BIN2<>N'845DC04B5A021CDF8E2DB0C8384375931C0AB979E11BD96AF573FC4C5927A243' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterInventoryOpening.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RemoveUnusedUnit')))),2),'') COLLATE Latin1_General_100_BIN2<>N'731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RemoveUnusedUnit.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreProduct')))),2),'') COLLATE Latin1_General_100_BIN2<>N'1ADCAE7AF729C02FFFA52A471F7F155BF20FE8A3AD421DA4F29593FFF4B2F71C' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreProduct.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RestoreVariant')))),2),'') COLLATE Latin1_General_100_BIN2<>N'6DD3667DB88F267049AFAB6613127D061528A39033C0615C15E1EE35CE95673B' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RestoreVariant.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.SetProductPublication')))),2),'') COLLATE Latin1_General_100_BIN2<>N'BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: SetProductPublication.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ClaimReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'DE57ACEAAFB500FC1852A360C91BE9D413805C30720ACCA873ABC53159C201FC' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ClaimReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CustomerByMobile')))),2),'') COLLATE Latin1_General_100_BIN2<>N'49457671B6BB719AED36C8A9A4739B29E37A7C8E04141666D516D31F94151574' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CustomerByMobile.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.LockBoundary')))),2),'') COLLATE Latin1_General_100_BIN2<>N'3362CA8BA4BD1AE8CD600300B43D0195CDB43878A44416B2779F96029E13BA7E' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: LockBoundary.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ProvisionCustomer')))),2),'') COLLATE Latin1_General_100_BIN2<>N'2F97D69321543FF0F12D2F3EB4F4379385783F75810C7D8F24B1E59950646C6A' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ProvisionCustomer.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterCustomer')))),2),'') COLLATE Latin1_General_100_BIN2<>N'593C6E85D20E74A7E33B85EB2BBDC867FAB2646685D828329F241C2940C272E4' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: RegisterCustomer.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.StaffAction')))),2),'') COLLATE Latin1_General_100_BIN2<>N'B8B39EB6B8EF89A0A2BFBFEC4D4592E0741A7CEE4F2D5B983A73CC2013E2110F' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: StaffAction.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.ValidMobile')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F775FEDE560A87CBB238C964ACD99C2FA0BAB662A097B51A6CC19A411426EBBE' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: ValidMobile.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.WriteReceipt')))),2),'') COLLATE Latin1_General_100_BIN2<>N'6077F013ADFABC27E25E2756AF01F2F0B43F9535252313F7A5FF6408D6BDF337' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: WriteReceipt.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.CreateCustomerMaster')))),2),'') COLLATE Latin1_General_100_BIN2<>N'F1D4DED9DCE2006149B87D0D1D0CEC4DB1861B294C8F151D8E9447E884949A29' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: CreateCustomerMaster.',1;
IF ISNULL(CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(varbinary(max),OBJECT_DEFINITION(OBJECT_ID(N'guarded.EditCustomerMaster')))),2),'') COLLATE Latin1_General_100_BIN2<>N'6D08555F53212B184D6A24526770FCC3CD5CBEA6E4947DB9C8E95A8728325FA9' COLLATE Latin1_General_100_BIN2 THROW 51994,'Guarded module hash differs: EditCustomerMaster.',1;
DECLARE @post_definition nvarchar(max),@post_differences int,@post_comparison nvarchar(max);
SELECT @post_definition=definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure' AND is_disabled=0 AND is_not_trusted=0;
IF @post_definition IS NULL THROW 51994,'Receipt CHECK missing or untrusted.',1;
SET @post_comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@post_definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54) THEN 1 ELSE 0 END THEN 1 ELSE 0 END) FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
EXEC sys.sp_executesql @post_comparison,N'@differences int OUTPUT',@differences=@post_differences OUTPUT;
IF ISNULL(@post_differences,-1)<>0 THROW 51994,'Receipt allowlist differs.',1;
DECLARE @app_exec int,@writer_exec int,@app_dml int,@writer_dml int,@app_select int;
EXECUTE AS USER=N'ProductFlow_App';
SELECT @app_exec=ISNULL(HAS_PERMS_BY_NAME(N'guarded.CreateCustomerMaster',N'OBJECT',N'EXECUTE'),-10)+ISNULL(HAS_PERMS_BY_NAME(N'guarded.EditCustomerMaster',N'OBJECT',N'EXECUTE'),-10),@app_dml=ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'DELETE'),0),@app_select=ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'SELECT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.users',N'OBJECT',N'SELECT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.price_lists',N'OBJECT',N'SELECT'),0);
REVERT;
EXECUTE AS USER=N'ProductFlow_GuardedWriter';
SELECT @writer_exec=ISNULL(HAS_PERMS_BY_NAME(N'guarded.CreateCustomerMaster',N'OBJECT',N'EXECUTE'),-10)+ISNULL(HAS_PERMS_BY_NAME(N'guarded.EditCustomerMaster',N'OBJECT',N'EXECUTE'),-10),@writer_dml=ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'INSERT'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'UPDATE'),0)+ISNULL(HAS_PERMS_BY_NAME(N'dbo.customers',N'OBJECT',N'DELETE'),0);
REVERT;
IF @app_exec<>0 OR @writer_exec<>2 OR @app_dml<>0 OR @writer_dml<>0 OR @app_select<>3 THROW 51996,'Restricted Customer master boundary differs.',1;
IF EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id IN(53,54)) THROW 51995,'Unexpected Customer operation receipt.',1;
INSERT @expected_grants VALUES (DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),1,OBJECT_ID(N'guarded.CreateCustomerMaster'),0,N'EXECUTE','G'),(DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),1,OBJECT_ID(N'guarded.EditCustomerMaster'),0,N'EXECUTE','G');
DELETE FROM @actual_grants;
INSERT @actual_grants SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions WHERE grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'));
IF EXISTS(SELECT * FROM @expected_grants EXCEPT SELECT * FROM @actual_grants) OR EXISTS(SELECT * FROM @actual_grants EXCEPT SELECT * FROM @expected_grants) THROW 51996,'Restricted grant inventory differs.',1;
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
(N'product_categories',HASHBYTES('SHA2_256',(SELECT id,code,label,parent_id,hierarchy_path.ToString() AS hierarchy_path FROM dbo.product_categories ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'customers',HASHBYTES('SHA2_256',(SELECT * FROM dbo.customers ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'price_lists',HASHBYTES('SHA2_256',(SELECT * FROM dbo.price_lists ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES))),
(N'users',HASHBYTES('SHA2_256',(SELECT * FROM dbo.users ORDER BY id FOR JSON PATH,INCLUDE_NULL_VALUES)));
IF EXISTS(SELECT * FROM @before EXCEPT SELECT * FROM @after) OR EXISTS(SELECT * FROM @after EXCEPT SELECT * FROM @before) THROW 51997,'Business data differs.',1;
INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta) SELECT N'customer-master.registryDeploy',N'applied',SYSUTCDATETIME(),(SELECT ORIGINAL_LOGIN() executionLogin,N'CUSTOMER-MASTER-001' approval,@manifest_hash manifestSha256,@backup_id backupSetId,JSON_QUERY((SELECT table_name,CONVERT(varchar(64),digest,2) sha256 FROM @before ORDER BY table_name FOR JSON PATH)) businessDigests FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
COMMIT TRANSACTION;
SELECT id deployment_audit_id,outcome FROM dbo.authorization_audit WHERE action_code=N'customer-master.registryDeploy';
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK TRANSACTION; THROW; END CATCH;
