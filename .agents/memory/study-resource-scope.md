---
name: Completed-answer study resources
description: User-supplied scope and semantics for study resource controls on mobile.
---

The user wants the web's five completed-answer actions inside the mobile Answer card on both Textbooks and Own Books, using existing EDUwAI APIs. Preserve mobile screen layouts and do not rebuild the backend or modify the web app.

**Why:** The user provided a source-based handoff and screenshot specifically for controls that appear and function after an answer is retrieved.

**How to apply:** Tie all resources to a frozen completed-answer context, not the current editable question or book selector. Tutor quota is separate from both question usage and voice transcription; include monthly and purchased balances without turning unknown purchased balances into zero. Replay never regenerates a tutor explanation. Reports are sent only after explicit submission; mastery is local. Do not automatically retry ambiguous explanation/report failures, since the backend may have consumed quota or saved the report.

The December 6, 2026 Tutor handoff supersedes the earlier completed-WAV/formula-stripping Tutor contract. Send raw answer notation to progressive Tutor, leave speech preparation to the backend, and retain only a completely validated stream for replay. Legacy Read Aloud has separate text preparation.

**Why:** The user streamlined the existing shared backend and explicitly requested client-only parity without changing Android/iOS deployment dependencies.

**How to apply:** Preserve installed native packages and deployment configuration. The offline WebView audio bridge was chosen to avoid introducing another native PCM dependency. Do not replace the shared backend, introduce provider calls, or silently fall back to another generation request. Browser/unit fixtures are not evidence of physical-device audio-session or production-credit behavior.
