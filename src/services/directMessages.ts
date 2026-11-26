import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { Channel, UserProfile } from '../types';
import {
  normalizeWorkspaceMemberProfile,
  WORKSPACE_YOU_PHOTO_URL,
} from '../utils/workspaceMember';

/**
 * Generates a deterministic direct message channel ID between two users
 */
export function getDirectChannelId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  // Safe sanitized ID conforming to rules ^[a-zA-Z0-9_\-]+$
  const cleanA = sorted[0].replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanB = sorted[1].replace(/[^a-zA-Z0-9_-]/g, '');
  return `dm_${cleanA}_${cleanB}`;
}

/**
 * Generates a deterministic E2EE passphrase for a 1-on-1 direct channel
 */
export function getDirectPassphrase(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  const cleanA = sorted[0].replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanB = sorted[1].replace(/[^a-zA-Z0-9_-]/g, '');
  return `TeamPulse-DM-AES256-${cleanA}-${cleanB}`;
}

/**
 * Opens or creates a private 1-on-1 Direct Message channel with a teammate
 */
export async function openOrCreateDirectChannel(
  currentUserId: string,
  _currentUserName: string,
  rawPartner: UserProfile
): Promise<Channel> {
  const partner = normalizeWorkspaceMemberProfile(rawPartner);
  const channelId = getDirectChannelId(currentUserId, partner.id);
  const channelRef = doc(db, 'channels', channelId);
  const safePartnerPhoto =
    partner.photoURL && partner.photoURL.length <= 200000 ? partner.photoURL : '';

  try {
    const channelDoc = await getDoc(channelRef);
    if (channelDoc.exists()) {
      const data = channelDoc.data() as Partial<Channel>;
      const members = Array.from(
        new Set([...(Array.isArray(data.members) ? data.members : []), currentUserId, partner.id])
      );

      const resolvedName =
        partner.displayName === 'You'
          ? 'You'
          : partner.displayName || data.name || 'Team Member';

      const mergedChannel: Channel = {
        ...data,
        id: channelDoc.id,
        name: resolvedName,
        createdBy: data.createdBy || currentUserId,
        createdAt: data.createdAt || serverTimestamp(),
        isDirect: true,
        members,
        dmPartnerId: data.dmPartnerId || partner.id,
        dmPartnerName: resolvedName,
        dmPartnerPhoto: safePartnerPhoto || data.dmPartnerPhoto || '',
      };

      // Ensure current user and partner are in members
      setDoc(channelRef, mergedChannel, { merge: true }).catch(() => {});

      return mergedChannel;
    }
  } catch {
    // Channel does not exist yet or first-time setup; proceed to create
  }

  // Create new DM channel
  const newChannel: Channel = {
    id: channelId,
    name: partner.displayName,
    description: `Private 1-on-1 direct chat, voice messages & file sharing with ${partner.displayName}`,
    createdBy: currentUserId,
    createdAt: serverTimestamp(),
    isDirect: true,
    members: [currentUserId, partner.id],
    dmPartnerId: partner.id,
    dmPartnerName: partner.displayName,
    dmPartnerPhoto: safePartnerPhoto,
  };

  try {
    await setDoc(channelRef, newChannel, { merge: true });
  } catch {
    // Graceful fallback for offline / memory channel
  }

  return newChannel;
}

/**
 * Opens or creates a Personal Vault & Important Files channel for the employee
 */
export async function openOrCreatePersonalVaultChannel(
  currentUserId: string,
  currentUserName: string,
  currentUserPhoto?: string
): Promise<Channel> {
  const cleanId = currentUserId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const channelId = `dm_vault_${cleanId}`;
  const channelRef = doc(db, 'channels', channelId);
  const safePhoto =
    currentUserPhoto && currentUserPhoto.length <= 200000 ? currentUserPhoto : '';

  const vaultChannel: Channel = {
    id: channelId,
    name: 'Personal Vault & Files',
    description: `Encrypted personal file vault & important notes for ${currentUserName}`,
    createdBy: currentUserId,
    createdAt: serverTimestamp(),
    isDirect: true,
    members: [currentUserId],
    dmPartnerId: currentUserId,
    dmPartnerName: 'Personal Vault & Files',
    dmPartnerPhoto: safePhoto,
  };

  try {
    const existing = await getDoc(channelRef);
    if (existing.exists()) {
      const data = existing.data() as Partial<Channel>;
      return {
        ...vaultChannel,
        ...data,
        id: channelId,
        name: data.name || 'Personal Vault & Files',
        isDirect: true,
        members: [currentUserId],
      };
    }
    await setDoc(channelRef, vaultChannel, { merge: true });
  } catch {
    // Graceful fallback
  }

  return vaultChannel;
}

