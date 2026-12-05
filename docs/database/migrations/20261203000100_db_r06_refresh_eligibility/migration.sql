-- DB-R06-F02. Execute only through the approved owner SQLCMD sequence.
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
IF OBJECT_ID(N'dbo._prisma_migrations',N'U') IS NULL OR OBJECT_ID(N'guarded.RotateRefresh',N'P') IS NULL
    THROW 51400, 'The reconciled ADR-26 package is required.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 2
   OR NOT EXISTS (
        SELECT 1 FROM dbo._prisma_migrations
        WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'20261201000100_db001_initial'
          AND checksum COLLATE Latin1_General_100_BIN2 = N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'
          AND finished_at IS NOT NULL AND rolled_back_at IS NULL
   )
   OR NOT EXISTS (
        SELECT 1 FROM dbo._prisma_migrations
        WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'20261202000100_adr26_guarded_writes'
          AND checksum COLLATE Latin1_General_100_BIN2 = N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'
          AND finished_at IS NOT NULL AND rolled_back_at IS NULL
   )
    THROW 51401, 'Expected exactly two reconciled migrations with approved checksums.', 1;
BEGIN TRANSACTION;
GO
ALTER PROCEDURE guarded.RotateRefresh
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
        END
        ELSE
        BEGIN
            UPDATE dbo.auth_sessions SET revoked_at = @now
            WHERE id = @session AND user_id = @owner AND revoked_at IS NULL;
            INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
            VALUES (@owner,N'session.revoke',N'success',NULL,@now);
        END;
    END;
    INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at) VALUES (@owner, N'session.refresh', N'failed', @reason, @now);
    EXEC guarded.WriteReceipt 16, @request_id, @issued_at, @binding, @request, @key_version, 2, @reason;
    SELECT 1 AS contract_version, 2 AS outcome, @reason AS reason;
END;
GO

IF XACT_STATE() <> 1 OR @@TRANCOUNT <> 1 THROW 51402, 'Refresh eligibility migration transaction is invalid.', 1;
COMMIT TRANSACTION;
GO
