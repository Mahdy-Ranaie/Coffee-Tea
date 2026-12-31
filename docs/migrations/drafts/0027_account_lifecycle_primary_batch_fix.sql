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
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'ACC_EXT_primary_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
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
    THROW 51580, 'Unapproved ACC-EXT isolated owner session or target.', 1;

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
    OR COL_LENGTH(N'dbo.menus',N'account_type_id') IS NULL
    OR COL_LENGTH(N'dbo.users',N'email') IS NOT NULL
    OR COL_LENGTH(N'dbo.users',N'activation_method') IS NOT NULL
    OR OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NOT NULL
    OR OBJECT_ID(N'guarded.AccountExtensionDetails',N'V') IS NOT NULL
    OR OBJECT_ID(N'guarded.AssistedActivationMenu',N'V') IS NOT NULL
    OR OBJECT_ID(N'guarded.NavigationMenuCandidates',N'V') IS NOT NULL
    OR DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') IS NULL
    OR DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') IS NULL
    OR EXISTS (SELECT 1 FROM dbo.permissions WHERE code=N'accounts.activateAssisted')
    OR EXISTS (SELECT 1 FROM dbo.trusted_actions WHERE code IN
        (N'account.authorizeAssistedActivation',N'account.restorePendingActivation'))
    OR EXISTS (SELECT 1 FROM dbo.action_endpoints WHERE entry_key IN
        (N'acc-ext.assisted.post',N'acc-ext.restore.post'))
    OR EXISTS (SELECT 1 FROM dbo.menus WHERE code=N'staff.accounts.activateAssisted')
    OR CHARINDEX(N'status_id', ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.CustomerByMobile',N'IF')),N''))=0
    OR CHARINDEX(N'status_id', ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ProvisionCustomer',N'P')),N''))=0
    OR CHARINDEX(N'status_id', ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.RegisterCustomer',N'P')),N''))=0
    OR CHARINDEX(N'status_id', ISNULL(OBJECT_DEFINITION(OBJECT_ID(N'guarded.ActivateInvitation',N'P')),N''))=0
    THROW 51681, 'Primary baseline or package dependency did not match.', 1;

ALTER TABLE dbo.users ADD email nvarchar(254) NULL,
    activation_method nvarchar(8) COLLATE Latin1_General_100_BIN2 NULL;
GO
ALTER TABLE dbo.users WITH CHECK ADD CONSTRAINT CK_users_activation_method
    CHECK (activation_method IS NULL OR activation_method IN (N'OTP',N'ASSISTED'));
ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure
    CHECK (procedure_id BETWEEN 1 AND 8 OR procedure_id IN (11,12,26) OR procedure_id BETWEEN 14 AND 23);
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

ALTER PROCEDURE guarded.ProvisionCustomer
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @name nvarchar(100), @mobile nvarchar(16), @reviewed_customer int = NULL, @email nvarchar(254) = NULL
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
        INSERT dbo.customers(code,name,mobile,type,[group],status_id,price_list_id,debt,credit_limit,offer_bps)
        VALUES (N'PF-'+CONVERT(nvarchar(36),@request_id),TRIM(@name),@mobile,N'individual',N'Retail',2,@retail,0,0,0);
        SET @customer=CONVERT(int,SCOPE_IDENTITY());
        SET @reserved=1;
    END;
    INSERT dbo.users (account_type_id,customer_id,name,mobile,email,status) VALUES (@type,@customer,TRIM(@name),@mobile,@email,N'PENDING_ACTIVATION');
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

ALTER PROCEDURE guarded.RegisterCustomer
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @name nvarchar(100), @mobile nvarchar(16), @reference nvarchar(64), @token varbinary(32), @browser varbinary(32), @password_hash nvarchar(512), @email nvarchar(254) = NULL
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
        INSERT dbo.customers(code,name,mobile,type,[group],status_id,price_list_id,debt,credit_limit,offer_bps)
        VALUES (N'PF-'+CONVERT(nvarchar(36),@request_id),TRIM(@name),@mobile,N'individual',N'Retail',1,@retail,0,0,0);
        SET @customer=CONVERT(int,SCOPE_IDENTITY());
        SET @reserved=1;
    END;
    INSERT dbo.users (account_type_id,customer_id,name,mobile,email,status,verified_mobile_at,activation_method)
        VALUES (@type,@customer,TRIM(@name),@mobile,@email,N'ACTIVE',@now,N'OTP');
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

ALTER PROCEDURE guarded.ActivateInvitation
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
        OR (@type=N'CUSTOMER' AND @reserved=0 AND NOT EXISTS (SELECT 1 FROM dbo.customers WHERE id=@customer AND status_id=1))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    SET @now=SYSUTCDATETIME();
    IF @type=N'CUSTOMER' AND @reserved=1 UPDATE dbo.customers SET status_id=1 WHERE id=@customer;
    UPDATE dbo.users SET status=N'ACTIVE',verified_mobile_at=@now,activation_method=N'OTP',version=version+1 WHERE id=@target;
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

ALTER PROCEDURE guarded.RenameAccount
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint, @name nvarchar(100), @set_email bit = 0, @email nvarchar(254) = NULL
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
    UPDATE dbo.users SET name=TRIM(@name),email=CASE WHEN @set_email=1 THEN @email ELSE email END,version=version+1 WHERE id=@target;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @target,N'account.update', N'applied', @now);
    EXEC guarded.WriteReceipt 5, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version, 1 AS outcome, N'OK' AS reason, @target AS resource_id, @actual AS resource_version;
END;
GO

ALTER PROCEDURE guarded.IssueChallenge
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
                AND EXISTS (SELECT 1 FROM dbo.users WHERE id=@user AND verified_mobile_at IS NOT NULL)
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

ALTER PROCEDURE guarded.VerifyChallenge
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
                AND EXISTS (SELECT 1 FROM guarded.EligibleAccount(@account,@now))
                AND EXISTS (SELECT 1 FROM dbo.users WHERE id=@account AND verified_mobile_at IS NOT NULL)))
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

