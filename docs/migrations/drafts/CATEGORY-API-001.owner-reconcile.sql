-- CATEGORY-DEP-02 failure reconciliation. Read-only; no migration, recovery writes or transaction control.
-- Run in a separate SSMS query window on ProductFlow_Dev with the existing owner connection.
-- Supply the actual verified predeployment rehearsal name below; preserve the failed SPID 58.
SET NOCOUNT ON;
SET LOCK_TIMEOUT 4000;
DECLARE @failed_spid int = 58;
DECLARE @rehearsal sysname = NULL; -- Replace NULL with N'<actual verified recovery database>'.

-- Keep transaction scalar expressions separate from catalog and DMV expressions.
SELECT @@TRANCOUNT AS current_transaction_count;
SELECT XACT_STATE() AS current_transaction_state;
DECLARE @current_count int = @@TRANCOUNT;
DECLARE @current_state int = XACT_STATE();
SELECT @@SPID AS reconciliation_spid, DB_NAME() AS database_name,
    CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) AS instance_name;
SELECT s.session_id, s.status, s.open_transaction_count,
    st.transaction_id, st.is_user_transaction, st.is_local, atx.transaction_state,
    atx.transaction_begin_time, dt.database_transaction_state
FROM sys.dm_exec_sessions s
LEFT JOIN sys.dm_tran_session_transactions st ON st.session_id=s.session_id AND st.is_user_transaction=1
LEFT JOIN sys.dm_tran_active_transactions atx ON atx.transaction_id=st.transaction_id
LEFT JOIN sys.dm_tran_database_transactions dt ON dt.transaction_id=st.transaction_id AND dt.database_id=DB_ID()
WHERE s.session_id IN (@failed_spid,@@SPID);

IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
BEGIN
    SELECT N'STOP_WRONG_TARGET' AS reconciliation_outcome;
    RETURN;
END;
IF @@SPID=@failed_spid OR @current_count<>0 OR @current_state<>0 OR (@@OPTIONS & 2)<>0
    OR EXISTS (SELECT 1 FROM sys.dm_exec_sessions WHERE session_id=@failed_spid AND open_transaction_count>0)
    OR EXISTS (SELECT 1 FROM sys.dm_tran_session_transactions WHERE session_id=@failed_spid AND is_user_transaction=1)
BEGIN
    SELECT N'STOP_TRANSACTION_OR_SESSION_UNRESOLVED' AS reconciliation_outcome;
    RETURN;
END;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- Expected definitions and registry inventory are read from the pinned migration and its predecessors.
DECLARE @expected nvarchar(max)=N'[
 {"code":"catalog.categories.create","type":2,"label":"Create category","entry":"category-api.create.post","method":"POST","route":"/api/v1/staff/catalog/management/categories","procedure":"CreateCategory","before":null,"after":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53"},
 {"code":"catalog.categories.update","type":3,"label":"Edit category metadata","entry":"category-api.update.patch","method":"PATCH","route":"/api/v1/staff/catalog/management/categories/[id]","procedure":"EditCategoryMetadata","before":null,"after":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455"},
 {"code":"catalog.categories.move","type":3,"label":"Move category subtree","entry":"category-api.move.post","method":"POST","route":"/api/v1/staff/catalog/management/categories/[id]/move","procedure":"MoveCategorySubtree","before":null,"after":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED"},
 {"procedure":"RecordVerifiedRejection","before":"8ED0252E273454F252F4A960053B1C54DFD69F859C96A1522EDA9DB74E05CB75","after":"A5C9BF34307547549311E4C4B7FCE147D3E0968990BD577D39D1B2644D42F91C"},
 {"procedure":"ReadOperationReceipt","before":"313ABFCB1E620FEEC1B1B42E81BD191EB973931CFED7423276B86AD37D6512A1","after":"D4308B0F52666079C1412310B3C253AC44A3599895D6D6B09662CF4D954D9099"}]';

DECLARE @module_result nvarchar(max) = (
    SELECT e.procedure_name, o.object_id, o.type_desc, h.stored_hash, e.before_hash, e.after_hash,
        CASE WHEN o.object_id IS NULL AND e.before_hash IS NULL THEN N'BASELINE_ABSENT'
             WHEN h.stored_hash=e.before_hash THEN N'BASELINE_MATCH'
             WHEN h.canonical_hash=e.after_hash THEN N'APPROVED_MATCH' ELSE N'UNEXPECTED' END AS object_state
    FROM OPENJSON(@expected) WITH(procedure_name sysname '$.procedure', before_hash varchar(64) '$.before', after_hash varchar(64) '$.after') e
    LEFT JOIN sys.objects o ON o.schema_id=SCHEMA_ID(N'guarded') AND o.name=e.procedure_name
    CROSS APPLY (SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(o.object_id),NCHAR(13),N'')) AS definition) d
    CROSS APPLY (SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',d.definition),2) AS stored_hash,
        CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15)=N'ALTER PROCEDURE'
            THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS canonical_hash) h
    FOR JSON PATH, INCLUDE_NULL_VALUES);
