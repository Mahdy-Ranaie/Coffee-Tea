-- Separate DB-R05/DB-R08 authorization. Run on a quiesced approved target.
-- The DBA provisions both SQL logins through the secure client. This file carries no secrets.
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF @@TRANCOUNT <> 0 OR DB_NAME() COLLATE Latin1_General_100_BIN2 NOT IN (N'ProductFlow_Dev_ADR26_Isolated',N'ProductFlow_Dev')
    OR ISNULL(TRY_CONVERT(nvarchar(128),SESSION_CONTEXT(N'ADR26_approved_target')),N'') COLLATE Latin1_General_100_BIN2<>DB_NAME() COLLATE Latin1_General_100_BIN2
    OR ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')),N'') COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL'
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1 OR SUSER_SNAME()<>ORIGINAL_LOGIN()
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
        AND (
            net_transport = N'Shared memory'
            OR (
                net_transport = N'TCP'
                AND encrypt_option = N'TRUE'
            )
        ))
    OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND (is_trustworthy_on=1 OR is_db_chaining_on=1))
    OR EXISTS (SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51326, 'Use an approved owner session over local Shared Memory or encrypted TCP with database trust and chaining disabled.', 1;
DECLARE @guarded int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor'),
    @runtime int=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),
    @app int=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'), @writer int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter');
DECLARE @gwp table(name sysname PRIMARY KEY);
INSERT @gwp VALUES (N'ProvisionStaff'),
    (N'ProvisionCustomer'),
    (N'RegisterCustomer'),
    (N'ActivateInvitation'),
    (N'RenameAccount'),
    (N'RenewInvitation'),
    (N'DeactivateAccount'),
    (N'ReactivateAccount'),
    (N'ResolveSession'),
    (N'ReadPasswordVerifier'),
    (N'CompletePasswordSignIn'),
    (N'IssueChallenge'),
    (N'ReadChallengeVerifier'),
    (N'VerifyChallenge'),
    (N'ReplaceRecoveredCredential'),
    (N'RotateRefresh'),
    (N'RevokeSession'),
    (N'CreateRole'),
    (N'EditRoleMetadata'),
    (N'DeactivateRole'),
    (N'ChangeUserRoleAssignment'),
    (N'ChangeRolePermissionAssignment'),
    (N'SetSuperAdminFlag'),
    (N'RecordVerifiedRejection'),
    (N'ReadOperationReceipt');
IF EXISTS (SELECT 1 FROM @gwp WHERE OBJECT_ID(N'guarded.'+name,N'P') IS NULL)
    THROW 51327, 'All 25 guarded entry points must be present.', 1;
IF @runtime IS NULL OR @app IS NULL OR @guarded IS NOT NULL OR @writer IS NOT NULL
    OR NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id=@runtime AND member_principal_id=@app)
    OR NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name=N'ProductFlow_GuardedWriter'
        AND is_disabled=0 AND is_policy_checked=1 AND is_expiration_checked=0)
    OR EXISTS (SELECT 1 FROM sys.server_role_members WHERE member_principal_id=SUSER_ID(N'ProductFlow_GuardedWriter'))
    OR EXISTS (SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id=SUSER_ID(N'ProductFlow_GuardedWriter')
        AND NOT (permission_name=N'CONNECT SQL' AND state=N'G'))
    THROW 51328, 'Expected reviewed runtime mapping and restricted owner-provisioned writer login.', 1;

BEGIN TRY
    BEGIN TRANSACTION;
    CREATE ROLE [ProductFlow_GuardedExecutor] AUTHORIZATION dbo;
    CREATE USER [ProductFlow_GuardedWriter] FOR LOGIN [ProductFlow_GuardedWriter] WITH DEFAULT_SCHEMA=dbo;
    ALTER ROLE [ProductFlow_GuardedExecutor] ADD MEMBER [ProductFlow_GuardedWriter];
    GRANT CONNECT TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ProvisionStaff TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ProvisionCustomer TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RegisterCustomer TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ActivateInvitation TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RenameAccount TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RenewInvitation TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.DeactivateAccount TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ReactivateAccount TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ResolveSession TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ReadPasswordVerifier TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.CompletePasswordSignIn TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.IssueChallenge TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ReadChallengeVerifier TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.VerifyChallenge TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ReplaceRecoveredCredential TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RotateRefresh TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RevokeSession TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.CreateRole TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.EditRoleMetadata TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.DeactivateRole TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ChangeUserRoleAssignment TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ChangeRolePermissionAssignment TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.SetSuperAdminFlag TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RecordVerifiedRejection TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ReadOperationReceipt TO [ProductFlow_GuardedExecutor];
    DENY SELECT, INSERT, UPDATE, DELETE, ALTER, CONTROL, REFERENCES, VIEW DEFINITION ON OBJECT::dbo._prisma_migrations TO [ProductFlow_GuardedExecutor];
    REVOKE INSERT ON OBJECT::dbo.customers FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.customers (active) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.account_credentials FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.account_credentials (hash, updated_at, version) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.auth_sessions FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.auth_sessions (revoked_at) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.refresh_token_hashes FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.refresh_token_hashes (consumed_at) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.otp_challenges FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.otp_challenges (attempts, consumed_at, superseded_at) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.recovery_grants FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.recovery_grants (consumed_at) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.auth_rate_windows FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.auth_rate_windows (count, window_ends_at, locked_until) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.account_invitations FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.account_invitations (state) FROM [ProductFlow_Runtime];
    REVOKE SELECT, INSERT ON OBJECT::dbo.provisioning_grants FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.provisioning_grants (consumed_at) FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.users (name, version) FROM [ProductFlow_Runtime];
    REVOKE UPDATE ON OBJECT::dbo.roles (label, normalized_name, description) FROM [ProductFlow_Runtime];
    REVOKE INSERT ON OBJECT::dbo.authentication_audit FROM [ProductFlow_Runtime];
    REVOKE INSERT ON OBJECT::dbo.authorization_audit FROM [ProductFlow_Runtime];
    GRANT SELECT ON OBJECT::dbo.account_invitations (user_id, revision, issued_by, expires_at, state, reserved_customer) TO [ProductFlow_Runtime];
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
