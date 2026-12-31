-- Data-only execution draft. Run in SQLCMD mode after separate approval of these exact bytes.
:ON ERROR EXIT

SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET IMPLICIT_TRANSACTIONS OFF;

DECLARE @manifest nvarchar(max) = N'{"approval":"CAT-READ-DEP-01","approvedOn":"2026-12-15","mode":"PREPARATION_ONLY","target":{"instance":"c23018\\MYSQL","database":"ProductFlow_Dev","compatibilityLevel":160,"applicationTables":42,"foreignKeys":72},"references":{"accountType":{"id":101,"code":"STAFF"},"permissionType":{"id":1,"code":"READ"},"roles":{"Admin":201,"Accountant":204,"SuperAdminNavigation":208}},"startingState":{"permissionRows":40,"trustedActionRows":51,"rolePermissionRows":62,"endpointRows":9,"menuRows":14,"activeRoleMenuRows":26,"protectedMemberships":2,"protectedRolePermissionRows":0,"protectedActiveRoleMenus":11,"candidatePermissionAndActionRows":0,"candidateEndpointConflicts":0,"catalogManagementMenuRows":0},"permissionsAndActions":[{"code":"catalog.management.read","label":"Read catalog management","description":"Read catalog management grids, records and selectors.","projectedPermissionId":41,"projectedActionId":52},{"code":"catalog.prices.list.read","label":"Read catalog list prices","description":"Read catalog prices scoped to price lists.","projectedPermissionId":42,"projectedActionId":53},{"code":"catalog.prices.customer.read","label":"Read catalog fixed customer prices","description":"Read catalog prices scoped to individual customers.","projectedPermissionId":43,"projectedActionId":54}],"permissionDefaults":{"active":true,"permissionTypeId":1},"actionDefaults":{"active":true,"accountTypeId":101,"registryVersion":"CAT-READ-DEP-01"},"rolePermissions":[{"roleId":201,"permissionCode":"catalog.management.read","projectedId":64},{"roleId":201,"permissionCode":"catalog.prices.list.read","projectedId":65},{"roleId":204,"permissionCode":"catalog.prices.list.read","projectedId":66},{"roleId":201,"permissionCode":"catalog.prices.customer.read","projectedId":67},{"roleId":204,"permissionCode":"catalog.prices.customer.read","projectedId":68}],"rolePermissionDefaults":{"grantedBy":null,"grantedAt":"transaction UTC timestamp","revokedBy":null,"revokedAt":null},"endpointDefaults":{"prefix":"/api/v1/staff/catalog/management","kind":"REST","httpMethod":"GET","actionCode":"catalog.management.read"},"endpointBindingsForCurrentGuard":[{"projectedId":10,"entryKey":"cat-read.categories.list.get","path":"/categories"},{"projectedId":11,"entryKey":"cat-read.categories.detail.get","path":"/categories/[id]"},{"projectedId":12,"entryKey":"cat-read.products.list.get","path":"/products"},{"projectedId":13,"entryKey":"cat-read.products.detail.get","path":"/products/[id]"},{"projectedId":14,"entryKey":"cat-read.variants.list.get","path":"/variants"},{"projectedId":15,"entryKey":"cat-read.variants.detail.get","path":"/variants/[id]"},{"projectedId":16,"entryKey":"cat-read.units.list.get","path":"/units"},{"projectedId":17,"entryKey":"cat-read.units.detail.get","path":"/units/[id]"},{"projectedId":18,"entryKey":"cat-read.prices.list.get","path":"/prices"},{"projectedId":19,"entryKey":"cat-read.prices.detail.get","path":"/prices/[id]"},{"projectedId":20,"entryKey":"cat-read.lookups.get","path":"/lookups"}],"priceScopeActions":{"list":"catalog.prices.list.read","customer":"catalog.prices.customer.read"},"audit":{"projectedId":99,"actionCode":"cat-read.registryDeploy","outcome":"applied","actorUserId":null,"targetUserId":null,"occurredAt":"transaction UTC timestamp","capture":["original owner login","approval","manifest SHA-256","inserted permission IDs and codes","inserted trusted action IDs and codes","inserted role permission IDs and pairs","inserted endpoint IDs and keys"]},"menuWrites":[],"baselinePrismaHistory":{"20261201000100_db001_initial":"bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab","20261202000100_adr26_guarded_writes":"87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7","20261203000100_db_r06_refresh_eligibility":"284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a"},"baselineDraftSha256":{"0022_customer_integer_status_primary.sql":"7ddac84da783945fd336b4468b598d0b6903e4f972be76e16107c12bcf9b19a3","0023_rbac_user_role_regrant_primary.sql":"b96113063e591a81fcc33560e604e8fa44b2099be60ffcf93b4228912ed403ff","0025_nav_role_only_primary.sql":"0fc5b5ee742192ccfe5919a52a2a82c06a8c9cb09758ec8add810b0b91e31329","0026_nav_protected_catalog_primary.sql":"981618e08d89a90f9a0e730135c64d2e69352204c35d156680d4f32de70b602f","0027_account_lifecycle_primary_batch_fix.sql":"768db459b063f336fc56b8f40acba42c38b06b6c4ea0a66a68b384daa3737a14","0028_own_password_change_primary.sql":"385b9afb83ecff94a72942d77e617eb19b12fe02fb0c64d4974bf0924b7cf2f2"}}';
DECLARE @manifestHash nvarchar(64) = N'426125405ee2f198af066adc8033468a716cd1dac6c7317aba2721a439d3ce11';
DECLARE @rehearsal sysname = TRY_CONVERT(sysname, SESSION_CONTEXT(N'CAT_READ_DEP_01_verified_rehearsal'));

