# Database map

[Handbook](README.md) · [Engineering](engineering.md) · [Operations](operations.md)

The ordered SQL files define the database. Read later migrations for replacements and policy changes before relying on an early definition. This index lists objects where first declared. It is not a dump of user data.

## Following the relationships

* A profile connects to a book through membership. Book IDs scope sections, parties and activity. A section can link to a real account for checks. A party can exist without an authenticated user.
* A command holds a proposal and preview. Approvals collect votes. Posted entries group individual lines. Valuations form a dated parallel history. Follow reversal, replacement and supersession references to find the current effect.
* A loan links a section, borrower and manager to terms, funders, payments and shared evidence. A deal links sides to rounds, application accounts, applications, proceeds and outcomes. Cross-book offers require their own decisions.
* A profit split records its period and accounting checkpoint. Member shares and payout choices are distinct. Follow the linked payout entry before treating cash as paid.

## Migration sequence

| Migration | Tables declared here | SQL functions introduced or replaced |
|---|---|---|
| [`db/migrations/01_auth.sql`](../../db/migrations/01_auth.sql) | `"users"`, `"sessions"`, `"accounts"`, `"verifications"`, `"rate_limits"` | — |
| [`db/migrations/02_foundation.sql`](../../db/migrations/02_foundation.sql) | `app.currencies`, `app.section_types`, `app.account_codes`, `app.entry_kinds` | `app.current_user_id` |
| [`db/migrations/03_identity.sql`](../../db/migrations/03_identity.sql) | `app.profiles`, `app.user_preferences`, `app.notification_preferences`, `app.payment_methods`, `app.consents` | — |
| [`db/migrations/04_books.sql`](../../db/migrations/04_books.sql) | `app.books`, `app.book_members`, `app.parties`, `app.invitations`, `app.real_accounts`, `app.headings`, `app.sections`, `app.purposes`, `app.spending_categories`, `app.files` | — |
| [`db/migrations/05_workflow.sql`](../../db/migrations/05_workflow.sql) | `app.commands`, `app.approvals`, `app.approval_votes`, `app.issues` | — |
| [`db/migrations/06_ledger.sql`](../../db/migrations/06_ledger.sql) | `app.entries`, `app.entry_lines`, `app.valuations`, `app.verifications`, `app.entry_acks`, `app.attachments`, `app.corrections` | — |
| [`db/migrations/07_loans.sql`](../../db/migrations/07_loans.sql) | `app.loans`, `app.loan_terms`, `app.loan_funders`, `app.loan_events`, `app.loan_waivers`, `app.loan_reports`, `app.loan_acks`, `app.agreements`, `app.agreement_codes` | — |
| [`db/migrations/08_deals.sql`](../../db/migrations/08_deals.sql) | `app.deals`, `app.deal_sides`, `app.application_accounts`, `app.deal_accounts`, `app.deal_rounds`, `app.deal_round_sides`, `app.deal_applications`, `app.deal_results`, `app.deal_proceeds`, `app.deal_transfers`, `app.deal_outcomes`, `app.deal_acks` | — |
| [`db/migrations/09_profit_checks_imports.sql`](../../db/migrations/09_profit_checks_imports.sql) | `app.profit_splits`, `app.profit_split_shares`, `app.checks`, `app.imports`, `app.import_rows` | — |
| [`db/migrations/10_system.sql`](../../db/migrations/10_system.sql) | `app.notifications`, `app.outbox`, `app.push_subscriptions`, `app.ai_sessions`, `app.service_usage`, `app.rate_counters`, `app.job_runs`, `app.error_events`, `app.operator_access`, `app.audit_events` | — |
| [`db/migrations/11_helpers.sql`](../../db/migrations/11_helpers.sql) | — | `app.are_connected`, `app.book_role`, `app.book_today`, `app.can_write`, `app.is_admin`, `app.is_related`, `app.lock_book`, `app.locked_through`, `app.member_stake`, `app.my_member_id`, `app.readable_book_ids`, `app.writable_book_ids` |
| [`db/migrations/12_rules.sql`](../../db/migrations/12_rules.sql) | — | `app.agreement_rules`, `app.archive_rules`, `app.assert_entry`, `app.book_rules`, `app.check_line`, `app.command_at_commit`, `app.command_rules`, `app.correction_rules`, `app.deal_rules`, `app.entry_at_commit`, `app.forbid_change`, `app.import_row_rules`, `app.issue_rules`, `app.loan_at_commit`, `app.loan_child_rules`, `app.loan_event_rules`, `app.loan_rules`, `app.member_rules`, `app.outcome_at_commit`, `app.report_rules`, `app.round_at_commit`, `app.section_rules`, `app.share_rules`, `app.split_rules`, `app.stamp_actor`, `app.stamp_entry`, `app.stamp_valuation`, `app.take_seq`, `app.valuation_at_commit` |
| [`db/migrations/13_audit.sql`](../../db/migrations/13_audit.sql) | — | `app.audit_broken`, `app.audit_hash`, `app.audit_row` |
| [`db/migrations/14_actions.sql`](../../db/migrations/14_actions.sql) | — | `app.accept_agreement`, `app.accept_invitation`, `app.attach_agreement_pdf`, `app.cancel_approval`, `app.cancel_approvals_of`, `app.cast_vote`, `app.complete_profile`, `app.connect_party_book`, `app.create_approval`, `app.create_partnership`, `app.decide_invitation`, `app.decline_agreement`, `app.finish_invitation`, `app.hit_limit`, `app.invitation_for`, `app.is_borrower`, `app.my_invitations`, `app.notify`, `app.offer_linked_draft`, `app.override_vote`, `app.preview_invitation`, `app.report_payment`, `app.respond_to_deal`, `app.respond_to_loan`, `app.set_member`, `app.set_split_choice`, `app.settle_approval`, `app.start_agreement_code`, `app.sync_verified_email`, `app.unlink_party`, `app.use_quota`, `app.withdraw_report` |
| [`db/migrations/15_shared_views.sql`](../../db/migrations/15_shared_views.sql) | — | `app.book_people`, `app.file_for_reader`, `app.find_people`, `app.my_borrowed_loans`, `app.my_shared_deals`, `app.my_shared_loans`, `app.public_profile` |
| [`db/migrations/16_reporting.sql`](../../db/migrations/16_reporting.sql) | — | `app.balances`, `app.book_totals`, `app.integrity_problems`, `app.ledger_fingerprint`, `app.member_capital`, `app.section_values` |
| [`db/migrations/17_deletion.sql`](../../db/migrations/17_deletion.sql) | — | `app.cancel_deletion`, `app.finish_deletion`, `app.purge_personal_book`, `app.request_deletion`, `app.tidy_sign_in` |
| [`db/migrations/18_security.sql`](../../db/migrations/18_security.sql) | — | — |
| [`db/migrations/19_file_quota.sql`](../../db/migrations/19_file_quota.sql) | — | `app.file_quota_used` |
| [`db/migrations/20_storage_deletions.sql`](../../db/migrations/20_storage_deletions.sql) | `app.storage_deletions` | — |
| [`db/migrations/21_agreement_receipt.sql`](../../db/migrations/21_agreement_receipt.sql) | — | `app.agreement_receipt` |
| [`db/migrations/22_linked_parties.sql`](../../db/migrations/22_linked_parties.sql) | — | `app.my_linked_parties` |
| [`db/migrations/23_default_reconciliation.sql`](../../db/migrations/23_default_reconciliation.sql) | — | `app.integrity_problems` |
| [`db/migrations/24_borrower_history.sql`](../../db/migrations/24_borrower_history.sql) | — | `app.my_borrowed_loans` |
| [`db/migrations/25_approved_quantities.sql`](../../db/migrations/25_approved_quantities.sql) | — | `app.approved_quantities` |
| [`db/migrations/26_deal_revisions.sql`](../../db/migrations/26_deal_revisions.sql) | — | `app.my_shared_deals` |
| [`db/migrations/27_mirror_deals.sql`](../../db/migrations/27_mirror_deals.sql) | — | `app.mirror_event`, `app.mirror_offer_active`, `app.number_deal_event`, `app.sync_deal_offers` |
| [`db/migrations/28_native_currency.sql`](../../db/migrations/28_native_currency.sql) | — | `app.approved_native_amounts`, `app.check_native_amount` |
| [`db/migrations/29_profit_choices.sql`](../../db/migrations/29_profit_choices.sql) | — | `app.check_payout_split`, `app.choose_withdrawal`, `app.set_split_choice` |
| [`db/migrations/30_partnership_archive.sql`](../../db/migrations/30_partnership_archive.sql) | — | `app.can_write`, `app.lock_book`, `app.set_partnership_archive`, `app.writable_book_ids` |
| [`db/migrations/31_ipo_archive.sql`](../../db/migrations/31_ipo_archive.sql) | — | `app.my_shared_deals`, `app.set_ipo_archive`, `app.sync_deal_offers` |
| [`db/migrations/32_ipo_creator.sql`](../../db/migrations/32_ipo_creator.sql) | — | `app.can_manage_ipo`, `app.set_ipo_archive` |
| [`db/migrations/33_ipo_full_reversal.sql`](../../db/migrations/33_ipo_full_reversal.sql) | — | `app.set_ipo_archive` |
| [`db/migrations/34_record_management.sql`](../../db/migrations/34_record_management.sql) | — | `app.check_bank_registration`, `app.require_active_dimensions` |
| [`db/migrations/35_list_order.sql`](../../db/migrations/35_list_order.sql) | — | — |
| [`db/migrations/36_partnership_ipo_accounts.sql`](../../db/migrations/36_partnership_ipo_accounts.sql) | — | `app.share_ipo_accounts` |
| [`db/migrations/37_category_names.sql`](../../db/migrations/37_category_names.sql) | `app.category_names` | — |
| [`db/migrations/38_broker_movements.sql`](../../db/migrations/38_broker_movements.sql) | — | `app.check_native_amount` |

## Working with this schema

Read [the bootstrap](../../db/bootstrap/00_roles.sql) for login roles, [helpers](../../db/migrations/11_helpers.sql) for actor and book checks, [rules](../../db/migrations/12_rules.sql) for integrity, [audit](../../db/migrations/13_audit.sql) for evidence and [reporting](../../db/migrations/16_reporting.sql) for balances. The original [design dictionary](../technical/database/17-data-dictionary.md) predates many extensions. Use the SQL links above for actual columns, types, keys and later ALTER statements.

Use the migration runner with the owner connection. It takes a transaction-scoped advisory lock, stores checksums in `migrations.applied` and rejects edited applied files. It skips matching names and does not downgrade an ahead database. Add a new ordered migration, test a clean database and rehearse a populated upgrade separately. Preserve old entries, recheck grants and row policies, exercise an unrelated user and compare totals before and after.
