# Ten-batch delivery register

Baseline 9139096 CI success run 47977730228. Scheduler changes 57e9d50 pending fresh CI. No production deployment.

| Batch | Deliverable | Acceptance gate | Status |
|---|---|---|---|
| B01 | Canonical workforce identity | Registry inventory, stable aliases, unique IDs and existing callers preserved | Pending |
| B02 | Durable tenant lifecycle | Reactivation, revocation, restart, >500 events, two tenants | Partial prior fixes |
| B03 | Membership enforcement | Active membership on privileged actions, invalid claims, revoked users, live RLS | Partial prior fixes |
| B04 | Scheduler durability | Tenant-scoped definitions, failed execution handling, durable definitions, atomic claims and restart | Partial 57e9d50 |
| B05 | Bilateral vendor relationships | Explicit acceptance, scoped sharing, revocation and tenant isolation | Gated |
| B06 | Vendor onboarding | Canonical identity, free collaboration, independent workspace | Gated |
| B07 | Procurement | RFQ through invoice match, authorized payment handoff, idempotency | Gated |
| B08 | Agent exchange | Authenticated messages, replay protection, schema validation, policy enforcement | Gated |
| B09 | Subscriptions | Approved prices, verified billing, entitlement and webhook replay tests | Gated |
| B10 | Unified UI and certification | Original P0 journey, two-business E2E, accessibility, live staging evidence | Pending |

ADR-0006 and MVP_FEATURE_FREEZE remain authoritative. No P2 implementation before P0 certification or approved change control. No claims of completion from this register. Existing price catalogue retained pending approval. Scheduler definitions remain process-local; verify callers and regression tests before merge. No production secrets or migrations changed.
