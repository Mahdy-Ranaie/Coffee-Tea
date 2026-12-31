-- REVIEW TEMPLATE ONLY. Each future addition or removal requires a new exact owner-approved
-- SQL artifact and manifest binding the operation, pair, expected presence and recovery checkpoint.
-- No approved future pair change is supplied here; this template stops at the unset inputs.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET IMPLICIT_TRANSACTIONS OFF;
DECLARE @operation varchar(6)=NULL,
        @base_unit_id int=NULL,
        @selling_unit_id int=NULL,
        @approval nvarchar(100)=NULL,
        @manifest_hash varchar(64)=NULL,
        @compatibility_manifest_hash varchar(64)=NULL,
        @edit_unit_hash varchar(64)=NULL,
        @remove_unit_hash varchar(64)=NULL,
        @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'UNIT_COMPAT_MAINTENANCE_verified_backup_set_id'));
DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();

IF @operation IS NULL OR @operation COLLATE Latin1_General_100_BIN2 NOT IN('ADD','REMOVE')
    OR @base_unit_id IS NULL OR @selling_unit_id IS NULL OR @base_unit_id<=0 OR @selling_unit_id<=0
    OR @base_unit_id=@selling_unit_id OR @approval IS NULL OR LEN(TRIM(@approval))=0
    OR @manifest_hash IS NULL OR @compatibility_manifest_hash IS NULL
    OR @edit_unit_hash IS NULL OR @remove_unit_hash IS NULL
    OR DATALENGTH(@edit_unit_hash)<>64 OR DATALENGTH(@remove_unit_hash)<>64
    OR LEN(@manifest_hash)<>64 OR @manifest_hash COLLATE Latin1_General_100_BIN2 LIKE '%[^a-f0-9]%'
    OR LEN(@compatibility_manifest_hash)<>64 OR @compatibility_manifest_hash COLLATE Latin1_General_100_BIN2 LIKE '%[^a-f0-9]%'
    THROW 51960,'Supply a separately reviewed exact operation, distinct Unit pair and manifest.',1;