SELECT procedure_name, object_id, type_desc, stored_hash, before_hash, after_hash, object_state
FROM OPENJSON(@module_result) WITH(procedure_name sysname, object_id int, type_desc nvarchar(60),
    stored_hash varchar(64), before_hash varchar(64), after_hash varchar(64), object_state nvarchar(30));

-- Report the real receipt constraint and check its allowlist over the full smallint domain.
DECLARE @constraint nvarchar(max), @constraint_trusted bit=0, @constraint_before int=NULL, @constraint_after int=NULL;
SELECT @constraint=definition,@constraint_trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
FROM sys.check_constraints WHERE name=N'CK_guarded_receipt_procedure' AND parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts');
DECLARE @constraint_token_check nvarchar(max)=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@constraint,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
SET @constraint_token_check=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@constraint_token_check,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
-- Evaluate only the known numeric comparison expression shape, never arbitrary module text.
IF @constraint_trusted=1 AND @constraint_token_check IS NOT NULL
    AND @constraint_token_check COLLATE Latin1_General_100_BIN2 NOT LIKE N'%[^0-9(),<>=!]%'
BEGIN
    DECLARE @constraint_sql nvarchar(max)=N'SELECT @pre=SUM(CASE WHEN actual_allowed<>CASE WHEN procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26,27) OR procedure_id BETWEEN 14 AND 23 THEN 1 ELSE 0 END THEN 1 ELSE 0 END),
        @post=SUM(CASE WHEN actual_allowed<>CASE WHEN procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26,27,28,29,30) OR procedure_id BETWEEN 14 AND 23 THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g
        CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p
        CROSS APPLY(SELECT CASE WHEN ('+@constraint+N') THEN 1 ELSE 0 END AS actual_allowed) a;';
    BEGIN TRY
        EXEC sys.sp_executesql @constraint_sql,N'@pre int OUTPUT,@post int OUTPUT',@pre=@constraint_before OUTPUT,@post=@constraint_after OUTPUT;
    END TRY
    BEGIN CATCH
        SELECT ERROR_NUMBER() AS constraint_comparison_error;
    END CATCH;
END;
SELECT name,definition,is_disabled,is_not_trusted, @constraint_before AS baseline_allowlist_differences,
    @constraint_after AS approved_allowlist_differences
FROM sys.check_constraints WHERE name=N'CK_guarded_receipt_procedure' AND parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts');

-- Capture exact candidate registry rows, including conflicts by stable code, endpoint key and route.
SELECT id,code,permission_type_id,label,active FROM dbo.permissions WHERE code LIKE N'catalog.categories.%' ORDER BY code;
SELECT id,code,permission_id,account_type_id,active,registry_version FROM dbo.trusted_actions
WHERE code LIKE N'catalog.categories.%' OR registry_version=N'CATEGORY-API-001' ORDER BY code;
SELECT rp.id,rp.role_id,rp.permission_id,p.code,rp.granted_by,rp.revoked_by,rp.revoked_at
FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id=rp.permission_id
WHERE p.code LIKE N'catalog.categories.%' OR rp.role_id=208 ORDER BY p.code,rp.role_id;
SELECT ep.id,ep.action_id,a.code,ep.entry_key,ep.kind,ep.http_method,ep.route_template
FROM dbo.action_endpoints ep LEFT JOIN dbo.trusted_actions a ON a.id=ep.action_id
WHERE ep.entry_key LIKE N'category-api.%' OR a.code LIKE N'catalog.categories.%' OR a.registry_version=N'CATEGORY-API-001'
    OR (ep.http_method IN (N'POST',N'PATCH') AND ep.route_template LIKE N'/api/v1/staff/catalog/management/categories%')
