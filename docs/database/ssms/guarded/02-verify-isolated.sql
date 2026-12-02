-- Read-only physical verification on an approved owner connection.
SET NOCOUNT ON;
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ISNULL(CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id = @@SPID
       AND (
           net_transport = N'Shared memory'
           OR (
               net_transport = N'TCP'
               AND encrypt_option = N'TRUE'
           )
       )
       AND (net_transport <> N'Shared memory'
            OR (IS_SRVROLEMEMBER(N'sysadmin') = 1 AND SUSER_SNAME() = ORIGINAL_LOGIN())))
    THROW 51321, 'Use the approved ADR-26 isolated restore.', 1;
IF ISNULL(HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'VIEW DEFINITION'),0) <> 1
    THROW 51322, 'Catalog visibility is required.', 1;
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name <> N'_prisma_migrations') <> 42
   OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo')) <> 73
   OR NOT EXISTS (SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns c ON c.constraint_object_id=f.object_id
       WHERE f.name=N'FK_recovery_grants_challenge_id' AND f.parent_object_id=OBJECT_ID(N'dbo.recovery_grants')
       AND f.referenced_object_id=OBJECT_ID(N'dbo.otp_challenges') AND f.is_not_trusted=0 AND f.is_disabled=0
       AND f.delete_referential_action=0 AND f.update_referential_action=0
       AND COL_NAME(c.parent_object_id,c.parent_column_id)=N'challenge_id'
       AND COL_NAME(c.referenced_object_id,c.referenced_column_id)=N'id')
   OR NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name=N'CK_recovery_grants_binding'
       AND parent_object_id=OBJECT_ID(N'dbo.recovery_grants') AND is_not_trusted=0 AND is_disabled=0)
   OR NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.recovery_grants')
       AND name=N'UX_recovery_grants_challenge_id' AND is_unique=1 AND has_filter=1 AND is_disabled=0)
   OR NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
       AND name=N'UX_guarded_receipt_request_id' AND is_unique=1 AND is_disabled=0)
   OR NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
       AND name=N'IX_guarded_receipt_retention' AND is_disabled=0)
   OR EXISTS (SELECT 1 FROM dbo.recovery_grants WHERE challenge_id IS NULL AND consumed_at IS NULL)
    THROW 51323, 'ADR-26 physical inventory or legacy retirement mismatch.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name=N'guarded' AND principal_id=DATABASE_PRINCIPAL_ID(N'dbo'))
   OR (SELECT COUNT(*) FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
        AND is_not_trusted=0 AND is_disabled=0)<>5
   OR EXISTS (SELECT 1 FROM sys.objects o JOIN sys.sql_modules m ON m.object_id=o.object_id
       WHERE o.schema_id=SCHEMA_ID(N'guarded') AND (o.principal_id IS NOT NULL OR m.execute_as_principal_id IS NOT NULL))
    THROW 51324, 'Expected dbo ownership and caller execution context.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations
    WHERE migration_name=N'20261201000100_db001_initial'
        AND checksum COLLATE Latin1_General_100_BIN2=N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'
        AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
   OR EXISTS (SELECT 1 FROM dbo._prisma_migrations
       WHERE migration_name NOT IN (N'20261201000100_db001_initial',N'20261202000100_adr26_guarded_writes'))
    THROW 51337, 'Unexpected Prisma migration history.', 1;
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
    THROW 51338, 'A required guarded entry point is missing.', 1;
SELECT o.name, o.type_desc, HASHBYTES('SHA2_256',m.definition) AS definition_hash
FROM sys.objects o JOIN sys.sql_modules m ON m.object_id=o.object_id
WHERE o.schema_id=SCHEMA_ID(N'guarded') ORDER BY o.name;
SELECT t.name AS table_name,c.name,TYPE_NAME(c.user_type_id) AS data_type,c.max_length,c.scale,c.is_nullable
FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id
WHERE t.object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') OR
    (t.object_id=OBJECT_ID(N'dbo.recovery_grants') AND c.name IN (N'challenge_id',N'binding_hash',N'binding_key_version'))
ORDER BY t.name,c.column_id;
SELECT migration_name, checksum, finished_at, rolled_back_at FROM dbo._prisma_migrations ORDER BY started_at;
