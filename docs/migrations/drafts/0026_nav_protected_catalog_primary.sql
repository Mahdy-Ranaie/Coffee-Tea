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
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'NAV_PROTECTED_primary_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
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
    THROW 51700, 'Unapproved NAV protection and catalog primary owner session or target.', 1;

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
    OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>72
    OR COL_LENGTH(N'dbo.users',N'email') IS NULL
    OR COL_LENGTH(N'dbo.users',N'activation_method') IS NULL
    OR DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') IS NULL
    OR OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL
    OR OBJECT_ID(N'guarded.AccountExtensionDetails',N'V') IS NULL
    OR OBJECT_ID(N'guarded.AssistedActivationMenu',N'V') IS NULL
    OR OBJECT_ID(N'guarded.NavigationMenuCandidates',N'V') IS NULL
    OR COL_LENGTH(N'dbo.menus',N'account_type_id') IS NOT NULL
    OR ISNULL(COL_LENGTH(N'dbo.users',N'email'),0)<>508
    OR ISNULL(COL_LENGTH(N'dbo.users',N'activation_method'),0)<>16
    OR ISNULL(COLUMNPROPERTY(OBJECT_ID(N'dbo.users'),N'email','AllowsNull'),0)<>1
    OR ISNULL(COLUMNPROPERTY(OBJECT_ID(N'dbo.users'),N'activation_method','AllowsNull'),0)<>1
    OR NOT EXISTS (
        SELECT 1 FROM sys.check_constraints WHERE name=N'CK_users_activation_method'
          AND parent_object_id=OBJECT_ID(N'dbo.users',N'U') AND is_not_trusted=0 AND is_disabled=0)
    OR NOT EXISTS (
        SELECT 1 FROM sys.check_constraints WHERE name=N'CK_guarded_receipt_procedure'
          AND parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts',N'U')
          AND is_not_trusted=0 AND is_disabled=0 AND definition LIKE N'%26%')
    OR DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') IS NULL
    OR EXISTS (SELECT 1 FROM dbo.roles
        WHERE code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation'
           OR normalized_name=N'super admin navigation')
    OR CHARINDEX(N'@email nvarchar(254)',
         ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ProvisionStaff',N'P')),N''))=0
    THROW 51701, 'NAV protection and catalog require the verified 0024 and 0025 primary state.', 1;
GO

ALTER FUNCTION guarded.EligibleAccount(@user_id int, @now datetime2(7))
RETURNS TABLE
AS RETURN (
    SELECT u.id, u.account_type_id, t.code AS type_code, u.is_super_admin, u.customer_id
    FROM dbo.users u JOIN dbo.account_types t ON t.id = u.account_type_id
    WHERE u.id = @user_id AND u.status = N'ACTIVE' AND t.active = 1 AND t.is_system = 1
      AND t.code IN (N'STAFF', N'CUSTOMER') AND (t.code = N'STAFF' OR u.is_super_admin = 0)
      AND (SELECT COUNT(*) FROM dbo.account_types) = 2
      AND NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE is_system = 0 OR code NOT IN (N'STAFF', N'CUSTOMER'))
      AND (t.code = N'CUSTOMER' OR u.customer_id IS NULL)
      AND (t.code <> N'CUSTOMER' OR EXISTS (
          SELECT 1 FROM dbo.customers c WHERE c.id = u.customer_id AND c.status_id = 1))
      AND EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND ur.revoked_at IS NULL AND r.active = 1
            AND r.account_type_id = u.account_type_id
            AND r.code COLLATE Latin1_General_100_CI_AS_SC<>N'SuperAdminNavigation')
      AND NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND ur.revoked_at IS NULL
            AND (r.account_type_id <> u.account_type_id
                OR (r.code IN (N'Admin', N'Seller', N'Accountant') AND t.code <> N'STAFF')
                OR (r.code = N'Customer' AND t.code <> N'CUSTOMER')))
);
GO

ALTER FUNCTION guarded.EffectiveGrants(@user_id int)
RETURNS TABLE
AS RETURN (
    SELECT DISTINCT p.id, p.code
    FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL
    JOIN dbo.roles r ON r.id = ur.role_id AND r.active = 1 AND r.account_type_id = u.account_type_id
    JOIN dbo.role_permissions rp ON rp.role_id = r.id AND rp.revoked_at IS NULL
    JOIN dbo.permissions p ON p.id = rp.permission_id AND p.active = 1
    WHERE u.id = @user_id AND r.code COLLATE Latin1_General_100_CI_AS_SC<>N'SuperAdminNavigation'
);
GO