ORDER BY ep.entry_key;

DECLARE @p_count int=(SELECT COUNT(*) FROM dbo.permissions), @a_count int=(SELECT COUNT(*) FROM dbo.trusted_actions),
    @rp_count int=(SELECT COUNT(*) FROM dbo.role_permissions), @ep_count int=(SELECT COUNT(*) FROM dbo.action_endpoints);
DECLARE @candidate_p int=(SELECT COUNT(*) FROM dbo.permissions WHERE code LIKE N'catalog.categories.%'),
    @candidate_a int=(SELECT COUNT(*) FROM dbo.trusted_actions WHERE code LIKE N'catalog.categories.%' OR registry_version=N'CATEGORY-API-001'),
    @candidate_rp int=(SELECT COUNT(*) FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id=rp.permission_id WHERE p.code LIKE N'catalog.categories.%'),
    @candidate_ep int=(SELECT COUNT(*) FROM dbo.action_endpoints ep LEFT JOIN dbo.trusted_actions a ON a.id=ep.action_id
        WHERE ep.entry_key LIKE N'category-api.%' OR a.code LIKE N'catalog.categories.%' OR a.registry_version=N'CATEGORY-API-001'
            OR (ep.http_method IN(N'POST',N'PATCH') AND ep.route_template LIKE N'/api/v1/staff/catalog/management/categories%'));
DECLARE @registry_match int=(SELECT COUNT(*) FROM OPENJSON(@expected) WITH(code nvarchar(100), permission_type_id int '$.type',
        label nvarchar(100), entry_key nvarchar(150) '$.entry', http_method nvarchar(8) '$.method', route_template nvarchar(300) '$.route') e
    JOIN dbo.permissions p ON p.code=e.code COLLATE Latin1_General_100_BIN2
    JOIN dbo.trusted_actions a ON a.code=p.code AND a.permission_id=p.id
    JOIN dbo.role_permissions rp ON rp.permission_id=p.id
    JOIN dbo.action_endpoints ep ON ep.action_id=a.id AND ep.entry_key=e.entry_key COLLATE Latin1_General_100_BIN2
    WHERE p.active=1 AND p.permission_type_id=e.permission_type_id
        AND CONVERT(varbinary(max),p.code)=CONVERT(varbinary(max),e.code)
        AND CONVERT(varbinary(max),a.code)=CONVERT(varbinary(max),e.code)
        AND CONVERT(varbinary(max),p.label)=CONVERT(varbinary(max),e.label)
        AND CONVERT(varbinary(max),p.description)=CONVERT(varbinary(max),e.label)
        AND a.active=1 AND a.account_type_id=101 AND CONVERT(varbinary(max),a.registry_version)=CONVERT(varbinary(max),N'CATEGORY-API-001')
        AND rp.role_id=201 AND rp.granted_by IS NULL AND rp.revoked_by IS NULL AND rp.revoked_at IS NULL
        AND CONVERT(varbinary(max),ep.kind)=CONVERT(varbinary(max),N'REST')
        AND CONVERT(varbinary(max),ep.entry_key)=CONVERT(varbinary(max),e.entry_key)
        AND CONVERT(varbinary(max),ep.http_method)=CONVERT(varbinary(max),e.http_method)
        AND CONVERT(varbinary(max),ep.route_template)=CONVERT(varbinary(max),e.route_template));
SELECT @p_count AS permissions_total,@a_count AS actions_total,@rp_count AS role_permissions_total,@ep_count AS endpoints_total,
    @candidate_p AS category_permissions,@candidate_a AS category_actions,@candidate_rp AS category_role_permissions,
    @candidate_ep AS category_endpoints,@registry_match AS approved_complete_bindings;