IF @@TRANCOUNT <> 0 OR XACT_STATE() <> 0
    THROW 51900, 'CAT-READ-DEP-01 owner session has an open transaction.', 1;

IF ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC
        <> JSON_VALUE(@manifest, '$.target.instance') COLLATE Latin1_General_100_CI_AS_SC
    OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> JSON_VALUE(@manifest, '$.target.database') COLLATE Latin1_General_100_BIN2
    OR COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
    OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2 <> ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'CAT_READ_DEP_01_approved_manifest')), N'')
        COLLATE Latin1_General_100_BIN2 <> @manifestHash COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(nvarchar(64), SESSION_CONTEXT(N'CAT_READ_DEP_01_accountant_scope')), N'')
        COLLATE Latin1_General_100_BIN2 <> N'SUPPLEMENTAL'
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
        AND (net_transport = N'Shared memory' OR (net_transport = N'TCP' AND encrypt_option = N'TRUE')))
    OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID()
        AND compatibility_level = 160 AND is_db_chaining_on = 0 AND is_trustworthy_on = 0)
    OR EXISTS (SELECT 1 FROM sys.configurations WHERE name = N'cross db ownership chaining' AND value_in_use <> 0)
    THROW 51900, 'CAT-READ-DEP-01 owner, target, transport or approval gate failed.', 1;

-- The owner certifies VERIFYONLY, separate physical files and CHECKDB in the runbook.
-- Confirm the recorded latest restore is from a checksummed full copy-only backup of the primary.
IF @rehearsal IS NULL OR @rehearsal = DB_NAME()
    OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE name = @rehearsal AND state = 0)
    OR NOT EXISTS (
        SELECT 1
        FROM (
            SELECT TOP (1) backup_set_id, restore_type, recovery
            FROM msdb.dbo.restorehistory WHERE destination_database_name = @rehearsal
            ORDER BY restore_history_id DESC
        ) r JOIN msdb.dbo.backupset b ON b.backup_set_id = r.backup_set_id
        WHERE r.restore_type = 'D' AND r.recovery = 1 AND b.[type] = 'D'
            AND b.database_name COLLATE Latin1_General_100_BIN2 = DB_NAME() COLLATE Latin1_General_100_BIN2
            AND b.server_name COLLATE Latin1_General_100_CI_AS_SC
                = CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
            AND b.is_copy_only = 1 AND b.has_backup_checksums = 1 AND b.is_damaged = 0)
    THROW 51901, 'CAT-READ-DEP-01 verified recovery rehearsal gate failed.', 1;

DECLARE @definition TABLE (
    code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    label nvarchar(100) NOT NULL, description nvarchar(400) NOT NULL
);
INSERT @definition
SELECT code, label, description FROM OPENJSON(@manifest, '$.permissionsAndActions')
WITH (code nvarchar(100), label nvarchar(100), description nvarchar(400));

DECLARE @grant TABLE (role_id int, code nvarchar(100) COLLATE Latin1_General_100_BIN2, PRIMARY KEY (role_id, code));
INSERT @grant
SELECT role_id, code FROM OPENJSON(@manifest, '$.rolePermissions')
WITH (role_id int '$.roleId', code nvarchar(100) '$.permissionCode');