ALTER PROCEDURE guarded.CreateRole
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @code nvarchar(60), @account_type int, @label nvarchar(100), @normalized nvarchar(300), @description nvarchar(400)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 18, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'role.create', N'roles.create', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF TRIM(@code) COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation'
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    DECLARE @role int;
    IF @label IS NULL OR LEN(TRIM(@label)) NOT BETWEEN 1 AND 100 OR @description IS NULL OR NULLIF(@normalized,N'') IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE normalized_name=@normalized AND (@role IS NULL OR id<>@role)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF @code IS NULL OR LEN(@code) NOT BETWEEN 1 AND 60
        OR @code COLLATE Latin1_General_100_BIN2 LIKE N'%[^A-Za-z0-9._-]%'
        OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id=@account_type AND active=1 AND is_system=1 AND code IN (N'STAFF',N'CUSTOMER'))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE code COLLATE Latin1_General_100_CI_AS_SC=@code) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    INSERT dbo.roles (code,label,normalized_name,description,account_type_id) VALUES (@code,TRIM(@label),@normalized,@description,@account_type);
    SET @role=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, NULL,N'role.create', N'applied', @now);
    EXEC guarded.WriteReceipt 18, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@role;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@role AS resource_id;
END;
GO

ALTER PROCEDURE guarded.EditRoleMetadata
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @role int, @expected_active bit, @expected_label nvarchar(100), @expected_normalized nvarchar(300),
    @expected_description nvarchar(400), @label nvarchar(100), @normalized nvarchar(300), @description nvarchar(400)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 19, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'role.update', N'roles.update', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;


    IF EXISTS (SELECT 1 FROM dbo.roles WHERE id=@role AND code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation')
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.roles WITH (UPDLOCK,HOLDLOCK) WHERE id=@role) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF guarded.WithinRoleCeiling(@actor,@role,0)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles WHERE role_id=@role AND revoked_at IS NULL AND guarded.CanAffectAccount(@actor,user_id)=0)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF @label IS NULL OR LEN(TRIM(@label)) NOT BETWEEN 1 AND 100 OR @description IS NULL OR NULLIF(@normalized,N'') IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE normalized_name=@normalized AND (@role IS NULL OR id<>@role)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE id=@role AND active=@expected_active
        AND label COLLATE Latin1_General_100_BIN2=@expected_label AND DATALENGTH(label)=DATALENGTH(@expected_label)
        AND normalized_name=@expected_normalized AND DATALENGTH(normalized_name)=DATALENGTH(@expected_normalized)
        AND description COLLATE Latin1_General_100_BIN2=@expected_description AND DATALENGTH(description)=DATALENGTH(@expected_description))
    BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    UPDATE dbo.roles SET label=TRIM(@label),normalized_name=@normalized,description=@description WHERE id=@role;
    INSERT dbo.authorization_audit (actor_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,N'role.update',N'applied',@now,
        (SELECT @role AS resourceId, @expected_active AS [before.active], @expected_active AS [after.active]
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 19, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@role;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@role AS resource_id;
END;
GO

ALTER PROCEDURE guarded.DeactivateRole
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @role int, @expected_active bit
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 20, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'role.deactivate', N'roles.deactivate', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;


    IF EXISTS (SELECT 1 FROM dbo.roles WHERE id=@role AND code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation')
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.roles WITH (UPDLOCK,HOLDLOCK) WHERE id=@role) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF guarded.WithinRoleCeiling(@actor,@role,0)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles WHERE role_id=@role AND revoked_at IS NULL AND guarded.CanAffectAccount(@actor,user_id)=0)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF @expected_active IS NULL OR @expected_active<>1 OR NOT EXISTS (
        SELECT 1 FROM dbo.roles WHERE id=@role AND active=1 AND code<>N'Customer') BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.id AND ur.role_id=@role AND ur.revoked_at IS NULL
        WHERE u.is_super_admin=1 AND EXISTS (SELECT 1 FROM guarded.EligibleAccount(u.id,@now))
        AND NOT EXISTS (SELECT 1 FROM dbo.users other CROSS APPLY guarded.EligibleAccount(other.id,@now) a
            JOIN dbo.user_roles alt ON alt.user_id=other.id AND alt.revoked_at IS NULL
            JOIN dbo.roles r ON r.id=alt.role_id AND r.active=1 AND r.account_type_id=a.account_type_id
            WHERE a.is_super_admin=1 AND r.id<>@role AND r.code COLLATE Latin1_General_100_CI_AS_SC<>N'SuperAdminNavigation')) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    UPDATE dbo.roles SET active=0 WHERE id=@role;
    INSERT dbo.authorization_audit (actor_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,N'role.deactivate',N'applied',@now,
        (SELECT @role AS resourceId, CAST(1 AS bit) AS [before.active], CAST(0 AS bit) AS [after.active]
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 20, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@role;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@role AS resource_id;
END;
GO

ALTER PROCEDURE guarded.ChangeUserRoleAssignment
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @role int, @grant bit, @expected_assignment int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 21, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF @grant IS NULL OR (@grant=1 AND @expected_assignment IS NOT NULL) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @action nvarchar(100)=CASE WHEN @grant=1 THEN N'assignment.userRoleGrant' ELSE N'assignment.userRoleRevoke' END;
    IF guarded.StaffAction(@actor,@action,N'roles.assign',@now)=0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE id=@target)
        OR NOT EXISTS (SELECT 1 FROM dbo.roles WITH (UPDLOCK,HOLDLOCK) WHERE id=@role) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE id=@role AND code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation')
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.CanAffectAccount(@actor,@target)=0 OR guarded.WithinRoleCeiling(@actor,@role,@grant)=0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    -- Check the proposed grant without requiring the recipient to hold an existing role.
    IF @grant=1 AND NOT EXISTS (
        SELECT 1 FROM dbo.users u JOIN dbo.account_types t ON t.id=u.account_type_id
        JOIN dbo.roles r ON r.id=@role AND r.account_type_id=t.id AND r.active=1
        WHERE u.id=@target AND u.status=N'ACTIVE' AND t.active=1 AND t.is_system=1
          AND t.code IN (N'STAFF',N'CUSTOMER') AND (t.code=N'STAFF' OR u.is_super_admin=0)
          AND (SELECT COUNT(*) FROM dbo.account_types)=2
          AND NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE is_system=0 OR code NOT IN (N'STAFF',N'CUSTOMER'))
          AND (t.code=N'CUSTOMER' OR u.customer_id IS NULL)
          AND (t.code<>N'CUSTOMER' OR EXISTS (
              SELECT 1 FROM dbo.customers c WHERE c.id=u.customer_id AND c.status_id=1))
          AND (r.code NOT IN (N'Admin',N'Seller',N'Accountant') OR t.code=N'STAFF')
          AND (r.code<>N'Customer' OR t.code=N'CUSTOMER')
          AND NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles existing ON existing.id=ur.role_id
              WHERE ur.user_id=u.id AND ur.revoked_at IS NULL
                AND (existing.account_type_id<>u.account_type_id
                    OR (existing.code IN (N'Admin',N'Seller',N'Accountant') AND t.code<>N'STAFF')
                    OR (existing.code=N'Customer' AND t.code<>N'CUSTOMER'))))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @id int;
    SELECT @id=id FROM dbo.user_roles WITH (UPDLOCK,HOLDLOCK) WHERE user_id=@target AND role_id=@role AND revoked_at IS NULL;
    IF (@grant=1 AND @id IS NOT NULL) OR (@grant=0 AND (@id IS NULL OR @expected_assignment IS NULL OR @id<>@expected_assignment))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF @grant=1
    BEGIN
        INSERT dbo.user_roles(user_id,role_id,granted_by,granted_at) VALUES (@target,@role,@actor,@now);
        SET @id=CONVERT(int,SCOPE_IDENTITY());
    END
    ELSE
    BEGIN
        IF EXISTS (SELECT 1 FROM guarded.EligibleAccount(@target,@now) WHERE is_super_admin=1)
            AND NOT EXISTS (SELECT 1 FROM dbo.users u CROSS APPLY guarded.EligibleAccount(u.id,@now) a
                JOIN dbo.user_roles ur ON ur.user_id=u.id AND ur.revoked_at IS NULL
                JOIN dbo.roles r ON r.id=ur.role_id AND r.active=1 AND r.account_type_id=a.account_type_id
                WHERE a.is_super_admin=1 AND ur.id<>@id AND r.code COLLATE Latin1_General_100_CI_AS_SC<>N'SuperAdminNavigation') BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
        UPDATE dbo.user_roles SET revoked_at=@now,revoked_by=@actor WHERE id=@id;
    END;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,@target,@action,N'applied',@now,
        (SELECT @id AS resourceId, @role AS roleId, @grant AS [after.active] FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 21, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@id;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@id AS resource_id;
END;
GO

ALTER PROCEDURE guarded.ChangeRolePermissionAssignment
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @role int, @permission int, @grant bit, @expected_assignment int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 22, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF @grant IS NULL OR (@grant=1 AND @expected_assignment IS NOT NULL) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @action nvarchar(100)=CASE WHEN @grant=1 THEN N'assignment.rolePermissionGrant' ELSE N'assignment.rolePermissionRevoke' END;
    IF guarded.StaffAction(@actor,@action,N'permissions.assign',@now)=0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF EXISTS (SELECT 1 FROM dbo.roles WHERE id=@role AND code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation')
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.roles WITH (UPDLOCK,HOLDLOCK) WHERE id=@role) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF guarded.WithinRoleCeiling(@actor,@role,0)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles WHERE role_id=@role AND revoked_at IS NULL AND guarded.CanAffectAccount(@actor,user_id)=0)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    DECLARE @code nvarchar(100),@permission_active bit,@id int;
    SELECT @code=code,@permission_active=active FROM dbo.permissions WHERE id=@permission;
    IF @code IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF @code=N'accounts.superAdmin.manage' OR (NOT EXISTS (SELECT 1 FROM dbo.users WHERE id=@actor AND is_super_admin=1)
        AND ((@grant=1 AND @code IN (N'roles.assign',N'permissions.assign'))
          OR NOT EXISTS (SELECT 1 FROM guarded.EffectiveGrants(@actor) WHERE id=@permission))) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF @grant=1 AND (@permission_active=0 OR NOT EXISTS (
        SELECT 1 FROM dbo.roles r JOIN dbo.account_types t ON t.id=r.account_type_id
        WHERE r.id=@role AND r.active=1 AND t.active=1 AND t.is_system=1 AND t.code IN (N'STAFF',N'CUSTOMER')
            AND (NOT EXISTS (SELECT 1 FROM dbo.trusted_actions WHERE permission_id=@permission)
                OR EXISTS (SELECT 1 FROM dbo.trusted_actions WHERE permission_id=@permission AND account_type_id=t.id)))) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    SELECT @id=id FROM dbo.role_permissions WITH (UPDLOCK,HOLDLOCK) WHERE role_id=@role AND permission_id=@permission AND revoked_at IS NULL;
    IF (@grant=1 AND @id IS NOT NULL) OR (@grant=0 AND (@id IS NULL OR @expected_assignment IS NULL OR @id<>@expected_assignment))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF @grant=1
    BEGIN
        INSERT dbo.role_permissions(role_id,permission_id,granted_by,granted_at) VALUES (@role,@permission,@actor,@now);
        SET @id=CONVERT(int,SCOPE_IDENTITY());
    END
    ELSE UPDATE dbo.role_permissions SET revoked_at=@now,revoked_by=@actor WHERE id=@id;
    INSERT dbo.authorization_audit (actor_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,@action,N'applied',@now,
        (SELECT @id AS resourceId, @role AS roleId, @permission AS permissionId, @grant AS [after.active]
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 22, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@id;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@id AS resource_id;
END;
GO

ALTER PROCEDURE guarded.ProvisionStaff
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @name nvarchar(100), @mobile nvarchar(16), @role_ids nvarchar(max), @email nvarchar(254) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 1, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.provisionStaff', N'accounts.provisionStaff', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF guarded.ValidMobile(@mobile)=0 OR @name IS NULL OR LEN(TRIM(@name)) NOT BETWEEN 1 AND 100 OR ISNULL(ISJSON(@role_ids,ARRAY),0)<>1 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile)=13 AND @mobile LIKE N'+989%' THEN N'0'+SUBSTRING(@mobile,4,10) END;
    IF EXISTS (SELECT 1 FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE mobile IN (@mobile,@national)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @roles TABLE(id int NULL, kind int NOT NULL);
    INSERT @roles SELECT TRY_CONVERT(int,value),type FROM OPENJSON(@role_ids);
    IF (SELECT COUNT(*) FROM @roles) NOT BETWEEN 1 AND 20
        OR EXISTS (SELECT 1 FROM @roles WHERE id IS NULL OR id<=0 OR kind<>2)
        OR EXISTS (SELECT id FROM @roles GROUP BY id HAVING COUNT(*)>1) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @type int = (SELECT id FROM dbo.account_types WHERE code=N'STAFF' AND is_system=1 AND active=1), @user int;
    IF @type IS NULL OR EXISTS (SELECT 1 FROM @roles x LEFT JOIN dbo.roles r ON r.id=x.id AND r.active=1 AND r.account_type_id=@type WHERE r.id IS NULL)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM @roles selected JOIN dbo.roles r ON r.id=selected.id
        WHERE r.code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation')
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM @roles WHERE guarded.WithinRoleCeiling(@actor,id,1)=0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    INSERT dbo.users (account_type_id,name,mobile,email,status) VALUES (@type,TRIM(@name),@mobile,@email,N'PENDING_ACTIVATION');
    SET @user=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.user_roles (user_id,role_id,granted_by,granted_at) SELECT @user,id,@actor,@now FROM @roles;
    INSERT dbo.account_invitations (user_id,revision,issued_by,issued_at,expires_at,state,reserved_customer)
        VALUES (@user,1,@actor,@now,DATEADD(hour,24,@now),N'CURRENT',0);
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @user,N'account.provisionStaff', N'applied', @now);
    EXEC guarded.WriteReceipt 1, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@user,0;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@user AS resource_id,CONVERT(bigint,0) AS resource_version,1 AS invitation_revision;
END;
GO

-- Exact stable-code payload and target-specific supplements authorized under NAV-DEP-01?04.
DECLARE @catalog nvarchar(max)=N'{
  "menus": [
    {
      "code": "staff.dashboard",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "staff.dashboard",
      "labelKey": "dashboard",
      "routeKey": "staff.dashboard",
      "sortOrder": 10
    },
    {
      "code": "staff.orders.own",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "order.list",
      "labelKey": "myOrders",
      "routeKey": "staff.orders.own",
      "sortOrder": 20
    },
    {
      "code": "staff.orders.manage",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "order.manageList",
      "labelKey": "adminOrders",
      "routeKey": "staff.orders.manage",
      "sortOrder": 30
    },
    {
      "code": "staff.settings",
      "area": "staff",
      "menuTypeCode": "GROUP",
      "parentCode": null,
      "actionCode": null,
      "labelKey": "settings",
      "routeKey": null,
      "sortOrder": 40
    },
    {
      "code": "staff.settings.roles",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": "staff.settings",
      "actionCode": "role.list",
      "labelKey": "roles",
      "routeKey": "staff.settings.roles",
      "sortOrder": 50
    },
    {
      "code": "staff.settings.permissions",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": "staff.settings",
      "actionCode": "permission.list",
      "labelKey": "permissions",
      "routeKey": "staff.settings.permissions",
      "sortOrder": 60
    },
    {
      "code": "staff.settings.assignments",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": "staff.settings",
      "actionCode": "assignment.list",
      "labelKey": "assignments",
      "routeKey": "staff.settings.assignments",
      "sortOrder": 70
    },
    {
      "code": "staff.settings.actions",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": "staff.settings",
      "actionCode": "action.list",
      "labelKey": "actions",
      "routeKey": "staff.settings.actions",
      "sortOrder": 80
    },
    {
      "code": "staff.settings.audit",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": "staff.settings",
      "actionCode": "audit.list",
      "labelKey": "audit",
      "routeKey": "staff.settings.audit",
      "sortOrder": 90
    },
    {
      "code": "staff.accounts",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "account.list",
      "labelKey": "manageAccounts",
      "routeKey": "staff.accounts",
      "sortOrder": 100
    },
    {
      "code": "staff.accounts.activateAssisted",
      "area": "staff",
      "menuTypeCode": "ACTION",
      "parentCode": null,
      "actionCode": "account.authorizeAssistedActivation",
      "labelKey": "assisted",
      "routeKey": null,
      "sortOrder": 10
    },
    {
      "code": "staff.profile",
      "area": "staff",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "staff.enter",
      "labelKey": "myProfile",
      "routeKey": "staff.profile",
      "sortOrder": 120
    },
    {
      "code": "customer.dashboard",
      "area": "customer",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "customer.dashboard",
      "labelKey": "customerDashboard",
      "routeKey": "customer.dashboard",
      "sortOrder": 130
    },
    {
      "code": "customer.profile",
      "area": "customer",
      "menuTypeCode": "MENU",
      "parentCode": null,
      "actionCode": "customer.dashboard",
      "labelKey": "myProfile",
      "routeKey": "customer.profile",
      "sortOrder": 140
    }
  ],
  "roleMenus": [
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.dashboard"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.dashboard"
    },
    {
      "roleCode": "Seller",
      "menuCode": "staff.dashboard"
    },
    {
      "roleCode": "Accountant",
      "menuCode": "staff.dashboard"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.orders.own"
    },
    {
      "roleCode": "Seller",
      "menuCode": "staff.orders.own"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.orders.manage"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.orders.manage"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.settings.roles"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.settings.permissions"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.settings.assignments"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.settings.actions"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.settings.audit"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.accounts"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.accounts.activateAssisted"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.accounts.activateAssisted"
    },
    {
      "roleCode": "SuperAdminNavigation",
      "menuCode": "staff.profile"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.profile"
    },
    {
      "roleCode": "Seller",
      "menuCode": "staff.profile"
    },
    {
      "roleCode": "Accountant",
      "menuCode": "staff.profile"
    },
    {
      "roleCode": "Customer",
      "menuCode": "customer.dashboard"
    },
    {
      "roleCode": "Customer",
      "menuCode": "customer.profile"
    }
  ],
  "endpoints": [
    {
      "entryKey": "acc-ext.assisted.post",
      "routeTemplate": "/api/v1/staff/accounts/account.authorizeAssistedActivation",
      "method": "POST",
      "action": "account.authorizeAssistedActivation"
    },
    {
      "entryKey": "acc-ext.restore.post",
      "routeTemplate": "/api/v1/staff/accounts/account.restorePendingActivation",
      "method": "POST",
      "action": "account.restorePendingActivation"
    },
    {
      "entryKey": "orders.accept.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "accept",
      "action": "order.accept"
    },
    {
      "entryKey": "orders.submit.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "submit",
      "action": "order.submit"
    },
    {
      "entryKey": "orders.confirm.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "confirm",
      "action": "order.confirm"
    },
    {
      "entryKey": "orders.process.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "process",
      "action": "order.process"
    },
    {
      "entryKey": "orders.ready.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "ready",
      "action": "order.ready"
    },
    {
      "entryKey": "orders.complete.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "complete",
      "action": "order.complete"
    },
    {
      "entryKey": "orders.cancel.post",
      "routeTemplate": "/api/v1/staff/orders/[id]",
      "method": "POST",
      "operation": "cancel",
      "action": "order.cancel"
    }
  ],
  "supplementalRoleMenus": [
    {
      "roleCode": "Admin",
      "menuCode": "staff.orders.own"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.settings.assignments"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.settings.actions"
    },
    {
      "roleCode": "Admin",
      "menuCode": "staff.settings.audit"
    }
  ],
  "protectedUserIds": [
    1,
    1001
  ]
}';

