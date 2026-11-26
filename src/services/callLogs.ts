import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { CallLog, CallLogStatus, CallType } from '../types';

/**
 * Record a call log in Firestore
 */
export async function createCallLog(data: {
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  receiverId: string;
  receiverName: string;
  receiverPhoto?: string;
  type: CallType;
  status: CallLogStatus;
  duration: number;
}): Promise<void> {
  const logDocRef = doc(collection(db, 'callLogs'));
  const logId = logDocRef.id;

  const payload: CallLog = {
    id: logId,
    callerId: data.callerId,
    callerName: data.callerName,
    callerPhoto: data.callerPhoto || '',
    receiverId: data.receiverId,
    receiverName: data.receiverName,
    receiverPhoto: data.receiverPhoto || '',
    type: data.type,
    status: data.status,
    duration: Math.max(0, Math.round(data.duration)),
    timestamp: serverTimestamp(),
  };

  try {
    await setDoc(logDocRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, logDocRef.path);
  }

  // Also sync to Cloud SQL backend for Team Call Analytics
  try {
    fetch('/api/calls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: logId,
        callerId: data.callerId,
        callerName: data.callerName,
        receiverId: data.receiverId,
        receiverName: data.receiverName,
        type: data.type,
        status: data.status,
        duration: Math.max(0, Math.round(data.duration)),
        startedAt: new Date(Date.now() - Math.max(0, Math.round(data.duration)) * 1000).toISOString(),
        endedAt: new Date().toISOString(),
      }),
    }).catch(() => {});
  } catch {}
}

/**
 * Delete a specific call log entry
 */
export async function deleteCallLog(logId: string): Promise<void> {
  const logDocRef = doc(db, 'callLogs', logId);
  try {
    await deleteDoc(logDocRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, logDocRef.path);
  }
}

/**
 * Real-time listener for Call Logs
 */
export function subscribeCallLogs(
  onUpdate: (logs: CallLog[]) => void,
  onError?: (err: any) => void
): () => void {
  const logsCol = collection(db, 'callLogs');
  const q = query(logsCol, orderBy('timestamp', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const logs: CallLog[] = [];
      snapshot.forEach((docSnap) => {
        const item = docSnap.data() as CallLog;
        logs.push({ ...item, id: docSnap.id });
      });
      onUpdate(logs);
    },
    (err) => {
      onUpdate([]);
      onError?.(err);
    }
  );
}