DECLARE @endpoint TABLE (
    entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    route_template nvarchar(300) COLLATE Latin1_General_100_BIN2 UNIQUE
);
INSERT @endpoint
SELECT entry_key, JSON_VALUE(@manifest, '$.endpointDefaults.prefix') + path
FROM OPENJSON(@manifest, '$.endpointBindingsForCurrentGuard')
WITH (entry_key nvarchar(150) '$.entryKey', path nvarchar(300));

DECLARE @permission TABLE (code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY, id int UNIQUE);
DECLARE @action TABLE (code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY, id int UNIQUE);
DECLARE @now datetime2 = SYSUTCDATETIME();
DECLARE @outcome nvarchar(24) = N'verified_existing';
DECLARE @auditCode nvarchar(100) = JSON_VALUE(@manifest, '$.audit.actionCode');
DECLARE @prefix nvarchar(300) = JSON_VALUE(@manifest, '$.endpointDefaults.prefix');
DECLARE @staff int = JSON_VALUE(@manifest, '$.references.accountType.id');
DECLARE @read int = JSON_VALUE(@manifest, '$.references.permissionType.id');
DECLARE @protected int = JSON_VALUE(@manifest, '$.references.roles.SuperAdminNavigation');

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC guarded.LockBoundary 1;

    IF (SELECT COUNT(*) FROM dbo._prisma_migrations) <> 3
        OR EXISTS (
            SELECT 1 FROM OPENJSON(@manifest, '$.baselinePrismaHistory') p WHERE NOT EXISTS (
                SELECT 1 FROM dbo._prisma_migrations m
                WHERE m.migration_name COLLATE Latin1_General_100_BIN2 = p.[key] COLLATE Latin1_General_100_BIN2
                    AND m.checksum COLLATE Latin1_General_100_BIN2 = p.value COLLATE Latin1_General_100_BIN2
                    AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL))
        OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name <> N'_prisma_migrations') <> 42
        OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo')) <> 72
        OR OBJECT_ID(N'guarded.ReadOwnPasswordVerifier', N'P') IS NULL
        OR OBJECT_ID(N'guarded.CompleteOwnPasswordChange', N'P') IS NULL
        OR NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.role_permissions')
            AND is_unique = 1 AND has_filter = 1 AND is_disabled = 0)
        OR NOT EXISTS (SELECT 1 FROM sys.triggers WHERE parent_id = OBJECT_ID(N'dbo.role_menus')
            AND name = N'TR_role_menus_protected_navigation' AND is_disabled = 0)
        OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id = @staff AND code = N'STAFF' AND is_system = 1 AND active = 1)
        OR NOT EXISTS (SELECT 1 FROM dbo.permission_types WHERE id = @read AND code = N'READ' AND is_active = 1)
        OR EXISTS (
            SELECT 1 FROM OPENJSON(@manifest, '$.references.roles') e WHERE NOT EXISTS (
                SELECT 1 FROM dbo.roles r WHERE r.id = TRY_CONVERT(int, e.value)
                    AND r.code = e.[key] COLLATE Latin1_General_100_BIN2 AND r.active = 1 AND r.account_type_id = @staff))
        OR EXISTS (SELECT 1 FROM dbo.role_permissions WHERE role_id = @protected)
        OR (SELECT COUNT(*) FROM dbo.user_roles WHERE role_id = @protected AND revoked_at IS NULL) <> 2
        OR (SELECT COUNT(*) FROM dbo.role_menus WHERE role_id = @protected AND revoked_at IS NULL) <> 11
        OR (SELECT COUNT(*) FROM dbo.menus) <> 14
        OR (SELECT COUNT(*) FROM dbo.role_menus WHERE revoked_at IS NULL) <> 26
        OR EXISTS (SELECT 1 FROM dbo.menus WHERE code LIKE N'%catalog%' OR route_key LIKE N'%catalog%')
        OR EXISTS (SELECT 1 FROM (SELECT DISTINCT role_id FROM @grant) r WHERE NOT EXISTS (
            SELECT 1 FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id = rp.permission_id
            WHERE rp.role_id = r.role_id AND rp.revoked_at IS NULL AND p.code = N'staff.access' AND p.active = 1))
        THROW 51902, 'CAT-READ-DEP-01 baseline or protected navigation state changed.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.permissions p JOIN @definition d ON d.code = p.code)
        AND NOT EXISTS (SELECT 1 FROM dbo.trusted_actions a JOIN @definition d ON d.code = a.code)
        AND NOT EXISTS (SELECT 1 FROM dbo.action_endpoints e
            WHERE e.entry_key COLLATE Latin1_General_100_CI_AS_SC LIKE N'cat-read.%'
                OR (e.kind = N'REST' AND e.http_method = N'GET'
                    AND (e.route_template COLLATE Latin1_General_100_CI_AS_SC = @prefix
                        OR e.route_template COLLATE Latin1_General_100_CI_AS_SC LIKE @prefix + N'/%')))
        AND NOT EXISTS (SELECT 1 FROM dbo.authorization_audit WHERE action_code = @auditCode)
    BEGIN
        IF (SELECT COUNT(*) FROM dbo.permissions) <> 40 OR (SELECT COUNT(*) FROM dbo.trusted_actions) <> 51
            OR (SELECT COUNT(*) FROM dbo.role_permissions) <> 62 OR (SELECT COUNT(*) FROM dbo.action_endpoints) <> 9
            THROW 51903, 'CAT-READ-DEP-01 registry baseline changed before initial insert.', 1;

        INSERT dbo.permissions (permission_type_id, code, label, description, active)
        OUTPUT inserted.code, inserted.id INTO @permission
        SELECT @read, code, label, description, 1 FROM @definition;

        INSERT dbo.trusted_actions (code, permission_id, account_type_id, active, registry_version)
        OUTPUT inserted.code, inserted.id INTO @action
        SELECT code, id, @staff, 1, N'CAT-READ-DEP-01' FROM @permission;

        INSERT dbo.role_permissions (role_id, permission_id, granted_at)
        SELECT g.role_id, p.id, @now FROM @grant g JOIN @permission p ON p.code = g.code;

        INSERT dbo.action_endpoints (action_id, kind, route_template, http_method, entry_key)
        SELECT a.id, N'REST', e.route_template, N'GET', e.entry_key FROM @endpoint e
        CROSS JOIN @action a WHERE a.code = N'catalog.management.read';
        SET @outcome = N'applied';
    END
    ELSE
    BEGIN
        INSERT @permission SELECT p.code, p.id FROM dbo.permissions p JOIN @definition d ON d.code = p.code;
        INSERT @action SELECT a.code, a.id FROM dbo.trusted_actions a JOIN @definition d ON d.code = a.code;
    END;

    IF (SELECT COUNT(*) FROM @permission) <> 3 OR (SELECT COUNT(*) FROM @action) <> 3
        OR EXISTS (
            SELECT 1 FROM @definition d JOIN @permission p ON p.code = d.code
            JOIN dbo.permissions actual ON actual.id = p.id
            WHERE actual.permission_type_id <> @read OR actual.active <> 1
                OR DATALENGTH(actual.label) <> DATALENGTH(d.label)
                OR DATALENGTH(actual.description) <> DATALENGTH(d.description)
                OR actual.label COLLATE Latin1_General_100_BIN2 <> d.label COLLATE Latin1_General_100_BIN2
                OR actual.description COLLATE Latin1_General_100_BIN2 <> d.description COLLATE Latin1_General_100_BIN2)
        OR (SELECT COUNT(*) FROM dbo.trusted_actions a JOIN @permission p ON p.id = a.permission_id) <> 3
        OR EXISTS (
            SELECT 1 FROM @action a JOIN @permission p ON p.code = a.code
            JOIN dbo.trusted_actions actual ON actual.id = a.id
            WHERE actual.permission_id <> p.id OR ISNULL(actual.account_type_id, -1) <> @staff
                OR actual.active <> 1 OR actual.registry_version <> N'CAT-READ-DEP-01')
        OR (SELECT COUNT(*) FROM dbo.role_permissions rp JOIN @permission p ON p.id = rp.permission_id) <> 5
        OR EXISTS (SELECT 1 FROM @grant g JOIN @permission p ON p.code = g.code WHERE NOT EXISTS (
            SELECT 1 FROM dbo.role_permissions rp WHERE rp.role_id = g.role_id AND rp.permission_id = p.id
                AND rp.revoked_at IS NULL AND rp.revoked_by IS NULL AND rp.granted_by IS NULL))
        OR (SELECT COUNT(*) FROM dbo.action_endpoints e JOIN @action a ON a.id = e.action_id) <> 11
        OR EXISTS (SELECT 1 FROM @endpoint e WHERE NOT EXISTS (
            SELECT 1 FROM dbo.action_endpoints actual JOIN @action a ON a.id = actual.action_id
            WHERE actual.entry_key = e.entry_key AND actual.kind = N'REST' AND actual.http_method = N'GET'
                AND DATALENGTH(actual.route_template) = DATALENGTH(e.route_template)
                AND actual.route_template COLLATE Latin1_General_100_BIN2 = e.route_template AND a.code = N'catalog.management.read'))
        OR EXISTS (SELECT 1 FROM dbo.action_endpoints actual
            WHERE (actual.entry_key COLLATE Latin1_General_100_CI_AS_SC LIKE N'cat-read.%'
                OR (actual.kind = N'REST' AND actual.http_method = N'GET'
                    AND (actual.route_template COLLATE Latin1_General_100_CI_AS_SC = @prefix
                        OR actual.route_template COLLATE Latin1_General_100_CI_AS_SC LIKE @prefix + N'/%')))
                AND NOT EXISTS (SELECT 1 FROM @endpoint e WHERE e.entry_key = actual.entry_key))
        THROW 51904, 'CAT-READ-DEP-01 partial, conflicting or expanded registry set.', 1;

    DECLARE @permissionsJson nvarchar(max) = (SELECT id, code FROM @permission ORDER BY code FOR JSON PATH);
    DECLARE @actionsJson nvarchar(max) = (SELECT id, code FROM @action ORDER BY code FOR JSON PATH);
    DECLARE @grantsJson nvarchar(max) = (
        SELECT rp.id, rp.role_id AS roleId, p.code FROM dbo.role_permissions rp
        JOIN @permission p ON p.id = rp.permission_id ORDER BY p.code, rp.role_id FOR JSON PATH);
    DECLARE @endpointsJson nvarchar(max) = (
        SELECT e.id, e.entry_key AS entryKey FROM dbo.action_endpoints e
        JOIN @endpoint x ON x.entry_key = e.entry_key ORDER BY e.entry_key FOR JSON PATH);

    IF @outcome = N'applied'
        INSERT dbo.authorization_audit (action_code, outcome, occurred_at, safe_delta)
        SELECT @auditCode, N'applied', @now,
            (SELECT ORIGINAL_LOGIN() AS executionLogin, N'CAT-READ-DEP-01' AS approval,
                @manifestHash AS manifestSha256, @rehearsal AS recoveryDatabase,
                JSON_QUERY(@permissionsJson) AS permissions, JSON_QUERY(@actionsJson) AS trustedActions,
                JSON_QUERY(@grantsJson) AS rolePermissions, JSON_QUERY(@endpointsJson) AS endpoints
             FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

    DECLARE @auditId int, @audit nvarchar(max);
    IF (SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code = @auditCode) <> 1
        THROW 51905, 'CAT-READ-DEP-01 must have exactly one deployment audit event.', 1;

    SELECT @auditId = id, @audit = safe_delta FROM dbo.authorization_audit
    WHERE action_code = @auditCode AND outcome = N'applied' AND actor_id IS NULL AND target_id IS NULL;
    IF @auditId IS NULL OR ISNULL(ISJSON(@audit), 0) <> 1
        THROW 51906, 'CAT-READ-DEP-01 deployment audit is missing or invalid.', 1;
    IF ISNULL(JSON_VALUE(@audit, '$.approval'), N'') <> N'CAT-READ-DEP-01'
        OR ISNULL(JSON_VALUE(@audit, '$.manifestSha256'), N'') COLLATE Latin1_General_100_BIN2 <> @manifestHash
        OR NULLIF(JSON_VALUE(@audit, '$.executionLogin'), N'') IS NULL
        OR NULLIF(JSON_VALUE(@audit, '$.recoveryDatabase'), N'') IS NULL
        OR ISNULL(JSON_QUERY(@audit, '$.permissions'), N'') COLLATE Latin1_General_100_BIN2 <> @permissionsJson
        OR ISNULL(JSON_QUERY(@audit, '$.trustedActions'), N'') COLLATE Latin1_General_100_BIN2 <> @actionsJson
        OR ISNULL(JSON_QUERY(@audit, '$.rolePermissions'), N'') COLLATE Latin1_General_100_BIN2 <> @grantsJson
        OR ISNULL(JSON_QUERY(@audit, '$.endpoints'), N'') COLLATE Latin1_General_100_BIN2 <> @endpointsJson
        THROW 51907, 'CAT-READ-DEP-01 deployment audit differs from the resolved registry rows.', 1;

    COMMIT TRANSACTION;
    SELECT @outcome AS outcome, @auditId AS auditId, @permissionsJson AS permissions, @actionsJson AS trustedActions,
        @grantsJson AS rolePermissions, @endpointsJson AS endpoints;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