DECLARE @staff int=101, @customer int=102, @admin int=201, @now datetime2(7)=SYSUTCDATETIME();
DECLARE @assisted nvarchar(100)=N'staff.accounts.activateAssisted';
DECLARE @menus TABLE (
    code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    area nvarchar(20) COLLATE Latin1_General_100_BIN2,
    kind nvarchar(16) COLLATE Latin1_General_100_BIN2,
    parent_code nvarchar(100) COLLATE Latin1_General_100_BIN2 NULL,
    action_code nvarchar(100) COLLATE Latin1_General_100_BIN2 NULL,
    label_key nvarchar(100) COLLATE Latin1_General_100_BIN2,
    route_key nvarchar(100) COLLATE Latin1_General_100_BIN2 NULL, sort_order int,
    type_id int NULL, action_id int NULL
);
INSERT @menus (code,area,kind,parent_code,action_code,label_key,route_key,sort_order)
SELECT code,area,kind,parent_code,action_code,label_key,route_key,sort_order
FROM OPENJSON(@catalog,N'$.menus') WITH (
    code nvarchar(100), area nvarchar(20), kind nvarchar(16) N'$.menuTypeCode',
    parent_code nvarchar(100) N'$.parentCode', action_code nvarchar(100) N'$.actionCode',
    label_key nvarchar(100) N'$.labelKey', route_key nvarchar(100) N'$.routeKey',
    sort_order int N'$.sortOrder'
);
DECLARE @links TABLE (
    role_code nvarchar(60) COLLATE Latin1_General_100_BIN2,
    menu_code nvarchar(100) COLLATE Latin1_General_100_BIN2,
    PRIMARY KEY (role_code,menu_code)
);
INSERT @links
SELECT role_code,menu_code FROM OPENJSON(@catalog,N'$.roleMenus')
    WITH (role_code nvarchar(60) N'$.roleCode',menu_code nvarchar(100) N'$.menuCode')
