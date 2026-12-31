-- DB-SIMPLIFY-002 / CATEGORY-DEP-02: focused registry comparison after PRE error 51985.
-- Run in ProductFlow_Dev in ordinary SSMS T-SQL mode while writers remain quiesced.
-- Reuse the owner's passed prerequisite and backup evidence. No recovery or business writes.
SET NOCOUNT ON;
SET LOCK_TIMEOUT 4000;
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    THROW 51995,'Select ProductFlow_Dev for the registry comparison.',1;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

DECLARE @expected TABLE (
    code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
    permission_type_id int,label nvarchar(100) COLLATE Latin1_General_100_BIN2,
    entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2,http_method nvarchar(8) COLLATE Latin1_General_100_BIN2,
    route_template nvarchar(300) COLLATE Latin1_General_100_BIN2,procedure_name nvarchar(128) COLLATE Latin1_General_100_BIN2
);
INSERT @expected VALUES
    (N'catalog.categories.create',2,N'Create category',N'category-api.create.post',N'POST',N'/api/v1/staff/catalog/management/categories',N'CreateCategory'),
    (N'catalog.categories.update',3,N'Edit category metadata',N'category-api.update.patch',N'PATCH',N'/api/v1/staff/catalog/management/categories/[id]',N'EditCategoryMetadata'),
    (N'catalog.categories.move',3,N'Move category subtree',N'category-api.move.post',N'POST',N'/api/v1/staff/catalog/management/categories/[id]/move',N'MoveCategorySubtree');

-- The PRE predicate checks total registry counts, absence of category records and new procedure existence.
-- Only the latter count is included for explaining 51985; procedure definitions and grants are out of scope.
SELECT inventory,pre_expected,actual,post_expected,
    CASE WHEN actual=pre_expected THEN N'MATCHING' WHEN actual<pre_expected THEN N'MISSING' ELSE N'UNEXPECTED' END AS pre_status,
    CASE WHEN actual=post_expected THEN N'MATCHING' WHEN actual<post_expected THEN N'MISSING' ELSE N'UNEXPECTED' END AS post_status
FROM (VALUES
    (N'permissions',43,(SELECT COUNT(*) FROM dbo.permissions),46),
    (N'trusted_actions',54,(SELECT COUNT(*) FROM dbo.trusted_actions),57),
    (N'role_permissions',67,(SELECT COUNT(*) FROM dbo.role_permissions),70),
    (N'action_endpoints',20,(SELECT COUNT(*) FROM dbo.action_endpoints),23),
    (N'category deployment audit',0,(SELECT COUNT(*) FROM dbo.authorization_audit WHERE action_code COLLATE Latin1_General_100_BIN2=N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2),1),
    (N'51985 companion: new category procedures present',0,(SELECT COUNT(*) FROM @expected WHERE OBJECT_ID(N'guarded.'+procedure_name,N'P') IS NOT NULL),3)
) v(inventory,pre_expected,actual,post_expected);

-- Permissions: absent is the expected PRE state. POST expects the exact three defined rows.
;WITH candidates AS (
    SELECT id,code,permission_type_id,label,description,active FROM dbo.permissions
    WHERE code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2
)
SELECT N'permission' AS entity,e.code AS expected_code,p.id AS actual_id,p.code AS actual_code,
    CASE WHEN p.id IS NULL THEN N'MATCHING' ELSE N'UNEXPECTED' END AS pre_status,
    CASE WHEN e.code IS NULL THEN N'UNEXPECTED' WHEN p.id IS NULL THEN N'MISSING'
         WHEN p.permission_type_id=e.permission_type_id AND p.active=1
          AND p.label COLLATE Latin1_General_100_BIN2=e.label COLLATE Latin1_General_100_BIN2
          AND p.description COLLATE Latin1_General_100_BIN2=e.label COLLATE Latin1_General_100_BIN2 THEN N'MATCHING'
         ELSE N'CONFLICTING' END AS post_status,
    e.permission_type_id AS expected_type_id,p.permission_type_id AS actual_type_id,e.label AS expected_label_and_description,
    p.label AS actual_label,p.description AS actual_description,p.active AS actual_active
FROM @expected e FULL OUTER JOIN candidates p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
ORDER BY COALESCE(e.code COLLATE Latin1_General_100_BIN2,p.code COLLATE Latin1_General_100_BIN2);

