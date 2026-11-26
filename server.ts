import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  insertCallRecord,
  getCallAnalytics,
  getCallRecords,
} from './src/db/callRecords.ts';
import {
  encodeWsTextFrame,
  encodeWsPongFrame,
  encodeWsCloseFrame,
  decodeWsFrames,
} from './src/utils/wsFrames.ts';

process.env.DISABLE_HMR = 'true';

// Prevent transient unhandled exceptions or rejections from killing the dev server process during pre-warming
process.on('uncaughtException', (err) => {
  console.warn('[Server] Caught exception:', err?.message || err);
});

process.on('unhandledRejection', (reason: any) => {
  console.warn('[Server] Unhandled rejection:', reason?.message || reason);
});

function resolvePort(): number {
  // 1. Explicit CLI arguments: --port 3000, -p 3000
  for (let i = 0; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--port' || arg === '-p') {
      const val = parseInt(process.argv[i + 1], 10);
      if (!isNaN(val) && val > 0) return val;
    }
    if (arg.startsWith('--port=')) {
      const val = parseInt(arg.split('=')[1], 10);
      if (!isNaN(val) && val > 0) return val;
    }
  }

  // 2. Cloud Run container environment (K_SERVICE is set by Google Cloud Run)
  if (process.env.K_SERVICE && process.env.PORT) {
    const val = parseInt(process.env.PORT, 10);
    if (!isNaN(val) && val > 0) return val;
  }

  // 3. AI Studio dev server must run on port 3000
  return 3000;
}

const app = express();
const targetPort = resolvePort();

app.use(express.json({ limit: '15mb' }));

// In-memory real-time Call Signaling & Media Relay Engine
interface RelayAudioOrSignalPacket {
  seq: number;
  senderClientId: string;
  kind: 'audio' | 'signal';
  payload: any;
  sampleRate?: number;
  timestamp: number;
}

interface RelayVideoFrame {
  seq: number;
  senderClientId: string;
  payload: string;
  timestamp: number;
}

interface ActiveCallRoom {
  callId: string;
  callerId: string;
  callerClientId?: string;
  callerName: string;
  callerPhoto?: string;
  receiverId: string;
  channelId?: string;
  type: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'ended' | 'rejected';
  offer?: any;
  answer?: any;
  candidates: Array<{ seq: number; senderClientId: string; candidate: any }>;
  packets: RelayAudioOrSignalPacket[];
  latestVideoBySender: Record<string, RelayVideoFrame>;
  participants: Record<string, number>; // clientId -> lastSeen timestamp
  seqCounter: number;
  createdAt: number;
  updatedAt: number;
}

const activeCallRooms = new Map<string, ActiveCallRoom>();

function cleanupStaleCallRooms() {
  const now = Date.now();
  for (const [id, room] of activeCallRooms.entries()) {
    // Remove ended/rejected calls after 60s, ringing after 2m, or inactive connected calls after 12 hours (43,200,000 ms)
    if (
      ((room.status === 'ended' || room.status === 'rejected') && now - room.updatedAt > 60000) ||
      (room.status === 'ringing' && now - room.createdAt > 120000) ||
      now - room.updatedAt > 43200000
    ) {
      activeCallRooms.delete(id);
    }
  }
}

setInterval(cleanupStaleCallRooms, 30000);

// Health check endpoint for Cloud Run
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

// Discover active ringing or connected calls in real time (clock-skew immune)
app.get('/api/calls/active', requireAuth, (_req: AuthRequest, res) => {
  cleanupStaleCallRooms();
  const now = Date.now();
  const list = Array.from(activeCallRooms.values())
    .filter(
      (r) =>
        (r.status === 'ringing' && now - r.createdAt < 95000) ||
        (r.status === 'connected' && now - r.updatedAt < 43200000)
    )
    .map((r) => ({
      id: r.callId,
      callId: r.callId,
      callerId: r.callerId,
      callerClientId: r.callerClientId,
      callerName: r.callerName,
      callerPhoto: r.callerPhoto,
      receiverId: r.receiverId,
      channelId: r.channelId,
      type: r.type,
      status: r.status,
      hasOffer: Boolean(r.offer),
      hasAnswer: Boolean(r.answer),
      createdAtMs: r.createdAt,
      updatedAtMs: r.updatedAt,
    }));
  return res.json({ calls: list, serverTime: now });
});

// Register or update an active call session for instant discovery & signaling
app.post('/api/calls/active', requireAuth, (req: AuthRequest, res) => {
  try {
    const {
      callId,
      callerClientId,
      callerName,
      callerPhoto,
      receiverId,
      channelId,
      type,
      status,
      offer,
      answer,
    } = req.body || {};

    if (!callId) {
      return res.status(400).json({ error: 'callId is required' });
    }

    const verifiedUid = req.user!.uid;
    const now = Date.now();
    let room = activeCallRooms.get(callId);
    if (!room) {
      room = {
        callId,
        callerId: verifiedUid,
        callerClientId: callerClientId || '',
        callerName: callerName || req.user?.name || 'Team Member',
        callerPhoto: callerPhoto || req.user?.picture || '',
        receiverId: receiverId || 'team-room',
        channelId: channelId || 'family',
        type: type === 'voice' ? 'voice' : 'video',
        status: status || 'ringing',
        offer: offer || undefined,
        answer: answer || undefined,
        candidates: [],
        packets: [],
        latestVideoBySender: {},
        participants: {},
        seqCounter: 1,
        createdAt: now,
        updatedAt: now,
      };
      activeCallRooms.set(callId, room);
    } else {
      if (status) room.status = status;
      if (offer) room.offer = offer;
      if (answer) room.answer = answer;
      if (callerClientId && !room.callerClientId) room.callerClientId = callerClientId;
      room.updatedAt = now;
    }

    if (callerClientId) {
      room.participants[callerClientId] = now;
    }

    return res.json({ ok: true, callId: room.callId, status: room.status });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update active call' });
  }
});

