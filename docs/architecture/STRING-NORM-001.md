# STRING-NORM-001 — Business string normalization

Owner-approved on December 6, 2026. Applies to existing and future business modules.

## Input and persistence contract

Accept uppercase, lowercase and mixed-case input. Preserve the user's draft while typing and after rejected submissions. At the application boundary, normalize applicable text with the shared Unicode lowercase and trim function, then run field and business validation before passing typed values to repositories. This applies to forms, REST, Server Actions, direct service calls, create, update, and import intake. Preserve the field's own required, optional, length, format and blank-value rules. Use actionable, localized correction guidance (BUG-003).

Apply the same normalization to search, free-text filters and comparable uniqueness keys. Keep query values parameterized and preserve existing authorization, ID tie-breakers, field allowlists and transaction boundaries. Match legacy display text case-insensitively without rewriting stored values. Reuse existing uniqueness rules and database constraints. Exact identifier lookup and case-insensitive duplicate detection can coexist, as they do for role codes.

| Class                                                                                                                                          | Treatment                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Display and account names, labels, descriptions, order notes, bilingual titles and free-text queries                                           | Trim and lowercase before validation. Only optional bilingual titles map blank text to NULL under their existing contract.                                                         |
| Persian and Arabic spelling                                                                                                                    | Preserve the submitted characters. The existing bilingual title search alone folds Arabic Yeh and Kaf into their Persian forms.                                                    |
| Passwords, confirmations, OTPs, tokens, cookies, keys, hashes, signatures, digests and opaque proofs                                           | Preserve case and apply the existing authentication or cryptographic contract.                                                                                                     |
| Paths, file names, URLs, media keys, external IDs, SKUs, barcodes, business and authorization codes, reference IDs, enums and translation keys | Preserve canonical spelling and case for exact lookup, storage and output. A text search across these fields may still use the existing case-insensitive search contract.          |
| Mobile, dates, numeric text, immutable history, audit and optimistic concurrency values, approved snapshots                                    | Preserve each field's existing format or exact comparison. Validate pinned imports for canonical new values without rewriting the approved source or its original business values. |

ACC-EXT-D02 adds a field-specific exception for optional contact email under UC-005. Trim surrounding whitespace, preserve local-part case, lowercase only the domain and validate the resulting mailbox before persistence. An optional blank email maps to NULL. Email implementation is pending. [UC-005 account fields](../use-cases/UC-005-account-provisioning.md#account-fields-and-lifecycle)

The optional PROFILE-002 field exception remains deferred.

The implemented boundaries cover account registration and administration (UC-005), authorization metadata (UC-007), catalog and order selectors (UC-004 and the seller-order workflows), order notes, the synthetic demo and bilingual title preparation. PROFILE-001 remains read-only. UC-008, UC-009, UC-015 and other future management forms must apply this policy when implemented. No bulk rewrite is planned.

## Automated verification

Focused contracts exercise mixed case, Persian and Arabic spelling, post-normalization validation, exact identifiers, password preservation, SQL parameter binding and case-insensitive text comparisons. Existing workflow tests verify normalized values at the write boundary. The pinned bilingual population generator validates canonical title input before emitting SQL while preserving the approved artifact bytes.

December 6, 2026 verification covered 105 focused unit and integration tests. TypeScript, TypeDoc, the project index and all 120 executable QA references also passed. Browser and live SQL Server results are separate from this offline evidence.

## Manual acceptance

Use the approved application test environment and synthetic records. Record each result under its stable ID and obtain explicit owner confirmation after all applicable checks pass.

1. **STRING-NORM-UAT-01 — NOT RUN.** On `/staff/settings/roles`, create a synthetic role with a mixed-case label and description and a mixed-case role code. Confirm the save, reopen it and edit the metadata. Labels and descriptions display in lowercase, the code keeps its exact case and a case-only duplicate code is rejected.
2. **STRING-NORM-UAT-02 — NOT RUN.** On `/auth/register`, submit a synthetic account name containing mixed Latin, Persian and Arabic text. Sign in with the exact original password. The account name has lowercase Latin text and the same Persian and Arabic spelling. A case-modified password is rejected.
3. **STRING-NORM-UAT-03 — NOT RUN.** On `/catalog` and `/staff/orders/create`, search with equivalent upper-, lower- and mixed-case terms. Verify the same rows, filtered counts and page order. Select a legacy category or group where applicable. Existing labels retain their stored spelling and the selection still returns the expected records.
4. **STRING-NORM-UAT-04 — NOT RUN.** On `/staff/orders/create`, save a synthetic draft with a mixed-case note and reopen it. The saved note is lowercase. Try an overlong draft note or a blank note for a transition that requires one. The existing validation feedback appears and the invalid submission leaves the saved order unchanged.
5. **STRING-NORM-UAT-05 — NOT RUN.** In a title-enabled test environment, on `/staff/settings/roles` edit both titles and clear one through the existing form. Confirm the other keeps its Persian or Arabic spelling or lowercase English value, as applicable. Reload and verify search and fallback with the cleared title.

Owner confirmation pending.