-- Trusted actions: include wrong-code actions pointing at a category permission and wrong registry-version rows.
;WITH candidates AS (
    SELECT a.id,a.code,a.permission_id,p.code AS linked_permission_code,a.account_type_id,a.active,a.registry_version
    FROM dbo.trusted_actions a LEFT JOIN dbo.permissions p ON p.id=a.permission_id
    WHERE a.code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2
       OR a.registry_version COLLATE Latin1_General_100_BIN2=N'CATEGORY-API-001' COLLATE Latin1_General_100_BIN2
       OR p.code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2
), expected_binding AS (
    SELECT e.code,p.id AS permission_id FROM @expected e
    LEFT JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
)
SELECT N'trusted_action' AS entity,e.code AS expected_code,a.id AS actual_id,a.code AS actual_code,
    CASE WHEN a.id IS NULL THEN N'MATCHING' ELSE N'UNEXPECTED' END AS pre_status,
    CASE WHEN e.code IS NULL AND EXISTS (SELECT 1 FROM @expected x WHERE x.code COLLATE Latin1_General_100_BIN2=a.linked_permission_code COLLATE Latin1_General_100_BIN2) THEN N'CONFLICTING'
         WHEN e.code IS NULL THEN N'UNEXPECTED' WHEN a.id IS NULL THEN N'MISSING'
         WHEN a.permission_id=e.permission_id AND a.account_type_id=101 AND a.active=1
          AND a.registry_version COLLATE Latin1_General_100_BIN2=N'CATEGORY-API-001' COLLATE Latin1_General_100_BIN2 THEN N'MATCHING'
         ELSE N'CONFLICTING' END AS post_status,
    e.permission_id AS expected_permission_id,a.permission_id AS actual_permission_id,a.linked_permission_code,
    101 AS expected_account_type_id,a.account_type_id AS actual_account_type_id,a.active AS actual_active,
    N'CATEGORY-API-001' AS expected_registry_version,a.registry_version AS actual_registry_version
FROM expected_binding e FULL OUTER JOIN candidates a ON a.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
ORDER BY COALESCE(e.code COLLATE Latin1_General_100_BIN2,a.code COLLATE Latin1_General_100_BIN2);

-- Role assignments: expect exactly one active Admin link per category permission.
-- A different role is a conflict, and a missing Admin link is still shown independently.
;WITH candidates AS (
    SELECT rp.id,p.code,rp.role_id,rp.permission_id,rp.granted_by,rp.revoked_by,rp.granted_at,rp.revoked_at
    FROM dbo.role_permissions rp JOIN dbo.permissions p ON p.id=rp.permission_id
    WHERE p.code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2
), expected_binding AS (
    SELECT e.code,p.id AS permission_id FROM @expected e
    LEFT JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
)
SELECT N'role_permission' AS entity,e.code AS expected_code,rp.id AS actual_id,rp.code AS actual_code,
    CASE WHEN rp.id IS NULL THEN N'MATCHING' ELSE N'UNEXPECTED' END AS pre_status,
    CASE WHEN e.code IS NULL AND EXISTS (SELECT 1 FROM @expected x WHERE x.code COLLATE Latin1_General_100_BIN2=rp.code COLLATE Latin1_General_100_BIN2) THEN N'CONFLICTING'
         WHEN e.code IS NULL THEN N'UNEXPECTED' WHEN rp.id IS NULL THEN N'MISSING'
         WHEN rp.permission_id=e.permission_id AND rp.role_id=201 AND rp.granted_by IS NULL
          AND rp.revoked_by IS NULL AND rp.revoked_at IS NULL THEN N'MATCHING' ELSE N'CONFLICTING' END AS post_status,
    e.permission_id AS expected_permission_id,rp.permission_id AS actual_permission_id,201 AS expected_role_id,rp.role_id AS actual_role_id,
    rp.granted_by,rp.revoked_by,rp.granted_at,rp.revoked_at
FROM expected_binding e FULL OUTER JOIN candidates rp ON rp.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2 AND rp.role_id=201
ORDER BY COALESCE(e.code COLLATE Latin1_General_100_BIN2,rp.code COLLATE Latin1_General_100_BIN2),rp.role_id,rp.id;

