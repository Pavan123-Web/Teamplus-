/**
 * RFC 6455 WebSocket frame encoder/decoder with streaming TCP chunk buffering,
 * Ping/Pong control frames, and Close frame handling.
 */

export const MAX_WS_FRAME_PAYLOAD_BYTES = 4 * 1024 * 1024; // 4 MB safety cap

export interface DecodedWsFramesResult {
  messages: string[];
  remaining: Buffer;
  pings: Buffer[];
  close: boolean;
}

export function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  const firstByte = 0x80 | (opcode & 0x0f);
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = firstByte;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = firstByte;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = firstByte;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export function encodeWsTextFrame(text: string): Buffer {
  return encodeWsFrame(0x01, Buffer.from(text, 'utf8'));
}

export function encodeWsPongFrame(payload: Buffer = Buffer.alloc(0)): Buffer {
  // RFC 6455 control frames must be <= 125 bytes
  const safePayload = payload.length > 125 ? payload.subarray(0, 125) : payload;
  return encodeWsFrame(0x0a, safePayload);
}

export function encodeWsCloseFrame(): Buffer {
  return encodeWsFrame(0x08, Buffer.alloc(0));
}

export function decodeWsFrames(buffer: Buffer): DecodedWsFramesResult {
  const messages: string[] = [];
  const pings: Buffer[] = [];
  let close = false;
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const byte0 = buffer[offset];
    const byte1 = buffer[offset + 1];
    const opcode = byte0 & 0x0f;
    const isMasked = (byte1 & 0x80) !== 0;
    let payloadLen = byte1 & 0x7f;
    let headerLen = 2;

    if (payloadLen === 126) {
      if (offset + 4 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(offset + 2);
      headerLen = 4;
    } else if (payloadLen === 127) {
      if (offset + 10 > buffer.length) break;
      const bigLen = buffer.readBigUInt64BE(offset + 2);
      if (bigLen > BigInt(MAX_WS_FRAME_PAYLOAD_BYTES)) {
        close = true;
        return { messages, remaining: Buffer.alloc(0), pings, close };
      }
      payloadLen = Number(bigLen);
      headerLen = 10;
    }

    if (payloadLen > MAX_WS_FRAME_PAYLOAD_BYTES) {
      close = true;
      return { messages, remaining: Buffer.alloc(0), pings, close };
    }

    const maskLen = isMasked ? 4 : 0;
    const totalFrameLen = headerLen + maskLen + payloadLen;
    if (offset + totalFrameLen > buffer.length) {
      // Partial frame — wait for remaining TCP bytes
      break;
    }

    const payloadStart = offset + headerLen + maskLen;
    const data = Buffer.from(buffer.subarray(payloadStart, payloadStart + payloadLen));
    if (isMasked) {
      const mask = buffer.subarray(offset + headerLen, offset + headerLen + 4);
      for (let i = 0; i < data.length; i++) {
        data[i] ^= mask[i & 3];
      }
    }

    offset = payloadStart + payloadLen;

    if (opcode === 0x01) {
      messages.push(data.toString('utf8'));
    } else if (opcode === 0x09) {
      pings.push(data);
    } else if (opcode === 0x08) {
      close = true;
      break;
    }
  }

  const remaining =
    offset < buffer.length ? Buffer.from(buffer.subarray(offset)) : Buffer.alloc(0);

  return { messages, remaining, pings, close };
}
