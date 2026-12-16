# EDUwAI — App Store & Google Play submission pack

Everything the two stores ask for, in the order you'll be asked. Text marked
**[CONFIRM]** is a draft or a fact only you can confirm.

| | |
|---|---|
| App name | **EDUwAI** |
| Bundle ID / package | iOS `com.edwai.app` · Android `in.eduwai.app` (com.edwai.app was already taken on Google Play) |
| Version | 1.0.0 (build 1) |
| Category | Education |
| Price | Free (no in-app purchases in the store apps — see §6) |
| Support / contact email | support@eduwai.in (use for App Store Connect, Play Console contact and support; techadmin@eduwai.in stays the Apple developer login) |
| Website | https://eduwai.in |
| Privacy policy | https://eduwai.in/privacy-policy — **live page is out of date (6 Dec 2026): no mic/camera/photos/under-18 sections, and it lists support@edwai.com, which cannot receive mail. Publish `store/PRIVACY-POLICY.md` before submitting.** |
| Terms | https://eduwai.in/terms |
| Delete-account page | https://eduwai.in/delete-account — **not built yet (loads a blank page). Text ready in `store/DELETE-ACCOUNT-PAGE.md`.** |

---

## 1. Store listing text

**Subtitle (App Store, ≤30 chars):** `AI study help from your books`

**Short description (Google Play, ≤80 chars):**
`Ask questions and get answers straight from your school textbooks.`

**Promotional text (App Store, ≤170 chars):**
`Pick your board, class and textbook, then ask anything. EDUwAI answers from the book itself and explains concepts step by step.`

**Full description (both stores, ≤4000 chars):**

```
EDUwAI is a study companion for Indian school students. Choose your state board, class and textbook, then ask questions in your own words — EDUwAI finds the answer in your textbook and shows where it comes from.

ANSWERS FROM YOUR BOOK
• Select your board, class, subject and textbook
• "Answer from Book" gives you the exact answer from the chapter
• "Learn Concept" explains the idea step by step, with maths and science formatting

USE YOUR OWN MATERIAL
• Upload your own textbooks and notes as PDFs
• Add YouTube lessons and get notes or ask questions about them

STUDY TOOLS
• Flashcards to revise what you've learned
• Quizzes to test yourself
• Ask by voice, or photograph a question from your textbook
• Type in English or in Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi or Odia
• History of your recent questions
• Light and dark themes

Sign in with your phone number or email. Your account works on the EDUwAI website too.

AI-generated answers can contain mistakes — always check important answers against your textbook.
```

**Keywords (App Store, ≤100 chars, comma-separated):**
`textbook,homework,study,NCERT,CBSE,state board,exam,class 10,AI tutor,learning,science,maths`
**[CONFIRM board names you support]**

**What's New (v1.0.0):** `First release of EDUwAI for iPhone and Android.`

---

## 2. Screenshots

| Store | Required size | Device used |
|---|---|---|
| App Store — iPhone 6.9" | 1320 × 2868 (portrait) | iPhone 18 Pro Max simulator |
| Google Play — phone | 1080 × 1920 minimum, 9:16–2:1 | Pixel emulator |
| Google Play — feature graphic | 1024 × 500 PNG/JPG | `store/assets/play-feature-graphic.png` |
| Google Play — app icon | 512 × 512 PNG | `store/assets/play-icon-512.png` |

Google Play rejects screenshots whose long side is more than twice the short side. Samsung S10/S20-class phones capture 1080 × 2280 (2.11:1), so crop those to 1080 × 2160 before uploading.

iPad screenshots are not needed (`supportsTablet: false`).
Use a demo account (not a real student) so no personal names or emails appear.
Suggested set (3–6): Textbook picker · An answer from the book · Learn Concept explanation · Own Books upload · Flashcards · Profile.

---

## 3. App Review information (Apple) / App access (Google)

Reviewers must be able to sign in. Enter these **directly in App Store Connect
(App Review Information → Sign-in required) and Play Console (App content → App access)** — do not put the password in this file.

- Review accounts (email + fixed OTP, no email is sent, the code never expires). Two per store, so a spare is left if a reviewer deletes one:
  - Google Play: `google-review1@eduwai.in`, `google-review2@eduwai.in`
  - App Store: `apple-review1@eduwai.in`, `apple-review2@eduwai.in`
- **The codes are never written in this repo.** Enter them only in Play Console and App Store Connect.
  - Play Console → App content → App access → "All or some functionality is restricted" → add both google-review accounts as two credentials.
  - App Store Connect → App Review Information → Sign-in required: User name = `apple-review1@eduwai.in`, Password = its code; put `apple-review2@eduwai.in` and its code in Notes as a backup.
