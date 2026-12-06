:ON ERROR EXIT
-- Offline package. Separate guarded-procedure execution approval required.
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF @@TRANCOUNT <> 0 OR COALESCE(TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')), 0) <> 16
   OR ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR COALESCE(TRY_CONVERT(bigint, SERVERPROPERTY('EditionID')), 0) NOT IN (-2117995310, 1804890536, 1872460670)
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'MLW_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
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
    THROW 51500, 'Unapproved MULTILINGUAL-001 migration session or target.', 1;
IF OBJECT_ID(N'dbo._prisma_migrations',N'U') IS NULL OR COL_LENGTH(N'dbo.roles',N'title_fa') <> 320 OR COL_LENGTH(N'dbo.roles',N'title_en') <> 320 OR COL_LENGTH(N'dbo.roles',N'title_fa') IS NULL OR COL_LENGTH(N'dbo.roles',N'title_en') IS NULL
    THROW 51520, 'Verified multilingual schema and history are required.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 4 OR EXISTS (SELECT 1 FROM (VALUES
    (N'20261201000100_db001_initial', N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
    (N'20261202000100_adr26_guarded_writes', N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
    (N'20261203000100_db_r06_refresh_eligibility', N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a'),
    (N'20261206000100_multilingual_titles', N'773d3b203df58cd6971ad2701c666cc9f44eb741c1595c4bab1606e3d409291d')
) expected(name, checksum) WHERE NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations m
 WHERE m.migration_name COLLATE Latin1_General_100_BIN2=expected.name COLLATE Latin1_General_100_BIN2 AND m.checksum COLLATE Latin1_General_100_BIN2=expected.checksum COLLATE Latin1_General_100_BIN2
 AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL)) THROW 51521, 'Expected exactly four approved migration history rows.', 1;
IF (SELECT COUNT(*) FROM sys.parameters WHERE object_id = OBJECT_ID(N'guarded.CreateRole', N'P')) <> 12
   OR (SELECT COUNT(*) FROM sys.parameters WHERE object_id = OBJECT_ID(N'guarded.EditRoleMetadata', N'P')) <> 15
    THROW 51523, 'Expected both original guarded role procedure signatures.', 1;

BEGIN TRANSACTION;
GO
-- GWP-018
ALTER PROCEDURE guarded.CreateRole
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @code nvarchar(60), @account_type int, @label nvarchar(100), @normalized nvarchar(300), @description nvarchar(400),
    @title_fa nvarchar(max) = NULL, @title_en nvarchar(max) = NULL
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

    DECLARE @spaces nvarchar(32) = NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF NOT ((@title_fa IS NULL OR (DATALENGTH(@title_fa) BETWEEN 2 AND 320 AND CONVERT(varbinary(320),@title_fa) = CONVERT(varbinary(320),LOWER(TRIM(@spaces FROM @title_fa COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)) AND DATALENGTH(@title_fa) = DATALENGTH(LOWER(TRIM(@spaces FROM @title_fa COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)))) AND (@title_en IS NULL OR (DATALENGTH(@title_en) BETWEEN 2 AND 320 AND CONVERT(varbinary(320),@title_en) = CONVERT(varbinary(320),LOWER(TRIM(@spaces FROM @title_en COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)) AND DATALENGTH(@title_en) = DATALENGTH(LOWER(TRIM(@spaces FROM @title_en COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)))))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @role int;
    IF @label IS NULL OR LEN(TRIM(@label)) NOT BETWEEN 1 AND 100 OR @description IS NULL OR NULLIF(@normalized,N'') IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE normalized_name=@normalized AND (@role IS NULL OR id<>@role)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF @code IS NULL OR LEN(@code) NOT BETWEEN 1 AND 60
        OR @code COLLATE Latin1_General_100_BIN2 LIKE N'%[^A-Za-z0-9._-]%'
        OR NOT EXISTS (SELECT 1 FROM dbo.account_types WHERE id=@account_type AND active=1 AND is_system=1 AND code IN (N'STAFF',N'CUSTOMER'))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE code COLLATE Latin1_General_100_CI_AS_SC=@code) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    INSERT dbo.roles (code,label,normalized_name,description,account_type_id,title_fa,title_en)
    VALUES (@code,TRIM(@label),@normalized,@description,@account_type,@title_fa,@title_en);
    SET @role=CONVERT(int,SCOPE_IDENTITY());
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,NULL,N'role.create',N'applied',@now,
        (SELECT @role AS resourceId, @title_fa AS [after.titleFa], @title_en AS [after.titleEn]
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC guarded.WriteReceipt 18, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@role;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@role AS resource_id;
END;
GO

-- GWP-019
ALTER PROCEDURE guarded.EditRoleMetadata
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @role int, @expected_active bit, @expected_label nvarchar(100), @expected_normalized nvarchar(300),
    @expected_description nvarchar(400), @label nvarchar(100), @normalized nvarchar(300), @description nvarchar(400),
    @set_fa bit = 0, @title_fa nvarchar(max) = NULL, @expected_fa nvarchar(max) = NULL,
    @set_en bit = 0, @title_en nvarchar(max) = NULL, @expected_en nvarchar(max) = NULL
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
    DECLARE @spaces nvarchar(32) = NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF NOT ((@title_fa IS NULL OR (DATALENGTH(@title_fa) BETWEEN 2 AND 320 AND CONVERT(varbinary(320),@title_fa) = CONVERT(varbinary(320),LOWER(TRIM(@spaces FROM @title_fa COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)) AND DATALENGTH(@title_fa) = DATALENGTH(LOWER(TRIM(@spaces FROM @title_fa COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)))) AND (@title_en IS NULL OR (DATALENGTH(@title_en) BETWEEN 2 AND 320 AND CONVERT(varbinary(320),@title_en) = CONVERT(varbinary(320),LOWER(TRIM(@spaces FROM @title_en COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)) AND DATALENGTH(@title_en) = DATALENGTH(LOWER(TRIM(@spaces FROM @title_en COLLATE Latin1_General_100_BIN2) COLLATE Latin1_General_100_CI_AS_SC)))))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF @set_fa IS NULL OR @set_en IS NULL OR COALESCE(DATALENGTH(@expected_fa),0)>320
        OR COALESCE(DATALENGTH(@expected_en),0)>320
        OR (@set_fa=0 AND @title_fa IS NOT NULL) OR (@set_en=0 AND @title_en IS NOT NULL)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF @label IS NULL OR LEN(TRIM(@label)) NOT BETWEEN 1 AND 100 OR @description IS NULL OR NULLIF(@normalized,N'') IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    IF EXISTS (SELECT 1 FROM dbo.roles WHERE normalized_name=@normalized AND (@role IS NULL OR id<>@role)) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE id=@role AND active=@expected_active
        AND label COLLATE Latin1_General_100_BIN2=@expected_label AND DATALENGTH(label)=DATALENGTH(@expected_label)
        AND normalized_name=@expected_normalized AND DATALENGTH(normalized_name)=DATALENGTH(@expected_normalized)
        AND description COLLATE Latin1_General_100_BIN2=@expected_description AND DATALENGTH(description)=DATALENGTH(@expected_description)
        AND ((@set_fa=0 AND @set_en=0) OR (((title_fa IS NULL AND @expected_fa IS NULL) OR (CONVERT(varbinary(320),title_fa) = CONVERT(varbinary(320),@expected_fa) AND DATALENGTH(title_fa) = DATALENGTH(@expected_fa))) AND ((title_en IS NULL AND @expected_en IS NULL) OR (CONVERT(varbinary(320),title_en) = CONVERT(varbinary(320),@expected_en) AND DATALENGTH(title_en) = DATALENGTH(@expected_en))))))
    BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    DECLARE @before_fa nvarchar(160), @before_en nvarchar(160);
    SELECT @before_fa=title_fa, @before_en=title_en FROM dbo.roles WHERE id=@role;
    UPDATE dbo.roles SET label=TRIM(@label),normalized_name=@normalized,description=@description,
        title_fa=CASE WHEN @set_fa=1 THEN @title_fa ELSE title_fa END,
        title_en=CASE WHEN @set_en=1 THEN @title_en ELSE title_en END WHERE id=@role;
    INSERT dbo.authorization_audit (actor_id, action_code, outcome, occurred_at, safe_delta)
    SELECT @actor,N'role.update',N'applied',@now,
        (SELECT @role AS resourceId, @expected_active AS [before.active],
            @before_fa AS [before.titleFa], @before_en AS [before.titleEn],
            @expected_active AS [after.active],
            CASE WHEN @set_fa=1 THEN @title_fa ELSE @before_fa END AS [after.titleFa],
            CASE WHEN @set_en=1 THEN @title_en ELSE @before_en END AS [after.titleEn]
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
    EXEC guarded.WriteReceipt 19, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@role;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@role AS resource_id;
END;
GO

IF @@TRANCOUNT <> 1 OR XACT_STATE() <> 1 THROW 51522, 'Unexpected role write deployment transaction.', 1;
COMMIT TRANSACTION;
GO
