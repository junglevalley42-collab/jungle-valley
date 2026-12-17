# Jungle Valley Camp & Resort

Multi-page resort website and Firebase-backed management console. The public site uses React, Vite, Tailwind CSS and Lucide React. The existing Firebase admin console is included in the multi-page production build.

## Important project state

The application code is configured for Firebase but this workspace does not contain a real Firebase Web App configuration, an administrator UID, database, Auth users, or Storage bucket. I have not invented these values. Until you configure a project, form submissions and admin operations show a setup/error state and do not pretend they were saved.

The supplied StoneAgeHuts reference URL was not reachable from the connected web reader during this work. The current design retains Jungle Valley branding and uses the structure requested in your brief; it has not been visually compared with that reference site.

Firebase Storage requires the Firebase **Blaze** plan. Projects on Spark do not have bucket access; Storage API calls can return 402/403. Blaze is pay-as-you-go, even though no-cost usage may apply. Do not enable Storage uploads until you have reviewed the billing setup. See [Firebase Storage plan requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).

## What is implemented

- Public pages for home, story, accommodations, activities, gallery, journal/blogs, blog detail, reviews, contact/review submission, booking enquiry, FAQs, directions, privacy policy, terms, and unsubscribe requests.
- Firestore-backed carousel slides, accommodations, activities, gallery, blogs, FAQs, approved reviews, contact details, social links, and WhatsApp settings.
- Booking requests are saved with a unique random reference and `pending` status. A submission is explicitly an enquiry, not a confirmed reservation; there is no inventory or payment confirmation logic.
- Contact enquiries, reviews pending moderation, subscriptions, unsubscribe requests, analytics, and successful login timestamps are persisted in Firestore.
- Admin modules for bookings, contact enquiries, reviews, accommodations, activities, gallery, hero slides, page banners, blogs, FAQs, subscribers, unsubscribe requests, contact/WhatsApp settings, manager access, and analytics.
- Admin image forms support direct public image URLs and Firebase Storage image uploads when configured. Uploads are limited to image files under 10 MB.
- Managers are provisioned as Firebase Authentication users separately, then given narrowly scoped permissions through the dashboard. Firestore and Storage Rules enforce those permissions; hiding a control in the browser is not the access boundary.
- An analytics consent prompt is included. Events do not write to Firestore or Firebase Analytics until a visitor opts in.

## Firebase setup required

1. Create or select a Firebase project. Enable **Authentication → Email/Password** and create a Cloud Firestore database.
2. In Firebase Console, create a Web App and copy its public config into `firebase/firebase-config.js`. Set `apiKey`, `authDomain`, `projectId`, `appId`, and the exact `storageBucket` value shown by Firebase. The web config is public; never put service-account keys or passwords in this file.
3. Create your first administrator in Firebase Authentication. Copy that user’s UID and replace `REPLACE_WITH_ADMIN_UID` in `firebase/firebase-config.js` (`adminUids`), `firebase/firestore.rules`, and `firebase/storage.rules`.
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

6. Use the admin login at `/pages/admin-login.html`. Add manager accounts to Firebase Authentication, then use **Manager access** to enter each UID and grant only the required permissions. Managers cannot grant themselves access.

## Run locally

Serve the workspace over HTTP; ES modules do not run reliably from `file://`.

```sh
npm ci
npm run dev
```

Then open `http://localhost:5173/`. Admin login is `/pages/admin-login.html`; the dashboard is `/pages/admin.html`.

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

The site uses static Hosting and client Firebase SDKs; it does not require Cloud Functions. For GitHub, commit the source and deployment files, not service-account credentials or passwords. No Git remote or deployment secret was present in this workspace, so no GitHub workflow or deploy was run.

## Firestore collections

| Collection | Purpose |
| --- | --- |
| `managerAccess` | Admin-managed active flag and per-module manager permissions keyed by Auth UID. |
| `accommodations` | Published resort accommodation records, pricing, amenities, capacity, and image paths. |
| `properties` | Compatibility path for stays created by the earlier workspace version; administrators can edit or delete them in the legacy admin view, while new stays use `accommodations`. |
| `bookings` | Guest booking enquiries with unique reference IDs and pending/contacted/waitlist/cancelled states. |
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
| `settings` | Public resort contact, social, WhatsApp, and banner configuration in `settings/public`. |
| `analytics` | Consent-gated pseudonymous page and interaction events. Never use these client events for security or financial decisions. |
| `login_activity` | Successful authenticated administrator/manager login timestamps. Failed-login logging is not implemented from the unauthenticated client. |
| `users` | Optional profile documents; there is no public account registration flow in this project. |

## Security and known limits

- Firestore Rules use a static admin UID allowlist and manager permission documents. Replace the UID placeholder before deploying; the placeholders deny admin writes.
- Booking submissions only request availability. They do not check inventory, collect payment, or confirm a stay.
- Client-side code cannot securely send a verified unsubscribe link without an email delivery backend. The provided unsubscribe page creates a private queue item for staff review.
- Firebase Authentication user totals are not queryable from a browser Firestore client. The dashboard shows the `users` profile-document count, not the total Auth account count.
- Client analytics may be blocked or forged. Consent is included, but review applicable privacy laws and the policy text before launch.
- Firebase Storage cannot be used on Spark. Use public direct image URLs instead, or enable Blaze after reviewing costs.
- Contact details, accommodation data, activities, FAQs, blogs, images, and socials must be entered by an administrator. The project does not ship dummy Firestore content.
- Replace the privacy and terms templates with business- and jurisdiction-approved copy before launch.

## QA status

Static checks can validate HTML parsing, local references, and JSON. Live Auth, Firestore Rules, Storage uploads, admin roles, and responsive browser behavior still require a configured Firebase project and browser/runtime testing. See the implementation report from the coding session for which checks were possible in this workspace.
