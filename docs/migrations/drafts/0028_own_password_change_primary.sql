-- Offline draft. Separate approval and a verified recovery checkpoint are required before execution.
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
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'AUTH_PASSWORD_approved_target')), N'')
      COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
       AND (net_transport = N'Shared memory' OR (net_transport = N'TCP' AND encrypt_option = N'TRUE')))
   OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID()
       AND (compatibility_level <> 160 OR is_db_chaining_on = 1 OR is_trustworthy_on = 1))
   OR EXISTS (SELECT 1 FROM sys.configurations WHERE name = N'cross db ownership chaining' AND value_in_use <> 0)
    THROW 51770, 'Unapproved own-password deployment target or session.', 1;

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
        WHERE m.migration_name COLLATE Latin1_General_100_BIN2 = e.name COLLATE Latin1_General_100_BIN2
          AND m.checksum COLLATE Latin1_General_100_BIN2 = e.checksum COLLATE Latin1_General_100_BIN2
          AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL))
   OR COL_LENGTH(N'dbo.users', N'status_id') IS NOT NULL
   OR COL_LENGTH(N'dbo.customers', N'status_id') IS NULL
   OR OBJECT_ID(N'guarded.RestorePendingActivation', N'P') IS NULL
   OR OBJECT_ID(N'guarded.NavigationMenuCandidates', N'V') IS NULL
   OR OBJECT_ID(N'guarded.ReadOwnPasswordVerifier', N'P') IS NOT NULL
   OR OBJECT_ID(N'guarded.CompleteOwnPasswordChange', N'P') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') IS NULL
   OR NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_guarded_receipt_procedure'
       AND parent_object_id = OBJECT_ID(N'dbo.guarded_operation_receipts', N'U') AND is_disabled = 0
       AND is_not_trusted = 0 AND CHARINDEX(N'(26)', definition) > 0 AND CHARINDEX(N'(27)', definition) = 0)
    THROW 51771, 'Unexpected own-password deployment baseline.', 1;

ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure
    CHECK (procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11, 12, 26, 27) OR procedure_id BETWEEN 14 AND 23);
GO

