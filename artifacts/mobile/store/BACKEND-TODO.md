# EDUwAI backend: 3 fixes needed before and after the app launch

For whoever runs the API at **api.eduwai.in** (Google Cloud Run). These are server changes only; the website and the mobile app already handle their side.

---

# EDUwAI backend: 3 fixes

**From:** the mobile app team · **Date:** 8 December 2026

1. **Reviewer demo account**: needed for Apple and Google app review, **before submitting the apps**.
2. **New email sign-ups fail**: affects every new student who signs up by email. **High priority.**
3. **Store age and parent consent**: required by Indian law (DPDP Act 2023). **Soon after launch.**

## 1. Reviewer demo account

Apple and Google reviewers must be able to sign in. They don't have an Indian mobile number and can't receive our emails.

Please:
1. Add two server settings: `REVIEW_LOGIN_EMAIL` (suggested: `appreview@eduwai.in`) and `REVIEW_LOGIN_OTP` (a fixed 6-digit code).
2. For that one email only: `POST /api/auth/email/send-otp` sends no email, and `POST /api/auth/email/verify-otp` accepts the fixed code.
3. Set up that account fully: name, board, class and medium that have textbooks, and a high question allowance (for example 200), so the reviewer never runs out.
4. Send the email and code to the app owner privately. They go only into App Store Connect and Play Console.
5. After both stores approve the apps, change the code or remove the settings until the next review.

## 2. New email sign-ups fail with "Invalid or expired OTP"

**What happens:** for an email address that has never used EDUwAI, the code email arrives, but entering that code fails every time with **"Invalid or expired OTP"**.

**How we tested (6 Dec 2026, Android app):**
1. `POST /api/auth/email/send-otp` with `{ "email": "<new address>" }`. The email arrived with a 6-digit code.
2. `POST /api/auth/email/verify-otp` with `{ "email": "<same address>", "otp": "<that code>" }` within 2 minutes. Response: "Invalid or expired OTP".
3. Tried with two different new Gmail addresses, the newest code each time.

**Likely cause to check first:** both test addresses were Gmail variants, one with a `+` (name+test@gmail.com) and one with an extra dot (n.ame@gmail.com). If the server changes the email when it **saves** the code (lowercasing, removing dots or `+tags`, trimming) but not when it **checks** it, or the other way round, the lookup never matches. Please make both steps clean up the email the same way.

Please also check:
- that a brand-new address with no dots or `+` works;
- that verify-otp creates the account for a new email, and doesn't only look up existing accounts.

## 3. Store the age and parent consent

The app and website now ask **"How old are you?"** during sign-up. If the student is under 18, a parent or guardian enters their name, their email or phone, and ticks a consent box. Indian law (DPDP Act 2023, section 9) requires us to keep a record of that consent.

Full details are in `store/PARENT-CONSENT-BACKEND.md`. In short:
1. `PATCH /api/auth/me/profile` accepts two new fields: `age_group` (`"under_18"` or `"18_plus"`) and `guardian_consent` (accepted, guardian_name, guardian_contact, relationship, terms_version, privacy_notice_version).
2. Store them with the server time (UTC) and the request's IP or device info, as proof.
3. Return `age_group` and `guardian_consent_at` from `GET /api/auth/me` and from the profile save response.
4. **Accept a PATCH that contains only these two fields.** Until the server stores consent, the app keeps it on the student's phone and resends it this way.
5. For students under 18: no tracking, no targeted ads, no marketing messages.

## For information: Google sign-in host

The mobile app now starts Google sign-in at `https://api.eduwai.in/api/auth/google`, the same host Google returns to (`api.eduwai.in/api/auth/google/callback`). Starting on the Cloud Run address failed with a CSRF error, because the sign-in cookie is tied to the host. Please keep sign-in start and callback on **api.eduwai.in**, and keep the redirect to `eduwai.in/student?token=…` after sign-in, because the app reads the token from that page.

**Questions:** support@eduwai.in
