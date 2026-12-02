-- Read-only. Run after the separately approved role and grant changes.
SET NOCOUNT ON;
IF @@TRANCOUNT <> 0 OR DB_NAME() COLLATE Latin1_General_100_BIN2 NOT IN (N'ProductFlow_Dev_ADR26_Isolated',N'ProductFlow_Dev')
    OR ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')),N'') COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL'
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1 OR SUSER_SNAME()<>ORIGINAL_LOGIN()
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
        AND (
            net_transport = N'Shared memory'
            OR (
                net_transport = N'TCP'
                AND encrypt_option = N'TRUE'
            )
        ))
    OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND (is_trustworthy_on=1 OR is_db_chaining_on=1))
    OR EXISTS (SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51326, 'Use an approved owner session over local Shared Memory or encrypted TCP with database trust and chaining disabled.', 1;
DECLARE @guarded int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),
    @runtime int=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),
    @app int=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'), @writer int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter');
DECLARE @gwp table(name sysname PRIMARY KEY);
INSERT @gwp VALUES (N'ProvisionStaff'),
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
    (N'ReadOperationReceipt');
IF EXISTS (SELECT 1 FROM @gwp WHERE OBJECT_ID(N'guarded.'+name,N'P') IS NULL)
    THROW 51327, 'All 25 guarded entry points must be present.', 1;
IF @guarded IS NULL OR @writer IS NULL OR @runtime IS NULL OR @app IS NULL
    THROW 51330, 'Expected both restricted application identities and roles.', 1;
DECLARE @expected_members table(role_id int, member_id int);
INSERT @expected_members VALUES (@runtime,@app),(@guarded,@writer);
IF EXISTS (SELECT role_principal_id,member_principal_id FROM sys.database_role_members
        WHERE role_principal_id IN (@runtime,@guarded) OR member_principal_id IN (@runtime,@guarded,@app,@writer)
        EXCEPT SELECT role_id,member_id FROM @expected_members)
    OR EXISTS (SELECT role_id,member_id FROM @expected_members
        EXCEPT SELECT role_principal_id,member_principal_id FROM sys.database_role_members)
    THROW 51331, 'Unexpected role membership or inherited privilege path.', 1;
DECLARE @principals table(id int PRIMARY KEY);
INSERT @principals VALUES (@runtime),(@app),(@guarded),(@writer);
IF EXISTS (
    SELECT 1 FROM sys.schemas WHERE principal_id IN (SELECT id FROM @principals)
    UNION ALL SELECT 1 FROM sys.objects WHERE principal_id IN (SELECT id FROM @principals)
    UNION ALL SELECT 1 FROM sys.database_principals WHERE owning_principal_id IN (SELECT id FROM @principals))
    THROW 51332, 'An application principal owns a database securable.', 1;
IF EXISTS (SELECT 1 FROM sys.server_role_members WHERE member_principal_id IN (SUSER_ID(N'ProductFlow_App'),SUSER_ID(N'ProductFlow_GuardedWriter')))
   OR EXISTS (SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id IN (SUSER_ID(N'ProductFlow_App'),SUSER_ID(N'ProductFlow_GuardedWriter'))
      AND NOT (permission_name=N'CONNECT SQL' AND state=N'G'))
    THROW 51333, 'An application principal holds server-wide privileges.', 1;