ALTER PROCEDURE guarded.ReadChallengeVerifier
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
        WHERE EXISTS (SELECT 1 FROM dbo.users WHERE id=g.user_id AND verified_mobile_at IS NOT NULL)
            AND g.hash=@recovery_token AND g.binding_hash=@browser AND g.binding_key_version=@browser_version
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
        AND consumed_at IS NULL AND superseded_at IS NULL AND c.expires_at > @now AND c.attempts < 5
        AND (@purpose NOT IN (N'login',N'recovery') OR EXISTS (
            SELECT 1 FROM dbo.users WHERE id=c.user_id AND id=@account AND verified_mobile_at IS NOT NULL));
    IF @challenge_id IS NULL BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'UNAUTHENTICATED' AS reason; RETURN; END;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@challenge_id AS challenge_id,@user_id AS user_id,
        @invitation_id AS invitation_id,@invitation_revision AS invitation_revision,@key_id AS key_id,
        @otp_verifier AS verifier,@expires_at AS expires_at,@attempts AS attempts;
END;
GO

ALTER PROCEDURE guarded.ReplaceRecoveredCredential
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
        OR NOT EXISTS (SELECT 1 FROM dbo.users WHERE id=@owner AND verified_mobile_at IS NOT NULL)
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

ALTER PROCEDURE guarded.RecordVerifiedRejection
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
            (6,N'account.renewInvitation'),(7,N'account.deactivate'),(8,N'account.reactivate'),(26,N'account.restorePendingActivation'),(18,N'role.create'),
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

ALTER PROCEDURE guarded.ReadOperationReceipt
    @request_id uniqueidentifier, @issued_at datetime2(7), @original_id smallint, @binding varbinary(32), @request varbinary(32), @key_version smallint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,26) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'NOT_FOUND' AS reason; RETURN; END;
END;
GO

