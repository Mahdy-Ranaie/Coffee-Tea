-- ADR-26 / DB-ACCESS-003-FIX. Apply only through the reviewed SQLCMD driver.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF @@TRANCOUNT <> 0 OR COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
   OR ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 NOT IN (N'ProductFlow_Dev_ADR26_Isolated', N'ProductFlow_Dev')
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'ADR26_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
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
    THROW 51300, 'Unapproved ADR-26 migration session or target.', 1;
IF (SELECT COUNT(*) FROM dbo._prisma_migrations) <> 1 OR NOT EXISTS (
    SELECT 1 FROM dbo._prisma_migrations
    WHERE migration_name = N'20261201000100_db001_initial'
      AND checksum COLLATE Latin1_General_100_BIN2 = N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'
      AND finished_at IS NOT NULL AND rolled_back_at IS NULL
) OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name <> N'_prisma_migrations') <> 41
   OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo')) <> 72
   OR SCHEMA_ID(N'guarded') IS NOT NULL
    THROW 51301, 'The reconciled DB-SQL-001 baseline is required.', 1;
BEGIN TRANSACTION;
GO
CREATE SCHEMA guarded AUTHORIZATION dbo;
GO
CREATE TABLE dbo.guarded_operation_receipts (
    id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_guarded_operation_receipts PRIMARY KEY CLUSTERED,
    request_id UNIQUEIDENTIFIER NOT NULL,
    procedure_id SMALLINT NOT NULL,
    binding_digest BINARY(32) NOT NULL,
    request_digest BINARY(32) NOT NULL,
    digest_key_version SMALLINT NOT NULL,
    outcome TINYINT NOT NULL,
    reason NVARCHAR(24) COLLATE Latin1_General_100_BIN2 NOT NULL,
    resource_id INT NULL,
    resource_version BIGINT NULL,
    issued_at DATETIME2(7) NOT NULL,
    completed_at DATETIME2(7) NOT NULL,
    CONSTRAINT CK_guarded_receipt_procedure CHECK (procedure_id BETWEEN 1 AND 8
        OR procedure_id IN (11, 12) OR procedure_id BETWEEN 14 AND 23),
    CONSTRAINT CK_guarded_receipt_key_version CHECK (digest_key_version > 0),
    CONSTRAINT CK_guarded_receipt_outcome CHECK ((outcome = 1 AND reason = N'OK')
        OR (outcome IN (2, 3) AND reason IN (N'INVALID_INPUT', N'UNAUTHENTICATED', N'FORBIDDEN',
            N'NOT_FOUND', N'CONFLICT', N'EXPIRED', N'REPLAY', N'RATE_LIMITED'))),
    CONSTRAINT CK_guarded_receipt_resource CHECK ((resource_id IS NULL OR (outcome = 1 AND resource_id > 0))
        AND (resource_version IS NULL OR (resource_id IS NOT NULL AND resource_version >= 0))),
    CONSTRAINT CK_guarded_receipt_time CHECK (completed_at >= issued_at)
);
CREATE UNIQUE NONCLUSTERED INDEX UX_guarded_receipt_request_id ON dbo.guarded_operation_receipts(request_id);
CREATE NONCLUSTERED INDEX IX_guarded_receipt_retention ON dbo.guarded_operation_receipts(completed_at, id);

ALTER TABLE dbo.recovery_grants ADD challenge_id INT NULL, binding_hash BINARY(32) NULL, binding_key_version SMALLINT NULL;
GO
-- Keep old rows for audit. In-flight legacy recovery restarts on a new challenge.
UPDATE dbo.recovery_grants SET consumed_at = SYSUTCDATETIME() WHERE consumed_at IS NULL;
SELECT @@ROWCOUNT AS retired_legacy_recovery_grants;
ALTER TABLE dbo.recovery_grants WITH CHECK ADD CONSTRAINT FK_recovery_grants_challenge_id
    FOREIGN KEY (challenge_id) REFERENCES dbo.otp_challenges(id) ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE dbo.recovery_grants WITH CHECK ADD CONSTRAINT CK_recovery_grants_binding CHECK (
    (challenge_id IS NOT NULL AND challenge_id > 0 AND binding_hash IS NOT NULL
        AND binding_key_version IS NOT NULL AND binding_key_version > 0)
    OR (challenge_id IS NULL AND binding_hash IS NULL AND binding_key_version IS NULL AND consumed_at IS NOT NULL));
CREATE UNIQUE NONCLUSTERED INDEX UX_recovery_grants_challenge_id
    ON dbo.recovery_grants(challenge_id) WHERE challenge_id IS NOT NULL;
GO
-- Internal modules share dbo ownership. They receive no application EXECUTE grants.
CREATE PROCEDURE guarded.LockBoundary @exclusive bit
AS
BEGIN
    SET NOCOUNT ON;
    IF @@TRANCOUNT <> 1 OR XACT_STATE() <> 1 OR
       NOT EXISTS (SELECT 1 FROM sys.dm_exec_sessions WHERE session_id = @@SPID AND transaction_isolation_level = 4)
        THROW 51302, 'A caller-owned serializable transaction is required.', 1;
    DECLARE @mode nvarchar(32) = CASE @exclusive WHEN 1 THEN N'Exclusive' ELSE N'Shared' END, @status int;
    EXEC @status = sys.sp_getapplock @Resource = N'ProductFlow.Authorization.v1',
        @LockMode = @mode, @LockOwner = N'Transaction', @LockTimeout = 4000, @DbPrincipal = N'public';
    IF @status < 0 THROW 51303, 'The authorization gate could not be acquired.', 1;
END;
GO
CREATE PROCEDURE guarded.ReserveReceiptKey @request_id uniqueidentifier
AS
BEGIN
    SET NOCOUNT ON;
    IF @request_id IS NULL THROW 51306, 'A request ID is required for a verifier read.', 1;
    DECLARE @existing int;
    SELECT @existing = id FROM dbo.guarded_operation_receipts WITH (UPDLOCK, HOLDLOCK, INDEX(UX_guarded_receipt_request_id))
    WHERE request_id = @request_id;
END;
GO
CREATE PROCEDURE guarded.ClaimReceipt
    @id smallint, @request_id uniqueidentifier, @issued_at datetime2(7),
    @binding varbinary(32), @request varbinary(32), @key_version smallint, @handled bit OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @procedure smallint, @stored_issue datetime2(7), @stored_binding binary(32),
        @stored_request binary(32), @stored_version smallint, @outcome tinyint, @reason nvarchar(24),
        @resource_id int, @resource_version bigint, @now datetime2(7) = SYSUTCDATETIME();
    SET @handled = 1;
    IF @request_id IS NULL OR @issued_at IS NULL OR ISNULL(DATALENGTH(@binding), 0) <> 32
       OR ISNULL(DATALENGTH(@request), 0) <> 32 OR ISNULL(@key_version, 0) < 1
    BEGIN
        SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason;
        RETURN;
    END;
    IF @issued_at <= DATEADD(hour, -24, @now) OR @issued_at > @now
    BEGIN
        SELECT 1 AS contract_version, 3 AS outcome, N'EXPIRED' AS reason;
        RETURN;
    END;
    SELECT @procedure = procedure_id, @stored_issue = issued_at, @stored_binding = binding_digest,
        @stored_request = request_digest, @stored_version = digest_key_version,
        @outcome = outcome, @reason = reason, @resource_id = resource_id, @resource_version = resource_version
    FROM dbo.guarded_operation_receipts WITH (UPDLOCK, HOLDLOCK, INDEX(UX_guarded_receipt_request_id))
    WHERE request_id = @request_id;
    SET @now = SYSUTCDATETIME();
    IF @issued_at <= DATEADD(hour, -24, @now) OR @issued_at > @now
    BEGIN
        SELECT 1 AS contract_version, 3 AS outcome, N'EXPIRED' AS reason;
        RETURN;
    END;
    IF @procedure IS NULL
        SET @handled = 0;
    ELSE IF @procedure = @id AND @stored_issue = @issued_at AND @stored_binding = @binding
        AND @stored_request = @request AND @stored_version = @key_version
        SELECT 1 AS contract_version, @outcome AS outcome, @reason AS reason, CAST(1 AS bit) AS reconciled,
            @resource_id AS resource_id, @resource_version AS resource_version;
    ELSE
        SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason;