-- Endpoint bindings: a wrong key occupying an approved method/path or pointing at a category action is a conflict.
;WITH candidates AS (
    SELECT ep.id,ep.entry_key,ep.action_id,a.code AS linked_action_code,ep.kind,ep.http_method,ep.route_template
    FROM dbo.action_endpoints ep LEFT JOIN dbo.trusted_actions a ON a.id=ep.action_id
    WHERE ep.entry_key COLLATE Latin1_General_100_BIN2 LIKE N'category-api.%' COLLATE Latin1_General_100_BIN2
       OR a.code COLLATE Latin1_General_100_BIN2 LIKE N'catalog.categories.%' COLLATE Latin1_General_100_BIN2
       OR a.registry_version COLLATE Latin1_General_100_BIN2=N'CATEGORY-API-001' COLLATE Latin1_General_100_BIN2
       OR (ep.http_method COLLATE Latin1_General_100_BIN2 IN(N'POST' COLLATE Latin1_General_100_BIN2,N'PATCH' COLLATE Latin1_General_100_BIN2)
           AND ep.route_template COLLATE Latin1_General_100_BIN2 LIKE N'/api/v1/staff/catalog/management/categories%' COLLATE Latin1_General_100_BIN2)
), expected_binding AS (
    SELECT e.*,a.id AS action_id FROM @expected e
    LEFT JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
)
SELECT N'action_endpoint' AS entity,e.entry_key AS expected_key,ep.id AS actual_id,ep.entry_key AS actual_key,
    CASE WHEN ep.id IS NULL THEN N'MATCHING' ELSE N'UNEXPECTED' END AS pre_status,
    CASE WHEN e.entry_key IS NULL AND EXISTS(SELECT 1 FROM @expected x
              WHERE (x.http_method COLLATE Latin1_General_100_BIN2=ep.http_method COLLATE Latin1_General_100_BIN2
                 AND x.route_template COLLATE Latin1_General_100_BIN2=ep.route_template COLLATE Latin1_General_100_BIN2)
                 OR x.code COLLATE Latin1_General_100_BIN2=ep.linked_action_code COLLATE Latin1_General_100_BIN2) THEN N'CONFLICTING'
         WHEN e.entry_key IS NULL THEN N'UNEXPECTED' WHEN ep.id IS NULL THEN N'MISSING'
         WHEN ep.action_id=e.action_id AND ep.kind COLLATE Latin1_General_100_BIN2=N'REST' COLLATE Latin1_General_100_BIN2
          AND ep.http_method COLLATE Latin1_General_100_BIN2=e.http_method COLLATE Latin1_General_100_BIN2
          AND ep.route_template COLLATE Latin1_General_100_BIN2=e.route_template COLLATE Latin1_General_100_BIN2 THEN N'MATCHING'
         ELSE N'CONFLICTING' END AS post_status,
    e.action_id AS expected_action_id,ep.action_id AS actual_action_id,e.code AS expected_action_code,ep.linked_action_code,
    N'REST' AS expected_kind,ep.kind AS actual_kind,e.http_method AS expected_method,ep.http_method AS actual_method,
    e.route_template AS expected_route,ep.route_template AS actual_route
FROM expected_binding e FULL OUTER JOIN candidates ep ON ep.entry_key COLLATE Latin1_General_100_BIN2=e.entry_key COLLATE Latin1_General_100_BIN2
ORDER BY COALESCE(e.entry_key COLLATE Latin1_General_100_BIN2,ep.entry_key COLLATE Latin1_General_100_BIN2),ep.id;

-- Deployment audit: compare the pinned approval/hash and the exact generated registry IDs.
DECLARE @audit_count int=(SELECT COUNT(*) FROM dbo.authorization_audit
    WHERE action_code COLLATE Latin1_General_100_BIN2=N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2);
