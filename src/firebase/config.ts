import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

// Silence noisy internal WebChannelConnection RPC transport stream reset logs in proxied environments
function silenceFirestoreTransportNoise(): void {
  try {
    setLogLevel('silent');
  } catch {
    // Ignore if unsupported
  }

  if (typeof window !== 'undefined' && !(window as any).__teampulseFirestoreLogFiltered) {
    (window as any).__teampulseFirestoreLogFiltered = true;
    const isWebChannelNoise = (args: unknown[]): boolean =>
      args.some(
        (arg) =>
          typeof arg === 'string' &&
          (arg.includes('WebChannelConnection RPC') ||
            arg.includes('@firebase/firestore:') ||
            arg.includes('transport errored'))
      );

    const origWarn = console.warn.bind(console);
    const origError = console.error.bind(console);

    console.warn = (...args: unknown[]) => {
      if (isWebChannelNoise(args)) return;
      origWarn(...args);
    };
    console.error = (...args: unknown[]) => {
      if (isWebChannelNoise(args)) return;
      origError(...args);
    };
  }
}

silenceFirestoreTransportNoise();

const app = initializeApp(firebaseConfig);

// CRITICAL: Specific database ID must be provided per Firebase Integration Skill, with forced long-polling for proxy resilience
function createFirestoreInstance(): Firestore {
  try {
    const instance = initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
    silenceFirestoreTransportNoise();
    return instance;
  } catch {
    silenceFirestoreTransportNoise();
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const currentUser = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo: currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Test connection on boot as mandated by the Firebase Integration Skill
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is offline or network is disconnected.');
    }
    return false;
  }
}

// Initialize boot connection test in background
testConnection().catch(() => {});
