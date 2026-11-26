import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITY_MODE_PRESETS,
  getRecommendedDefaultQualityMode,
  evaluateDynamicDownscale,
  allocateSimulcastTiles,
  buildSimulcastEncodings,
  selectOptimalSfuNode,
  calculateSfuVsMeshBandwidth,
  buildFirewallBypassIceConfig,
  SFrameDoubleRatchetState,
} from './webrtcArchitecture';

test('Quality mode presets include Data Saver Mode, HD, Auto, and 4K Studio', () => {
  assert.equal(QUALITY_MODE_PRESETS['data-saver'].label, 'Data Saver Mode');
  assert.equal(QUALITY_MODE_PRESETS['hd'].label, 'HD');
  assert.equal(QUALITY_MODE_PRESETS['auto'].label, 'Auto');
  assert.equal(QUALITY_MODE_PRESETS['4k-studio'].label, '4K Studio');

  // Mobile/limited data connections are not forced into high-bandwidth streams by default
  assert.equal(getRecommendedDefaultQualityMode({ saveData: true }), 'data-saver');
  assert.equal(getRecommendedDefaultQualityMode({ effectiveType: '3g' }), 'data-saver');
  assert.equal(getRecommendedDefaultQualityMode({ isMobile: true }), 'auto');
});

test('Simulcast/SVC sends 4K only to active speaker pinned view while downgrading non-active tiles to 720p/360p/180p', () => {
  const participants = [
    { id: 'speaker-1', isActiveSpeaker: true, isPinnedView: true },
    { id: 'peer-2', isActiveSpeaker: false, isPinnedView: false },
    { id: 'peer-3', isActiveSpeaker: false, isPinnedView: false },
  ];

  const allocations = allocateSimulcastTiles(participants, '4k-studio', {
    packetLossPct: 0.4,
    cpuUsagePct: 42,
    thermalState: 'nominal',
    availableOutgoingBitrateBps: 15_000_000,
    roundTripTimeMs: 22,
  });

  assert.equal(allocations[0].assignedTier.id, '4k');
  assert.equal(allocations[0].assignedTier.width, 3840);
  assert.equal(allocations[0].assignedTier.height, 2160);
  assert.equal(allocations[0].simulcastLayerRid, 'f');

  // Non-active tiles are downgraded to 720p or 360p thumbnails, never 4K
  assert.equal(allocations[1].assignedTier.id, '720p');
  assert.equal(allocations[2].assignedTier.id, '360p');

  // In Data Saver mode, active speaker gets 360p and non-active tiles get 180p thumbnails
  const saverAllocations = allocateSimulcastTiles(participants, 'data-saver', {
    packetLossPct: 0.5,
    cpuUsagePct: 35,
    thermalState: 'nominal',
    availableOutgoingBitrateBps: 2_000_000,
    roundTripTimeMs: 30,
  });
  assert.equal(saverAllocations[0].assignedTier.id, '360p');
  assert.equal(saverAllocations[1].assignedTier.id, '180p');
  assert.equal(saverAllocations[2].assignedTier.id, '180p');
});

test('Client-side dynamic downscaling drops resolution when packet loss exceeds 2-3% or CPU exceeds safe thermal limits', () => {
  // 1. Healthy connection in 4K Studio mode -> stays at 4K
  const healthy = evaluateDynamicDownscale('4k-studio', true, {
    packetLossPct: 0.8,
    cpuUsagePct: 45,
    thermalState: 'nominal',
    availableOutgoingBitrateBps: 14_000_000,
    roundTripTimeMs: 20,
  });
  assert.equal(healthy.effectiveTier, '4k');
  assert.equal(healthy.downscaled, false);

  // 2. Packet loss at 2.8% (> 2.5% threshold) -> automatically downscales
  const lossy = evaluateDynamicDownscale('4k-studio', true, {
    packetLossPct: 2.8,
    cpuUsagePct: 45,
    thermalState: 'nominal',
    availableOutgoingBitrateBps: 14_000_000,
    roundTripTimeMs: 45,
  });
  assert.equal(lossy.packetLossTriggered, true);
  assert.equal(lossy.downscaled, true);
  assert.notEqual(lossy.effectiveTier, '4k');

  // 3. CPU usage at 86% or thermalState === 'serious' -> automatically downscales
  const hotCpu = evaluateDynamicDownscale('hd', true, {
    packetLossPct: 0.5,
    cpuUsagePct: 86,
    thermalState: 'serious',
    availableOutgoingBitrateBps: 6_000_000,
    roundTripTimeMs: 25,
  });
  assert.equal(hotCpu.cpuThermalTriggered, true);
  assert.equal(hotCpu.downscaled, true);
  assert.equal(hotCpu.effectiveTier, '360p');
});