;WITH bindings AS (
    SELECT e.code,e.entry_key,p.id AS permission_id,a.id AS action_id,rp.id AS role_permission_id,ep.id AS endpoint_id
    FROM @expected e
    LEFT JOIN dbo.permissions p ON p.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2
    LEFT JOIN dbo.trusted_actions a ON a.code COLLATE Latin1_General_100_BIN2=e.code COLLATE Latin1_General_100_BIN2 AND a.permission_id=p.id
    LEFT JOIN dbo.role_permissions rp ON rp.permission_id=p.id AND rp.role_id=201 AND rp.revoked_at IS NULL
    LEFT JOIN dbo.action_endpoints ep ON ep.entry_key COLLATE Latin1_General_100_BIN2=e.entry_key COLLATE Latin1_General_100_BIN2 AND ep.action_id=a.id
), candidates AS (
    SELECT id,outcome,occurred_at,actor_id,target_id,ISJSON(safe_delta) AS valid_json,
        CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END AS delta
    FROM dbo.authorization_audit WHERE action_code COLLATE Latin1_General_100_BIN2=N'category-api.registryDeploy' COLLATE Latin1_General_100_BIN2
)
SELECT N'deployment_audit' AS entity,N'category-api.registryDeploy' AS expected_key,a.id AS actual_id,
    CASE WHEN a.id IS NULL THEN N'MATCHING' ELSE N'UNEXPECTED' END AS pre_status,
    CASE WHEN a.id IS NULL THEN N'MISSING'
         WHEN @audit_count=1 AND a.outcome COLLATE Latin1_General_100_BIN2=N'applied' COLLATE Latin1_General_100_BIN2
          AND a.actor_id IS NULL AND a.target_id IS NULL AND a.valid_json=1
          AND JSON_VALUE(a.delta,'$.approval') COLLATE Latin1_General_100_BIN2=N'CATEGORY-API-001' COLLATE Latin1_General_100_BIN2
          AND JSON_VALUE(a.delta,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5' COLLATE Latin1_General_100_BIN2
          AND JSON_VALUE(a.delta,'$.executionLogin') COLLATE Latin1_General_100_BIN2=N'sa' COLLATE Latin1_General_100_BIN2
          AND (SELECT COUNT(*) FROM bindings WHERE permission_id IS NOT NULL AND action_id IS NOT NULL AND role_permission_id IS NOT NULL AND endpoint_id IS NOT NULL)=3
          AND (SELECT COUNT(*) FROM OPENJSON(a.delta,'$.permissions'))=3 AND (SELECT COUNT(*) FROM OPENJSON(a.delta,'$.actions'))=3
          AND (SELECT COUNT(*) FROM OPENJSON(a.delta,'$.rolePermissions'))=3 AND (SELECT COUNT(*) FROM OPENJSON(a.delta,'$.endpoints'))=3
          AND NOT EXISTS(SELECT permission_id,code COLLATE Latin1_General_100_BIN2 FROM bindings
              EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(a.delta,'$.permissions') WITH(id int,code nvarchar(100)))
          AND NOT EXISTS(SELECT action_id,code COLLATE Latin1_General_100_BIN2 FROM bindings
              EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(a.delta,'$.actions') WITH(id int,code nvarchar(100)))
          AND NOT EXISTS(SELECT role_permission_id,201,code COLLATE Latin1_General_100_BIN2 FROM bindings
              EXCEPT SELECT id,roleId,code COLLATE Latin1_General_100_BIN2 FROM OPENJSON(a.delta,'$.rolePermissions') WITH(id int,roleId int,code nvarchar(100)))
          AND NOT EXISTS(SELECT endpoint_id,entry_key COLLATE Latin1_General_100_BIN2 FROM bindings
              EXCEPT SELECT id,entryKey COLLATE Latin1_General_100_BIN2 FROM OPENJSON(a.delta,'$.endpoints') WITH(id int,entryKey nvarchar(150)))
         THEN N'MATCHING' ELSE N'CONFLICTING' END AS post_status,
    @audit_count AS actual_audit_count,a.outcome,a.occurred_at,a.actor_id,a.target_id,a.valid_json,
    JSON_VALUE(a.delta,'$.approval') AS actual_approval,JSON_VALUE(a.delta,'$.manifestSha256') AS actual_manifest_sha256,
    CASE WHEN JSON_VALUE(a.delta,'$.executionLogin') COLLATE Latin1_General_100_BIN2=N'sa' COLLATE Latin1_General_100_BIN2 THEN 1 ELSE 0 END AS approved_owner_matches,
    JSON_QUERY(a.delta,'$.permissions') AS audit_permission_ids,JSON_QUERY(a.delta,'$.actions') AS audit_action_ids,
    JSON_QUERY(a.delta,'$.rolePermissions') AS audit_role_permission_ids,JSON_QUERY(a.delta,'$.endpoints') AS audit_endpoint_ids
FROM (VALUES(1)) e(expected_count) LEFT JOIN candidates a ON 1=1
ORDER BY a.id;
