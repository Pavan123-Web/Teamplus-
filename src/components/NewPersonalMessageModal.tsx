import React, { useState } from 'react';
import {
  X,
  MessageSquarePlus,
  UserPlus,
  Bookmark,
  Search,
  Briefcase,
  Building2,
  Mail,
  User,
  ArrowRight,
  FileText,
  ShieldCheck,
  Sparkles,
  MessageSquare,
  Mic,
  Paperclip,
} from 'lucide-react';
import { UserProfile } from '../types';
import { useAuth } from '../context/AuthContext';
import { PresenceBadge } from './PresenceBadge';
import { ResponsiveImage } from './ResponsiveImage';
import { formatLastSeen } from '../utils/formatTime';
import {
  WorkspaceQuickAction,
  isRemovedWorkspaceMember,
} from '../utils/workspaceMember';

interface NewPersonalMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectEmployee: (employee: UserProfile, initialAction?: WorkspaceQuickAction) => void;
  onOpenPersonalVault: () => void;
}

export const NewPersonalMessageModal: React.FC<NewPersonalMessageModalProps> = ({
  isOpen,
  onClose,
  onSelectEmployee,
  onOpenPersonalVault,
}) => {
  const { teamMembers, addEmployeeContact } = useAuth();
  const [activeTab, setActiveTab] = useState<'directory' | 'add'>('directory');
  const [searchQuery, setSearchQuery] = useState('');

  // New employee form state
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empRole, setEmpRole] = useState('');
  const [empDepartment, setEmpDepartment] = useState('Operations');
  const [initialFeatureAction, setInitialFeatureAction] = useState<WorkspaceQuickAction>('chat');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  if (!isOpen) return null;

  const allWorkspaceMembers = teamMembers.filter((m) => !isRemovedWorkspaceMember(m));
  const filteredEmployees = allWorkspaceMembers.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.displayName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.role || '').toLowerCase().includes(q) ||
      (m.department || '').toLowerCase().includes(q) ||
      (m.customStatus || '').toLowerCase().includes(q)
    );
  });

  const handleCreateAndMessageEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = empName.trim();
    if (!cleanName) {
      setFormError('Please enter the workspace member name.');
      return;
    }

    const cleanEmail =
      empEmail.trim() ||
      `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@teampulse.work`;

    setIsSubmitting(true);
    try {
      const created = await addEmployeeContact(
        cleanName,
        cleanEmail,
        empRole.trim() || 'Workspace Specialist',
        empDepartment.trim() || 'Operations'
      );
      setEmpName('');
      setEmpEmail('');
      setEmpRole('');
      onSelectEmployee(created, initialFeatureAction);
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Could not add employee. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAddPreset = async (
    preset: {
      name: string;
      email: string;
      role: string;
      department: string;
    },
    action: WorkspaceQuickAction = 'chat'
  ) => {
    setIsSubmitting(true);
    try {
      const created = await addEmployeeContact(
        preset.name,
        preset.email,
        preset.role,
        preset.department
      );
      onSelectEmployee(created, action);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const QUICK_EMPLOYEE_PRESETS = [
    {
      name: 'Marcus Vance',
      email: 'marcus.vance@teampulse.work',
      role: 'Senior Product Engineer',
      department: 'Engineering',
    },
    {
      name: 'Elena Rostova',
      email: 'elena.rostova@teampulse.work',
      role: 'Finance & Compliance',
      department: 'Finance',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-900 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                <span>Personal Messaging & Important Files</span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                  E2EE
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Message any employee 1-on-1 or store important files & chats in your Personal Vault
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-2 bg-slate-100/80 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'directory'
                ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Select Member ({allWorkspaceMembers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'add'
                ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Add Workspace Member</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Personal Vault & Saved Files Card (Always accessible) */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50/90 via-white to-emerald-50/70 border border-indigo-200/90 shadow-2xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Bookmark className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    Personal Vault & Saved Files
                  </h4>
                  <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                    Vault
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 truncate">
                  Message yourself important files, voice notes, contracts, and priority notes
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onOpenPersonalVault();
                onClose();
              }}
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 shadow-2xs transition-all cursor-pointer active:scale-95"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Open Vault</span>
            </button>
          </div>

          {activeTab === 'directory' ? (
            <div className="space-y-3">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search workspace member by name, email, role, or department..."
                  className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {/* Employee List */}
              {filteredEmployees.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {filteredEmployees.map((emp) => {
                    const displayPhoto = emp.photoURL;
                    const displayName = emp.displayName;
                    return (
                      <div
                        key={emp.id}
                        onClick={() => {
                          onSelectEmployee(emp, 'chat');
                          onClose();
                        }}
                        className="p-3 rounded-xl bg-white hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 flex flex-col gap-2.5 cursor-pointer transition-all group shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative shrink-0">
                              <div className="w-10 h-10 rounded-full overflow-hidden bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-800 border border-white">
                                {displayPhoto ? (
                                  <ResponsiveImage
                                    src={displayPhoto}
                                    alt={displayName}
                                    variant="avatar-sm"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  displayName.charAt(0)
                                )}
                              </div>
                              <div className="absolute -bottom-0.5 -right-0.5">
                                <PresenceBadge status={emp.status} size="sm" />
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-xs sm:text-sm font-bold text-slate-900 truncate group-hover:text-indigo-700">
                                  {displayName}
                                </p>
                                {(emp.role || emp.department) && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                    {emp.role || emp.department}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {emp.email !== 'user@team.internal'
                                  ? emp.email
                                  : `Last seen ${formatLastSeen(emp.lastSeen)}`}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Quick Action Feature Toolbar: Chat, Voice Message, File Sharing */}
                        <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEmployee(emp, 'chat');
                              onClose();
                            }}
                            className="py-1.5 px-2 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3 shrink-0" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEmployee(emp, 'voice');
                              onClose();
                            }}
                            className="py-1.5 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <Mic className="w-3 h-3 shrink-0" />
                            <span>Voice Msg</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEmployee(emp, 'file');
                              onClose();
                            }}
                            className="py-1.5 px-2 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <Paperclip className="w-3 h-3 shrink-0" />
                            <span>Share File</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-slate-800">
                      {searchQuery
                        ? `No member matching "${searchQuery}"`
                        : 'Add a Workspace Member to Start Messaging'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Select a quick profile below or add a custom workspace member with Chat, Voice Message & File Sharing.
                    </p>
                  </div>

                  {/* Quick-Add Employee Presets */}
                  <div className="space-y-1.5 text-left">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 block">
                      Quick Start Workspace Directory
                    </span>
                    {QUICK_EMPLOYEE_PRESETS.map((preset) => (
                      <div
                        key={preset.email}
                        className="p-2.5 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 flex items-center justify-between gap-2 transition-all"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900">
                              {preset.name}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                              {preset.role}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 truncate">{preset.email}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleQuickAddPreset(preset, 'chat')}
                            className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleQuickAddPreset(preset, 'voice')}
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <Mic className="w-3 h-3" />
                            <span>Voice</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleQuickAddPreset(preset, 'file')}
                            className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer active:scale-95"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>File</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('add')}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Add Custom Workspace Member</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Add New Workspace Member Form */
            <form onSubmit={handleCreateAndMessageEmployee} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Workspace Member Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="e.g. Alex Rivera"
                    className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Work Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="e.g. alex.rivera@company.com"
                    className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Role / Job Title
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={empRole}
                      onChange={(e) => setEmpRole(e.target.value)}
                      placeholder="e.g. Workspace Member"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Department
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <select
                      value={empDepartment}
                      onChange={(e) => setEmpDepartment(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="Operations">Operations</option>
                      <option value="Engineering">Engineering</option>
                      <option value="Product & Design">Product & Design</option>
                      <option value="Finance & Legal">Finance & Legal</option>
                      <option value="Sales & Success">Sales & Success</option>
                      <option value="Executive">Executive</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Enabled Features & Initial Launch Mode */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  Enabled Features & Launch Action
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setInitialFeatureAction('chat')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      initialFeatureAction === 'chat'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInitialFeatureAction('voice')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      initialFeatureAction === 'voice'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Voice Msg</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInitialFeatureAction('file')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      initialFeatureAction === 'file'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                    }`}
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>File Share</span>
                  </button>
                </div>
              </div>

              {formError && (
                <p className="text-xs text-rose-600 font-medium bg-rose-50 px-3 py-2 rounded-xl border border-rose-200">
                  {formError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('directory')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Opening...' : 'Add & Open Member Features'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>1-on-1 Personal Messages & Files are encrypted with AES-256-GCM</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