-- Direct grants on every affected object, plus the guarded executor's effective grant inventory.
SELECT SCHEMA_NAME(o.schema_id) AS object_schema,o.name AS object_name,grantee.name AS grantee_name,
    dp.permission_name,dp.state_desc,dp.minor_id
FROM sys.database_permissions dp
JOIN sys.objects o ON dp.class=1 AND o.object_id=dp.major_id
JOIN sys.database_principals grantee ON grantee.principal_id=dp.grantee_principal_id
WHERE (o.schema_id=SCHEMA_ID(N'guarded') AND o.name IN(N'CreateCategory',N'EditCategoryMetadata',N'MoveCategorySubtree',N'RecordVerifiedRejection',N'ReadOperationReceipt'))
    OR (o.schema_id=SCHEMA_ID(N'dbo') AND o.name IN(N'guarded_operation_receipts',N'permissions',N'trusted_actions',N'role_permissions',N'action_endpoints',N'authorization_audit',N'product_categories'))
    OR dp.grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
ORDER BY object_schema,object_name,grantee_name,dp.permission_name;
SELECT dp.class_desc,CASE WHEN dp.class=0 THEN DB_NAME() ELSE SCHEMA_NAME(dp.major_id) END AS scope_name,
    grantee.name AS grantee_name,dp.permission_name,dp.state_desc
FROM sys.database_permissions dp JOIN sys.database_principals grantee ON grantee.principal_id=dp.grantee_principal_id
WHERE dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded')))
ORDER BY dp.class_desc,scope_name,grantee_name,dp.permission_name;
DECLARE @expected_grants int=(SELECT COUNT(*) FROM sys.database_permissions dp WHERE dp.class=1 AND dp.minor_id=0
    AND dp.grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND dp.state=N'G' AND dp.permission_name=N'EXECUTE'
    AND dp.major_id IN (OBJECT_ID(N'guarded.CreateCategory'),OBJECT_ID(N'guarded.EditCategoryMetadata'),OBJECT_ID(N'guarded.MoveCategorySubtree')));
SELECT @expected_grants AS approved_individual_execute_grants;

-- Report audit binding without returning arbitrary safe_delta or business values.
SELECT id,outcome,occurred_at,ISJSON(safe_delta) AS valid_json,
    CASE WHEN JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.executionLogin')=N'sa' THEN 1 ELSE 0 END AS owner_binding_matches,
    CASE WHEN JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256')=N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5' THEN 1 ELSE 0 END AS manifest_binding_matches
FROM dbo.authorization_audit WHERE action_code=N'category-api.registryDeploy' ORDER BY id;
DECLARE @audit_count int=(SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code=N'category-api.registryDeploy'), @audit_id int=NULL, @delta nvarchar(max)=N'{}';
IF @audit_count=1
    SELECT @audit_id=id,@delta=CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END FROM dbo.authorization_audit
    WHERE action_code=N'category-api.registryDeploy' AND outcome=N'applied' AND actor_id IS NULL AND target_id IS NULL;
DECLARE @audit_match bit=0;
IF @audit_id IS NOT NULL AND JSON_VALUE(@delta,'$.approval')=N'CATEGORY-API-001' AND JSON_VALUE(@delta,'$.executionLogin')=N'sa'
    AND JSON_VALUE(@delta,'$.manifestSha256')=N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5'
    AND (SELECT COUNT(*) FROM OPENJSON(@delta,'$.permissions'))=3 AND (SELECT COUNT(*) FROM OPENJSON(@delta,'$.actions'))=3
    AND (SELECT COUNT(*) FROM OPENJSON(@delta,'$.rolePermissions'))=3 AND (SELECT COUNT(*) FROM OPENJSON(@delta,'$.endpoints'))=3
    AND NOT EXISTS (SELECT id,code FROM dbo.permissions WHERE code LIKE N'catalog.categories.%'
        EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@delta,'$.permissions') WITH(id int,code nvarchar(100)))
    AND NOT EXISTS (SELECT id,code FROM dbo.trusted_actions WHERE code LIKE N'catalog.categories.%'
        EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@delta,'$.actions') WITH(id int,code nvarchar(100)))
    AND NOT EXISTS (SELECT rp.id,rp.role_id,p.code FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id=rp.permission_id WHERE p.code LIKE N'catalog.categories.%'
        EXCEPT SELECT id,roleId,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@delta,'$.rolePermissions') WITH(id int,roleId int,code nvarchar(100)))
    AND NOT EXISTS (SELECT id,entry_key FROM dbo.action_endpoints WHERE entry_key LIKE N'category-api.%'
        EXCEPT SELECT id,entryKey COLLATE Latin1_General_100_BIN2 FROM OPENJSON(@delta,'$.endpoints') WITH(id int,entryKey nvarchar(150)))
    SET @audit_match=1;
