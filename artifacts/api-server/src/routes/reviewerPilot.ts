import { clerkClient } from "@clerk/express";
import { db, clientAccountsTable, deletionRequestsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { assertAccountNotErased } from "../lib/recoveryLedger";
import { createReviewerPilotRouter, type PilotDependencies } from "../lib/reviewerPilot";

export const reviewerPilotDependencies: PilotDependencies = {
  environment: () => process.env,
  identity: async id => {
    const user = await clerkClient.users.getUser(id);
    const [account] = await db.select().from(clientAccountsTable).where(eq(clientAccountsTable.id, id)).limit(1);
    const [deletion] = await db.select().from(deletionRequestsTable).where(eq(deletionRequestsTable.accountId, id)).limit(1);
    await assertAccountNotErased(id);
    const ownerEmail = process.env.APP_OWNER_EMAIL?.trim().toLowerCase();
    return {
      id: user.id,
      verifiedEmail: user.primaryEmailAddress?.verification?.status === "verified",
      passwordEnabled: user.passwordEnabled,
      syntheticOnly: user.privateMetadata.syntheticOnly === true,
      reviewerPilot: user.privateMetadata.reviewerPilot === true,
      role: account?.role ?? "",
      active: Boolean(account && account.subscriptionStatus === "active" && !user.banned && !user.locked &&
        account.email.trim().toLowerCase() !== ownerEmail && !deletion),
    };
  },
  verifyPassword: async (userId, password) => {
    try {
      return (await clerkClient.users.verifyPassword({ userId, password })).verified === true;
    } catch (error) {
      if (error && typeof error === "object" && "status" in error &&
          (error.status === 400 || error.status === 422)) return false;
      throw error;
    }
  },
  ticket: async (userId, expiresInSeconds) =>
    (await clerkClient.signInTokens.createSignInToken({ userId, expiresInSeconds })).token,
};
export default createReviewerPilotRouter(reviewerPilotDependencies);
