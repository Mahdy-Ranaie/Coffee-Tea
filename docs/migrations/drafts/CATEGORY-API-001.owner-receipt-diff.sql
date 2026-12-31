-- DB-SIMPLIFY-002 / OPT-001. Read-only, returns differing receipt procedure IDs and constraint status.
SET NOCOUNT ON;
IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    THROW 51995,'Select ProductFlow_Dev.',1;

DECLARE @definition nvarchar(max),@trusted bit=0,@difference_count int;
SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END FROM sys.check_constraints
WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')
  AND name COLLATE Latin1_General_100_BIN2=N'CK_guarded_receipt_procedure' COLLATE Latin1_General_100_BIN2;

-- Evaluate only the known numeric comparison expression shape, never arbitrary module text.
DECLARE @tokens nvarchar(max)=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
IF @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
    THROW 51996,'Receipt CHECK definition requires manual review.',1;

DECLARE @sql nvarchar(max)=N'SELECT procedure_id,expected_allowed,actual_allowed,
    CASE WHEN expected_allowed=1 THEN N''MISSING_ALLOWED_ID'' ELSE N''UNEXPECTED_ALLOWED_ID'' END AS difference
    FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g
    CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p
    CROSS APPLY(SELECT CASE WHEN procedure_id BETWEEN 1 AND 8 OR procedure_id IN(11,12,26,27,28,29,30) OR procedure_id BETWEEN 14 AND 23 THEN 1 ELSE 0 END AS expected_allowed,
        CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END AS actual_allowed) a
    WHERE expected_allowed<>actual_allowed ORDER BY procedure_id;
    SET @difference_count=@@ROWCOUNT;';
EXEC sys.sp_executesql @sql,N'@difference_count int OUTPUT',@difference_count=@difference_count OUTPUT;
SELECT @trusted AS enabled_and_trusted,@difference_count AS differing_smallint_values,@definition AS actual_definition,
    CASE WHEN @trusted=1 AND @difference_count=0 THEN N'PASS' ELSE N'FAIL' END AS result;