SELECT @audit_count AS deployment_audit_count,@audit_id AS deployment_audit_id,@audit_match AS exact_audit_binding,
    (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code LIKE N'catalog.categories.%') AS category_operation_audits,
    (SELECT COUNT(*) FROM dbo.guarded_operation_receipts WHERE procedure_id IN(28,29,30)) AS category_operation_receipts;
SELECT (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo')) AS dbo_tables,
    (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo')) AS dbo_foreign_keys,
    (SELECT COUNT(*) FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS completed_prisma_migrations,
    (SELECT COUNT(*) FROM dbo.menus) AS menus,(SELECT COUNT(*) FROM dbo.role_menus WHERE revoked_at IS NULL) AS active_role_menus,
    (SELECT COUNT(*) FROM dbo.role_permissions WHERE role_id=208) AS protected_role_permissions,
    (SELECT COUNT(*) FROM dbo.authorization_audit WHERE id=99 AND action_code=N'cat-read.registryDeploy' AND outcome=N'applied') AS prior_catalog_audit;
SELECT migration_name,checksum,CASE WHEN finished_at IS NOT NULL AND rolled_back_at IS NULL THEN 1 ELSE 0 END AS complete
FROM dbo._prisma_migrations ORDER BY migration_name;

DECLARE @baseline_delta bit = CASE WHEN @p_count=43 AND @a_count=54 AND @rp_count=67 AND @ep_count=20
    AND @candidate_p=0 AND @candidate_a=0 AND @candidate_rp=0 AND @candidate_ep=0 AND @audit_count=0 AND @expected_grants=0
    AND @constraint_before=0 AND (SELECT COUNT(*) FROM OPENJSON(@module_result) WITH(object_state nvarchar(30)) WHERE object_state IN(N'BASELINE_ABSENT',N'BASELINE_MATCH'))=5 THEN 1 ELSE 0 END;
DECLARE @approved_delta bit = CASE WHEN @p_count=46 AND @a_count=57 AND @rp_count=70 AND @ep_count=23
    AND @candidate_p=3 AND @candidate_a=3 AND @candidate_rp=3 AND @candidate_ep=3 AND @registry_match=3
    AND @audit_match=1 AND @expected_grants=3 AND @constraint_after=0
    AND (SELECT COUNT(*) FROM OPENJSON(@module_result) WITH(object_state nvarchar(30)) WHERE object_state=N'APPROVED_MATCH')=5 THEN 1 ELSE 0 END;
SELECT @baseline_delta AS expected_baseline_objects,@approved_delta AS expected_approved_delta_objects;

-- Do not infer clean rollback or a complete durable delta without the verified recovery copy.
IF @rehearsal IS NULL OR DB_ID(@rehearsal) IS NULL OR DB_ID(@rehearsal)=DB_ID()
    OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE name=@rehearsal AND state=0)
    OR EXISTS (SELECT 1 FROM sys.master_files p JOIN sys.master_files r ON p.physical_name=r.physical_name WHERE p.database_id=DB_ID() AND r.database_id=DB_ID(@rehearsal))
    OR NOT EXISTS (SELECT 1 FROM (SELECT TOP(1) backup_set_id,restore_type,recovery FROM msdb.dbo.restorehistory
        WHERE destination_database_name=@rehearsal ORDER BY restore_history_id DESC) r JOIN msdb.dbo.backupset b ON b.backup_set_id=r.backup_set_id
        WHERE r.restore_type='D' AND r.recovery=1 AND b.type='D' AND b.database_name COLLATE Latin1_General_100_BIN2=N'ProductFlow_Dev'
            AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=N'c23018\MYSQL' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0)
BEGIN
    SELECT N'RECOVERY_BASELINE_REQUIRED' AS reconciliation_outcome;
    RETURN;
END;

-- Compare preexisting rows in all 43 tables using only binary projections and result flags.
-- For an exact approved delta, exclude only the twelve binding inserts and the one deployment audit.
DECLARE @restore_prefix nvarchar(258)=QUOTENAME(@rehearsal)+N'.dbo.', @sql nvarchar(max), @restore_count int;
SET @sql=N'SELECT @count=COUNT(*) FROM '+QUOTENAME(@rehearsal)+N'.sys.tables t JOIN '+QUOTENAME(@rehearsal)+N'.sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N''dbo'';';
EXEC sys.sp_executesql @sql,N'@count int OUTPUT',@count=@restore_count OUTPUT;
IF @restore_count<>43 OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo'))<>43
BEGIN SELECT N'UNRESOLVED_TABLE_INVENTORY' AS reconciliation_outcome; RETURN; END;

DECLARE @table sysname,@columns nvarchar(max),@predicate nvarchar(max),@primary_select nvarchar(max),@restore_select nvarchar(max),
    @different bit,@table_results nvarchar(max)=N'[]',@comparison_errors int=0;
DECLARE table_cursor CURSOR LOCAL FAST_FORWARD FOR SELECT name FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') ORDER BY name;
OPEN table_cursor;
FETCH NEXT FROM table_cursor INTO @table;
WHILE @@FETCH_STATUS=0
BEGIN
    SELECT @columns=STRING_AGG(CONVERT(nvarchar(max),N'CONVERT(varbinary(max),'+QUOTENAME(name)+N')'),N',') WITHIN GROUP (ORDER BY column_id)
        FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.'+QUOTENAME(@table));
    SET @predicate=CASE WHEN @approved_delta=0 THEN N''
        WHEN @table IN(N'permissions',N'trusted_actions') THEN N' WHERE code NOT IN (N''catalog.categories.create'',N''catalog.categories.update'',N''catalog.categories.move'')'
        WHEN @table=N'role_permissions' THEN N' WHERE permission_id NOT IN (SELECT id FROM dbo.permissions WHERE code IN (N''catalog.categories.create'',N''catalog.categories.update'',N''catalog.categories.move''))'
        WHEN @table=N'action_endpoints' THEN N' WHERE entry_key NOT IN (N''category-api.create.post'',N''category-api.update.patch'',N''category-api.move.post'')'
        WHEN @table=N'authorization_audit' THEN N' WHERE id<>@audit_id' ELSE N'' END;
    SET @primary_select=N'SELECT '+@columns+N' FROM dbo.'+QUOTENAME(@table)+@predicate;
    SET @restore_select=N'SELECT '+@columns+N' FROM '+@restore_prefix+QUOTENAME(@table);
    SET @sql=N'SELECT @different=CASE WHEN EXISTS ('+@primary_select+N' EXCEPT '+@restore_select+N') OR EXISTS ('+@restore_select+N' EXCEPT '+@primary_select+N') THEN 1 ELSE 0 END;';
    SET @different=NULL;
    BEGIN TRY
        EXEC sys.sp_executesql @sql,N'@audit_id int,@different bit OUTPUT',@audit_id=@audit_id,@different=@different OUTPUT;
    END TRY
    BEGIN CATCH
        SET @comparison_errors+=1;
    END CATCH;
    SET @table_results=JSON_MODIFY(@table_results,'append $',JSON_QUERY((SELECT @table AS table_name,@different AS differs FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES)));
    FETCH NEXT FROM table_cursor INTO @table;
END;
CLOSE table_cursor;
DEALLOCATE table_cursor;
SELECT table_name,differs FROM OPENJSON(@table_results) WITH(table_name sysname,differs bit) ORDER BY table_name;

-- Compare security and SQL modules beyond the exact approved delta with the recovery baseline.
DECLARE @grant_filter nvarchar(max)=CASE WHEN @approved_delta=0 THEN N'' ELSE N' WHERE NOT (class=1 AND minor_id=0 AND state=N''G'' AND permission_name=N''EXECUTE''
    AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedExecutor'') AND major_id IN (OBJECT_ID(N''guarded.CreateCategory''),OBJECT_ID(N''guarded.EditCategoryMetadata''),OBJECT_ID(N''guarded.MoveCategorySubtree'')))' END;
