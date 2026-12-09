# Parent consent for under-18 students: backend changes

**Why:** under the DPDP Act 2023 (s.9) and DPDP Rules 2025 (Rule 10), anyone under 18 is a child. EDUwAI must get a parent or lawful guardian's consent before processing a child's data, keep a record of it, and not track or target ads at children. The updated privacy policy (`store/PRIVACY-POLICY.md`, section 9) promises this.

**What the app now does (mobile, Dec 2026):** the sign-up profile step asks **"How old are you?"** with two choices: **Under 18** or **18 or older**.
- If the student picks **Under 18**, the parent or guardian must:
  - choose Parent or Legal guardian;
  - enter their full name;
  - enter their email or mobile number;
  - tick a consent box.
- The profile cannot be saved until all of that is filled in.
- The app sends the answers with the existing profile save.

## 1. Accept and store the new fields on `PATCH /api/auth/me/profile`

```json
{
  "full_name": "Asha Kumar",
  "board_id": 3,
  "class_id": 12,
  "learning_terms": { "accepted": true, "terms_version": "…", "privacy_notice_version": "…" },

  "age_group": "under_18",
  "guardian_consent": {
    "accepted": true,
    "guardian_name": "Ravi Kumar",
    "guardian_contact": "ravi@example.com",
    "relationship": "parent",
    "terms_version": "…",
    "privacy_notice_version": "…"
  }
}
```

- `age_group`: `"18_plus"` or `"under_18"`. Sent once, at sign-up.
- `guardian_consent`: sent only when `age_group` is `"under_18"`. `guardian_contact` is an email address or a phone number (10–15 digits, may start with `+`).

Validation:
- reject `age_group: "under_18"` without `guardian_consent.accepted: true`, a guardian name and a contact;
- if the API rejects unknown fields, add these two to the schema.

Store, in a consent table or on the user row:
- `user_id`, `age_group`
- `guardian_name`, `guardian_contact`, `relationship`
- `terms_version`, `privacy_notice_version`
- `consented_at`: **server time, UTC**
- the IP address or device info of the request, as evidence

**Until this is deployed, the app asks for consent but the backend may silently drop it.**

What the app does in the meantime (Dec 2026):
- If the profile save is refused with **400 or 422** because of these fields, the app saves the profile again without them, so the student can finish setup.
- If the server doesn't return `age_group`, the app keeps the answer on the phone for that account and doesn't ask again.
- On each launch it sends `PATCH /api/auth/me/profile` with only `age_group` and `guardian_consent`, until the server returns `age_group`; then it deletes the phone copy. **Please accept a PATCH that contains only these two fields.**
- That phone copy only exists on the student's phone. Answers given there before the backend is ready reach the server only when the student opens the app again after deployment.

## 2. Return the fields from `GET /api/auth/me` (and the profile save response)

```json
{ "age_group": "under_18", "guardian_consent_at": "2026-12-06T10:00:00Z" }
```

The app shows the age question only while `age_group` is missing or `null`. Once the server returns it, the question is not asked again.

## 3. Make the consent verifiable (recommended)

DPDP Rule 10 asks for *verifiable* consent. A ticked box on the child's phone is the minimum. To make it verifiable, send the guardian a confirmation by email, or an SMS OTP, to `guardian_contact`, for example:

> "Your child Asha has created an EDUwAI account and named you as their parent. If this is you and you agree, tap Confirm. If not, tap Not me and we will delete the account."

Then:
- store `guardian_verified_at` when they confirm;
- if they decline, delete the account;
- if nobody confirms within, say, 7 days, show the student a reminder.

## 4. Existing accounts

Students who completed sign-up before this change were never asked their age. The app only asks during sign-up. Options:
- return `age_group: null` for them, and the team adds a one-time prompt on the home screen later (ask the mobile team); or
- email existing users, or their parents, to collect it.

## 5. Children's data rules

For `age_group = "under_18"`:
- no behavioural tracking;
- no targeted ads;
- no marketing email or push messages.

Service messages such as OTPs and support replies are fine.
