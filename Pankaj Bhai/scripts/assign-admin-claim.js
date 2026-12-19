import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { firebaseConfig } from "../firebase/firebase-config.js";

const prompt = createInterface({ input: stdin, output: stdout });
let app;

try {
  const activeProjectId = process.env.FIREBASE_ADMIN_PROJECT_ID?.trim();
  if (!activeProjectId) {
    throw new Error("Set FIREBASE_ADMIN_PROJECT_ID to the active Google Cloud project ID.");
  }
  if (activeProjectId !== firebaseConfig.projectId) {
    throw new Error(`Active project ${activeProjectId} does not match Firebase project ${firebaseConfig.projectId}.`);
  }

  app = initializeApp({
    credential: applicationDefault(),
    projectId: firebaseConfig.projectId
  });
  const auth = getAuth(app);

  console.log(`Verified Firebase project ID: ${firebaseConfig.projectId}`);
  const uid = (await prompt.question("Existing Firebase Authentication UID: ")).trim();
  if (!uid) throw new Error("A UID is required; no account was changed.");

  const user = await auth.getUser(uid);
  console.log(`Project: ${firebaseConfig.projectId}`);
  console.log(`Existing account: ${user.email || "(no email)"} (${user.uid})`);
  const confirmation = (await prompt.question('Type "SET ADMIN" to grant this account admin access: ')).trim();
  if (confirmation !== "SET ADMIN") throw new Error("Confirmation did not match; no account was changed.");

  await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true });

  const updatedUser = await auth.getUser(uid);
  if (updatedUser.customClaims?.admin !== true) {
    throw new Error("The Admin claim could not be verified after assignment.");
  }

  console.log("Admin claim assigned. Sign out and sign back in to refresh the ID token.");
} catch (error) {
  console.error(`Admin claim assignment failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  prompt.close();
  if (app) await app.delete();
}
