-- SUPPLIER-DEP-01; exact separate approval required.
-- Ordinary SSMS T-SQL mode; execute the complete batch once on ProductFlow_Dev after the recovery runbook.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET IMPLICIT_TRANSACTIONS OFF;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
DECLARE @manifest nvarchar(max)=N'{"approval":"SUPPLIER-API-001","proposedExecutionApproval":"SUPPLIER-DEP-01","mode":"EXECUTION_APPROVAL_PENDING","decisions":["SUPPLIER-API-D01","SUPPLIER-API-D02","SUPPLIER-API-D03","SUPPLIER-API-D04","SUPPLIER-API-D05","SUPPLIER-API-D06"],"target":{"instance":"c23018\\MYSQL","database":"ProductFlow_Dev","compatibilityLevel":160},"baseline":{"permissions":58,"actions":69,"rolePermissions":82,"endpoints":36},"post":{"permissions":63,"actions":74,"rolePermissions":87,"endpoints":42},"foreignKeysCount":74,"referenceIds":{"staff":101,"admin":201,"protectedNavigationRole":208,"createType":2,"updateType":3,"deleteType":4},"columns":[{"table_name":"product_variants","name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"table_name":"product_variants","name":"product_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"sku","type":"nvarchar","max_length":200,"collation_name":"Latin1_General_100_BIN2","is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"barcode","type":"nvarchar","max_length":200,"collation_name":"Latin1_General_100_BIN2","is_nullable":true,"is_identity":false},{"table_name":"product_variants","name":"name","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"active","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"product_variants","name":"base_unit_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"table_name":"products","name":"category_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"name","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"table_name":"products","name":"description","type":"nvarchar","max_length":-1,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"table_name":"products","name":"active","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"published","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"products","name":"media_key","type":"nvarchar","max_length":520,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":true,"is_identity":false},{"table_name":"variant_units","name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"table_name":"variant_units","name":"variant_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"variant_units","name":"unit_id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false},{"table_name":"variant_units","name":"base_factor","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":false}],"foreignKeys":[{"name":"FK_inventory_batches_variant_id","parent_table":"inventory_batches","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_inventory_movements_variant_id","parent_table":"inventory_movements","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_order_items_product_id","parent_table":"order_items","parent_column":"product_id","referenced_table":"products","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_order_items_variant_id","parent_table":"order_items","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_prices_variant_id","parent_table":"product_prices","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_variants_base_unit_id","parent_table":"product_variants","parent_column":"base_unit_id","referenced_table":"units","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_variants_product_id","parent_table":"product_variants","parent_column":"product_id","referenced_table":"products","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_products_category_id","parent_table":"products","parent_column":"category_id","referenced_table":"product_categories","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_variant_units_unit_id","parent_table":"variant_units","parent_column":"unit_id","referenced_table":"units","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_variant_units_variant_id","parent_table":"variant_units","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0}],"indexes":[{"table_name":"product_variants","name":"PK_product_variants","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"id","key_ordinal":1},{"table_name":"product_variants","name":"UQ_product_variants_sku","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"sku","key_ordinal":1},{"table_name":"product_variants","name":"IX_product_variants_product_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"product_id","key_ordinal":1},{"table_name":"product_variants","name":"IX_product_variants_base_unit_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"base_unit_id","key_ordinal":1},{"table_name":"products","name":"PK_products","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"id","key_ordinal":1},{"table_name":"products","name":"IX_products_category_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"category_id","key_ordinal":1},{"table_name":"variant_units","name":"PK_variant_units","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"id","key_ordinal":1},{"table_name":"variant_units","name":"UQ_variant_units_variant_id_unit_id","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"variant_id","key_ordinal":1},{"table_name":"variant_units","name":"UQ_variant_units_variant_id_unit_id","is_unique":true,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"unit_id","key_ordinal":2},{"table_name":"variant_units","name":"IX_variant_units_variant_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"variant_id","key_ordinal":1},{"table_name":"variant_units","name":"IX_variant_units_unit_id","is_unique":false,"is_disabled":false,"has_filter":false,"ignore_dup_key":false,"column_name":"unit_id","key_ordinal":1},{"table_name":"inventory_batches","name":"IX_inventory_batches_variant_id_received_at_id","column_name":"variant_id","key_ordinal":1,"is_unique":false},{"table_name":"inventory_batches","name":"IX_inventory_batches_variant_id_received_at_id","column_name":"received_at","key_ordinal":2,"is_unique":false},{"table_name":"inventory_batches","name":"IX_inventory_batches_variant_id_received_at_id","column_name":"id","key_ordinal":3,"is_unique":false},{"table_name":"inventory_movements","name":"IX_inventory_movements_batch_id","column_name":"batch_id","key_ordinal":1,"is_unique":false},{"table_name":"inventory_movements","name":"IX_inventory_movements_variant_id","column_name":"variant_id","key_ordinal":1,"is_unique":false},{"table_name":"order_items","name":"IX_order_items_variant_id","column_name":"variant_id","key_ordinal":1,"is_unique":false},{"table_name":"product_prices","name":"IX_product_prices_variant_id","column_name":"variant_id","key_ordinal":1,"is_unique":false},{"table_name":"seller_allocations","name":"IX_seller_allocations_batch_id","column_name":"batch_id","key_ordinal":1,"is_unique":false},{"table_name":"unit_compatibilities","name":"IX_unit_compatibilities_selling_unit_id","column_name":"selling_unit_id","key_ordinal":1,"is_unique":false},{"table_name":"unit_compatibilities","name":"IX_unit_compatibilities_selling_unit_id","column_name":"base_unit_id","key_ordinal":2,"is_unique":false},{"table_name":"unit_compatibilities","name":"PK_unit_compatibilities","column_name":"base_unit_id","key_ordinal":1,"is_unique":true},{"table_name":"unit_compatibilities","name":"PK_unit_compatibilities","column_name":"selling_unit_id","key_ordinal":2,"is_unique":true}],"checks":[{"table_name":"product_variants","name":"CK_product_variants_barcode_trim","definition":"(datalength([barcode])=datalength(Trim([barcode])))","is_disabled":false,"is_not_trusted":false},{"table_name":"product_variants","name":"CK_product_variants_sku_trim","definition":"(datalength([sku])=datalength(Trim([sku])))","is_disabled":false,"is_not_trusted":false},{"table_name":"variant_units","name":"CK_variant_units_factor","definition":"([base_factor]>(0))","is_disabled":false,"is_not_trusted":false}],"operations":[{"code":"catalog.suppliers.read","label":"Read suppliers","permissionTypeId":1,"method":"GET","entryKey":"supplier-api.list.get","route":"/api/v1/staff/catalog/management/suppliers","procedureId":null,"procedure":null},{"code":"catalog.suppliers.create","label":"Create supplier","permissionTypeId":2,"method":"POST","entryKey":"supplier-api.create.post","route":"/api/v1/staff/catalog/management/suppliers","procedureId":43,"procedure":"guarded.CreateSupplier"},{"code":"catalog.suppliers.update","label":"Edit supplier metadata","permissionTypeId":3,"method":"PATCH","entryKey":"supplier-api.metadata.patch","route":"/api/v1/staff/catalog/management/suppliers/[id]","procedureId":44,"procedure":"guarded.EditSupplierMetadata"},{"code":"catalog.suppliers.archive","label":"Archive supplier","permissionTypeId":4,"method":"POST","entryKey":"supplier-api.archive.post","route":"/api/v1/staff/catalog/management/suppliers/[id]/archive","procedureId":45,"procedure":"guarded.ArchiveSupplier"},{"code":"catalog.suppliers.restore","label":"Restore supplier","permissionTypeId":3,"method":"POST","entryKey":"supplier-api.restore.post","route":"/api/v1/staff/catalog/management/suppliers/[id]/restore","procedureId":46,"procedure":"guarded.RestoreSupplier"}],"priorExecuteGrants":["ActivateInvitation","ChangeRolePermissionAssignment","ChangeUserRoleAssignment","CompleteOwnPasswordChange","CompletePasswordSignIn","CreateCategory","CreateRole","CreateUnit","DeactivateAccount","DeactivateRole","EditCategoryMetadata","EditRoleMetadata","EditUnitMetadata","IssueChallenge","MoveCategorySubtree","ProvisionCustomer","ProvisionStaff","ReactivateAccount","ReadChallengeVerifier","ReadOperationReceipt","ReadOwnPasswordVerifier","ReadPasswordVerifier","RecordVerifiedRejection","RegisterCustomer","RemoveUnusedUnit","RenameAccount","RenewInvitation","ReplaceRecoveredCredential","ResolveSession","RestorePendingActivation","RevokeSession","RotateRefresh","SetSuperAdminFlag","VerifyChallenge","CreateProduct","EditProductMetadata","SetProductPublication","EditVariantMetadata","CreateVariant","EditVariantUnits","CreatePrice","EditPriceAmount","RemovePrice"],"receiptConstraint":{"before":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42],"after":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46]},"receiptRead":{"before":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42],"after":[1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46]},"priorModuleHashes":{"CreateCategory":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53","EditCategoryMetadata":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455","MoveCategorySubtree":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED","RecordVerifiedRejection":"0EB46DE93D13FFDEA953B0F0DA52C2682180C6019714F45625C393CCA5865C6A","ReadOperationReceipt":"1C8D2195E8AE0881764255EB94F50CEAB3A20D2966016A230BC010C5384C317F","CreateUnit":"3CE3E55DE02F8CE40A20D3895F692497E0C4E67E8067E2582BD56995CAE0EB44","EditUnitMetadata":"A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB","RemoveUnusedUnit":"731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7","CreateProduct":"FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243","EditProductMetadata":"12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512","SetProductPublication":"BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D","EditVariantMetadata":"4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8","CreateVariant":"99E8787A102F11B260265CE27A3A2C85DCFA8A28A58A19F7BADB102AEE9D7CE6","EditVariantUnits":"1899B7B116A09E78534DB5CE4F18B7E56A1581C817E7EBFEA9CCB95CAE48A6E8","CreatePrice":"E21CB5F3AE4F0DE2C8DEC71313466CC7F094D14A15ECCCED3FF42F4AC4BD8BCB","EditPriceAmount":"42CDD834C1D998D371F00D84329C26E75DFCC4E9C43F98A4B74218501A8BA2D1","RemovePrice":"21BD95FD9ED76A4E4ED0040A8A8C84C08EAB54F74249F7E2143B66DBF8D3D014"},"postModuleHashes":{"CreateCategory":"3D0CEC856E86B0DD31E3D7566DFB97972CD5BB45FCBFAE5F121AC24034207C53","EditCategoryMetadata":"6ACDED4139A9FA21B5D28588A45BAA9AA6E7CD37413429847F4637C2B52DA455","MoveCategorySubtree":"53D6EDD622B3AE3DC85A4884BB50721FEE2F3C18C14FFE468C9A6DAE297A59ED","RecordVerifiedRejection":"7EA7743BA1ACBDCD0FCB09F34EB79E12C2CECCEDB7BB34C8CB573AE8579FA329","ReadOperationReceipt":"21425A292373A0D218C745B203055750F76807F5DF1ED5EB25E2DA6560B52337","CreateUnit":"3CE3E55DE02F8CE40A20D3895F692497E0C4E67E8067E2582BD56995CAE0EB44","EditUnitMetadata":"A552874A8E70ECFEA4593631768AEA5E5BDF4E26A6E26FA96295EAD7E5968BDB","RemoveUnusedUnit":"731B589EF8E8A47FB164DAD1AF62149546C3CFAC44C401DFBE40DE6FA21163D7","CreateProduct":"FB429A3FB214D20CDB5D8A780EC3315CAAE0BDC4020BB24CF8139A0B7EC91243","EditProductMetadata":"12E17851A81454058E77E81C36E98D5067741BA5DA220AA88618E11677C05512","SetProductPublication":"BC0E2B5C692BC27008CDEC8F3965859D622C6BCE885DABD523285F602F3F950D","EditVariantMetadata":"4F4AE8FEC7119F218FE315449649D1B0C9E2B087AAF249143B42DB5853FE2BC8","CreateVariant":"99E8787A102F11B260265CE27A3A2C85DCFA8A28A58A19F7BADB102AEE9D7CE6","EditVariantUnits":"1899B7B116A09E78534DB5CE4F18B7E56A1581C817E7EBFEA9CCB95CAE48A6E8","CreatePrice":"E21CB5F3AE4F0DE2C8DEC71313466CC7F094D14A15ECCCED3FF42F4AC4BD8BCB","EditPriceAmount":"42CDD834C1D998D371F00D84329C26E75DFCC4E9C43F98A4B74218501A8BA2D1","RemovePrice":"21BD95FD9ED76A4E4ED0040A8A8C84C08EAB54F74249F7E2143B66DBF8D3D014","CreateSupplier":"7AED08798AC7185BB4FC2175BBAF0305B0DF015DEDF5161BBAD87690A865ECB0","EditSupplierMetadata":"CA08DE79D03E3190CE7AE5B9772B19EB187DD5DB50ED31848D2E9550B1EC100E","ArchiveSupplier":"5A21689972D5900214D3506020F8052A564B70ED389B21E2DECF9E86E13A2F01","RestoreSupplier":"8B6F1F4435198A9C46657118C3755E147A4F45FC0FC261D7A6A0CAF783CE4639"},"predecessor":{"artifact":"PRICE-API-001.sql","sqlSha256":"8352c91888a7951c804ddb1b2a5e24ae87d38b477680db496622df573bbb6b34","manifestSha256":"4abda30b6eb51d177f3b1149a00d5ecb97369b8075814433fd594b89b945f18d","auditId":274,"finalBackupSetId":4006},"auditAction":"supplier-api.registryDeploy","titleMode":"LEGACY_ONLY","requestBytes":4096,"ownerUat":"DEFERRED","gated":["purchase order and receipt","supplier inventory provenance","stock management","Product and Variant lifecycle","legacy multilingual titles"],"referenceFks":[{"name":"FK_inventory_movements_batch_id","parent_table":"inventory_movements","parent_column":"batch_id","referenced_table":"inventory_batches","referenced_column":"id"},{"name":"FK_seller_allocations_batch_id","parent_table":"seller_allocations","parent_column":"batch_id","referenced_table":"inventory_batches","referenced_column":"id"},{"name":"FK_inventory_batches_variant_id","parent_table":"inventory_batches","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id"},{"name":"FK_inventory_movements_variant_id","parent_table":"inventory_movements","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id"},{"name":"FK_order_items_variant_id","parent_table":"order_items","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id"},{"name":"FK_product_prices_variant_id","parent_table":"product_prices","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id"},{"name":"FK_variant_units_variant_id","parent_table":"variant_units","parent_column":"variant_id","referenced_table":"product_variants","referenced_column":"id"},{"name":"FK_unit_compatibilities_base_unit_id","parent_table":"unit_compatibilities","parent_column":"base_unit_id","referenced_table":"units","referenced_column":"id"},{"name":"FK_unit_compatibilities_selling_unit_id","parent_table":"unit_compatibilities","parent_column":"selling_unit_id","referenced_table":"units","referenced_column":"id"}],"historyReconciliation":{"orderItemSnapshotIdentity":true,"invoiceLineToNormalizedRevision":true,"businessDigestIncludesInvoices":true},"compatibility":{"seedPairs":[{"baseUnitId":1,"sellingUnitId":2},{"baseUnitId":1,"sellingUnitId":3}],"runtimeReadGrant":{"principal":"ProductFlow_Runtime","permission":"SELECT","object":"dbo.unit_compatibilities","approvedOn":"2026-12-19","member":"ProductFlow_App","priorReadObject":"dbo.units"}},"priceColumns":[{"name":"id","type_name":"int","max_length":4,"is_nullable":false,"is_identity":true},{"name":"variant_id","type_name":"int","max_length":4,"is_nullable":false,"is_identity":false},{"name":"unit_id","type_name":"int","max_length":4,"is_nullable":false,"is_identity":false},{"name":"price_list_id","type_name":"int","max_length":4,"is_nullable":true,"is_identity":false},{"name":"customer_id","type_name":"int","max_length":4,"is_nullable":true,"is_identity":false},{"name":"amount","type_name":"bigint","max_length":8,"is_nullable":false,"is_identity":false}],"priceForeignKeys":[{"name":"FK_product_prices_customer_id","parent_table":"product_prices","parent_column":"customer_id","target_table":"customers","target_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_prices_price_list_id","parent_table":"product_prices","parent_column":"price_list_id","target_table":"price_lists","target_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_prices_unit_id","parent_table":"product_prices","parent_column":"unit_id","target_table":"units","target_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0},{"name":"FK_product_prices_variant_id","parent_table":"product_prices","parent_column":"variant_id","target_table":"product_variants","target_column":"id","is_disabled":false,"is_not_trusted":false,"delete_referential_action":0,"update_referential_action":0}],"priceIndexes":[{"name":"IX_product_prices_customer_id","is_unique":false,"is_disabled":false,"has_filter":false,"filter_definition":null,"column_name":"customer_id","key_ordinal":1},{"name":"IX_product_prices_price_list_id","is_unique":false,"is_disabled":false,"has_filter":false,"filter_definition":null,"column_name":"price_list_id","key_ordinal":1},{"name":"IX_product_prices_unit_id","is_unique":false,"is_disabled":false,"has_filter":false,"filter_definition":null,"column_name":"unit_id","key_ordinal":1},{"name":"IX_product_prices_variant_id","is_unique":false,"is_disabled":false,"has_filter":false,"filter_definition":null,"column_name":"variant_id","key_ordinal":1},{"name":"PK_product_prices","is_unique":true,"is_disabled":false,"has_filter":false,"filter_definition":null,"column_name":"id","key_ordinal":1},{"name":"UX_price_customer","is_unique":true,"is_disabled":false,"has_filter":true,"filter_definition":"([customer_id] IS NOT NULL)","column_name":"variant_id","key_ordinal":1},{"name":"UX_price_customer","is_unique":true,"is_disabled":false,"has_filter":true,"filter_definition":"([customer_id] IS NOT NULL)","column_name":"unit_id","key_ordinal":2},{"name":"UX_price_customer","is_unique":true,"is_disabled":false,"has_filter":true,"filter_definition":"([customer_id] IS NOT NULL)","column_name":"customer_id","key_ordinal":3},{"name":"UX_price_list","is_unique":true,"is_disabled":false,"has_filter":true,"filter_definition":"([price_list_id] IS NOT NULL)","column_name":"variant_id","key_ordinal":1},{"name":"UX_price_list","is_unique":true,"is_disabled":false,"has_filter":true,"filter_definition":"([price_list_id] IS NOT NULL)","column_name":"unit_id","key_ordinal":2},{"name":"UX_price_list","is_unique":true,"is_disabled":false,"has_filter":true,"filter_definition":"([price_list_id] IS NOT NULL)","column_name":"price_list_id","key_ordinal":3}],"priceChecks":[{"name":"CK_product_prices_amount","definition":"([amount]>=(0))","is_disabled":false,"is_not_trusted":false},{"name":"CK_product_prices_scope","definition":"([price_list_id] IS NULL AND [customer_id] IS NOT NULL OR [price_list_id] IS NOT NULL AND [customer_id] IS NULL)","is_disabled":false,"is_not_trusted":false}],"priceBaseline":{"prices":69,"list_prices":68,"fixed_prices":1,"invalid_scope":0,"negative_amount":0},"priceIncomingForeignKeys":0,"priceScopeReadRoles":[{"permission_code":"catalog.management.read","role_id":201,"role_code":"Admin"},{"permission_code":"catalog.prices.customer.read","role_id":201,"role_code":"Admin"},{"permission_code":"catalog.prices.customer.read","role_id":204,"role_code":"Accountant"},{"permission_code":"catalog.prices.list.read","role_id":201,"role_code":"Admin"},{"permission_code":"catalog.prices.list.read","role_id":204,"role_code":"Accountant"}],"tablesBefore":43,"tablesAfter":44,"endpoints":[{"code":"catalog.suppliers.read","label":"Read suppliers","permissionTypeId":1,"method":"GET","entryKey":"supplier-api.list.get","route":"/api/v1/staff/catalog/management/suppliers","procedureId":null,"procedure":null},{"code":"catalog.suppliers.create","label":"Create supplier","permissionTypeId":2,"method":"POST","entryKey":"supplier-api.create.post","route":"/api/v1/staff/catalog/management/suppliers","procedureId":43,"procedure":"guarded.CreateSupplier"},{"code":"catalog.suppliers.update","label":"Edit supplier metadata","permissionTypeId":3,"method":"PATCH","entryKey":"supplier-api.metadata.patch","route":"/api/v1/staff/catalog/management/suppliers/[id]","procedureId":44,"procedure":"guarded.EditSupplierMetadata"},{"code":"catalog.suppliers.archive","label":"Archive supplier","permissionTypeId":4,"method":"POST","entryKey":"supplier-api.archive.post","route":"/api/v1/staff/catalog/management/suppliers/[id]/archive","procedureId":45,"procedure":"guarded.ArchiveSupplier"},{"code":"catalog.suppliers.restore","label":"Restore supplier","permissionTypeId":3,"method":"POST","entryKey":"supplier-api.restore.post","route":"/api/v1/staff/catalog/management/suppliers/[id]/restore","procedureId":46,"procedure":"guarded.RestoreSupplier"},{"code":"catalog.suppliers.read","label":"Read suppliers","permissionTypeId":1,"method":"GET","entryKey":"supplier-api.detail.get","route":"/api/v1/staff/catalog/management/suppliers/[id]","procedureId":null,"procedure":null}],"sharedLookup":{"id":12,"entryKey":"cat-read.lookups.get","method":"GET","route":"/api/v1/staff/catalog/management/lookups","action":"catalog.management.read","additionalAction":"catalog.suppliers.read"},"supplierColumns":[{"name":"id","type":"int","max_length":4,"collation_name":null,"is_nullable":false,"is_identity":true},{"name":"code","type":"nvarchar","max_length":120,"collation_name":"Latin1_General_100_BIN2","is_nullable":false,"is_identity":false},{"name":"name","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":false,"is_identity":false},{"name":"contact_name","type":"nvarchar","max_length":200,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":true,"is_identity":false},{"name":"phone","type":"nvarchar","max_length":32,"collation_name":"Latin1_General_100_BIN2","is_nullable":true,"is_identity":false},{"name":"email","type":"nvarchar","max_length":508,"collation_name":"Latin1_General_100_BIN2","is_nullable":true,"is_identity":false},{"name":"title_fa","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":true,"is_identity":false},{"name":"title_en","type":"nvarchar","max_length":320,"collation_name":"Latin1_General_100_CI_AS_SC","is_nullable":true,"is_identity":false},{"name":"active","type":"bit","max_length":1,"collation_name":null,"is_nullable":false,"is_identity":false}],"supplierIndexes":[{"name":"PK_suppliers","column_name":"id","key_ordinal":1,"is_unique":true,"is_primary_key":true,"is_unique_constraint":false},{"name":"UQ_suppliers_code","column_name":"code","key_ordinal":1,"is_unique":true,"is_primary_key":false,"is_unique_constraint":true},{"name":"IX_suppliers_active_id","column_name":"active","key_ordinal":1,"is_unique":false,"is_primary_key":false,"is_unique_constraint":false},{"name":"IX_suppliers_active_id","column_name":"id","key_ordinal":2,"is_unique":false,"is_primary_key":false,"is_unique_constraint":false}],"supplierChecks":{"CK_suppliers_code":"DATALENGTH(code) BETWEEN 2 AND 120 AND DATALENGTH(code)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM code COLLATE Latin1_General_100_BIN2))","CK_suppliers_name":"DATALENGTH(name) BETWEEN 2 AND 320 AND DATALENGTH(name)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM name COLLATE Latin1_General_100_BIN2))","CK_suppliers_contact_name":"(contact_name IS NULL OR (DATALENGTH(contact_name) BETWEEN 2 AND 200 AND DATALENGTH(contact_name)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM contact_name COLLATE Latin1_General_100_BIN2))))","CK_suppliers_phone":"(phone IS NULL OR (DATALENGTH(phone) BETWEEN 4 AND 32 AND LEFT(phone,1) COLLATE Latin1_General_100_BIN2=N''+'' AND SUBSTRING(phone,2,1) COLLATE Latin1_General_100_BIN2 LIKE N''[1-9]'' AND SUBSTRING(phone,2,16) COLLATE Latin1_General_100_BIN2 NOT LIKE N''%[^0-9]%''))","CK_suppliers_email":"(email IS NULL OR (DATALENGTH(email) BETWEEN 2 AND 508 AND DATALENGTH(email)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM email COLLATE Latin1_General_100_BIN2)) AND CHARINDEX(N''@'',email)>1 AND CHARINDEX(N''@'',email)<LEN(email) AND CHARINDEX(N''@'',email,CHARINDEX(N''@'',email)+1)=0 AND SUBSTRING(email,CHARINDEX(N''@'',email)+1,254) COLLATE Latin1_General_100_BIN2=LOWER(SUBSTRING(email,CHARINDEX(N''@'',email)+1,254)) COLLATE Latin1_General_100_BIN2))","CK_suppliers_title_fa":"(title_fa IS NULL OR (DATALENGTH(title_fa) BETWEEN 2 AND 320 AND DATALENGTH(title_fa)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM title_fa COLLATE Latin1_General_100_BIN2))))","CK_suppliers_title_en":"(title_en IS NULL OR (DATALENGTH(title_en) BETWEEN 2 AND 320 AND DATALENGTH(title_en)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM title_en COLLATE Latin1_General_100_BIN2))))"},"supplierReadGrant":{"principal":"ProductFlow_Runtime","permission":"SELECT","object":"dbo.suppliers","member":"ProductFlow_App"},"supplierInitialRows":0,"inventoryBaseline":{"batches":24,"allocations":72,"movements":0},"supplierTitleMode":"ALWAYS_PRESENT_ON_NEW_TABLE"}';
DECLARE @manifest_hash varchar(64)='602c52257a1e7fcf220f75191f49be5f13ef5d1a8da2cce7505ddb85539ce8ae';
DECLARE @backup_id int=TRY_CONVERT(int,SESSION_CONTEXT(N'SUPPLIER_API_001_verified_backup_set_id'));
DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();
IF @starting_count<>0 OR @starting_state<>0 THROW 51960,'Owner session must have zero open transactions.',1;
IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev' COLLATE Latin1_General_100_BIN2
    OR CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL' COLLATE Latin1_General_100_CI_AS_SC
    OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
    OR COALESCE(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN(-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1
    OR SUSER_SNAME() COLLATE Latin1_General_100_BIN2<>ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2
    OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2<>N'sa' COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(varchar(128),SESSION_CONTEXT(N'SUPPLIER_API_001_approved_manifest')),'') COLLATE Latin1_General_100_BIN2<>@manifest_hash COLLATE Latin1_General_100_BIN2
    OR ISNULL(TRY_CONVERT(int,SESSION_CONTEXT(N'SUPPLIER_API_001_backup_verified')),0)<>1
    OR NOT EXISTS(SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    OR NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
    OR EXISTS(SELECT 1 FROM sys.configurations WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51960,'Supplier owner, target, transport or approval gate failed.',1;
-- Owner verifies the fresh backup file with CHECKSUM and certifies the current quiesced checkpoint.
IF NOT EXISTS(SELECT 1 FROM msdb.dbo.backupset b WHERE b.backup_set_id=@backup_id AND b.backup_set_id>4006 AND b.backup_set_id>ISNULL((SELECT MAX(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.backupSetId'))) FROM dbo.authorization_audit WHERE action_code=N'price-api.registryDeploy' AND outcome=N'applied'),2147483647) AND b.database_name COLLATE Latin1_General_100_BIN2=DB_NAME() COLLATE Latin1_General_100_BIN2
    AND b.server_name COLLATE Latin1_General_100_CI_AS_SC=CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) COLLATE Latin1_General_100_CI_AS_SC
    AND b.type='D' AND b.is_copy_only=1 AND b.has_backup_checksums=1 AND b.is_damaged=0 AND b.backup_finish_date IS NOT NULL)
    THROW 51961,'Verified current backup-file prerequisite failed.',1;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC guarded.LockBoundary 1;
    IF (SELECT COUNT(*) FROM dbo._prisma_migrations)<>3 OR EXISTS (
      SELECT name,checksum FROM (VALUES
      (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
      (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
      (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')) expected(name,checksum)
      EXCEPT SELECT migration_name COLLATE Latin1_General_100_BIN2,checksum COLLATE Latin1_General_100_BIN2 FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)
      OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>43
      OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>74
       OR (SELECT COUNT(*) FROM dbo.permissions)<>58 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>69 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>82 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>36
       OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'product-api.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'120299a83e128f1a31fd6626eca996fb71e6c756bf0bef937d7d655f845726f8' COLLATE Latin1_General_100_BIN2)
       OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=116 AND action_code=N'unit-api.registryDeploy' AND outcome=N'applied')
      OR NOT EXISTS(SELECT 1 FROM dbo.roles WHERE id=201 AND code=N'Admin' AND account_type_id=101 AND active=1)
      OR NOT EXISTS(SELECT 1 FROM dbo.account_types WHERE id=101 AND code=N'STAFF' AND is_system=1 AND active=1)
      OR EXISTS(SELECT id,code FROM (VALUES(1,N'READ'),(2,N'CREATE'),(3,N'UPDATE'),(4,N'DELETE')) e(id,code) EXCEPT SELECT id,code COLLATE Latin1_General_100_BIN2 FROM dbo.permission_types WHERE is_active=1)
      OR NOT EXISTS(SELECT 1 FROM dbo.trusted_actions a JOIN dbo.permissions p ON p.id=a.permission_id JOIN dbo.role_permissions rp ON rp.permission_id=p.id
         WHERE a.code=N'catalog.management.read' AND p.code=a.code AND a.active=1 AND p.active=1 AND a.account_type_id=101 AND rp.role_id=201 AND rp.revoked_at IS NULL)
      OR EXISTS(SELECT 1 FROM dbo.role_permissions WHERE role_id=208)
      OR NOT EXISTS(SELECT 1 FROM sys.triggers WHERE parent_id=OBJECT_ID(N'dbo.role_menus') AND name=N'TR_role_menus_protected_navigation' AND is_disabled=0)
       OR NOT EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE id=274 AND action_code=N'price-api.registryDeploy' AND outcome=N'applied' AND JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta ELSE N'{}' END,'$.manifestSha256') COLLATE Latin1_General_100_BIN2=N'4abda30b6eb51d177f3b1149a00d5ecb97369b8075814433fd594b89b945f18d')
       OR EXISTS(SELECT 1 FROM dbo.permissions WHERE code IN(N'catalog.suppliers.read',N'catalog.suppliers.create',N'catalog.suppliers.update',N'catalog.suppliers.archive',N'catalog.suppliers.restore'))
       OR EXISTS(SELECT 1 FROM dbo.trusted_actions WHERE code IN(N'catalog.suppliers.read',N'catalog.suppliers.create',N'catalog.suppliers.update',N'catalog.suppliers.archive',N'catalog.suppliers.restore'))
       OR EXISTS(SELECT 1 FROM dbo.action_endpoints WHERE entry_key LIKE N'supplier-api.%' OR route_template=N'/api/v1/staff/catalog/management/suppliers' OR route_template LIKE N'/api/v1/staff/catalog/management/suppliers/%')
       OR EXISTS(SELECT 1 FROM dbo.authorization_audit WHERE action_code=N'supplier-api.registryDeploy')
       OR EXISTS(SELECT 1 FROM dbo.guarded_operation_receipts WHERE procedure_id IN(43,44,45,46))
       OR EXISTS(SELECT 1 FROM sys.objects WHERE schema_id=SCHEMA_ID(N'guarded') AND name IN(N'CreateSupplier',N'EditSupplierMetadata',N'ArchiveSupplier',N'RestoreSupplier'))
       OR OBJECT_ID(N'dbo.suppliers') IS NOT NULL
       OR (SELECT COUNT(*) FROM dbo.inventory_batches)<>24 OR (SELECT COUNT(*) FROM dbo.seller_allocations)<>72 OR (SELECT COUNT(*) FROM dbo.inventory_movements)<>0
       OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE e.id=12 AND e.entry_key=N'cat-read.lookups.get' AND e.http_method=N'GET' AND e.route_template=N'/api/v1/staff/catalog/management/lookups' AND a.code=N'catalog.management.read' AND a.active=1)
       OR NOT EXISTS(SELECT 1 FROM sys.database_role_members rm WHERE rm.role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND rm.member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App')) OR NOT EXISTS(SELECT 1 FROM sys.database_role_members rm WHERE rm.role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') AND rm.member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
       THROW 51962,'Reviewed primary baseline differs.',1;
    -- Match the reviewed physical columns, keys, constraints and supporting indexes.
    IF (SELECT COUNT(*) FROM sys.columns WHERE object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')))<>18
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.columns') WITH(table_name sysname,name sysname,type sysname,max_length int,collation_name sysname,is_nullable bit,is_identity bit) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'dbo.'+e.table_name)
           AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND TYPE_NAME(c.user_type_id) COLLATE Latin1_General_100_BIN2=e.type COLLATE Latin1_General_100_BIN2
           AND c.max_length=e.max_length AND ISNULL(c.collation_name,N'') COLLATE Latin1_General_100_BIN2=ISNULL(e.collation_name,N'') COLLATE Latin1_General_100_BIN2
           AND c.is_nullable=e.is_nullable AND c.is_identity=e.is_identity))
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE parent_object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')) OR referenced_object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')))<>10
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.foreignKeys') WITH(name sysname,parent_table sysname,parent_column sysname,referenced_table sysname,referenced_column sysname) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
           JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
           JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id
           WHERE f.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND f.parent_object_id=OBJECT_ID(N'dbo.'+e.parent_table)
           AND f.referenced_object_id=OBJECT_ID(N'dbo.'+e.referenced_table) AND pc.name COLLATE Latin1_General_100_BIN2=e.parent_column COLLATE Latin1_General_100_BIN2
           AND rc.name COLLATE Latin1_General_100_BIN2=e.referenced_column COLLATE Latin1_General_100_BIN2
           AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0))
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.indexes') WITH(table_name sysname,name sysname,column_name sysname,key_ordinal int,is_unique bit) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
           JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
           WHERE i.object_id=OBJECT_ID(N'dbo.'+e.table_name) AND i.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND c.name COLLATE Latin1_General_100_BIN2=e.column_name COLLATE Latin1_General_100_BIN2 AND ic.key_ordinal=e.key_ordinal
           AND i.is_unique=e.is_unique AND i.is_disabled=0 AND i.has_filter=0 AND i.ignore_dup_key=0 AND i.is_hypothetical=0))
       OR (SELECT COUNT(*) FROM sys.check_constraints WHERE parent_object_id IN(OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units')))<>3
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.checks') WITH(table_name sysname,name sysname,definition nvarchar(max)) e
          WHERE NOT EXISTS(SELECT 1 FROM sys.check_constraints c WHERE c.parent_object_id=OBJECT_ID(N'dbo.'+e.table_name)
           AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND c.definition COLLATE Latin1_General_100_BIN2=e.definition COLLATE Latin1_General_100_BIN2 AND c.is_disabled=0 AND c.is_not_trusted=0))
       OR (SELECT COUNT(*) FROM dbo.unit_compatibilities)<>2
       OR NOT EXISTS(SELECT 1 FROM dbo.unit_compatibilities WHERE base_unit_id=1 AND selling_unit_id=2)
       OR NOT EXISTS(SELECT 1 FROM dbo.unit_compatibilities WHERE base_unit_id=1 AND selling_unit_id=3)
       OR EXISTS(SELECT 1 FROM dbo.variant_units vu JOIN dbo.product_variants v ON v.id=vu.variant_id JOIN dbo.units b ON b.id=v.base_unit_id JOIN dbo.units u ON u.id=vu.unit_id WHERE vu.base_factor<=0 OR vu.base_factor%POWER(CONVERT(int,10),CASE WHEN u.max_decimals>b.max_decimals THEN u.max_decimals-b.max_decimals ELSE 0 END)<>0 OR (vu.unit_id<>v.base_unit_id AND NOT EXISTS(SELECT 1 FROM dbo.unit_compatibilities c WHERE c.base_unit_id=v.base_unit_id AND c.selling_unit_id=vu.unit_id)))
       OR EXISTS(SELECT 1 FROM dbo.product_variants v WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=v.id AND vu.unit_id=v.base_unit_id AND vu.base_factor=1))
       OR EXISTS(SELECT 1 FROM dbo.product_prices p WHERE NOT EXISTS(SELECT 1 FROM dbo.variant_units vu WHERE vu.variant_id=p.variant_id AND vu.unit_id=p.unit_id))
       OR EXISTS(SELECT 1 FROM dbo.order_items i LEFT JOIN dbo.variant_units vu ON vu.variant_id=i.variant_id AND vu.unit_id=i.unit_id WHERE vu.id IS NULL OR ISNULL(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.baseFactor')),-1)<>vu.base_factor)
       OR EXISTS(SELECT 1 FROM dbo.order_items i JOIN dbo.units u ON u.id=i.unit_id WHERE ISNULL(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.variantId')),-1)<>i.variant_id OR ISNULL(TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.productId')),-1)<>i.product_id OR ISNULL(JSON_VALUE(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.unitId'),N'') COLLATE Latin1_General_100_BIN2<>u.code COLLATE Latin1_General_100_BIN2)
       OR EXISTS(SELECT 1 FROM dbo.invoices i WHERE ISNULL(ISJSON(JSON_QUERY(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.items'),ARRAY),0)<>1)
       OR EXISTS(SELECT 1 FROM dbo.invoices i CROSS APPLY OPENJSON(CASE WHEN ISJSON(i.snapshot)=1 THEN i.snapshot ELSE N'{}' END,'$.items') WITH(variant_id int '$.variantId',product_id int '$.productId',unit_code nvarchar(24) '$.unitId',base_factor int '$.baseFactor') j WHERE NOT EXISTS(SELECT 1 FROM dbo.order_items oi JOIN dbo.units u ON u.id=oi.unit_id WHERE oi.revision_id=i.revision_id AND oi.variant_id=j.variant_id AND oi.product_id=j.product_id AND u.code COLLATE Latin1_General_100_BIN2=j.unit_code COLLATE Latin1_General_100_BIN2 AND TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(oi.snapshot)=1 THEN oi.snapshot ELSE N'{}' END,'$.baseFactor'))=j.base_factor))
       OR NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.unit_compatibilities') AND name=N'CK_unit_compatibilities_distinct' AND is_disabled=0 AND is_not_trusted=0 AND REPLACE(REPLACE(REPLACE(definition,N' ',N''),N'(',N''),N')',N'') COLLATE Latin1_General_100_BIN2=N'[base_unit_id]<>[selling_unit_id]')
       OR NOT EXISTS(SELECT 1 FROM sys.database_permissions WHERE class=1 AND minor_id=0 AND major_id=OBJECT_ID(N'dbo.unit_compatibilities') AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND permission_name=N'SELECT' AND state=N'G')
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.units'))<>6
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.referenceFks') WITH(name sysname,parent_table sysname,parent_column sysname,referenced_table sysname,referenced_column sysname) e WHERE NOT EXISTS(SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id WHERE f.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND f.parent_object_id=OBJECT_ID(N'dbo.'+e.parent_table) AND f.referenced_object_id=OBJECT_ID(N'dbo.'+e.referenced_table) AND pc.name COLLATE Latin1_General_100_BIN2=e.parent_column COLLATE Latin1_General_100_BIN2 AND rc.name COLLATE Latin1_General_100_BIN2=e.referenced_column COLLATE Latin1_General_100_BIN2 AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0))
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.product_variants'))<>5
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.variant_units'))<>0
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.inventory_batches'))<>2
       OR (SELECT COUNT(*) FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.product_prices'))<>6
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priceColumns') WITH(name sysname,type_name sysname,max_length int,is_nullable bit,is_identity bit) e WHERE NOT EXISTS(
           SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'dbo.product_prices') AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND TYPE_NAME(c.user_type_id) COLLATE Latin1_General_100_BIN2=e.type_name COLLATE Latin1_General_100_BIN2 AND c.max_length=e.max_length AND c.is_nullable=e.is_nullable AND c.is_identity=e.is_identity))
       OR (SELECT COUNT(*) FROM sys.foreign_key_columns WHERE parent_object_id=OBJECT_ID(N'dbo.product_prices'))<>4
       OR EXISTS(SELECT 1 FROM sys.foreign_key_columns WHERE referenced_object_id=OBJECT_ID(N'dbo.product_prices'))
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priceForeignKeys') WITH(name sysname,parent_column sysname,target_table sysname,target_column sysname) e WHERE NOT EXISTS(
           SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
           JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
           JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id
           WHERE f.parent_object_id=OBJECT_ID(N'dbo.product_prices') AND f.referenced_object_id=OBJECT_ID(N'dbo.'+e.target_table)
           AND f.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND pc.name COLLATE Latin1_General_100_BIN2=e.parent_column COLLATE Latin1_General_100_BIN2
           AND rc.name COLLATE Latin1_General_100_BIN2=e.target_column COLLATE Latin1_General_100_BIN2 AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0))
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priceIndexes') WITH(name sysname,column_name sysname,key_ordinal int,is_unique bit,has_filter bit,filter_definition nvarchar(max)) e WHERE NOT EXISTS(
           SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
           JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
           WHERE i.object_id=OBJECT_ID(N'dbo.product_prices') AND i.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND c.name COLLATE Latin1_General_100_BIN2=e.column_name COLLATE Latin1_General_100_BIN2 AND ic.key_ordinal=e.key_ordinal AND i.is_unique=e.is_unique
           AND i.has_filter=e.has_filter AND ISNULL(i.filter_definition,N'') COLLATE Latin1_General_100_BIN2=ISNULL(e.filter_definition,N'') COLLATE Latin1_General_100_BIN2
           AND i.is_disabled=0 AND i.ignore_dup_key=0 AND i.is_hypothetical=0))
       OR (SELECT COUNT(*) FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.object_id=OBJECT_ID(N'dbo.product_prices') AND i.name IN(N'UX_price_list',N'UX_price_customer') AND ic.key_ordinal>0)<>6
       OR (SELECT COUNT(*) FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.product_prices'))<>2
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priceChecks') WITH(name sysname,definition nvarchar(max)) e WHERE NOT EXISTS(
           SELECT 1 FROM sys.check_constraints c WHERE c.parent_object_id=OBJECT_ID(N'dbo.product_prices') AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
           AND c.definition COLLATE Latin1_General_100_BIN2=e.definition COLLATE Latin1_General_100_BIN2 AND c.is_disabled=0 AND c.is_not_trusted=0))
       OR (SELECT COUNT(*) FROM dbo.product_prices WHERE price_list_id IS NOT NULL AND customer_id IS NULL)<>68
       OR (SELECT COUNT(*) FROM dbo.product_prices WHERE customer_id IS NOT NULL AND price_list_id IS NULL)<>1
       OR EXISTS(SELECT 1 FROM dbo.product_prices WHERE amount<0 OR (price_list_id IS NULL AND customer_id IS NULL) OR (price_list_id IS NOT NULL AND customer_id IS NOT NULL))
       OR EXISTS(SELECT variant_id,unit_id,price_list_id FROM dbo.product_prices WHERE price_list_id IS NOT NULL GROUP BY variant_id,unit_id,price_list_id HAVING COUNT(*)>1)
       OR EXISTS(SELECT variant_id,unit_id,customer_id FROM dbo.product_prices WHERE customer_id IS NOT NULL GROUP BY variant_id,unit_id,customer_id HAVING COUNT(*)>1)
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priceScopeReadRoles') WITH(permission_code nvarchar(100),role_id int,role_code nvarchar(100)) e WHERE NOT EXISTS(
           SELECT 1 FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id JOIN dbo.role_permissions rp ON rp.permission_id=p.id JOIN dbo.roles r ON r.id=rp.role_id
           WHERE p.code COLLATE Latin1_General_100_BIN2=e.permission_code COLLATE Latin1_General_100_BIN2 AND a.code COLLATE Latin1_General_100_BIN2=e.permission_code COLLATE Latin1_General_100_BIN2
           AND p.active=1 AND a.active=1 AND a.account_type_id=101 AND rp.revoked_at IS NULL AND r.id=e.role_id AND r.code COLLATE Latin1_General_100_BIN2=e.role_code COLLATE Latin1_General_100_BIN2 AND r.active=1))
       THROW 51962,'Reviewed Price and reference baseline differs.',1;
    IF EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.priorModuleHashes') e
        CROSS APPLY(SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+e.[key],N'P')),NCHAR(13),N'')) AS definition) d
        CROSS APPLY(SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2 THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h
        WHERE ISNULL(h.actual_hash,'') COLLATE Latin1_General_100_BIN2<>e.value COLLATE Latin1_General_100_BIN2)
        THROW 51967,'Reviewed priorModuleHashes module definitions differ.',1;

    DECLARE @executor_id int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor');
    IF @executor_id IS NULL THROW 51962,'Expected guarded executor is missing.',1;
    DECLARE @expected_grants TABLE(name sysname COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
    INSERT @expected_grants SELECT value FROM OPENJSON(@manifest,'$.priorExecuteGrants');
    IF EXISTS(SELECT 1 FROM @expected_grants e WHERE NOT EXISTS(SELECT 1 FROM sys.database_permissions dp
        WHERE dp.grantee_principal_id=@executor_id AND dp.class=1 AND dp.minor_id=0 AND dp.state=N'G'
          AND dp.permission_name=N'EXECUTE' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        OR EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.grantee_principal_id=@executor_id AND dp.permission_name=N'EXECUTE'
          AND NOT EXISTS(SELECT 1 FROM @expected_grants e WHERE dp.class=1 AND dp.minor_id=0 AND dp.state=N'G' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        THROW 51967,'Guarded EXECUTE inventory differs.',1;
    IF EXISTS(SELECT 1 FROM sys.database_permissions dp
      WHERE dp.grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),@executor_id,DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')) AND dp.state IN(N'G',N'W')
        AND ((dp.permission_name IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP') AND (dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded'))) OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'dbo.units'),OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units'),OBJECT_ID(N'dbo.unit_compatibilities'),OBJECT_ID(N'dbo.product_prices'),OBJECT_ID(N'dbo.suppliers'),OBJECT_ID(N'dbo.product_categories'),OBJECT_ID(N'dbo.guarded_operation_receipts'),OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit')))))
          OR (dp.permission_name=N'EXECUTE' AND (dp.class=0 OR (dp.class=3 AND dp.major_id=SCHEMA_ID(N'guarded'))))))
      THROW 51967,'Unexpected scoped direct write or broad EXECUTE grant.',1;

    DECLARE @definition nvarchar(max),@tokens nvarchar(max),@trusted bit,@differences int,@comparison nvarchar(max);
    SET @definition=NULL; SET @trusted=0; SET @differences=NULL;
    SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
    FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure';
    SET @tokens=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
    SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
    IF @trusted<>1 OR @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
        THROW 51962,'Receipt constraint is not trusted or reviewable.',1;
    SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42) THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences=@differences OUTPUT;
    IF ISNULL(@differences,-1)<>0 THROW 51962,'Receipt SMALLINT allowlist differs.',1;

    ALTER TABLE dbo.guarded_operation_receipts DROP CONSTRAINT CK_guarded_receipt_procedure;
    ALTER TABLE dbo.guarded_operation_receipts WITH CHECK ADD CONSTRAINT CK_guarded_receipt_procedure
        CHECK (procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46));
    CREATE TABLE dbo.suppliers(
      id int IDENTITY(1,1) NOT NULL CONSTRAINT PK_suppliers PRIMARY KEY,
      code nvarchar(60) COLLATE Latin1_General_100_BIN2 NOT NULL,
      name nvarchar(160) COLLATE Latin1_General_100_CI_AS_SC NOT NULL,
      contact_name nvarchar(100) COLLATE Latin1_General_100_CI_AS_SC NULL,
      phone nvarchar(16) COLLATE Latin1_General_100_BIN2 NULL,
      email nvarchar(254) COLLATE Latin1_General_100_BIN2 NULL,
      title_fa nvarchar(160) COLLATE Latin1_General_100_CI_AS_SC NULL,
      title_en nvarchar(160) COLLATE Latin1_General_100_CI_AS_SC NULL,
      active bit NOT NULL CONSTRAINT DF_suppliers_active DEFAULT(1),
      CONSTRAINT UQ_suppliers_code UNIQUE(code),
      CONSTRAINT CK_suppliers_code CHECK (DATALENGTH(code) BETWEEN 2 AND 120 AND DATALENGTH(code)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM code COLLATE Latin1_General_100_BIN2))),
      CONSTRAINT CK_suppliers_name CHECK (DATALENGTH(name) BETWEEN 2 AND 320 AND DATALENGTH(name)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM name COLLATE Latin1_General_100_BIN2))),
      CONSTRAINT CK_suppliers_contact_name CHECK ((contact_name IS NULL OR (DATALENGTH(contact_name) BETWEEN 2 AND 200 AND DATALENGTH(contact_name)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM contact_name COLLATE Latin1_General_100_BIN2))))),
      CONSTRAINT CK_suppliers_phone CHECK ((phone IS NULL OR (DATALENGTH(phone) BETWEEN 4 AND 32 AND LEFT(phone,1) COLLATE Latin1_General_100_BIN2=N'+' AND SUBSTRING(phone,2,1) COLLATE Latin1_General_100_BIN2 LIKE N'[1-9]' AND SUBSTRING(phone,2,16) COLLATE Latin1_General_100_BIN2 NOT LIKE N'%[^0-9]%'))),
      CONSTRAINT CK_suppliers_email CHECK ((email IS NULL OR (DATALENGTH(email) BETWEEN 2 AND 508 AND DATALENGTH(email)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM email COLLATE Latin1_General_100_BIN2)) AND CHARINDEX(N'@',email)>1 AND CHARINDEX(N'@',email)<LEN(email) AND CHARINDEX(N'@',email,CHARINDEX(N'@',email)+1)=0 AND SUBSTRING(email,CHARINDEX(N'@',email)+1,254) COLLATE Latin1_General_100_BIN2=LOWER(SUBSTRING(email,CHARINDEX(N'@',email)+1,254)) COLLATE Latin1_General_100_BIN2))),
      CONSTRAINT CK_suppliers_title_fa CHECK ((title_fa IS NULL OR (DATALENGTH(title_fa) BETWEEN 2 AND 320 AND DATALENGTH(title_fa)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM title_fa COLLATE Latin1_General_100_BIN2))))),
      CONSTRAINT CK_suppliers_title_en CHECK ((title_en IS NULL OR (DATALENGTH(title_en) BETWEEN 2 AND 320 AND DATALENGTH(title_en)=DATALENGTH(TRIM(NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279) FROM title_en COLLATE Latin1_General_100_BIN2)))))
    );
    CREATE INDEX IX_suppliers_active_id ON dbo.suppliers(active,id);
    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.CreateSupplier
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@code nvarchar(4000),@name nvarchar(4000),@contact_name nvarchar(4000),@phone nvarchar(4000),@email nvarchar(4000),@title_fa nvarchar(4000),@title_en nvarchar(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 43,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
      OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.read'',N''catalog.suppliers.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.create'',N''catalog.suppliers.create'',@now)=0
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    -- The trusted adapter applies shared Unicode normalization. Validate the complete canonical field envelope independently in SQL.
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @name IS NULL OR NOT (DATALENGTH(@name) BETWEEN 2 AND 320 AND DATALENGTH(@name)=DATALENGTH(TRIM(@whitespace FROM @name COLLATE Latin1_General_100_BIN2))) OR NOT (@contact_name IS NULL OR (DATALENGTH(@contact_name) BETWEEN 2 AND 200 AND DATALENGTH(@contact_name)=DATALENGTH(TRIM(@whitespace FROM @contact_name COLLATE Latin1_General_100_BIN2))))
      OR NOT (@phone IS NULL OR (DATALENGTH(@phone) BETWEEN 4 AND 32 AND LEFT(@phone,1) COLLATE Latin1_General_100_BIN2=N''+'' AND SUBSTRING(@phone,2,1) COLLATE Latin1_General_100_BIN2 LIKE N''[1-9]'' AND SUBSTRING(@phone,2,16) COLLATE Latin1_General_100_BIN2 NOT LIKE N''%[^0-9]%'')) OR NOT (@email IS NULL OR (DATALENGTH(@email) BETWEEN 2 AND 508 AND DATALENGTH(@email)=DATALENGTH(TRIM(@whitespace FROM @email COLLATE Latin1_General_100_BIN2))))
      OR NOT (@title_fa IS NULL OR (DATALENGTH(@title_fa) BETWEEN 2 AND 320 AND DATALENGTH(@title_fa)=DATALENGTH(TRIM(@whitespace FROM @title_fa COLLATE Latin1_General_100_BIN2)))) OR NOT (@title_en IS NULL OR (DATALENGTH(@title_en) BETWEEN 2 AND 320 AND DATALENGTH(@title_en)=DATALENGTH(TRIM(@whitespace FROM @title_en COLLATE Latin1_General_100_BIN2))))
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF @email IS NOT NULL
    BEGIN
      DECLARE @at int=CHARINDEX(N''@'',@email),@local nvarchar(254),@domain nvarchar(254),@last_dot int,@tld nvarchar(254);
      SET @local=LEFT(@email,CASE WHEN @at>0 THEN @at-1 ELSE 0 END);
      SET @domain=SUBSTRING(@email,@at+1,254);
      SET @last_dot=CHARINDEX(N''.'',REVERSE(@domain));
      SET @tld=RIGHT(@domain,CASE WHEN @last_dot>0 THEN @last_dot-1 ELSE 0 END);
      IF @at<=1 OR CHARINDEX(N''@'',@domain)<>0 OR @local COLLATE Latin1_General_100_BIN2 LIKE N''%[^A-Za-z0-9_''''+.-]%''
        OR LEFT(@local,1)=N''.'' OR @local LIKE N''%..%'' OR RIGHT(@local,1) COLLATE Latin1_General_100_BIN2 NOT LIKE N''[A-Za-z0-9_+-]''
        OR @domain COLLATE Latin1_General_100_BIN2 LIKE N''%[^a-z0-9.-]%'' OR @last_dot<=1
        OR @domain LIKE N''%..%'' OR EXISTS(SELECT 1 FROM STRING_SPLIT(@domain,N''.'') WHERE value=N'''' OR LEFT(value,1) COLLATE Latin1_General_100_BIN2 NOT LIKE N''[a-z0-9]'')
        OR DATALENGTH(@tld)<4 OR @tld COLLATE Latin1_General_100_BIN2 LIKE N''%[^a-z]%''
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    END;
    IF @code IS NULL OR NOT (DATALENGTH(@code) BETWEEN 2 AND 120 AND DATALENGTH(@code)=DATALENGTH(TRIM(@whitespace FROM @code COLLATE Latin1_General_100_BIN2))) BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    -- All accepted codes exclude surrounding ECMAScript whitespace, including SQL padded trailing spaces.
    IF EXISTS(SELECT 1 FROM dbo.suppliers WITH(UPDLOCK,HOLDLOCK,INDEX(UQ_suppliers_code)) WHERE code=@code COLLATE Latin1_General_100_BIN2)
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    INSERT dbo.suppliers(code,name,contact_name,phone,email,title_fa,title_en,active)
      VALUES(@code,@name,@contact_name,@phone,@email,@title_fa,@title_en,1);
    DECLARE @supplier int=CONVERT(int,SCOPE_IDENTITY());
    DECLARE @changed TABLE(field nvarchar(32) PRIMARY KEY);
    INSERT @changed VALUES(N''name'');
    IF @contact_name IS NOT NULL INSERT @changed VALUES(N''contactName'');
    IF @phone IS NOT NULL INSERT @changed VALUES(N''phone'');
    IF @email IS NOT NULL INSERT @changed VALUES(N''email'');
    IF @title_fa IS NOT NULL INSERT @changed VALUES(N''titleFa'');
    IF @title_en IS NOT NULL INSERT @changed VALUES(N''titleEn'');
    DECLARE @delta nvarchar(max)=(SELECT @supplier AS id,@code AS code,CONVERT(bit,1) AS active,
      JSON_QUERY((SELECT field FROM @changed ORDER BY field FOR JSON PATH)) AS changedFields FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      VALUES(@actor,N''catalog.suppliers.create'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 43,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@supplier;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@supplier AS resource_id;
END;';
    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.EditSupplierMetadata
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@supplier int,@expected_state nvarchar(4000),@name nvarchar(4000),@has_contact_name bit,@contact_name nvarchar(4000),@has_phone bit,@phone nvarchar(4000),@has_email bit,@email nvarchar(4000),@has_title_fa bit,@title_fa nvarchar(4000),@has_title_en bit,@title_en nvarchar(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 44,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
      OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.read'',N''catalog.suppliers.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.update'',N''catalog.suppliers.update'',@now)=0
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    IF @has_contact_name IS NULL OR (@has_contact_name=0 AND @contact_name IS NOT NULL)
      OR @has_phone IS NULL OR (@has_phone=0 AND @phone IS NOT NULL)
      OR @has_email IS NULL OR (@has_email=0 AND @email IS NOT NULL)
      OR @has_title_fa IS NULL OR (@has_title_fa=0 AND @title_fa IS NOT NULL)
      OR @has_title_en IS NULL OR (@has_title_en=0 AND @title_en IS NOT NULL) BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    -- The trusted adapter applies shared Unicode normalization. Validate the complete canonical field envelope independently in SQL.
    DECLARE @whitespace nvarchar(32)=NCHAR(9)+NCHAR(10)+NCHAR(11)+NCHAR(12)+NCHAR(13)+NCHAR(32)+NCHAR(160)+NCHAR(5760)+NCHAR(8192)+NCHAR(8193)+NCHAR(8194)+NCHAR(8195)+NCHAR(8196)+NCHAR(8197)+NCHAR(8198)+NCHAR(8199)+NCHAR(8200)+NCHAR(8201)+NCHAR(8202)+NCHAR(8232)+NCHAR(8233)+NCHAR(8239)+NCHAR(8287)+NCHAR(12288)+NCHAR(65279);
    IF @name IS NULL OR NOT (DATALENGTH(@name) BETWEEN 2 AND 320 AND DATALENGTH(@name)=DATALENGTH(TRIM(@whitespace FROM @name COLLATE Latin1_General_100_BIN2))) OR NOT (@contact_name IS NULL OR (DATALENGTH(@contact_name) BETWEEN 2 AND 200 AND DATALENGTH(@contact_name)=DATALENGTH(TRIM(@whitespace FROM @contact_name COLLATE Latin1_General_100_BIN2))))
      OR NOT (@phone IS NULL OR (DATALENGTH(@phone) BETWEEN 4 AND 32 AND LEFT(@phone,1) COLLATE Latin1_General_100_BIN2=N''+'' AND SUBSTRING(@phone,2,1) COLLATE Latin1_General_100_BIN2 LIKE N''[1-9]'' AND SUBSTRING(@phone,2,16) COLLATE Latin1_General_100_BIN2 NOT LIKE N''%[^0-9]%'')) OR NOT (@email IS NULL OR (DATALENGTH(@email) BETWEEN 2 AND 508 AND DATALENGTH(@email)=DATALENGTH(TRIM(@whitespace FROM @email COLLATE Latin1_General_100_BIN2))))
      OR NOT (@title_fa IS NULL OR (DATALENGTH(@title_fa) BETWEEN 2 AND 320 AND DATALENGTH(@title_fa)=DATALENGTH(TRIM(@whitespace FROM @title_fa COLLATE Latin1_General_100_BIN2)))) OR NOT (@title_en IS NULL OR (DATALENGTH(@title_en) BETWEEN 2 AND 320 AND DATALENGTH(@title_en)=DATALENGTH(TRIM(@whitespace FROM @title_en COLLATE Latin1_General_100_BIN2))))
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    IF @email IS NOT NULL
    BEGIN
      DECLARE @at int=CHARINDEX(N''@'',@email),@local nvarchar(254),@domain nvarchar(254),@last_dot int,@tld nvarchar(254);
      SET @local=LEFT(@email,CASE WHEN @at>0 THEN @at-1 ELSE 0 END);
      SET @domain=SUBSTRING(@email,@at+1,254);
      SET @last_dot=CHARINDEX(N''.'',REVERSE(@domain));
      SET @tld=RIGHT(@domain,CASE WHEN @last_dot>0 THEN @last_dot-1 ELSE 0 END);
      IF @at<=1 OR CHARINDEX(N''@'',@domain)<>0 OR @local COLLATE Latin1_General_100_BIN2 LIKE N''%[^A-Za-z0-9_''''+.-]%''
        OR LEFT(@local,1)=N''.'' OR @local LIKE N''%..%'' OR RIGHT(@local,1) COLLATE Latin1_General_100_BIN2 NOT LIKE N''[A-Za-z0-9_+-]''
        OR @domain COLLATE Latin1_General_100_BIN2 LIKE N''%[^a-z0-9.-]%'' OR @last_dot<=1
        OR @domain LIKE N''%..%'' OR EXISTS(SELECT 1 FROM STRING_SPLIT(@domain,N''.'') WHERE value=N'''' OR LEFT(value,1) COLLATE Latin1_General_100_BIN2 NOT LIKE N''[a-z0-9]'')
        OR DATALENGTH(@tld)<4 OR @tld COLLATE Latin1_General_100_BIN2 LIKE N''%[^a-z]%''
        BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    END;
    IF @supplier IS NULL OR @supplier<=0 OR @expected_state IS NULL OR DATALENGTH(@expected_state)<>128
      OR @expected_state COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9A-F]%'' BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@code nvarchar(60),@old_active bit,@old_name nvarchar(160),
      @old_contact_name nvarchar(100),@old_phone nvarchar(16),@old_email nvarchar(254),@old_title_fa nvarchar(160),@old_title_en nvarchar(160);
    SELECT @code=s.code,@old_active=s.active,@old_name=s.name,@old_contact_name=s.contact_name,
      @old_phone=s.phone,@old_email=s.email,@old_title_fa=s.title_fa,@old_title_en=s.title_en,
      @state=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',
      (SELECT s.id AS id,s.code AS code,s.name AS name,s.contact_name AS contactName,
       s.phone AS phone,s.email AS email,s.title_fa AS titleFa,s.title_en AS titleEn,s.active AS active
       FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.suppliers s WITH(XLOCK,HOLDLOCK,INDEX(PK_suppliers)) WHERE s.id=@supplier;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2 BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    -- Preserve omitted values, including nulls. Use binary comparisons and lengths for exact changes.
    IF @has_contact_name=0 SET @contact_name=@old_contact_name;
    IF @has_phone=0 SET @phone=@old_phone;
    IF @has_email=0 SET @email=@old_email;
    IF @has_title_fa=0 SET @title_fa=@old_title_fa;
    IF @has_title_en=0 SET @title_en=@old_title_en;
    DECLARE @changed TABLE(field nvarchar(32) PRIMARY KEY);
    IF EXISTS(SELECT @old_name COLLATE Latin1_General_100_BIN2,DATALENGTH(@old_name) EXCEPT SELECT @name COLLATE Latin1_General_100_BIN2,DATALENGTH(@name)) INSERT @changed VALUES(N''name'');
    IF EXISTS(SELECT @old_contact_name COLLATE Latin1_General_100_BIN2,DATALENGTH(@old_contact_name) EXCEPT SELECT @contact_name COLLATE Latin1_General_100_BIN2,DATALENGTH(@contact_name)) INSERT @changed VALUES(N''contactName'');
    IF EXISTS(SELECT @old_phone COLLATE Latin1_General_100_BIN2,DATALENGTH(@old_phone) EXCEPT SELECT @phone COLLATE Latin1_General_100_BIN2,DATALENGTH(@phone)) INSERT @changed VALUES(N''phone'');
    IF EXISTS(SELECT @old_email COLLATE Latin1_General_100_BIN2,DATALENGTH(@old_email) EXCEPT SELECT @email COLLATE Latin1_General_100_BIN2,DATALENGTH(@email)) INSERT @changed VALUES(N''email'');
    IF EXISTS(SELECT @old_title_fa COLLATE Latin1_General_100_BIN2,DATALENGTH(@old_title_fa) EXCEPT SELECT @title_fa COLLATE Latin1_General_100_BIN2,DATALENGTH(@title_fa)) INSERT @changed VALUES(N''titleFa'');
    IF EXISTS(SELECT @old_title_en COLLATE Latin1_General_100_BIN2,DATALENGTH(@old_title_en) EXCEPT SELECT @title_en COLLATE Latin1_General_100_BIN2,DATALENGTH(@title_en)) INSERT @changed VALUES(N''titleEn'');
    IF EXISTS(SELECT 1 FROM @changed)
    BEGIN
      UPDATE dbo.suppliers SET name=@name,contact_name=@contact_name,phone=@phone,email=@email,title_fa=@title_fa,title_en=@title_en WHERE id=@supplier;
      IF @@ROWCOUNT<>1 THROW 51966,''Supplier metadata update row count differs.'',1;
    END;
    DECLARE @delta nvarchar(max)=(SELECT @supplier AS id,@code AS code,
      JSON_QUERY((SELECT field FROM @changed ORDER BY field FOR JSON PATH)) AS changedFields FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      VALUES(@actor,N''catalog.suppliers.update'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 44,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@supplier;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@supplier AS resource_id;
END;';
    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.ArchiveSupplier
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@supplier int,@expected_state nvarchar(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 45,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
      OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.read'',N''catalog.suppliers.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.archive'',N''catalog.suppliers.archive'',@now)=0
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    IF @supplier IS NULL OR @supplier<=0 OR @expected_state IS NULL OR DATALENGTH(@expected_state)<>128
      OR @expected_state COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9A-F]%'' BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@code nvarchar(60),@old_active bit,@old_name nvarchar(160),
      @old_contact_name nvarchar(100),@old_phone nvarchar(16),@old_email nvarchar(254),@old_title_fa nvarchar(160),@old_title_en nvarchar(160);
    SELECT @code=s.code,@old_active=s.active,@old_name=s.name,@old_contact_name=s.contact_name,
      @old_phone=s.phone,@old_email=s.email,@old_title_fa=s.title_fa,@old_title_en=s.title_en,
      @state=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',
      (SELECT s.id AS id,s.code AS code,s.name AS name,s.contact_name AS contactName,
       s.phone AS phone,s.email AS email,s.title_fa AS titleFa,s.title_en AS titleEn,s.active AS active
       FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.suppliers s WITH(XLOCK,HOLDLOCK,INDEX(PK_suppliers)) WHERE s.id=@supplier;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2 BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    -- Same current state is a successful idempotent transition, with its own bound audit/receipt.
    -- The unresolved-purchase guard is added only when authoritative purchasing persistence is deployed.
    IF @old_active<>0
    BEGIN
      UPDATE dbo.suppliers SET active=0 WHERE id=@supplier;
      IF @@ROWCOUNT<>1 THROW 51966,''Supplier activity update row count differs.'',1;
    END;
    DECLARE @delta nvarchar(max)=(SELECT @supplier AS id,@code AS code,@old_active AS beforeActive,
      CONVERT(bit,0) AS afterActive FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      VALUES(@actor,N''catalog.suppliers.archive'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 45,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@supplier;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@supplier AS resource_id;
END;';
    EXEC sys.sp_executesql N'CREATE PROCEDURE guarded.RestoreSupplier
    @request_id uniqueidentifier,@issued_at datetime2(7),@binding varbinary(32),@request varbinary(32),@key_version smallint,
    @actor int,@actor_session nvarchar(64),@supplier int,@expected_state nvarchar(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 1;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt 46,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    DECLARE @now datetime2(7)=SYSUTCDATETIME();
    IF NOT EXISTS(SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor AND revoked_at IS NULL AND expires_at>@now)
      OR guarded.StaffAction(@actor,N''staff.enter'',N''staff.access'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.management.read'',N''catalog.management.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.read'',N''catalog.suppliers.read'',@now)=0
      OR guarded.StaffAction(@actor,N''catalog.suppliers.restore'',N''catalog.suppliers.restore'',@now)=0
      BEGIN SELECT 1 AS contract_version,3 AS outcome,N''FORBIDDEN'' AS reason; RETURN; END;
    IF @supplier IS NULL OR @supplier<=0 OR @expected_state IS NULL OR DATALENGTH(@expected_state)<>128
      OR @expected_state COLLATE Latin1_General_100_BIN2 LIKE N''%[^0-9A-F]%'' BEGIN SELECT 1 AS contract_version,3 AS outcome,N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @state varchar(64),@code nvarchar(60),@old_active bit,@old_name nvarchar(160),
      @old_contact_name nvarchar(100),@old_phone nvarchar(16),@old_email nvarchar(254),@old_title_fa nvarchar(160),@old_title_en nvarchar(160);
    SELECT @code=s.code,@old_active=s.active,@old_name=s.name,@old_contact_name=s.contact_name,
      @old_phone=s.phone,@old_email=s.email,@old_title_fa=s.title_fa,@old_title_en=s.title_en,
      @state=CONVERT(varchar(64),HASHBYTES(''SHA2_256'',
      (SELECT s.id AS id,s.code AS code,s.name AS name,s.contact_name AS contactName,
       s.phone AS phone,s.email AS email,s.title_fa AS titleFa,s.title_en AS titleEn,s.active AS active
       FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2)
    FROM dbo.suppliers s WITH(XLOCK,HOLDLOCK,INDEX(PK_suppliers)) WHERE s.id=@supplier;
    IF @state IS NULL BEGIN SELECT 1 AS contract_version,3 AS outcome,N''NOT_FOUND'' AS reason; RETURN; END;
    IF @state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2 BEGIN SELECT 1 AS contract_version,3 AS outcome,N''CONFLICT'' AS reason; RETURN; END;
    -- Same current state is a successful idempotent transition, with its own bound audit/receipt.
    -- The unresolved-purchase guard is added only when authoritative purchasing persistence is deployed.
    IF @old_active<>1
    BEGIN
      UPDATE dbo.suppliers SET active=1 WHERE id=@supplier;
      IF @@ROWCOUNT<>1 THROW 51966,''Supplier activity update row count differs.'',1;
    END;
    DECLARE @delta nvarchar(max)=(SELECT @supplier AS id,@code AS code,@old_active AS beforeActive,
      CONVERT(bit,1) AS afterActive FOR JSON PATH,WITHOUT_ARRAY_WRAPPER,INCLUDE_NULL_VALUES);
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
      VALUES(@actor,N''catalog.suppliers.restore'',N''applied'',@now,@delta);
    EXEC guarded.WriteReceipt 46,@request_id,@issued_at,@binding,@request,@key_version,1,N''OK'',@supplier;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@supplier AS resource_id;
END;';
    EXEC sys.sp_executesql N'ALTER PROCEDURE guarded.RecordVerifiedRejection
    @request_id uniqueidentifier, @issued_at datetime2(7), @binding varbinary(32), @request varbinary(32), @key_version smallint,
    @actor int, @actor_session nvarchar(64), @original_id smallint, @action nvarchar(100), @reason nvarchar(24)
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    DECLARE @now datetime2(7) = SYSUTCDATETIME();

    IF @reason IS NULL OR @reason NOT IN (N''INVALID_INPUT'',N''UNAUTHENTICATED'',N''FORBIDDEN'',N''NOT_FOUND'',N''CONFLICT'',N''EXPIRED'')
        OR @action IS NULL OR NOT EXISTS (
        SELECT 1 FROM (VALUES (1,N''account.provisionStaff''),(2,N''account.provisionCustomer''),(5,N''account.update''),
            (6,N''account.renewInvitation''),(7,N''account.deactivate''),(8,N''account.reactivate''),(26,N''account.restorePendingActivation''),(18,N''role.create''),
            (19,N''role.update''),(20,N''role.deactivate''),(21,N''assignment.userRoleGrant''),(21,N''assignment.userRoleRevoke''),
            (22,N''assignment.rolePermissionGrant''),(22,N''assignment.rolePermissionRevoke''),(23,N''account.superAdminUpdate''),(28,N''catalog.categories.create''),(29,N''catalog.categories.update''),(30,N''catalog.categories.move''),(31,N''catalog.units.create''),(32,N''catalog.units.update''),(33,N''catalog.units.remove''),(34,N''catalog.products.create''),(35,N''catalog.products.update''),(36,N''catalog.products.publish''),(37,N''catalog.variants.update''),(38,N''catalog.variants.create''),(39,N''catalog.variants.units.update''),(40,N''catalog.prices.create''),(41,N''catalog.prices.update''),(42,N''catalog.prices.remove''),(43,N''catalog.suppliers.create''),(44,N''catalog.suppliers.update''),(45,N''catalog.suppliers.archive''),(46,N''catalog.suppliers.restore'')) actions(id,code)
        WHERE id=@original_id AND code=@action COLLATE Latin1_General_100_BIN2) BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit,@audit int;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled=1 RETURN;
    IF NOT EXISTS (SELECT 1 FROM dbo.auth_sessions WHERE external_id=@actor_session AND user_id=@actor)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''UNAUTHENTICATED'' AS reason; RETURN; END;
    INSERT dbo.authorization_audit(actor_id,action_code,outcome,occurred_at,safe_delta)
        VALUES (@actor,@action,N''rejected'',@now,N''{"reason":"''+@reason+N''"}'');
    SET @audit=CONVERT(int,SCOPE_IDENTITY());
    EXEC guarded.WriteReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,3,@reason;
    SELECT 1 AS contract_version,1 AS outcome,N''OK'' AS reason,@audit AS audit_id;
END;';
    EXEC sys.sp_executesql N'ALTER PROCEDURE guarded.ReadOperationReceipt
    @request_id uniqueidentifier, @issued_at datetime2(7), @original_id smallint, @binding varbinary(32), @request varbinary(32), @key_version smallint
AS
BEGIN
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 4000;
    EXEC guarded.LockBoundary 0;
    IF @original_id IS NULL OR NOT (@original_id BETWEEN 1 AND 8 OR @original_id IN (11,12,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46) OR @original_id BETWEEN 14 AND 23)
        BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''INVALID_INPUT'' AS reason; RETURN; END;
    DECLARE @handled bit;
    EXEC guarded.ClaimReceipt @original_id,@request_id,@issued_at,@binding,@request,@key_version,@handled OUTPUT;
    IF @handled = 0 BEGIN SELECT 1 AS contract_version, 3 AS outcome, N''NOT_FOUND'' AS reason; RETURN; END;
END;';
    DECLARE @definitions TABLE(code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,label nvarchar(100),permission_type_id int,entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2,http_method nvarchar(8),route_template nvarchar(300));
    INSERT @definitions SELECT code,label,permission_type_id,entry_key,http_method,route_template FROM OPENJSON(@manifest,'$.operations') WITH(code nvarchar(100),label nvarchar(100),permission_type_id int '$.permissionTypeId',entry_key nvarchar(150) '$.entryKey',http_method nvarchar(8) '$.method',route_template nvarchar(300) '$.route');
    DECLARE @endpoints TABLE(code nvarchar(100) COLLATE Latin1_General_100_BIN2,entry_key nvarchar(150) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,permission_type_id int,http_method nvarchar(8),route_template nvarchar(300));
    INSERT @endpoints SELECT code,entry_key,permission_type_id,http_method,route_template FROM OPENJSON(@manifest,'$.endpoints') WITH(code nvarchar(100),entry_key nvarchar(150) '$.entryKey',permission_type_id int '$.permissionTypeId',http_method nvarchar(8) '$.method',route_template nvarchar(300) '$.route');
    DECLARE @permissions TABLE(id int,code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
    DECLARE @actions TABLE(id int,code nvarchar(100) COLLATE Latin1_General_100_BIN2 PRIMARY KEY);
    DECLARE @now datetime2=SYSUTCDATETIME();
    INSERT dbo.permissions(permission_type_id,code,label,description,active) OUTPUT inserted.id,inserted.code INTO @permissions SELECT permission_type_id,code,label,label,1 FROM @definitions;
    INSERT dbo.trusted_actions(code,permission_id,account_type_id,active,registry_version) OUTPUT inserted.id,inserted.code INTO @actions SELECT code,id,101,1,N'SUPPLIER-API-001' FROM @permissions;
    INSERT dbo.role_permissions(role_id,permission_id,granted_at) SELECT 201,id,@now FROM @permissions;
    INSERT dbo.action_endpoints(action_id,kind,route_template,http_method,entry_key) SELECT a.id,N'REST',d.route_template,d.http_method,d.entry_key FROM @endpoints d JOIN @actions a ON a.code=d.code;

    GRANT SELECT ON OBJECT::dbo.suppliers TO [ProductFlow_Runtime];
    GRANT EXECUTE ON OBJECT::guarded.CreateSupplier TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.EditSupplierMetadata TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.ArchiveSupplier TO [ProductFlow_GuardedExecutor];
    GRANT EXECUTE ON OBJECT::guarded.RestoreSupplier TO [ProductFlow_GuardedExecutor];
    INSERT @expected_grants VALUES (N'CreateSupplier'),(N'EditSupplierMetadata'),(N'ArchiveSupplier'),(N'RestoreSupplier');
    IF EXISTS(SELECT 1 FROM @expected_grants e WHERE NOT EXISTS(SELECT 1 FROM sys.database_permissions dp
        WHERE dp.grantee_principal_id=@executor_id AND dp.class=1 AND dp.minor_id=0 AND dp.state=N'G'
          AND dp.permission_name=N'EXECUTE' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        OR EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.grantee_principal_id=@executor_id AND dp.permission_name=N'EXECUTE'
          AND NOT EXISTS(SELECT 1 FROM @expected_grants e WHERE dp.class=1 AND dp.minor_id=0 AND dp.state=N'G' AND dp.major_id=OBJECT_ID(N'guarded.'+e.name,N'P')))
        THROW 51967,'Guarded EXECUTE inventory differs.',1;
    IF EXISTS(SELECT 1 FROM sys.database_permissions dp
      WHERE dp.grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),@executor_id,DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')) AND dp.state IN(N'G',N'W')
        AND ((dp.permission_name IN(N'INSERT',N'UPDATE',N'DELETE',N'ALTER',N'CONTROL',N'TAKE OWNERSHIP') AND (dp.class=0 OR (dp.class=3 AND dp.major_id IN(SCHEMA_ID(N'dbo'),SCHEMA_ID(N'guarded'))) OR (dp.class=1 AND dp.major_id IN(OBJECT_ID(N'dbo.units'),OBJECT_ID(N'dbo.products'),OBJECT_ID(N'dbo.product_variants'),OBJECT_ID(N'dbo.variant_units'),OBJECT_ID(N'dbo.unit_compatibilities'),OBJECT_ID(N'dbo.product_prices'),OBJECT_ID(N'dbo.suppliers'),OBJECT_ID(N'dbo.product_categories'),OBJECT_ID(N'dbo.guarded_operation_receipts'),OBJECT_ID(N'dbo.permissions'),OBJECT_ID(N'dbo.trusted_actions'),OBJECT_ID(N'dbo.role_permissions'),OBJECT_ID(N'dbo.action_endpoints'),OBJECT_ID(N'dbo.authorization_audit')))))
          OR (dp.permission_name=N'EXECUTE' AND (dp.class=0 OR (dp.class=3 AND dp.major_id=SCHEMA_ID(N'guarded'))))))
      THROW 51967,'Unexpected scoped direct write or broad EXECUTE grant.',1;

    IF (SELECT COUNT(*) FROM @permissions)<>5 OR (SELECT COUNT(*) FROM @actions)<>5 OR (SELECT COUNT(*) FROM @endpoints)<>6
       OR (SELECT COUNT(*) FROM dbo.permissions)<>63 OR (SELECT COUNT(*) FROM dbo.trusted_actions)<>74 OR (SELECT COUNT(*) FROM dbo.role_permissions)<>87 OR (SELECT COUNT(*) FROM dbo.action_endpoints)<>42
       OR EXISTS (SELECT 1 FROM @endpoints d WHERE NOT EXISTS(
          SELECT 1 FROM dbo.permissions p JOIN dbo.trusted_actions a ON a.permission_id=p.id
          JOIN dbo.role_permissions rp ON rp.permission_id=p.id JOIN dbo.action_endpoints ep ON ep.action_id=a.id
          WHERE p.code COLLATE Latin1_General_100_BIN2=d.code COLLATE Latin1_General_100_BIN2
            AND a.code COLLATE Latin1_General_100_BIN2=d.code COLLATE Latin1_General_100_BIN2 AND p.permission_type_id=d.permission_type_id AND p.active=1
            AND a.active=1 AND a.account_type_id=101 AND a.registry_version=N'SUPPLIER-API-001' AND rp.role_id=201 AND rp.revoked_at IS NULL
            AND ep.kind=N'REST' AND ep.entry_key COLLATE Latin1_General_100_BIN2=d.entry_key COLLATE Latin1_General_100_BIN2
            AND ep.http_method COLLATE Latin1_General_100_BIN2=d.http_method COLLATE Latin1_General_100_BIN2 AND ep.route_template COLLATE Latin1_General_100_BIN2=d.route_template COLLATE Latin1_General_100_BIN2))
       OR EXISTS(SELECT 1 FROM dbo.role_permissions rp JOIN @permissions p ON p.id=rp.permission_id WHERE rp.role_id<>201 OR rp.revoked_at IS NOT NULL)
       OR EXISTS(SELECT 1 FROM sys.database_permissions dp WHERE dp.class=1 AND dp.major_id IN(OBJECT_ID(N'guarded.CreateSupplier'),OBJECT_ID(N'guarded.EditSupplierMetadata'),OBJECT_ID(N'guarded.ArchiveSupplier'),OBJECT_ID(N'guarded.RestoreSupplier')) AND NOT(dp.grantee_principal_id=@executor_id AND dp.minor_id=0 AND dp.state=N'G' AND dp.permission_name=N'EXECUTE'))
       OR (SELECT COUNT(*) FROM sys.database_permissions dp WHERE dp.class=1 AND dp.major_id=OBJECT_ID(N'dbo.suppliers') AND dp.minor_id=0 AND dp.grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND dp.permission_name=N'SELECT' AND dp.state=N'G')<>1 OR (SELECT COUNT(*) FROM sys.database_permissions dp WHERE dp.class=1 AND dp.major_id=OBJECT_ID(N'dbo.suppliers'))<>1
       OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>44
       OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>74
       OR NOT EXISTS(SELECT 1 FROM dbo.action_endpoints e JOIN dbo.trusted_actions a ON a.id=e.action_id WHERE e.id=12 AND e.entry_key=N'cat-read.lookups.get' AND e.http_method=N'GET' AND e.route_template=N'/api/v1/staff/catalog/management/lookups' AND a.code=N'catalog.management.read' AND a.active=1)
       THROW 51967,'Registry or grant reconciliation failed.',1;

    IF OBJECT_ID(N'dbo.suppliers',N'U') IS NULL OR (SELECT COUNT(*) FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.suppliers'))<>9
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.supplierColumns') WITH(name sysname,type sysname,max_length int,collation_name sysname,is_nullable bit,is_identity bit) e WHERE NOT EXISTS(
           SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'dbo.suppliers')
           AND c.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND TYPE_NAME(c.user_type_id) COLLATE Latin1_General_100_BIN2=e.type COLLATE Latin1_General_100_BIN2
           AND c.max_length=e.max_length AND ISNULL(c.collation_name,N'') COLLATE Latin1_General_100_BIN2=ISNULL(e.collation_name,N'') COLLATE Latin1_General_100_BIN2 AND c.is_nullable=e.is_nullable AND c.is_identity=e.is_identity))
       OR NOT EXISTS(SELECT 1 FROM sys.identity_columns WHERE object_id=OBJECT_ID(N'dbo.suppliers') AND name=N'id' AND TRY_CONVERT(int,seed_value)=1 AND TRY_CONVERT(int,increment_value)=1)
       OR EXISTS(SELECT 1 FROM sys.foreign_keys WHERE parent_object_id=OBJECT_ID(N'dbo.suppliers') OR referenced_object_id=OBJECT_ID(N'dbo.suppliers'))
       OR (SELECT COUNT(*) FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.suppliers') AND index_id>0)<>3
       OR (SELECT COUNT(*) FROM sys.index_columns WHERE object_id=OBJECT_ID(N'dbo.suppliers') AND key_ordinal>0)<>4
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.supplierIndexes') WITH(name sysname,column_name sysname,key_ordinal int,is_unique bit,is_primary_key bit,is_unique_constraint bit) e WHERE NOT EXISTS(
           SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
           WHERE i.object_id=OBJECT_ID(N'dbo.suppliers') AND i.name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2 AND c.name COLLATE Latin1_General_100_BIN2=e.column_name COLLATE Latin1_General_100_BIN2
           AND i.is_unique=e.is_unique AND i.is_primary_key=e.is_primary_key AND i.is_unique_constraint=e.is_unique_constraint AND ic.key_ordinal=e.key_ordinal AND i.is_disabled=0 AND i.has_filter=0 AND i.ignore_dup_key=0 AND i.is_hypothetical=0))
       OR (SELECT COUNT(*) FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.suppliers'))<>7
       OR EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.supplierChecks') e WHERE NOT EXISTS(SELECT 1 FROM sys.check_constraints c WHERE c.parent_object_id=OBJECT_ID(N'dbo.suppliers') AND c.name COLLATE Latin1_General_100_BIN2=e.[key] COLLATE Latin1_General_100_BIN2 AND c.is_disabled=0 AND c.is_not_trusted=0))
       OR (SELECT COUNT(*) FROM sys.default_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.suppliers'))<>1
       OR NOT EXISTS(SELECT 1 FROM sys.default_constraints d JOIN sys.columns c ON c.object_id=d.parent_object_id AND c.column_id=d.parent_column_id WHERE d.parent_object_id=OBJECT_ID(N'dbo.suppliers') AND c.name=N'active' AND d.name=N'DF_suppliers_active' AND REPLACE(REPLACE(REPLACE(d.definition,N'(',N''),N')',N''),N' ',N'')=N'1')
       THROW 51962,'Supplier physical inventory differs.',1;

    DECLARE @supplier_rows int;
    EXEC sys.sp_executesql N'SELECT @rows=COUNT(*) FROM dbo.suppliers;',N'@rows int OUTPUT',@rows=@supplier_rows OUTPUT;
    IF @supplier_rows<>0 THROW 51962,'Supplier master must start empty.',1;

    SET @definition=NULL; SET @trusted=0; SET @differences=NULL;
    SELECT @definition=definition,@trusted=CASE WHEN is_disabled=0 AND is_not_trusted=0 THEN 1 ELSE 0 END
    FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.guarded_operation_receipts') AND name=N'CK_guarded_receipt_procedure';
    SET @tokens=UPPER(REPLACE(REPLACE(REPLACE(REPLACE(@definition,N' ',N''),NCHAR(10),N''),NCHAR(13),N''),NCHAR(9),N''));
    SET @tokens=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@tokens,N'[PROCEDURE_ID]',N''),N'BETWEEN',N''),N'AND',N''),N'OR',N''),N'IN',N''),N'NOT',N'');
    IF @trusted<>1 OR @definition IS NULL OR @tokens COLLATE Latin1_General_100_BIN2 LIKE N'%[^0-9(),<>=!]%' COLLATE Latin1_General_100_BIN2
        THROW 51962,'Receipt constraint is not trusted or reviewable.',1;
    SET @comparison=N'SELECT @differences=SUM(CASE WHEN CASE WHEN ('+@definition+N') THEN 1 ELSE 0 END <> CASE WHEN procedure_id IN (1,2,3,4,5,6,7,8,11,12,14,15,16,17,18,19,20,21,22,23,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46) THEN 1 ELSE 0 END THEN 1 ELSE 0 END)
        FROM GENERATE_SERIES(CONVERT(int,-32768),CONVERT(int,32767),CONVERT(int,1)) g CROSS APPLY(SELECT CONVERT(smallint,g.value) AS procedure_id) p;';
    EXEC sys.sp_executesql @comparison,N'@differences int OUTPUT',@differences=@differences OUTPUT;
    IF ISNULL(@differences,-1)<>0 THROW 51962,'Receipt SMALLINT allowlist differs.',1;

    IF EXISTS(SELECT 1 FROM OPENJSON(@manifest,'$.postModuleHashes') e
        CROSS APPLY(SELECT TRIM(NCHAR(10)+NCHAR(13)+N' ' FROM REPLACE(OBJECT_DEFINITION(OBJECT_ID(N'guarded.'+e.[key],N'P')),NCHAR(13),N'')) AS definition) d
        CROSS APPLY(SELECT CONVERT(varchar(64),HASHBYTES('SHA2_256',CASE WHEN LEFT(d.definition,15) COLLATE Latin1_General_100_BIN2=N'ALTER PROCEDURE' COLLATE Latin1_General_100_BIN2 THEN STUFF(d.definition,1,5,N'CREATE') ELSE d.definition END),2) AS actual_hash) h
        WHERE ISNULL(h.actual_hash,'') COLLATE Latin1_General_100_BIN2<>e.value COLLATE Latin1_General_100_BIN2)
        THROW 51967,'Reviewed postModuleHashes module definitions differ.',1;

    INSERT dbo.authorization_audit(action_code,outcome,occurred_at,safe_delta)
    SELECT N'supplier-api.registryDeploy',N'applied',@now,(SELECT ORIGINAL_LOGIN() AS executionLogin,N'SUPPLIER-API-001' AS approval,@manifest_hash AS manifestSha256,@backup_id AS backupSetId,
      JSON_QUERY((SELECT id,code FROM @permissions ORDER BY code FOR JSON PATH)) AS permissions,
      JSON_QUERY((SELECT id,code FROM @actions ORDER BY code FOR JSON PATH)) AS actions,
      JSON_QUERY((SELECT rp.id,rp.role_id AS roleId,p.code FROM dbo.role_permissions rp JOIN @permissions p ON p.id=rp.permission_id ORDER BY p.code FOR JSON PATH)) AS rolePermissions,
      JSON_QUERY((SELECT e.id,e.entry_key AS entryKey FROM dbo.action_endpoints e JOIN @actions a ON a.id=e.action_id ORDER BY e.entry_key FOR JSON PATH)) AS endpoints FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    DECLARE @audit int=CONVERT(int,SCOPE_IDENTITY()),@final_count int=@@TRANCOUNT,@final_state int=XACT_STATE();
    IF @final_count<>1 OR @final_state<>1 THROW 51968,'Supplier deployment transaction is invalid.',1;
    COMMIT TRANSACTION;
    SELECT N'applied' AS outcome,@audit AS auditId,@trusted AS receiptConstraintTrusted,@differences AS receiptConstraintDifferences;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
