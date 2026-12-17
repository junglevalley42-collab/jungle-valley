// Replace these values with the web app configuration from Firebase Console.
// Firebase web config is public by design; Firestore Security Rules protect data.
export const firebaseConfig = {
  apiKey: "AIzaSyAM4Hd_CQyD8uWOrw5n3qbSklgIHmFF5lg",
  authDomain: "junglevalley-63d5b.firebaseapp.com",
  projectId: "junglevalley-63d5b",
  storageBucket: "junglevalley-63d5b.appspot.com",
  appId: "1:123456789012:web:abcdef1234567890"
};

// Keep this list in sync with the UID allowlist in firebase/firestore.rules.
export const adminUids = ["REPLACE_WITH_ADMIN_UID"];