CREATE PROCEDURE guarded.RestorePendingActivation
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @target int, @version bigint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 26, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now)
        OR guarded.StaffAction(@actor, N'staff.enter', N'staff.access', @now) = 0
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    IF guarded.StaffAction(@actor, N'account.restorePendingActivation', N'accounts.reactivate', @now) = 0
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
    DECLARE @revision int, @reserved bit, @expires datetime2(7);
    SELECT TOP (1) @revision=revision,@reserved=reserved_customer
    FROM dbo.account_invitations WITH (UPDLOCK,HOLDLOCK)
    WHERE user_id=@target AND state=N'SUPERSEDED' ORDER BY revision DESC;
    IF @status<>N'INACTIVE' OR @flag=1 OR @verified_mobile IS NOT NULL OR @revision IS NULL OR @revision=2147483647
        OR EXISTS (SELECT 1 FROM dbo.users WHERE id=@target AND activation_method IS NOT NULL)
        OR EXISTS (SELECT 1 FROM dbo.account_credentials WHERE user_id=@target)
        OR EXISTS (SELECT 1 FROM dbo.account_invitations WHERE user_id=@target AND (state<>N'SUPERSEDED' OR revision>@revision))
        OR (@type_code=N'CUSTOMER' AND ((SELECT COUNT(*) FROM guarded.CustomerByMobile(@mobile))<>1
            OR NOT EXISTS (SELECT 1 FROM guarded.CustomerByMobile(@mobile) WHERE id=@customer AND active=1-@reserved)))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'CONFLICT' AS reason; RETURN; END;
    IF (@type_code=N'STAFF' AND (guarded.StaffAction(@actor,N'account.provisionStaff',N'accounts.provisionStaff',@now)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles WHERE user_id=@target AND revoked_at IS NULL AND guarded.WithinRoleCeiling(@actor,role_id,1)=0)))
        OR (@type_code=N'CUSTOMER' AND (guarded.StaffAction(@actor,N'account.provisionCustomer',N'accounts.provisionCustomer',@now)=0 OR EXISTS (
        SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id=ur.role_id WHERE ur.user_id=@target AND ur.revoked_at IS NULL AND r.code<>N'Customer')))
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'FORBIDDEN' AS reason; RETURN; END;
    EXEC guarded.RetireAccountProofs @target,@mobile,@now;
    SET @revision+=1;
    SET @expires=DATEADD(hour,24,@now);
    INSERT dbo.account_invitations (user_id,revision,issued_by,issued_at,expires_at,state,reserved_customer)
        VALUES (@target,@revision,@actor,@now,@expires,N'CURRENT',@reserved);
    UPDATE dbo.users SET status=N'PENDING_ACTIVATION',version=version+1 WHERE id=@target;
    SET @actual+=1;
    INSERT dbo.authorization_audit (actor_id, target_id, action_code, outcome, occurred_at) VALUES (@actor, @target,N'account.restorePendingActivation', N'applied', @now);
    EXEC guarded.WriteReceipt 26, @request_id, @issued_at, @binding, @request, @key_version, 1,N'OK',@target,@actual;
    SELECT 1 AS contract_version,1 AS outcome,N'OK' AS reason,@target AS resource_id,@actual AS resource_version,
        @revision AS invitation_revision,@expires AS expires_at;
END;
GO

CREATE VIEW guarded.AccountExtensionDetails
AS
    SELECT u.id AS account_id, u.email,
        CONVERT(bit, CASE WHEN u.status=N'INACTIVE' AND u.is_super_admin=0
            AND u.verified_mobile_at IS NULL AND u.activation_method IS NULL
            AND NOT EXISTS (SELECT 1 FROM dbo.account_credentials c WHERE c.user_id=u.id)
            AND EXISTS (SELECT 1 FROM dbo.account_invitations i WHERE i.user_id=u.id AND i.state=N'SUPERSEDED')
            AND NOT EXISTS (SELECT 1 FROM dbo.account_invitations i WHERE i.user_id=u.id AND i.state<>N'SUPERSEDED')
            THEN 1 ELSE 0 END) AS restore_eligible
    FROM dbo.users u;
GO

