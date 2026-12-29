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
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'RBAC_BUG_001_PRIMARY_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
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
    THROW 51670, 'Unapproved RBAC-BUG-001 primary owner session or target.', 1;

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
    OR OBJECT_ID(N'guarded.ChangeUserRoleAssignment',N'P') IS NULL
    OR NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id=OBJECT_ID(N'dbo.users',N'U') AND name=N'status'
          AND system_type_id=TYPE_ID(N'nvarchar') AND max_length=48 AND is_nullable=0
          AND collation_name=N'Latin1_General_100_BIN2')
    OR COL_LENGTH(N'dbo.users',N'status_id') IS NOT NULL
    OR COL_LENGTH(N'dbo.customers',N'active') IS NOT NULL
    OR NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id=OBJECT_ID(N'dbo.customers',N'U') AND name=N'status_id'
          AND system_type_id=TYPE_ID(N'int') AND is_nullable=0)
    OR NOT EXISTS (
        SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.customers',N'U')
          AND name=N'CK_customers_status_id' AND is_not_trusted=0 AND is_disabled=0)
    OR NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE object_id=OBJECT_ID(N'dbo.user_roles',N'U') AND name=N'UX_user_roles_current'
          AND is_unique=1 AND has_filter=1 AND is_disabled=0)
    THROW 51671, 'RBAC-BUG-001 requires the post-0022 primary assignment baseline.', 1;

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;
IF CHARINDEX(N'c.status_id = 1',
             ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.EligibleAccount',N'IF')),N''))=0
   OR CHARINDEX(N'WHERE u.id=@target AND t.active=1 AND t.is_system=1 AND t.code IN',
             ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ChangeUserRoleAssignment',N'P')),N''))=0
   OR CHARINDEX(N'Check the proposed grant without requiring',
                ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ChangeUserRoleAssignment',N'P')),N''))>0
    THROW 51672, 'Expected post-0022 eligibility and unrepaired GWP-021 definitions are unavailable.', 1;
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
                WHERE a.is_super_admin=1 AND ur.id<>@id) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
        UPDATE dbo.user_roles SET revoked_at=@now,revoked_by=@actor WHERE id=@id;
    END;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,@target,@action,N'applied',@now,
        (SELECT @id AS resourceId, @role AS roleId, @grant AS [after.active] FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 21, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@id;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@id AS resource_id;
END;
GO
IF @@TRANCOUNT<>1 OR XACT_STATE()<>1
    THROW 51673, 'RBAC-BUG-001 deployment transaction is invalid.', 1;
COMMIT TRANSACTION;
