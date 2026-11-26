import React, { useEffect, useRef, useState, useCallback, memo } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  PhoneOff,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Volume2,
  SwitchCamera,
  AlertCircle,
  X,
  Headphones,
  Smartphone,
  Columns,
  User,
  Users,
  RefreshCw,
  Expand,
  Radio,
  Check,
  Bell,
  Smile,
  Sparkles,
  Sun,
  Clock,
  FileText,
  Send,
  Copy,
  Loader2,
  CheckCircle2,
  ListChecks,
  Gauge,
  Globe,
  KeyRound,
  PictureInPicture2,
  Move,
} from 'lucide-react';
import { webrtcService } from '../services/webrtc';
import {
  VideoQualityMode,
  QUALITY_MODE_PRESETS,
  SFU_EDGE_NODES,
} from '../utils/webrtcArchitecture';
import { videoFilterProcessorService } from '../services/videoFilterProcessor';
import { videoBlurProcessorService } from '../services/videoBlurProcessor';
import { audioRoutingService, AudioOutputRoute, AudioDeviceOption } from '../services/audioRouting';
import { soundSynthesizer, CallingSoundMode } from '../services/audio';
import { CallType } from '../types';
import { PresentationShareModal } from './PresentationShareModal';
import { ResponsiveImage } from './ResponsiveImage';

export interface GeneratedCallSummary {
  title: string;
  transcript: string;
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: string[];
  duration: string;
}

interface CallModalProps {
  isOpen: boolean;
  onClose: () => void;
  peerName: string;
  peerPhoto?: string;
  callType: CallType;
  isCaller: boolean;
  callerName?: string;
  channelName?: string;
  onCallEnded?: (duration: number) => void;
  onShareSummaryToChat?: (summaryText: string) => Promise<void>;
}

export type CameraFocusMode = 'remote-full' | 'local-full' | 'split';
export type PipCornerPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type PipThumbnailSize = 'sm' | 'md' | 'lg';

const PIP_CORNER_ORDER: PipCornerPosition[] = [
  'bottom-right',
  'bottom-left',
  'top-left',
  'top-right',
];

// Isolated Timer Component to eliminate re-rendering the parent video canvas every second (supports 2-3+ hour calls)
const CallTimerDisplay = memo(({ onTick }: { onTick: (duration: number) => void }) => {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds((prev) => {
        const next = prev + 1;
        onTick(next);
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [onTick]);

  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  const formattedTime = hrs > 0 ? `${hrs.toString().padStart(2, '0')}:${mins}:${secs}` : `${mins}:${secs}`;

  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-[11px] sm:text-xs text-slate-100 bg-slate-900/90 px-2 py-0.5 rounded-md border border-slate-700/70 shadow-xs shrink-0"
      title="Call duration"
    >
      <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
      <span>{formattedTime}</span>
    </span>
  );
});
CallTimerDisplay.displayName = 'CallTimerDisplay';

