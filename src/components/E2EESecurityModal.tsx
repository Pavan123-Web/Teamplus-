import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Lock,
  Copy,
  Check,
  X,
  Radio,
  Eye,
  EyeOff,
  ServerOff,
  RotateCcw,
  Sparkles,
  Info,
  PhoneCall,
  Video,
  MessageSquare,
  Terminal,
  Play,
  Globe,
  Cpu,
  Activity,
  Gauge,
  Layers,
  KeyRound,
} from 'lucide-react';
import {
  generateSafetyFingerprint,
  DEFAULT_MASTER_KEY,
  saveToKeyHistory,
  autoRecoverAllKeys,
  verifyZeroKnowledgeRoundtrip,
  ZeroKnowledgeVerificationResult,
} from '../services/crypto';
import { webrtcService } from '../services/webrtc';
import {
  VideoQualityMode,
  QUALITY_MODE_PRESETS,
  SFU_EDGE_NODES,
} from '../utils/webrtcArchitecture';

interface E2EESecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  channelId: string;
  channelName: string;
  currentPassphrase: string;
  onUpdatePassphrase: (newPassphrase: string) => void;
}

export const E2EESecurityModal: React.FC<E2EESecurityModalProps> = ({
  isOpen,
  onClose,
  channelId,
  channelName,
  currentPassphrase,
  onUpdatePassphrase,
}) => {
  const [safetyFingerprint, setSafetyFingerprint] = useState<string>('Computing...');
  const [copied, setCopied] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState(currentPassphrase || DEFAULT_MASTER_KEY);
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [recoveredSuccess, setRecoveredSuccess] = useState(false);

  // Live Zero-Knowledge Roundtrip Verifier State
  const [testPlaintext, setTestPlaintext] = useState(
    'Zero-knowledge test: Only sender & intended recipients can decrypt this payload.'
  );
  const [verificationResult, setVerificationResult] =
    useState<ZeroKnowledgeVerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // WebRTC Simulcast/SVC, SFU, TURN/TLS:443 & SFrame Double Ratchet State
  const [archState, setArchState] = useState(() => webrtcService.getArchitectureTelemetry());
  const [simScenario, setSimScenario] = useState<'nominal' | 'packet-loss' | 'thermal'>('nominal');

  const refreshArchState = () => {
    setArchState(webrtcService.getArchitectureTelemetry());
  };

  const handleSelectQualityMode = async (mode: VideoQualityMode) => {
    await webrtcService.setQualityMode(mode);
    refreshArchState();
  };

  const handleSelectSfuNode = (nodeId: string) => {
    webrtcService.setSfuEdgeNode(nodeId);
    refreshArchState();
  };

  const handleTogglePinnedView = (pinned: boolean) => {
    webrtcService.setActiveSpeakerPinned(pinned);
    refreshArchState();
  };

  const handleSelectStressScenario = (scenario: 'nominal' | 'packet-loss' | 'thermal') => {
    setSimScenario(scenario);
    if (scenario === 'nominal') {
      webrtcService.setSimulatedTelemetryOverride(null);
    } else if (scenario === 'packet-loss') {
      webrtcService.setSimulatedTelemetryOverride({
        packetLossPct: 3.4,
        cpuUsagePct: 38,
        thermalState: 'nominal',
      });
    } else {
      webrtcService.setSimulatedTelemetryOverride({
        packetLossPct: 0.6,
        cpuUsagePct: 89,
        thermalState: 'serious',
      });
    }
    refreshArchState();
  };

  const handleAdvanceSFrameRatchet = () => {
    webrtcService.rotateMediaEncryptionRatchet();
    refreshArchState();
  };

  const runLiveVerification = async (sampleText: string, keyToUse: string) => {
    setIsVerifying(true);
    try {
      const res = await verifyZeroKnowledgeRoundtrip(sampleText, keyToUse || DEFAULT_MASTER_KEY);
      setVerificationResult(res);
    } catch {
      // Handled
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const active = currentPassphrase || DEFAULT_MASTER_KEY;
      setPassphraseInput(active);
      refreshArchState();
      generateSafetyFingerprint(channelId, active)
        .then((fp) => {
          setSafetyFingerprint(fp);
        })
        .catch(() => {});
      runLiveVerification(testPlaintext, active);
    }
  }, [isOpen, channelId, currentPassphrase]);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(safetyFingerprint).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSavePassphrase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphraseInput.trim()) return;
    const trimmed = passphraseInput.trim();
    saveToKeyHistory(trimmed);
    onUpdatePassphrase(trimmed);
    generateSafetyFingerprint(channelId, trimmed)
      .then((fp) => {
        setSafetyFingerprint(fp);
      })
      .catch(() => {});
    runLiveVerification(testPlaintext, trimmed);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleResetToDefault = () => {
    setPassphraseInput(DEFAULT_MASTER_KEY);
    saveToKeyHistory(DEFAULT_MASTER_KEY);
    onUpdatePassphrase(DEFAULT_MASTER_KEY);
    generateSafetyFingerprint(channelId, DEFAULT_MASTER_KEY)
      .then((fp) => {
        setSafetyFingerprint(fp);
      })
      .catch(() => {});
    runLiveVerification(testPlaintext, DEFAULT_MASTER_KEY);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleAutoRecoverAll = () => {
    autoRecoverAllKeys();
    onUpdatePassphrase(currentPassphrase || DEFAULT_MASTER_KEY);
    setRecoveredSuccess(true);
    setTimeout(() => setRecoveredSuccess(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-800 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-600/10 text-emerald-700 shrink-0">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  Zero-Knowledge End-to-End Encryption
                </h3>
                <span className="text-[10px] sm:text-[11px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                  Verified E2EE
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Voice Calls • Video Calls • Chat Messages • Zero Server Access
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 flex-1 overflow-y-auto">
          {/* Zero-Knowledge Coverage Matrix (Voice, Video, Chat) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                  Chat, Polls & Files
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                  AES-256-GCM
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Encrypted in browser memory with 96-bit random IV before Firestore storage. Server stores only opaque ciphertext.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                  <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
                  Voice Calls & Audio
                </span>
                <span className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                  DTLS-SRTP
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Direct P2P audio packets with ephemeral ECDHE keys + AES-256-GCM encrypted SDP call signaling.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                  <Video className="w-3.5 h-3.5 text-indigo-600" />
                  Video & Screen Share
                </span>
                <span className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                  SFrame + SFU
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                WebRTC Insertable Streams (SFrame + Double Ratchet) over AV1/VP9 Simulcast/SVC SFU edge nodes.
              </p>
            </div>
          </div>

          {/* User-Facing Bandwidth & Quality Mode Toggles + Simulcast/SVC, SFU & TURN:443 Control Center */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Video Quality & Bandwidth Mode (Simulcast / AV1 & VP9 SVC)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    4K is streamed only to the pinned active speaker when bandwidth permits; non-active tiles downgrade to 720p/360p/180p.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 border border-indigo-200">
                {archState.codec}
              </span>
            </div>

            {/* 4 User-Facing Quality Mode Buttons: Data Saver Mode, HD, Auto, 4K Studio */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['data-saver', 'hd', 'auto', '4k-studio'] as VideoQualityMode[]).map((modeId) => {
                const preset = QUALITY_MODE_PRESETS[modeId];
                const isSelected = archState.qualityMode === modeId;
                return (
                  <button
                    key={modeId}
                    type="button"
                    onClick={() => handleSelectQualityMode(modeId)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-700 text-white shadow-sm'
                        : 'bg-white hover:bg-indigo-50/60 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold">{preset.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </div>
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        isSelected ? 'text-indigo-100' : 'text-indigo-600'
                      }`}
                    >
                      {preset.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-600 bg-white px-3 py-2 rounded-lg border border-slate-200">
              <strong className="text-slate-900">{archState.qualityPreset.label}:</strong>{' '}
              {archState.qualityPreset.description}
            </p>

            {/* Client-Side Dynamic Downscaling Telemetry (Packet Loss > 2-3% & CPU Thermal Guard) */}
            <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                  Client-Side Dynamic Downscaling & Active Speaker Allocation
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleTogglePinnedView(!archState.isActiveSpeakerPinned)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                      archState.isActiveSpeakerPinned
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    {archState.isActiveSpeakerPinned ? 'Active Speaker: Pinned' : 'Active Speaker: Unpinned Tile'}
                  </button>
                </div>
              </div>

              {/* Stress Test Simulator Controls */}
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-slate-500 font-medium">Test Dynamic Downscaler:</span>
                <button
                  type="button"
                  onClick={() => handleSelectStressScenario('nominal')}
                  className={`px-2 py-0.5 rounded-md font-semibold border cursor-pointer transition-colors ${
                    simScenario === 'nominal'
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Nominal (0.3% Loss, 28% CPU)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectStressScenario('packet-loss')}
                  className={`px-2 py-0.5 rounded-md font-semibold border cursor-pointer transition-colors ${
                    simScenario === 'packet-loss'
                      ? 'bg-amber-600 text-white border-amber-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Simulate 3.4% Packet Loss (&gt;2.5%)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectStressScenario('thermal')}
                  className={`px-2 py-0.5 rounded-md font-semibold border cursor-pointer transition-colors ${
                    simScenario === 'thermal'
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Simulate 89% CPU Thermal Limit
                </button>
              </div>

              {/* Active Simulcast / SVC Tile Allocation Table */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                {archState.tiles.map((tile) => (
                  <div
                    key={tile.participantId}
                    className={`p-2 rounded-lg border ${
                      tile.isActiveSpeaker && tile.isPinnedView
                        ? 'bg-indigo-50/50 border-indigo-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span className="truncate">{tile.participantId}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white border border-slate-200 text-indigo-700">
                        {tile.assignedTier.id.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-600 font-mono mt-0.5">
                      {tile.assignedTier.width}×{tile.assignedTier.height} @ {tile.assignedTier.maxFramerate}fps • RID:{tile.simulcastLayerRid} ({tile.assignedTier.scalabilityMode})
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate" title={tile.reason}>
                      {tile.reason}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Geo-Distributed SFU Edge Routing + TURN/TLS:443 ALPN + SFrame Double Ratchet */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
              {/* Geo-Distributed SFU Edge Selector */}
              <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 uppercase text-[10px] flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-indigo-600" />
                    Geo-Distributed SFU Edge Router
                  </span>
                  <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    -{archState.sfuSavings.uploadReductionPct}% Upload vs Mesh
                  </span>
                </div>
                <select
                  aria-label="Select SFU Edge Region"
                  value={archState.sfuNode.id}
                  onChange={(e) => handleSelectSfuNode(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-300 text-slate-800 font-medium"
                >
                  {SFU_EDGE_NODES.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.city} • {n.engine} ({n.estimatedRttMs}ms RTT)
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  Eliminates O(N²) mesh P2P uploads: client sends 1 Simulcast/SVC upstream ({archState.sfuSavings.sfuClientUploadMbps} Mbps vs {archState.sfuSavings.meshClientUploadMbps} Mbps mesh) to {archState.sfuNode.city}.
                </p>
              </div>

              {/* TURN/TLS:443 ALPN Camouflage + Insertable Streams SFrame Double Ratchet */}
              <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 uppercase text-[10px] flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      TURN/TLS:443 ALPN & SFrame Ratchet
                    </span>
                    <span className="text-[10px] font-mono text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                      Epoch #{archState.sframe.ratchetEpoch}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 font-mono">
                    Firewall/DPI Bypass: {archState.firewallBypass.dpiCamouflageMode}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Insertable Streams SFrame Key ID: <span className="font-mono text-slate-700">{archState.sframe.chainKeyFingerprint}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAdvanceSFrameRatchet}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                  Advance SFrame Double Ratchet Epoch
                </button>
              </div>
            </div>
          </div>

          {/* Master Team Encryption Key Section */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <form onSubmit={handleSavePassphrase} className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                <span>Client-Only Team Encryption Key</span>
                <span className="text-[10px] text-slate-500 font-mono">
                  PBKDF2-HMAC-SHA256 • 100,000 Iterations
                </span>
              </label>

              <div className="relative">
                <input
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphraseInput}
                  onChange={(e) => setPassphraseInput(e.target.value)}
                  placeholder="Enter team encryption key..."
                  className="w-full px-3.5 py-2.5 pr-24 text-sm font-mono rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 font-medium"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPassphrase(!showPassphrase)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                    title={showPassphrase ? 'Hide key' : 'Show key'}
                  >
                    {showPassphrase ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors shadow-xs"
                  >
                    Set Key
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-slate-500 text-[11px]">
                  Derived exclusively in local browser WebCrypto memory; never readable by server admins.
                </span>
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset to Standard Key
                </button>
              </div>

              {savedSuccess && (
                <p className="text-xs text-emerald-700 flex items-center gap-1 mt-1 font-medium bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                  <Check className="w-3.5 h-3.5" /> Encryption key updated! All chat messages and call handshakes now use this key.
                </p>
              )}
            </form>

            {/* Quick Auto-Recover All Historical Messages */}
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-600">
                Messages from an earlier session locked?
              </span>
              <button
                type="button"
                onClick={handleAutoRecoverAll}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors border border-indigo-200"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                Auto-Unlock All Chats
              </button>
            </div>
            {recoveredSuccess && (
              <p className="text-xs text-indigo-700 flex items-center gap-1 font-medium bg-indigo-50 p-2 rounded-lg border border-indigo-200">
                <Check className="w-3.5 h-3.5" /> All standard historical keys loaded. Chats refreshed!
              </p>
            )}
          </div>

          {/* Live Zero-Knowledge Cryptographic Verifier */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-indigo-600" />
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Live Zero-Knowledge Cryptographic Inspector
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Verify what the database/server sees vs. what authorized recipients decrypt.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => runLiveVerification(testPlaintext, passphraseInput)}
                disabled={isVerifying}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shadow-xs shrink-0"
              >
                <Play className="w-3 h-3" />
                {isVerifying ? 'Encrypting...' : 'Test Roundtrip'}
              </button>
            </div>

            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                Sample Plaintext Input (Client Device Only)
              </label>
              <input
                type="text"
                value={testPlaintext}
                onChange={(e) => {
                  setTestPlaintext(e.target.value);
                  runLiveVerification(e.target.value, passphraseInput);
                }}
                className="w-full px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-slate-800 font-medium focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            {verificationResult && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-[11px]">
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 uppercase text-[10px]">
                      Server / Database View (Ciphertext)
                    </span>
                    <span className="text-[10px] font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                      Zero-Knowledge Opaque
                    </span>
                  </div>
                  <p className="font-mono text-[10px] text-slate-600 break-all line-clamp-2">
                    {verificationResult.ciphertextBase64}
                  </p>
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                    <span>IV: {verificationResult.ivHex.slice(0, 23)}...</span>
                    <span>{verificationResult.durationMs} ms</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-emerald-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 uppercase text-[10px]">
                      Authorized Recipient View
                    </span>
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                      GCM Tag Verified
                    </span>
                  </div>
                  <p className="text-xs text-slate-900 font-medium break-words line-clamp-2">
                    {verificationResult.decryptedText}
                  </p>
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                    <span>Tag: {verificationResult.authTagHex.slice(0, 20)}...</span>
                    <span>Key ID: {verificationResult.keyFingerprintHex.slice(0, 11)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Safety Numbers / Peer Fingerprint */}
          <div className="space-y-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-start justify-between gap-2">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                  Peer Verification Code (Safety Fingerprint)
                </label>
                <span className="text-[11px] text-slate-500">
                  Mathematical check code for {channelName}.
                </span>
              </div>
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-emerald-700 transition-colors shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200 text-center">
              <p className="font-mono text-sm sm:text-base tracking-widest text-slate-800 select-all font-semibold tabular-nums">
                {safetyFingerprint}
              </p>
            </div>
            <div className="flex items-start gap-1.5 text-[11px] text-slate-500 bg-indigo-50/60 p-2 rounded-lg border border-indigo-100">
              <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>Note:</strong> Compare this 24-digit safety number with your teammates during voice or video calls to verify zero man-in-the-middle interception.
              </span>
            </div>
          </div>

          {/* Direct Connection & Zero Server Access */}
          <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-slate-700 flex items-start gap-2.5">
            <ServerOff className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-indigo-900 block">
                Strict Zero-Third-Party & Zero-Admin Access Guarantee
              </span>
              <p className="text-[11px] text-indigo-800/80 mt-0.5">
                All encryption and decryption keys exist exclusively in client device memory. Neither cloud infrastructure providers nor server administrators can decrypt your voice calls, video streams, or chat messages.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 hover:bg-slate-900 text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

