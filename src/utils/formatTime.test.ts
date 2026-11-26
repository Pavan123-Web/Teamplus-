import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCallDuration,
  formatFileSize,
  formatLastSeen,
} from './formatTime';
import { computeCallAnalyticsFromRecords } from '../db/callRecords';

test('formatCallDuration formats seconds, minutes, and hours accurately', () => {
  assert.equal(formatCallDuration(0), '0s');
  assert.equal(formatCallDuration(42), '42s');
  assert.equal(formatCallDuration(120), '2m');
  assert.equal(formatCallDuration(135), '2m 15s');
  assert.equal(formatCallDuration(3600), '1h');
  assert.equal(formatCallDuration(3665), '1h 1m 05s');
});

test('formatFileSize formats bytes, KB, and MB accurately', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(1048576 * 2.5), '2.5 MB');
});

test('formatLastSeen returns Active now for recent timestamps', () => {
  const now = new Date();
  assert.equal(formatLastSeen(now), 'Active now');
  assert.equal(formatLastSeen(null), 'Offline');
});

test('computeCallAnalyticsFromRecords aggregates call metrics and duration brackets', () => {
  const sampleRecords = [
    {
      status: 'completed',
      type: 'video',
      duration: 600,
      hourOfDay: 14,
      dayOfWeek: 2,
      startedAt: '2026-10-29T14:00:00.000Z',
      callerName: 'Alice',
      receiverName: 'Bob',
    },
    {
      status: 'missed',
      type: 'voice',
      duration: 0,
      hourOfDay: 14,
      dayOfWeek: 2,
      startedAt: '2026-10-29T14:30:00.000Z',
      callerName: 'Bob',
      receiverName: 'Alice',
    },
  ];

  const report = computeCallAnalyticsFromRecords(sampleRecords);
  assert.equal(report.summary.totalCalls, 2);
  assert.equal(report.summary.completedCalls, 1);
  assert.equal(report.summary.missedCalls, 1);
  assert.equal(report.summary.videoCallsCount, 1);
  assert.equal(report.summary.voiceCallsCount, 1);
  assert.equal(report.summary.totalDurationSeconds, 600);
  assert.equal(report.summary.avgDurationSeconds, 600);
  assert.equal(report.summary.completionRate, 50);
  assert.equal(report.peakActivityByHour[14].callCount, 2);
});

import {
  buildSizedUrlForProvider,
  buildResponsiveImageAttrs,
} from './imageOptimizer';

test('buildSizedUrlForProvider scales Google, DiceBear, and Unsplash URLs for mobile viewports', () => {
  assert.equal(
    buildSizedUrlForProvider('https://lh3.googleusercontent.com/a/ACg8oc=s96-c', 64),
    'https://lh3.googleusercontent.com/a/ACg8oc=s64-c'
  );
  assert.equal(
    buildSizedUrlForProvider('https://api.dicebear.com/7.x/avataaars/svg?seed=Alex', 48),
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Alex&size=48'
  );
});

test('buildResponsiveImageAttrs generates mobile-first srcSet and sizes attributes', () => {
  const googleAvatarAttrs = buildResponsiveImageAttrs(
    'https://lh3.googleusercontent.com/a/user=s96-c',
    'avatar-sm'
  );
  assert.ok(googleAvatarAttrs.srcSet?.includes('48w'));
  assert.ok(googleAvatarAttrs.srcSet?.includes('72w'));
  assert.ok(googleAvatarAttrs.srcSet?.includes('128w'));
  assert.equal(
    googleAvatarAttrs.sizes,
    '(max-width: 767px) 32px, (max-width: 1024px) 36px, 36px'
  );

  const dataUrlAttrs = buildResponsiveImageAttrs(
    'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    'chat-attachment'
  );
  assert.ok(dataUrlAttrs.srcSet?.includes('640w'));
  assert.equal(
    dataUrlAttrs.sizes,
    '(max-width: 767px) 82vw, (max-width: 1024px) 52vw, 384px'
  );
});