CREATE VIEW guarded.AssistedActivationMenu
AS
    SELECT DISTINCT u.id AS user_id
    FROM dbo.menus m JOIN dbo.menu_types mt ON mt.id=m.menu_type_id
    JOIN dbo.trusted_actions a ON a.id=m.action_id AND a.account_type_id=m.account_type_id
    JOIN dbo.account_types t ON t.id=m.account_type_id
    JOIN dbo.role_menus rm ON rm.menu_id=m.id AND rm.revoked_at IS NULL
    JOIN dbo.roles r ON r.id=rm.role_id AND r.account_type_id=t.id AND r.active=1
    JOIN dbo.user_roles ur ON ur.role_id=r.id AND ur.revoked_at IS NULL
    JOIN dbo.users u ON u.id=ur.user_id AND u.account_type_id=t.id
    WHERE m.code=N'staff.accounts.activateAssisted' AND m.active=1 AND m.area=N'staff'
      AND m.parent_id IS NULL AND m.route_key IS NULL AND mt.code=N'ACTION' AND mt.is_active=1
      AND t.code=N'STAFF' AND t.active=1 AND t.is_system=1 AND u.status=N'ACTIVE'
      AND a.code=N'account.authorizeAssistedActivation' AND a.active=1;
GO

DECLARE @staff int=(SELECT id FROM dbo.account_types WHERE code=N'STAFF' AND active=1 AND is_system=1),
        @execute int=(SELECT id FROM dbo.permission_types WHERE code=N'EXECUTE' AND is_active=1),
        @action_type int=(SELECT id FROM dbo.menu_types WHERE code=N'ACTION' AND is_active=1),
        @restore int=(SELECT id FROM dbo.permissions WHERE code=N'accounts.reactivate' AND active=1),
        @admin int, @permission int, @action int, @restore_action int, @menu int;
SELECT @admin=id FROM dbo.roles WHERE code=N'Admin' AND active=1 AND account_type_id=@staff;
IF @staff IS NULL OR @execute IS NULL OR @action_type IS NULL OR @restore IS NULL OR @admin IS NULL
    THROW 51582, 'Required ACC-EXT reference records are missing.', 1;
INSERT dbo.permissions (permission_type_id,code,label,description,active)
    VALUES (@execute,N'accounts.activateAssisted',N'Authorize assisted activation',N'Authorize private first-password enrollment for eligible staff.',1);
SET @permission=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version)
    VALUES (N'account.authorizeAssistedActivation',@permission,@staff,1,N'ACC-EXT');
SET @action=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version)
    VALUES (N'account.restorePendingActivation',@restore,@staff,1,N'ACC-EXT');
SET @restore_action=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) VALUES
    (@action,N'REST',N'/api/v1/staff/accounts/account.authorizeAssistedActivation',N'POST',N'acc-ext.assisted.post'),
    (@restore_action,N'REST',N'/api/v1/staff/accounts/account.restorePendingActivation',N'POST',N'acc-ext.restore.post');
INSERT dbo.menus(menu_type_id,code,account_type_id,area,label_key,action_id,sort_order,active)
    VALUES (@action_type,N'staff.accounts.activateAssisted',@staff,N'staff',N'assisted',@action,10,1);
SET @menu=CONVERT(int,SCOPE_IDENTITY());
INSERT dbo.role_permissions(role_id,permission_id,granted_at) VALUES (@admin,@permission,SYSUTCDATETIME());
INSERT dbo.role_menus(role_id,menu_id,granted_at) VALUES (@admin,@menu,SYSUTCDATETIME());
GRANT SELECT ON OBJECT::guarded.AccountExtensionDetails TO [ProductFlow_Runtime];
GRANT SELECT ON OBJECT::guarded.AssistedActivationMenu TO [ProductFlow_Runtime];
GRANT EXECUTE ON OBJECT::guarded.RestorePendingActivation TO [ProductFlow_GuardedExecutor];
IF @@TRANCOUNT<>1 OR XACT_STATE()<>1
    OR ISNULL(COL_LENGTH(N'dbo.users',N'email'),0)<>508
    OR ISNULL(COL_LENGTH(N'dbo.users',N'activation_method'),0)<>16
    OR OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL
    OR EXISTS (SELECT 1 FROM dbo.users WHERE email IS NOT NULL OR activation_method IS NOT NULL)
    THROW 51682, 'Primary ACC result did not match. Keep account extensions disabled.', 1;
COMMIT TRANSACTION;
GO
