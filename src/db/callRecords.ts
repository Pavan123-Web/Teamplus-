import { desc, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { callRecords } from './schema.ts';

export interface NewCallRecord {
  callId: string;
  callerId: string;
  callerName: string;
  receiverId: string;
  receiverName: string;
  type: 'voice' | 'video';
  status: 'completed' | 'missed' | 'rejected';
  duration: number; // in seconds
  channelId?: string;
  startedAt?: Date;
  endedAt?: Date;
}

export interface StoredCallRecord {
  id: number;
  callId: string;
  callerId: string;
  callerName: string;
  receiverId: string;
  receiverName: string;
  type: string;
  status: string;
  duration: number;
  channelId: string | null;
  hourOfDay: number;
  dayOfWeek: number;
  startedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
}

const memoryCallRecords: StoredCallRecord[] = [];
let memoryIdCounter = 1;

export async function insertCallRecord(data: NewCallRecord) {
  const started = data.startedAt || new Date();
  const ended = data.endedAt || new Date();
  const hourOfDay = started.getHours();
  const dayOfWeek = started.getDay();
  const safeDuration = Math.max(0, Math.round(data.duration || 0));

  const fallbackRecord: StoredCallRecord = {
    id: memoryIdCounter++,
    callId: data.callId,
    callerId: data.callerId,
    callerName: data.callerName,
    receiverId: data.receiverId,
    receiverName: data.receiverName,
    type: data.type,
    status: data.status,
    duration: safeDuration,
    channelId: data.channelId || null,
    hourOfDay,
    dayOfWeek,
    startedAt: started,
    endedAt: ended,
    createdAt: new Date(),
  };

  try {
    if (!process.env.SQL_HOST || process.env.SQL_HOST === 'localhost') {
      memoryCallRecords.unshift(fallbackRecord);
      return fallbackRecord;
    }

    const inserted = await db
      .insert(callRecords)
      .values({
        callId: data.callId,
        callerId: data.callerId,
        callerName: data.callerName,
        receiverId: data.receiverId,
        receiverName: data.receiverName,
        type: data.type,
        status: data.status,
        duration: safeDuration,
        channelId: data.channelId || null,
        hourOfDay,
        dayOfWeek,
        startedAt: started,
        endedAt: ended,
      })
      .returning();

    return inserted[0];
  } catch {
    memoryCallRecords.unshift(fallbackRecord);
    return fallbackRecord;
  }
}

export async function getCallRecords(limit = 100) {
  try {
    if (!process.env.SQL_HOST || process.env.SQL_HOST === 'localhost') {
      return memoryCallRecords.slice(0, limit);
    }
    return await db
      .select()
      .from(callRecords)
      .orderBy(desc(callRecords.startedAt))
      .limit(limit);
  } catch {
    return memoryCallRecords.slice(0, limit);
  }
}

export interface CallAnalyticsReport {
  summary: {
    totalCalls: number;
    completedCalls: number;
    missedCalls: number;
    rejectedCalls: number;
    totalDurationSeconds: number;
    avgDurationSeconds: number;
    videoCallsCount: number;
    voiceCallsCount: number;
    completionRate: number;
  };
  durationDistribution: {
    bracket: string;
    count: number;
  }[];
  peakActivityByHour: {
    hour: string;
    hourNumber: number;
    callCount: number;
    totalDurationMinutes: number;
  }[];
  activityByDayOfWeek: {
    day: string;
    dayNumber: number;
    callCount: number;
    totalDurationMinutes: number;
  }[];
  dailyTrends: {
    date: string;
    calls: number;
    durationMinutes: number;
    videoCalls: number;
    voiceCalls: number;
  }[];
  topParticipants: {
    name: string;
    callCount: number;
    totalDurationMinutes: number;
  }[];
}

export function computeCallAnalyticsFromRecords(
  allRecords: Array<{
    status: string;
    type: string;
    duration?: number | null;
    hourOfDay: number;
    dayOfWeek: number;
    startedAt?: Date | string | null;
    callerName?: string | null;
    receiverName?: string | null;
  }>
): CallAnalyticsReport {
  const totalCalls = allRecords.length;
  let completedCalls = 0;
  let missedCalls = 0;
  let rejectedCalls = 0;
  let totalDurationSeconds = 0;
  let videoCallsCount = 0;
  let voiceCallsCount = 0;

  // Hourly buckets (00:00 to 23:00)
  const hourlyCounts = Array.from({ length: 24 }, (_, i) => ({
    hour: `${String(i).padStart(2, '0')}:00`,
    hourNumber: i,
    callCount: 0,
    totalDurationMinutes: 0,
  }));

  // Day of week buckets (Sun to Sat)
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayCounts = dayNames.map((name, i) => ({
    day: name,
    dayNumber: i,
    callCount: 0,
    totalDurationMinutes: 0,
  }));

  // Duration brackets
  const durationBrackets: Record<string, number> = {
    '< 1 min': 0,
    '1 - 5 mins': 0,
    '5 - 15 mins': 0,
    '15 - 30 mins': 0,
    '30+ mins': 0,
  };

  // Daily trends map
  const dailyMap = new Map<
    string,
    { date: string; calls: number; durationMinutes: number; videoCalls: number; voiceCalls: number }
  >();

  // Participant map
  const participantMap = new Map<string, { callCount: number; durationSeconds: number }>();

  for (const rec of allRecords) {
    if (rec.status === 'completed') completedCalls++;
    else if (rec.status === 'missed') missedCalls++;
    else if (rec.status === 'rejected') rejectedCalls++;

    if (rec.type === 'video') videoCallsCount++;
    else voiceCallsCount++;

    const dur = rec.duration || 0;
    totalDurationSeconds += dur;
    const durMinutes = Math.round((dur / 60) * 10) / 10;

    // Duration bracket
    if (dur < 60) durationBrackets['< 1 min']++;
    else if (dur < 300) durationBrackets['1 - 5 mins']++;
    else if (dur < 900) durationBrackets['5 - 15 mins']++;
    else if (dur < 1800) durationBrackets['15 - 30 mins']++;
    else durationBrackets['30+ mins']++;

    // Hour & Day
    const h = rec.hourOfDay >= 0 && rec.hourOfDay < 24 ? rec.hourOfDay : 0;
    hourlyCounts[h].callCount++;
    hourlyCounts[h].totalDurationMinutes += durMinutes;

    const d = rec.dayOfWeek >= 0 && rec.dayOfWeek < 7 ? rec.dayOfWeek : 0;
    dayCounts[d].callCount++;
    dayCounts[d].totalDurationMinutes += durMinutes;

    // Daily trend
    const dateKey = rec.startedAt
      ? new Date(rec.startedAt).toISOString().split('T')[0]
      : 'unknown';
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, {
        date: dateKey,
        calls: 0,
        durationMinutes: 0,
        videoCalls: 0,
        voiceCalls: 0,
      });
    }
    const dayData = dailyMap.get(dateKey)!;
    dayData.calls++;
    dayData.durationMinutes += durMinutes;
    if (rec.type === 'video') dayData.videoCalls++;
    else dayData.voiceCalls++;

    // Caller & Receiver participants
    const caller = rec.callerName || 'Unknown';
    const receiver = rec.receiverName || 'Unknown';
    [caller, receiver].forEach((name) => {
      if (!name || name === 'Unknown') return;
      const curr = participantMap.get(name) || { callCount: 0, durationSeconds: 0 };
      curr.callCount++;
      curr.durationSeconds += dur;
      participantMap.set(name, curr);
    });
  }

  const avgDurationSeconds =
    completedCalls > 0 ? Math.round(totalDurationSeconds / completedCalls) : 0;
  const completionRate =
    totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 100) : 100;

  const durationDistribution = Object.entries(durationBrackets).map(([bracket, count]) => ({
    bracket,
    count,
  }));

  // Sort daily trends by date ascending (last 14 days)
  const dailyTrends = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  // Top participants sorted by duration
  const topParticipants = Array.from(participantMap.entries())
    .map(([name, stats]) => ({
      name,
      callCount: stats.callCount,
      totalDurationMinutes: Math.round((stats.durationSeconds / 60) * 10) / 10,
    }))
    .sort((a, b) => b.totalDurationMinutes - a.totalDurationMinutes)
    .slice(0, 8);

  return {
    summary: {
      totalCalls,
      completedCalls,
      missedCalls,
      rejectedCalls,
      totalDurationSeconds,
      avgDurationSeconds,
      videoCallsCount,
      voiceCallsCount,
      completionRate,
    },
    durationDistribution,
    peakActivityByHour: hourlyCounts,
    activityByDayOfWeek: dayCounts,
    dailyTrends,
    topParticipants,
  };
}

export async function getCallAnalytics(): Promise<CallAnalyticsReport> {
  try {
    if (!process.env.SQL_HOST || process.env.SQL_HOST === 'localhost') {
      return computeCallAnalyticsFromRecords(memoryCallRecords);
    }
    const allRecords = await db
      .select()
      .from(callRecords)
      .orderBy(desc(callRecords.startedAt))
      .limit(500);
    return computeCallAnalyticsFromRecords(allRecords);
  } catch {
    return computeCallAnalyticsFromRecords(memoryCallRecords);
  }
}
