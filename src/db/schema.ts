import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('viewer'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const fiveSAreas = pgTable('five_s_areas', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  department: text('department').notNull().default(''),
  ownerName: text('owner_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const fiveSChecklistItems = pgTable('five_s_checklist_items', {
  id: text('id').primaryKey(),
  areaId: text('area_id')
    .references(() => fiveSAreas.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  frequency: text('frequency').notNull(),
  assignee: text('assignee').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const fiveSFeedbacks = pgTable('five_s_feedbacks', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  lab: text('lab').notNull(),
  areaId: text('area_id').notNull(),
  areaCode: text('area_code').notNull(),
  areaName: text('area_name').notNull(),
  floor: text('floor').notNull(),
  locationDetail: text('location_detail').notNull().default(''),
  reportedAt: text('reported_at').notNull(),
  description: text('description').notNull(),
  severity: text('severity').notNull(),
  status: text('status').notNull().default('open'),
  resolutionNote: text('resolution_note').notNull().default(''),
  notifyEmail: text('notify_email').notNull().default(''),
  reporterName: text('reporter_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const fiveSProposals = pgTable('five_s_proposals', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  priority: text('priority').notNull().default('normal'),
  status: text('status').notNull().default('submitted'),
  areaId: text('area_id').notNull(),
  areaCode: text('area_code').notNull(),
  areaName: text('area_name').notNull(),
  proposedAreaChange: text('proposed_area_change').notNull().default(''),
  processImprovement: text('process_improvement').notNull().default(''),
  proposedSolution: text('proposed_solution').notNull().default(''),
  expectedBenefit: text('expected_benefit').notNull().default(''),
  reviewNote: text('review_note').notNull().default(''),
  recipientEmail: text('recipient_email').notNull(),
  proposerName: text('proposer_name').notNull(),
  submittedAt: text('submitted_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  feedbacks: many(fiveSFeedbacks),
  proposals: many(fiveSProposals),
}));

export const fiveSAreasRelations = relations(fiveSAreas, ({ many }) => ({
  checklistItems: many(fiveSChecklistItems),
}));

export const fiveSChecklistItemsRelations = relations(fiveSChecklistItems, ({ one }) => ({
  area: one(fiveSAreas, {
    fields: [fiveSChecklistItems.areaId],
    references: [fiveSAreas.id],
  }),
}));

export const fiveSFeedbacksRelations = relations(fiveSFeedbacks, ({ one }) => ({
  author: one(users, {
    fields: [fiveSFeedbacks.userId],
    references: [users.id],
  }),
}));

export const fiveSProposalsRelations = relations(fiveSProposals, ({ one }) => ({
  author: one(users, {
    fields: [fiveSProposals.userId],
    references: [users.id],
  }),
}));
