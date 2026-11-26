/**
 * Video Background Blur Processor Service (Wrapper over videoFilterProcessorService)
 */
import { videoFilterProcessorService } from './videoFilterProcessor';

export class VideoBlurProcessorService {
  isProcessorSupported(): boolean {
    return videoFilterProcessorService.isProcessorSupported();
  }

  async applyBlur(rawVideoTrack: MediaStreamTrack): Promise<MediaStreamTrack> {
    return videoFilterProcessorService.setBlur(rawVideoTrack, true);
  }

  stop(): void {
    videoFilterProcessorService.stop();
  }
}

export const videoBlurProcessorService = new VideoBlurProcessorService();
