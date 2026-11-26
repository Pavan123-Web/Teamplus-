import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Camera,
  User,
  Mail,
  FileText,
  Sparkles,
  MessageSquare,
  Video,
  Phone,
  Check,
  Clock,
  Upload,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { UserProfile, PresenceStatus, CallType } from '../types';
import { useAuth } from '../context/AuthContext';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { db } from '../firebase/config';
import { PresenceBadge } from './PresenceBadge';
import { formatTimeAgo } from '../utils/formatTime';
import { ResponsiveImage } from './ResponsiveImage';
import { compressAvatarImage } from '../utils/imageOptimizer';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: UserProfile | null;
  onStartDirectMessage?: (partner: UserProfile) => void;
  onStartCall?: (receiverId: string, peerName: string, type: CallType, peerPhoto?: string) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  onStartDirectMessage,
  onStartCall,
}) => {
  const { currentUser, userProfile: myProfile, syncGoogleProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isSelf = Boolean(currentUser && targetUser && currentUser.uid === targetUser.id);

  // Form states (for self edit)
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [status, setStatus] = useState<PresenceStatus>('available');
  const [customStatus, setCustomStatus] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [successNote, setSuccessNote] = useState('Profile updated successfully!');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const sourceProfile = isSelf && myProfile ? myProfile : targetUser;
    if (sourceProfile) {
      setDisplayName(sourceProfile.displayName || '');
      setBio(sourceProfile.bio || '');
      setPhotoURL(sourceProfile.photoURL || '');
      setStatus(sourceProfile.status || 'available');
      setCustomStatus(sourceProfile.customStatus || '');
      setErrorMessage(null);
      setSaveSuccess(false);
      setSuccessNote('Profile updated successfully!');
    }
  }, [targetUser, myProfile, isSelf, isOpen]);

  if (!isOpen || !targetUser) return null;

  // Compress and handle avatar upload for mobile & desktop
  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }

    compressAvatarImage(file, 160, 0.78)
      .then((compressedDataUrl) => {
        setPhotoURL(compressedDataUrl);
      })
      .catch(() => {
        setErrorMessage('Could not compress image file.');
      });
    e.target.value = '';
  };

  // Instantly remove profile photo
  const handleRemovePhoto = async () => {
    if (!currentUser || !isSelf) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      setPhotoURL('');
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, {
        photoURL: '',
        updatedAt: serverTimestamp(),
      });
      await updateProfile(currentUser, { photoURL: '' }).catch(() => {});
      setSuccessNote('Photo removed successfully!');
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
      }, 1800);
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not remove photo.');
    } finally {
      setIsSaving(false);
    }
  };

  // Sync directly with Google Account
  const handleSyncFromGoogle = async () => {
    setIsSyncingGoogle(true);
    setErrorMessage(null);
    try {
      const ok = await syncGoogleProfile();
      if (ok) {
        setSuccessNote('Synced name, email & photo from your Google Account!');
        setSaveSuccess(true);
        setTimeout(() => {
          setSaveSuccess(false);
        }, 2500);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not sync with Google Account.');
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  // Generate a stylish avatar preset
  const handleSetRandomAvatar = (seed: string) => {
    const newAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
      seed
    )}&backgroundColor=ea580c,16a34a,2563eb,9333ea,dc2626`;
    setPhotoURL(newAvatar);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !isSelf) return;

    if (!displayName.trim()) {
      setErrorMessage('Display name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const resolvedEmail =
        currentUser.email || myProfile?.email || targetUser.email || 'user@team.internal';
      const cleanName = displayName.trim().slice(0, 100);
      const cleanBio = bio.trim().slice(0, 500);
      const cleanCustomStatus = customStatus.trim().slice(0, 120);

      const updates: Record<string, any> = {
        id: currentUser.uid,
        email: resolvedEmail.slice(0, 150),
        displayName: cleanName,
        bio: cleanBio,
        photoURL: photoURL || '',
        status,
        customStatus: cleanCustomStatus,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userRef, updates, { merge: true });

      // Sync to Firebase Auth (only pass non-data-URI photoURL to Firebase Auth since Auth limits URL length)
      await updateProfile(currentUser, {
        displayName: cleanName,
        ...(photoURL && !photoURL.startsWith('data:') ? { photoURL: photoURL.slice(0, 2000) } : {}),
      }).catch(() => {});

      // Sync with backend PostgreSQL database
      if (resolvedEmail && resolvedEmail !== 'user@team.internal') {
        const idToken = await currentUser.getIdToken().catch(() => '');
        fetch('/api/users/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            uid: currentUser.uid,
            email: resolvedEmail,
            displayName: cleanName,
            photoUrl: photoURL || '',
          }),
        }).catch(() => {});
      }

      setSuccessNote('Profile updated & synced across all devices!');
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 1000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const activeEmail = isSelf
    ? currentUser?.email || myProfile?.email || targetUser.email
    : targetUser.email;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-800 flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                {isSelf ? 'Edit Your Profile' : 'Team Member Profile'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isSelf ? 'Visible to all team members in workspace' : activeEmail}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <span>{errorMessage}</span>
            </div>
          )}

          {saveSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>{successNote}</span>
            </div>
          )}

          {/* User Header Card */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs">
            <div className="relative shrink-0 group">
              <div className="w-20 h-20 rounded-2xl overflow-hidden bg-indigo-50 border-2 border-white shadow-sm flex items-center justify-center font-bold text-2xl text-indigo-700">
                {(isSelf ? photoURL : targetUser.photoURL) ? (
                  <ResponsiveImage
                    src={isSelf ? photoURL : targetUser.photoURL}
                    alt={displayName || 'Avatar'}
                    variant="avatar-xl"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (displayName || targetUser.displayName || 'T').charAt(0).toUpperCase()
                )}
              </div>

              {/* Status indicator on avatar */}
              <div className="absolute -bottom-1 -right-1">
                <PresenceBadge status={isSelf ? status : targetUser.status} size="md" />
              </div>

              {/* Edit avatar button (for self) */}
              {isSelf && (
                <div className="absolute inset-0 bg-slate-950/70 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-1 px-2 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors"
                    title="Upload new avatar image"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Upload</span>
                  </button>
                  {Boolean(photoURL) && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      disabled={isSaving}
                      className="w-full py-1 px-2 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors"
                      title="Remove uploaded photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <h4 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {isSelf ? displayName || 'Your Name' : targetUser.displayName}
                </h4>
                {isSelf && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                    You
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-500 flex items-center justify-center sm:justify-start gap-1.5 mt-0.5">
                <Mail className="w-3.5 h-3.5" />
                <span className="truncate">{activeEmail}</span>
              </p>

              {/* Custom Status Message Badge */}
              {(isSelf ? customStatus : targetUser.customStatus) && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 shadow-2xs">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate">
                    {isSelf ? customStatus : targetUser.customStatus}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* EDIT FORM (For Self) */}
          {isSelf ? (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleAvatarChange}
                accept="image/*"
                className="hidden"
              />

              {/* Avatar & Google Sync options */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleSyncFromGoogle}
                  disabled={isSyncingGoogle || isSaving}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-semibold text-indigo-700 flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${isSyncingGoogle ? 'animate-spin' : ''}`} />
                  <span>{isSyncingGoogle ? 'Syncing Google...' : 'Sync from Google Account'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors shadow-2xs"
                >
                  <Upload className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Upload Image</span>
                </button>
                {Boolean(photoURL) && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    disabled={isSaving}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-1.5 transition-colors shadow-2xs"
                    title="Remove this uploaded photo"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>Remove Photo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSetRandomAvatar(displayName || 'User')}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-600 transition-colors"
                >
                  Initials Avatar
                </button>
              </div>

              {/* Display Name Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Display Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={100}
                  required
                  placeholder="e.g. Alex Morgan"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 outline-none text-xs text-slate-800 transition-all"
                />
              </div>

              {/* Short Bio */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Short Bio & Role
                  </label>
                  <span className="text-[10px] text-slate-400">
                    {bio.length} / 500
                  </span>
                </div>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Tell your team about your role, projects, timezone, or interests..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 outline-none text-xs text-slate-800 transition-all resize-none"
                />
              </div>

              {/* Presence Status */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Presence Status
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['available', 'away', 'busy', 'afk'] as PresenceStatus[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      className={`p-2.5 rounded-xl border text-xs font-semibold capitalize flex items-center justify-center gap-2 transition-all ${
                        status === s
                          ? 'bg-indigo-50 border-indigo-600 text-indigo-700 shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <PresenceBadge status={s} size="sm" />
                      <span>{s === 'afk' ? 'AFK' : s}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Status Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Status Note / Current Focus
                </label>
                <input
                  type="text"
                  value={customStatus}
                  onChange={(e) => setCustomStatus(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. In client review meeting, back at 2pm"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 outline-none text-xs text-slate-800 transition-all"
                />
              </div>

              {/* Save Button */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-xs font-bold shadow-md shadow-indigo-600/20 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSaving ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          ) : (
            /* VIEW MODE (For Team Member) */
            <div className="space-y-4">
              {/* Bio Section */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200">
                <h5 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-2">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  <span>About & Role</span>
                </h5>
                {targetUser.bio ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {targetUser.bio}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    This team member hasn't added a bio yet.
                  </p>
                )}
              </div>

              {/* Status & Last Seen */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Current Presence
                  </p>
                  <div className="flex items-center gap-1.5 text-xs font-semibold capitalize text-slate-800">
                    <PresenceBadge status={targetUser.status} size="sm" />
                    <span>{targetUser.status === 'afk' ? 'AFK' : targetUser.status}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Last Seen
                  </p>
                  <div className="flex items-center gap-1.5 text-xs text-slate-700">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{formatTimeAgo(targetUser.lastSeen)}</span>
                  </div>
                </div>
              </div>

              {/* Quick Actions (Message, Video Call, Voice Call) */}
              <div className="pt-2 border-t border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                  Direct Communications
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {onStartDirectMessage && (
                    <button
                      onClick={() => {
                        onClose();
                        onStartDirectMessage(targetUser);
                      }}
                      className="p-3 rounded-2xl bg-white hover:bg-indigo-50 border border-slate-200 text-slate-800 hover:text-indigo-600 text-xs font-semibold flex flex-col items-center gap-1.5 transition-all shadow-2xs active:scale-95"
                    >
                      <MessageSquare className="w-4 h-4 text-indigo-600" />
                      <span>Send DM</span>
                    </button>
                  )}

                  {onStartCall && (
                    <>
                      <button
                        onClick={() => {
                          onClose();
                          onStartCall(
                            targetUser.id,
                            targetUser.displayName,
                            'video',
                            targetUser.photoURL
                          );
                        }}
                        className="p-3 rounded-2xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-700 text-xs font-semibold flex flex-col items-center gap-1.5 transition-all shadow-2xs active:scale-95"
                      >
                        <Video className="w-4 h-4 text-emerald-600" />
                        <span>Video Call</span>
                      </button>

                      <button
                        onClick={() => {
                          onClose();
                          onStartCall(
                            targetUser.id,
                            targetUser.displayName,
                            'voice',
                            targetUser.photoURL
                          );
                        }}
                        className="p-3 rounded-2xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-800 hover:text-blue-700 text-xs font-semibold flex flex-col items-center gap-1.5 transition-all shadow-2xs active:scale-95"
                      >
                        <Phone className="w-4 h-4 text-blue-600" />
                        <span>Voice Call</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