END;
GO
CREATE PROCEDURE guarded.WriteReceipt
    @id smallint, @request_id uniqueidentifier, @issued_at datetime2(7),
    @binding binary(32), @request binary(32), @key_version smallint,
    @outcome tinyint, @reason nvarchar(24), @resource_id int = NULL, @resource_version bigint = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF @issued_at <= DATEADD(hour, -24, @now) OR @issued_at > @now
        THROW 51304, 'The request deadline elapsed before completion.', 1;
    INSERT dbo.guarded_operation_receipts
        (request_id, procedure_id, binding_digest, request_digest, digest_key_version, outcome,
         reason, resource_id, resource_version, issued_at, completed_at)
    VALUES (@request_id, @id, @binding, @request, @key_version, @outcome,
        @reason, @resource_id, @resource_version, @issued_at, @now);
END;
GO
CREATE FUNCTION guarded.EligibleAccount(@user_id int, @now datetime2(7))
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
          SELECT 1 FROM dbo.customers c WHERE c.id = u.customer_id AND c.active = 1))
      AND EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND ur.revoked_at IS NULL AND r.active = 1
            AND r.account_type_id = u.account_type_id)
      AND NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND ur.revoked_at IS NULL
            AND (r.account_type_id <> u.account_type_id
                OR (r.code IN (N'Admin', N'Seller', N'Accountant') AND t.code <> N'STAFF')
                OR (r.code = N'Customer' AND t.code <> N'CUSTOMER')))
);
GO
CREATE FUNCTION guarded.EffectiveGrants(@user_id int)
RETURNS TABLE
AS RETURN (
    SELECT DISTINCT p.id, p.code
    FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL
    JOIN dbo.roles r ON r.id = ur.role_id AND r.active = 1 AND r.account_type_id = u.account_type_id
    JOIN dbo.role_permissions rp ON rp.role_id = r.id AND rp.revoked_at IS NULL
    JOIN dbo.permissions p ON p.id = rp.permission_id AND p.active = 1
    WHERE u.id = @user_id
);
GO
CREATE FUNCTION guarded.StaffAction(@actor int, @action nvarchar(100), @permission nvarchar(100), @now datetime2(7))
RETURNS bit
AS
BEGIN
    IF EXISTS (
        SELECT 1 FROM guarded.EligibleAccount(@actor, @now) a
        JOIN dbo.trusted_actions ta ON ta.code = @action AND ta.active = 1 AND ta.account_type_id = a.account_type_id
        JOIN dbo.permissions p ON p.id = ta.permission_id AND p.active = 1 AND p.code = @permission
        WHERE a.type_code = N'STAFF'
          AND (a.is_super_admin = 1 OR (@action <> N'account.superAdminUpdate' AND EXISTS (
              SELECT 1 FROM guarded.EffectiveGrants(@actor) g WHERE g.id = p.id)))
    ) RETURN 1;
    RETURN 0;
END;
GO
CREATE FUNCTION guarded.CanAffectAccount(@actor int, @target int)
RETURNS bit
AS
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.users WHERE id = @actor AND is_super_admin = 1) RETURN 1;
    IF @actor <> @target AND EXISTS (SELECT 1 FROM dbo.users WHERE id = @target AND is_super_admin = 0)
        AND NOT EXISTS (SELECT 1 FROM guarded.EffectiveGrants(@target) WHERE code IN (N'roles.assign', N'permissions.assign'))
        RETURN 1;
    RETURN 0;
END;
GO
CREATE FUNCTION guarded.WithinRoleCeiling(@actor int, @role int, @grant bit)
RETURNS bit
AS
BEGIN
    IF EXISTS (
        SELECT 1 FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id = rp.permission_id
        WHERE rp.role_id = @role AND rp.revoked_at IS NULL AND p.active = 1
          AND (p.code = N'accounts.superAdmin.manage' OR (
              NOT EXISTS (SELECT 1 FROM dbo.users WHERE id = @actor AND is_super_admin = 1)
              AND ((@grant = 1 AND p.code IN (N'roles.assign', N'permissions.assign'))
                  OR NOT EXISTS (SELECT 1 FROM guarded.EffectiveGrants(@actor) g WHERE g.id = p.id))))
    ) RETURN 0;
    RETURN 1;
END;
GO
CREATE PROCEDURE guarded.ChargeWindow
    @scope nvarchar(40), @digest binary(32), @limit int, @now datetime2(7), @allowed bit OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @id int, @count int, @until datetime2(7);
    SELECT @id = id, @count = [count], @until = window_ends_at
    FROM dbo.auth_rate_windows WITH (UPDLOCK, HOLDLOCK) WHERE scope = @scope AND key_hash = @digest;
    SET @allowed = 0;
    IF @id IS NULL
        INSERT dbo.auth_rate_windows (scope, key_hash, [count], window_ends_at)
            VALUES (@scope, @digest, 1, DATEADD(minute, 15, @now));
    ELSE IF @until <= @now
        UPDATE dbo.auth_rate_windows SET [count] = 1, window_ends_at = DATEADD(minute, 15, @now), locked_until = NULL WHERE id = @id;
    ELSE IF @count >= @limit
        RETURN;
    ELSE
        UPDATE dbo.auth_rate_windows SET [count] = [count] + 1 WHERE id = @id;
    SET @allowed = 1;
END;
GO
CREATE PROCEDURE guarded.IssueSession
    @user int, @reference nvarchar(64), @hash binary(32), @now datetime2(7), @expires datetime2(7) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @expires = DATEADD(hour, 24, @now);
    INSERT dbo.auth_sessions (external_id, user_id, issued_at, expires_at) VALUES (@reference, @user, @now, @expires);
    INSERT dbo.refresh_token_hashes (hash, session_id, issued_at) VALUES (@hash, CONVERT(int, SCOPE_IDENTITY()), @now);
END;
GO
CREATE FUNCTION guarded.ValidMobile(@mobile nvarchar(16))
RETURNS bit
AS
BEGIN
    IF LEN(@mobile) BETWEEN 2 AND 16 AND @mobile COLLATE Latin1_General_100_BIN2 LIKE N'+[1-9]%'
        AND SUBSTRING(@mobile, 2, 15) COLLATE Latin1_General_100_BIN2 NOT LIKE N'%[^0-9]%'
        AND DATALENGTH(@mobile) = 2 * LEN(@mobile) RETURN 1;
    RETURN 0;
END;
GO
-- GWP-009
CREATE PROCEDURE guarded.ResolveSession
    @actor int, @session nvarchar(64)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    DECLARE @account int,@type nvarchar(20),@expires datetime2(7);
    SELECT @account=a.id,@type=a.type_code,@expires=s.expires_at
    FROM dbo.auth_sessions s CROSS APPLY guarded.EligibleAccount(s.user_id, @now) a
    WHERE s.external_id = @session AND s.user_id = @actor AND s.revoked_at IS NULL AND s.expires_at > @now;
    IF @account IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,
        @account AS resource_id,@type AS type_code,@session AS session_reference,@expires AS expires_at;
END;
GO

-- GWP-010
CREATE PROCEDURE guarded.ReadPasswordVerifier
    @mobile nvarchar(16), @source varbinary(32), @mobile_key varbinary(32), @request_id uniqueidentifier
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF guarded.ValidMobile(@mobile) = 0 OR ISNULL(DATALENGTH(@source), 0) <> 32
        OR ISNULL(DATALENGTH(@mobile_key), 0) <> 32 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    EXEC guarded.ReserveReceiptKey @request_id;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile) = 13 AND @mobile LIKE N'+989%' THEN N'0' + SUBSTRING(@mobile, 4, 10) END;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, a.id AS resource_id,
        c.hash AS verifier, c.version AS resource_version, m.locked_until, s.[count] AS source_count, s.window_ends_at
    FROM (VALUES(1)) dummy(n)
    OUTER APPLY (SELECT MIN(u.id) AS id FROM dbo.users u WITH (UPDLOCK,HOLDLOCK) WHERE u.mobile IN (@mobile, @national) HAVING COUNT(*) = 1) u
    OUTER APPLY guarded.EligibleAccount(u.id, @now) a
    LEFT JOIN dbo.account_credentials c ON c.user_id = a.id
    LEFT JOIN dbo.auth_rate_windows s ON s.scope = N'password-source' AND s.key_hash = @source
    LEFT JOIN dbo.auth_rate_windows m ON m.scope = N'password-mobile' AND m.key_hash = @mobile_key;
END;
GO

