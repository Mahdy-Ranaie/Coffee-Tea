# Manual authentication testing

## Start the local app

1. Install locked dependencies with `npm ci`.
2. Set `DEV_AUTH_ENABLED=true` and `DEV_CREDENTIAL_AUTH_ENABLED=true` in your ignored `.env.local`. Use the default fixture profile and `DEV_AUTH_MAILBOX=local`.
3. Run `npm run auth:fixtures` and then `npm run dev`.
4. Open `data/local/manual-login-accounts.json` in a local editor. Open [the local sign-in page](http://127.0.0.1:3000/auth/login) and type an active account’s mobile and password. **Show password** helps check what you typed. Use the same host name throughout each test.

The app reads verified Argon2id hashes from `data/local/synthetic-password-hashes.json`. Keep both files private. The credentials belong to reserved fictional North American numbers and all codes stay in a local mailbox. [NANPA 555 line-number reservations](https://www.nanpa.com/numbering/555-line-numbers)

## Account and ownership checks

Use these existing fixtures as the primary manual accounts. The names and IDs match the JSON inventory.

| Manual account       | Fixture name           |  ID |
| -------------------- | ---------------------- | --: |
| Development Admin    | Development Admin      |   1 |
| Development Seller   | Development Seller A   |   2 |
| Development Customer | Development Customer A |   4 |

Open **Manage accounts** from staff navigation when the signed-in account has the current account-list grant. Account changes require their own grants.

Names below omit the shared **Development** prefix. The JSON lists each account’s precise role names, expected result, customer ID and initial allocation IDs.

| Accounts                           | Expected area | What to check                                                                                                                                 |
| ---------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin, Super Admin B               | Staff         | Access settings, current grants and the protected Super Admin controls                                                                        |
| Admin A, Admin B                   | Staff         | Order management for authorized transitions. Account and RBAC administration require delegated grants                                         |
| Seller A, Seller B, Seller C       | Staff         | Create and read own drafts within permissions. Test A and B with existing allocations and C against an item with insufficient allocated stock |
| Accountant, Accountant B           | Staff         | Staff dashboard. Attempt order editing and access settings with their default grants                                                          |
| Customer A, Customer B, Customer C | Customer      | Compare customer references and their own visible order and invoice records                                                                   |
| Multi-role Staff                   | Staff         | Seller and Accountant grants combine. Use owned orders and current inventory allocations when testing                                         |
| Inactive Staff, Inactive Customer  | Sign-in       | Enter the configured password and expect generic rejection                                                                                    |
| Pending Staff, Pending Customer    | Sign-in       | Expect ordinary sign-in to fail. Use the activation form to verify the mobile and configure a first password                                  |

Use a separate browser profile for each simultaneous identity, or independent browser contexts in automation. Compare Seller A and B using one draft from each, and Customer A and B using their dashboard references. Sign out in one profile and verify that the other stays signed in. From a Super Admin profile, revoke a grant and reload or repeat the protected operation in the already signed-in second profile. Try deactivation with two sessions and verify both lose access.

## OTP, activation and recovery

Select **One-time code** or **Recover access**, enter the chosen mobile and request a code. Open the newest message for the matching purpose under `data/runtime/auth-otp/local/` and enter its six-digit `code` within five minutes. Each code is single-use, and resend becomes available after 60 seconds. Registration and activation use the same mailbox and normal sign-in follows first-password setup. Use unused numbers in the reserved fictional range for new registration tests.

Open [customer registration](http://127.0.0.1:3000/auth/register) or [pending-account activation](http://127.0.0.1:3000/auth/activate) directly before signing in.

## Reset behavior

`npm run auth:fixtures` preserves an existing matching pair. Stop the dev server, run `npm run auth:fixtures -- --reset`, and restart to generate new initial passwords. If you only need to restore passwords changed by recovery during a test, restart without regenerating. The process reloads the current hash file at startup or on first use. A running process preserves recovered passwords. Restart resets local session, account lifecycle, authorization, invitations and audit memory. JSON order history and stock changes remain in the separate order runtime directory.

Playwright uses an isolated credential profile, OTP mailbox and order runtime. Use [the verification report](TEST-STATUS.md) for automated evidence. Owner acceptance remains pending until you confirm the manual checks.