-- GWP-027 verifier stage. The caller retains the exclusive transaction lock through completion.
CREATE PROCEDURE guarded.ReadOwnPasswordVerifier
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @session nvarchar(64), @token_expires_at datetime2(7), @source_key varbinary(32), @account_key varbinary(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 27, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    IF ISNULL(@actor, 0) <= 0 OR NULLIF(@session, N'') IS NULL OR @token_expires_at IS NULL
        OR ISNULL(DATALENGTH(@source_key), 0) <> 32 OR ISNULL(DATALENGTH(@account_key), 0) <> 32
    BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;

    DECLARE @now datetime2(7) = SYSUTCDATETIME(), @owner int, @version bigint, @hash nvarchar(512),
        @allowed bit = 0, @reason nvarchar(24) = N'UNAUTHENTICATED';
    IF @token_expires_at > @now
    BEGIN
        SELECT @owner = a.id, @version = c.version, @hash = c.hash
        FROM dbo.auth_sessions s
        CROSS APPLY guarded.EligibleAccount(s.user_id, @now) a
        LEFT JOIN dbo.account_credentials c ON c.user_id = a.id
        WHERE s.external_id = @session AND s.user_id = @actor AND s.revoked_at IS NULL AND s.expires_at > @now;
    END;
    IF @owner IS NOT NULL
    BEGIN
        EXEC guarded.ChargeWindow N'password-change-source', @source_key, 60, @now, @allowed OUTPUT;
        IF @allowed = 1
            EXEC guarded.ChargeWindow N'password-change-account', @account_key, 5, @now, @allowed OUTPUT;
        IF @allowed = 0 SET @reason = N'RATE_LIMITED';
        ELSE IF @hash IS NOT NULL AND @version IS NOT NULL
        BEGIN
            SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason,
                @owner AS resource_id, @version AS resource_version, @hash AS verifier;
            RETURN;
        END
        ELSE SET @reason = N'CREDENTIAL_MISMATCH';
    END;
    DECLARE @receipt_reason nvarchar(24) = CASE WHEN @reason = N'RATE_LIMITED' THEN @reason ELSE N'UNAUTHENTICATED' END;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
        VALUES (@owner,N'password.change',CASE WHEN @allowed = 0 AND @owner IS NOT NULL THEN N'limited' ELSE N'failed' END,@reason,@now);
    EXEC guarded.WriteReceipt 27, @request_id, @issued_at, @binding, @request, @key_version, 2, @receipt_reason;
    SELECT 1 AS contract_version, 2 AS outcome, @reason AS reason;
END;
GO

-- GWP-027 completion stage. The protected verifier result is supplied only by the trusted application.
CREATE PROCEDURE guarded.CompleteOwnPasswordChange
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @session nvarchar(64), @token_expires_at datetime2(7), @version bigint, @verified bit, @password_hash nvarchar(512)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 27, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    IF ISNULL(@actor, 0) <= 0 OR NULLIF(@session, N'') IS NULL OR @token_expires_at IS NULL
        OR ISNULL(@version, -1) < 0 OR @verified IS NULL
        OR (@verified = 1 AND (@password_hash IS NULL OR @password_hash NOT LIKE N'$argon2id$%'))
        OR (@verified = 0 AND @password_hash IS NOT NULL)
    BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;

    DECLARE @now datetime2(7) = SYSUTCDATETIME(), @owner int, @current_version bigint;
    IF @token_expires_at > @now
    BEGIN
        SELECT @owner = a.id, @current_version = c.version
        FROM dbo.auth_sessions s
        CROSS APPLY guarded.EligibleAccount(s.user_id, @now) a
        JOIN dbo.account_credentials c WITH (UPDLOCK, HOLDLOCK) ON c.user_id = a.id
        WHERE s.external_id = @session AND s.user_id = @actor AND s.revoked_at IS NULL AND s.expires_at > @now;
    END;
    IF @owner IS NULL OR @current_version <> @version OR @verified = 0
    BEGIN
        DECLARE @reason nvarchar(24) = CASE WHEN @owner IS NOT NULL AND @current_version = @version AND @verified = 0
            THEN N'CREDENTIAL_MISMATCH' ELSE N'UNAUTHENTICATED' END;
        INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
            VALUES (@owner,N'password.change',N'failed',@reason,@now);
        EXEC guarded.WriteReceipt 27, @request_id, @issued_at, @binding, @request, @key_version, 2, N'UNAUTHENTICATED';
        SELECT 1 AS contract_version, 2 AS outcome, @reason AS reason;
        RETURN;
    END;

    UPDATE dbo.account_credentials SET hash = @password_hash, version = version + 1, updated_at = @now
        WHERE user_id = @owner AND version = @version;
    IF @@ROWCOUNT <> 1 THROW 51772, 'Password version write did not affect exactly one credential.', 1;
    UPDATE dbo.auth_sessions SET revoked_at = @now WHERE user_id = @owner AND revoked_at IS NULL;
    UPDATE dbo.otp_challenges SET superseded_at = @now WHERE user_id = @owner AND purpose IN (N'login', N'recovery')
        AND superseded_at IS NULL AND consumed_at IS NULL;
    UPDATE dbo.recovery_grants SET consumed_at = @now WHERE user_id = @owner AND consumed_at IS NULL;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
        VALUES (@owner,N'session.revoke',N'success',NULL,@now), (@owner,N'password.change',N'success',NULL,@now);
    SET @current_version += 1;
    EXEC guarded.WriteReceipt 27, @request_id, @issued_at, @binding, @request, @key_version, 1, N'OK', @owner, @current_version;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @owner AS resource_id, @current_version AS resource_version;
END;
GO

-- Preserve the existing reconciliation behavior and add only GWP-027.
ALTER PROCEDURE guarded.ReadOperationReceipt
    @request_id uniqueidentifier, @issued_at datetime2(7), @original_id smallint, @binding varbinary(32), @request varbinary(32), @key_version smallint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
END;
GO

GRANT EXECUTE ON OBJECT::guarded.ReadOwnPasswordVerifier TO [ProductFlow_GuardedExecutor];
GRANT EXECUTE ON OBJECT::guarded.CompleteOwnPasswordChange TO [ProductFlow_GuardedExecutor];
IF XACT_STATE() <> 1 OR @@TRANCOUNT <> 1 THROW 51773, 'Own-password deployment transaction is invalid.', 1;
COMMIT TRANSACTION;
GO