-- GWP-011
CREATE PROCEDURE guarded.CompletePasswordSignIn
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @mobile nvarchar(16), @mobile_key varbinary(32), @source varbinary(32), @user int, @version bigint, @verified bit, @session nvarchar(64), @successor varbinary(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 11, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF guarded.ValidMobile(@mobile) = 0 OR ISNULL(DATALENGTH(@mobile_key), 0) <> 32
       OR ISNULL(DATALENGTH(@source), 0) <> 32 OR NULLIF(@session, N'') IS NULL OR ISNULL(DATALENGTH(@successor), 0) <> 32
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile) = 13 AND @mobile LIKE N'+989%' THEN N'0' + SUBSTRING(@mobile, 4, 10) END;
    DECLARE @actual int, @matches int, @current_version bigint, @reserved int, @rate int, @failures int, @ends datetime2(7), @locked datetime2(7),
        @expires datetime2(7), @allowed bit, @reason nvarchar(24) = N'UNAUTHENTICATED';
    SELECT @actual = MIN(id), @matches = COUNT(*) FROM dbo.users WITH (UPDLOCK, HOLDLOCK) WHERE mobile IN (@mobile, @national);
    IF @matches <> 1 SET @actual = NULL;
    IF EXISTS (SELECT 1 FROM guarded.EligibleAccount(@actual, @now))
        SELECT @current_version = version FROM dbo.account_credentials WHERE user_id = @actual;
    SELECT @reserved = id FROM dbo.auth_sessions WITH (UPDLOCK,HOLDLOCK) WHERE external_id = @session;
    IF @reserved IS NOT NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    SELECT @reserved = id FROM dbo.refresh_token_hashes WITH (UPDLOCK,HOLDLOCK) WHERE hash = @successor;
    IF @reserved IS NOT NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    EXEC guarded.ChargeWindow N'password-source', @source, 60, @now, @allowed OUTPUT;
    IF @allowed = 1
    BEGIN
        SELECT @rate = id, @failures = [count], @ends = window_ends_at, @locked = locked_until
        FROM dbo.auth_rate_windows WITH (UPDLOCK, HOLDLOCK) WHERE scope = N'password-mobile' AND key_hash = @mobile_key;
        SET @now = SYSUTCDATETIME();
        IF @locked > @now SET @reason = N'RATE_LIMITED';
        ELSE IF @verified = 1 AND @user = @actual AND @version = @current_version
        BEGIN
            IF @rate IS NOT NULL UPDATE dbo.auth_rate_windows SET [count] = 0, locked_until = NULL, window_ends_at = @now WHERE id = @rate;
            EXEC guarded.IssueSession @actual, @session, @successor, @now, @expires OUTPUT;
            INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@actual, N'password.login', N'success', NULL, @now);
            EXEC guarded.WriteReceipt 11, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK', @actual;
            SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @actual AS resource_id, @session AS session_reference, @expires AS expires_at;
            RETURN;
        END
        ELSE
        BEGIN
            SET @failures = CASE WHEN @ends > @now THEN @failures + 1 ELSE 1 END;
            SET @ends = CASE WHEN @ends > @now AND @failures < 5 THEN @ends ELSE DATEADD(minute, 15, @now) END;
            SET @locked = CASE WHEN @failures >= 5 THEN @ends END;
            IF @rate IS NULL INSERT dbo.auth_rate_windows (scope,key_hash,[count],window_ends_at,locked_until)
                VALUES (N'password-mobile', @mobile_key, @failures, @ends, @locked);
            ELSE UPDATE dbo.auth_rate_windows SET [count] = @failures, window_ends_at = @ends, locked_until = @locked WHERE id = @rate;
            IF @failures >= 5
            BEGIN
                INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
                    VALUES (@actual,N'password.login',N'failed',N'UNAUTHENTICATED',@now);
                SET @reason = N'RATE_LIMITED';
            END;
        END;
    END
    ELSE SET @reason = N'RATE_LIMITED';
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
        VALUES (@actual,N'password.login',CASE WHEN @reason=N'RATE_LIMITED' THEN N'limited' ELSE N'failed' END,@reason,@now);
    EXEC guarded.WriteReceipt 11, @request_id, @issued_at, @binding, @request, @key_version, 2, @reason;
    SELECT 1 AS contract_version, 2 AS outcome, @reason AS reason;
END;
GO

-- GWP-016
CREATE PROCEDURE guarded.RotateRefresh
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @token varbinary(32), @successor varbinary(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 16, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF ISNULL(DATALENGTH(@token), 0) <> 32 OR ISNULL(DATALENGTH(@successor), 0) <> 32 OR @token = @successor BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @owner int, @session int, @token_id int, @consumed datetime2(7), @revoked datetime2(7),
        @expires datetime2(7), @reference nvarchar(64), @reason nvarchar(24) = N'UNAUTHENTICATED';
    SELECT @owner = s.user_id, @session = s.id
    FROM dbo.refresh_token_hashes h WITH (READCOMMITTEDLOCK) JOIN dbo.auth_sessions s WITH (READCOMMITTEDLOCK) ON s.id = h.session_id
    WHERE h.hash = @token;
    IF @session IS NOT NULL
    BEGIN
        SELECT @owner = id FROM dbo.users WITH (UPDLOCK, HOLDLOCK) WHERE id = @owner;
        SELECT @revoked = revoked_at, @expires = expires_at, @reference = external_id
        FROM dbo.auth_sessions WITH (UPDLOCK, HOLDLOCK) WHERE id = @session AND user_id = @owner;
        SELECT @token_id = id, @consumed = consumed_at
        FROM dbo.refresh_token_hashes WITH (UPDLOCK, HOLDLOCK) WHERE hash = @token AND session_id = @session;
        SET @now = SYSUTCDATETIME();
    END;
    IF @token_id IS NOT NULL AND @revoked IS NULL AND @expires > @now
    BEGIN
        IF @consumed IS NOT NULL
        BEGIN
            UPDATE dbo.auth_sessions SET revoked_at = @now WHERE id = @session AND revoked_at IS NULL;
            SET @reason = N'REPLAY';
        END
        ELSE IF EXISTS (SELECT 1 FROM guarded.EligibleAccount(@owner, @now))
        BEGIN
            UPDATE dbo.refresh_token_hashes SET consumed_at = @now WHERE id = @token_id AND consumed_at IS NULL;
            INSERT dbo.refresh_token_hashes (hash,session_id,issued_at) VALUES (@successor,@session,@now);
            INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner, N'session.refresh', N'success', NULL, @now);
            EXEC guarded.WriteReceipt 16, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK', @owner;
            SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @owner AS resource_id, @reference AS session_reference, @expires AS expires_at;
            RETURN;
        END;
    END;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner, N'session.refresh', N'failed', @reason, @now);
    EXEC guarded.WriteReceipt 16, @request_id, @issued_at, @binding, @request, @key_version, 2, @reason;
    SELECT 1 AS contract_version, 2 AS outcome, @reason AS reason;
END;
GO

