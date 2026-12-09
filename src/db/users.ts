import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { fiveSFeedbacks, fiveSProposals, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const now = new Date();
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
          updatedAt: now,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getFeedbacksForFirebaseUid(uid: string) {
  try {
    return await db
      .select({
        id: fiveSFeedbacks.id,
        title: fiveSFeedbacks.title,
        lab: fiveSFeedbacks.lab,
        areaId: fiveSFeedbacks.areaId,
        areaCode: fiveSFeedbacks.areaCode,
        areaName: fiveSFeedbacks.areaName,
        floor: fiveSFeedbacks.floor,
        locationDetail: fiveSFeedbacks.locationDetail,
        reportedAt: fiveSFeedbacks.reportedAt,
        description: fiveSFeedbacks.description,
        severity: fiveSFeedbacks.severity,
        status: fiveSFeedbacks.status,
        resolutionNote: fiveSFeedbacks.resolutionNote,
        notifyEmail: fiveSFeedbacks.notifyEmail,
        reporterName: fiveSFeedbacks.reporterName,
        createdAt: fiveSFeedbacks.createdAt,
        updatedAt: fiveSFeedbacks.updatedAt,
      })
      .from(fiveSFeedbacks)
      .innerJoin(users, eq(fiveSFeedbacks.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(fiveSFeedbacks.createdAt));
  } catch (error) {
    console.error('Database feedback query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertFeedbackRecord(
  userId: number,
  input: {
    id: string;
    title: string;
    lab: string;
    areaId: string;
    areaCode: string;
    areaName: string;
    floor: string;
    locationDetail: string;
    reportedAt: string;
    description: string;
    severity: string;
    status: string;
    resolutionNote: string;
    notifyEmail: string;
    reporterName: string;
  },
) {
  try {
    const now = new Date();
    const result = await db
      .insert(fiveSFeedbacks)
      .values({
        ...input,
        userId,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: fiveSFeedbacks.id,
        set: {
          title: input.title,
          lab: input.lab,
          areaId: input.areaId,
          areaCode: input.areaCode,
          areaName: input.areaName,
          floor: input.floor,
          locationDetail: input.locationDetail,
          reportedAt: input.reportedAt,
          description: input.description,
          severity: input.severity,
          status: input.status,
          resolutionNote: input.resolutionNote,
          notifyEmail: input.notifyEmail,
          updatedAt: now,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database feedback upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getProposalsForFirebaseUid(uid: string) {
  try {
    return await db
      .select({
        id: fiveSProposals.id,
        title: fiveSProposals.title,
        category: fiveSProposals.category,
        priority: fiveSProposals.priority,
        status: fiveSProposals.status,
        areaId: fiveSProposals.areaId,
        areaCode: fiveSProposals.areaCode,
        areaName: fiveSProposals.areaName,
        proposedAreaChange: fiveSProposals.proposedAreaChange,
        processImprovement: fiveSProposals.processImprovement,
        proposedSolution: fiveSProposals.proposedSolution,
        expectedBenefit: fiveSProposals.expectedBenefit,
        reviewNote: fiveSProposals.reviewNote,
        recipientEmail: fiveSProposals.recipientEmail,
        proposerName: fiveSProposals.proposerName,
        submittedAt: fiveSProposals.submittedAt,
        createdAt: fiveSProposals.createdAt,
        updatedAt: fiveSProposals.updatedAt,
      })
      .from(fiveSProposals)
      .innerJoin(users, eq(fiveSProposals.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(fiveSProposals.createdAt));
  } catch (error) {
    console.error('Database proposal query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertProposalRecord(
  userId: number,
  input: {
    id: string;
    title: string;
    category: string;
    priority: string;
    status: string;
    areaId: string;
    areaCode: string;
    areaName: string;
    proposedAreaChange: string;
    processImprovement: string;
    proposedSolution: string;
    expectedBenefit: string;
    reviewNote: string;
    recipientEmail: string;
    proposerName: string;
    submittedAt: string;
  },
) {
  try {
    const now = new Date();
    const result = await db
      .insert(fiveSProposals)
      .values({
        ...input,
        userId,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: fiveSProposals.id,
        set: {
          title: input.title,
          category: input.category,
          priority: input.priority,
          status: input.status,
          areaId: input.areaId,
          areaCode: input.areaCode,
          areaName: input.areaName,
          proposedAreaChange: input.proposedAreaChange,
          processImprovement: input.processImprovement,
          proposedSolution: input.proposedSolution,
          expectedBenefit: input.expectedBenefit,
          reviewNote: input.reviewNote,
          recipientEmail: input.recipientEmail,
          submittedAt: input.submittedAt,
          updatedAt: now,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database proposal upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
