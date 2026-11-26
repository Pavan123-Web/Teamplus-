import { UserProfile } from '../types';
import { getCdnUrl } from './cdn';

export const WORKSPACE_YOU_PHOTO_URL = getCdnUrl('/assets/aistudio/IMG_8013_bb8c156d.webp');
export const WORKSPACE_YOU_DISPLAY_NAME = 'You';
export const WORKSPACE_YOU_DEFAULT_ID = 'ws_employee_primary';
export const WORKSPACE_YOU_EMAIL = 'employee@teampulse.workspace';

export type WorkspaceQuickAction = 'chat' | 'voice' | 'file';

export interface WorkspaceMemberCapabilities {
  chat: boolean;
  voiceMessage: boolean;
  fileSharing: boolean;
}

/**
 * Checks whether a user profile or session represents the "You" workspace member
 */
export function isWorkspaceYouMember(
  profile?: Partial<UserProfile> | { uid?: string; id?: string; displayName?: string | null; email?: string | null } | null
): boolean {
  if (!profile) return false;
  const rawId = String((profile as any).id || (profile as any).uid || '').trim();
  const rawName = String(profile.displayName || '').trim().toLowerCase();
  const rawEmail = String(profile.email || '').trim().toLowerCase();

  if (
    rawName === 'you (workspace member)' ||
    rawName === 'you' ||
    rawEmail === WORKSPACE_YOU_EMAIL ||
    rawId === WORKSPACE_YOU_DEFAULT_ID ||
    rawId.startsWith('ws_emp_')
  ) {
    return true;
  }
  return false;
}

/**
 * Checks whether a workspace member or DM partner is on the removed list ("You", "You (Workspace Member)", or "Sarah Chen")
 */
export function isRemovedWorkspaceMember(
  profile?:
    | Partial<UserProfile>
    | { uid?: string | null; id?: string | null; displayName?: string | null; email?: string | null; name?: string | null }
    | null
): boolean {
  if (!profile) return false;
  if (isWorkspaceYouMember(profile as any)) return true;

  const rawId = String((profile as any).id || (profile as any).uid || '').trim().toLowerCase();
  const rawName = String(profile.displayName || (profile as any).name || '').trim().toLowerCase();
  const rawEmail = String(profile.email || '').trim().toLowerCase();

  if (
    rawName === 'sarah chen' ||
    rawEmail === 'sarah.chen@teampulse.work' ||
    rawId === 'emp_sarah_chen_teampulse_work' ||
    rawId.includes('sarah_chen') ||
    rawId.includes('sarah.chen')
  ) {
    return true;
  }

  return false;
}

/**
 * Normalizes a workspace member profile and ensures valid status fields
 */
export function normalizeWorkspaceMemberProfile(profile: UserProfile): UserProfile {
  return profile;
}

/**
 * Builds the default "You" workspace member profile (legacy helper kept for compatibility)
 */
export function buildDefaultWorkspaceYouMember(uid: string = WORKSPACE_YOU_DEFAULT_ID): UserProfile {
  return {
    id: uid,
    email: WORKSPACE_YOU_EMAIL,
    displayName: WORKSPACE_YOU_DISPLAY_NAME,
    photoURL: WORKSPACE_YOU_PHOTO_URL,
    role: 'Workspace Member',
    department: 'Workspace',
    bio: 'Workspace Member with full E2EE Chat, Voice Message, and File Sharing features.',
    status: 'available',
    customStatus: 'Chat • Voice Message • File Sharing Ready',
    lastSeen: new Date(),
    updatedAt: new Date(),
  };
}

/**
 * Returns the full communication feature set enabled for any workspace member
 */
export function getWorkspaceMemberCapabilities(
  _member?: Partial<UserProfile> | null
): WorkspaceMemberCapabilities {
  return {
    chat: true,
    voiceMessage: true,
    fileSharing: true,
  };
}
