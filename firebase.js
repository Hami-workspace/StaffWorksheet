/**
 * firebase.js
 * Firebase configuration and initialization for the Attendance Manager app.
 * Uses Firebase Realtime Database for centralized cloud storage.
 */

import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyCqLoVuzX-DhkI8Z_yerxHqcSR26s9rQQ0",
  authDomain: "social-media-manager-1fa76.firebaseapp.com",
  databaseURL: "https://social-media-manager-1fa76-default-rtdb.firebaseio.com",
  projectId: "social-media-manager-1fa76",
  storageBucket: "social-media-manager-1fa76.firebasestorage.app",
  messagingSenderId: "785030360517",
  appId: "1:785030360517:web:de8c349010821dde192fac",
  measurementId: "G-T8CS4H37C6"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database
export const db = getDatabase(app);

export default app;