-- GWP-017
CREATE PROCEDURE guarded.RevokeSession
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @token varbinary(32) = NULL, @actor int = NULL, @actor_session nvarchar(64) = NULL, @logout bit = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 17, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @logout IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @owner int, @session int, @locked int, @refresh_matched bit = 0,
        @event nvarchar(100) = CASE WHEN @logout = 1 THEN N'session.logout' ELSE N'session.revoke' END;
    IF DATALENGTH(@token) = 32
        SELECT @owner = s.user_id, @session = s.id
        FROM dbo.refresh_token_hashes h WITH (READCOMMITTEDLOCK) JOIN dbo.auth_sessions s WITH (READCOMMITTEDLOCK) ON s.id = h.session_id
        WHERE h.hash = @token;
    IF @session IS NOT NULL SET @refresh_matched = 1;
    IF @session IS NULL AND @actor IS NOT NULL AND @actor_session IS NOT NULL
        SELECT @owner = user_id, @session = id FROM dbo.auth_sessions WITH (READCOMMITTEDLOCK)
        WHERE user_id = @actor AND external_id = @actor_session;
    IF @session IS NOT NULL
    BEGIN
        SELECT @locked = id FROM dbo.users WITH (UPDLOCK, HOLDLOCK) WHERE id = @owner;
        SET @locked = NULL;
        SELECT @locked = id FROM dbo.auth_sessions WITH (UPDLOCK, HOLDLOCK) WHERE id = @session AND user_id = @owner;
        IF (@refresh_matched = 1 AND EXISTS (
            SELECT 1 FROM dbo.refresh_token_hashes WITH (UPDLOCK, HOLDLOCK) WHERE session_id = @locked AND hash = @token))
           OR (@refresh_matched = 0 AND @owner = @actor AND EXISTS (
            SELECT 1 FROM dbo.auth_sessions WHERE id = @locked AND external_id = @actor_session))
            UPDATE dbo.auth_sessions SET revoked_at = SYSUTCDATETIME() WHERE id = @locked AND revoked_at IS NULL;
        ELSE SET @owner = NULL;
    END;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner, @event, N'success', NULL, SYSUTCDATETIME());
    EXEC guarded.WriteReceipt 17, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK';
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason;
END;
GO
CREATE FUNCTION guarded.CurrentInvitation(@user int, @now datetime2(7))
RETURNS TABLE
AS RETURN (
    SELECT i.id, i.revision, i.reserved_customer, i.expires_at
    FROM dbo.account_invitations i JOIN dbo.users u ON u.id = i.user_id
    JOIN dbo.account_types t ON t.id = u.account_type_id AND t.active = 1 AND t.is_system = 1
    WHERE i.user_id = @user AND i.state = N'CURRENT' AND i.expires_at > @now
      AND u.status = N'PENDING_ACTIVATION' AND t.code IN (N'STAFF', N'CUSTOMER')
      AND guarded.StaffAction(i.issued_by, N'staff.enter', N'staff.access', @now) = 1
      AND ((t.code = N'STAFF' AND guarded.StaffAction(i.issued_by, N'account.provisionStaff', N'accounts.provisionStaff', @now) = 1)
        OR (t.code = N'CUSTOMER' AND guarded.StaffAction(i.issued_by, N'account.provisionCustomer', N'accounts.provisionCustomer', @now) = 1))
      AND EXISTS (SELECT 1 FROM dbo.user_roles ur WHERE ur.user_id = u.id AND ur.revoked_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id AND ur.revoked_at IS NULL AND (r.active = 0 OR r.account_type_id <> u.account_type_id
            OR (t.code = N'STAFF' AND guarded.WithinRoleCeiling(i.issued_by, r.id, 1) = 0)
            OR (t.code = N'CUSTOMER' AND r.code <> N'Customer')))
);
GO
-- GWP-012
CREATE PROCEDURE guarded.IssueChallenge
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @mobile nvarchar(16), @purpose nvarchar(16), @source varbinary(32), @mobile_key varbinary(32), @reference nvarchar(64), @otp_key_id nvarchar(100), @verifier varbinary(32), @browser varbinary(32) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 12, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF guarded.ValidMobile(@mobile) = 0 OR @purpose IS NULL OR @purpose NOT IN (N'login',N'recovery',N'registration',N'activation')
        OR NULLIF(@reference, N'') IS NULL OR NULLIF(@otp_key_id, N'') IS NULL
        OR ISNULL(DATALENGTH(@verifier),0) <> 32 OR ISNULL(DATALENGTH(@source),0) <> 32 OR ISNULL(DATALENGTH(@mobile_key),0) <> 32
        OR (@purpose <> N'login' AND ISNULL(DATALENGTH(@browser),0) <> 32)
        OR (@browser IS NOT NULL AND DATALENGTH(@browser) <> 32) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile) = 13 AND @mobile LIKE N'+989%' THEN N'0' + SUBSTRING(@mobile, 4, 10) END;
    DECLARE @user int, @matches int, @invitation int, @eligible bit = 0, @allowed bit,
        @last datetime2(7), @expires datetime2(7);
    SELECT @user = MIN(id), @matches = COUNT(*) FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE mobile IN (@mobile,@national);
    IF @matches <> 1 SET @user = NULL;
    IF @purpose = N'activation'
        SELECT @invitation = id, @eligible = 1 FROM guarded.CurrentInvitation(@user,@now);
    ELSE IF @purpose = N'registration' AND @matches = 0
        SET @eligible = 1;
    ELSE IF @purpose IN (N'login',N'recovery') AND EXISTS (SELECT 1 FROM guarded.EligibleAccount(@user,@now))
        SET @eligible = 1;
    IF @eligible = 0 OR @purpose = N'registration' SET @user = NULL;
    SELECT @last = MAX(issued_at) FROM dbo.otp_challenges WITH (UPDLOCK,HOLDLOCK) WHERE mobile = @mobile AND purpose = @purpose;
    EXEC guarded.ChargeWindow N'otp-issue-source', @source, 30, @now, @allowed OUTPUT;
    IF @allowed = 1
    BEGIN
        SET @now = SYSUTCDATETIME();
        IF @last > DATEADD(second,-60,@now) SET @allowed = 0;
        ELSE EXEC guarded.ChargeWindow N'otp-issue-mobile', @mobile_key, 5, @now, @allowed OUTPUT;
    END;
    IF @allowed = 0
    BEGIN
        INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@user,N'otp.issue',N'limited',N'RATE_LIMITED',@now);
        EXEC guarded.WriteReceipt 12, @request_id, @issued_at, @binding, @request, @key_version, 2, N'RATE_LIMITED';
        SELECT 1 AS contract_version, 2 AS outcome, N'RATE_LIMITED' AS reason;
        RETURN;
    END;
    UPDATE dbo.otp_challenges SET superseded_at = @now WHERE mobile = @mobile AND purpose = @purpose AND consumed_at IS NULL AND superseded_at IS NULL;
    IF @purpose IN (N'registration',N'activation')
        UPDATE dbo.provisioning_grants SET consumed_at = @now WHERE mobile = @mobile AND purpose = @purpose AND consumed_at IS NULL;
    SET @expires = DATEADD(minute,5,@now);
    INSERT dbo.otp_challenges (external_id,user_id,mobile,purpose,binding_hash,invitation_id,key_id,verifier,issued_at,expires_at)
        VALUES (@reference,@user,@mobile,@purpose,@browser,@invitation,@otp_key_id,@verifier,@now,@expires);
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@user,N'otp.issue',N'success',NULL,@now);
    EXEC guarded.WriteReceipt 12, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK';
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @reference AS challenge_reference, @expires AS expires_at, @eligible AS deliver;
END;
GO

-- GWP-013
CREATE PROCEDURE guarded.ReadChallengeVerifier
    @reference nvarchar(64), @mobile nvarchar(16), @purpose nvarchar(16), @request_id uniqueidentifier,
    @browser varbinary(32) = NULL, @recovery_token varbinary(32) = NULL, @browser_version smallint = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    IF @recovery_token IS NOT NULL
    BEGIN
        EXEC guarded.LockBoundary 1;
        IF @purpose IS NULL OR @purpose<>N'recovery' OR NULLIF(@reference,N'') IS NULL OR DATALENGTH(@recovery_token)<>32
            OR ISNULL(DATALENGTH(@browser),0)<>32 OR ISNULL(@browser_version,0)<=0
        BEGIN
            SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason;
            RETURN;
        END;
        EXEC guarded.ReserveReceiptKey @request_id;
        DECLARE @recovery_version bigint,@recovery_mobile nvarchar(16);
        SELECT @recovery_version=c.version,@recovery_mobile=ch.mobile
        FROM dbo.recovery_grants g JOIN dbo.otp_challenges ch ON ch.id=g.challenge_id AND ch.user_id=g.user_id
        JOIN dbo.account_credentials c ON c.user_id=g.user_id
        CROSS APPLY guarded.EligibleAccount(g.user_id,SYSUTCDATETIME()) a
        WHERE g.hash=@recovery_token AND g.binding_hash=@browser AND g.binding_key_version=@browser_version
            AND g.consumed_at IS NULL AND g.expires_at>SYSUTCDATETIME() AND ch.expires_at=g.expires_at
            AND ch.external_id=@reference AND ch.purpose=N'recovery' AND ch.binding_hash=@browser
            AND ch.consumed_at IS NOT NULL AND ch.superseded_at IS NULL;
        IF @recovery_version IS NULL SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason;
        ELSE SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,
            @recovery_version AS resource_version,@recovery_mobile AS mobile;
        RETURN;
    END;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF guarded.ValidMobile(@mobile) = 0 OR NULLIF(@reference,N'') IS NULL OR @purpose IS NULL
        OR @purpose NOT IN (N'login',N'recovery',N'registration',N'activation')
        OR (@purpose <> N'login' AND ISNULL(DATALENGTH(@browser),0) <> 32) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    EXEC guarded.ReserveReceiptKey @request_id;
    DECLARE @account int, @national nvarchar(16) = CASE WHEN LEN(@mobile)=13 AND @mobile LIKE N'+989%' THEN N'0'+SUBSTRING(@mobile,4,10) END;
    SELECT @account=MIN(id) FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE mobile IN (@mobile,@national);
    DECLARE @challenge_id int,@user_id int,@invitation_id int,@invitation_revision int,
        @key_id nvarchar(100),@otp_verifier binary(32),@expires_at datetime2(7),@attempts int;
    SELECT @challenge_id=c.id,@user_id=c.user_id,@invitation_id=c.invitation_id,@invitation_revision=i.revision,
        @key_id=c.key_id,@otp_verifier=c.verifier,@expires_at=c.expires_at,@attempts=c.attempts
    FROM dbo.otp_challenges c WITH (UPDLOCK,HOLDLOCK) LEFT JOIN dbo.account_invitations i ON i.id = c.invitation_id
    WHERE c.external_id = @reference AND c.mobile = @mobile AND c.purpose = @purpose
        AND (c.binding_hash = @browser OR (c.binding_hash IS NULL AND @browser IS NULL))
        AND consumed_at IS NULL AND superseded_at IS NULL AND c.expires_at > @now AND c.attempts < 5;
    IF @challenge_id IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@challenge_id AS challenge_id,@user_id AS user_id,
        @invitation_id AS invitation_id,@invitation_revision AS invitation_revision,@key_id AS key_id,
        @otp_verifier AS verifier,@expires_at AS expires_at,@attempts AS attempts;