UNION ALL
SELECT role_code,menu_code FROM OPENJSON(@catalog,N'$.supplementalRoleMenus')
    WITH (role_code nvarchar(60) N'$.roleCode',menu_code nvarchar(100) N'$.menuCode');
DECLARE @endpoints TABLE (
    entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    route_template nvarchar(300) COLLATE Latin1_General_100_BIN2,
    http_method nvarchar(8) COLLATE Latin1_General_100_BIN2,
    action_code nvarchar(100) COLLATE Latin1_General_100_BIN2, action_id int NULL
);
INSERT @endpoints (entry_key,route_template,http_method,action_code)
SELECT entry_key,route_template,http_method,action_code
FROM OPENJSON(@catalog,N'$.endpoints') WITH (
    entry_key nvarchar(150) N'$.entryKey', route_template nvarchar(300) N'$.routeTemplate',
    http_method nvarchar(8) N'$.method', action_code nvarchar(100) N'$.action'
);
DECLARE @staff_members TABLE (user_id int PRIMARY KEY);
INSERT @staff_members SELECT CONVERT(int,[value]) FROM OPENJSON(@catalog,N'$.protectedUserIds');

IF (SELECT COUNT(*) FROM @menus)<>14 OR (SELECT COUNT(*) FROM @links)<>26
    OR (SELECT COUNT(*) FROM @endpoints)<>9 OR (SELECT COUNT(*) FROM @staff_members)<>2
    OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id=@staff AND code=N'STAFF' AND is_system=1 AND active=1)
    OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id=@customer AND code=N'CUSTOMER' AND is_system=1 AND active=1)
    OR EXISTS (
        SELECT id,code COLLATE Latin1_General_100_BIN2,account_type_id FROM (VALUES
            (201,N'Admin',101),(202,N'Seller',101),(203,N'Customer',102),(204,N'Accountant',101)
        ) expected(id,code,account_type_id)
        EXCEPT SELECT id,code,account_type_id FROM dbo.roles WHERE active=1)
    OR EXISTS (
        SELECT m.user_id FROM @staff_members m
        EXCEPT SELECT u.id FROM dbo.users u CROSS APPLY guarded.EligibleAccount(u.id,@now) e
        WHERE e.is_super_admin=1 AND e.account_type_id=@staff)
    OR EXISTS (
        SELECT u.id FROM dbo.users u CROSS APPLY guarded.EligibleAccount(u.id,@now) e
        WHERE e.is_super_admin=1 AND e.account_type_id=@staff
        EXCEPT SELECT m.user_id FROM @staff_members m)
    THROW 51702, 'NAV catalog payload, role IDs or protected memberships differ from approval.', 1;

