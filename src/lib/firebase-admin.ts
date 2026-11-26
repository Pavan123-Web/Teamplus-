import fs from 'fs';
import path from 'path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (parsed?.projectId) {
        return String(parsed.projectId);
      }
    }
  } catch {
    // Fall back to default project ID if config cannot be read
  }
  return process.env.GOOGLE_CLOUD_PROJECT || 'commanding-synthesis-nggh3';
}

if (!getApps().length) {
  initializeApp({
    projectId: resolveProjectId(),
  });
}

export const adminAuth = getAuth();