DECLARE @grant_columns nvarchar(200)=N'class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state',@grant_diff bit=NULL,@modules_diff bit=NULL;
SET @primary_select=N'SELECT '+@grant_columns+N' FROM sys.database_permissions'+@grant_filter;
SET @restore_select=N'SELECT '+@grant_columns+N' FROM '+QUOTENAME(@rehearsal)+N'.sys.database_permissions';
SET @sql=N'SELECT @different=CASE WHEN EXISTS ('+@primary_select+N' EXCEPT '+@restore_select+N') OR EXISTS ('+@restore_select+N' EXCEPT '+@primary_select+N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql,N'@different bit OUTPUT',@different=@grant_diff OUTPUT;
IF @grant_diff=1
BEGIN
    SET @sql=N'SELECT N''PRIMARY_ONLY'' AS difference,d.* FROM ('+@primary_select+N' EXCEPT '+@restore_select+N') d;'
        +N'SELECT N''RECOVERY_ONLY'' AS difference,d.* FROM ('+@restore_select+N' EXCEPT '+@primary_select+N') d;';
    EXEC sys.sp_executesql @sql;
END;

DECLARE @module_filter nvarchar(max)=CASE WHEN @approved_delta=0 THEN N'' ELSE N' WHERE NOT (s.name=N''guarded'' AND o.name IN (N''CreateCategory'',N''EditCategoryMetadata'',N''MoveCategorySubtree'',N''RecordVerifiedRejection'',N''ReadOperationReceipt''))' END;
DECLARE @module_columns nvarchar(300)=N'm.object_id,CONVERT(varbinary(max),m.definition),m.uses_ansi_nulls,m.uses_quoted_identifier,m.is_schema_bound,m.execute_as_principal_id';
SET @primary_select=N'SELECT '+@module_columns+N' FROM sys.sql_modules m JOIN sys.objects o ON o.object_id=m.object_id JOIN sys.schemas s ON s.schema_id=o.schema_id'+@module_filter;
SET @restore_select=N'SELECT '+@module_columns+N' FROM '+QUOTENAME(@rehearsal)+N'.sys.sql_modules m JOIN '+QUOTENAME(@rehearsal)+N'.sys.objects o ON o.object_id=m.object_id JOIN '+QUOTENAME(@rehearsal)+N'.sys.schemas s ON s.schema_id=o.schema_id'+@module_filter;
SET @sql=N'SELECT @different=CASE WHEN EXISTS ('+@primary_select+N' EXCEPT '+@restore_select+N') OR EXISTS ('+@restore_select+N' EXCEPT '+@primary_select+N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql,N'@different bit OUTPUT',@different=@modules_diff OUTPUT;

