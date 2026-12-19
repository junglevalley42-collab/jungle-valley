# Jungle Valley Camp & Resort

Multi-page resort website and Firebase-backed management console. The public site uses React, Vite, Tailwind CSS and Lucide React. The existing Firebase admin console is included in the multi-page production build.

## Important project state

The repository contains the public Firebase Web App configuration; this is not an Admin SDK credential. Auth users, custom claims, Firestore data, and Storage resources live in Firebase and cannot be verified from source. Admin authorization uses a server-assigned Firebase Authentication custom claim; no administrator UID is stored in frontend configuration.

The supplied StoneAgeHuts reference URL was not reachable from the connected web reader during this work. The current design retains Jungle Valley branding and uses the structure requested in your brief; it has not been visually compared with that reference site.

Firebase Storage requires the Firebase **Blaze** plan. Projects on Spark do not have bucket access; Storage API calls can return 402/403. Blaze is pay-as-you-go, even though no-cost usage may apply. Do not enable Storage uploads until you have reviewed the billing setup. See [Firebase Storage plan requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).

## What is implemented

- Public pages for home, story, accommodations, activities, gallery, journal/blogs, blog detail, reviews, contact/review submission, booking enquiry, FAQs, directions, privacy policy, terms, and unsubscribe requests.
- Firestore-backed carousel slides, accommodations, activities, gallery, blogs, FAQs, approved reviews, business/contact/location details, social links, footer credit, and WhatsApp settings.
- Booking requests are saved with a unique reference, published accommodation ID and name, guest and room counts, WhatsApp consent, and `pending` status. A submission is explicitly an enquiry, not a confirmed reservation; there is no inventory or payment confirmation logic.
- Admins and booking managers can confirm, reject, or cancel requests. Status changes are recorded in an immutable `bookings/{id}/statusHistory` subcollection. WhatsApp messages require customer consent and are never described as sent unless the API accepts them.
- Contact enquiries, reviews pending moderation, subscriptions, unsubscribe requests, analytics, and successful login timestamps are persisted in Firestore.
- Admin modules for bookings, contact enquiries, reviews, accommodations, activities, gallery, hero slides, page banners, blogs, FAQs, subscribers, unsubscribe requests, business/location settings, WhatsApp templates, manager access, and analytics.
- Optional Firebase Cloud Functions send WhatsApp Cloud API messages using server-side secrets and record API acceptance and webhook delivery status. No WhatsApp credentials are included in source or browser code.
- Admin image forms support direct public image URLs and Firebase Storage image uploads when configured. Uploads are limited to image files under 10 MB.
- Managers are provisioned as Firebase Authentication users separately, then given narrowly scoped permissions through the dashboard. Firestore and Storage Rules enforce those permissions; hiding a control in the browser is not the access boundary.
- An analytics consent prompt is included. Events do not write to Firestore or Firebase Analytics until a visitor opts in.

## Firebase setup required

1. Create or select a Firebase project. Enable **Authentication → Email/Password** and create a Cloud Firestore database.
2. In Firebase Console, create a Web App and copy its public config into `firebase/firebase-config.js`. Set `apiKey`, `authDomain`, `projectId`, `appId`, and the exact `storageBucket` value shown by Firebase. The web config is public; never put service-account keys or passwords in this file.
3. Use your existing administrator account. Run the claim-assignment script in **Google Cloud Shell**, where the Firebase Admin SDK can use the authenticated identity through Application Default Credentials (ADC). The executing Google identity must have the **Firebase Authentication Admin** role on this project. GitHub Codespaces without ADC cannot authenticate automatically; no service-account key is needed for Cloud Shell.

   ```sh
   gcloud config set project YOUR_FIREBASE_PROJECT_ID
   export FIREBASE_ADMIN_PROJECT_ID="$(gcloud config get-value project)"
   unset GOOGLE_APPLICATION_CREDENTIALS
   npm ci
   npm run assign-admin-claim
   ```

   Replace `YOUR_FIREBASE_PROJECT_ID` with the `projectId` from `firebase/firebase-config.js`, and run these commands from the `Pankaj Bhai` project directory. The script compares `FIREBASE_ADMIN_PROJECT_ID` with that configured project ID before making any Auth API call. Enter your existing account UID, verify the displayed project and account, and type `SET ADMIN` to confirm. The script does not create/delete accounts or change profile/password fields; it only assigns the custom claim while preserving existing claims.

   The script does not run automatically and does not deploy anything. After assignment, sign out and back in so Firebase issues a token containing the new claim.

4. Deploy Firestore Rules and indexes:

   ```sh
   firebase login
   firebase use --add
   firebase deploy --only firestore:rules,firestore:indexes
   ```

5. For uploads, enable Firebase Storage, review and link the billing account required by the Blaze plan, create the bucket, and deploy `firebase/storage.rules`:

   ```sh
   firebase deploy --only storage
   ```

   The Storage Rules consult the manager’s Firestore access document. Firebase may ask you to enable the cross-service Rules permission. That lookup uses Firestore quota. Storage public reads are limited by path to the site image folder; only authorized staff can write there.

6. To enable optional WhatsApp Cloud API sending, install the Functions dependencies from the `Pankaj Bhai` project directory, then set the server-side secrets. The CLI prompts for secret values; do not put them in the web app, source control, or `settings/public`:

   ```sh
   cd functions
   npm ci
   cd ..
   firebase functions:secrets:set WHATSAPP_ACCESS_TOKEN
   firebase functions:secrets:set WHATSAPP_PHONE_NUMBER_ID
   firebase functions:secrets:set WHATSAPP_VERIFY_TOKEN
   firebase functions:secrets:set WHATSAPP_APP_SECRET
   firebase deploy --only functions,firestore:rules
   ```

   Configure the Meta webhook URL to the deployed `whatsappStatusWebhook` endpoint and subscribe it to message status events. The endpoint verifies Meta signatures. Turn on **Enable optional WhatsApp Cloud API sending** in Business & location settings only after secrets and the webhook are configured. The current function sends text messages; Meta may reject text outside the customer service window. Use an approved Meta message template for out-of-window delivery. API acceptance is not a delivery receipt; booking details show status callbacks when received. Firebase Functions and external API usage may incur charges.