export const CallModal: React.FC<CallModalProps> = ({
  isOpen,
  onClose,
  peerName,
  peerPhoto,
  callType,
  isCaller,
  callerName = 'You',
  channelName,
  onCallEnded,
  onShareSummaryToChat,
}) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const onCloseRef = useRef(onClose);
  const onCallEndedRef = useRef(onCallEnded);
  useEffect(() => {
    onCloseRef.current = onClose;
    onCallEndedRef.current = onCallEnded;
  });

  const durationRef = useRef(0);
  const handleTimerTick = useCallback((d: number) => {
    durationRef.current = d;
  }, []);

  // Post-call AI transcription & summary state
  const [isCallEnded, setIsCallEnded] = useState(false);
  const [finalDuration, setFinalDuration] = useState(0);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [callSummary, setCallSummary] = useState<GeneratedCallSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [customNotes, setCustomNotes] = useState('');
  const [isSharingToChat, setIsSharingToChat] = useState(false);
  const [sharedToChatSuccess, setSharedToChatSuccess] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(callType === 'voice');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [connectionState, setConnectionState] = useState<string>(isCaller ? 'connecting' : 'connected');
  const [hasRemoteTracks, setHasRemoteTracks] = useState(false);
  const [isRemoteVideoDecoded, setIsRemoteVideoDecoded] = useState(false);
  const isRemoteVideoDecodedRef = useRef(false);
  const [isUsingVirtualVideo, setIsUsingVirtualVideo] = useState(false);
  const [isRetryingCamera, setIsRetryingCamera] = useState(false);
  const [relayVideoFrame, setRelayVideoFrame] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isFlippingCamera, setIsFlippingCamera] = useState(false);
  const [isBackgroundBlur, setIsBackgroundBlur] = useState(false);
  const [isLightingBoost, setIsLightingBoost] = useState(false);
  const [isBlurProcessing, setIsBlurProcessing] = useState(false);
  const rawVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const [screenShareNotice, setScreenShareNotice] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [, setShareMode] = useState<'screen' | 'whiteboard' | 'document' | null>(null);

  // Camera Full Screen, Picture-in-Picture (PiP) & Navigation modes
  const [cameraFocusMode, setCameraFocusMode] = useState<CameraFocusMode>('remote-full');
  const [videoFitCover, setVideoFitCover] = useState(true);
  const [isInAppPipMinimized, setIsInAppPipMinimized] = useState(false);
  const [isNativePipActive, setIsNativePipActive] = useState(false);
  const [pipCorner, setPipCorner] = useState<PipCornerPosition>('bottom-right');
  const [pipSize, setPipSize] = useState<PipThumbnailSize>('md');

  // Audio Output Routing: 'speaker' | 'bluetooth' | 'earpiece'
  const [activeAudioRoute, setActiveAudioRoute] = useState<AudioOutputRoute>('speaker');
  const [, setAvailableDevices] = useState<AudioDeviceOption[]>([]);
  const [bluetoothDeviceName, setBluetoothDeviceName] = useState<string | null>(null);
  const [showAudioMenu, setShowAudioMenu] = useState(false);
  const [showReceivedAnnouncement, setShowReceivedAnnouncement] = useState(false);
  const hasAnnouncedReceivedRef = useRef(false);

  // Calling Sound Mode
  const [callingSoundMode, setCallingSoundMode] = useState<CallingSoundMode>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('teampulse_calling_sound_mode') as CallingSoundMode) || 'call-window';
    }
    return 'call-window';
  });
  const [showCallingSoundMenu, setShowCallingSoundMenu] = useState(false);

  // Live in-call floating reactions & hand raise
  const [reactions, setReactions] = useState<Array<{ id: string; emoji: string; x: number }>>([]);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [showReactionsMenu, setShowReactionsMenu] = useState(false);
  const [showE2EEPopover, setShowE2EEPopover] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [archTelemetry, setArchTelemetry] = useState(() =>
    webrtcService.getArchitectureTelemetry()
  );
  const [e2eeTelemetry, setE2eeTelemetry] = useState<{
    callId: string;
    mediaCipher: string;
    signalingCipher: string;
    keyId: string;
    localDtlsFingerprint: string;
    remoteDtlsFingerprint: string;
    safetyNumber: string;
    zeroKnowledgeVerified: boolean;
  } | null>(null);

  const handleSelectQualityMode = async (mode: VideoQualityMode) => {
    await webrtcService.setQualityMode(mode);
    setArchTelemetry(webrtcService.getArchitectureTelemetry());
    setShowQualityMenu(false);
  };

  const cyclePipCorner = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPipCorner((prev) => {
      const idx = PIP_CORNER_ORDER.indexOf(prev);
      return PIP_CORNER_ORDER[(idx + 1) % PIP_CORNER_ORDER.length];
    });
  }, []);

  const cyclePipSize = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPipSize((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'));
  }, []);

  // Deterministic media element binder that guarantees <video> and <audio> elements play on Android & iPad
  const syncMediaElements = useCallback(
    (explicitRemoteStream?: MediaStream | null, explicitLocalStream?: MediaStream | null) => {
      setIsUsingVirtualVideo(webrtcService.isUsingVirtualVideo());

      const rStream = explicitRemoteStream ?? webrtcService.getRemoteStream();
      if (rStream) {
        const liveRemoteTracks = rStream.getTracks().filter((t) => t.readyState === 'live');
        if (liveRemoteTracks.length > 0) {
          setHasRemoteTracks(true);
        }

        if (remoteAudioRef.current) {
          if (remoteAudioRef.current.srcObject !== rStream) {
            remoteAudioRef.current.srcObject = rStream;
            audioRoutingService.setRoute(activeAudioRoute, remoteAudioRef.current).catch(() => {});
          }
          if (remoteAudioRef.current.paused && liveRemoteTracks.length > 0) {
            remoteAudioRef.current.play().catch(() => {});
          }
        }

        if (remoteVideoRef.current) {
          if (remoteVideoRef.current.srcObject !== rStream) {
            remoteVideoRef.current.srcObject = rStream;
            audioRoutingService.setRoute(activeAudioRoute, remoteVideoRef.current).catch(() => {});
          }
          if (remoteVideoRef.current.paused && liveRemoteTracks.length > 0) {
            remoteVideoRef.current.play().catch(() => {});
          }
          const decoded =
            remoteVideoRef.current.readyState >= 2 && remoteVideoRef.current.videoWidth > 0;
          isRemoteVideoDecodedRef.current = decoded;
          setIsRemoteVideoDecoded(decoded);
          webrtcService.setRemoteVideoDecoded(decoded);
        }
      }

      const lStream =
        explicitLocalStream ?? webrtcService.getScreenStream() ?? webrtcService.getLocalStream();
      if (lStream && localVideoRef.current) {
        if (localVideoRef.current.srcObject !== lStream) {
          localVideoRef.current.srcObject = lStream;
        }
        if (localVideoRef.current.paused) {
          localVideoRef.current.play().catch(() => {});
        }
      }
    },
    [activeAudioRoute]
  );

  const handleRetryHardwareCamera = useCallback(
    async (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (isRetryingCamera) return;
      setIsRetryingCamera(true);
      try {
        const ok = await webrtcService.retryHardwareCamera();
        setIsUsingVirtualVideo(webrtcService.isUsingVirtualVideo());
        if (ok) {
          setIsVideoOff(false);
          syncMediaElements();
        }
      } finally {
        setIsRetryingCamera(false);
      }
    },
    [isRetryingCamera, syncMediaElements]
  );

  // Native OS / Browser Picture-in-Picture + In-App Floating PiP fallback
  const handleToggleNativePip = useCallback(
    async (e?: React.MouseEvent) => {
      e?.stopPropagation();
      try {
        const docAny = document as any;
        if (docAny.pictureInPictureElement) {
          await docAny.exitPictureInPicture();
          setIsNativePipActive(false);
          return;
        }

        const primaryVideo =
          remoteVideoRef.current &&
          remoteVideoRef.current.readyState >= 2 &&
          remoteVideoRef.current.videoWidth > 0
            ? remoteVideoRef.current
            : localVideoRef.current;

        if (primaryVideo) {
          const videoAny = primaryVideo as any;
          if (videoAny.webkitPresentationMode === 'picture-in-picture') {
            videoAny.webkitSetPresentationMode('inline');
            setIsNativePipActive(false);
            return;
          }
          if (
            typeof videoAny.webkitSupportsPresentationMode === 'function' &&
            videoAny.webkitSupportsPresentationMode('picture-in-picture') &&
            typeof videoAny.webkitSetPresentationMode === 'function'
          ) {
            videoAny.webkitSetPresentationMode('picture-in-picture');
            setIsNativePipActive(true);
            return;
          }
          if (typeof videoAny.requestPictureInPicture === 'function') {
            if (primaryVideo.paused) {
              await primaryVideo.play().catch(() => {});
            }
            await videoAny.requestPictureInPicture();
            setIsNativePipActive(true);
            return;
          }
        }
      } catch {
        // If native OS PiP is restricted by iframe or browser policy, fall back to In-App Floating PiP
      }
      setIsInAppPipMinimized((prev) => !prev);
    },
    []
  );

  const handleToggleInAppPip = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIsInAppPipMinimized((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setShowE2EEPopover(false);
      setShowQualityMenu(false);
      setIsInAppPipMinimized(false);
      return;
    }
    setArchTelemetry(webrtcService.getArchitectureTelemetry());
    webrtcService.onArchitectureUpdate = () => {
      setArchTelemetry(webrtcService.getArchitectureTelemetry());
    };
    webrtcService
      .getE2EECallTelemetry()
      .then((info) => setE2eeTelemetry(info))
      .catch(() => {});
    return () => {
      webrtcService.onArchitectureUpdate = undefined;
    };
  }, [isOpen, connectionState, hasRemoteTracks]);

  // Sync cameraFocusMode with Simulcast/SVC active speaker pinned state (4K only when pinned; 720p/360p/180p in split view)
  useEffect(() => {
    if (!isOpen) return;
    webrtcService.setActiveSpeakerPinned(cameraFocusMode !== 'split' && !isInAppPipMinimized);
    setArchTelemetry(webrtcService.getArchitectureTelemetry());
  }, [isOpen, cameraFocusMode, isInAppPipMinimized]);

  const handleSendReaction = (emoji: string) => {
    if (emoji === '✋') {
      setIsHandRaised((prev) => !prev);
    }
    const id = `${Date.now()}-${Math.random()}`;
    const x = 25 + Math.random() * 50;
    setReactions((prev) => [...prev, { id, emoji, x }]);
    soundSynthesizer.playPresencePing();
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2400);
  };

  const handleSelectCallingSound = (mode: CallingSoundMode) => {
    setCallingSoundMode(mode);
    try {
      localStorage.setItem('teampulse_calling_sound_mode', mode);
    } catch {}
    if (isCaller && connectionState !== 'connected') {
      soundSynthesizer.startCallingSound(mode);
    }
  };

  // Subscribe to audio routing updates
  useEffect(() => {
    if (!isOpen) return;

    const unsub = audioRoutingService.subscribe((route, devices) => {
      setActiveAudioRoute(route);
      setAvailableDevices(devices);
      const bt = devices.find((d) => d.isBluetooth);
      if (bt) {
        setBluetoothDeviceName(bt.label.replace(/\(.*?\)/g, '').trim());
      } else {
        setBluetoothDeviceName(null);
      }
    });

    return () => unsub();
  }, [isOpen]);

  const handleSelectAudioRoute = useCallback(async (route: AudioOutputRoute) => {
    setActiveAudioRoute(route);
    if (remoteAudioRef.current) {
      await audioRoutingService.setRoute(route, remoteAudioRef.current);
    }
    if (remoteVideoRef.current) {
      await audioRoutingService.setRoute(route, remoteVideoRef.current);
    }
  }, []);

  // Reset post-call summary state when a new call opens
  useEffect(() => {
    if (isOpen) {
      setIsCallEnded(false);
      setFinalDuration(0);
      setIsSummarizing(false);
      setCallSummary(null);
      setSummaryError(null);
      setCustomNotes('');
      setIsSharingToChat(false);
      setSharedToChatSuccess(false);
      setCopiedSummary(false);
      setHasRemoteTracks(false);
      setIsRemoteVideoDecoded(false);
      isRemoteVideoDecodedRef.current = false;
      setRelayVideoFrame(null);
      setIsVideoOff(callType === 'voice');
      setIsInAppPipMinimized(false);
    }
  }, [isOpen, callType]);

  // Setup streams, WebRTC callbacks, and 1.5s media playback watchdog for 2-3+ hour stability
  useEffect(() => {
    if (!isOpen || isCallEnded) {
      return;
    }

    syncMediaElements();

    webrtcService.onLocalStream = (stream) => {
      syncMediaElements(undefined, stream);
    };

    webrtcService.onRemoteStream = (stream) => {
      syncMediaElements(stream, undefined);
    };

    webrtcService.onRelayVideoFrame = (frameDataUrl) => {
      if (webrtcService.isNativeP2PConnected() && isRemoteVideoDecodedRef.current) {
        setRelayVideoFrame(null);
      } else {
        setRelayVideoFrame(frameDataUrl);
      }
      if (frameDataUrl) {
        setConnectionState('connected');
      }
    };

    webrtcService.onScreenShareEnd = () => {
      setIsScreenSharing(false);
    };

    if (!isCaller) {
      setConnectionState('connected');
    }

    if (isCaller && connectionState !== 'connected' && !hasRemoteTracks) {
      hasAnnouncedReceivedRef.current = false;
      soundSynthesizer.startCallingSound(callingSoundMode);
    }

    const handleCallReceived = () => {
      setConnectionState('connected');
      if (!hasAnnouncedReceivedRef.current) {
        hasAnnouncedReceivedRef.current = true;
        soundSynthesizer.stopCallingSound();
        soundSynthesizer.speakVoice('stop the home sound');
        setShowReceivedAnnouncement(true);
        setTimeout(() => setShowReceivedAnnouncement(false), 3500);
      }
    };

    webrtcService.onCallAnswered = () => {
      setConnectionState('connected');
      syncMediaElements();
      if (isCaller) {
        handleCallReceived();
      }
    };

    webrtcService.onConnectionStateChange = (state) => {
      setConnectionState(state);
      syncMediaElements();
      if (state === 'connected' && isCaller) {
        handleCallReceived();
      }
    };

    webrtcService.onCallEnd = () => {
      soundSynthesizer.stopCallingSound();
      setFinalDuration(durationRef.current);
      onCallEndedRef.current?.(durationRef.current);
      setIsCallEnded(true);
    };

    setFacingMode(webrtcService.getFacingMode());

    // Periodic 1.5s watchdog ensures mobile <video> and <audio> elements never stay paused or unattached
    const watchdog = setInterval(() => {
      syncMediaElements();
    }, 1500);

    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const handleEnterPip = () => setIsNativePipActive(true);
    const handleLeavePip = () => setIsNativePipActive(false);

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('enterpictureinpicture', handleEnterPip);
    document.addEventListener('leavepictureinpicture', handleLeavePip);

    return () => {
      clearInterval(watchdog);
      soundSynthesizer.stopCallingSound();
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('enterpictureinpicture', handleEnterPip);
      document.removeEventListener('leavepictureinpicture', handleLeavePip);
    };
  }, [
    isOpen,
    isCallEnded,
    isCaller,
    connectionState,
    hasRemoteTracks,
    callingSoundMode,
    syncMediaElements,
  ]);

  // Re-bind media streams whenever layout, focus mode, PiP mode, or call type changes
  useEffect(() => {
    if (!isOpen || isCallEnded) return;
    syncMediaElements();
    const localStream = webrtcService.getLocalStream();
    if (localStream) {
      const vTrack = localStream.getVideoTracks()[0];
      if (vTrack && !isBackgroundBlur && !isLightingBoost) {
        rawVideoTrackRef.current = vTrack;
      }
    }
  }, [
    isOpen,
    isCallEnded,
    cameraFocusMode,
    isInAppPipMinimized,
    callType,
    isBackgroundBlur,
    isLightingBoost,
    syncMediaElements,
  ]);

  // Screen Wake Lock API: keeps display awake during extended 2-3+ hour calls
  useEffect(() => {
    if (!isOpen || isCallEnded) return;

    let wakeLockSentinel: any = null;
    const requestWakeLock = async () => {
      if (
        typeof navigator !== 'undefined' &&
        'wakeLock' in navigator &&
        (navigator as any).wakeLock?.request
      ) {
        try {
          wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
        } catch {}
      }
    };

    requestWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
        syncMediaElements();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      try {
        wakeLockSentinel?.release();
      } catch {}
    };
  }, [isOpen, isCallEnded, syncMediaElements]);

  if (!isOpen) return null;

  const handleToggleMic = () => {
    const nextState = !isMuted;
    setIsMuted(nextState);
    webrtcService.toggleMicrophone(!nextState);
  };

  const handleToggleVideo = async () => {
    if (webrtcService.isUsingVirtualVideo() && !isVideoOff) {
      const acquired = await webrtcService.retryHardwareCamera();
      setIsUsingVirtualVideo(webrtcService.isUsingVirtualVideo());
      if (acquired) {
        setIsVideoOff(false);
        syncMediaElements();
        return;
      }
    }
    const nextState = !isVideoOff;
    setIsVideoOff(nextState);
    if (!nextState && webrtcService.isUsingVirtualVideo()) {
      await webrtcService.retryHardwareCamera();
      setIsUsingVirtualVideo(webrtcService.isUsingVirtualVideo());
    }
    if (nextState) {
      if (isBackgroundBlur || isLightingBoost) {
        videoFilterProcessorService.stop();
      }
    } else if (isBackgroundBlur || isLightingBoost) {
      setTimeout(async () => {
        const stream = webrtcService.getLocalStream();
        const raw = stream?.getVideoTracks()[0];
        if (raw) {
          rawVideoTrackRef.current = raw;
          const processedTrack = await videoFilterProcessorService.applyFilters(raw, {
            blur: isBackgroundBlur,
            lighting: isLightingBoost,
          });
          await webrtcService.replaceVideoTrack(processedTrack);
          syncMediaElements();
        }
      }, 250);
    }
    webrtcService.toggleCamera(!nextState);
    syncMediaElements();
  };

  const handleFlipCamera = async () => {
    if (isVideoOff || isScreenSharing || isFlippingCamera) return;
    setIsFlippingCamera(true);
    try {
      const nextMode = await webrtcService.switchCamera();
      setFacingMode(nextMode);
      const stream = webrtcService.getLocalStream();
      const newVideoTrack = stream?.getVideoTracks()[0];
      if (newVideoTrack) {
        rawVideoTrackRef.current = newVideoTrack;
        if (isBackgroundBlur || isLightingBoost) {
          const processedTrack = await videoFilterProcessorService.applyFilters(newVideoTrack, {
            blur: isBackgroundBlur,
            lighting: isLightingBoost,
          });
          await webrtcService.replaceVideoTrack(processedTrack);
        }
      }
      syncMediaElements();
    } catch {
      // Handled
    } finally {
      setIsFlippingCamera(false);
    }
  };

  const handleToggleBackgroundBlur = async () => {
    if (callType !== 'video' || isVideoOff || isScreenSharing || isBlurProcessing) return;

    setIsBlurProcessing(true);
    const nextBlur = !isBackgroundBlur;
    try {
      const currentStream = webrtcService.getLocalStream();
      let track = rawVideoTrackRef.current;
      if (!track || track.readyState !== 'live') {
        track = currentStream?.getVideoTracks()[0] || null;
        rawVideoTrackRef.current = track;
      }

      if (!track) {
        setIsBlurProcessing(false);
        return;
      }

      if (!nextBlur && !isLightingBoost) {
        videoFilterProcessorService.stop();
        if (track && track.readyState === 'live') {
          await webrtcService.replaceVideoTrack(track);
        } else {
          await webrtcService.startLocalMedia('video');
        }
      } else {
        const processedTrack = await videoFilterProcessorService.applyFilters(track, {
          blur: nextBlur,
          lighting: isLightingBoost,
        });
        await webrtcService.replaceVideoTrack(processedTrack);
      }

      setIsBackgroundBlur(nextBlur);
      syncMediaElements();
    } catch {
      // Handled
    } finally {
      setIsBlurProcessing(false);
    }
  };

  const handleToggleLightingBoost = async () => {
    if (callType !== 'video' || isVideoOff || isScreenSharing || isBlurProcessing) return;

    setIsBlurProcessing(true);
    const nextLighting = !isLightingBoost;
    try {
      const currentStream = webrtcService.getLocalStream();
      let track = rawVideoTrackRef.current;
      if (!track || track.readyState !== 'live') {
        track = currentStream?.getVideoTracks()[0] || null;
        rawVideoTrackRef.current = track;
      }

      if (!track) {
        setIsBlurProcessing(false);
        return;
      }

      if (!isBackgroundBlur && !nextLighting) {
        videoFilterProcessorService.stop();
        if (track && track.readyState === 'live') {
          await webrtcService.replaceVideoTrack(track);
        } else {
          await webrtcService.startLocalMedia('video');
        }
      } else {
        const processedTrack = await videoFilterProcessorService.applyFilters(track, {
          blur: isBackgroundBlur,
          lighting: nextLighting,
        });
        await webrtcService.replaceVideoTrack(processedTrack);
      }

      setIsLightingBoost(nextLighting);
      syncMediaElements();
    } catch {
      // Handled
    } finally {
      setIsBlurProcessing(false);
    }
  };

  const handleToggleScreenShare = async () => {
    setScreenShareNotice(null);
    try {
      if (isScreenSharing) {
        await webrtcService.stopScreenShare();
        setIsScreenSharing(false);
        setShareMode(null);
      } else {
        setIsShareModalOpen(true);
      }
    } catch {
      setIsScreenSharing(false);
      setShareMode(null);
    }
  };

  const handleShareStarted = (
    stream: MediaStream,
    mode: 'screen' | 'whiteboard' | 'document'
  ) => {
    setIsScreenSharing(true);
    setShareMode(mode);
    setVideoFitCover(false);
    if (localVideoRef.current && localVideoRef.current.srcObject !== stream) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => {});
    }
    // When sharing "Entire screen" (monitor), automatically switch to Floating PiP mini-player
    // so the user doesn't see an infinite "Hall of Mirrors" recursion on their desktop monitor.
    if (mode === 'screen' && webrtcService.getScreenDisplaySurface() === 'monitor') {
      setIsInAppPipMinimized(true);
    }
  };

  const handleEndCall = () => {
    videoFilterProcessorService.stop();
    videoBlurProcessorService.stop();
    setIsBackgroundBlur(false);
    setIsLightingBoost(false);
    rawVideoTrackRef.current = null;
    soundSynthesizer.stopCallingSound();
    const endedDuration = durationRef.current;
    setFinalDuration(endedDuration);
    onCallEndedRef.current?.(endedDuration);
    webrtcService.endCall();
    setIsScreenSharing(false);
    setShareMode(null);
    setIsShareModalOpen(false);
    audioRoutingService.cleanup();
    setIsCallEnded(true);
  };

  const handleFinalClose = () => {
    setIsCallEnded(false);
    onCloseRef.current();
  };

  const formatSummaryForChat = (summaryData: GeneratedCallSummary): string => {
    const lines: string[] = [
      `✨ **AI Call Summary: ${summaryData.title}**`,
      `📞 ${callType === 'video' ? 'Video Call' : 'Voice Call'} with ${peerName} (${summaryData.duration})`,
      '',
      `📝 **Executive Summary:**`,
      summaryData.summary,
    ];

    if (summaryData.keyPoints?.length) {
      lines.push('', `🔑 **Key Discussion Points:**`);
      summaryData.keyPoints.forEach((pt) => lines.push(`• ${pt}`));
    }

    if (summaryData.decisions?.length) {
      lines.push('', `✅ **Decisions Reached:**`);
      summaryData.decisions.forEach((dec) => lines.push(`• ${dec}`));
    }

    if (summaryData.actionItems?.length) {
      lines.push('', `🚀 **Action Items:**`);
      summaryData.actionItems.forEach((item) => lines.push(`• [ ] ${item}`));
    }

    if (summaryData.transcript) {
      lines.push('', `🎙️ **Call Transcript Reference:**`, summaryData.transcript);
    }

    return lines.join('\n');
  };

  const handleGenerateSummary = async () => {
    if (isSummarizing) return;
    setIsSummarizing(true);
    setSummaryError(null);

    try {
      const response = await fetch('/api/calls/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customNotes: customNotes.trim() || undefined,
          peerName,
          callerName,
          callType,
          duration: finalDuration || durationRef.current,
          channelName,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate AI call summary');
      }

      const generated: GeneratedCallSummary = {
        title: data.title || `${callType === 'video' ? 'Video' : 'Voice'} Call Summary`,
        transcript: data.transcript || '',
        summary: data.summary || '',
        keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
        decisions: Array.isArray(data.decisions) ? data.decisions : [],
        actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
        duration: data.duration || `${finalDuration}s`,
      };

      setCallSummary(generated);

      if (onShareSummaryToChat && !sharedToChatSuccess) {
        setIsSharingToChat(true);
        try {
          await onShareSummaryToChat(formatSummaryForChat(generated));
          setSharedToChatSuccess(true);
        } catch {
          // User can click Post to Chat manually
        } finally {
          setIsSharingToChat(false);
        }
      }
    } catch (err: any) {
      setSummaryError(err?.message || 'Could not generate call summary. Please try again.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handlePostSummaryToChat = async () => {
    if (!callSummary || !onShareSummaryToChat || isSharingToChat) return;
    setIsSharingToChat(true);
    try {
      await onShareSummaryToChat(formatSummaryForChat(callSummary));
      setSharedToChatSuccess(true);
    } catch (err: any) {
      setSummaryError(err?.message || 'Failed to post summary to chat.');
    } finally {
      setIsSharingToChat(false);
    }
  };

  const handleCopySummary = async () => {
    if (!callSummary) return;
    try {
      await navigator.clipboard.writeText(formatSummaryForChat(callSummary));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {}
  };

  const handleToggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const toggleCameraFocus = () => {
    setCameraFocusMode((prev) => (prev === 'remote-full' ? 'local-full' : 'remote-full'));
  };

  // Post-Call AI Transcription & Summary View inside CallModal after a call ends
  if (isCallEnded) {
    const hrs = Math.floor(finalDuration / 3600);
    const mins = Math.floor((finalDuration % 3600) / 60);
    const secs = finalDuration % 60;
    const formattedFinalDuration =
      hrs > 0 ? `${hrs}h ${mins}m ${secs}s` : mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200">
        <div className="relative w-full max-w-3xl max-h-[92vh] bg-slate-900 rounded-3xl overflow-hidden shadow-2xl flex flex-col border border-slate-800 text-slate-100">
          {/* Header */}
          <div className="p-4 sm:p-6 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl overflow-hidden bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center shrink-0">
                {peerPhoto ? (
                  <ResponsiveImage
                    src={peerPhoto}
                    alt={peerName}
                    variant="avatar-md"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-lg font-bold text-white">
                    {peerName.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    Call Ended
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono text-slate-300 bg-slate-800 border border-slate-700">
                    <Clock className="w-3 h-3 text-emerald-400" />
                    {formattedFinalDuration}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    E2EE
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white mt-1">
                  {callType === 'video' ? 'Video Call' : 'Voice Call'} with {peerName}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFinalClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Close Call Summary"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {!callSummary ? (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl bg-slate-950/70 border border-indigo-500/30 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-sm sm:text-base font-bold text-white">
                        AI Call Transcription & Discussion Summary
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Use Gemini AI to generate a structured summary with key discussion points, decisions, and action items for quick reference in{' '}
                        <span className="font-semibold text-indigo-300">
                          {channelName ? `#${channelName}` : 'the chat'}
                        </span>
                        .
                      </p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      Optional context or topic highlights (included in summary):
                    </label>
                    <textarea
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      rows={2}
                      placeholder={`e.g., Discussed sprint milestones, deployment timeline, or follow-ups with ${peerName}...`}
                      className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {summaryError && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{summaryError}</span>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleGenerateSummary}
                      disabled={isSummarizing}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition-all active:scale-95 cursor-pointer"
                    >
                      {isSummarizing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Generating Summary...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Generate Summary</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleFinalClose}
                      className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs sm:text-sm transition-colors"
                    >
                      Skip & Close
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in duration-200">
                {/* Summary Title & Status Banner */}
                <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-500/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
                    <div>
                      <h4 className="font-bold text-white text-sm sm:text-base">
                        {callSummary.title}
                      </h4>
                      <p className="text-xs text-indigo-300">
                        Generated with Gemini AI • Ready for quick reference in chat
                      </p>
                    </div>
                  </div>

                  {sharedToChatSuccess && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Posted to Chat
                    </span>
                  )}
                </div>

                {/* Executive Summary */}
                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
                    <FileText className="w-4 h-4" />
                    <span>Executive Summary</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {callSummary.summary}
                  </p>
                </div>

                {/* Key Points & Action Items Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                      <ListChecks className="w-4 h-4" />
                      <span>Key Discussion Points</span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300">
                      {callSummary.keyPoints.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-emerald-400 font-bold">•</span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Action Items & Decisions</span>
                    </div>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300">
                      {callSummary.decisions.map((dec, idx) => (
                        <li key={`dec-${idx}`} className="flex items-start gap-2">
                          <span className="text-indigo-400 font-bold">✓</span>
                          <span>{dec}</span>
                        </li>
                      ))}
                      {callSummary.actionItems.map((item, idx) => (
                        <li key={`act-${idx}`} className="flex items-start gap-2">
                          <span className="text-amber-400 font-bold">→</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Transcript */}
                {callSummary.transcript && (
                  <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Call Transcription
                    </div>
                    <div className="max-h-36 overflow-y-auto text-xs text-slate-300 font-mono whitespace-pre-wrap leading-relaxed bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                      {callSummary.transcript}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer Actions when Summary is Generated */}
          {callSummary && (
            <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {onShareSummaryToChat && (
                  <button
                    type="button"
                    onClick={handlePostSummaryToChat}
                    disabled={isSharingToChat || sharedToChatSuccess}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all ${
                      sharedToChatSuccess
                        ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/40'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                    }`}
                  >
                    {isSharingToChat ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Posting to Chat...</span>
                      </>
                    ) : sharedToChatSuccess ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Saved in Chat Reference</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Post Summary to Chat</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-semibold transition-colors"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  disabled={isSummarizing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-semibold transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${isSummarizing ? 'animate-spin' : ''}`} />
                  <span>Regenerate</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleFinalClose}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-white text-slate-950 font-bold text-xs sm:text-sm transition-colors"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const inCallPipCornerClass =
    pipCorner === 'bottom-right'
      ? 'bottom-4 right-3 sm:bottom-5 sm:right-5'
      : pipCorner === 'bottom-left'
      ? 'bottom-4 left-3 sm:bottom-5 sm:left-5'
      : pipCorner === 'top-right'
      ? 'top-16 right-3 sm:top-20 sm:right-5'
      : 'top-16 left-3 sm:top-20 sm:left-5';

  const inCallPipSizeClass =
    pipSize === 'sm'
      ? 'w-24 h-32 sm:w-44 sm:h-32'
      : pipSize === 'lg'
      ? 'w-36 h-48 sm:w-72 sm:h-52'
      : 'w-28 h-40 sm:w-56 sm:h-40';

  const floatingMiniPipCornerClass =
    pipCorner === 'bottom-right'
      ? 'bottom-16 right-3 sm:bottom-6 sm:right-6'
      : pipCorner === 'bottom-left'
      ? 'bottom-16 left-3 sm:bottom-6 sm:left-6'
      : pipCorner === 'top-right'
      ? 'top-16 right-3 sm:top-16 sm:right-6'
      : 'top-16 left-3 sm:top-16 sm:left-6';

  const handleRemoteVideoReady = (el: HTMLVideoElement) => {
    el.play().catch(() => {});
    const decoded = el.readyState >= 2 && el.videoWidth > 0;
    isRemoteVideoDecodedRef.current = decoded;
    setIsRemoteVideoDecoded(decoded);
    webrtcService.setRemoteVideoDecoded(decoded);
  };

  // IN-APP FLOATING PICTURE-IN-PICTURE (PiP) MINI-PLAYER MODE
  // Allows user to minimize the call into a floating PiP window and continue chatting/browsing in TeamPulse
  if (isInAppPipMinimized) {
    return (
      <div className="fixed inset-0 z-50 pointer-events-none select-none">
        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: -9999,
            left: -9999,
            width: 1,
            height: 1,
            opacity: 0,
            pointerEvents: 'none',
          }}
        />

        <div
          onClick={() => syncMediaElements()}
          className={`pointer-events-auto fixed ${floatingMiniPipCornerClass} w-56 sm:w-80 rounded-2xl bg-slate-950/95 border-2 border-indigo-500/80 shadow-2xl overflow-hidden flex flex-col z-50 backdrop-blur-md animate-in zoom-in-95 duration-200`}
        >
          {/* Floating PiP Header */}
          <div className="px-2.5 py-1.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="text-xs font-bold text-white truncate max-w-[85px] sm:max-w-[130px]">
                {peerName}
              </span>
              <CallTimerDisplay onTick={handleTimerTick} />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={cyclePipCorner}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Move Picture-in-Picture Corner"
              >
                <Move className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToggleNativePip}
                className="p-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Pop Out System Picture-in-Picture Window"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsInAppPipMinimized(false)}
                className="p-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
                title="Expand to Full Call View"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Floating PiP Video Stage */}
          <div
            onDoubleClick={() => setIsInAppPipMinimized(false)}
            className="relative w-full h-36 sm:h-44 bg-slate-950 flex items-center justify-center overflow-hidden"
          >
            {callType === 'voice' && !isScreenSharing ? (
              <div className="flex flex-col items-center justify-center gap-2 p-3 text-center">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-slate-800 border-2 border-indigo-400 flex items-center justify-center">
                  {peerPhoto ? (
                    <ResponsiveImage
                      src={peerPhoto}
                      alt={peerName}
                      variant="avatar-md"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-lg font-bold text-white">
                      {peerName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-emerald-300 font-medium">
                  HD Voice Call Active
                </span>
              </div>
            ) : (
              <>
                {/* Main Remote Video inside Floating PiP */}
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  onLoadedMetadata={(e) => handleRemoteVideoReady(e.currentTarget)}
                  onLoadedData={(e) => handleRemoteVideoReady(e.currentTarget)}
                  onPlaying={(e) => handleRemoteVideoReady(e.currentTarget)}
                  className="w-full h-full object-cover"
                />

                {relayVideoFrame &&
                  (!webrtcService.isNativeP2PConnected() || !isRemoteVideoDecoded) && (
                    <img
                      src={relayVideoFrame}
                      alt={peerName}
                      decoding="async"
                      loading="eager"
                      className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
                    />
                  )}

                {!hasRemoteTracks && !relayVideoFrame && (
                  <div className="absolute inset-0 z-10 bg-slate-950/85 flex flex-col items-center justify-center p-2 text-center">
                    <span className="text-xs font-bold text-white truncate max-w-full">
                      {peerName}
                    </span>
                    <span className="text-[10px] text-indigo-300 mt-0.5">
                      {isCaller ? 'Ringing...' : 'Connecting video...'}
                    </span>
                  </div>
                )}

                {/* Mini Local Camera Inset inside Floating PiP */}
                <div className="absolute bottom-2 right-2 w-14 h-20 sm:w-20 sm:h-14 rounded-xl overflow-hidden bg-slate-900 border border-white/30 shadow-lg z-20">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      (e.currentTarget as HTMLVideoElement).play().catch(() => {});
                    }}
                    className={`w-full h-full object-cover ${
                      !isScreenSharing && facingMode === 'user' ? '-scale-x-100' : ''
                    }`}
                  />
                  {isVideoOff && !isScreenSharing && (
                    <div className="absolute inset-0 bg-slate-900 flex items-center justify-center">
                      <VideoOff className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Floating PiP Quick Controls */}
          <div className="px-2.5 py-2 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isMuted
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
              title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleVideo}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isVideoOff
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-400'
                  : 'bg-emerald-600 text-white'
              }`}
              title={isVideoOff ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </button>

            {callType === 'video' && !isVideoOff && (
              <button
                type="button"
                onClick={handleFlipCamera}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                title="Switch Front/Back Camera"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsInAppPipMinimized(false)}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="Return to Full Call"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Expand</span>
            </button>

            <button
              type="button"
              onClick={handleEndCall}
              className="p-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
              title="End Call"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-3 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200">
      <div
        ref={containerRef}
        onClick={() => {
          syncMediaElements();
        }}
        className="relative w-full max-w-6xl h-[100dvh] sm:h-[92vh] sm:max-h-[860px] bg-slate-950 sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col border-0 sm:border sm:border-slate-800 select-none"
      >
        {/* Dedicated audio element for reliable voice and video audio output */}
        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: -9999,
            left: -9999,
            width: 1,
            height: 1,
            opacity: 0,
            pointerEvents: 'none',
          }}
        />

        {/* Sleek Responsive Top Header Bar (fits iPhones, Android phones & iPads without clipping) */}
        <div className="absolute top-0 inset-x-0 z-30 pt-safe-call px-2.5 pb-2 sm:px-5 sm:py-3.5 flex items-center justify-between gap-1.5 sm:gap-2 bg-gradient-to-b from-slate-950/95 via-slate-950/65 to-transparent pointer-events-auto">
          {/* Left: Peer Identity & Timer */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-indigo-600/30 flex items-center justify-center border-2 border-white/20 shrink-0 shadow-md">
              {peerPhoto ? (
                <ResponsiveImage
                  src={peerPhoto}
                  alt={peerName}
                  variant="avatar-md"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-white font-bold text-xs sm:text-sm">
                  {peerName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 relative">
                <h3 className="font-bold text-white text-xs sm:text-base leading-tight truncate max-w-[100px] sm:max-w-[240px]">
                  {peerName}
                </h3>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    webrtcService
                      .getE2EECallTelemetry()
                      .then((info) => setE2eeTelemetry(info))
                      .catch(() => {});
                    setShowE2EEPopover((prev) => !prev);
                  }}
                  className="inline-flex px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 items-center gap-1 transition-colors cursor-pointer shrink-0"
                  title="Inspect End-to-End Call Encryption & Safety Fingerprint"
                >
                  <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-400 shrink-0" />
                  <span>E2EE</span>
                  <span className="hidden sm:inline">Verified</span>
                </button>

                {showE2EEPopover && e2eeTelemetry && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="fixed inset-x-3 top-14 sm:absolute sm:inset-auto sm:left-0 sm:top-8 z-50 sm:w-[420px] p-3.5 rounded-2xl bg-slate-900/95 border border-emerald-500/40 shadow-2xl text-slate-100 backdrop-blur-md space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span className="text-xs font-bold text-white">
                          SFrame Double Ratchet E2EE & SFU Telemetry
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowE2EEPopover(false)}
                        className="text-slate-400 hover:text-white text-xs px-1.5 py-0.5 rounded"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">Insertable Streams:</span>
                        <span className="font-mono text-emerald-300 font-semibold truncate">
                          SFrame + Double Ratchet (Epoch #{archTelemetry.sframe.ratchetEpoch})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">Simulcast / SVC Codec:</span>
                        <span className="font-mono text-indigo-300 font-semibold truncate">
                          {archTelemetry.codec} • {archTelemetry.decision.effectiveSpec.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">SFU Edge Node:</span>
                        <span className="font-mono text-sky-300 font-semibold truncate">
                          {archTelemetry.sfuNode.city} ({archTelemetry.sfuNode.engine})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">Firewall / DPI Bypass:</span>
                        <span className="font-mono text-amber-300 font-semibold truncate">
                          TURN/TLS:443 ALPN + WSS:443 (No VPN)
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/90 border border-slate-800 space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
                          24-Digit Call Safety Verification Code
                        </span>
                        <p className="font-mono text-xs text-emerald-300 tracking-widest text-center font-bold tabular-nums">
                          {e2eeTelemetry.safetyNumber}
                        </p>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80 space-y-1 font-mono text-[10px] text-slate-400">
                        <div className="truncate">
                          <strong className="text-slate-300">Pinned Speaker Tier:</strong>{' '}
                          {archTelemetry.tiles[0]?.assignedTier.label} •{' '}
                          <strong className="text-slate-300">Non-Active Tiles:</strong>{' '}
                          {archTelemetry.tiles[1]?.assignedTier.id} / {archTelemetry.tiles[2]?.assignedTier.id}
                        </div>
                        <div className="truncate">
                          <strong className="text-slate-300">Packet Loss / CPU Guard:</strong>{' '}
                          {archTelemetry.telemetry.packetLossPct}% loss • {archTelemetry.telemetry.cpuUsagePct}% CPU ({archTelemetry.telemetry.thermalState})
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            webrtcService.rotateMediaEncryptionRatchet();
                            setArchTelemetry(webrtcService.getArchitectureTelemetry());
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          Ratchet SFrame Key
                        </button>
                        <select
                          aria-label="Select SFU Edge Node"
                          value={archTelemetry.sfuNode.id}
                          onChange={(e) => {
                            webrtcService.setSfuEdgeNode(e.target.value);
                            setArchTelemetry(webrtcService.getArchitectureTelemetry());
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] text-slate-200 font-semibold"
                        >
                          {SFU_EDGE_NODES.map((n) => (
                            <option key={n.id} value={n.id}>
                              SFU: {n.city}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {isHandRaised && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-500 text-white flex items-center gap-1 shadow-md animate-bounce shrink-0">
                    <span>✋</span>
                    <span className="hidden sm:inline">Hand Raised</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-300 mt-0.5">
                <span
                  className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                    connectionState === 'connected' || hasRemoteTracks
                      ? 'bg-emerald-400 animate-pulse'
                      : connectionState === 'disconnected'
                      ? 'bg-sky-400 animate-ping'
                      : 'bg-indigo-400 animate-pulse'
                  }`}
                />
                <CallTimerDisplay onTick={handleTimerTick} />
                <span className="text-slate-500">•</span>
                <span
                  className={`truncate ${
                    isCaller && connectionState !== 'connected' && !hasRemoteTracks
                      ? 'text-indigo-300 font-medium animate-pulse'
                      : 'text-emerald-300 font-medium'
                  }`}
                >
                  {connectionState === 'disconnected'
                    ? 'Reconnecting...'
                    : connectionState === 'connected' || hasRemoteTracks
                    ? 'HD Connected'
                    : isCaller
                    ? 'Calling...'
                    : 'Connecting...'}
                </span>

                {/* Call Window Sound Switcher Pill while ringing */}
                {isCaller && connectionState !== 'connected' && !hasRemoteTracks && (
                  <div className="relative inline-block ml-1">
                    <button
                      type="button"
                      onClick={() => setShowCallingSoundMenu((prev) => !prev)}
                      className="px-2 py-0.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white text-[10px] font-semibold flex items-center gap-1 border border-slate-600/60 shadow-xs transition-colors"
                      title="Change calling sound"
                    >
                      <Bell className="w-3 h-3 text-indigo-400" />
                      <span className="hidden sm:inline">
                        {callingSoundMode === 'call-window'
                          ? 'Call Window'
                          : callingSoundMode === 'melodic-chime'
                          ? 'Chime'
                          : callingSoundMode === 'humming'
                          ? 'Humming'
                          : 'Muted'}
                      </span>
                    </button>

                    {showCallingSoundMenu && (
                      <div className="absolute top-6 left-0 w-44 bg-slate-900 border border-slate-700 rounded-xl p-1.5 shadow-2xl z-50 flex flex-col gap-1 animate-in zoom-in-95">
                        <div className="text-[10px] uppercase font-bold text-slate-400 px-2 py-0.5">
                          Calling Sound
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCallingSound('call-window');
                            setShowCallingSoundMenu(false);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                            callingSoundMode === 'call-window'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Radio className="w-3.5 h-3.5" />
                            Call Window Ring
                          </span>
                          {callingSoundMode === 'call-window' && <Check className="w-3 h-3" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCallingSound('melodic-chime');
                            setShowCallingSoundMenu(false);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                            callingSoundMode === 'melodic-chime'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Volume2 className="w-3.5 h-3.5" />
                            Melodic Chime
                          </span>
                          {callingSoundMode === 'melodic-chime' && <Check className="w-3 h-3" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCallingSound('humming');
                            setShowCallingSoundMenu(false);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                            callingSoundMode === 'humming'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Volume2 className="w-3.5 h-3.5" />
                            Humming Sound
                          </span>
                          {callingSoundMode === 'humming' && <Check className="w-3 h-3" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCallingSound('mute');
                            setShowCallingSoundMenu(false);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                            callingSoundMode === 'mute'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <MicOff className="w-3.5 h-3.5" />
                            Mute Ring
                          </span>
                          {callingSoundMode === 'mute' && <Check className="w-3 h-3" />}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Quality Mode Selector ("Data Saver Mode", "HD", "Auto", "4K Studio"), PiP & Viewport Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* User-Facing Bandwidth & Quality Mode Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowQualityMenu((prev) => !prev);
                }}
                aria-label="Video Quality & Bandwidth Mode"
                className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-slate-900/90 border border-indigo-500/50 hover:border-indigo-400 text-slate-100 text-[10px] sm:text-xs font-semibold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
                title="Switch Bandwidth & Simulcast/SVC Quality Mode (Data Saver Mode, HD, Auto, 4K Studio)"
              >
                <Gauge className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>{archTelemetry.qualityPreset.label}</span>
                <span className="hidden lg:inline px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-mono text-[10px]">
                  {archTelemetry.decision.effectiveSpec.id.toUpperCase()}
                </span>
              </button>

              {showQualityMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="fixed inset-x-3 top-14 sm:absolute sm:inset-auto sm:right-0 sm:top-10 w-auto sm:w-80 bg-slate-900/95 border border-slate-700 rounded-2xl p-2.5 shadow-2xl z-50 space-y-1.5 backdrop-blur-md animate-in zoom-in-95"
                >
                  <div className="flex items-center justify-between px-1.5 py-0.5 border-b border-slate-800 pb-1.5">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-300">
                      Simulcast / SVC Bandwidth Mode
                    </span>
                    <span className="text-[10px] font-mono text-indigo-300">
                      {archTelemetry.codec}
                    </span>
                  </div>

                  {(['data-saver', 'hd', 'auto', '4k-studio'] as VideoQualityMode[]).map(
                    (modeId) => {
                      const preset = QUALITY_MODE_PRESETS[modeId];
                      const active = archTelemetry.qualityMode === modeId;
                      return (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() => handleSelectQualityMode(modeId)}
                          className={`w-full p-2 rounded-xl text-left transition-all flex items-start justify-between gap-2 cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'hover:bg-slate-800/90 text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold flex items-center gap-1.5">
                              <span>{preset.label}</span>
                              <span
                                className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-800 text-indigo-300'
                                }`}
                              >
                                {preset.badge}
                              </span>
                            </div>
                            <p
                              className={`text-[10px] mt-0.5 leading-snug ${
                                active ? 'text-indigo-100' : 'text-slate-400'
                              }`}
                            >
                              {preset.description}
                            </p>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                        </button>
                      );
                    }
                  )}

                  <div className="pt-1.5 border-t border-slate-800 px-1.5 text-[10px] text-slate-400 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Globe className="w-3 h-3 text-emerald-400" />
                      SFU: {archTelemetry.sfuNode.city}
                    </span>
                    <span className="font-mono text-emerald-300">
                      TURN/TLS:443 + SFrame
                    </span>
                  </div>
                </div>
              )}
            </div>

            {callType === 'video' && (
              <div className="flex items-center bg-slate-900/90 border border-slate-700/80 rounded-xl p-0.5 sm:p-1 gap-0.5 sm:gap-1 shadow-md">
                <button
                  type="button"
                  onClick={() => setCameraFocusMode('remote-full')}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center gap-1 transition-all ${
                    cameraFocusMode === 'remote-full'
                      ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="Teammate Camera Full Screen"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Teammate Full</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraFocusMode('local-full')}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center gap-1 transition-all ${
                    cameraFocusMode === 'local-full'
                      ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="My Camera Full Screen"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">My Cam Full</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraFocusMode('split')}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center gap-1 transition-all ${
                    cameraFocusMode === 'split'
                      ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="Split View (Both Cameras Side-by-Side)"
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Split</span>
                </button>
              </div>
            )}

            {/* Picture-in-Picture (PiP) Top Header Button */}
            <button
              type="button"
              onClick={handleToggleInAppPip}
              aria-label="Picture in Picture"
              className={`px-2 sm:px-2.5 py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                isInAppPipMinimized || isNativePipActive
                  ? 'bg-indigo-600 border-indigo-400 text-white shadow-md'
                  : 'bg-slate-900/90 border-slate-700/70 hover:bg-slate-800 text-slate-200 hover:text-white'
              }`}
              title="Minimize Call into Picture-in-Picture (PiP)"
            >
              <PictureInPicture2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400 shrink-0" />
              <span className="hidden sm:inline">PiP</span>
            </button>

            {callType === 'video' && (
              <button
                type="button"
                onClick={() => setVideoFitCover((prev) => !prev)}
                className="p-1.5 sm:p-2 rounded-xl bg-slate-900/90 border border-slate-700/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
                title={videoFitCover ? 'Fit Full Frame' : 'Fill Screen'}
              >
                <Expand className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${videoFitCover ? 'text-indigo-400' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-1.5 sm:p-2 rounded-xl bg-slate-900/90 border border-slate-700/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Reconnecting Network Banner if disconnected */}
        {connectionState === 'disconnected' && (
          <div className="absolute top-16 inset-x-4 sm:inset-x-auto sm:right-6 max-w-md mx-auto p-2.5 px-4 rounded-2xl bg-slate-900/95 border border-indigo-500/50 text-white font-medium text-xs flex items-center justify-between gap-3 z-40 shadow-2xl backdrop-blur-md animate-in slide-in-from-top duration-200">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
              <span>Refreshing P2P media route...</span>
            </div>
            <button
              type="button"
              onClick={() => webrtcService.restartIceConnection()}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold shrink-0 transition-colors"
            >
              Reconnect
            </button>
          </div>
        )}

        {/* Hardware Camera Standby Banner with 1-Tap Retry if camera permission was blocked */}
        {callType === 'video' && isUsingVirtualVideo && !isVideoOff && (
          <div className="absolute top-16 inset-x-4 sm:inset-x-auto sm:left-6 max-w-md mx-auto p-2.5 px-4 rounded-2xl bg-indigo-950/95 border border-indigo-400/50 text-white font-medium text-xs flex items-center justify-between gap-3 z-40 shadow-2xl backdrop-blur-md animate-in slide-in-from-top duration-200">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-indigo-300 shrink-0" />
              <span>Camera standby — tap to activate physical camera</span>
            </div>
            <button
              type="button"
              onClick={handleRetryHardwareCamera}
              disabled={isRetryingCamera}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
            >
              {isRetryingCamera ? 'Starting...' : 'Enable Camera'}
            </button>
          </div>
        )}

        {/* Call Received Announcement Banner */}
        {showReceivedAnnouncement && (
          <div className="absolute top-16 inset-x-4 sm:inset-x-auto sm:right-6 max-w-sm mx-auto p-2.5 px-4 rounded-2xl bg-emerald-600/95 text-white font-semibold text-xs flex items-center gap-2.5 z-40 shadow-2xl backdrop-blur-md animate-in slide-in-from-top duration-300 border border-emerald-400/50">
            <Volume2 className="w-4 h-4 text-emerald-200 animate-bounce shrink-0" />
            <span>Call connected — HD Audio & Video Active</span>
          </div>
        )}

        {/* Active Screen Share Anti-Mirror Presenter Bar */}
        {isScreenSharing && (
          <div className="absolute top-16 inset-x-4 max-w-xl mx-auto p-2.5 px-4 rounded-2xl bg-indigo-950/95 border border-indigo-400/60 text-white text-xs flex flex-wrap items-center justify-between gap-2.5 z-40 shadow-2xl backdrop-blur-md animate-in slide-in-from-top duration-200">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
              <span className="font-semibold">
                You are sharing your screen live with {peerName}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsInAppPipMinimized(true)}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                title="Minimize Call to Floating PiP to avoid Infinite Screen Mirroring"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
                <span>Float in PiP (Anti-Mirror)</span>
              </button>
              <button
                type="button"
                onClick={handleToggleScreenShare}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                Stop Share
              </button>
            </div>
          </div>
        )}

        {/* Primary Media Viewport */}
        <div className="relative flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
          {/* Floating Reactions Overlay */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-40">
            {reactions.map((r) => (
              <div
                key={r.id}
                style={{ left: `${r.x}%`, bottom: '90px' }}
                className="absolute text-3xl sm:text-4xl animate-float-up select-none filter drop-shadow-lg"
              >
                {r.emoji}
              </div>
            ))}
          </div>

          {/* VOICE CALL MODE */}
          {callType === 'voice' && !isScreenSharing ? (
            <div className="flex flex-col items-center justify-center gap-5 text-center p-6 max-w-md w-full">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-indigo-500/20 animate-ping" />
                <div className="w-28 h-28 rounded-full overflow-hidden bg-slate-800 border-4 border-indigo-500/40 shadow-2xl relative">
                  {peerPhoto ? (
                    <ResponsiveImage
                      src={peerPhoto}
                      alt={peerName}
                      variant="avatar-xl"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-4xl font-bold text-indigo-400">
                      {peerName.charAt(0)}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <p className="text-2xl font-bold text-white">{peerName}</p>
                <p className="text-xs text-indigo-300 flex items-center justify-center gap-1.5 mt-1 font-medium">
                  {connectionState === 'connected' || hasRemoteTracks ? (
                    <>
                      <Volume2 className="w-4 h-4 animate-bounce text-emerald-400" />
                      <span className="text-emerald-400">Encrypted HD Voice Call in Progress</span>
                    </>
                  ) : isCaller ? (
                    <>
                      <Bell className="w-4 h-4 text-indigo-400 animate-pulse" />
                      <span>Calling...</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 animate-bounce text-indigo-400" />
                      <span>Connecting Voice Call...</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-1 h-7">
                {[40, 75, 95, 60, 85, 50, 90, 75, 45, 65, 85].map((height, i) => (
                  <div
                    key={i}
                    className="w-1.5 bg-emerald-400/80 rounded-full transition-all duration-300"
                    style={{
                      height: `${height}%`,
                      animation: `pulse 1.2s ease-in-out infinite ${i * 0.1}s`,
                    }}
                  />
                ))}
              </div>

              <div className="w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-3 shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-indigo-400" />
                    Audio Output Route
                  </span>
                  <span className="text-[10px] text-indigo-300 font-medium">
                    {activeAudioRoute === 'bluetooth'
                      ? bluetoothDeviceName || 'Bluetooth Connected'
                      : activeAudioRoute === 'speaker'
                      ? 'Loudspeaker Active'
                      : 'Earpiece Mode Active'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectAudioRoute('speaker')}
                    className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-all ${
                      activeAudioRoute === 'speaker'
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-2 ring-indigo-400'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80'
                    }`}
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Speaker</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectAudioRoute('bluetooth')}
                    className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-all relative ${
                      activeAudioRoute === 'bluetooth'
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-2 ring-indigo-400'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80'
                    }`}
                  >
                    <Headphones className="w-4 h-4" />
                    <span>Bluetooth</span>
                    {bluetoothDeviceName && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectAudioRoute('earpiece')}
                    className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-all ${
                      activeAudioRoute === 'earpiece'
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-2 ring-indigo-400'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Earpiece</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* VIDEO CALL OR SCREEN SHARE MODE */
            <div className="relative w-full h-full flex items-center justify-center bg-slate-950 overflow-hidden">
              {/* LAYOUT 1: SPLIT SCREEN (50/50) */}
              {cameraFocusMode === 'split' ? (
                <div className="w-full h-full grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1.5 pt-14 sm:pt-16 bg-slate-950">
                  {/* Teammate Video */}
                  <div className="relative w-full h-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center group/remote">
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      onLoadedMetadata={(e) => handleRemoteVideoReady(e.currentTarget)}
                      onLoadedData={(e) => handleRemoteVideoReady(e.currentTarget)}
                      onPlaying={(e) => handleRemoteVideoReady(e.currentTarget)}
                      className={`w-full h-full ${videoFitCover ? 'object-cover' : 'object-contain'}`}
                    />
                    {relayVideoFrame &&
                      (!webrtcService.isNativeP2PConnected() || !isRemoteVideoDecoded) && (
                        <img
                          src={relayVideoFrame}
                          alt={peerName}
                          decoding="async"
                          loading="eager"
                          className={`absolute inset-0 w-full h-full ${
                            videoFitCover ? 'object-cover' : 'object-contain'
                          } z-10 pointer-events-none`}
                        />
                      )}
                    <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/75 text-xs font-semibold text-white flex items-center gap-1.5 backdrop-blur-xs z-20">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>{peerName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCameraFocusMode('remote-full')}
                      className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/80 hover:bg-indigo-600 text-white transition-all z-20"
                      title="Make Teammate Full Screen"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* My Video */}
                  <div className="relative w-full h-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center group/local">
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={(e) => {
                        (e.currentTarget as HTMLVideoElement).play().catch(() => {});
                      }}
                      className={`w-full h-full ${videoFitCover ? 'object-cover' : 'object-contain'} ${
                        !isScreenSharing && facingMode === 'user' ? '-scale-x-100' : ''
                      }`}
                    />
                    <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/75 text-xs font-semibold text-white flex items-center gap-1.5 backdrop-blur-xs">
                      <span>You</span>
                      {isBackgroundBlur && (
                        <span className="text-[10px] text-purple-300 font-semibold flex items-center gap-0.5">
                          <Sparkles className="w-3 h-3 text-amber-300" />
                          Blur
                        </span>
                      )}
                      {isLightingBoost && (
                        <span className="text-[10px] text-amber-300 font-semibold flex items-center gap-0.5">
                          <Sun className="w-3 h-3 text-amber-300" />
                          Light
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCameraFocusMode('local-full')}
                      className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/80 hover:bg-indigo-600 text-white transition-all"
                      title="Make My Camera Full Screen"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : cameraFocusMode === 'local-full' ? (
                /* LAYOUT 2: MY CAMERA FULL SCREEN (Teammate in PIP) */
                <div className="relative w-full h-full flex items-center justify-center">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      (e.currentTarget as HTMLVideoElement).play().catch(() => {});
                    }}
                    className={`w-full h-full ${videoFitCover ? 'object-cover' : 'object-contain'} ${
                      !isScreenSharing && facingMode === 'user' ? '-scale-x-100' : ''
                    }`}
                  />

                  {/* Remote Teammate PIP */}
                  <div
                    onClick={toggleCameraFocus}
                    className={`absolute ${inCallPipCornerClass} ${inCallPipSizeClass} rounded-2xl overflow-hidden bg-slate-900 border-2 border-indigo-500/80 shadow-2xl z-30 group/pip cursor-pointer transition-all hover:scale-105`}
                    title="Tap to switch to Teammate Full Screen"
                  >
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      onLoadedMetadata={(e) => handleRemoteVideoReady(e.currentTarget)}
                      onLoadedData={(e) => handleRemoteVideoReady(e.currentTarget)}
                      onPlaying={(e) => handleRemoteVideoReady(e.currentTarget)}
                      className="w-full h-full object-cover"
                    />
                    {relayVideoFrame &&
                      (!webrtcService.isNativeP2PConnected() || !isRemoteVideoDecoded) && (
                        <img
                          src={relayVideoFrame}
                          alt={peerName}
                          decoding="async"
                          loading="eager"
                          className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
                        />
                      )}
                    <div className="absolute top-1.5 left-1.5 flex items-center gap-1 z-40">
                      <button
                        type="button"
                        onClick={cyclePipCorner}
                        className="p-1 rounded-lg bg-slate-950/75 hover:bg-slate-800 text-slate-200 transition-all"
                        title="Move PiP Corner"
                      >
                        <Move className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={cyclePipSize}
                        className="px-1.5 py-0.5 rounded-lg bg-slate-950/75 hover:bg-slate-800 text-[9px] font-bold uppercase text-slate-200 transition-all"
                        title="Resize PiP Window"
                      >
                        {pipSize}
                      </button>
                    </div>
                    <div className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded-md bg-slate-950/80 text-[10px] text-white font-semibold flex items-center gap-1 pointer-events-none max-w-[90%] truncate z-20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <span className="truncate">{peerName}</span>
                    </div>
                  </div>
                </div>
              ) : (
                /* LAYOUT 3: TEAMMATE CAMERA FULL SCREEN (Default clean view, My Camera in PIP) */
                <div className="relative w-full h-full flex items-center justify-center bg-slate-950">
                  {/* Primary Full Screen View: Remote Teammate HD Stream */}
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    onLoadedMetadata={(e) => handleRemoteVideoReady(e.currentTarget)}
                    onLoadedData={(e) => handleRemoteVideoReady(e.currentTarget)}
                    onPlaying={(e) => handleRemoteVideoReady(e.currentTarget)}
                    className={`w-full h-full ${videoFitCover ? 'object-cover' : 'object-contain'}`}
                  />

                  {relayVideoFrame &&
                    (!webrtcService.isNativeP2PConnected() || !isRemoteVideoDecoded) && (
                      <img
                        src={relayVideoFrame}
                        alt={peerName}
                        decoding="async"
                        loading="eager"
                        className={`absolute inset-0 w-full h-full ${
                          videoFitCover ? 'object-cover' : 'object-contain'
                        } z-10 pointer-events-none`}
                      />
                    )}

                  {/* Waiting for remote video track placeholder */}
                  {!hasRemoteTracks && !relayVideoFrame && (
                    <div className="absolute inset-0 z-10 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center">
                      <div className="relative mb-5">
                        <div className="w-24 h-24 rounded-full border-2 border-indigo-500/30 border-t-indigo-500 animate-spin absolute -inset-2" />
                        <div className="w-20 h-20 rounded-full overflow-hidden bg-slate-800 border-2 border-indigo-400 shadow-xl flex items-center justify-center">
                          {peerPhoto ? (
                            <ResponsiveImage
                              src={peerPhoto}
                              alt={peerName}
                              variant="avatar-lg"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-3xl font-bold text-white">
                              {peerName.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-lg sm:text-xl font-bold text-white mb-1">{peerName}</p>
                      <p className="text-xs text-indigo-300 font-medium mb-4 max-w-xs leading-relaxed">
                        {isCaller
                          ? 'Ringing teammate — establishing HD encrypted video...'
                          : 'Connecting HD encrypted video stream...'}
                      </p>
                      <button
                        type="button"
                        onClick={() => webrtcService.restartIceConnection()}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh Connection</span>
                      </button>
                    </div>
                  )}

                  {/* Local Video Picture-in-Picture (PIP) Thumbnail */}
                  <div
                    onClick={toggleCameraFocus}
                    className={`absolute ${inCallPipCornerClass} ${inCallPipSizeClass} rounded-2xl overflow-hidden bg-slate-900 border-2 border-white/25 shadow-2xl z-30 group/pip cursor-pointer transition-all hover:scale-105`}
                    title="Tap to switch to My Camera Full Screen"
                  >
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={(e) => {
                        (e.currentTarget as HTMLVideoElement).play().catch(() => {});
                      }}
                      className={`w-full h-full object-cover ${
                        !isScreenSharing && facingMode === 'user' ? '-scale-x-100' : ''
                      }`}
                    />

                    {isVideoOff && !isScreenSharing && (
                      <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center text-slate-400">
                        <VideoOff className="w-5 h-5 mb-1" />
                        <span className="text-[10px]">Camera Off</span>
                      </div>
                    )}

                    {/* Top-Left PiP Corner & Size Controls */}
                    <div className="absolute top-1.5 left-1.5 flex items-center gap-1 z-40">
                      <button
                        type="button"
                        onClick={cyclePipCorner}
                        className="p-1 rounded-lg bg-slate-950/75 hover:bg-slate-800 text-slate-100 transition-all"
                        title="Move PiP Corner"
                      >
                        <Move className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={cyclePipSize}
                        className="px-1.5 py-0.5 rounded-lg bg-slate-950/75 hover:bg-slate-800 text-[9px] font-bold uppercase text-slate-100 transition-all"
                        title="Resize PiP Window (S / M / L)"
                      >
                        {pipSize}
                      </button>
                    </div>

                    {/* Flip Camera Quick Button inside PIP */}
                    {callType === 'video' && !isVideoOff && !isScreenSharing && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFlipCamera();
                        }}
                        disabled={isFlippingCamera}
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-800 text-slate-100 transition-all z-40"
                        title={facingMode === 'user' ? 'Switch to Back Camera' : 'Switch to Front Camera'}
                      >
                        <SwitchCamera className={`w-3.5 h-3.5 ${isFlippingCamera ? 'animate-spin' : ''}`} />
                      </button>
                    )}

                    {/* 1-Tap Retry Hardware Camera Overlay if camera was blocked */}
                    {isUsingVirtualVideo && !isVideoOff && (
                      <button
                        type="button"
                        onClick={handleRetryHardwareCamera}
                        className="absolute inset-x-1.5 bottom-7 py-1 px-1.5 rounded-lg bg-indigo-600/95 hover:bg-indigo-500 text-white text-[9px] font-bold text-center shadow-md z-40"
                      >
                        {isRetryingCamera ? 'Starting...' : 'Tap to Enable Cam'}
                      </button>
                    )}

                    <div className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded-md bg-slate-950/80 text-[10px] text-white font-medium flex items-center gap-1 pointer-events-none z-20">
                      <span>You</span>
                      <span>•</span>
                      <span className="capitalize">{facingMode === 'user' ? 'Front' : 'Back'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Screen Share Notice Banner */}
          {screenShareNotice && (
            <div className="absolute bottom-6 left-4 right-4 max-w-lg mx-auto p-3.5 rounded-2xl bg-slate-900/95 border border-indigo-500/50 shadow-2xl backdrop-blur-md flex items-start gap-3 z-30 animate-in fade-in">
              <AlertCircle className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs text-slate-200 leading-relaxed">
                <p className="font-semibold text-white mb-0.5">Screen Sharing Information</p>
                <p>{screenShareNotice}</p>
              </div>
              <button
                type="button"
                onClick={() => setScreenShareNotice(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Clean Ergonomic Bottom Call Control Bar */}
        <div className="px-2.5 pt-2.5 pb-safe-call sm:px-5 sm:py-3.5 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-center flex-wrap gap-2 sm:gap-3 z-30 shrink-0">
          {/* Mute Mic Button */}
          <button
            type="button"
            onClick={handleToggleMic}
            className={`p-3 sm:p-3.5 rounded-2xl flex items-center justify-center transition-all ${
              isMuted
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
            title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Toggle Camera Button */}
          <button
            type="button"
            onClick={handleToggleVideo}
            className={`p-3 sm:p-3.5 rounded-2xl flex items-center justify-center transition-all ${
              isVideoOff
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-400'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/30'
            }`}
            title={isVideoOff ? 'Turn Camera On' : 'Turn Camera Off'}
          >
            {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </button>

          {/* Switch Camera Front/Back Button */}
          {callType === 'video' && !isVideoOff && !isScreenSharing && (
            <button
              type="button"
              onClick={handleFlipCamera}
              disabled={isFlippingCamera}
              className={`p-3 sm:px-3.5 sm:py-3.5 rounded-2xl flex items-center gap-1.5 font-medium text-xs sm:text-sm transition-all ${
                facingMode === 'environment'
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/30 ring-2 ring-indigo-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
              title={facingMode === 'user' ? 'Switch to Back Camera' : 'Switch to Front Camera'}
            >
              <SwitchCamera className={`w-5 h-5 ${isFlippingCamera ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">
                {facingMode === 'user' ? 'Back Cam' : 'Front Cam'}
              </span>
            </button>
          )}

          {/* Picture-in-Picture (PiP) Bottom Control Bar Button */}
          <button
            type="button"
            onClick={handleToggleInAppPip}
            aria-label="Toggle Picture in Picture"
            className={`p-3 sm:px-3.5 sm:py-3.5 rounded-2xl flex items-center gap-1.5 font-medium text-xs sm:text-sm transition-all cursor-pointer ${
              isInAppPipMinimized || isNativePipActive
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/30 ring-2 ring-indigo-400'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
            title="Picture-in-Picture (PiP) — Minimize call & keep chatting"
          >
            <PictureInPicture2 className="w-5 h-5 text-indigo-400" />
            <span className="hidden md:inline">PiP</span>
          </button>

          {/* Background Blur Button */}
          {callType === 'video' && !isVideoOff && !isScreenSharing && (
            <button
              type="button"
              onClick={handleToggleBackgroundBlur}
              disabled={isBlurProcessing}
              className={`p-3 sm:px-3.5 sm:py-3.5 rounded-2xl flex items-center gap-1.5 font-medium text-xs sm:text-sm transition-all active:scale-95 ${
                isBackgroundBlur
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-lg shadow-purple-600/35 ring-2 ring-purple-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
              title={isBackgroundBlur ? 'Turn Off Background Blur' : 'Turn On Background Blur'}
            >
              <Sparkles
                className={`w-5 h-5 ${
                  isBackgroundBlur ? 'text-amber-300 animate-spin' : 'text-purple-400'
                }`}
                style={isBackgroundBlur ? { animationDuration: '6s' } : undefined}
              />
              <span className="hidden md:inline">
                {isBackgroundBlur ? 'Blur On' : 'Blur BG'}
              </span>
            </button>
          )}

          {/* Low-Light Enhancement Filter Button */}
          {callType === 'video' && !isVideoOff && !isScreenSharing && (
            <button
              type="button"
              onClick={handleToggleLightingBoost}
              disabled={isBlurProcessing}
              className={`p-3 sm:px-3.5 sm:py-3.5 rounded-2xl flex items-center gap-1.5 font-medium text-xs sm:text-sm transition-all active:scale-95 ${
                isLightingBoost
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-semibold shadow-lg shadow-amber-500/35 ring-2 ring-amber-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
              title={isLightingBoost ? 'Turn Off Low-Light Boost' : 'Enhance Low-Light Clarity'}
            >
              <Sun
                className={`w-5 h-5 ${
                  isLightingBoost ? 'text-slate-950 animate-pulse' : 'text-amber-400'
                }`}
              />
              <span className="hidden md:inline">
                {isLightingBoost ? 'Light On' : 'Low-Light'}
              </span>
            </button>
          )}

          {/* Audio Output Switcher */}
          {callType === 'video' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const nextRoute = activeAudioRoute === 'bluetooth' ? 'speaker' : 'bluetooth';
                  handleSelectAudioRoute(nextRoute);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setShowAudioMenu((prev) => !prev);
                }}
                className={`px-3 py-3 sm:px-3.5 sm:py-3.5 rounded-2xl flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-all ${
                  activeAudioRoute === 'bluetooth'
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/30 ring-2 ring-indigo-400'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
                title="Switch Audio Output (Speaker / Bluetooth)"
              >
                {activeAudioRoute === 'bluetooth' ? (
                  <Headphones className="w-5 h-5 text-white" />
                ) : (
                  <Volume2 className="w-5 h-5 text-indigo-400" />
                )}
                <span className="hidden sm:inline">
                  {activeAudioRoute === 'bluetooth'
                    ? bluetoothDeviceName
                      ? `BT: ${bluetoothDeviceName.slice(0, 10)}`
                      : 'Bluetooth'
                    : 'Speaker'}
                </span>
              </button>

              {showAudioMenu && (
                <div className="absolute bottom-16 left-1/2 -translate-x-1/2 w-48 bg-slate-900 border border-slate-700 rounded-2xl p-2 shadow-2xl z-50 flex flex-col gap-1 animate-in zoom-in-95">
                  <div className="text-[10px] uppercase font-bold text-slate-400 px-2 py-1">
                    Select Audio Output
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectAudioRoute('speaker');
                      setShowAudioMenu(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between ${
                      activeAudioRoute === 'speaker'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4" />
                      Speaker
                    </span>
                    {activeAudioRoute === 'speaker' && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleSelectAudioRoute('bluetooth');
                      setShowAudioMenu(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between ${
                      activeAudioRoute === 'bluetooth'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span className="truncate">{bluetoothDeviceName || 'Bluetooth'}</span>
                    </span>
                    {activeAudioRoute === 'bluetooth' && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Screen / Presentation Share Button */}
          <button
            type="button"
            onClick={handleToggleScreenShare}
            className={`p-3 sm:px-3.5 sm:py-3.5 rounded-2xl flex items-center gap-1.5 font-medium text-xs sm:text-sm transition-all ${
              isScreenSharing
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/40 ring-2 ring-indigo-400'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
            title="Share Screen, Whiteboard, or Document"
          >
            <Monitor className="w-5 h-5" />
            <span className="hidden md:inline">
              {isScreenSharing ? 'Stop Share' : 'Share Screen'}
            </span>
          </button>

          {/* Reactions & Hand Raise */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowReactionsMenu((prev) => !prev)}
              className={`p-3 sm:p-3.5 rounded-2xl flex items-center justify-center transition-all ${
                isHandRaised
                  ? 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 font-bold ring-2 ring-indigo-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
              title="Send in-call reaction or raise hand"
            >
              {isHandRaised ? (
                <span className="text-base leading-none">✋</span>
              ) : (
                <Smile className="w-5 h-5 text-indigo-400" />
              )}
            </button>

            {showReactionsMenu && (
              <div className="absolute bottom-16 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700/80 rounded-2xl p-2 shadow-2xl z-50 flex items-center gap-1.5 animate-in zoom-in-95 backdrop-blur-md">
                {['👏', '❤️', '👍', '🔥', '🎉', '😂'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      handleSendReaction(emoji);
                      setShowReactionsMenu(false);
                    }}
                    className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-slate-800 text-lg transition-transform active:scale-125 hover:scale-110"
                  >
                    {emoji}
                  </button>
                ))}
                <div className="h-6 w-px bg-slate-700 mx-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    handleSendReaction('✋');
                    setShowReactionsMenu(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                    isHandRaised
                      ? 'bg-indigo-500 text-white shadow-xs'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <span>✋</span>
                  <span className="hidden sm:inline">{isHandRaised ? 'Lower' : 'Raise'}</span>
                </button>
              </div>
            )}
          </div>

          {/* End Call Button */}
          <button
            type="button"
            onClick={handleEndCall}
            className="p-3 sm:py-3.5 px-5 sm:px-7 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-2 shadow-xl shadow-rose-600/40 transition-transform active:scale-95 cursor-pointer"
            title="End Call"
          >
            <PhoneOff className="w-5 h-5" />
            <span className="text-xs sm:text-sm font-bold">End Call</span>
          </button>
        </div>
      </div>

      {/* Presentation & Share Modal */}
      <PresentationShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        onShareStarted={handleShareStarted}
        onSwitchToRearCamera={async () => {
          if (facingMode === 'user') {
            await handleFlipCamera();
          }
        }}
      />
    </div>
  );
};
