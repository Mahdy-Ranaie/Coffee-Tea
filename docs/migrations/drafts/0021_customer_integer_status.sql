-- Review only. Supersedes unapplied 0020. Isolated SQLCMD execution requires separate approval.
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
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ISNULL(TRY_CONVERT(nvarchar(128), SESSION_CONTEXT(N'STATUS_CUSTOMER_approved_target')), N'') COLLATE Latin1_General_100_BIN2 <> DB_NAME() COLLATE Latin1_General_100_BIN2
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
    THROW 51630, 'Unapproved STATUS isolated owner session or target.', 1;

DECLARE @expected TABLE (name nvarchar(255) PRIMARY KEY, checksum nvarchar(64));
INSERT @expected VALUES
 (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
 (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
 (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a'),
 (N'20261206000100_multilingual_titles',N'773d3b203df58cd6971ad2701c666cc9f44eb741c1595c4bab1606e3d409291d');
IF (SELECT COUNT(*) FROM dbo._prisma_migrations) <> 4 OR EXISTS (
    SELECT 1 FROM @expected e WHERE NOT EXISTS (
        SELECT 1 FROM dbo._prisma_migrations m
        WHERE m.migration_name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
          AND m.checksum COLLATE Latin1_General_100_BIN2=e.checksum COLLATE Latin1_General_100_BIN2
          AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL))
    OR COL_LENGTH(N'dbo.users',N'status') IS NULL
    OR COL_LENGTH(N'dbo.customers',N'active') IS NULL
    OR OBJECT_ID(N'dbo.CK_users_status_trim',N'C') IS NULL
    OR OBJECT_ID(N'dbo.CK_users_lifecycle',N'C') IS NULL
    OR COL_LENGTH(N'dbo.users',N'status_id') IS NOT NULL
    OR COL_LENGTH(N'dbo.customers',N'status_id') IS NOT NULL
    OR COL_LENGTH(N'dbo.users',N'activation_method') IS NULL
    OR COL_LENGTH(N'dbo.users',N'email') IS NULL
    OR COL_LENGTH(N'dbo.users',N'first_name') IS NULL
    OR COL_LENGTH(N'dbo.users',N'last_name') IS NULL
    OR COL_LENGTH(N'dbo.menus',N'account_type_id') IS NOT NULL
    OR OBJECT_ID(N'guarded.NavigationMenuCandidates',N'V') IS NULL
    OR OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL
    OR ISNULL(CHARINDEX(N'Check the proposed grant without requiring',
        OBJECT_DEFINITION(OBJECT_ID(N'guarded.ChangeUserRoleAssignment',N'P'))),0)=0
    THROW 51631, 'Customer status requires the post-0019 isolated baseline with the original User lifecycle.', 1;

SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRANSACTION;
EXEC guarded.LockBoundary 1;

-- Keep the existing User lifecycle and convert only Customer availability.
ALTER TABLE dbo.customers ADD status_id int NULL;
GO
UPDATE dbo.customers SET status_id=CASE active WHEN 1 THEN 1 WHEN 0 THEN 2 END;
IF EXISTS (SELECT 1 FROM dbo.customers WHERE status_id IS NULL OR status_id NOT IN (1,2)
    OR active<>CASE status_id WHEN 1 THEN 1 WHEN 2 THEN 0 END)
    THROW 51632, 'Customer status backfill failed lossless verification.', 1;

ALTER TABLE dbo.customers ALTER COLUMN status_id int NOT NULL;
ALTER TABLE dbo.customers WITH CHECK ADD CONSTRAINT CK_customers_status_id CHECK (status_id IN (1,2));
ALTER TABLE dbo.customers ADD CONSTRAINT DF_customers_status_id DEFAULT (1) FOR status_id;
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
            AND r.account_type_id = u.account_type_id)
      AND NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND ur.revoked_at IS NULL
            AND (r.account_type_id <> u.account_type_id
                OR (r.code IN (N'Admin', N'Seller', N'Accountant') AND t.code <> N'STAFF')
                OR (r.code = N'Customer' AND t.code <> N'CUSTOMER')))
);
GO

ALTER FUNCTION guarded.CustomerByMobile(@mobile nvarchar(16))
RETURNS TABLE
AS RETURN (
    SELECT id, CONVERT(bit, CASE WHEN status_id=1 THEN 1 ELSE 0 END) AS active FROM dbo.customers WHERE mobile = @mobile
        OR (LEN(@mobile)=13 AND @mobile LIKE N'+989%' AND mobile=N'0'+SUBSTRING(@mobile,4,10))
        OR (LEN(@mobile)=11 AND @mobile LIKE N'09%' AND mobile=N'+98'+SUBSTRING(@mobile,2,10))
);
GO

ALTER PROCEDURE guarded.ProvisionCustomer
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64),
    @name nvarchar(100), @mobile nvarchar(16), @reviewed_customer int = NULL, @email nvarchar(254) = NULL,
    @first_name nvarchar(max) = NULL, @last_name nvarchar(max) = NULL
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

    IF DATALENGTH(@first_name) NOT BETWEEN 2 AND 200 OR DATALENGTH(@last_name) NOT BETWEEN 2 AND 200
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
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
    INSERT dbo.users (account_type_id,customer_id,name,mobile,email,first_name,last_name,status) VALUES (@type,@customer,TRIM(@name),@mobile,@email,@first_name,@last_name,N'PENDING_ACTIVATION');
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
    @name nvarchar(100), @mobile nvarchar(16), @reference nvarchar(64), @token varbinary(32), @browser varbinary(32), @password_hash nvarchar(512), @email nvarchar(254) = NULL,
    @first_name nvarchar(max) = NULL, @last_name nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 3, @request_id, @issued_at, @binding, @request, @key_version, @handled OUTPUT;
    IF @handled = 1 RETURN;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF DATALENGTH(@first_name) NOT BETWEEN 2 AND 200 OR DATALENGTH(@last_name) NOT BETWEEN 2 AND 200
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N'INVALID_INPUT' AS reason; RETURN; END;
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
    INSERT dbo.users (account_type_id,customer_id,name,mobile,email,first_name,last_name,status,verified_mobile_at,activation_method)
        VALUES (@type,@customer,TRIM(@name),@mobile,@email,@first_name,@last_name,N'ACTIVE',@now,N'OTP');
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
        WHERE u.id=@target AND u.status = N'ACTIVE' AND t.active=1 AND t.is_system=1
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

ALTER TABLE dbo.customers DROP CONSTRAINT DF_customers_active;
ALTER TABLE dbo.customers DROP COLUMN active;
COMMIT TRANSACTION;
GO