- **Keep the review accounts active permanently** (both stores re-test login on every update, and Google may re-check a live app at any time). Change the codes with each new release and update both consoles at the same time.
- Before submitting, each account must have (backend, `store/BACKEND-TODO.md` #1): age 18+ (no parent-consent step), a state/board/class/medium **with textbooks** so it opens straight on the Textbooks tab, and ~200 questions that don't run out. **Checked 15 Dec 2026: google-review1 signs in, but has no board/class set and only 20 questions; the other three not yet tested.**
- **Don't tell reviewers to create a new account.** New sign-ups must start with an Indian phone number (email/Google sign-up for a new user returns "Please sign up with your phone number"). On iPhone, Sign in with Apple and Google login are both hidden (`EXPO_PUBLIC_APPLE_SIGNIN_ENABLED` is not set), so the only login there is phone or email.

**Notes for the reviewer — Google Play (paste into App access → instructions):**

```
EDUwAI answers students' questions from their school textbooks.

Sign in (no SMS or email needed):
1. On the first screen, tap "Login", then tap "use email".
2. Enter the review email, tap "Send OTP", then enter the 6-digit code given in these credentials. No email is sent; the code always works and does not expire.

To test:
3. The Textbooks tab opens with the class already set. Pick a subject and textbook.
4. Type a question (e.g. "What is photosynthesis?") and tap "Answer from Book" or "Learn Concept". The Voice button asks a question by voice.
5. "Own Books" lets you upload a PDF or add a YouTube video.
6. Account deletion: Profile → Danger Zone → Delete my account permanently.

Please use the review accounts provided; new accounts must be created with an Indian mobile number.

The app has no in-app purchases and no links to buy anything. The question meter at the top only shows how many questions the account has used. Microphone is used only when the user taps the voice button. Camera/photos are used only to set a profile picture or photograph a textbook page; the photo picker shows only the photo the user chooses.
```

**Notes for the reviewer — App Store (paste into App Review Information → Notes):**

```
EDUwAI answers students' questions from their school textbooks.

Sign in (no SMS or email needed) with the account in User name / Password above:
1. On the first screen, tap "Login", then tap "use email".
2. Enter the review email (User name), tap "Send OTP", then enter the 6-digit code (Password). No email is sent; the code always works and does not expire.
Backup account if needed: apple-review2@eduwai.in, code: [enter in App Store Connect only].

To test:
3. The Textbooks tab opens with the class already set. Pick a subject and textbook.
4. Type a question (e.g. "What is photosynthesis?") and tap "Answer from Book" or "Learn Concept".
5. "Own Books" lets you upload a PDF or add a YouTube video.
6. Account deletion: Profile → Danger Zone → Delete my account permanently.

Login is by phone number or email one-time code only; the app offers no third-party or social login on iPhone. New accounts must be created with an Indian mobile number, so please use the review accounts provided.

The app has no in-app purchases and no links to buy anything. The question meter at the top only shows how many questions the account has used. Microphone is used only when the user taps the voice button. Camera/photos are used only to set a profile picture or photograph a textbook page; the photo picker shows only the photo the user chooses.
```

---

## 4. Privacy — App Store "App Privacy" labels

Data **linked to the user**, **not used for tracking** (no third-party ads or tracking SDKs found in the app):

| Apple category | Data | Purpose |
|---|---|---|
| Contact Info | Name, Email address, Phone number | App functionality, Account |
| User Content | Photos (profile photo, page photos), Audio (voice questions), Other content (questions, uploaded PDFs, YouTube links) | App functionality |
| Identifiers | User ID; Device ID (push token) | App functionality |
| Usage Data | Product interaction (screens opened, content mode chosen — the app sends these events to the EDUwAI backend) | Analytics, App functionality |
| Other Data | School board, class, state | App functionality, Personalisation |

The app contains no crash-reporting or analytics SDK (only Firebase Cloud Messaging for push), so no "Diagnostics" entry unless the backend adds one.
Tracking: **No** (no App Tracking Transparency prompt needed).

## 5. Privacy — Google Play "Data safety"

- Data collected: Personal info (name, email, phone, user ID), Photos, Audio (voice recordings), Files & docs (PDFs), App activity (questions asked, in-app interactions), Device or other IDs (push token).
- Purpose for each: App functionality and Account management; App activity also Analytics.
- Optional vs required: name/email or phone are required; photos, audio and files are optional (only when the user uses those features).
- Shared with third parties: **No**. OpenAI, Google Gemini, DeepSeek, SendGrid, Razorpay and Google Cloud process data on EDUwAI's behalf, which Google classes as service providers, not sharing.
- Encrypted in transit: **Yes** (HTTPS only).
- Users can request deletion: **Yes** — in-app (Profile → Danger Zone → Delete my account permanently). Google also requires a **web link** for deletion requests: **https://eduwai.in/delete-account** (live; checked 10 Dec 2026 — in-app, website and email steps).

---

## 6. Changes made in the app for store compliance

| Rule | Problem | Fix |
|---|---|---|
| Apple 3.1.1 / Play Payments | Upgrade buttons and Profile linked to eduwai.in to buy plans | Hidden in iOS/Android builds (`constants/storePolicy.ts`). Plan usage still shows; web unchanged. Users who pay on the web keep their plan in the app. |
| Apple 4.8 | Google login offered without Sign in with Apple | Sign in with Apple added (iOS), **switched off until the backend endpoint exists**; while off, iOS hides Google login. |
| Apple 5.1.1 | "Privacy Policy" / "Terms" in Profile opened the login page | Now open `/privacy-policy` and `/terms`. |
| Play photo permissions | Requested READ_MEDIA_IMAGES / storage for a profile photo | Removed and blocked; system photo picker needs no permission. |
| Apple ITMS-90683 / Play location | Unused `expo-location` pulled in location permissions | Package removed; location permissions blocked. |
| Export compliance | — | `ITSAppUsesNonExemptEncryption = false` (HTTPS only). |
| iOS 27 | App crashed at launch (scene lifecycle) | Config plugin `plugins/with-ios-scene-lifecycle.js`. |
| Release builds | `babel-preset-expo` not resolvable → store builds would fail | Added as a direct dev dependency. |

---

## 7. Backend work needed (not in this repo)

### 7a. Sign in with Apple — `POST /api/auth/apple`
Request JSON:
```json
{ "identity_token": "<JWT from Apple>", "authorization_code": "<string|null>", "full_name": "<string|null>", "email": "<string|null>" }
```
Server must: verify `identity_token` against Apple's JWKS (`https://appleid.apple.com/auth/keys`), check `iss = https://appleid.apple.com` and `aud = com.edwai.app`; use `sub` as the stable Apple user ID; `email`/`full_name` arrive **only on the first sign-in**, so store them then.
Response: same shape as `/api/auth/phone/verify-otp` (`access_token, refresh_token, token_type, is_new_user, profile_complete, user`).
Account deletion must also revoke the Apple token (`https://appleid.apple.com/auth/revoke`) — Apple 5.1.1(v).

When live, build with `EXPO_PUBLIC_APPLE_SIGNIN_ENABLED=true` (add to the `production` profile `env` in `eas.json`). That turns on the Apple button **and** Google login on iOS.

### 7b. Google login (both platforms)
The app currently runs Google OAuth inside a WebView with a spoofed Chrome user agent. Google's OAuth policy forbids embedded WebViews and may block it at any time. Recommended: open the flow in the system browser (`expo-web-browser` `openAuthSessionAsync`) and have the backend accept a `redirect_uri=eduwai://auth` and redirect there with the token.

---

## 8. Ratings questionnaires

- **Apple age rating:** no violence, mature or gambling content; users cannot see other users' content. The questionnaire also asks about AI-generated content and chat-style features: answer **Yes** (answers are AI-generated). Apple will set the rating from the answers.
- **Google content rating (IARC):** Education, no objectionable content.
- **Google target audience** **[DECIDE]**: if any target users are under 13 (classes 1–7), Google's *Families policy* applies (stricter ads/data rules, teacher-approved review). If you choose **13+**, say so on the listing and in the privacy policy.
- **India (DPDP Act 2023)**: anyone under 18 is a child and needs verifiable parental consent. **Decided: parent-consent step.** Sign-up now asks "Under 18 / 18 or older"; under 18 needs a parent or guardian's name, contact and consent before the profile saves. The backend must store it and should verify the parent's contact: see `store/PARENT-CONSENT-BACKEND.md`.

---

## 9. Submission steps

**Apple**
1. `eas build -p ios --profile production` (you sign in with Apple ID + 2FA when prompted).
2. `eas submit -p ios --latest` → creates/uses the App Store Connect record and uploads to TestFlight.
3. App Store Connect: fill §1–§4 and §8, attach screenshots, select the build, **Submit for Review**.

**Google**
1. `eas build -p android --profile production` → `.aab` file.
2. Play Console → Create app → complete *App content* (privacy policy, app access §3, ads: No, content rating, target audience, data safety §5).
3. **First upload is manual**: Testing → Internal testing → upload the `.aab`. Google requires a closed test with testers before production for new personal developer accounts **[CONFIRM account type]**.
4. Later releases: create a Play service-account JSON key, then `eas submit -p android`.