DECLARE @schema_diff bit=NULL,@checks_diff bit=NULL,@foreign_keys_diff bit=NULL;
DECLARE @column_projection nvarchar(max)=N'c.object_id,c.column_id,CONVERT(varbinary(max),c.name),c.system_type_id,c.user_type_id,c.max_length,c.precision,c.scale,c.is_nullable,c.is_identity,c.is_computed,CONVERT(varbinary(max),c.collation_name)';
SET @primary_select=N'SELECT '+@column_projection+N' FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N''dbo''';
SET @restore_select=N'SELECT '+@column_projection+N' FROM '+QUOTENAME(@rehearsal)+N'.sys.columns c JOIN '+QUOTENAME(@rehearsal)+N'.sys.tables t ON t.object_id=c.object_id JOIN '+QUOTENAME(@rehearsal)+N'.sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N''dbo''';
SET @sql=N'SELECT @different=CASE WHEN EXISTS ('+@primary_select+N' EXCEPT '+@restore_select+N') OR EXISTS ('+@restore_select+N' EXCEPT '+@primary_select+N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql,N'@different bit OUTPUT',@different=@schema_diff OUTPUT;

DECLARE @check_projection nvarchar(300)=N'object_id,parent_object_id,CONVERT(varbinary(max),name),CONVERT(varbinary(max),definition),is_disabled,is_not_trusted';
DECLARE @check_filter nvarchar(200)=CASE WHEN @approved_delta=0 THEN N'' ELSE N' WHERE name<>N''CK_guarded_receipt_procedure''' END;
SET @primary_select=N'SELECT '+@check_projection+N' FROM sys.check_constraints'+@check_filter;
SET @restore_select=N'SELECT '+@check_projection+N' FROM '+QUOTENAME(@rehearsal)+N'.sys.check_constraints'+@check_filter;
SET @sql=N'SELECT @different=CASE WHEN EXISTS ('+@primary_select+N' EXCEPT '+@restore_select+N') OR EXISTS ('+@restore_select+N' EXCEPT '+@primary_select+N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql,N'@different bit OUTPUT',@different=@checks_diff OUTPUT;

