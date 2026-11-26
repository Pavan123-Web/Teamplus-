import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Monitor,
  PenTool,
  FileImage,
  SwitchCamera,
  X,
  Eraser,
  RotateCcw,
  Trash2,
  ExternalLink,
  Upload,
  Check,
  Sparkles,
  MousePointer,
} from 'lucide-react';
import { webrtcService } from '../services/webrtc';

interface PresentationShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShareStarted: (stream: MediaStream, mode: 'screen' | 'whiteboard' | 'document') => void;
  onSwitchToRearCamera: () => void;
}

export const PresentationShareModal: React.FC<PresentationShareModalProps> = ({
  isOpen,
  onClose,
  onShareStarted,
  onSwitchToRearCamera,
}) => {
  const [activeTab, setActiveTab] = useState<'menu' | 'whiteboard' | 'document'>('menu');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Whiteboard & Document Canvas refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Whiteboard drawing tools
  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [strokeColor, setStrokeColor] = useState<string>('#EA580C');
  const [strokeWidth, setStrokeWidth] = useState<number>(4);
  const [isDrawing, setIsDrawing] = useState(false);
  const [history, setHistory] = useState<ImageData[]>([]);

  // Document presentation state
  const [docImage, setDocImage] = useState<HTMLImageElement | null>(null);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const colors = [
    { label: 'Orange', value: '#EA580C' },
    { label: 'Blue', value: '#2563EB' },
    { label: 'Green', value: '#16A34A' },
    { label: 'Purple', value: '#9333EA' },
    { label: 'Red', value: '#DC2626' },
    { label: 'Black', value: '#18181B' },
  ];

  // Stop custom stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Initialize Canvas
  const initCanvas = useCallback((bgColor: string = '#1E1E24') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set resolution (16:9 standard 1280x720)
    canvas.width = 1280;
    canvas.height = 720;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Save initial blank state to history
    const initialData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory([initialData]);
  }, []);

  // Start Canvas Stream into WebRTC
  const startCanvasStreaming = useCallback((mode: 'whiteboard' | 'document') => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      // captureStream at 30 fps
      const stream = canvas.captureStream(30);
      streamRef.current = stream;
      webrtcService.startCustomShare(stream);
      onShareStarted(stream, mode);
      onClose();
    } catch (err: any) {
      console.error('Failed to capture canvas stream:', err);
      setErrorMessage('Could not broadcast whiteboard: ' + (err.message || 'Browser permission issue'));
    }
  }, [onClose, onShareStarted]);

  const [isPickingScreen, setIsPickingScreen] = useState(false);

  // Native Screen Share attempt
  const handleNativeScreenShare = async () => {
    setErrorMessage(null);
    setIsPickingScreen(true);
    try {
      const stream = await webrtcService.startScreenShare();
      setIsPickingScreen(false);
      onShareStarted(stream, 'screen');
      onClose();
    } catch (err: any) {
      setIsPickingScreen(false);
      if (err.message === 'Screen share cancelled.') {
        return;
      }
      setErrorMessage(
        'System screen capture is restricted in this browser: ' +
          (err.message || 'Permission denied') +
          '. Use the Live Whiteboard or Document Presenter below!'
      );
    }
  };

  // Switch to Whiteboard tab
  const handleOpenWhiteboard = () => {
    setActiveTab('whiteboard');
    setTimeout(() => {
      initCanvas('#1E1E24');
    }, 50);
  };

  // Switch to Document Presenter tab
  const handleOpenDocument = () => {
    setActiveTab('document');
    setTimeout(() => {
      initCanvas('#0F172A');
    }, 50);
  };

  // Drawing event handlers for Whiteboard
  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    let clientX = 0;
    let clientY = 0;

    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ('clientX' in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    const { x, y } = getCoordinates(e);

    ctx.beginPath();
    ctx.moveTo(x, y);

    if (tool === 'eraser') {
      ctx.strokeStyle = activeTab === 'whiteboard' ? '#1E1E24' : '#0F172A';
      ctx.lineWidth = strokeWidth * 4;
      ctx.globalAlpha = 1.0;
    } else if (tool === 'highlighter') {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth * 3;
      ctx.globalAlpha = 0.35;
    } else {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.globalAlpha = 1.0;
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.closePath();
    // Save to history (max 15 steps)
    const currentState = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => [...prev.slice(-14), currentState]);
  };

  const handleUndo = () => {
    if (history.length <= 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const newHistory = [...history];
    newHistory.pop(); // remove current
    const previous = newHistory[newHistory.length - 1];
    ctx.putImageData(previous, 0, 0);
    setHistory(newHistory);
  };

  const handleClear = () => {
    initCanvas(activeTab === 'whiteboard' ? '#1E1E24' : '#0F172A');
    if (activeTab === 'document' && docImage) {
      renderDocImage(docImage);
    }
  };

  // Render Document image centered on canvas
  const renderDocImage = (img: HTMLImageElement) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const scale = Math.min(canvas.width / img.width, canvas.height / img.height) * 0.95;
    const w = img.width * scale;
    const h = img.height * scale;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;

    ctx.drawImage(img, x, y, w, h);
    const saved = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory([saved]);
  };

  // File upload for Document Presenter
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        setDocImage(img);
        renderDocImage(img);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Laser Pointer on Document Canvas
  const handleMouseMoveLaser = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTab !== 'document') return;
    const coords = getCoordinates(e);
    setLaserPos(coords);
  };

  if (!isOpen) return null;

  if (isPickingScreen) {
    return (
      <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto max-w-xl w-full p-3.5 px-5 rounded-2xl bg-indigo-950/95 border-2 border-indigo-400/70 shadow-2xl text-white flex items-center justify-between gap-4 backdrop-blur-md animate-in slide-in-from-bottom duration-200">
          <div className="flex items-start gap-3">
            <Monitor className="w-5 h-5 text-indigo-300 shrink-0 mt-0.5 animate-pulse" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-white">
                How to enable the &ldquo;Share&rdquo; button in the browser popup above:
              </p>
              <p className="text-indigo-200 mt-0.5">
                1. Pick <strong>Chrome Tab</strong>, <strong>Window</strong>, or <strong>Entire Screen</strong> &rarr; 2. <strong>Click directly on the preview image box</strong> in the popup so it gets a blue border &rarr; 3. Click <strong>Share</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#1C1917] border border-stone-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-stone-100">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-stone-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600/20 text-orange-400 flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                Share & Present Content
              </h2>
              <p className="text-xs text-stone-400">
                Works universally on Mobile (iOS/Android) & Desktop
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-stone-800 text-stone-400 hover:text-stone-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div className="p-3 mx-4 mt-3 rounded-2xl bg-rose-950/40 border border-rose-600/40 text-rose-200 text-xs leading-relaxed flex items-start gap-2">
            <span className="font-semibold text-rose-400">Notice:</span>
            <div className="flex-1">{errorMessage}</div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 hover:text-white text-xs font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Body View */}
        {activeTab === 'menu' && (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-3">
            <p className="text-xs text-stone-400 font-medium px-1">
              Select how you would like to share your content with the team:
            </p>

            {/* Option 1: Live Interactive Whiteboard */}
            <button
              onClick={handleOpenWhiteboard}
              className="w-full text-left p-4 rounded-2xl bg-stone-900/90 hover:bg-stone-800/90 border border-stone-800 hover:border-orange-500/50 transition-all flex items-start gap-4 group"
            >
              <div className="p-3 rounded-xl bg-orange-500/10 text-orange-400 group-hover:scale-105 transition-transform">
                <PenTool className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-white group-hover:text-orange-400 transition-colors">
                    Live Collaborative Whiteboard
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Works on Mobile & Desktop
                  </span>
                </div>
                <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                  Draw architecture diagrams, sketch flowcharts, and write notes in real time. Streams directly into the call video feed.
                </p>
              </div>
            </button>

            {/* Option 2: Present Document or Photo */}
            <button
              onClick={handleOpenDocument}
              className="w-full text-left p-4 rounded-2xl bg-stone-900/90 hover:bg-stone-800/90 border border-stone-800 hover:border-blue-500/50 transition-all flex items-start gap-4 group"
            >
              <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 group-hover:scale-105 transition-transform">
                <FileImage className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-white group-hover:text-blue-400 transition-colors">
                    Present Photo, PDF or Slide
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Mobile-friendly
                  </span>
                </div>
                <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                  Upload any screenshot, document, or image from your phone or computer. Annotate and present live with a laser pointer.
                </p>
              </div>
            </button>

            {/* Option 3: Document / Desk Camera */}
            <button
              onClick={() => {
                onSwitchToRearCamera();
                onClose();
              }}
              className="w-full text-left p-4 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-sky-500/50 transition-all flex items-start gap-4 group"
            >
              <div className="p-3 rounded-xl bg-sky-500/10 text-sky-400 group-hover:scale-105 transition-transform">
                <SwitchCamera className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-white group-hover:text-sky-400 transition-colors">
                    Document & Desk Camera
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 border border-sky-500/30">
                    Phone / Tablet
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Switch to your device's high-definition back camera to show a physical document, paper sketch, whiteboard, or hardware.
                </p>
              </div>
            </button>

            {/* Option 4: System Screen & Window Share */}
            <button
              onClick={handleNativeScreenShare}
              className="w-full text-left p-4 rounded-2xl bg-stone-900/60 hover:bg-stone-800/90 border border-stone-800 hover:border-purple-500/50 transition-all flex items-start gap-4 group"
            >
              <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400 group-hover:scale-105 transition-transform">
                <Monitor className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-white group-hover:text-purple-400 transition-colors">
                    System Screen & App Window
                  </h3>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-700 text-stone-300">
                    Desktop OS
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    Anti-Mirror Protection
                  </span>
                </div>
                <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                  Stream your full computer screen, single app window, or Chrome browser tab via native OS display capture.
                </p>
                <p className="text-[11px] text-purple-300/90 mt-1.5 font-medium">
                  💡 Tip: In Chrome&apos;s &ldquo;Entire screen&rdquo; or &ldquo;Window&rdquo; popup, click the preview thumbnail image first so the &ldquo;Share&rdquo; button lights up!
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Whiteboard / Document Canvas View */}
        {(activeTab === 'whiteboard' || activeTab === 'document') && (
          <div className="p-3 sm:p-5 flex flex-col flex-1 gap-3 overflow-hidden">
            {/* Toolbar */}
            <div className="flex items-center justify-between flex-wrap gap-2 p-2 rounded-2xl bg-stone-900 border border-stone-800">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() => setTool('pen')}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    tool === 'pen' ? 'bg-orange-600 text-white' : 'hover:bg-stone-800 text-stone-300'
                  }`}
                  title="Draw Pen"
                >
                  <PenTool className="w-4 h-4" />
                  <span className="hidden sm:inline">Pen</span>
                </button>

                <button
                  onClick={() => setTool('highlighter')}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    tool === 'highlighter' ? 'bg-orange-600 text-white' : 'hover:bg-stone-800 text-stone-300'
                  }`}
                  title="Highlighter"
                >
                  <Sparkles className="w-4 h-4" />
                  <span className="hidden sm:inline">Highlighter</span>
                </button>

                <button
                  onClick={() => setTool('eraser')}
                  className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    tool === 'eraser' ? 'bg-orange-600 text-white' : 'hover:bg-stone-800 text-stone-300'
                  }`}
                  title="Eraser"
                >
                  <Eraser className="w-4 h-4" />
                  <span className="hidden sm:inline">Eraser</span>
                </button>

                {/* Color swatches */}
                <div className="flex items-center gap-1 ml-1 sm:ml-2 pl-2 border-l border-stone-800">
                  {colors.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => {
                        setStrokeColor(c.value);
                        if (tool === 'eraser') setTool('pen');
                      }}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        strokeColor === c.value && tool !== 'eraser'
                          ? 'border-white scale-110 shadow-sm'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.value }}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleUndo}
                  disabled={history.length <= 1}
                  className="p-2 rounded-xl hover:bg-stone-800 disabled:opacity-40 text-stone-300 transition-colors"
                  title="Undo"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  onClick={handleClear}
                  className="p-2 rounded-xl hover:bg-stone-800 text-stone-300 transition-colors"
                  title="Clear Canvas"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                {activeTab === 'document' && (
                  <>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept="image/*"
                      className="hidden"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2 px-3 rounded-xl bg-blue-600/30 hover:bg-blue-600/40 text-blue-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{docImage ? 'Change Image' : 'Pick Photo'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Canvas Area */}
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#1E1E24] border border-stone-800 shadow-inner flex items-center justify-center touch-none">
              <canvas
                ref={canvasRef}
                onMouseDown={startDrawing}
                onMouseMove={(e) => {
                  draw(e);
                  handleMouseMoveLaser(e);
                }}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-full object-contain cursor-crosshair"
              />

              {/* Empty placeholder for Document Presenter */}
              {activeTab === 'document' && !docImage && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-stone-950/70 hover:bg-stone-950/60 cursor-pointer transition-colors backdrop-blur-xs"
                >
                  <Upload className="w-10 h-10 text-blue-400 mb-2 animate-bounce" />
                  <h4 className="font-bold text-sm text-white">Tap to Choose Photo or Document</h4>
                  <p className="text-xs text-stone-400 mt-1 max-w-sm">
                    Select any screenshot, photo, slide, or diagram to present live to your team during the call.
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Broadcast Bar */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setActiveTab('menu')}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
              >
                ← Back to Options
              </button>

              <button
                onClick={() => startCanvasStreaming(activeTab)}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-indigo-600/30 active:scale-95 transition-all"
              >
                <Monitor className="w-4 h-4" />
                <span>Start Live Broadcast</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