IF @starting_count<>0 OR @starting_state<>0
    OR DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev'
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL'
    OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
    OR COALESCE(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN(-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1
    OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2<>N'sa'
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2<>ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'UNIT_COMPAT_MAINTENANCE_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'UNIT_COMPAT_MAINTENANCE_backup_verified')),0)<>1
    OR NOT EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    OR NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
    OR EXISTS(SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51960,'Owner target, authority, approval or recovery session gate failed.',1;

IF NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>3010
    AND b.backup_set_id>ISNULL((SELECT MAX(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.backupSetId')))
      FROM dbo.authorization_audit WHERE action_code IN(N'unit-compatibility.registryDeploy',N'unit-compatibility.pair.add',N'unit-compatibility.pair.remove') AND outcome=N'applied'),2147483647)
    AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
    AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
    AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
    THROW 51961,'Current owner-certified checksummed backup-file prerequisite failed.',1;

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC guarded.LockBoundary 1;
    IF OBJECT_ID(N'dbo.unit_compatibilities',N'U') IS NULL OR NOT EXISTS(
        SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'unit-compatibility.registryDeploy' AND outcome=N'applied'
          AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=@compatibility_manifest_hash COLLATE Latin1_General_100_BIN2)
        THROW 51962,'Verified compatibility predecessor is required.',1;
    IF (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.units'))<>6
       OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE parent_object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND referenced_object_id=OBJECT_ID(N'dbo.units')
         AND name IN(N'FK_unit_compatibilities_base_unit_id',N'FK_unit_compatibilities_selling_unit_id')
         AND is_disabled=0 AND is_not_trusted=0 AND delete_referential_action=0 AND update_referential_action=0)<>2
       OR EXISTS(SELECT 1 FROM (VALUES(N'EditUnitMetadata',@edit_unit_hash),(N'RemoveUnusedUnit',@remove_unit_hash)) e(name,expected_hash)
         CROSS APPLY(SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+e.name,N'P')),NCHAR(13),N'')) AS definition) d
         CROSS APPLY(SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2 THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h
         WHERE ISNULL(h.actual_hash,'') COLLATE Latin1_General_100_BIN2<>e.expected_hash COLLATE Latin1_General_100_BIN2)
        THROW 51962,'Current reviewed Unit reference guards or FK inventory differ.',1;
    IF EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code IN(N'unit-compatibility.pair.add',N'unit-compatibility.pair.remove')
      AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=@manifest_hash COLLATE Latin1_General_100_BIN2)
        THROW 51962,'Exact maintenance artifact was already applied. Reconcile its audit and pair.',1;

    -- Lock Unit keys in stable numeric order, then the directed pair key/range.
    DECLARE @first int=CASE WHEN @base_unit_id<@selling_unit_id THEN @base_unit_id ELSE @selling_unit_id END;
    DECLARE @second int=CASE WHEN @base_unit_id<@selling_unit_id THEN @selling_unit_id ELSE @base_unit_id END;
    DECLARE @first_scale int,@second_scale int,@base_scale int,@selling_scale int;
    SELECT @first_scale=max_decimals FROM dbo.units WITH(XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE id=@first;
    SELECT @second_scale=max_decimals FROM dbo.units WITH(XLOCK,HOLDLOCK,INDEX(PK_units)) WHERE id=@second;
    IF @first_scale IS NULL OR @second_scale IS NULL THROW 51962,'Both exact Unit IDs must exist.',1;
    SELECT @base_scale=CASE WHEN @base_unit_id=@first THEN @first_scale ELSE @second_scale END,
           @selling_scale=CASE WHEN @selling_unit_id=@first THEN @first_scale ELSE @second_scale END;
    DECLARE @present bit=0;
    SELECT @present=1 FROM dbo.unit_compatibilities WITH(UPDLOCK,HOLDLOCK,INDEX(PK_unit_compatibilities))
      WHERE base_unit_id=@base_unit_id AND selling_unit_id=@selling_unit_id;

    IF @operation='ADD'
    BEGIN
        IF @present=1 THROW 51962,'Directed compatibility pair already exists.',1;
        IF EXISTS(SELECT 1 FROM dbo.product_variants v WITH(UPDLOCK,HOLDLOCK,INDEX(IX_product_variants_base_unit_id))
          JOIN dbo.variant_units vu WITH(UPDLOCK,HOLDLOCK,INDEX(UQ_variant_units_variant_id_unit_id)) ON vu.variant_id=v.id AND vu.unit_id=@selling_unit_id
          WHERE v.base_unit_id=@base_unit_id AND (vu.base_factor<=0 OR vu.base_factor %
            POWER(CONVERT(int,10),CASE WHEN @selling_scale>@base_scale THEN @selling_scale-@base_scale ELSE 0 END)<>0))
            THROW 51962,'Existing conversion precision conflicts require owner reconciliation.',1;
        INSERT dbo.unit_compatibilities(base_unit_id,selling_unit_id) VALUES(@base_unit_id,@selling_unit_id);
        IF @@ROWCOUNT<>1 THROW 51967,'Expected exactly one inserted pair.',1;
    END
    ELSE
    BEGIN
        IF @present=0 THROW 51962,'The exact directed pair is missing.',1;
        -- Every current Variant, including inactive ones, is protected. Price/order history
        -- also blocks removal where legacy current conversion mappings are incomplete.
        IF EXISTS(SELECT 1 FROM dbo.product_variants v WITH(UPDLOCK,HOLDLOCK,INDEX(IX_product_variants_base_unit_id))
          JOIN dbo.variant_units vu WITH(UPDLOCK,HOLDLOCK,INDEX(UQ_variant_units_variant_id_unit_id)) ON vu.variant_id=v.id AND vu.unit_id=@selling_unit_id
          WHERE v.base_unit_id=@base_unit_id)
          OR EXISTS(SELECT 1 FROM dbo.product_variants v WITH(UPDLOCK,HOLDLOCK,INDEX(IX_product_variants_base_unit_id))
          JOIN dbo.product_prices p WITH(UPDLOCK,HOLDLOCK,INDEX(IX_product_prices_variant_id)) ON p.variant_id=v.id AND p.unit_id=@selling_unit_id
          WHERE v.base_unit_id=@base_unit_id)
          OR EXISTS(SELECT 1 FROM dbo.product_variants v WITH(UPDLOCK,HOLDLOCK,INDEX(IX_product_variants_base_unit_id))
          JOIN dbo.order_items i WITH(UPDLOCK,HOLDLOCK,INDEX(IX_order_items_variant_id)) ON i.variant_id=v.id AND i.unit_id=@selling_unit_id
          WHERE v.base_unit_id=@base_unit_id)
            THROW 51962,'Referenced compatibility pair cannot be removed.',1;
        DELETE dbo.unit_compatibilities WHERE base_unit_id=@base_unit_id AND selling_unit_id=@selling_unit_id;
        IF @@ROWCOUNT<>1 THROW 51967,'Expected exactly one removed pair.',1;
    END;

    DECLARE @after bit=CASE WHEN @operation='ADD' THEN 1 ELSE 0 END;
    IF @after<>CASE WHEN EXISTS(SELECT 1 FROM dbo.unit_compatibilities WHERE base_unit_id=@base_unit_id AND selling_unit_id=@selling_unit_id) THEN 1 ELSE 0 END
        THROW 51967,'Pair POST state differs.',1;
    INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
    SELECT CASE WHEN @operation='ADD' THEN N'unit-compatibility.pair.add' ELSE N'unit-compatibility.pair.remove' END,
        N'applied',SYSUTCDATETIME(),
        (SELECT @approval AS approval,@manifest_hash AS manifestSha256,ORIGINAL_LOGIN() AS executionLogin,@backup_id AS backupSetId,
            @base_unit_id AS baseUnitId,@selling_unit_id AS sellingUnitId,@present AS beforePresent,@after AS afterPresent
         FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    DECLARE @audit int=CONVERT(int,SCOPE_IDENTITY()),@final_count int=@@TRANCOUNT,@final_state int=XACT_STATE();
    IF @final_count<>1 OR @final_state<>1 THROW 51968,'Compatibility maintenance transaction invalid.',1;
    COMMIT TRANSACTION;
    SELECT N'applied' AS outcome,@audit AS auditId,@base_unit_id AS baseUnitId,@selling_unit_id AS sellingUnitId,@after AS pairPresent;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
