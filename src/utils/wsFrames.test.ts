import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeWsFrames,
  encodeWsTextFrame,
  encodeWsPongFrame,
  encodeWsCloseFrame,
} from './wsFrames';

function createMaskedClientFrame(opcode: number, payload: Buffer): Buffer {
  const mask = Buffer.from([0x12, 0x34, 0x56, 0x78]);
  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) {
    masked[i] = payload[i] ^ mask[i & 3];
  }
  const len = payload.length;
  let header: Buffer;
  const firstByte = 0x80 | (opcode & 0x0f);
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = firstByte;
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = firstByte;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = firstByte;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, mask, masked]);
}

test('decodeWsFrames reassembles multi-kilobyte masked frame split across TCP chunks', () => {
  const largePayload = JSON.stringify({
    type: 'sdp-offer',
    sdp: 'v=0\r\n' + 'a=candidate:'.repeat(400),
  });
  const frame = createMaskedClientFrame(0x01, Buffer.from(largePayload, 'utf8'));
  assert.ok(frame.length > 4096, 'Frame should be multi-kilobyte');

  // Split into 3 arbitrary TCP chunks (including mid-header/payload splits)
  const chunk1 = frame.subarray(0, 3);
  const chunk2 = frame.subarray(3, 1500);
  const chunk3 = frame.subarray(1500);

  let rxBuffer = Buffer.alloc(0);

  rxBuffer = Buffer.concat([rxBuffer, chunk1]);
  const res1 = decodeWsFrames(rxBuffer);
  assert.deepEqual(res1.messages, []);
  assert.equal(res1.remaining.length, 3);
  rxBuffer = res1.remaining;

  rxBuffer = Buffer.concat([rxBuffer, chunk2]);
  const res2 = decodeWsFrames(rxBuffer);
  assert.deepEqual(res2.messages, []);
  assert.equal(res2.remaining.length, 1500);
  rxBuffer = res2.remaining;

  rxBuffer = Buffer.concat([rxBuffer, chunk3]);
  const res3 = decodeWsFrames(rxBuffer);
  assert.deepEqual(res3.messages, [largePayload]);
  assert.equal(res3.remaining.length, 0);
  assert.equal(res3.close, false);
});

test('decodeWsFrames decodes multiple frames in one chunk and handles Ping and Close', () => {
  const text1 = createMaskedClientFrame(0x01, Buffer.from('{"a":1}', 'utf8'));
  const ping = createMaskedClientFrame(0x09, Buffer.from('keepalive', 'utf8'));
  const text2 = createMaskedClientFrame(0x01, Buffer.from('{"b":2}', 'utf8'));
  const closeFrame = createMaskedClientFrame(0x08, Buffer.alloc(0));

  const combined = Buffer.concat([text1, ping, text2, closeFrame]);
  const result = decodeWsFrames(combined);

  assert.deepEqual(result.messages, ['{"a":1}', '{"b":2}']);
  assert.equal(result.pings.length, 1);
  assert.equal(result.pings[0].toString('utf8'), 'keepalive');
  assert.equal(result.close, true);
});

test('encodeWsPongFrame and encodeWsTextFrame produce valid RFC 6455 control/data frames', () => {
  const pong = encodeWsPongFrame(Buffer.from('hi'));
  assert.equal(pong[0], 0x8a);
  assert.equal(pong[1], 2);
  assert.equal(pong.subarray(2).toString('utf8'), 'hi');

  const close = encodeWsCloseFrame();
  assert.equal(close[0], 0x88);
  assert.equal(close[1], 0);

  const text = encodeWsTextFrame('hello');
  const decoded = decodeWsFrames(text);
  assert.deepEqual(decoded.messages, ['hello']);
});
