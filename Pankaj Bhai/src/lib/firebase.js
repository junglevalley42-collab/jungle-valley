// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported, logEvent } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAM4Hd_CQyD8uWOrw5n3qbSklgIHmFF5lg",
  authDomain: "junglevalley-63d5b.firebaseapp.com",
  projectId: "junglevalley-63d5b",
  storageBucket: "junglevalley-63d5b.firebasestorage.app",
  messagingSenderId: "1030505393983",
  appId: "1:1030505393983:web:3e8c9a36ecdc6e6ddd2d8a",
  measurementId: "G-FFBTTYTGXQ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

let analytics = null;

const analyticsPromise = isSupported().then((supported) => {
  if (supported) {
    analytics = getAnalytics(app);
  }
  return analytics;
});

export async function trackEvent(eventName, eventParams = {}) {
  const instance = await analyticsPromise;

  if (instance) {
    logEvent(instance, eventName, eventParams);
  }
}

export { app, analyticsPromise };