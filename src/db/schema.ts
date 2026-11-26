import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// Users table mapped with Firebase Auth UID
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  role: text('role').default('member'), // 'manager' | 'member'
  createdAt: timestamp('created_at').defaultNow(),
});

// Call records table for Team Call Analytics & Dashboard reporting
export const callRecords = pgTable('call_records', {
  id: serial('id').primaryKey(),
  callId: text('call_id').notNull(),
  callerId: text('caller_id').notNull(),
  callerName: text('caller_name').notNull(),
  receiverId: text('receiver_id').notNull(),
  receiverName: text('receiver_name').notNull(),
  type: text('type').notNull(), // 'voice' | 'video'
  status: text('status').notNull(), // 'completed' | 'missed' | 'rejected'
  duration: integer('duration').default(0).notNull(), // duration in seconds
  channelId: text('channel_id'),
  hourOfDay: integer('hour_of_day').notNull(), // 0-23
  dayOfWeek: integer('day_of_week').notNull(), // 0-6 (Sun-Sat)
  startedAt: timestamp('started_at').defaultNow().notNull(),
  endedAt: timestamp('ended_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  initiatedCalls: many(callRecords),
}));
