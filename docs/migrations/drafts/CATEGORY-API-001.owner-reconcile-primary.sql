-- CATEGORY-DEP-02: focused read-only reconciliation on ProductFlow_Dev alone.
-- Run in a separate SSMS query window while writes remain quiesced.
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'
    THROW 51995, 'Select ProductFlow_Dev before running this verification.', 1;
SET NOCOUNT ON;
SET LOCK_TIMEOUT 4000;

SELECT @@SPID AS verification_spid;
SELECT @@TRANCOUNT AS transaction_count;
SELECT XACT_STATE() AS transaction_state;
DECLARE @current_count int = @@TRANCOUNT;
DECLARE @current_state int = XACT_STATE();
SELECT s.session_id,s.open_transaction_count,t.transaction_id,t.is_user_transaction
FROM sys.dm_exec_sessions s LEFT JOIN sys.dm_tran_session_transactions t ON t.session_id=s.session_id AND t.is_user_transaction=1
WHERE s.session_id IN (58,@@SPID);
IF @@SPID=58 OR @current_count<>0 OR @current_state<>0 OR (@@OPTIONS & 2)<>0
    OR EXISTS (SELECT 1 FROM sys.dm_exec_sessions WHERE session_id=58 AND open_transaction_count>0)
    OR EXISTS (SELECT 1 FROM sys.dm_tran_session_transactions WHERE session_id=58 AND is_user_transaction=1)
BEGIN
    SELECT N'STOP_TRANSACTION_UNRESOLVED' AS outcome;
    RETURN;
END;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- Five affected guarded definitions, including any missing object.
SELECT e.procedure_name,o.object_id,o.type_desc,h.actual_hash,
    CASE WHEN o.object_id IS NULL AND e.before_hash IS NULL THEN N'BASELINE_ABSENT'
         WHEN h.actual_hash=e.before_hash THEN N'BASELINE_MATCH'
         WHEN h.approved_hash=e.after_hash THEN N'APPROVED_MATCH' ELSE N'UNEXPECTED' END AS object_state
FROM (VALUES
    (N'CreateCategory',NULL,'3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53'),
    (N'EditCategoryMetadata',NULL,'6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455'),
    (N'MoveCategorySubtree',NULL,'53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED'),
    (N'RecordVerifiedRejection','8ED0252E273454F252F4A960053B1C54DFD69F859C96A1522EDA9DB74E05CB75','A5C9BF34307547549311E4C4B7FCE147D3E0968990BD577D39D1B2644D42F91C'),
    (N'ReadOperationReceipt','313ABFCB1E620FEEC1B1B42E81BD191EB973931CFED7423276B86AD37D6512A1','D4308B0F52666079C1412310B3C253AC44A3599895D6D6B09662CF4D954D9099')
) e(procedure_name,before_hash,after_hash)
LEFT JOIN sys.objects o ON o.schema_id=SCHEMA_ID(N'guarded') AND o.name=e.procedure_name
CROSS APPLY (SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(o.object_id),NCHAR(13),N'')) AS definition) d
CROSS APPLY (SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',d.definition),2) AS actual_hash,
    CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15)=N'ALTER PROCEDURE'
        THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS approved_hash) h;

SELECT name,definition,is_disabled,is_not_trusted FROM sys.check_constraints
WHERE name=N'CK_guarded_receipt_procedure' AND parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts');

-- Registry rows, route conflicts and explicit grants.
SELECT id,code,permission_type_id,label,description,active FROM dbo.permissions WHERE code LIKE N'catalog.categories.%';
SELECT id,code,permission_id,account_type_id,active,registry_version FROM dbo.trusted_actions
WHERE code LIKE N'catalog.categories.%' OR registry_version=N'CATEGORY-API-001';
SELECT rp.id,rp.role_id,rp.permission_id,p.code,rp.granted_by,rp.revoked_by,rp.revoked_at
FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id=rp.permission_id
WHERE p.code LIKE N'catalog.categories.%' OR rp.role_id=208;
SELECT ep.id,ep.action_id,a.code,ep.entry_key,ep.kind,ep.http_method,ep.route_template
FROM dbo.action_endpoints ep LEFT JOIN dbo.trusted_actions a ON a.id=ep.action_id
WHERE ep.entry_key LIKE N'category-api.%' OR a.code LIKE N'catalog.categories.%' OR a.registry_version=N'CATEGORY-API-001'
    OR (ep.http_method IN(N'POST',N'PATCH') AND ep.route_template LIKE N'/api/v1/staff/catalog/management/categories%');
SELECT SCHEMA_NAME(o.schema_id) AS object_schema,o.name AS object_name,p.name AS grantee,
    dp.permission_name,dp.state_desc,dp.minor_id
FROM sys.database_permissions dp JOIN sys.objects o ON dp.class=1 AND o.object_id=dp.major_id
JOIN sys.database_principals p ON p.principal_id=dp.grantee_principal_id
WHERE (o.schema_id=SCHEMA_ID(N'guarded') AND o.name IN(N'CreateCategory',N'EditCategoryMetadata',N'MoveCategorySubtree',N'RecordVerifiedRejection',N'ReadOperationReceipt'))
   OR (o.schema_id=SCHEMA_ID(N'dbo') AND o.name IN(N'guarded_operation_receipts',N'permissions',N'trusted_actions',N'role_permissions',N'action_endpoints',N'authorization_audit',N'product_categories'));

-- The deployment audit's structured registry identifiers and counts; no credential payloads.
SELECT id,outcome,occurred_at,ISJSON(safe_delta) AS valid_json,
    JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.approval') AS approval,
    JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') AS manifest_sha256,
    CASE WHEN JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.executionLogin')=N'sa' THEN 1 ELSE 0 END AS owner_matches,
    JSON_QUERY(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.permissions') AS permission_ids,
    JSON_QUERY(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.actions') AS action_ids,
    JSON_QUERY(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.rolePermissions') AS role_permission_ids,
    JSON_QUERY(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.endpoints') AS endpoint_ids
FROM dbo.authorization_audit WHERE action_code=N'category-api.registryDeploy';

SELECT (SELECT COUNT(*) FROM dbo.permissions) AS permissions_total,
    (SELECT COUNT(*) FROM dbo.trusted_actions) AS actions_total,
    (SELECT COUNT(*) FROM dbo.role_permissions) AS role_permissions_total,
    (SELECT COUNT(*) FROM dbo.action_endpoints) AS endpoints_total,
    (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code=N'category-api.registryDeploy') AS deployment_audits,
    (SELECT COUNT(*) FROM dbo.authorization_audit WHERE id=99 AND action_code=N'cat-read.registryDeploy' AND outcome=N'applied') AS prior_read_audit,
    (SELECT COUNT(*) FROM dbo.guarded_operation_receipts WHERE procedure_id IN(28,29,30)) AS category_receipts,
    (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code LIKE N'catalog.categories.%') AS category_operation_audits,
    (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations') AS application_tables,
    (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo')) AS foreign_keys;
SELECT migration_name,checksum,CASE WHEN finished_at IS NOT NULL AND rolled_back_at IS NULL THEN 1 ELSE 0 END AS complete
FROM dbo._prisma_migrations ORDER BY migration_name;
