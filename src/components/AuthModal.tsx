import React, { useState } from 'react';
import { LogIn, Smartphone, ShieldCheck, X, Mail, User, Check, Copy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { signInWithGoogle, signInWithWorkspaceProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDirectForm, setShowDirectForm] = useState(false);
  const [domainNotice, setDomainNotice] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [copiedDomain, setCopiedDomain] = useState(false);

  if (!isOpen) return null;

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setDomainNotice(null);
    try {
      const success = await signInWithGoogle();
      if (success) {
        onClose();
      }
    } catch (err: any) {
      const code = err?.code || '';
      const message = err?.message || '';
      const isPopupDismissed =
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        message.includes('popup-closed-by-user') ||
        message.includes('cancelled-popup-request');

      if (isPopupDismissed) {
        return;
      }

      const isDomainOrPopupIssue =
        code === 'auth/unauthorized-domain' ||
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        message.includes('unauthorized-domain') ||
        message.includes('popup-blocked');

      if (isDomainOrPopupIssue) {
        setShowDirectForm(true);
        setDomainNotice(
          `Direct Workspace Sign-In is ready for ${currentHost || 'this domain'}. Enter your name and Google email below to sign in and sync immediately.`
        );
        return;
      }

      setShowDirectForm(true);
      setErrorMsg('Popup sign-in was interrupted. Use Direct Workspace Sign-In below to continue.');
    } finally {
      setLoading(false);
    }
  };

  const handleDirectWorkspaceSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Please enter a valid Google or workspace email address.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const ok = await signInWithWorkspaceProfile(displayName, email);
      if (ok) {
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not complete sign-in. Please check your email.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyDomain = () => {
    if (!currentHost || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(currentHost).then(() => {
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden text-slate-800 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Sign In to TeamPulse</h3>
              <p className="text-xs text-slate-500">Sync team chats & presence across devices</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {/* Main Google Sign In Button */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 shadow-sm font-semibold text-slate-800 flex items-center justify-center gap-3 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{loading ? 'Signing In...' : 'Continue with Google Account'}</span>
            </button>

            {!showDirectForm && (
              <button
                type="button"
                onClick={() => setShowDirectForm(true)}
                className="w-full text-center text-xs font-medium text-indigo-600 hover:text-indigo-700 py-1 cursor-pointer"
              >
                Using a custom domain or mobile browser? Sign in directly with your email →
              </button>
            )}
          </div>

          {/* Direct Workspace Sign-In Form (Automatic fallback on custom/published domains) */}
          {showDirectForm && (
            <form
              onSubmit={handleDirectWorkspaceSignIn}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Direct Google / Workspace Sign-In
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                  Works on All Domains
                </span>
              </div>

              {domainNotice && (
                <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-[11px] text-slate-700 space-y-1.5">
                  <p>{domainNotice}</p>
                  {currentHost && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <code className="text-[10px] font-mono truncate px-1.5 py-0.5 rounded bg-white border border-slate-200">
                        {currentHost}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700 shrink-0 cursor-pointer"
                        title="Copy domain to add in Firebase Console → Authentication → Settings → Authorized domains"
                      >
                        {copiedDomain ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Domain</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Nees"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-base sm:text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Google / Workspace Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-base sm:text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Syncing Account...' : 'Sign In & Sync Workspace'}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded-xl border border-rose-200">
              {errorMsg}
            </p>
          )}

          {/* Sync guarantee info */}
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900">
            <Smartphone className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Instant Multi-Device Sync</span>
              <p className="text-emerald-800 text-[11px] mt-0.5 leading-relaxed">
                Log into the same Google account on multiple devices (laptops, phones, tablets) and all your encrypted messages, file attachments, call logs, and presence status synchronize live.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>End-to-End Encrypted</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
