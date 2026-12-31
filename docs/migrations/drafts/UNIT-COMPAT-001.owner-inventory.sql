-- UNIT-COMPAT-001 owner mapping review. Ordinary SSMS T-SQL mode.
-- Read-only observations from ProductFlow_Dev. Observed pairs do not authorize compatibility.
SET NOCOUNT ON;
SET LOCK_TIMEOUT 4000;

IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
        <> N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
    THROW 51995,'Select the approved ProductFlow_Dev target.',1;

-- Existing compatibility table availability and exact incoming Unit foreign-key classes.
SELECT CASE WHEN OBJECT_ID(N'dbo.unit_compatibilities',N'U') IS NULL THEN 0 ELSE 1 END AS compatibility_table_exists,
       (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.units')) AS incoming_unit_fk_columns;

SELECT f.name AS foreign_key_name,OBJECT_NAME(f.parent_object_id) AS parent_table,
       pc.name AS parent_column,rc.name AS referenced_column,
       f.is_disabled,f.is_not_trusted,f.delete_referential_action,f.update_referential_action,
       i.name AS leading_range_index
FROM sys.foreign_keys f
JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id
OUTER APPLY (
    SELECT TOP(1) ix.name
    FROM sys.indexes ix
    JOIN sys.index_columns ic ON ic.object_id=ix.object_id AND ic.index_id=ix.index_id
    WHERE ix.object_id=f.parent_object_id AND ic.column_id=pc.column_id AND ic.key_ordinal=1
      AND ix.type IN(1,2) AND ix.is_disabled=0 AND ix.is_hypothetical=0 AND ix.has_filter=0
    ORDER BY ix.is_unique DESC, ix.index_id
) i
WHERE f.referenced_object_id=OBJECT_ID(N'dbo.units')
ORDER BY parent_table,parent_column,foreign_key_name;

-- The owner approves directed pairs using stable Unit IDs.
SELECT id,code,label,max_decimals FROM dbo.units ORDER BY id;

-- Existing nonbase conversion pairs, including inactive Variants.
-- Factors are Variant-specific and the precision formula is applied per conversion.
WITH prices AS (
    SELECT variant_id,unit_id,COUNT(*) AS price_references
    FROM dbo.product_prices GROUP BY variant_id,unit_id
), history AS (
    SELECT variant_id,unit_id,COUNT(*) AS order_item_references
    FROM dbo.order_items GROUP BY variant_id,unit_id
), observed AS (
    SELECT v.id AS variant_id,v.active,v.base_unit_id,vu.unit_id AS selling_unit_id,
           vu.base_factor,b.max_decimals AS base_precision,s.max_decimals AS selling_precision,
           COALESCE(p.price_references,0) AS price_references,
           COALESCE(h.order_item_references,0) AS order_item_references
    FROM dbo.product_variants v
    JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id
    JOIN dbo.units b ON b.id=v.base_unit_id
    JOIN dbo.units s ON s.id=vu.unit_id
    LEFT JOIN prices p ON p.variant_id=v.id AND p.unit_id=vu.unit_id
    LEFT JOIN history h ON h.variant_id=v.id AND h.unit_id=vu.unit_id
)
SELECT o.base_unit_id,b.code AS base_code,o.selling_unit_id,s.code AS selling_code,
       o.base_precision,o.selling_precision,COUNT(*) AS conversion_references,
       SUM(CASE WHEN o.active=0 THEN 1 ELSE 0 END) AS inactive_variant_references,
       MIN(o.base_factor) AS minimum_factor,MAX(o.base_factor) AS maximum_factor,
       SUM(CASE WHEN o.base_factor<=0 OR o.base_factor %
           POWER(CONVERT(int,10),CASE WHEN o.selling_precision>o.base_precision
             THEN o.selling_precision-o.base_precision ELSE 0 END)<>0 THEN 1 ELSE 0 END) AS precision_conflicts,
       SUM(o.price_references) AS price_references,SUM(o.order_item_references) AS order_item_references
FROM observed o
JOIN dbo.units b ON b.id=o.base_unit_id
JOIN dbo.units s ON s.id=o.selling_unit_id
GROUP BY o.base_unit_id,b.code,o.selling_unit_id,s.code,o.base_precision,o.selling_precision
ORDER BY o.base_unit_id,o.selling_unit_id;

SELECT v.base_unit_id,vu.unit_id AS selling_unit_id,vu.base_factor,COUNT(*) AS conversion_references
FROM dbo.product_variants v
JOIN dbo.variant_units vu ON vu.variant_id=v.id AND vu.unit_id<>v.base_unit_id
GROUP BY v.base_unit_id,vu.unit_id,vu.base_factor
ORDER BY v.base_unit_id,vu.unit_id,vu.base_factor;

-- Return only conflicting conversion rows. Include exact Variant and relation IDs.
SELECT v.id AS variant_id,vu.id AS conversion_id,v.base_unit_id,vu.unit_id AS selling_unit_id,
       vu.base_factor,b.max_decimals AS base_precision,s.max_decimals AS selling_precision
FROM dbo.product_variants v
JOIN dbo.variant_units vu ON vu.variant_id=v.id
JOIN dbo.units b ON b.id=v.base_unit_id
JOIN dbo.units s ON s.id=vu.unit_id
WHERE vu.base_factor<=0
   OR (vu.unit_id=v.base_unit_id AND vu.base_factor<>1)
   OR vu.base_factor % POWER(CONVERT(int,10),CASE WHEN s.max_decimals>b.max_decimals
        THEN s.max_decimals-b.max_decimals ELSE 0 END)<>0
ORDER BY v.id,vu.id;

-- A Variant must retain exactly one base relation with factor 1.
SELECT v.id AS variant_id,v.base_unit_id
FROM dbo.product_variants v
WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=v.id AND vu.unit_id=v.base_unit_id AND vu.base_factor=1)
ORDER BY v.id;