END;
GO

-- GWP-014
CREATE PROCEDURE guarded.VerifyChallenge
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @reference nvarchar(64), @mobile nvarchar(16), @purpose nvarchar(16), @source varbinary(32), @challenge int, @verified bit, @candidate varbinary(32), @session nvarchar(64) = NULL, @browser varbinary(32) = NULL, @browser_version smallint = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 14, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF guarded.ValidMobile(@mobile) = 0 OR NULLIF(@reference,N'') IS NULL OR @purpose IS NULL
        OR @purpose NOT IN (N'login',N'recovery',N'registration',N'activation') OR ISNULL(DATALENGTH(@source),0) <> 32
        OR (@purpose <> N'login' AND ISNULL(DATALENGTH(@browser),0) <> 32)
        OR (@verified = 1 AND ISNULL(DATALENGTH(@candidate),0) <> 32)
        OR (@verified = 1 AND @purpose = N'login' AND NULLIF(@session,N'') IS NULL)
        OR (@purpose = N'recovery' AND ISNULL(@browser_version,0) <= 0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile) = 13 AND @mobile LIKE N'+989%' THEN N'0' + SUBSTRING(@mobile, 4, 10) END;
    DECLARE @account int, @matches int, @owner int, @invitation int, @row int, @expires datetime2(7), @attempts int, @reserved int,
        @allowed bit, @success bit = 0, @reason nvarchar(24) = N'UNAUTHENTICATED',
        @event nvarchar(100) = CASE WHEN @purpose = N'login' THEN N'otp.verify' ELSE @purpose + N'.verify' END;
    SELECT @account = MIN(id), @matches = COUNT(*) FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE mobile IN (@mobile,@national);
    IF @matches <> 1 SET @account = NULL;
    IF @verified=1 AND @purpose=N'login'
    BEGIN
        SELECT @reserved=id FROM dbo.auth_sessions WITH (UPDLOCK,HOLDLOCK) WHERE external_id=@session;
        IF @reserved IS NOT NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
        SELECT @reserved=id FROM dbo.refresh_token_hashes WITH (UPDLOCK,HOLDLOCK) WHERE hash=@candidate;
        IF @reserved IS NOT NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    END;
    SELECT @row = id, @owner = user_id, @invitation = invitation_id, @expires = expires_at, @attempts = attempts
    FROM dbo.otp_challenges WITH (UPDLOCK,HOLDLOCK)
    WHERE id = @challenge AND external_id = @reference AND mobile = @mobile AND purpose = @purpose
        AND (binding_hash = @browser OR (binding_hash IS NULL AND @browser IS NULL))
        AND consumed_at IS NULL AND superseded_at IS NULL;
    EXEC guarded.ChargeWindow N'otp-verify-source', @source, 120, @now, @allowed OUTPUT;
    SET @now = SYSUTCDATETIME();
    IF @allowed = 0 SET @reason = N'RATE_LIMITED';
    ELSE IF @row IS NOT NULL AND @expires > @now AND @attempts < 5
    BEGIN
        IF @verified = 1 AND (
            (@purpose = N'registration' AND @matches = 0 AND @owner IS NULL)
            OR (@owner = @account AND @purpose = N'activation'
                AND EXISTS (SELECT 1 FROM guarded.CurrentInvitation(@account,@now) WHERE id = @invitation))
            OR (@owner = @account AND @purpose IN (N'login',N'recovery')
                AND EXISTS (SELECT 1 FROM guarded.EligibleAccount(@account,@now))))
            SET @success = 1;
        UPDATE dbo.otp_challenges SET attempts = attempts + 1,
            consumed_at = CASE WHEN @success = 1 THEN @now END WHERE id = @row;
    END;
    IF @success = 0
    BEGIN
        INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner,@event,N'failed',@reason,@now);
        EXEC guarded.WriteReceipt 14, @request_id, @issued_at, @binding, @request, @key_version, 2, @reason;
        SELECT 1 AS contract_version, 2 AS outcome, @reason AS reason;
        RETURN;
    END;
    IF @purpose = N'login'
        EXEC guarded.IssueSession @owner,@session,@candidate,@now,@expires OUTPUT;
    ELSE IF @purpose = N'recovery'
        INSERT dbo.recovery_grants (hash,user_id,expires_at,challenge_id,binding_hash,binding_key_version)
            VALUES (@candidate,@owner,@expires,@row,@browser,@browser_version);
    ELSE
    BEGIN
        SET @expires = DATEADD(minute,10,@now);
        INSERT dbo.provisioning_grants (hash,purpose,mobile,binding_hash,challenge_id,user_id,invitation_id,expires_at)
            VALUES (@candidate,@purpose,@mobile,@browser,@row,@owner,@invitation,@expires);
    END;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner,@event,N'success',NULL,@now);
    EXEC guarded.WriteReceipt 14, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK', @owner;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @owner AS resource_id, @session AS session_reference, @expires AS expires_at;
END;
GO

-- GWP-015
CREATE PROCEDURE guarded.ReplaceRecoveredCredential
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @token varbinary(32), @reference nvarchar(64), @browser varbinary(32), @browser_version smallint, @version bigint, @password_hash nvarchar(512), @mobile_key varbinary(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 15, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF ISNULL(DATALENGTH(@token),0) <> 32 OR ISNULL(DATALENGTH(@browser),0) <> 32
        OR ISNULL(@browser_version,0) <= 0 OR ISNULL(@version,-1) < 0 OR ISNULL(DATALENGTH(@mobile_key),0) <> 32
        OR NULLIF(@reference,N'') IS NULL OR @password_hash IS NULL OR @password_hash NOT LIKE N'$argon2id$%' BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @owner int, @challenge int, @grant int, @locked int, @current bigint, @expires datetime2(7);
    SELECT @owner = user_id, @challenge = challenge_id FROM dbo.recovery_grants WITH (READCOMMITTEDLOCK) WHERE hash = @token;
    SELECT @locked = id FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE id = @owner;
    SELECT @current = version FROM dbo.account_credentials WITH (UPDLOCK,HOLDLOCK) WHERE user_id = @locked;
    SELECT @locked = id FROM dbo.auth_sessions WITH (UPDLOCK,HOLDLOCK) WHERE user_id = @owner AND revoked_at IS NULL;
    SELECT @grant = g.id, @expires = g.expires_at FROM dbo.otp_challenges c WITH (UPDLOCK,HOLDLOCK)
    JOIN dbo.recovery_grants g WITH (UPDLOCK,HOLDLOCK) ON g.challenge_id = c.id AND g.user_id = c.user_id
    WHERE c.id = @challenge AND c.purpose = N'recovery' AND c.user_id = @owner AND c.external_id = @reference
        AND c.consumed_at IS NOT NULL AND c.superseded_at IS NULL AND c.binding_hash = @browser
        AND c.expires_at > SYSUTCDATETIME() AND g.hash = @token AND g.consumed_at IS NULL
        AND g.expires_at = c.expires_at AND g.binding_hash = @browser AND g.binding_key_version = @browser_version;
    SET @now = SYSUTCDATETIME();
    IF @grant IS NULL OR @expires<=@now OR @current IS NULL OR @current <> @version
        OR NOT EXISTS (SELECT 1 FROM guarded.EligibleAccount(@owner,@now))
    BEGIN
        INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (NULL,N'password.reset',N'failed',N'UNAUTHENTICATED',@now);
        EXEC guarded.WriteReceipt 15, @request_id, @issued_at, @binding, @request, @key_version, 2, N'UNAUTHENTICATED';
        SELECT 1 AS contract_version, 2 AS outcome, N'UNAUTHENTICATED' AS reason;
        RETURN;
    END;
    UPDATE dbo.account_credentials SET hash = @password_hash,version = version + 1,updated_at = @now WHERE user_id = @owner;
    UPDATE dbo.auth_sessions SET revoked_at = @now WHERE user_id = @owner AND revoked_at IS NULL;
    UPDATE dbo.otp_challenges SET superseded_at = @now WHERE user_id = @owner AND purpose IN (N'login',N'recovery')
        AND superseded_at IS NULL AND consumed_at IS NULL;
    UPDATE dbo.recovery_grants SET consumed_at = @now WHERE user_id = @owner AND consumed_at IS NULL;
    UPDATE dbo.auth_rate_windows SET [count] = 0, locked_until = NULL, window_ends_at = @now
        WHERE scope = N'password-mobile' AND key_hash = @mobile_key;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner,N'session.revoke',N'success',NULL,@now), (@owner,N'password.reset',N'success',NULL,@now);
    SET @current += 1;
    EXEC guarded.WriteReceipt 15, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK', @owner, @current;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @owner AS resource_id, @current AS resource_version;