UPDATE m SET type_id=t.id,action_id=a.id
FROM @menus m JOIN dbo.menu_types t ON t.code=m.kind AND t.is_active=1
LEFT JOIN dbo.trusted_actions a ON a.code=m.action_code AND a.active=1
    AND a.account_type_id=CASE m.area WHEN N'staff' THEN @staff WHEN N'customer' THEN @customer END
    AND EXISTS (SELECT 1 FROM dbo.permissions p WHERE p.id=a.permission_id AND p.active=1);
UPDATE e SET action_id=a.id
FROM @endpoints e JOIN dbo.trusted_actions a ON a.code=e.action_code AND a.active=1
    AND a.account_type_id=@staff
    AND EXISTS (SELECT 1 FROM dbo.permissions p WHERE p.id=a.permission_id AND p.active=1);

IF EXISTS (SELECT 1 FROM @menus WHERE type_id IS NULL OR (action_code IS NOT NULL AND action_id IS NULL))
    OR EXISTS (SELECT 1 FROM @endpoints WHERE action_id IS NULL)
    OR EXISTS (
        SELECT type_id,kind FROM @menus EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM (VALUES
            (1,N'GROUP'),(2,N'MENU'),(3,N'ACTION')
        ) expected(id,code))
    OR EXISTS (
        SELECT entry_key,action_id FROM @endpoints WHERE entry_key LIKE N'orders.%.post'
        EXCEPT SELECT entry_key COLLATE Latin1_General_100_BIN2,action_id FROM (VALUES
            (N'orders.accept.post',23),(N'orders.submit.post',39),(N'orders.confirm.post',26),
            (N'orders.process.post',36),(N'orders.ready.post',38),(N'orders.complete.post',25),
            (N'orders.cancel.post',24)
        ) expected(entry_key,action_id))
    OR EXISTS (
        SELECT action_code,action_id FROM @menus WHERE action_code IS NOT NULL AND code<>@assisted
        EXCEPT SELECT action_code COLLATE Latin1_General_100_BIN2,action_id FROM (VALUES
            (N'staff.dashboard',48),(N'order.list',34),(N'order.manageList',35),(N'role.list',46),
            (N'permission.list',42),(N'assignment.list',13),(N'action.list',11),(N'audit.list',19),
            (N'account.list',3),(N'staff.enter',49),(N'customer.dashboard',22)
        ) expected(action_code,action_id))
    OR EXISTS (
        SELECT 1 FROM @links l JOIN dbo.roles r ON r.code=l.role_code
        JOIN @menus m ON m.code=l.menu_code JOIN dbo.trusted_actions a ON a.id=m.action_id
        WHERE m.code<>@assisted AND NOT EXISTS (
            SELECT 1 FROM dbo.role_permissions p
            WHERE p.role_id=r.id AND p.permission_id=a.permission_id AND p.revoked_at IS NULL))
    THROW 51703, 'An approved navigation type, scoped action or endpoint binding is missing or changed.', 1;

