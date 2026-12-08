# V3 Vendor Network Harmonization — Wave 0

Status: proposed execution contract; partial audit, not certification. Tracks #12; stacked on #11 at b8a4b0069a9b166311fe2fa8131823080231b724. Main baseline reported by PR: 39c7aaf71f7d71c97e4438e06fb94d707e07fa39. GitHub CI at PR head succeeded; historical 689 tests reported at d56b77d, not rerun. PR #11 is draft, 13 commits, 72 changed files.

## Canonical boundaries
ADR-0006 and MVP_FEATURE_FREEZE remain authoritative. MCP plans and reasons; Loop executes; existing registries own capability metadata; existing organization identity owns tenancy. No second runtime, registry, identity system or billing ledger. P2 expansion remains gated by P0 evidence or approved change control.

## Reconciliation matrix
| Area | Evidence | Required work / acceptance |
|---|---|---|
| Workforce | README 13 specialists; V3_AI_WORKFORCE_CERTIFICATION six executive IDs cfo,cmo,coo,cso,hrd,cto | Inventory actual registry and aliases; distinguish executive roles from operational capabilities; preserve IDs and contracts; do not assume 16 total; test unique IDs and resolution |
| Pricing | apps/web/app/pricing/page.tsx hardcodes $49/$149/custom; issue #12 proposes $99/$299/$599 and $79 vendor | Retain existing prices pending owner approval; canonical plan catalog, entitlements, usage caps and verified billing; no new price publication |
| Finance/invoices/customers/integrations | FEATURE_RUNTIME_MATRIX marks not built while pricing advertises related features | Verify actual routes and adapters; derive public availability from certified capabilities; remove unsupported claims or mark planned |
| Security | V3_GO_NO_GO reports conditional go but full RLS audit pending | Fresh live RLS negative tests, explicit cross-org sharing grants, revoke access, no implicit tenant visibility |
| Operations | FEATURE_RUNTIME_MATRIX reports 0047 hook, 0049 migration and AI key dependencies | Verify actual environment and sequential migrations, hook registration, provider readiness; never expose secrets; no production writes in Wave 0 |
| Runtime | TECH_DEBT identifies durable event/worker, approval resume, credentials, registry persistence gaps | Inspect implementation and tests at exact SHA; verify restart/retry, leases, idempotency, lifecycle and audit |
| UI | PR #11 marketing and auth changes | Reuse navigation and components; one Mission Control, persona-specific views; test browser and accessibility |

## Network extension contract
One verified organization may have multiple bilateral vendor relationships. Invitations require explicit acceptance; shared documents use scoped grants, revocation and audit. Vendor collaboration is free; independent automation is optional and billed once per organization. External messages are untrusted data; authenticate sender, validate schema, prevent replay and enforce policy outside model inference. No automatic money movement without authorized deterministic policy and payment provider.

## Golden scenario and gates
First P0 scenario: owner completes MRI, receives a recommendation, approves registered vendor invoice or quotation workflow, Loop executes and reports measurable outcome. Preserve landing-to-first-value metric. After P0 gate, expand to RFQ, quote, PO, receipt, invoice match, authorized payment handoff and reconciliation across two organizations.

## Remaining Wave 0 evidence
- [ ] Full source inventory: routes, schema/migrations, registry IDs, adapters, UI and tests; compare main and PR head.
- [ ] Run fresh lint/typecheck/build/test/arch:check on pinned baseline and record counts.
- [ ] Reconcile runtime matrix with actual code and hosted evidence; historical reports are not proof of current readiness.
- [ ] Confirm approved plan pricing, billing provider and actual entitlement model.
- [ ] Trace requirements to existing extension points and tests; new ADR only if existing boundaries demonstrably insufficient.
- [ ] Confirm live staging identity, RLS, provider readiness and durable execution before network pilot.

Release decision: GO for audit and extension design; NO-GO for commercial production. No runtime, schema, pricing or deployment changes in this documentation commit.