END;
GO
CREATE FUNCTION guarded.CustomerByMobile(@mobile nvarchar(16))
RETURNS TABLE
AS RETURN (
    SELECT id, active FROM dbo.customers WHERE mobile = @mobile
        OR (LEN(@mobile)=13 AND @mobile LIKE N'+989%' AND mobile=N'0'+SUBSTRING(@mobile,4,10))
        OR (LEN(@mobile)=11 AND @mobile LIKE N'09%' AND mobile=N'+98'+SUBSTRING(@mobile,2,10))
);
GO
CREATE PROCEDURE guarded.RetireAccountProofs @user int, @mobile nvarchar(16), @now datetime2(7)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.otp_challenges SET superseded_at=@now WHERE (user_id=@user OR mobile=@mobile)
        AND consumed_at IS NULL AND superseded_at IS NULL;
    UPDATE dbo.recovery_grants SET consumed_at=@now WHERE user_id=@user AND consumed_at IS NULL;
    UPDATE dbo.provisioning_grants SET consumed_at=@now WHERE (user_id=@user OR mobile=@mobile) AND consumed_at IS NULL;
END;
GO
-- GWP-001
CREATE PROCEDURE guarded.ProvisionStaff
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @name nvarchar(100), @mobile nvarchar(16), @role_ids nvarchar(max)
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
    IF EXISTS (SELECT 1 FROM @roles WHERE guarded.WithinRoleCeiling(@actor,id,1)=0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    INSERT dbo.users (account_type_id,name,mobile,status) VALUES (@type,TRIM(@name),@mobile,N'PENDING_ACTIVATION');
    SET @user=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.user_roles (user_id,role_id,granted_by,granted_at) SELECT @user,id,@actor,@now FROM @roles;
    INSERT dbo.account_invitations (user_id,revision,issued_by,issued_at,expires_at,state,reserved_customer)
        VALUES (@user,1,@actor,@now,DATEADD(hour,24,@now),N'CURRENT',0);
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @user,N'account.provisionStaff', N'applied', @now);
    EXEC guarded.WriteReceipt 1, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@user,0;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@user AS resource_id,CONVERT(bigint,0) AS resource_version,1 AS invitation_revision;
END;
GO

-- GWP-002
CREATE PROCEDURE guarded.ProvisionCustomer
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @name nvarchar(100), @mobile nvarchar(16), @reviewed_customer int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 2, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.provisionCustomer', N'accounts.provisionCustomer', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF guarded.ValidMobile(@mobile)=0 OR @name IS NULL OR LEN(TRIM(@name)) NOT BETWEEN 1 AND 100 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile)=13 AND @mobile LIKE N'+989%' THEN N'0'+SUBSTRING(@mobile,4,10) END;
    IF EXISTS (SELECT 1 FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE mobile IN (@mobile,@national)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @type int, @role int, @customer int, @user int, @reserved bit;
    SELECT @type = id FROM dbo.account_types WHERE code=N'CUSTOMER' AND active=1 AND is_system=1;
    SELECT @role = id FROM dbo.roles WHERE code=N'Customer' AND active=1 AND account_type_id=@type;
    IF @role IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @matches int, @active int;
    SELECT @matches=COUNT(*),@customer=MIN(id),@active=MIN(CONVERT(int,active)) FROM guarded.CustomerByMobile(@mobile);
    IF @matches>1 OR (@matches=0 AND @reviewed_customer IS NOT NULL)
        OR (@matches=1 AND (@reviewed_customer IS NULL OR @reviewed_customer<>@customer OR @active<>1
            OR EXISTS (SELECT 1 FROM dbo.users WHERE customer_id=@customer))) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    SET @reserved=0;
    IF @customer IS NULL
    BEGIN
        DECLARE @retail int = (SELECT id FROM dbo.price_lists WHERE code=N'retail');
        IF @retail IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
        INSERT dbo.customers(code,name,mobile,type,[group],active,price_list_id,debt,credit_limit,offer_bps)
        VALUES (N'PF-'+CONVERT(nvarchar(36),@request_id),TRIM(@name),@mobile,N'individual',N'Retail',0,@retail,0,0,0);
        SET @customer=CONVERT(int,SCOPE_IDENTITY());
        SET @reserved=1;
    END;
    INSERT dbo.users (account_type_id,customer_id,name,mobile,status) VALUES (@type,@customer,TRIM(@name),@mobile,N'PENDING_ACTIVATION');
    SET @user=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.user_roles (user_id,role_id,granted_by,granted_at) VALUES (@user,@role,@actor,@now);
    INSERT dbo.account_invitations (user_id,revision,issued_by,issued_at,expires_at,state,reserved_customer)
        VALUES (@user,1,@actor,@now,DATEADD(hour,24,@now),N'CURRENT',@reserved);
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @user,N'account.provisionCustomer', N'applied', @now);
    EXEC guarded.WriteReceipt 2, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@user,0;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@user AS resource_id,CONVERT(bigint,0) AS resource_version,
        @customer AS customer_id,1 AS invitation_revision;
END;
GO