DECLARE @assisted_id int, @assisted_permission int;
SELECT @assisted_id=m.id, @assisted_permission=a.permission_id
FROM dbo.menus m JOIN @menus e ON e.code=m.code
JOIN dbo.trusted_actions a ON a.id=e.action_id
JOIN dbo.permissions p ON p.id=a.permission_id AND p.code=N'accounts.activateAssisted' AND p.active=1
WHERE m.code=@assisted AND m.area=e.area AND m.menu_type_id=e.type_id
  AND m.parent_id IS NULL AND m.route_key IS NULL AND m.icon IS NULL AND m.active=1
  AND m.label_key=e.label_key AND m.sort_order=e.sort_order AND m.action_id=e.action_id;

IF @assisted_id IS NULL
    OR (SELECT COUNT(*) FROM dbo.menus)<>1
    OR (SELECT COUNT(*) FROM dbo.role_menus)<>1
    OR NOT EXISTS (
        SELECT 1 FROM dbo.role_menus WHERE role_id=@admin AND menu_id=@assisted_id AND revoked_at IS NULL)
    OR NOT EXISTS (
        SELECT 1 FROM dbo.role_permissions WHERE role_id=@admin AND permission_id=@assisted_permission
          AND revoked_at IS NULL)
    OR NOT EXISTS (
        SELECT 1 FROM dbo.trusted_actions WHERE code=N'account.restorePendingActivation' AND permission_id=38)
    OR EXISTS (
        SELECT entry_key,route_template,http_method,action_id FROM @endpoints WHERE entry_key LIKE N'acc-ext.%'
        EXCEPT SELECT entry_key,route_template COLLATE Latin1_General_100_BIN2,http_method,action_id
        FROM dbo.action_endpoints WHERE kind=N'REST')
    OR EXISTS (
        SELECT 1 FROM dbo.action_endpoints
        WHERE (entry_key COLLATE Latin1_General_100_CI_AS_SC LIKE N'orders.%.post')
           OR (kind=N'REST' AND http_method=N'POST' AND route_template LIKE N'/api/v1/staff/orders/%'
               AND route_template NOT LIKE N'/api/v1/staff/orders/%/%'
               AND (CHARINDEX(N'[',route_template)>0 OR CHARINDEX(N'{',route_template)>0)))
    THROW 51704, 'The ACC catalog or a canonical navigation endpoint differs from the reviewed starting state.', 1;