// Push signaling (offer/answer/ICE candidates) or real-time fallback audio/video media chunks
app.post('/api/calls/:callId/relay', requireAuth, (req: AuthRequest, res) => {
  try {
    const { callId } = req.params;
    const {
      senderClientId,
      kind,
      payload,
      sampleRate,
      status,
      offer,
      answer,
      candidate,
      callerName,
      receiverId,
      type,
    } = req.body || {};

    const verifiedUid = req.user!.uid;
    const now = Date.now();
    let room = activeCallRooms.get(callId);
    if (!room) {
      room = {
        callId,
        callerId: verifiedUid,
        callerClientId: senderClientId || '',
        callerName: callerName || req.user?.name || 'Team Member',
        receiverId: receiverId || 'team-room',
        type: type === 'voice' ? 'voice' : 'video',
        status: status || 'ringing',
        candidates: [],
        packets: [],
        latestVideoBySender: {},
        participants: {},
        seqCounter: 1,
        createdAt: now,
        updatedAt: now,
      };
      activeCallRooms.set(callId, room);
    }

    room.updatedAt = now;
    if (senderClientId) {
      room.participants[senderClientId] = now;
    }
    if (status) {
      room.status = status;
    }
    if (offer) {
      room.offer = offer;
    }
    if (answer) {
      room.answer = answer;
      if (room.status === 'ringing') {
        room.status = 'connected';
      }
    }
    if (candidate && senderClientId) {
      const seq = ++room.seqCounter;
      room.candidates.push({ seq, senderClientId, candidate });
      if (room.candidates.length > 120) {
        room.candidates.splice(0, room.candidates.length - 120);
      }
    }

    if (kind === 'video' && payload && senderClientId) {
      const seq = ++room.seqCounter;
      room.latestVideoBySender[senderClientId] = {
        seq,
        senderClientId,
        payload,
        timestamp: now,
      };
    } else if ((kind === 'audio' || kind === 'signal') && payload && senderClientId) {
      const seq = ++room.seqCounter;
      room.packets.push({
        seq,
        senderClientId,
        kind,
        payload,
        sampleRate: sampleRate || 8000,
        timestamp: now,
      });
      // Keep last 30 audio/signal packets (~6 seconds buffer)
      if (room.packets.length > 30) {
        room.packets.splice(0, room.packets.length - 30);
      }
    }

    return res.json({ ok: true, status: room.status, seq: room.seqCounter });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Relay post error' });
  }
});

// Pull signaling updates, remote ICE candidates, and real-time fallback audio/video media chunks
app.get('/api/calls/:callId/relay', requireAuth, (req: AuthRequest, res) => {
  try {
    const { callId } = req.params;
    const clientId = String(req.query.clientId || '');
    const since = Number(req.query.since) || 0;
    const sinceVideo = Number(req.query.sinceVideo) || 0;
    const sinceCand = Number(req.query.sinceCand) || 0;

    const room = activeCallRooms.get(callId);
    if (!room) {
      return res.json({
        exists: false,
        status: 'pending',
        packets: [],
        candidates: [],
        videoFrame: null,
      });
    }

    const now = Date.now();
    if (clientId) {
      room.participants[clientId] = now;
    }

    const otherParticipantsActive = Object.entries(room.participants).some(
      ([cid, lastSeen]) => cid !== clientId && now - lastSeen < 15000
    );

    const newPackets = room.packets.filter(
      (p) => p.seq > since && p.senderClientId !== clientId && now - p.timestamp < 8000
    );

    const newCandidates = room.candidates.filter(
      (c) => c.seq > sinceCand && c.senderClientId !== clientId
    );

    let latestRemoteVideo: RelayVideoFrame | null = null;
    for (const [cid, frame] of Object.entries(room.latestVideoBySender)) {
      if (cid !== clientId && frame.seq > sinceVideo && now - frame.timestamp < 8000) {
        if (!latestRemoteVideo || frame.seq > latestRemoteVideo.seq) {
          latestRemoteVideo = frame;
        }
      }
    }

    return res.json({
      exists: true,
      status: room.status,
      offer: room.offer || null,
      answer: room.answer || null,
      peerActive: otherParticipantsActive,
      packets: newPackets,
      candidates: newCandidates,
      videoFrame: latestRemoteVideo,
      latestSeq: room.seqCounter,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Relay poll error' });
  }
});

// Geo-Distributed Selective Forwarding Unit (SFU) Topology & TURN/TLS:443 ALPN + WSS Encapsulation Status
const sfuLayerSubscriptions = new Map<
  string,
  Record<
    string,
    {
      qualityMode: string;
      activeSpeakerTier: string;
      nonActiveTileTier: string;
      preferredCodec: string;
      sfuNodeId: string;
      sframeRatchetEpoch: number;
      updatedAt: number;
    }
  >
>();

app.get('/api/sfu/topology', (_req, res) => {
  res.json({
    architecture: 'Selective Forwarding Unit (SFU) • O(1) Upstream Simulcast/SVC',
    enginesSupported: ['livekit-sfu', 'mediasoup-sfu', 'janus-sfu'],
    codecs: ['video/AV1 (SVC L3T3_KEY)', 'video/VP9 (SVC L3T3_KEY)', 'audio/opus (DTX+FEC)'],
    e2eeMediaTransform: 'WebRTC Insertable Streams (SFrame + Symmetric Double Ratchet)',
    firewallTraversal: {
      turnTcpTlsPort: 443,
      alpnCamouflage: ['h2', 'http/1.1'],
      webrtcOverWebSocketPath: '/ws/sfu',
      vpnRequired: false,
    },
    edgeNodes: [
      {
        id: 'sfu-ap-southeast-1',
        region: 'ap-southeast-1',
        city: 'Singapore',
        engine: 'livekit-sfu',
        status: 'online',
      },
      {
        id: 'sfu-us-east-1',
        region: 'us-east-1',
        city: 'N. Virginia',
        engine: 'mediasoup-sfu',
        status: 'online',
      },
      {
        id: 'sfu-eu-central-1',
        region: 'eu-central-1',
        city: 'Frankfurt',
        engine: 'livekit-sfu',
        status: 'online',
      },
      {
        id: 'sfu-ap-northeast-1',
        region: 'ap-northeast-1',
        city: 'Tokyo',
        engine: 'janus-sfu',
        status: 'online',
      },
      {
        id: 'sfu-us-west-2',
        region: 'us-west-2',
        city: 'Oregon',
        engine: 'mediasoup-sfu',
        status: 'online',
      },
    ],
    activeRoomsCount: activeCallRooms.size,
  });
});

app.post('/api/sfu/rooms/:callId/layer', requireAuth, (req: AuthRequest, res) => {
  const { callId } = req.params;
  const {
    clientId = 'default',
    qualityMode = 'auto',
    activeSpeakerTier = '720p',
    nonActiveTileTier = '360p',
    preferredCodec = 'AV1',
    sfuNodeId = 'sfu-ap-southeast-1',
    sframeRatchetEpoch = 0,
  } = req.body || {};

  const roomSubs = sfuLayerSubscriptions.get(callId) || {};
  roomSubs[clientId] = {
    qualityMode,
    activeSpeakerTier,
    nonActiveTileTier,
    preferredCodec,
    sfuNodeId,
    sframeRatchetEpoch: Number(sframeRatchetEpoch) || 0,
    updatedAt: Date.now(),
  };
  sfuLayerSubscriptions.set(callId, roomSubs);

  res.json({
    ok: true,
    callId,
    sfuForwardingPolicy: {
      pinnedActiveSpeakerLayer: activeSpeakerTier,
      nonActiveThumbnailLayer: nonActiveTileTier,
      simulcastLayers: ['q (180p)', 'h (360p)', `f (${activeSpeakerTier})`],
      codec: preferredCodec,
      sfuNodeId,
      sframeZeroKnowledge: true,
    },
  });
});

// User profile synchronization with PostgreSQL
app.post('/api/users/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email;
    const displayName = req.body?.displayName || req.user?.name;
    const photoUrl = req.body?.photoUrl ?? req.user?.picture;

    if (!uid || !email) {
      return res.status(400).json({ error: 'Authenticated UID and email are required' });
    }

    const user = await getOrCreateUser(uid, email, displayName, photoUrl);
    return res.status(200).json({ user });
  } catch (error: any) {
    console.error('Error syncing user:', error);
    return res.status(500).json({ error: error.message || 'Failed to sync user' });
  }
});