-- GWP-003
CREATE PROCEDURE guarded.RegisterCustomer
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @name nvarchar(100), @mobile nvarchar(16), @reference nvarchar(64), @token varbinary(32), @browser varbinary(32), @password_hash nvarchar(512)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 3, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF guarded.ValidMobile(@mobile)=0 OR @name IS NULL OR LEN(TRIM(@name)) NOT BETWEEN 1 AND 100 OR @password_hash IS NULL OR @password_hash NOT LIKE N'$argon2id$%'
        OR ISNULL(DATALENGTH(@token),0)<>32 OR ISNULL(DATALENGTH(@browser),0)<>32 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @national nvarchar(16) = CASE WHEN LEN(@mobile)=13 AND @mobile LIKE N'+989%' THEN N'0'+SUBSTRING(@mobile,4,10) END;
    IF EXISTS (SELECT 1 FROM dbo.users WITH (UPDLOCK,HOLDLOCK) WHERE mobile IN (@mobile,@national)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @type int, @role int, @customer int, @user int, @reserved bit;
    SELECT @type = id FROM dbo.account_types WHERE code=N'CUSTOMER' AND active=1 AND is_system=1;
    SELECT @role = id FROM dbo.roles WHERE code=N'Customer' AND active=1 AND account_type_id=@type;
    IF @role IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM guarded.CustomerByMobile(@mobile)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @grant int;
    SELECT @grant=g.id FROM dbo.otp_challenges c WITH (UPDLOCK,HOLDLOCK) JOIN dbo.provisioning_grants g WITH (UPDLOCK,HOLDLOCK) ON g.challenge_id=c.id
    WHERE g.hash=@token AND g.mobile=@mobile AND g.purpose=N'registration' AND g.user_id IS NULL AND g.invitation_id IS NULL
        AND g.binding_hash=@browser AND c.external_id=@reference AND c.mobile=@mobile AND c.purpose=g.purpose
        AND c.binding_hash=@browser AND c.consumed_at IS NOT NULL AND c.superseded_at IS NULL
        AND g.consumed_at IS NULL AND g.expires_at>SYSUTCDATETIME();
    IF @grant IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    SET @now=SYSUTCDATETIME();
    IF @customer IS NULL
    BEGIN
        DECLARE @retail int = (SELECT id FROM dbo.price_lists WHERE code=N'retail');
        IF @retail IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
        INSERT dbo.customers(code,name,mobile,type,[group],active,price_list_id,debt,credit_limit,offer_bps)
        VALUES (N'PF-'+CONVERT(nvarchar(36),@request_id),TRIM(@name),@mobile,N'individual',N'Retail',1,@retail,0,0,0);
        SET @customer=CONVERT(int,SCOPE_IDENTITY());
        SET @reserved=1;
    END;
    INSERT dbo.users (account_type_id,customer_id,name,mobile,status,verified_mobile_at)
        VALUES (@type,@customer,TRIM(@name),@mobile,N'ACTIVE',@now);
    SET @user=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.user_roles (user_id,role_id,granted_at) VALUES (@user,@role,@now);
    INSERT dbo.account_credentials (user_id,hash,updated_at) VALUES (@user,@password_hash,@now);
    EXEC guarded.RetireAccountProofs @user,@mobile,@now;
    INSERT dbo.authorization_audit (target_id,action_code,outcome,occurred_at)
        VALUES (@user,N'account.register',N'applied',@now);
    EXEC guarded.WriteReceipt 3, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@user,0;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@user AS resource_id,CONVERT(bigint,0) AS resource_version,@customer AS customer_id;
END;
GO

-- GWP-004
CREATE PROCEDURE guarded.ActivateInvitation
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @target int, @revision int, @reference nvarchar(64), @token varbinary(32), @browser varbinary(32), @password_hash nvarchar(512)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 4, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @password_hash IS NULL OR @password_hash NOT LIKE N'$argon2id$%' OR ISNULL(@target,0)<=0 OR ISNULL(@revision,0)<=0
        OR ISNULL(DATALENGTH(@token),0)<>32 OR ISNULL(DATALENGTH(@browser),0)<>32 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @version bigint,@customer int,@mobile nvarchar(16),@invitation int,@reserved bit,@grant int,@type nvarchar(60);
    SELECT @version=u.version,@customer=u.customer_id,@mobile=u.mobile,@type=t.code
    FROM dbo.users u WITH (UPDLOCK,HOLDLOCK) JOIN dbo.account_types t ON t.id=u.account_type_id WHERE u.id=@target;
    IF @type=N'CUSTOMER' AND ((SELECT COUNT(*) FROM guarded.CustomerByMobile(@mobile))<>1
        OR NOT EXISTS (SELECT 1 FROM guarded.CustomerByMobile(@mobile) WHERE id=@customer)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    SELECT @invitation=id,@reserved=reserved_customer FROM guarded.CurrentInvitation(@target,SYSUTCDATETIME()) WHERE revision=@revision;
    IF @invitation IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    SELECT @grant=g.id FROM dbo.otp_challenges c WITH (UPDLOCK,HOLDLOCK) JOIN dbo.provisioning_grants g WITH (UPDLOCK,HOLDLOCK) ON g.challenge_id=c.id
    WHERE g.hash=@token AND g.purpose=N'activation' AND g.user_id=@target AND g.invitation_id=@invitation AND g.mobile=@mobile
        AND g.binding_hash=@browser AND c.external_id=@reference AND c.binding_hash=@browser AND c.mobile=@mobile
        AND c.purpose=g.purpose AND c.user_id=@target AND c.invitation_id=@invitation
        AND c.consumed_at IS NOT NULL AND c.superseded_at IS NULL AND g.consumed_at IS NULL AND g.expires_at>SYSUTCDATETIME();
    IF @grant IS NULL OR NOT EXISTS (SELECT 1 FROM guarded.CurrentInvitation(@target,SYSUTCDATETIME()) WHERE id=@invitation)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.account_credentials WHERE user_id=@target)
        OR (@type=N'CUSTOMER' AND @reserved=0 AND NOT EXISTS (SELECT 1 FROM dbo.customers WHERE id=@customer AND active=1))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    SET @now=SYSUTCDATETIME();
    IF @type=N'CUSTOMER' AND @reserved=1 UPDATE dbo.customers SET active=1 WHERE id=@customer;
    UPDATE dbo.users SET status=N'ACTIVE',verified_mobile_at=@now,version=version+1 WHERE id=@target;
    INSERT dbo.account_credentials (user_id,hash,updated_at) VALUES (@target,@password_hash,@now);
    UPDATE dbo.account_invitations SET state=N'CONSUMED' WHERE id=@invitation AND state=N'CURRENT';
    EXEC guarded.RetireAccountProofs @target,@mobile,@now;
    INSERT dbo.authorization_audit (target_id,action_code,outcome,occurred_at)
        VALUES (@target,N'account.activate',N'applied',@now);
    SET @version+=1;
    EXEC guarded.WriteReceipt 4, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@version;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@target AS resource_id,@version AS resource_version,@customer AS customer_id;
END;
GO

-- GWP-005
CREATE PROCEDURE guarded.RenameAccount
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint, @name nvarchar(100)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 5, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.update', N'accounts.update', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF @name IS NULL OR LEN(TRIM(@name)) NOT BETWEEN 1 AND 100 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;

    DECLARE @actual bigint, @status nvarchar(24), @type int, @type_code nvarchar(60), @mobile nvarchar(16),
        @customer int, @flag bit, @verified_mobile datetime2(7);
    SELECT @actual=u.version,@status=u.status,@type=u.account_type_id,@type_code=t.code,@mobile=u.mobile,
        @customer=u.customer_id,@flag=u.is_super_admin,@verified_mobile=u.verified_mobile_at
    FROM dbo.users u WITH (UPDLOCK,HOLDLOCK) JOIN dbo.account_types t ON t.id=u.account_type_id
    WHERE u.id=@target AND t.active=1 AND t.is_system=1;
    IF @actual IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF @version IS NULL OR @version<>@actual BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF guarded.CanAffectAccount(@actor,@target)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id
        WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND r.code<>N'Customer'
            AND guarded.WithinRoleCeiling(@actor,r.id,0)=0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    UPDATE dbo.users SET name=TRIM(@name),version=version+1 WHERE id=@target;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @target,N'account.update', N'applied', @now);
    EXEC guarded.WriteReceipt 5, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @target AS resource_id, @actual AS resource_version;
END;
GO

-- GWP-006
CREATE PROCEDURE guarded.RenewInvitation
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint, @revision int
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 6, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.renewInvitation', N'accounts.renewInvitation', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;


    DECLARE @actual bigint, @status nvarchar(24), @type int, @type_code nvarchar(60), @mobile nvarchar(16),
        @customer int, @flag bit, @verified_mobile datetime2(7);
    SELECT @actual=u.version,@status=u.status,@type=u.account_type_id,@type_code=t.code,@mobile=u.mobile,
        @customer=u.customer_id,@flag=u.is_super_admin,@verified_mobile=u.verified_mobile_at
    FROM dbo.users u WITH (UPDLOCK,HOLDLOCK) JOIN dbo.account_types t ON t.id=u.account_type_id
    WHERE u.id=@target AND t.active=1 AND t.is_system=1;
    IF @actual IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF @version IS NULL OR @version<>@actual BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF guarded.CanAffectAccount(@actor,@target)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id
        WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND r.code<>N'Customer'
            AND guarded.WithinRoleCeiling(@actor,r.id,0)=0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.user_roles WHERE user_id=@target AND revoked_at IS NULL)
        OR EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id
            WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND (r.active=0 OR r.account_type_id<>@type)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @invitation int,@reserved bit,@expires datetime2(7);
    SELECT @invitation=id,@reserved=reserved_customer FROM dbo.account_invitations WITH (UPDLOCK,HOLDLOCK)
    WHERE user_id=@target AND state=N'CURRENT' AND revision=@revision AND expires_at<=@now;
    IF @status<>N'PENDING_ACTIVATION' OR @invitation IS NULL OR @revision=2147483647 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF (@type_code=N'STAFF' AND (guarded.StaffAction(@actor,N'account.provisionStaff',N'accounts.provisionStaff',@now)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles WHERE user_id=@target AND revoked_at IS NULL AND guarded.WithinRoleCeiling(@actor,role_id,1)=0)))
        OR (@type_code=N'CUSTOMER' AND (guarded.StaffAction(@actor,N'account.provisionCustomer',N'accounts.provisionCustomer',@now)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND r.code<>N'Customer')))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    UPDATE dbo.account_invitations SET state=N'SUPERSEDED' WHERE id=@invitation;
    EXEC guarded.RetireAccountProofs @target,@mobile,@now;
    SET @revision+=1;
    SET @expires=DATEADD(hour,24,@now);
    INSERT dbo.account_invitations (user_id,revision,issued_by,issued_at,expires_at,state,reserved_customer)
        VALUES (@target,@revision,@actor,@now,@expires,N'CURRENT',@reserved);
    UPDATE dbo.users SET version=version+1 WHERE id=@target;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @target,N'account.renewInvitation', N'applied', @now);
    EXEC guarded.WriteReceipt 6, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@target AS resource_id,@actual AS resource_version,
        @revision AS invitation_revision,@expires AS expires_at;
