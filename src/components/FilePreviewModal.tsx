import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  FileText,
  ImageIcon,
  FileCode,
  FileArchive,
  File,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Copy,
  Check,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { FileAttachment } from '../types';
import { ResponsiveImage } from './ResponsiveImage';

interface FilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  file: FileAttachment | null;
  senderName?: string;
  timestamp?: string;
  onDelete?: () => void;
  canDelete?: boolean;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  isOpen,
  onClose,
  file,
  senderName,
  timestamp,
  onDelete,
  canDelete,
}) => {
  const [zoomLevel, setZoomLevel] = useState(1);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setZoomLevel(1);
    setTextContent(null);
    setCopied(false);

    if (file && (file.type.startsWith('text/') || file.type.includes('json') || file.type.includes('javascript') || file.name.endsWith('.md') || file.name.endsWith('.txt') || file.name.endsWith('.ts') || file.name.endsWith('.tsx') || file.name.endsWith('.html'))) {
      try {
        // Decode base64 dataUrl if present
        if (file.dataUrl.includes('base64,')) {
          const base64Data = file.dataUrl.split('base64,')[1];
          const decoded = atob(base64Data);
          setTextContent(decoded);
        } else {
          setTextContent(file.dataUrl);
        }
      } catch (e) {
        console.warn('Could not decode text file for preview:', e);
      }
    }
  }, [file, isOpen]);

  if (!isOpen || !file) return null;

  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isText = Boolean(textContent !== null);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleCopyText = () => {
    if (textContent && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(textContent).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#1C1917] border border-stone-800 rounded-3xl w-full max-w-4xl h-[88vh] flex flex-col shadow-2xl overflow-hidden text-stone-100">
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-stone-800 flex items-center justify-between shrink-0 bg-stone-900/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-orange-600/20 text-[#EA580C] shrink-0">
              {isImage ? (
                <ImageIcon className="w-5 h-5" />
              ) : isPdf ? (
                <FileText className="w-5 h-5 text-rose-500" />
              ) : isText ? (
                <FileCode className="w-5 h-5 text-purple-400" />
              ) : (
                <File className="w-5 h-5 text-stone-400" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-white truncate max-w-md">
                {file.name}
              </h3>
              <p className="text-[11px] text-stone-400 flex items-center gap-2">
                <span>{formatFileSize(file.size)}</span>
                <span>•</span>
                <span className="uppercase text-[10px] font-semibold tracking-wider text-stone-400">
                  {file.type || 'Document'}
                </span>
                {senderName && (
                  <>
                    <span>•</span>
                    <span className="truncate">Shared by {senderName}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isImage && (
              <div className="hidden sm:flex items-center gap-1 mr-2 px-2 py-1 rounded-xl bg-stone-800/80 border border-stone-700/60">
                <button
                  onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.25))}
                  className="p-1 hover:bg-stone-700 rounded text-stone-300 hover:text-white"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono px-1 text-stone-300">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  onClick={() => setZoomLevel((z) => Math.min(3, z + 0.25))}
                  className="p-1 hover:bg-stone-700 rounded text-stone-300 hover:text-white"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isText && (
              <button
                onClick={handleCopyText}
                className="px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                title="Copy contents"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
            )}

            {/* Direct Download Button */}
            <a
              href={file.dataUrl}
              download={file.name}
              className="px-3.5 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-orange-600/30 transition-all active:scale-95"
              title="Download file"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>

            {/* Delete / Remove Photo Option */}
            {canDelete && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-rose-900/30 transition-all active:scale-95"
                title="Remove this photo from chat"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Photo</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-stone-800 text-stone-400 hover:text-stone-200 transition-colors ml-1"
              title="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Viewport */}
        <div className="flex-1 overflow-auto bg-[#141210] flex items-center justify-center p-4 relative select-none">
          {/* Image View */}
          {isImage && (
            <div className="w-full h-full flex items-center justify-center overflow-auto">
              <ResponsiveImage
                src={file.dataUrl}
                alt={file.name}
                variant="preview-full"
                customSrcSet={file.srcSet}
                customSizes={file.sizes}
                width={file.width}
                height={file.height}
                style={{ transform: `scale(${zoomLevel})` }}
                className="max-h-full max-w-full object-contain rounded-lg shadow-2xl transition-transform duration-150 origin-center"
              />
            </div>
          )}

          {/* PDF View */}
          {isPdf && (
            <div className="w-full h-full flex flex-col rounded-xl overflow-hidden bg-stone-900 border border-stone-800">
              <iframe
                src={`${file.dataUrl}#toolbar=0`}
                title={file.name}
                className="w-full h-full border-none"
              />
            </div>
          )}

          {/* Text / Code View */}
          {isText && textContent !== null && (
            <div className="w-full h-full rounded-2xl bg-stone-950 border border-stone-800/80 p-4 font-mono text-xs overflow-auto select-text text-stone-200 leading-relaxed">
              <pre className="whitespace-pre-wrap break-all">{textContent}</pre>
            </div>
          )}

          {/* Generic Document / Archive View */}
          {!isImage && !isPdf && !isText && (
            <div className="flex flex-col items-center justify-center p-8 text-center max-w-sm">
              <div className="w-20 h-20 rounded-3xl bg-stone-900 border border-stone-800 flex items-center justify-center text-stone-400 mb-4 shadow-xl">
                {file.type.includes('zip') || file.type.includes('tar') || file.type.includes('rar') ? (
                  <FileArchive className="w-10 h-10 text-amber-500" />
                ) : (
                  <File className="w-10 h-10 text-stone-400" />
                )}
              </div>
              <h4 className="font-bold text-base text-white mb-1 break-all">{file.name}</h4>
              <p className="text-xs text-stone-400 mb-6">
                This file format ({file.type || 'binary'}) can be downloaded and opened with its native desktop application.
              </p>
              <a
                href={file.dataUrl}
                download={file.name}
                className="px-6 py-2.5 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-sm flex items-center gap-2 shadow-xl shadow-orange-600/30 transition-transform active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>Download {formatFileSize(file.size)}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
