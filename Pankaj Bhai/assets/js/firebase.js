import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js";
import { firebaseConfig } from "../../firebase/firebase-config.js";

export const configured = !firebaseConfig.apiKey.startsWith("REPLACE_") && !firebaseConfig.projectId.startsWith("REPLACE_");
export const app = configured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const storageConfigured = configured && !!firebaseConfig.storageBucket && !firebaseConfig.storageBucket.startsWith("REPLACE_");
export const storage = storageConfigured ? getStorage(app) : null;

export function requireConfiguration() {
  if (!configured) throw new Error("Firebase is not configured yet. Add your Firebase web app settings in firebase/firebase-config.js.");
}
