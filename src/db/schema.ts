import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: text('id').primaryKey(),
  displayName: text('display_name').notNull(),
  bio: text('bio').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const skills = pgTable(
  'skills',
  {
    id: serial('id').primaryKey(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    subject: text('subject').notNull(),
    level: text('level').notNull(), // 'beginner' | 'intermediate' | 'advanced'
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_skills_subject').on(table.subject),
    index('idx_skills_tutor_id').on(table.tutorId),
  ]
);

export const slots = pgTable(
  'slots',
  {
    id: serial('id').primaryKey(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    start: timestamp('start', { withTimezone: true }).notNull(),
    end: timestamp('end', { withTimezone: true }).notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_slots_tutor_start').on(table.tutorId, table.start)]
);

export const requests = pgTable(
  'requests',
  {
    id: serial('id').primaryKey(),
    learnerId: text('learner_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    slotId: integer('slot_id')
      .notNull()
      .references(() => slots.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'declined' | 'completed'
    topicNote: varchar('topic_note', { length: 200 }),
    prepBrief: text('prep_brief'),
    meetingDetails: varchar('meeting_details', { length: 300 }),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_requests_learner_slot').on(table.learnerId, table.slotId),
    uniqueIndex('uq_requests_slot_active')
      .on(table.slotId)
      .where(sql`status IN ('accepted', 'completed')`),
    index('idx_requests_slot_id').on(table.slotId),
    index('idx_requests_learner_id').on(table.learnerId),
  ]
);

export const feedback = pgTable('feedback', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .notNull()
    .unique()
    .references(() => requests.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const profilesRelations = relations(profiles, ({ many }) => ({
  skills: many(skills),
  slots: many(slots),
  learnerRequests: many(requests),
}));

export const skillsRelations = relations(skills, ({ one }) => ({
  tutor: one(profiles, {
    fields: [skills.tutorId],
    references: [profiles.id],
  }),
}));

export const slotsRelations = relations(slots, ({ one, many }) => ({
  tutor: one(profiles, {
    fields: [slots.tutorId],
    references: [profiles.id],
  }),
  requests: many(requests),
}));

export const requestsRelations = relations(requests, ({ one }) => ({
  learner: one(profiles, {
    fields: [requests.learnerId],
    references: [profiles.id],
  }),
  slot: one(slots, {
    fields: [requests.slotId],
    references: [slots.id],
  }),
  feedback: one(feedback, {
    fields: [requests.id],
    references: [feedback.requestId],
  }),
}));

export const feedbackRelations = relations(feedback, ({ one }) => ({
  request: one(requests, {
    fields: [feedback.requestId],
    references: [requests.id],
  }),
}));
