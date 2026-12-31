-- CATEGORY-DEP-02 outstanding POST checks after the owner's complete registry reconciliation.
-- DB-SIMPLIFY-002 / OPT-001: reuse the 24 passing gates, backup 3006 and applied audit 100 evidence.
-- Execute in ordinary SSMS T-SQL mode on ProductFlow_Dev before any synthetic Category operation.
-- Read-only inspection; no deployment, recovery writes, procedure execution or repeated registry check.
SET NOCOUNT ON;
SET LOCK_TIMEOUT 4000;
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    THROW 51995,'Select ProductFlow_Dev for the POST checks.',1;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- 1. Compare the three new and two altered procedure definitions with the approved SQL bytes.
SELECT e.procedure_name,o.object_id,o.type_desc,e.expected_hash,h.actual_hash,
    CASE WHEN o.type=N'P' AND h.actual_hash COLLATE Latin1_General_100_BIN2=e.expected_hash COLLATE Latin1_General_100_BIN2 THEN N'PASS' ELSE N'FAIL' END AS result
FROM (VALUES
    (N'CreateCategory','3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53'),
    (N'EditCategoryMetadata','6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455'),
    (N'MoveCategorySubtree','53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED'),
    (N'RecordVerifiedRejection','A5C9BF34307547549311E4C4B7FCE147D3E0968990BD577D39D1B2644D42F91C'),
    (N'ReadOperationReceipt','D4308B0F52666079C1412310B3C253AC44A3599895D6D6B09662CF4D954D9099')
) e(procedure_name,expected_hash)
LEFT JOIN sys.objects o ON o.schema_id=SCHEMA_ID(N'guarded') AND o.name COLLATE Latin1_General_100_BIN2=e.procedure_name COLLATE Latin1_General_100_BIN2
CROSS APPLY (SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(o.object_id),NCHAR(13),N'')) AS definition) d
CROSS APPLY (SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE
    WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2
    THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h;

-- 2. Verify the trusted receipt CHECK exactly preserves the approved smallint allowlist.
-- Evaluate only the known numeric comparison expression shape; otherwise return REVIEW with the actual definition.
DECLARE @definition nvarchar(max),@trusted bit=0,@allowlist_differences int=NULL;
SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
    AND name COLLATE Latin1_General_100_BIN2=N'CK_guarded_receipt_procedure' COLLATE Latin1_General_100_BIN2;
DECLARE @tokens nvarchar(max)=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
IF @trusted=1 AND @tokens IS NOT NULL AND @tokens COLLATE Latin1_General_100_BIN2 NOT LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
BEGIN
    DECLARE @constraint_sql nvarchar(max)=N'SELECT @difference=SUM(CASE WHEN actual_allowed<>CASE WHEN procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26,27,28,29,30) OR procedure_id BETWEEN 14 AND 23 THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g
        CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p
        CROSS APPLY(SELECT CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END AS actual_allowed) a;';
    BEGIN TRY
        EXEC sys.sp_executesql @constraint_sql,N'@difference int OUTPUT',@difference=@allowlist_differences OUTPUT;
    END TRY
    BEGIN CATCH
        SELECT ERROR_NUMBER() AS constraint_comparison_error;
    END CATCH;
END;
SELECT N'CK_guarded_receipt_procedure' AS constraint_name,N'1-8,11,12,14-23,26-30' AS expected_allowlist,
    @definition AS actual_definition,@trusted AS enabled_and_trusted,@allowlist_differences AS differing_smallint_values,
    CASE WHEN @trusted=0 THEN N'FAIL' WHEN @allowlist_differences IS NULL THEN N'REVIEW'
         WHEN @allowlist_differences=0 THEN N'PASS' ELSE N'FAIL' END AS result;

-- 3. Preserve the 28 earlier individual EXECUTE grants and the three Category additions.
DECLARE @executor_id int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor');
DECLARE @expected_grants TABLE (procedure_name nvarchar(128) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
INSERT @expected_grants VALUES
    (N'ProvisionStaff'),(N'ProvisionCustomer'),(N'RegisterCustomer'),(N'ActivateInvitation'),(N'RenameAccount'),
    (N'RenewInvitation'),(N'DeactivateAccount'),(N'ReactivateAccount'),(N'ResolveSession'),(N'ReadPasswordVerifier'),
    (N'CompletePasswordSignIn'),(N'IssueChallenge'),(N'ReadChallengeVerifier'),(N'VerifyChallenge'),(N'ReplaceRecoveredCredential'),
    (N'RotateRefresh'),(N'RevokeSession'),(N'CreateRole'),(N'EditRoleMetadata'),(N'DeactivateRole'),
    (N'ChangeUserRoleAssignment'),(N'ChangeRolePermissionAssignment'),(N'SetSuperAdminFlag'),(N'RecordVerifiedRejection'),(N'ReadOperationReceipt'),
    (N'RestorePendingActivation'),(N'ReadOwnPasswordVerifier'),(N'CompleteOwnPasswordChange'),
    (N'CreateCategory'),(N'EditCategoryMetadata'),(N'MoveCategorySubtree');
SELECT e.procedure_name,N'GRANT EXECUTE to ProductFlow_GuardedExecutor' AS expected,dp.state_desc AS actual,
    CASE WHEN dp.state COLLATE Latin1_General_100_BIN2=N'G' COLLATE Latin1_General_100_BIN2 THEN N'PASS' ELSE N'FAIL' END AS result
FROM @expected_grants e LEFT JOIN sys.database_permissions dp
    ON dp.grantee_principal_id=@executor_id AND dp.class=1 AND dp.minor_id=0
    AND dp.major_id=OBJECT_ID(N'guarded.'+e.procedure_name,N'P')
    AND dp.permission_name COLLATE Latin1_General_100_BIN2=N'EXECUTE' COLLATE Latin1_General_100_BIN2
ORDER BY e.procedure_name;

-- Only unexpected EXECUTE scope on the executor or an extra explicit permission on a new procedure.
SELECT dp.class_desc,dp.major_id,OBJECT_NAME(dp.major_id) AS object_name,p.name AS grantee_name,dp.permission_name,dp.state_desc,N'FAIL' AS result
FROM sys.database_permissions dp JOIN sys.database_principals p ON p.principal_id=dp.grantee_principal_id
WHERE (dp.grantee_principal_id=@executor_id AND dp.permission_name COLLATE Latin1_General_100_BIN2=N'EXECUTE' COLLATE Latin1_General_100_BIN2
       AND NOT EXISTS(SELECT 1 FROM @expected_grants e WHERE dp.class=1 AND dp.minor_id=0 AND dp.state=N'G' AND dp.major_id=OBJECT_ID(N'guarded.'+e.procedure_name,N'P')))
   OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'guarded.CreateCategory'),OBJECT_ID(N'guarded.EditCategoryMetadata'),OBJECT_ID(N'guarded.MoveCategorySubtree'))
       AND NOT (dp.grantee_principal_id=@executor_id AND dp.minor_id=0 AND dp.permission_name COLLATE Latin1_General_100_BIN2=N'EXECUTE' COLLATE Latin1_General_100_BIN2 AND dp.state=N'G'));