DECLARE @fk_projection nvarchar(300)=N'f.object_id,f.parent_object_id,f.referenced_object_id,f.is_disabled,f.is_not_trusted,f.delete_referential_action,f.update_referential_action,c.constraint_column_id,c.parent_column_id,c.referenced_column_id';
SET @primary_select=N'SELECT '+@fk_projection+N' FROM sys.foreign_keys f JOIN sys.foreign_key_columns c ON c.constraint_object_id=f.object_id';
SET @restore_select=N'SELECT '+@fk_projection+N' FROM '+QUOTENAME(@rehearsal)+N'.sys.foreign_keys f JOIN '+QUOTENAME(@rehearsal)+N'.sys.foreign_key_columns c ON c.constraint_object_id=f.object_id';
SET @sql=N'SELECT @different=CASE WHEN EXISTS ('+@primary_select+N' EXCEPT '+@restore_select+N') OR EXISTS ('+@restore_select+N' EXCEPT '+@primary_select+N') THEN 1 ELSE 0 END;';
EXEC sys.sp_executesql @sql,N'@different bit OUTPUT',@different=@foreign_keys_diff OUTPUT;

-- Identity values can advance on rollback. Report the affected current counters; do not reseed them.
SELECT OBJECT_NAME(object_id) AS table_name,name AS identity_column,CONVERT(nvarchar(50),last_value) AS current_last_value
FROM sys.identity_columns WHERE object_id IN(OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit'));
DECLARE @matched_tables int=(SELECT COUNT(*) FROM OPENJSON(@table_results) WITH(differs bit) WHERE differs=0);
SELECT @matched_tables AS matching_tables,@comparison_errors AS comparison_errors,@grant_diff AS unexpected_database_grants,
    @modules_diff AS unexpected_sql_modules,@schema_diff AS unexpected_table_columns,@checks_diff AS unexpected_checks,@foreign_keys_diff AS unexpected_foreign_keys,
    @baseline_delta AS baseline_inventory_matches,@approved_delta AS approved_inventory_matches,
    CASE WHEN @comparison_errors<>0 OR @grant_diff IS NULL OR @modules_diff IS NULL OR @schema_diff IS NULL OR @checks_diff IS NULL OR @foreign_keys_diff IS NULL THEN N'UNRESOLVED_COMPARISON'
         WHEN @matched_tables=43 AND @grant_diff=0 AND @modules_diff=0 AND @schema_diff=0 AND @checks_diff=0 AND @foreign_keys_diff=0 AND @baseline_delta=1 THEN N'BASELINE_MATCHED_NO_PERSISTENT_DELTA'
         WHEN @matched_tables=43 AND @grant_diff=0 AND @modules_diff=0 AND @schema_diff=0 AND @checks_diff=0 AND @foreign_keys_diff=0 AND @approved_delta=1 THEN N'APPROVED_DELTA_PRESENT_NO_REEXECUTION'
         ELSE N'PARTIAL_OR_UNEXPECTED_STATE_STOP' END AS reconciliation_outcome;
