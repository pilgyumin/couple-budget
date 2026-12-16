import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const env = import.meta.env;
export const useEmulator = env.VITE_USE_EMULATOR === 'true';

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? 'demo-key',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'demo-couplebudget',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// 오프라인에서도 기록하고, 연결되면 자동으로 올라가도록 기기에 캐시
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

const emulatorHost = env.VITE_EMULATOR_HOST ?? '127.0.0.1';
if (useEmulator) {
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
}

/** 단축어가 알림을 보낼 주소 (Firestore REST API) */
export function inboxEndpoint(ledgerId: string): string {
  const base = useEmulator ? `http://${emulatorHost}:8080` : 'https://firestore.googleapis.com';
  return `${base}/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/ledgers/${ledgerId}/inbox?key=${firebaseConfig.apiKey}`;
}
