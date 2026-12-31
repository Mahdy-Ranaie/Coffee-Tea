-- CONDITIONAL DRAFT: separate exact execution approval required for these bytes.
-- DB-SIMPLIFY-002 / CATEGORY-DEP-02: repair only the missing 28, 29 and 30 receipt IDs.
-- Run one ordinary SSMS T-SQL batch only after the owner confirms the exact difference and approval.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET IMPLICIT_TRANSACTIONS OFF;
DECLARE @start_count int=@@TRANCOUNT;
DECLARE @start_state int=XACT_STATE();
IF @start_count<>0 OR @start_state<>0 THROW 51960,'Owner session must have zero open transactions.',1;

DECLARE @backup_set_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'CATEGORY_API_001_verified_backup_set_id'));
IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
    OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
    OR COALESCE(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN(-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2<>ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2<>N'sa' COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(nvarchar(128),SESSION_CONTEXT(N'CATEGORY_API_001_receipt_fix_approved_target')),N'')
        COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(nvarchar(128),SESSION_CONTEXT(N'CATEGORY_API_001_approved_manifest')),N'')
        COLLATE Latin1_General_100_BIN2<>N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5' COLLATE Latin1_General_100_BIN2
    OR NOT EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
        AND (net_transport=N'Shared memory' OR (net_transport=N'TCP' AND encrypt_option=N'TRUE')))
    OR NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=DB_ID()
        AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
    OR EXISTS(SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51960,'Receipt correction owner, target or approval gate failed.',1;

-- Owner may reuse backup 3006 only if it remains the verified current pre-correction checkpoint.
-- The owner certifies VERIFYONLY WITH CHECKSUM for the actual backup file by supplying its ID.
IF @backup_set_id IS NULL OR NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b
    WHERE b.backup_set_id=@backup_set_id AND b.type='D'
      AND b.database_name COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
      AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL
      AND b.backup_set_id=(SELECT TOP(1) backup_set_id FROM msdb.dbo.backupset
            WHERE database_name COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2 AND type='D'
            ORDER BY backup_finish_date DESC,backup_set_id DESC))
    THROW 51961,'Verified current primary backup file required.',1;

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @opened_count int=@@TRANCOUNT;
    DECLARE @opened_state int=XACT_STATE();
    IF @opened_count<>1 OR @opened_state<>1 THROW 51968,'Receipt correction transaction is invalid.',1;
    EXEC guarded.LockBoundary 1;

    -- Preserve the reconciled deployment and apply only its outstanding constraint delta.
    IF NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=100
        AND action_code COLLATE Latin1_General_100_BIN2=N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2
        AND outcome COLLATE Latin1_General_100_BIN2=N'applied' COLLATE Latin1_General_100_BIN2)
        THROW 51962,'Reconciled Category deployment audit 100 required.',1;

    DECLARE @definition nvarchar(max),@trusted bit=0,@tokens nvarchar(max),@differences int,@missing_new int;
    DECLARE @compare_template nvarchar(max)=N'SELECT
        @differences=SUM(CASE WHEN actual_allowed<>CASE WHEN procedure_id BETWEEN 1 AND 8 OR procedure_id IN(11,12,26,27,28,29,30) OR procedure_id BETWEEN 14 AND 23 THEN 1 ELSE 0 END THEN 1 ELSE 0 END),
        @missing_new=SUM(CASE WHEN procedure_id IN(28,29,30) AND actual_allowed=0 THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g
        CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p
        CROSS APPLY(SELECT CASE WHEN (~CONSTRAINT~) THEN 1 ELSE 0 END AS actual_allowed) a;';
    SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
    FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
        AND name COLLATE Latin1_General_100_BIN2=N'CK_guarded_receipt_procedure' COLLATE Latin1_General_100_BIN2;
    SET @tokens=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
    SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
    IF @trusted<>1 OR @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
        THROW 51962,'Existing receipt constraint requires separate review.',1;
    DECLARE @comparison nvarchar(max)=REPLACE(@compare_template,N'~CONSTRAINT~',@definition);
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT,@missing_new int OUTPUT',@differences=@differences OUTPUT,@missing_new=@missing_new OUTPUT;
    IF ISNULL(@differences,-1)<>3 OR ISNULL(@missing_new,-1)<>3
        THROW 51962,'Receipt mismatch is not exactly missing 28, 29 and 30. Stop without DDL.',1;

    -- The complete persistent change: replace one CHECK, verifying all existing receipt rows.
    EXEC sys.sp_executesql N'ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;';
    EXEC sys.sp_executesql N'ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure
        CHECK (procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26,27,28,29,30) OR procedure_id BETWEEN 14 AND 23);';

    SET @definition=NULL;
    SET @trusted=0;
    SET @differences=NULL;
    SET @missing_new=NULL;
    SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
    FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
        AND name COLLATE Latin1_General_100_BIN2=N'CK_guarded_receipt_procedure' COLLATE Latin1_General_100_BIN2;
    SET @tokens=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
    SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
    IF @trusted<>1 OR @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
        THROW 51966,'Replacement receipt constraint is not trusted or reviewable.',1;
    SET @comparison=REPLACE(@compare_template,N'~CONSTRAINT~',@definition);
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT,@missing_new int OUTPUT',@differences=@differences OUTPUT,@missing_new=@missing_new OUTPUT;
    IF ISNULL(@differences,-1)<>0 OR ISNULL(@missing_new,-1)<>0
        THROW 51966,'Replacement receipt allowlist differs from the approved set.',1;

    DECLARE @final_count int=@@TRANCOUNT;
    DECLARE @final_state int=XACT_STATE();
    IF @final_count<>1 OR @final_state<>1 THROW 51968,'Receipt correction transaction is invalid.',1;
    COMMIT TRANSACTION;
    SELECT N'applied' AS outcome,N'CK_guarded_receipt_procedure' AS corrected_constraint,@trusted AS enabled_and_trusted,@differences AS differing_smallint_values;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