DECLARE @allowed table(grantee int, class tinyint, major_id int, minor_id int, permission_name sysname, state char(1));
INSERT @allowed VALUES (@runtime,0,0,0,N'CONNECT','G'),(@guarded,0,0,0,N'CONNECT','G');
INSERT @allowed
SELECT @guarded,1,OBJECT_ID(N'guarded.'+name),0,N'EXECUTE','G' FROM @gwp;
INSERT @allowed
SELECT p.id,1,OBJECT_ID(N'dbo._prisma_migrations'),0,d.permission,'D'
FROM (VALUES (@runtime),(@guarded)) p(id)
CROSS JOIN (VALUES (N'SELECT'),(N'INSERT'),(N'UPDATE'),(N'DELETE'),(N'ALTER'),(N'CONTROL'),(N'REFERENCES'),(N'VIEW DEFINITION')) d(permission);
DECLARE @runtime_grants table(table_name sysname, permission sysname, column_name sysname);
INSERT @runtime_grants VALUES (N'account_types',N'SELECT',N''),
    (N'permission_types',N'SELECT',N''),
    (N'permissions',N'SELECT',N''),
    (N'trusted_actions',N'SELECT',N''),
    (N'user_roles',N'SELECT',N''),
    (N'role_permissions',N'SELECT',N''),
    (N'product_categories',N'SELECT',N''),
    (N'products',N'SELECT',N''),
    (N'units',N'SELECT',N''),
    (N'product_variants',N'SELECT',N''),
    (N'variant_units',N'SELECT',N''),
    (N'price_lists',N'SELECT',N''),
    (N'product_prices',N'SELECT',N''),
    (N'pricing_policies',N'SELECT',N''),
    (N'inventory_batches',N'SELECT',N''),
    (N'authorization_audit',N'SELECT',N''),
    (N'order_revisions',N'SELECT',N''),
    (N'order_revisions',N'INSERT',N''),
    (N'order_items',N'SELECT',N''),
    (N'order_items',N'INSERT',N''),
    (N'order_acceptances',N'SELECT',N''),
    (N'order_acceptances',N'INSERT',N''),
    (N'order_status_events',N'SELECT',N''),
    (N'order_status_events',N'INSERT',N''),
    (N'invoices',N'SELECT',N''),
    (N'invoices',N'INSERT',N''),
    (N'order_audit',N'INSERT',N''),
    (N'inventory_movements',N'INSERT',N''),
    (N'customers',N'SELECT',N''),
    (N'users',N'SELECT',N''),
    (N'roles',N'SELECT',N''),
    (N'seller_allocations',N'SELECT',N''),
    (N'orders',N'SELECT',N''),
    (N'orders',N'INSERT',N''),
    (N'seller_allocations',N'UPDATE',N'remaining'),
    (N'seller_allocations',N'UPDATE',N'version'),
    (N'orders',N'UPDATE',N'customer_id'),
    (N'orders',N'UPDATE',N'status'),
    (N'orders',N'UPDATE',N'current_revision'),
    (N'orders',N'UPDATE',N'updated_at'),
    (N'orders',N'UPDATE',N'total'),
    (N'orders',N'UPDATE',N'version'),
    (N'account_invitations',N'SELECT',N'user_id'),
    (N'account_invitations',N'SELECT',N'revision'),
    (N'account_invitations',N'SELECT',N'issued_by'),
    (N'account_invitations',N'SELECT',N'expires_at'),
    (N'account_invitations',N'SELECT',N'state'),
    (N'account_invitations',N'SELECT',N'reserved_customer');
INSERT @allowed
SELECT @runtime,1,OBJECT_ID(N'dbo.'+table_name),
    CASE WHEN column_name=N'' THEN 0 ELSE COLUMNPROPERTY(OBJECT_ID(N'dbo.'+table_name),column_name,'ColumnId') END,
    permission,'G'
FROM @runtime_grants;
IF EXISTS (SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions
        WHERE grantee_principal_id IN (SELECT id FROM @principals)
        EXCEPT SELECT grantee,class,major_id,minor_id,permission_name,state FROM @allowed)
    OR EXISTS (SELECT grantee,class,major_id,minor_id,permission_name,state FROM @allowed
        EXCEPT SELECT grantee_principal_id,class,major_id,minor_id,permission_name,state FROM sys.database_permissions)
    THROW 51334, 'Database catalog grants differ from the approved object and column matrix.', 1;
DECLARE @maintenance table(id int NULL);
INSERT @maintenance VALUES (DATABASE_PRINCIPAL_ID(N'ProductFlow_PermissionMaintenance')),
    (DATABASE_PRINCIPAL_ID(N'ProductFlow_RetentionMaintenance'));
IF EXISTS (SELECT 1 FROM @maintenance WHERE id IS NULL)
    OR EXISTS (SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id IN (SELECT id FROM @maintenance))
    OR EXISTS (SELECT 1 FROM sys.database_role_members WHERE member_principal_id IN (SELECT id FROM @maintenance))
    OR EXISTS (SELECT 1 FROM sys.schemas WHERE principal_id IN (SELECT id FROM @maintenance))
    OR EXISTS (SELECT 1 FROM sys.objects WHERE principal_id IN (SELECT id FROM @maintenance))
    OR EXISTS (SELECT 1 FROM sys.database_principals p JOIN @maintenance m ON m.id=p.principal_id
        JOIN sys.server_principals s ON s.sid=p.sid)
    THROW 51335, 'Maintenance users must remain dormant.', 1;
