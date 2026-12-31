-- Review only. ProductFlow_Dev execution requires separate approval for this exact file.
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
IF @@TRANCOUNT <> 0 OR COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
   OR ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'NAV_REFACTOR_primary_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
       AND (
           net_transport = N'Shared memory'
           OR (
               net_transport = N'TCP'
               AND encrypt_option = N'TRUE'
           )
       ))
   OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID() AND
      (compatibility_level <> 160 OR is_db_chaining_on = 1 OR is_trustworthy_on = 1))
   OR EXISTS (SELECT 1 FROM sys.configurations WHERE name = N'cross db ownership chaining' AND value_in_use <> 0)
    THROW 51590, 'Unapproved NAV-REFACTOR-001 isolated owner session or target.', 1;

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;

DECLARE @expected TABLE (name nvarchar(255) PRIMARY KEY, checksum nvarchar(64));
INSERT @expected VALUES
 (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
 (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
 (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a');
IF (SELECT COUNT(*) FROM dbo._prisma_migrations) <> 3 OR EXISTS (
    SELECT 1 FROM @expected e WHERE NOT EXISTS (
        SELECT 1 FROM dbo._prisma_migrations m
        WHERE m.migration_name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
          AND m.checksum COLLATE Latin1_General_100_BIN2=e.checksum COLLATE Latin1_General_100_BIN2
          AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL))
    OR NOT EXISTS (
        SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.users',N'U') AND name=N'status'
          AND system_type_id=TYPE_ID(N'nvarchar') AND max_length=48 AND is_nullable=0
          AND collation_name=N'Latin1_General_100_BIN2')
    OR COL_LENGTH(N'dbo.users',N'status_id') IS NOT NULL
    OR COL_LENGTH(N'dbo.customers',N'active') IS NOT NULL
    OR NOT EXISTS (
        SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.customers',N'U') AND name=N'status_id'
          AND system_type_id=TYPE_ID(N'int') AND is_nullable=0)
    OR NOT EXISTS (
        SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.customers',N'U')
          AND name=N'CK_customers_status_id' AND is_not_trusted=0 AND is_disabled=0)
    OR CHARINDEX(N'c.status_id = 1',
         ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.EligibleAccount',N'IF')),N''))=0
    OR CHARINDEX(N'Check the proposed grant without requiring',
         ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ChangeUserRoleAssignment',N'P')),N''))=0
    OR CHARINDEX(N'N''session.revoke''',
         ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.RotateRefresh',N'P')),N''))=0
    OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>42
    OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>73
    OR COL_LENGTH(N'dbo.users',N'email') IS NULL
    OR COL_LENGTH(N'dbo.users',N'activation_method') IS NULL
    OR DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') IS NULL
    OR OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL
    OR OBJECT_ID(N'guarded.AccountExtensionDetails',N'V') IS NULL
    OR OBJECT_ID(N'guarded.AssistedActivationMenu',N'V') IS NULL
    OR OBJECT_ID(N'guarded.NavigationMenuCandidates',N'V') IS NOT NULL
    OR COL_LENGTH(N'dbo.menus',N'account_type_id') IS NULL
    OR NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys WHERE parent_object_id=OBJECT_ID(N'dbo.menus',N'U')
          AND name=N'FK_menus_account_type_id' AND referenced_object_id=OBJECT_ID(N'dbo.account_types',N'U')
          AND is_not_trusted=0 AND is_disabled=0)
    OR NOT EXISTS (
        SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.menus',N'U')
          AND name=N'IX_menus_account_type_id' AND is_disabled=0)
    OR NOT EXISTS (
        SELECT 1 FROM dbo.menus m JOIN dbo.trusted_actions a ON a.id=m.action_id
        WHERE m.code=N'staff.accounts.activateAssisted'
          AND a.code=N'account.authorizeAssistedActivation')
    THROW 51686, 'Primary baseline or package dependency did not match.', 1;


-- Preserve the existing ACC view output and stop if a role points across the retired classification.
IF EXISTS (
    SELECT 1
    FROM dbo.menus m JOIN dbo.role_menus rm ON rm.menu_id=m.id AND rm.revoked_at IS NULL
    JOIN dbo.roles r ON r.id=rm.role_id
    WHERE r.account_type_id<>m.account_type_id
) THROW 51687, 'An existing role-menu assignment disagrees with the retiring menu classification.', 1;
SELECT user_id INTO #acc_menu_before FROM guarded.AssistedActivationMenu;
GO

ALTER VIEW guarded.AssistedActivationMenu
AS
    SELECT DISTINCT u.id AS user_id
    FROM dbo.menus m JOIN dbo.menu_types mt ON mt.id=m.menu_type_id
    JOIN dbo.trusted_actions a ON a.id=m.action_id
    JOIN dbo.role_menus rm ON rm.menu_id=m.id AND rm.revoked_at IS NULL
    JOIN dbo.roles r ON r.id=rm.role_id AND r.account_type_id=a.account_type_id AND r.active=1
    JOIN dbo.account_types t ON t.id=r.account_type_id
    JOIN dbo.user_roles ur ON ur.role_id=r.id AND ur.revoked_at IS NULL
    JOIN dbo.users u ON u.id=ur.user_id AND u.account_type_id=r.account_type_id
    WHERE m.code=N'staff.accounts.activateAssisted' AND m.active=1 AND m.area=N'staff'
      AND m.parent_id IS NULL AND m.route_key IS NULL AND mt.code=N'ACTION' AND mt.is_active=1
      AND t.code=N'STAFF' AND t.active=1 AND t.is_system=1 AND u.status=N'ACTIVE'
      AND a.code=N'account.authorizeAssistedActivation' AND a.active=1
      AND (r.code<>N'SuperAdminNavigation' OR u.is_super_admin=1);
GO

IF EXISTS (SELECT user_id FROM #acc_menu_before EXCEPT SELECT user_id FROM guarded.AssistedActivationMenu)
    OR EXISTS (SELECT user_id FROM guarded.AssistedActivationMenu EXCEPT SELECT user_id FROM #acc_menu_before)
    THROW 51688, 'The ACC assisted action projection changed.', 1;
DROP TABLE #acc_menu_before;
ALTER TABLE dbo.menus DROP CONSTRAINT FK_menus_account_type_id;
DROP INDEX IX_menus_account_type_id ON dbo.menus;
ALTER TABLE dbo.menus DROP COLUMN account_type_id;
GO

CREATE VIEW guarded.NavigationMenuCandidates
AS
    SELECT m.id,m.code,m.area,mt.code AS kind,m.parent_id,a.code AS action,m.route_key,
        m.sort_order,r.id AS role_id,r.account_type_id AS role_type_id,r.code AS role_code
    FROM dbo.menus m JOIN dbo.menu_types mt ON mt.id=m.menu_type_id AND mt.is_active=1
    LEFT JOIN dbo.trusted_actions a ON a.id=m.action_id AND a.active=1
    LEFT JOIN dbo.role_menus rm ON rm.menu_id=m.id AND rm.revoked_at IS NULL AND mt.code=N'MENU'
    LEFT JOIN dbo.roles r ON r.id=rm.role_id AND r.active=1 AND r.account_type_id=a.account_type_id
    JOIN dbo.account_types t ON t.code=CASE m.area WHEN N'staff' THEN N'STAFF' WHEN N'customer' THEN N'CUSTOMER' END
      AND t.active=1 AND t.is_system=1
    WHERE m.active=1 AND (
        (mt.code=N'GROUP' AND m.route_key IS NULL AND m.action_id IS NULL)
        OR (mt.code=N'MENU' AND m.route_key IS NOT NULL AND r.account_type_id=t.id)
    );
GO

IF COL_LENGTH(N'dbo.menus',N'account_type_id') IS NOT NULL
    OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>42
    OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>72
    THROW 51689, 'Unexpected NAV-REFACTOR-001 physical result.', 1;
GRANT SELECT ON OBJECT::guarded.NavigationMenuCandidates TO [ProductFlow_Runtime];
IF @@TRANCOUNT<>1 OR XACT_STATE()<>1
    THROW 51690, 'Invalid NAV deployment transaction.', 1;
COMMIT TRANSACTION;
GO
