# UC-020 order confirmation and completion

## ORDER-STOCK-001

An authorized confirmer can confirm a pending order with insufficient or zero eligible seller allocation. The current revision, recorded customer acceptance, saved-line validation, transition history, confirmed invoice snapshot and audit remain part of the existing workflow.

The order command response retains the order fields. A successful confirmation includes `confirmationStockWarnings`. Each row identifies the affected product, variant and SKU and reports the required, available and outstanding quantities in thousandths of the base unit. An empty list means the confirmation found sufficient allocation. The server groups demand across lines for each variant and evaluates stock within the existing transaction.

The confirmation dialog explains the stock policy before submission. After an affected confirmation, the detail page uses localized, non-blocking warning text and a status announcement under UI-MESSAGE-001. The status region is already available to assistive technology before the response arrives. The message lists the affected items and quantities in English, Persian and Arabic with the existing quantity formatter. Standard validation failures retain the existing error feedback.

The command route invokes the authorized application service. The SQL Server Unit of Work checks current grants and persists the transition, invoice and audit in one serializable transaction. Confirmation consumes and reserves zero stock. Completion still verifies eligible stock and deducts allocations under FIFO. If stock is insufficient at completion, the transaction rolls back without inventory movements or a final invoice. The database and guarded authorization contracts require no migration for this change.

Offline verification reused the existing order workflow and client transport suites. Eleven checks passed on the first run. The new warning check passed on focused retest after correcting the expected base unit from kilograms to grams. It verified partial and zero allocation, an unauthorized confirmer, the confirmed invoice and audit, unchanged inventory at confirmation and atomic rejection at completion.

## Manual acceptance

The owner explicitly accepted ORDER-STOCK-001 on December 14, 2026. The individual checklist statuses below reflect the available item-level evidence.

1. **ORDER-STOCK-UAT-01 — NOT RUN.** As an authorized confirmer, open an accepted pending synthetic order at `/staff/orders/<id>` with a positive shortage. Confirm it. The status changes to Confirmed and the warning lists the correct product, variant, SKU and required, available and outstanding quantities. The confirmation snapshot and audit are recorded and allocations retain their prior balances.
2. **ORDER-STOCK-UAT-02 — NOT RUN.** Confirm a pending synthetic order with zero allocation. Verify zero availability and the full outstanding quantity. Check warning text, number formatting and announcement in English, Persian and Arabic. An account lacking confirmation authority cannot perform the action.
3. **ORDER-STOCK-UAT-03 — NOT RUN.** Advance an affected order to Ready and attempt completion while stock is still insufficient. The action shows the existing stock error and the order remains Ready with its prior allocations and invoice history. Check that the normal sufficient-stock path confirms without a warning.