INSERT dbo.roles (code,label,normalized_name,description,account_type_id,active)
VALUES (N'SuperAdminNavigation',N'super admin navigation',N'super admin navigation',
        N'presentation links for protected super admin accounts',@staff,1);
DECLARE @presentation_role int=CONVERT(int,SCOPE_IDENTITY());

INSERT dbo.menus (code,area,menu_type_id,parent_id,action_id,label_key,route_key,sort_order,active)
SELECT code,area,type_id,NULL,action_id,label_key,route_key,sort_order,1
FROM @menus WHERE parent_code IS NULL AND code<>@assisted;

INSERT dbo.menus (code,area,menu_type_id,parent_id,action_id,label_key,route_key,sort_order,active)
SELECT m.code,m.area,m.type_id,p.id,m.action_id,m.label_key,m.route_key,m.sort_order,1
FROM @menus m JOIN dbo.menus p ON p.code=m.parent_code AND p.area=m.area
WHERE m.parent_code IS NOT NULL;

INSERT dbo.action_endpoints (entry_key,route_template,http_method,action_id,kind)
SELECT entry_key,route_template,http_method,action_id,N'REST'
FROM @endpoints WHERE entry_key LIKE N'orders.%.post';
IF @@ROWCOUNT<>7 THROW 51705, 'Unexpected number of NAV endpoint inserts.', 1;