-- The approved Category package permits guarded writes only; no direct write or broad privilege is added.
SELECT dp.class_desc,dp.major_id,OBJECT_NAME(dp.major_id) AS object_name,p.name AS grantee_name,dp.permission_name,dp.state_desc,N'FAIL' AS result
FROM sys.database_permissions dp JOIN sys.database_principals p ON p.principal_id=dp.grantee_principal_id
WHERE dp.grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),@executor_id,
        DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
    AND dp.state IN(N'G',N'W')
    AND (dp.permission_name COLLATE Latin1_General_100_BIN2 IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP')
        AND (dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded')))
            OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'dbo.product_categories'),OBJECT_ID(N'dbo.guarded_operation_receipts'),
                OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit'))))
      OR (dp.permission_name COLLATE Latin1_General_100_BIN2=N'EXECUTE' COLLATE Latin1_General_100_BIN2
          AND (dp.class=0 OR (dp.class=3 AND dp.major_id=SCHEMA_ID(N'guarded')))));

-- 4. Check the original Category/catalog inventory and integrity before live synthetic operations.
-- Reference counts reuse the CAT-READ-DEP-02 verification; they do not prove equality of every historical row.
SELECT item,previous_count,actual_count,CASE WHEN actual_count=previous_count THEN N'PASS' ELSE N'REVIEW' END AS result
FROM (VALUES
    (N'Categories',5,(SELECT COUNT(*) FROM dbo.product_categories)),
    (N'Products',5,(SELECT COUNT(*) FROM dbo.products)),
    (N'Variants',12,(SELECT COUNT(*) FROM dbo.product_variants)),
    (N'Units',4,(SELECT COUNT(*) FROM dbo.units)),
    (N'Prices',69,(SELECT COUNT(*) FROM dbo.product_prices))
) v(item,previous_count,actual_count);
SELECT check_name,expected_violations,actual_count,CASE WHEN actual_count=expected_violations THEN N'PASS' ELSE N'FAIL' END AS result
FROM (VALUES
    (N'Category parent/path parity',0,(SELECT COUNT(*) FROM dbo.product_categories c LEFT JOIN dbo.product_categories p ON p.id=c.parent_id
        WHERE c.hierarchy_path.GetLevel()<1 OR (c.parent_id IS NOT NULL AND p.id IS NULL)
            OR c.hierarchy_path.GetAncestor(1) IS NULL OR c.hierarchy_path.GetAncestor(1)<>ISNULL(p.hierarchy_path,hierarchyid::GetRoot()))),
    (N'Duplicate hierarchy paths',0,(SELECT COUNT(*) FROM (SELECT hierarchy_path FROM dbo.product_categories GROUP BY hierarchy_path HAVING COUNT(*)>1) d)),
    (N'Product without existing Category',0,(SELECT COUNT(*) FROM dbo.products p LEFT JOIN dbo.product_categories c ON c.id=p.category_id WHERE c.id IS NULL)),
    (N'Pre-live Category operation receipts',0,(SELECT COUNT(*) FROM dbo.guarded_operation_receipts WHERE procedure_id IN(28,29,30))),
    (N'Pre-live Category operation audits',0,(SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2))
) v(check_name,expected_violations,actual_count);

-- Save this stable ID/relationship snapshot for the authorized live probes and compare after them.
SELECT id AS category_id,parent_id,hierarchy_path.ToString() AS hierarchy_path FROM dbo.product_categories ORDER BY id;
SELECT id AS product_id,category_id FROM dbo.products ORDER BY id;