-- Existing price/history references require the equivalent current conversion.
-- Only identifiers and conflict classification are returned; no prices, quantities or customer data.
SELECT N'price' AS reference_kind,p.id AS reference_id,p.variant_id,p.unit_id,
       N'MISSING_CURRENT_CONVERSION' AS conflict
FROM dbo.product_prices p
WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=p.variant_id AND vu.unit_id=p.unit_id)
UNION ALL
SELECT N'order' AS reference_kind,i.id AS reference_id,i.variant_id,i.unit_id,
       N'MISSING_CURRENT_CONVERSION' AS conflict
FROM dbo.order_items i
WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=i.variant_id AND vu.unit_id=i.unit_id)
ORDER BY reference_kind,reference_id;

SELECT i.id AS order_item_id,i.variant_id,i.unit_id,
       TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.baseFactor')) AS snapshot_factor,
       vu.base_factor AS current_factor
FROM dbo.order_items i
JOIN dbo.variant_units vu ON vu.variant_id=i.variant_id AND vu.unit_id=i.unit_id
WHERE TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.baseFactor')) IS NULL
   OR TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.baseFactor'))<>vu.base_factor
ORDER BY i.id;

-- Summary of integrity conditions and the maximum present selling-unit count.
SELECT (SELECT COUNT(*) FROM dbo.product_variants) AS variants,
       (SELECT COUNT(*) FROM dbo.variant_units) AS selling_unit_relations,
       (SELECT COUNT(*) FROM dbo.variant_units vu JOIN dbo.product_variants v ON v.id=vu.variant_id
        WHERE vu.unit_id<>v.base_unit_id) AS nonbase_relations,
       (SELECT COUNT(*) FROM (SELECT variant_id,unit_id FROM dbo.variant_units GROUP BY variant_id,unit_id HAVING COUNT(*)>1) d) AS duplicate_relations,
       (SELECT COALESCE(MAX(relation_count),0) FROM (SELECT COUNT(*) AS relation_count FROM dbo.variant_units GROUP BY variant_id) m) AS maximum_selling_unit_count;
