---
name: Profile completion contract
description: User-approved completion scope and external backend limitations that native onboarding must preserve.
---

The December 5, 2026 signup/profile handoff supersedes the earlier standalone guide → Profile → announcements journey. Ordinary students now enter dashboard-first source choice; Curated has two setup steps, while Own Material needs only a valid name and any required public agreement.

**Why:** The user supplied the complete revised web journey and requested matching mobile UI, saying new users may sign up only with mobile going forward.

**How to apply:** Preserve phone-only public signup, existing shared web/GCP APIs, mobile tabs, institute safeguards, and all iOS/Android dependencies/configuration. Do not restore the obsolete standalone completion gate.

Public agreement is now server-versioned and embedded atomically in the final profile PATCH. Fetch authoritative onboarding status; do not infer acceptance from OTP, the legacy completion flag, or the separate institute agreement timestamp.

**Why:** The revised handoff explicitly establishes persisted public terms acceptance and separates it from institute terms.

**How to apply:** Required checkboxes start unticked, use returned policy versions, and are only marked saved on server acknowledgement. Status failures must block setup and offer retry.

The external backend can save a name-only Own Material profile while returning `profile_complete=false`. That legacy flag is not dashboard readiness. Source choice is a device-local preference keyed by account; name-only saves omit academic fields so saved curriculum survives source switching.

**Why:** The revised handoff requires Own Material to remain usable across later sign-ins without forcing academic setup or fabricating completion truth.

**How to apply:** Recompute readiness from authoritative agreement status, source choice, valid name and (only for Curated) saved board/class. Normal new Curated saves additionally require a medium from the exact loaded class list.

Curriculum requests and profile saves commit independently. The request endpoint has no documented idempotency or provisioning guarantee. Omitting curriculum IDs in profile PATCH does not clear existing saved IDs.

**Why:** The handoff documents separate commits and nullable-PATCH limitations; the mobile project does not own that backend.

**How to apply:** Prevalidate before creating requests, remember confirmed request results across save retries, and treat timeouts or unconfirmed responses as ambiguous rather than blindly retrying POST. Do not promise immediate curriculum availability or cleared IDs.
