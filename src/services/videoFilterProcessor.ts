/**
 * Video Filter & Enhancement Processor Service
 * Provides real-time portrait background blur (using MediaStreamTrackProcessor & bokeh compositing)
 * and real-time low-light lighting enhancement filter (boosts brightness, contrast, and shadow clarity).
 * Supports both MediaStreamTrackProcessor (WebCodecs Insertable Streams) with seamless DOM video decoder fallback.
 */

export interface VideoFilterOptions {
  blur?: boolean;
  lighting?: boolean;
}

export class VideoFilterProcessorService {
  private rawTrack: MediaStreamTrack | null = null;
  private processedTrack: MediaStreamTrack | null = null;
  private isProcessing: boolean = false;
  private isBlurActive: boolean = false;
  private isLightingActive: boolean = false;

  private helperVideo: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private sharpCanvas: HTMLCanvasElement | null = null;
  private animFrameId: number | null = null;
  private reader: any = null;
  private usingProcessor: boolean = false;

  /**
   * Checks whether the native MediaStreamTrackProcessor API is supported
   */
  isProcessorSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      typeof (window as any).MediaStreamTrackProcessor !== 'undefined' &&
      typeof (window as any).VideoFrame !== 'undefined'
    );
  }

  isBlurEnabled(): boolean {
    return this.isBlurActive;
  }

  isLightingEnabled(): boolean {
    return this.isLightingActive;
  }

  getRawTrack(): MediaStreamTrack | null {
    return this.rawTrack;
  }

  getProcessedTrack(): MediaStreamTrack | null {
    return this.processedTrack;
  }

  /**
   * Core frame rendering routine: composite background blur, bokeh mask, and low-light filter
   */
  private renderSource(source: CanvasImageSource, width: number, height: number): void {
    if (!this.canvas || !this.sharpCanvas) return;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    const sharpCtx = this.sharpCanvas.getContext('2d', { alpha: true });
    if (!ctx || !sharpCtx) return;

    const w = width;
    const h = height;
    const isBlur = this.isBlurActive;
    const isLight = this.isLightingActive;

    // Lighting filter: lifts brightness, midtone contrast, and subtle color vibrance
    const lightFilter = 'brightness(1.28) contrast(1.15) saturate(1.12)';

    if (isBlur) {
      // 1. Render Blurred Background Layer
      // We draw slightly beyond bounds to eliminate blur vignette edge fading
      const pad = Math.max(16, Math.round(w * 0.05));
      ctx.filter = isLight ? `blur(22px) ${lightFilter}` : 'blur(22px)';
      try {
        ctx.drawImage(source, -pad, -pad, w + pad * 2, h + pad * 2);
      } catch {
        // Source not ready or dropped
      }
      ctx.filter = 'none';

      // 2. Render Sharp Foreground Portrait Layer
      sharpCtx.clearRect(0, 0, w, h);
      sharpCtx.filter = isLight ? lightFilter : 'none';
      try {
        sharpCtx.drawImage(source, 0, 0, w, h);
      } catch {
        // Source not ready
      }
      sharpCtx.filter = 'none';

      // 3. Feathered Elliptical Mask for Head & Shoulders
      sharpCtx.globalCompositeOperation = 'destination-in';
      const cx = w * 0.5;
      const cy = h * 0.48;
      const rx = w * 0.33;
      const ry = h * 0.45;

      sharpCtx.save();
      sharpCtx.translate(cx, cy);
      sharpCtx.scale(rx, ry);

      const grad = sharpCtx.createRadialGradient(0, 0, 0.4, 0, 0, 1.0);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.98)');
      grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      sharpCtx.fillStyle = grad;
      sharpCtx.beginPath();
      sharpCtx.arc(0, 0, 1, 0, Math.PI * 2);
      sharpCtx.fill();
      sharpCtx.restore();

      sharpCtx.globalCompositeOperation = 'source-over';

      // 4. Composite Sharp Foreground onto Blurred Background
      ctx.drawImage(this.sharpCanvas, 0, 0);
    } else if (isLight) {
      // Low-light enhancement only (no blur)
      ctx.filter = lightFilter;
      try {
        ctx.drawImage(source, 0, 0, w, h);
      } catch {}
      ctx.filter = 'none';
    } else {
      // Pass-through
      try {
        ctx.drawImage(source, 0, 0, w, h);
      } catch {}
    }
  }

  /**
   * Applies video filters (blur, lighting boost, or both) to a raw camera track
   */
  async applyFilters(
    rawVideoTrack: MediaStreamTrack,
    options: VideoFilterOptions = {}
  ): Promise<MediaStreamTrack> {
    const nextBlur = options.blur !== undefined ? options.blur : this.isBlurActive;
    const nextLighting = options.lighting !== undefined ? options.lighting : this.isLightingActive;

    // If both filters are turned off, clean up and return the raw track
    if (!nextBlur && !nextLighting) {
      this.stop();
      return rawVideoTrack;
    }

    this.rawTrack = rawVideoTrack;
    this.isBlurActive = nextBlur;
    this.isLightingActive = nextLighting;

    // If already processing on the active pipeline, update filter flags without restarting
    if (this.isProcessing && this.processedTrack && this.processedTrack.readyState === 'live') {
      return this.processedTrack;
    }

    this.stop();
    this.rawTrack = rawVideoTrack;
    this.isBlurActive = nextBlur;
    this.isLightingActive = nextLighting;
    this.isProcessing = true;

    // Detect track native resolution
    const settings = rawVideoTrack.getSettings ? rawVideoTrack.getSettings() : {};
    const width = settings.width || 640;
    const height = settings.height || 480;

    // Setup output canvas & sharp foreground layer
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const sharpCanvas = document.createElement('canvas');
    sharpCanvas.width = width;
    sharpCanvas.height = height;

    this.canvas = canvas;
    this.sharpCanvas = sharpCanvas;

    // Setup DOM-attached hidden video element for decoding fallback
    const video = document.createElement('video');
    video.style.cssText =
      'position:fixed;bottom:0;right:0;width:4px;height:4px;opacity:0.001;pointer-events:none;z-index:-999;';
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([rawVideoTrack]);
    document.body.appendChild(video);
    this.helperVideo = video;

    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };
      video.onloadedmetadata = () => {
        video.play().catch(() => {});
        done();
      };
      video.oncanplay = () => done();
      setTimeout(done, 300);
    });

    // Try MediaStreamTrackProcessor (WebCodecs Insertable Streams)
    this.usingProcessor = false;
    if (this.isProcessorSupported()) {
      try {
        const Processor = (window as any).MediaStreamTrackProcessor;
        const processor = new Processor({ track: rawVideoTrack });
        this.reader = processor.readable.getReader();
        this.usingProcessor = true;

        const processFrames = async () => {
          while (this.isProcessing && this.reader) {
            try {
              const { value: frame, done } = await this.reader.read();
              if (done || !frame) break;
              try {
                if (this.isProcessing) {
                  this.renderSource(frame, width, height);
                }
              } finally {
                frame.close();
              }
            } catch {
              break;
            }
          }
        };

        processFrames().catch(() => {});
      } catch {
        this.usingProcessor = false;
      }
    }

    // Fallback animation frame loop (when MediaStreamTrackProcessor is unsupported or fails)
    const renderLoop = () => {
      if (!this.isProcessing) return;

      if (!this.usingProcessor && this.helperVideo && this.helperVideo.readyState >= 2) {
        this.renderSource(this.helperVideo, width, height);
      }

      this.animFrameId = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    // Generate output MediaStreamTrack at 30 fps
    const outputStream = canvas.captureStream(30);
    const track = outputStream.getVideoTracks()[0];
    if (!track) {
      throw new Error('Canvas captureStream failed to produce video track');
    }

    this.processedTrack = track;
    return track;
  }

  /**
   * Toggles or updates background blur state
   */
  async setBlur(rawTrack: MediaStreamTrack, enabled: boolean): Promise<MediaStreamTrack> {
    return this.applyFilters(rawTrack, { blur: enabled, lighting: this.isLightingActive });
  }

  /**
   * Toggles or updates lighting enhancement filter state
   */
  async setLighting(rawTrack: MediaStreamTrack, enabled: boolean): Promise<MediaStreamTrack> {
    return this.applyFilters(rawTrack, { blur: this.isBlurActive, lighting: enabled });
  }

  /**
   * Stops video processing and cleans up all DOM elements, streams, and animation frames
   */
  stop(): void {
    this.isProcessing = false;
    this.isBlurActive = false;
    this.isLightingActive = false;
    this.usingProcessor = false;

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    if (this.reader) {
      try {
        this.reader.cancel();
      } catch {}
      this.reader = null;
    }

    if (this.helperVideo) {
      try {
        this.helperVideo.pause();
        this.helperVideo.srcObject = null;
        if (this.helperVideo.parentNode) {
          this.helperVideo.parentNode.removeChild(this.helperVideo);
        }
      } catch {}
      this.helperVideo = null;
    }

    if (this.processedTrack) {
      try {
        this.processedTrack.stop();
      } catch {}
      this.processedTrack = null;
    }

    this.canvas = null;
    this.sharpCanvas = null;
  }
}

export const videoFilterProcessorService = new VideoFilterProcessorService();