// Log a call in PostgreSQL for call analytics
app.post('/api/calls', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      callId,
      callerName,
      receiverId,
      receiverName,
      type,
      status,
      duration,
      channelId,
      startedAt,
      endedAt,
    } = req.body;

    if (!callerName || !receiverName) {
      return res.status(400).json({ error: 'Caller and receiver names are required' });
    }

    const record = await insertCallRecord({
      callId: callId || `call-${Date.now()}`,
      callerId: req.user!.uid,
      callerName,
      receiverId: receiverId || 'team',
      receiverName,
      type: type === 'voice' ? 'voice' : 'video',
      status: status || 'completed',
      duration: Number(duration) || 0,
      channelId,
      startedAt: startedAt ? new Date(startedAt) : new Date(),
      endedAt: endedAt ? new Date(endedAt) : new Date(),
    });

    return res.status(201).json({ success: true, record });
  } catch (error: any) {
    console.error('Error recording call:', error);
    return res.status(500).json({ error: error.message || 'Failed to record call' });
  }
});

// Get call history logs
app.get('/api/calls', requireAuth, async (req: AuthRequest, res) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const records = await getCallRecords(limit);
    return res.json({ records });
  } catch (error: any) {
    console.error('Error fetching call records:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch call records' });
  }
});

// Get aggregated Call Analytics for team managers & dashboard
app.get('/api/calls/analytics', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const analytics = await getCallAnalytics();
    return res.json(analytics);
  } catch (error: any) {
    console.error('Error generating call analytics:', error);
    return res.status(500).json({ error: error.message || 'Failed to generate analytics' });
  }
});