7. Use the admin login at `/pages/admin-login.html`. Add manager accounts to Firebase Authentication, then use **Manager access** to enter each UID and grant only the required permissions. Managers cannot grant themselves access; their existing `managerAccess/{uid}` records and permission checks remain in use.

## Run locally

Serve the workspace over HTTP; ES modules do not run reliably from `file://`.

```sh
npm ci
npm run dev
```

Then open `http://localhost:5173/`. Admin login is `/pages/admin-login.html`; the dashboard is `/pages/admin.html`.

## Test Firestore rules

The rule tests use a local emulator with a demo project ID and create only temporary local records:

```sh
firebase emulators:exec --project demo-junglevalley --only firestore 'npm run test:rules'
```

They verify published-stay booking creation, rejection of unpublished stays and mismatched references, customer booking privacy, and manager status-history writes.

## Deploy

Run `npm run build` to generate the Hosting directory `dist/`. Install the Firebase CLI, select the correct project, and deploy:

```sh
firebase login
firebase use --add
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

If Storage is enabled and the project is on Blaze:

```sh
firebase deploy --only storage
```

The public website uses Firebase client SDKs and Firebase Hosting. Cloud Functions are optional and used only for the secure WhatsApp Cloud API integration. For GitHub, commit the source and deployment files, not service-account credentials, Meta tokens, or passwords. No deploy was run.

## Firestore collections

| Collection | Purpose |
| --- | --- |
| `managerAccess` | Admin-managed active flag and per-module manager permissions keyed by Auth UID. |
| `accommodations` | Published resort accommodation records, pricing, amenities, capacity, and image paths. |
| `properties` | Compatibility path for stays created by the earlier workspace version; administrators can edit or delete them in the legacy admin view, while new stays use `accommodations`. |
| `bookings` | Guest booking enquiries with accommodation IDs, guest/room counts, WhatsApp consent, and pending/contacted/waitlist/confirmed/rejected/cancelled states. Status changes are logged in a private `statusHistory` subcollection. |
| `whatsapp_messages` | Private server-managed WhatsApp API request and verified delivery status records; writable only by Cloud Functions. |
| `enquiries` | Contact form submissions and internal follow-up notes. |
| `reviews` | Guest reviews, initially pending; only approved reviews are public. |
| `feedback` | Legacy review read path retained for previously published records. |
| `activities` | Published experience listings. |
| `gallery` | Categorized, publishable image records. |
| `heroImages` | Ordered homepage carousel slides. |
| `banners` | Per-page banner records; public rendering also uses `settings/public.banners`. |
| `blogs` | Journal entries and publication state. |
| `faqs` | Ordered public FAQ entries. |
| `subscriptions` | Email subscriptions; document IDs are SHA-256 hashes to prevent normal form duplicates without exposing public subscriber reads. |
| `unsubscribe_requests` | Private admin queue. A request is not verified self-service removal; staff process it in the dashboard. |
| `settings` | Public resort branding, contact/location, social, footer, WhatsApp/templates, and banner configuration in `settings/public`. |
| `analytics` | Consent-gated pseudonymous page and interaction events. Never use these client events for security or financial decisions. |
| `login_activity` | Successful authenticated administrator/manager login timestamps. Failed-login logging is not implemented from the unauthenticated client. |
| `users` | Optional profile documents; there is no public account registration flow in this project. |

## Security and known limits

- Firestore and Storage Rules authorize admins only when the verified ID token has `admin == true`. The Admin SDK assignment script uses Application Default Credentials and verifies the selected project ID; no UID or Admin credential is shipped to the browser. Manager authorization continues to require an active `managerAccess/{uid}` record and the matching permission.
- Custom claims are included in ID tokens. After changing a claim, sign out and sign back in (or refresh the ID token) before expecting the dashboard and rules to recognize the change.
- Booking submissions only request availability. They do not check inventory, collect payment, or confirm a stay.
- WhatsApp Cloud API sending is optional and disabled by default. It requires a Functions deployment, Meta secrets, a verified webhook, and explicit customer consent. `accepted` means Meta accepted the API request; only webhook callbacks can confirm `sent`, `delivered`, `read`, or `failed`. The current function uses free-form text, which Meta may reject outside the customer service window; configure an approved Meta template for those cases.
- Client-side code cannot securely send a verified unsubscribe link without an email delivery backend. The provided unsubscribe page creates a private queue item for staff review.
- Firebase Authentication user totals are not queryable from a browser Firestore client. The dashboard shows the `users` profile-document count, not the total Auth account count.
- Client analytics may be blocked or forged. Consent is included, but review applicable privacy laws and the policy text before launch.
- Firebase Storage cannot be used on Spark. Use public direct image URLs instead, or enable Blaze after reviewing costs.
- Contact details, accommodation data, activities, FAQs, blogs, images, and socials must be entered by an administrator. The project does not ship dummy Firestore content.
- Replace the privacy and terms templates with business- and jurisdiction-approved copy before launch.

## QA status

The production Vite build, JavaScript syntax checks, and Firestore Rules emulator tests pass. Live Auth, Storage uploads, published site rendering with real records, WhatsApp API sends/callbacks, and responsive browser behavior still require an authorized configured Firebase/Meta test environment. No live records were created or changed and no deployment was performed during this work.