DECLARE @new_links TABLE (id int PRIMARY KEY, role_id int, menu_id int);
INSERT dbo.role_menus (role_id,menu_id,granted_at)
OUTPUT inserted.id,inserted.role_id,inserted.menu_id INTO @new_links
SELECT r.id,m.id,@now
FROM @links e JOIN dbo.roles r ON r.code=e.role_code AND r.active=1
JOIN dbo.menus m ON m.code=e.menu_code
WHERE r.id<>@admin OR m.id<>@assisted_id;
IF @@ROWCOUNT<>25 THROW 51706, 'Unexpected number of new RoleMenu assignments.', 1;

DECLARE @memberships TABLE (id int PRIMARY KEY, user_id int);
INSERT dbo.user_roles (user_id,role_id,granted_at)
OUTPUT inserted.id,inserted.user_id INTO @memberships
SELECT user_id,@presentation_role,@now FROM @staff_members;
IF @@ROWCOUNT<>2 THROW 51707, 'Unexpected number of protected memberships.', 1;

IF (SELECT COUNT(*) FROM dbo.menus)<>14
    OR (SELECT COUNT(*) FROM dbo.role_menus WHERE revoked_at IS NULL)<>26
    OR EXISTS (SELECT 1 FROM dbo.role_permissions WHERE role_id=@presentation_role)
    OR EXISTS (
        SELECT role_code,menu_code FROM @links
        EXCEPT SELECT r.code,m.code FROM dbo.role_menus rm
            JOIN dbo.roles r ON r.id=rm.role_id JOIN dbo.menus m ON m.id=rm.menu_id
            WHERE rm.revoked_at IS NULL)
    THROW 51708, 'The materialized navigation does not match the approved catalog.', 1;

INSERT dbo.authorization_audit (action_code,outcome,occurred_at,safe_delta)
SELECT N'nav.catalogDeploy',N'applied',@now,
    (SELECT ORIGINAL_LOGIN() AS executionLogin, @presentation_role AS presentationRoleId,
        JSON_QUERY((SELECT user_id AS userId,id AS assignmentId FROM @memberships ORDER BY user_id FOR JSON PATH)) AS protectedMemberships,
        JSON_QUERY((SELECT id AS assignmentId,role_id AS roleId,menu_id AS menuId FROM @new_links ORDER BY id FOR JSON PATH)) AS newRoleMenus,
        JSON_QUERY((SELECT id,code FROM dbo.menus ORDER BY id FOR JSON PATH)) AS menus,
        JSON_QUERY((SELECT a.id,a.entry_key AS entryKey FROM dbo.action_endpoints a
            JOIN @endpoints e ON e.entry_key=a.entry_key ORDER BY a.id FOR JSON PATH)) AS endpoints
     FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
IF @@ROWCOUNT<>1 THROW 51709, 'The NAV catalog audit event was not recorded.', 1;
GO

-- This owner package is the only approved writer of protected RoleMenu rows.
CREATE TRIGGER dbo.TR_role_menus_protected_navigation ON dbo.role_menus
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM (
            SELECT role_id FROM inserted
            UNION ALL
            SELECT role_id FROM deleted
        ) changed JOIN dbo.roles r ON r.id=changed.role_id
        WHERE r.code COLLATE Latin1_General_100_CI_AS_SC=N'SuperAdminNavigation')
        THROW 51710, 'Protected navigation links are owner-maintained.', 1;
END;
GO

IF @@TRANCOUNT<>1 OR XACT_STATE()<>1
    THROW 51711, 'Invalid protected NAV catalog deployment transaction.', 1;
COMMIT TRANSACTION;
GO