DECLARE @objects table(id int PRIMARY KEY, qualified nvarchar(520), schema_name sysname, object_type char(2));
INSERT @objects SELECT o.object_id,QUOTENAME(s.name)+N'.'+QUOTENAME(o.name),s.name,o.type
FROM sys.objects o JOIN sys.schemas s ON s.schema_id=o.schema_id
WHERE o.is_ms_shipped=0 AND o.type IN ('U','V','P','FN','IF','TF','SN','PC');
DECLARE @columns table(id int,column_id int,name sysname);
INSERT @columns SELECT c.object_id,c.column_id,c.name FROM sys.columns c JOIN @objects o ON o.id=c.object_id
WHERE o.object_type IN ('U','V','IF','TF');
DECLARE @schemas table(name sysname);
INSERT @schemas SELECT name FROM sys.schemas WHERE name NOT IN (N'sys',N'INFORMATION_SCHEMA');
DECLARE @dbs table(name sysname,state_desc nvarchar(60),user_access_desc nvarchar(60));
INSERT @dbs SELECT name,state_desc,user_access_desc FROM sys.databases
WHERE database_id<>DB_ID() AND name NOT IN (N'master',N'tempdb');
DECLARE @issues table(login_name sysname, kind nvarchar(80), securable nvarchar(520), permission_name nvarchar(128));
DECLARE @login sysname=N'ProductFlow_App',@role_id int=@runtime;
WHILE @login IS NOT NULL
BEGIN
    IF @login=N'ProductFlow_App' EXECUTE AS LOGIN = 'ProductFlow_App';
    ELSE EXECUTE AS LOGIN = 'ProductFlow_GuardedWriter';
    BEGIN TRY
        INSERT @issues SELECT @login,N'SERVER',N'',permission_name FROM sys.fn_my_permissions(NULL,N'SERVER')
        WHERE permission_name<>N'CONNECT SQL';
        INSERT @issues SELECT @login,N'DATABASE',DB_NAME(),permission_name FROM sys.fn_my_permissions(NULL,N'DATABASE')
        WHERE permission_name NOT IN (N'CONNECT',N'VIEW ANY COLUMN ENCRYPTION KEY DEFINITION',N'VIEW ANY COLUMN MASTER KEY DEFINITION');
        INSERT @issues SELECT @login,N'SCHEMA',s.name,p.permission_name FROM @schemas s
        CROSS APPLY sys.fn_my_permissions(QUOTENAME(s.name),N'SCHEMA') p;
        INSERT @issues SELECT @login,N'OBJECT',o.qualified,p.permission_name FROM @objects o
        CROSS APPLY sys.fn_my_permissions(o.qualified,N'OBJECT') p
        WHERE p.subentity_name=N'' AND NOT EXISTS (SELECT 1 FROM @allowed a
            WHERE a.grantee=@role_id AND a.major_id=o.id AND a.minor_id=0 AND a.permission_name=p.permission_name AND a.state='G');
        INSERT @issues SELECT @login,N'COLUMN',o.qualified+N'.'+QUOTENAME(c.name),p.permission
        FROM @columns c JOIN @objects o ON o.id=c.id
        CROSS JOIN (VALUES (N'SELECT'),(N'UPDATE'),(N'REFERENCES')) p(permission)
        WHERE HAS_PERMS_BY_NAME(o.qualified,N'OBJECT',p.permission,c.name,N'COLUMN')=1
            AND NOT EXISTS (SELECT 1 FROM @allowed a WHERE a.grantee=@role_id AND a.major_id=o.id
                AND a.minor_id IN (0,c.column_id) AND a.permission_name=p.permission AND a.state='G');
        INSERT @issues SELECT @login,N'MISSING ALLOWED PERMISSION',o.qualified,a.permission_name
        FROM @allowed a JOIN @objects o ON o.id=a.major_id
        LEFT JOIN @columns c ON c.id=o.id AND c.column_id=a.minor_id
        WHERE a.grantee=@role_id AND a.state='G'
            AND ISNULL(CASE WHEN a.minor_id=0 THEN HAS_PERMS_BY_NAME(o.qualified,N'OBJECT',a.permission_name)
                ELSE HAS_PERMS_BY_NAME(o.qualified,N'OBJECT',a.permission_name,c.name,N'COLUMN') END,0)<>1;
        INSERT @issues SELECT @login,
            CASE WHEN state_desc<>N'ONLINE' OR user_access_desc<>N'MULTI_USER' OR HAS_DBACCESS(name) IS NULL
                THEN N'UNVERIFIED DATABASE' ELSE N'UNRELATED DATABASE ACCESS' END,name,N'CONNECT'
        FROM @dbs WHERE state_desc<>N'ONLINE' OR user_access_desc<>N'MULTI_USER' OR ISNULL(HAS_DBACCESS(name),1)<>0;
        REVERT;
    END TRY
    BEGIN CATCH
        REVERT;
        THROW;
    END CATCH;
    IF @login=N'ProductFlow_App' SELECT @login=N'ProductFlow_GuardedWriter',@role_id=@guarded;
    ELSE SET @login=NULL;
END;
IF EXISTS (SELECT 1 FROM @issues)
BEGIN
    SELECT login_name,kind,securable,permission_name FROM @issues ORDER BY login_name,kind,securable,permission_name;
    THROW 51336, 'Effective permission or database isolation checks did not pass.', 1;
END;
SELECT N'Review catalog and effective permission evidence with the separate certificate-validated TCP records for both application identities.' AS verification;