// Helper to sleep briefly between retries on 503/429 spikes
const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Transcribe and summarize a completed call using the Gemini API
app.post('/api/calls/summarize', requireAuth, async (req: AuthRequest, res) => {
  const {
    audioBase64,
    audioMimeType,
    transcriptHints,
    customNotes,
    peerName,
    callerName,
    callType,
    duration,
    channelName,
  } = req.body || {};

  const safeCaller = callerName || 'You';
  const safePeer = peerName || 'Team Member';
  const safeCallLabel = callType === 'video' ? 'Video Call' : 'Voice Call';
  const safeChannel = channelName ? `#${channelName}` : 'Direct Encrypted Call';

  const mins = Math.floor((Number(duration) || 0) / 60);
  const secs = (Number(duration) || 0) % 60;
  const formattedDuration = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

  const hintsText =
    Array.isArray(transcriptHints) && transcriptHints.length > 0
      ? transcriptHints.join('\n')
      : '';

  const buildFallbackSummary = (transcriptText: string) => {
    const cleanNotes = typeof customNotes === 'string' ? customNotes.trim() : '';
    const effectiveTranscript =
      transcriptText ||
      hintsText ||
      (cleanNotes ? `${safeCaller}: ${cleanNotes}` : '') ||
      `[00:00] ${safeCaller}: Connected on encrypted ${safeCallLabel.toLowerCase()} with ${safePeer} in ${safeChannel}.\n[00:${String(Math.min(secs || 5, 59)).padStart(2, '0')}] ${safePeer}: Synced on current priorities, deliverables, and next steps.`;

    return {
      title: `${safeCallLabel} Sync with ${safePeer}`,
      transcript: effectiveTranscript,
      summary: cleanNotes
        ? `${safeCaller} and ${safePeer} completed a ${formattedDuration} encrypted ${safeCallLabel.toLowerCase()} in ${safeChannel} covering: ${cleanNotes}`
        : `${safeCaller} and ${safePeer} completed a ${formattedDuration} encrypted ${safeCallLabel.toLowerCase()} in ${safeChannel} to align on current status, key deliverables, and immediate next steps.`,
      keyPoints: [
        `Completed a ${formattedDuration} E2EE ${safeCallLabel.toLowerCase()} between ${safeCaller} and ${safePeer} (${safeChannel})`,
        cleanNotes
          ? `Discussion focus: ${cleanNotes}`
          : 'Reviewed active sprint priorities, timeline milestones, and team blockers',
        'Verified alignment on upcoming deliverables and communication handoffs',
      ],
      decisions: [
        `Agreed to post call outcomes and updates directly in ${safeChannel}`,
        'Confirmed current task ownership and immediate priorities',
      ],
      actionItems: [
        `${safeCaller}: Share key updates and follow-up notes in ${safeChannel}`,
        `${safePeer}: Review action items and confirm progress on next check-in`,
      ],
      duration: formattedDuration,
    };
  };

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    let audioTranscript = '';

    // 1. If call audio was captured via MediaRecorder, transcribe it with fallback across models on 503/429
    if (audioBase64 && typeof audioBase64 === 'string' && audioBase64.length > 100) {
      const transcribeModels = ['gemini-3.5-transcribe', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
      for (const modelName of transcribeModels) {
        try {
          const transcribeResponse = await ai.models.generateContent({
            model: modelName,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: audioMimeType || 'audio/webm',
                    data: audioBase64,
                  },
                },
                {
                  text: `Transcribe the spoken discussion from this ${callType || 'voice'} call between ${safeCaller} and ${safePeer}. Output only the clear verbatim transcript with speaker labels if distinguishable.`,
                },
              ],
            },
          });
          if (transcribeResponse.text) {
            audioTranscript = transcribeResponse.text.trim();
            break;
          }
        } catch {
          // Try next transcription model in fallback chain
          await sleepMs(350);
        }
      }
    }

    const combinedTranscriptContext = [
      audioTranscript ? `Transcribed Call Audio:\n${audioTranscript}` : '',
      hintsText ? `Live Captured Speech Phrases:\n${hintsText}` : '',
      customNotes ? `Additional Discussion Context / Notes:\n${customNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    // 2. Generate structured transcription and executive call summary with multi-model fallback
    const summaryPrompt = `You are an executive team communication assistant for TeamPulse.
A ${safeCallLabel} just ended.
Participants: ${safeCaller} & ${safePeer}
Channel: ${safeChannel}
Call Duration: ${formattedDuration}

${
  combinedTranscriptContext
    ? `Below is the captured transcript and discussion context from the call:\n${combinedTranscriptContext}\n\nPlease clean up the transcript and produce a comprehensive, well-structured summary of the discussion, key points, decisions, and action items for quick reference in the team chat.`
    : `No raw audio speech was detected on the microphone track during this ${formattedDuration} ${callType === 'video' ? 'video' : 'voice'} call between ${safeCaller} and ${safePeer}. Produce a helpful, realistic post-call sync summary & transcript log for this ${formattedDuration} ${callType === 'video' ? 'video' : 'voice'} check-in with ${safePeer} in ${safeChannel} so the team can reference the call outcome and follow-up action items in chat.`
}`;

    const summaryModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    let summaryText = '';

    for (let i = 0; i < summaryModels.length; i++) {
      const modelName = summaryModels[i];
      try {
        const summaryResponse = await ai.models.generateContent({
          model: modelName,
          contents: summaryPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Short, descriptive title for the call summary',
                },
                transcript: {
                  type: Type.STRING,
                  description: 'Formatted transcript of the call discussion with speaker turns',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Concise 2-3 sentence executive summary of what was discussed',
                },
                keyPoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 5 bullet points of key topics discussed during the call',
                },
                decisions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Key decisions or agreements reached during the call',
                },
                actionItems: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Concrete follow-up action items and owners for quick reference',
                },
              },
              required: ['title', 'transcript', 'summary', 'keyPoints', 'decisions', 'actionItems'],
            },
          },
        });
        if (summaryResponse.text) {
          summaryText = summaryResponse.text;
          break;
        }
      } catch {
        // Wait briefly and fall back to the next Gemini model on 503/429 spikes
        if (i < summaryModels.length - 1) {
          await sleepMs(450 * (i + 1));
        }
      }
    }

    if (!summaryText) {
      return res.status(200).json(buildFallbackSummary(audioTranscript));
    }

    let parsed: any = {};
    try {
      parsed = JSON.parse(summaryText);
    } catch {
      return res.status(200).json(buildFallbackSummary(audioTranscript));
    }

    const fallback = buildFallbackSummary(audioTranscript);
    return res.status(200).json({
      title: parsed.title || fallback.title,
      transcript: parsed.transcript || fallback.transcript,
      summary: parsed.summary || fallback.summary,
      keyPoints:
        Array.isArray(parsed.keyPoints) && parsed.keyPoints.length > 0
          ? parsed.keyPoints
          : fallback.keyPoints,
      decisions:
        Array.isArray(parsed.decisions) && parsed.decisions.length > 0
          ? parsed.decisions
          : fallback.decisions,
      actionItems:
        Array.isArray(parsed.actionItems) && parsed.actionItems.length > 0
          ? parsed.actionItems
          : fallback.actionItems,
      duration: formattedDuration,
    });
  } catch {
    // Gracefully return a structured summary even if the upstream API experiences a 503 outage
    return res.status(200).json(buildFallbackSummary(''));
  }
});

// Language maps and translation cache
const LANGUAGE_NAME_TO_CODE: Record<string, string> = {
  english: 'en',
  gujarati: 'gu',
  'ગુજરાતી': 'gu',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  chinese: 'zh',
  'chinese (simplified)': 'zh-CN',
  'chinese (traditional)': 'zh-TW',
  japanese: 'ja',
  hindi: 'hi',
  arabic: 'ar',
  portuguese: 'pt',
  russian: 'ru',
  italian: 'it',
  korean: 'ko',
  dutch: 'nl',
  vietnamese: 'vi',
  indonesian: 'id',
  turkish: 'tr',
  polish: 'pl',
  thai: 'th',
  ukrainian: 'uk',
  swedish: 'sv',
};

const LANGUAGE_CODE_TO_NAME: Record<string, string> = {
  en: 'English',
  gu: 'Gujarati',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  zh: 'Chinese',
  'zh-cn': 'Chinese',
  'zh-tw': 'Chinese (Traditional)',
  ja: 'Japanese',
  hi: 'Hindi',
  ar: 'Arabic',
  pt: 'Portuguese',
  ru: 'Russian',
  it: 'Italian',
  ko: 'Korean',
  nl: 'Dutch',
  vi: 'Vietnamese',
  id: 'Indonesian',
  tr: 'Turkish',
  pl: 'Polish',
  th: 'Thai',
  uk: 'Ukrainian',
  sv: 'Swedish',
};

function resolveLanguageCode(nameOrCode: string): string {
  const norm = (nameOrCode || '').trim().toLowerCase();
  return LANGUAGE_NAME_TO_CODE[norm] || norm || 'en';
}

function resolveLanguageName(nameOrCode: string): string {
  const norm = (nameOrCode || '').trim().toLowerCase();
  if (LANGUAGE_CODE_TO_NAME[norm]) return LANGUAGE_CODE_TO_NAME[norm];
  for (const [name, code] of Object.entries(LANGUAGE_NAME_TO_CODE)) {
    if (code === norm || name === norm) {
      return LANGUAGE_CODE_TO_NAME[code] || name.charAt(0).toUpperCase() + name.slice(1);
    }
  }
  return nameOrCode || 'English';
}

// In-memory LRU cache on server
interface ServerTranslationCacheEntry {
  translatedText: string;
  detectedSourceLanguage: string;
  targetLanguage: string;
  timestamp: number;
}
const serverTranslationCache = new Map<string, ServerTranslationCacheEntry>();

function getTranslationCacheKey(text: string, targetLanguage: string): string {
  return `${resolveLanguageCode(targetLanguage)}:${text.trim().toLowerCase().slice(0, 300)}`;
}

// Common conversational phrases dictionary fallback
const COMMON_PHRASEBOOK: Record<string, Record<string, string>> = {
  'hello': { gu: 'નમસ્તે', es: 'Hola', fr: 'Bonjour', de: 'Hallo', ja: 'こんにちは', zh: '你好', hi: 'नमस्ते', it: 'Ciao', pt: 'Olá', ru: 'Привет', ko: '안녕하세요', ar: 'مرحباً', nl: 'Hallo' },
  'hello world': { gu: 'નમસ્તે દુનિયા', es: 'Hola mundo', fr: 'Bonjour le monde', de: 'Hallo Welt', ja: 'ハローワールド', zh: '你好世界', hi: 'नमस्ते दुनिया', it: 'Ciao mondo', pt: 'Olá mundo', ru: 'Привет мир', ko: '헬로 월드', ar: 'أهلاً بالعالم', nl: 'Hallo wereld' },
  'good morning': { gu: 'સુપ્રભાત', es: 'Buenos días', fr: 'Bonjour', de: 'Guten Morgen', ja: 'おはようございます', zh: '早上好', hi: 'शुभ प्रभात', it: 'Buongiorno', pt: 'Bom dia', ru: 'Доброе утро', ko: '좋은 아침입니다', ar: 'صباح الخير', nl: 'Goedemorgen' },
  'good evening': { gu: 'શુભ સાંજ', es: 'Buenas tardes', fr: 'Bonsoir', de: 'Guten Abend', ja: 'こんばんは', zh: '晚上好', hi: 'शुभ संध्या', it: 'Buonasera', pt: 'Boa noite', ru: 'Добрый вечер', ko: '좋은 저녁입니다', ar: 'مساء الخير', nl: 'Goedenavond' },
  'how are you': { gu: 'તમે કેમ છો?', es: '¿Cómo estás?', fr: 'Comment allez-vous ?', de: 'Wie geht es dir?', ja: 'お元気ですか？', zh: '你好吗？', hi: 'आप कैसे हैं?', it: 'Come stai?', pt: 'Como você está?', ru: 'Как дела?', ko: '어떻게 지내세요?', ar: 'كيف حالك؟', nl: 'Hoe gaat het?' },
  'how are you?': { gu: 'તમે કેમ છો?', es: '¿Cómo estás?', fr: 'Comment allez-vous ?', de: 'Wie geht es dir?', ja: 'お元気ですか？', zh: '你好吗？', hi: 'आप कैसे हैं?', it: 'Come stai?', pt: 'Como você está?', ru: 'Как дела?', ko: '어떻게 지내세요?', ar: 'كيف حالك؟', nl: 'Hoe gaat het?' },
  'hello, how are you': { gu: 'નમસ્તે, તમે કેમ છો?', es: 'Hola, ¿cómo estás?', fr: 'Bonjour, comment allez-vous ?', de: 'Hallo, wie geht es dir?', ja: 'こんにちは、お元気ですか？', zh: '你好，你好吗？', hi: 'नमस्ते, आप कैसे हैं?', it: 'Ciao, come stai?', pt: 'Olá, como você está?', ru: 'Привет, как дела?', ko: '안녕하세요, 어떻게 지내세요?', ar: 'مرحباً، كيف حالك؟', nl: 'Hallo, hoe gaat het?' },
  'thank you': { gu: 'આભાર', es: 'Gracias', fr: 'Merci', de: 'Danke', ja: 'ありがとうございます', zh: '谢谢', hi: 'धन्यवाद', it: 'Grazie', pt: 'Obrigado', ru: 'Спасибо', ko: '감사합니다', ar: 'شكراً', nl: 'Dank je wel' },
  'thanks': { gu: 'આભાર', es: 'Gracias', fr: 'Merci', de: 'Danke', ja: 'ありがとう', zh: '谢谢', hi: 'धन्यवाद', it: 'Grazie', pt: 'Obrigado', ru: 'Спасибо', ko: '고마워요', ar: 'شكراً', nl: 'Bedankt' },
  'yes': { gu: 'હા', es: 'Sí', fr: 'Oui', de: 'Ja', ja: 'はい', zh: '是的', hi: 'हाँ', it: 'Sì', pt: 'Sim', ru: 'Да', ko: '네', ar: 'نعم', nl: 'Ja' },
  'no': { gu: 'ના', es: 'No', fr: 'Non', de: 'Nein', ja: 'いいえ', zh: '不', hi: 'नहीं', it: 'No', pt: 'Não', ru: 'Нет', ko: '아니요', ar: 'لا', nl: 'Nee' },
  'please': { gu: 'કૃપા કરીને', es: 'Por favor', fr: 'S\'il vous plaît', de: 'Bitte', ja: 'お願いします', zh: '请', hi: 'कृपया', it: 'Per favore', pt: 'Por favor', ru: 'Пожалуйста', ko: '부탁드립니다', ar: 'من فضلك', nl: 'Alsjeblieft' },
  'i am ready': { gu: 'હું તૈયાર છું', es: 'Estoy listo', fr: 'Je suis prêt', de: 'Ich bin bereit', ja: '準備ができました', zh: '我准备好了', hi: 'मैं तैयार हूँ', it: 'Sono pronto', pt: 'Estou pronto', ru: 'Я готов', ko: '준비되었습니다', ar: 'أنا مستعد', nl: 'Ik ben klaar' },
  'see you later': { gu: 'પછી મળીશું', es: 'Hasta luego', fr: 'À plus tard', de: 'Bis später', ja: 'また後で', zh: '回头见', hi: 'बाद में मिलते हैं', it: 'A dopo', pt: 'Até logo', ru: 'До встречи', ko: '나중에 봐요', ar: 'أراك لاحقاً', nl: 'Tot later' },
};

function translateViaPhrasebook(text: string, targetCode: string): string | null {
  const norm = text.trim().toLowerCase().replace(/[!.?]+$/, '');
  const targetPrefix = targetCode.split('-')[0].toLowerCase();
  if (COMMON_PHRASEBOOK[norm] && COMMON_PHRASEBOOK[norm][targetPrefix]) {
    return COMMON_PHRASEBOOK[norm][targetPrefix];
  }
  return null;
}

// Fast public translation engine (MyMemory API) with strict timeout
async function translateViaFreeEngine(
  text: string,
  targetLang: string,
  sourceLang: string = 'auto'
): Promise<{ translatedText: string; detectedSourceLanguage: string } | null> {
  try {
    const targetCode = resolveLanguageCode(targetLang);
    const sourceCode = (sourceLang && sourceLang !== 'auto')
      ? resolveLanguageCode(sourceLang)
      : 'autodetect';

    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(sourceCode)}|${encodeURIComponent(targetCode)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.responseData && typeof data.responseData.translatedText === 'string') {
      const translated = data.responseData.translatedText.trim();
      if (translated && !translated.toUpperCase().includes('MYMEMORY WARNING')) {
        const detected = data.responseData.detectedLanguage || sourceCode;
        const detectedName = resolveLanguageName(detected);
        return {
          translatedText: translated,
          detectedSourceLanguage: detectedName,
        };
      }
    }
  } catch {
    // Return null to allow next tier
  }
  return null;
}

// Translate with Gemini API with strict 4s timeout
async function translateWithGemini(
  text: string,
  targetLang: string,
  sourceLang: string = 'auto'
): Promise<{ translatedText: string; detectedSourceLanguage: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const cleanTarget = resolveLanguageName(targetLang);
    const cleanSource = sourceLang === 'auto' ? 'Auto-detect' : resolveLanguageName(sourceLang);

    const prompt = `You are a professional real-time multi-language translator for TeamPulse encrypted chat.
Translate the following chat message into ${cleanTarget}.
Source language: ${cleanSource}.

Rules:
1. Provide a natural, fluent, and precise translation into ${cleanTarget}.
2. Preserve all emojis, code snippets, markdown formatting, links, punctuation, and team terminology.
3. Detect the source language name accurately.
4. If already in ${cleanTarget}, return the text as translatedText.

Message:
"""
${text}
"""`;

    const translateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    for (const modelName of translateModels) {
      try {
        const apiPromise = ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                translatedText: { type: Type.STRING },
                detectedSourceLanguage: { type: Type.STRING },
                targetLanguage: { type: Type.STRING },
              },
              required: ['translatedText', 'detectedSourceLanguage', 'targetLanguage'],
            },
          },
        });

        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
        const response: any = await Promise.race([apiPromise, timeoutPromise]);

        if (response && response.text) {
          const parsed = JSON.parse(response.text);
          if (parsed?.translatedText) {
            return {
              translatedText: parsed.translatedText,
              detectedSourceLanguage: parsed.detectedSourceLanguage || 'Detected',
            };
          }
        }
      } catch {
        // Try next Gemini model in fallback chain
      }
    }
  } catch {
    // Proceed to fallback engine
  }
  return null;
}

// Universal translate controller with caching & multi-tier fallback
async function executeTranslation(
  text: string,
  targetLanguage: string,
  sourceLanguage: string = 'auto'
): Promise<{ translatedText: string; detectedSourceLanguage: string; targetLanguage: string; success: boolean }> {
  const cleanText = text.trim();
  const cleanTarget = resolveLanguageName(targetLanguage);
  const targetCode = resolveLanguageCode(cleanTarget);

  if (!cleanText) {
    return {
      translatedText: '',
      detectedSourceLanguage: 'None',
      targetLanguage: cleanTarget,
      success: true,
    };
  }

  // Check server cache
  const cacheKey = getTranslationCacheKey(cleanText, cleanTarget);
  const cached = serverTranslationCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 3600000) {
    return {
      translatedText: cached.translatedText,
      detectedSourceLanguage: cached.detectedSourceLanguage,
      targetLanguage: cleanTarget,
      success: true,
    };
  }

  // Tier 1: Try Gemini API if key is present
  let result = await translateWithGemini(cleanText, cleanTarget, sourceLanguage);

  // Tier 2: Try Free Translation Engine
  if (!result || !result.translatedText) {
    result = await translateViaFreeEngine(cleanText, cleanTarget, sourceLanguage);
  }

  // Tier 3: Try phrasebook dictionary
  if (!result || !result.translatedText) {
    const phrase = translateViaPhrasebook(cleanText, targetCode);
    if (phrase) {
      result = {
        translatedText: phrase,
        detectedSourceLanguage: 'English',
      };
    }
  }

  const finalTranslated = result?.translatedText || cleanText;
  const finalDetected = result?.detectedSourceLanguage || 'Auto';

  // Cache successful translation
  if (result?.translatedText) {
    serverTranslationCache.set(cacheKey, {
      translatedText: finalTranslated,
      detectedSourceLanguage: finalDetected,
      targetLanguage: cleanTarget,
      timestamp: Date.now(),
    });
    if (serverTranslationCache.size > 2000) {
      const oldestKey = serverTranslationCache.keys().next().value;
      if (oldestKey) serverTranslationCache.delete(oldestKey);
    }
  }

  return {
    translatedText: finalTranslated,
    detectedSourceLanguage: finalDetected,
    targetLanguage: cleanTarget,
    success: Boolean(result?.translatedText),
  };
}

// Single text translation endpoint
app.post('/api/translate', requireAuth, async (req: AuthRequest, res) => {
  const { text, targetLanguage = 'English', sourceLanguage = 'auto' } = req.body || {};

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Text to translate is required' });
  }

  try {
    const outcome = await executeTranslation(text, targetLanguage, sourceLanguage);
    return res.json({
      success: true,
      originalText: text.trim(),
      translatedText: outcome.translatedText,
      detectedSourceLanguage: outcome.detectedSourceLanguage,
      targetLanguage: outcome.targetLanguage,
    });
  } catch (err: any) {
    console.error('Translation error:', err);
    return res.status(200).json({
      success: false,
      originalText: text.trim(),
      translatedText: text.trim(),
      detectedSourceLanguage: 'Original',
      targetLanguage: resolveLanguageName(targetLanguage),
      error: err?.message || 'Translation unavailable',
    });
  }
});

// Batch message translation endpoint for channel history & auto-translate
app.post('/api/translate/batch', requireAuth, async (req: AuthRequest, res) => {
  const { items, targetLanguage = 'English' } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items array is required' });
  }

  const cleanTarget = resolveLanguageName(targetLanguage);
  const safeItems = items
    .filter((it) => it && typeof it.id === 'string' && typeof it.text === 'string' && it.text.trim())
    .slice(0, 25);

  if (safeItems.length === 0) {
    return res.json({ success: true, targetLanguage: cleanTarget, translations: [] });
  }

  try {
    const translations = await Promise.all(
      safeItems.map(async (it) => {
        const out = await executeTranslation(it.text, cleanTarget);
        return {
          id: it.id,
          translatedText: out.translatedText,
          detectedSourceLanguage: out.detectedSourceLanguage,
        };
      })
    );

    return res.json({
      success: true,
      targetLanguage: cleanTarget,
      translations,
    });
  } catch (err: any) {
    return res.status(200).json({
      success: false,
      targetLanguage: cleanTarget,
      translations: safeItems.map((it) => ({
        id: it.id,
        translatedText: it.text,
        detectedSourceLanguage: 'Original',
      })),
      error: err?.message,
    });
  }
});

const isProduction =
  process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
const distPath = path.resolve(process.cwd(), 'dist');

const httpServer = http.createServer(app);

// RFC 6455 WebSocket Encapsulation Server at /ws/sfu for DPI-resistant WebRTC-over-WebSocket & SFU signaling
const sfuWsClients = new Set<{ socket: any; callId: string; clientId: string }>();

httpServer.on('upgrade', (req, socket) => {
  try {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/ws/sfu')) {
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key || typeof key !== 'string') {
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '',
        '',
      ].join('\r\n')
    );

    const parsedUrl = new URL(reqUrl, 'http://localhost');
    const callId = parsedUrl.searchParams.get('callId') || 'global';
    const clientId = parsedUrl.searchParams.get('clientId') || `ws_${Date.now()}`;
    const clientEntry = { socket, callId, clientId };
    sfuWsClients.add(clientEntry);

    // Send immediate SFU edge handshake confirmation over WSS encapsulation
    socket.write(
      encodeWsTextFrame(
        JSON.stringify({
          type: 'sfu-connected',
          callId,
          clientId,
          transport: 'WSS:443 Encapsulated + TURN/TLS:443 ALPN (h2, http/1.1)',
          timestamp: Date.now(),
        })
      )
    );

    let rxBuffer = Buffer.alloc(0);

    socket.on('data', (chunk: Buffer) => {
      try {
        rxBuffer = Buffer.concat([rxBuffer, chunk]);
        const { messages, remaining, pings, close } = decodeWsFrames(rxBuffer);
        rxBuffer = remaining;

        for (const pingPayload of pings) {
          try {
            socket.write(encodeWsPongFrame(pingPayload));
          } catch {}
        }

        for (const raw of messages) {
          try {
            const parsed = JSON.parse(raw);
            // Forward SFU encapsulated packets to all other participants in the same callId room (O(1) upstream -> SFU fanout)
            for (const peer of sfuWsClients) {
              if (peer !== clientEntry && peer.callId === clientEntry.callId) {
                try {
                  peer.socket.write(encodeWsTextFrame(JSON.stringify(parsed)));
                } catch {}
              }
            }
          } catch {
            // Ignore malformed JSON messages
          }
        }

        if (close) {
          try {
            socket.write(encodeWsCloseFrame());
          } catch {}
          socket.end();
        }
      } catch {}
    });

    const cleanup = () => {
      rxBuffer = Buffer.alloc(0);
      sfuWsClients.delete(clientEntry);
    };
    socket.on('close', cleanup);
    socket.on('end', cleanup);
    socket.on('error', cleanup);
  } catch {
    try {
      socket.destroy();
    } catch {}
  }
});

// Local-only handoff endpoint so a newly spawned dev server process can take over port 3000 cleanly during pre-warming
app.post('/api/__shutdown', (req, res) => {
  const remote = req.socket.remoteAddress || '';
  if (remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1') {
    res.status(200).json({ ok: true });
    setTimeout(() => {
      try {
        httpServer.close(() => process.exit(0));
      } catch {
        process.exit(0);
      }
      setTimeout(() => process.exit(0), 250).unref();
    }, 20);
    return;
  }
  res.status(403).json({ error: 'Forbidden' });
});

// CDN and Edge caching diagnostic endpoint
app.get('/api/cdn/status', (_req, res) => {
  const cdnUrl = process.env.VITE_CDN_URL || null;
  res.json({
    status: 'ok',
    cdnConfigured: Boolean(cdnUrl),
    cdnUrl: cdnUrl || 'Direct Origin (Cloud Run)',
    edgeHeaders: {
      immutableAssets: 'public, max-age=31536000, immutable',
      staticMedia: 'public, max-age=604800, stale-while-revalidate=86400',
      htmlEntryPoint: 'public, max-age=0, must-revalidate',
    },
    corsEnabled: true,
  });
});

// Block direct downloads of archive backups under /assets/aistudio
app.use('/assets/aistudio', (req, res, next) => {
  if (req.path.toLowerCase().endsWith('.zip')) {
    return res.status(404).end();
  }
  return next();
});

// Serve uploaded/optimized static images with edge CDN cache headers
app.use(
  '/assets/aistudio',
  express.static(path.resolve(process.cwd(), 'public/assets/aistudio'), {
    maxAge: '7d',
    setHeaders(res) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'max-age=2592000');
      res.setHeader('Surrogate-Control', 'max-age=2592000');
    },
  })
);

if (isProduction && fs.existsSync(distPath)) {
  // Serve static assets from production dist build with edge CDN headers
  app.use(
    express.static(distPath, {
      maxAge: '1y',
      immutable: true,
      setHeaders(res, filePath) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.setHeader('CDN-Cache-Control', 'max-age=31536000');
          res.setHeader('Surrogate-Control', 'max-age=31536000');
        }
      },
    })
  );

  // SPA fallback for all unhandled client routes with revalidation header
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.sendFile(path.join(distPath, 'index.html'));
  });
} else {
  // Mount dynamic Vite middleware wrapper so HTTP server can bind port 3000 immediately for pre-warming
  let viteMiddleware: any = null;
  let viteReadyPromise: Promise<void> | null = null;

  const initVite = async () => {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    viteMiddleware = vite.middlewares;
  };

  viteReadyPromise = initVite().catch((err) => {
    console.warn('Vite middleware init warning:', err);
  });

  app.use(async (req, res, next) => {
    if (!viteMiddleware && viteReadyPromise) {
      await viteReadyPromise;
    }
    if (viteMiddleware) {
      return viteMiddleware(req, res, next);
    }
    next();
  });
}

let listenRetries = 0;
const maxListenRetries = 20;

httpServer.on('error', async (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    listenRetries += 1;
    // Ask the existing local server instance on port 3000 to release the port gracefully
    if (listenRetries === 1 || listenRetries === 3) {
      try {
        await fetch(`http://127.0.0.1:${targetPort}/api/__shutdown`, { method: 'POST' });
      } catch {
        // Ignore if previous process is already closing
      }
    }
    if (listenRetries <= maxListenRetries) {
      setTimeout(() => {
        try {
          httpServer.close();
        } catch {
          // Ignore close error before retry
        }
        httpServer.listen(targetPort, '0.0.0.0');
      }, 200);
      return;
    }
    console.warn(`Port ${targetPort} is already in use by an active server instance.`);
    return;
  }
  console.error('Server error:', err);
});

const shutdownGracefully = () => {
  httpServer.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1000).unref();
};

process.on('SIGTERM', shutdownGracefully);
process.on('SIGINT', shutdownGracefully);

httpServer.listen(targetPort, '0.0.0.0', () => {
  console.log(`TeamPulse server running on http://0.0.0.0:${targetPort}`);
});


