-- SSMS context initialization only. Does not execute the receipt constraint correction.
-- Reuse the qualifying owner session and existing verified backup evidence.
USE [ProductFlow_Dev];
SET NOCOUNT ON;

-- Owner inputs: enter the exact artifact hash only after separate owner approval.
-- Confirm that the verified backup still covers the current quiesced pre-correction state.
DECLARE @owner_approved_sha256 nvarchar(128)=NULL;
DECLARE @verified_backup_set_id int=3006;
DECLARE @owner_confirms_backup_current bit=0;

DECLARE @expected_sha256 nvarchar(64)=N'57866c32193985ef3df7a2c7911cf2733f6b4b83ceabbac8196176ebd4e91f7c';
DECLARE @latest_full_backup_set_id int;
SELECT TOP(1) @latest_full_backup_set_id=backup_set_id FROM msdb.dbo.backupset
WHERE database_name COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2 AND type='D'
ORDER BY backup_finish_date DESC,backup_set_id DESC;

DECLARE @backup_history_valid bit=0;
IF EXISTS(SELECT 1 FROM msdb.dbo.backupset b
    WHERE b.backup_set_id=@verified_backup_set_id AND b.backup_set_id=@latest_full_backup_set_id
      AND b.type='D' AND b.database_name COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
      AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
      AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
    SET @backup_history_valid=1;

SELECT @verified_backup_set_id AS owner_verified_backup_set_id,@latest_full_backup_set_id AS latest_full_backup_set_id,
    CASE WHEN @backup_history_valid=1 THEN N'PASS' ELSE N'FAIL' END AS backup_history_result,
    @owner_confirms_backup_current AS owner_current_checkpoint_confirmation,
    @expected_sha256 AS required_approval_sha256,
    CASE WHEN DATALENGTH(@owner_approved_sha256)=128 AND LOWER(@owner_approved_sha256) COLLATE Latin1_General_100_BIN2=@expected_sha256 COLLATE Latin1_General_100_BIN2
         THEN N'PASS' ELSE N'PENDING' END AS explicit_approval_input;

IF @backup_history_valid<>1 OR @owner_confirms_backup_current<>1
    THROW 51961,'Supply the current verified primary backup ID and owner checkpoint confirmation.',1;
IF @owner_approved_sha256 IS NULL OR DATALENGTH(@owner_approved_sha256)<>128
    OR LOWER(@owner_approved_sha256) COLLATE Latin1_General_100_BIN2<>@expected_sha256 COLLATE Latin1_General_100_BIN2
    THROW 51960,'Separate exact artifact approval input is required.',1;

EXEC sys.sp_set_session_context N'CATEGORY_API_001_approved_manifest',N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5';
EXEC sys.sp_set_session_context N'CATEGORY_API_001_verified_backup_set_id',@verified_backup_set_id;
EXEC sys.sp_set_session_context N'CATEGORY_API_001_receipt_fix_approved_target',N'ProductFlow_Dev';

SELECT N'CONTEXT_INITIALIZED' AS outcome,
    SESSION_CONTEXT(N'CATEGORY_API_001_verified_backup_set_id') AS verified_backup_set_id,
    SESSION_CONTEXT(N'CATEGORY_API_001_receipt_fix_approved_target') AS approved_target;
