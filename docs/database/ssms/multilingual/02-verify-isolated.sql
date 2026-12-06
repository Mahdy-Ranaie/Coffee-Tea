-- Read-only physical verification immediately after isolated deployment.
SET NOCOUNT ON;
IF ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
    THROW 51504, 'Unexpected MULTILINGUAL-001 verification target.', 1;

IF EXISTS (
    SELECT 1 FROM (VALUES (N'products'), (N'product_categories'), (N'product_variants'), (N'units'), (N'menus'), (N'trusted_actions'), (N'permissions'), (N'roles'), (N'account_types'), (N'menu_types'), (N'permission_types'), (N'price_lists')) targets(table_name)
    CROSS JOIN (VALUES (N'title_fa'), (N'title_en')) titles(column_name)
    LEFT JOIN sys.columns c ON c.object_id = OBJECT_ID(N'dbo.' + targets.table_name, N'U')
       AND c.name COLLATE Latin1_General_100_BIN2 = titles.column_name COLLATE Latin1_General_100_BIN2
    WHERE c.column_id IS NULL OR c.user_type_id <> TYPE_ID(N'nvarchar')
       OR c.max_length <> 320 OR c.is_nullable <> 1 OR c.default_object_id <> 0 OR c.is_computed <> 0
) THROW 51505, 'Expected 24 nullable NVARCHAR(160) title columns without defaults.', 1;

IF (SELECT COUNT_BIG(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name <> N'_prisma_migrations') <> 42
   OR (SELECT COUNT_BIG(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo')) <> 73
    THROW 51506, 'Unexpected application table or foreign key count.', 1;

IF EXISTS (SELECT 1 FROM dbo.[products] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[product_categories] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[product_variants] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[units] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[menus] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[trusted_actions] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[permissions] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[roles] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[account_types] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[menu_types] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[permission_types] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.[price_lists] WHERE title_fa IS NOT NULL OR title_en IS NOT NULL)
    THROW 51507, 'Expected all new localized titles to remain NULL.', 1;

IF EXISTS (SELECT 1 FROM (VALUES
    (N'ProvisionStaff'),
    (N'ProvisionCustomer'),
    (N'RegisterCustomer'),
    (N'ActivateInvitation'),
    (N'RenameAccount'),
    (N'RenewInvitation'),
    (N'DeactivateAccount'),
    (N'ReactivateAccount'),
    (N'ResolveSession'),
    (N'ReadPasswordVerifier'),
    (N'CompletePasswordSignIn'),
    (N'IssueChallenge'),
    (N'ReadChallengeVerifier'),
    (N'VerifyChallenge'),
    (N'ReplaceRecoveredCredential'),
    (N'RotateRefresh'),
    (N'RevokeSession'),
    (N'CreateRole'),
    (N'EditRoleMetadata'),
    (N'DeactivateRole'),
    (N'ChangeUserRoleAssignment'),
    (N'ChangeRolePermissionAssignment'),
    (N'SetSuperAdminFlag'),
    (N'RecordVerifiedRejection'),
    (N'ReadOperationReceipt')
) expected(name)
WHERE NOT EXISTS (SELECT 1 FROM sys.procedures p JOIN sys.database_permissions dp
    ON dp.class = 1 AND dp.major_id = p.object_id AND dp.minor_id = 0
    WHERE p.schema_id = SCHEMA_ID(N'guarded') AND p.name = expected.name
      AND dp.grantee_principal_id = DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
      AND dp.permission_name = N'EXECUTE' AND dp.state = 'G'))
    THROW 51508, 'An approved individual guarded EXECUTE grant is missing.', 1;

SELECT 24 AS verified_title_columns, 42 AS application_tables, 73 AS foreign_keys, 25 AS verified_individual_execute_grants;