END;
GO

-- GWP-007
CREATE PROCEDURE guarded.DeactivateAccount
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 7, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.deactivate', N'accounts.deactivate', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;


    DECLARE @actual bigint, @status nvarchar(24), @type int, @type_code nvarchar(60), @mobile nvarchar(16),
        @customer int, @flag bit, @verified_mobile datetime2(7);
    SELECT @actual=u.version,@status=u.status,@type=u.account_type_id,@type_code=t.code,@mobile=u.mobile,
        @customer=u.customer_id,@flag=u.is_super_admin,@verified_mobile=u.verified_mobile_at
    FROM dbo.users u WITH (UPDLOCK,HOLDLOCK) JOIN dbo.account_types t ON t.id=u.account_type_id
    WHERE u.id=@target AND t.active=1 AND t.is_system=1;
    IF @actual IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF @version IS NULL OR @version<>@actual BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF guarded.CanAffectAccount(@actor,@target)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id
        WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND r.code<>N'Customer'
            AND guarded.WithinRoleCeiling(@actor,r.id,0)=0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF @status NOT IN (N'ACTIVE',N'PENDING_ACTIVATION') OR @flag=1 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    UPDATE dbo.users SET status=N'INACTIVE',version=version+1 WHERE id=@target;
    UPDATE dbo.auth_sessions SET revoked_at=@now WHERE user_id=@target AND revoked_at IS NULL;
    UPDATE dbo.account_invitations SET state=N'SUPERSEDED' WHERE user_id=@target AND state=N'CURRENT';
    EXEC guarded.RetireAccountProofs @target,@mobile,@now;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @target,N'account.deactivate', N'applied', @now);
    EXEC guarded.WriteReceipt 7, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @target AS resource_id, @actual AS resource_version;
END;
GO

-- GWP-008
CREATE PROCEDURE guarded.ReactivateAccount
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 8, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.reactivate', N'accounts.reactivate', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;


    DECLARE @actual bigint, @status nvarchar(24), @type int, @type_code nvarchar(60), @mobile nvarchar(16),
        @customer int, @flag bit, @verified_mobile datetime2(7);
    SELECT @actual=u.version,@status=u.status,@type=u.account_type_id,@type_code=t.code,@mobile=u.mobile,
        @customer=u.customer_id,@flag=u.is_super_admin,@verified_mobile=u.verified_mobile_at
    FROM dbo.users u WITH (UPDLOCK,HOLDLOCK) JOIN dbo.account_types t ON t.id=u.account_type_id
    WHERE u.id=@target AND t.active=1 AND t.is_system=1;
    IF @actual IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF @version IS NULL OR @version<>@actual BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF guarded.CanAffectAccount(@actor,@target)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id
        WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND r.code<>N'Customer'
            AND guarded.WithinRoleCeiling(@actor,r.id,0)=0) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.user_roles WHERE user_id=@target AND revoked_at IS NULL)
        OR EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id
            WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND (r.active=0 OR r.account_type_id<>@type)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF @status<>N'INACTIVE' OR @verified_mobile IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.account_credentials WHERE user_id=@target)
        OR (@type_code=N'CUSTOMER' AND ((SELECT COUNT(*) FROM guarded.CustomerByMobile(@mobile))<>1
            OR NOT EXISTS (SELECT 1 FROM guarded.CustomerByMobile(@mobile) WHERE id=@customer AND active=1))) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    UPDATE dbo.users SET status=N'ACTIVE',version=version+1 WHERE id=@target;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @target,N'account.reactivate', N'applied', @now);
    EXEC guarded.WriteReceipt 8, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @target AS resource_id, @actual AS resource_version;
END;
GO
-- GWP-018
CREATE PROCEDURE guarded.CreateRole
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

-- GWP-019
CREATE PROCEDURE guarded.EditRoleMetadata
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

-- GWP-020
CREATE PROCEDURE guarded.DeactivateRole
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
            WHERE a.is_super_admin=1 AND r.id<>@role)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    UPDATE dbo.roles SET active=0 WHERE id=@role;
    INSERT dbo.authorization_audit (actor_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,N'role.deactivate',N'applied',@now,
        (SELECT @role AS resourceId, CAST(1 AS bit) AS [before.active], CAST(0 AS bit) AS [after.active]
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 20, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@role;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@role AS resource_id;
END;
GO

-- GWP-021
CREATE PROCEDURE guarded.ChangeUserRoleAssignment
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
    IF @grant=1 AND NOT EXISTS (
        SELECT 1 FROM dbo.users u JOIN dbo.account_types t ON t.id=u.account_type_id
        JOIN dbo.roles r ON r.id=@role AND r.account_type_id=t.id AND r.active=1
        CROSS APPLY guarded.EligibleAccount(u.id,@now) a
        WHERE u.id=@target AND t.active=1 AND t.is_system=1 AND t.code IN (N'STAFF',N'CUSTOMER'))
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

-- GWP-022
CREATE PROCEDURE guarded.ChangeRolePermissionAssignment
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

-- GWP-023
CREATE PROCEDURE guarded.SetSuperAdminFlag
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint, @value bit
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 23, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.superAdminUpdate', N'accounts.superAdmin.manage', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;

    IF @value IS NULL OR @version IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @current bit,@actual bigint;
    SELECT @current=u.is_super_admin,@actual=u.version FROM dbo.users u WITH (UPDLOCK,HOLDLOCK)
    CROSS APPLY guarded.EligibleAccount(u.id,@now) a WHERE u.id=@target AND a.type_code=N'STAFF';
    IF @actual IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
    IF @version<>@actual OR @current=@value BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF @value=0 AND NOT EXISTS (
        SELECT 1 FROM dbo.users u CROSS APPLY guarded.EligibleAccount(u.id,@now) a
        WHERE u.id<>@target AND a.type_code=N'STAFF' AND a.is_super_admin=1) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    UPDATE dbo.users SET is_super_admin=@value,version=version+1 WHERE id=@target;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,@target,N'account.superAdminUpdate',N'applied',@now,
        (SELECT @current AS [before.isSuperAdmin], @value AS [after.isSuperAdmin] FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC guarded.WriteReceipt 23, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@target AS resource_id,@actual AS resource_version;
END;
GO

-- GWP-024
CREATE PROCEDURE guarded.RecordVerifiedRejection
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64), @original_id smallint, @action nvarchar(100), @reason nvarchar(24)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @reason IS NULL OR @reason NOT IN (N'INVALID_INPUT',N'UNAUTHENTICATED',N'FORBIDDEN',N'NOT_FOUND',N'CONFLICT',N'EXPIRED')
        OR @action IS NULL OR NOT EXISTS (
        SELECT 1 FROM (VALUES (1,N'account.provisionStaff'),(2,N'account.provisionCustomer'),(5,N'account.update'),
            (6,N'account.renewInvitation'),(7,N'account.deactivate'),(8,N'account.reactivate'),(18,N'role.create'),
            (19,N'role.update'),(20,N'role.deactivate'),(21,N'assignment.userRoleGrant'),(21,N'assignment.userRoleRevoke'),
            (22,N'assignment.rolePermissionGrant'),(22,N'assignment.rolePermissionRevoke'),(23,N'account.superAdminUpdate')) actions(id,code)
        WHERE id=@original_id AND code=@action COLLATE Latin1_General_100_BIN2) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @handled bit,@audit int;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES (@actor,@action,N'rejected',@now,N'{"reason":"'+@reason+N'"}');
    SET @audit=CONVERT(int,SCOPE_IDENTITY());
    EXEC guarded.WriteReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,3,@reason;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@audit AS audit_id;
END;
GO

-- GWP-025
CREATE PROCEDURE guarded.ReadOperationReceipt
    @request_id uniqueidentifier, @issued_at datetime2(7), @original_id smallint, @binding varbinary(32), @request varbinary(32), @key_version smallint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
END;
GO

IF XACT_STATE() <> 1 OR @@TRANCOUNT <> 1 THROW 51305, 'ADR-26 migration transaction is invalid.', 1;
COMMIT TRANSACTION;
GO
