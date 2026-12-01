-- Read-only preflight. Run only after execution approval, in master on the approved instance.
USE [master];
SET NOCOUNT ON;

IF TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) <> 16
   OR CONVERT(nvarchar(128), SERVERPROPERTY('Edition')) NOT LIKE N'%Developer%'
  THROW 51100, 'Expected SQL Server 2022 Developer.', 1;
IF NOT EXISTS (
  SELECT 1 FROM sys.fn_helpcollations() WHERE name = N'Latin1_General_100_CI_AS_SC'
) OR NOT EXISTS (
  SELECT 1 FROM sys.fn_helpcollations() WHERE name = N'Latin1_General_100_BIN2'
)
  THROW 51101, 'Required collations are unavailable.', 1;
IF COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DATABASE'), 0) <> 1
  THROW 51102, 'Insufficient permission to verify target absence.', 1;
IF DB_ID(N'ProductFlow_Dev') IS NOT NULL
  THROW 51103, 'ProductFlow_Dev already exists. Stop for review.', 1;
IF COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'CREATE ANY DATABASE'), 0) <> 1
   AND COALESCE(HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE DATABASE'), 0) <> 1
  THROW 51104, 'The deployment identity cannot create the database.', 1;

SELECT SERVERPROPERTY('ServerName') AS instance_name,
       SERVERPROPERTY('ProductVersion') AS product_version,
       SERVERPROPERTY('Edition') AS edition,
       SERVERPROPERTY('InstanceDefaultDataPath') AS default_data_path,
       SERVERPROPERTY('InstanceDefaultLogPath') AS default_log_path,
       ORIGINAL_LOGIN() AS operator_login,
       DB_ID(N'ProductFlow_Dev') AS target_database_id;