test('Simulcast encodings build 3 spatial/temporal SVC layers (q=180p, h=360p, f=target)', () => {
  const encodings = buildSimulcastEncodings('4k-studio', {
    packetLossPct: 0.2,
    cpuUsagePct: 30,
    thermalState: 'nominal',
    availableOutgoingBitrateBps: 15_000_000,
    roundTripTimeMs: 18,
  });
  assert.equal(encodings.length, 3);
  assert.equal(encodings[0].rid, 'q');
  assert.equal(encodings[1].rid, 'h');
  assert.equal(encodings[2].rid, 'f');
  assert.equal(encodings[2].maxBitrate, 12_000_000);
});

test('Firewall & DPI traversal configures TURN over TCP/TLS port 443 with ALPN h2/http1.1 and WSS encapsulation', () => {
  const bypass = buildFirewallBypassIceConfig();
  assert.ok(bypass.alpnProtocols.includes('h2'));
  assert.ok(bypass.alpnProtocols.includes('http/1.1'));
  assert.equal(bypass.wssTunnelPath, '/ws/sfu');

  const urls = (bypass.rtcConfig.iceServers || []).flatMap((s) =>
    Array.isArray(s.urls) ? s.urls : [s.urls]
  );
  assert.ok(urls.some((u) => u.startsWith('turns:') && u.includes(':443')));
  assert.ok(urls.some((u) => u.includes('443?transport=tcp')));
});

test('SFU edge routing eliminates O(N^2) mesh upload penalty on clients', () => {
  const node = selectOptimalSfuNode('ap-southeast-1');
  assert.equal(node.regionCode, 'ap-southeast-1');
  assert.ok(node.endpointWss.includes(':443/ws/sfu'));

  const comparison = calculateSfuVsMeshBandwidth(8, 2.2);
  assert.equal(comparison.meshTotalConnections, 28);
  assert.equal(comparison.sfuUpstreamStreamsPerClient, 1);
  assert.ok(comparison.sfuClientUploadMbps < comparison.meshClientUploadMbps);
  assert.ok(comparison.uploadReductionPct >= 80);
});

test('WebRTC Insertable Streams SFrame + Double Ratchet encrypts and decrypts frames and blocks tampered SFU frames', () => {
  const senderRatchet = new SFrameDoubleRatchetState('TEAM_PLUS_MASTER-KEY_2026');
  const receiverRatchet = new SFrameDoubleRatchetState('TEAM_PLUS_MASTER-KEY_2026');
  const unauthorizedSfuRatchet = new SFrameDoubleRatchetState('WRONG_SFU_KEY');

  // Create simulated VP9/AV1 encoded video frame (first 3 bytes codec header + 64 bytes media payload)
  const rawFrame = new Uint8Array(67);
  for (let i = 0; i < rawFrame.length; i++) {
    rawFrame[i] = (i * 7 + 13) & 0xff;
  }

  const encryptedFrame = senderRatchet.encryptFrame(rawFrame, 3);
  // Prefix header is preserved for SFU packet routing
  assert.deepEqual(encryptedFrame.subarray(0, 3), rawFrame.subarray(0, 3));
  // Payload is encrypted and expanded with SFrame header + 8-byte auth tag
  assert.equal(encryptedFrame.length, rawFrame.length + 14);

  // Unauthorized SFU or attacker with wrong key cannot decrypt
  const failedDecrypt = unauthorizedSfuRatchet.decryptFrame(encryptedFrame, 3);
  assert.equal(failedDecrypt, null);

  // Authenticated participant with matching key decrypts frame bit-for-bit
  const decryptedFrame = receiverRatchet.decryptFrame(encryptedFrame, 3);
  assert.ok(decryptedFrame !== null);
  assert.deepEqual(decryptedFrame, rawFrame);

  // Advance ratchet epoch and verify subsequent frames still decrypt seamlessly
  senderRatchet.ratchetStep();
  const encryptedAfterRatchet = senderRatchet.encryptFrame(rawFrame, 3);
  const decryptedAfterRatchet = receiverRatchet.decryptFrame(encryptedAfterRatchet, 3);
  assert.ok(decryptedAfterRatchet !== null);
  assert.deepEqual(decryptedAfterRatchet, rawFrame);
});
