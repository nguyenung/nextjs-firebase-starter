import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  claimDueNotificationJobs,
  markNotificationJobDryRun,
  markNotificationJobFailed,
  markNotificationJobSent,
  scheduleNotificationJobRetry,
  type ClaimedNotificationJob,
} from "@/lib/db/notification-job-repository";
import { NOTIFICATION_CHANNEL, NOTIFICATION_JOB_STATUS, NOTIFICATION_TEMPLATE } from "@/lib/db/types";
import type { ServerEnv } from "@/lib/env/server";
import { createNotificationProviders, getDryRunChannels, processNotificationJobs } from "@/lib/notifications/processor";

vi.mock("@/lib/db/notification-job-repository", () => ({
  claimDueNotificationJobs: vi.fn(),
  markNotificationJobSent: vi.fn(),
  markNotificationJobDryRun: vi.fn(),
  markNotificationJobFailed: vi.fn(),
  scheduleNotificationJobRetry: vi.fn(),
}));

const emailJob: ClaimedNotificationJob = {
  id: "payment_received_DH1",
  channel: NOTIFICATION_CHANNEL.EMAIL,
  template: NOTIFICATION_TEMPLATE.PAYMENT_RECEIVED,
  to: "a@example.com",
  data: { orderCode: "DH1", amount: 199000 },
  status: NOTIFICATION_JOB_STATUS.PROCESSING,
  attemptCount: 1,
  nextAttemptAt: Timestamp.now(),
  lastError: null,
  sentAt: null,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
};

const messageJob: ClaimedNotificationJob = {
  ...emailJob,
  id: "admin_payment_received_DH1",
  channel: NOTIFICATION_CHANNEL.MESSAGE,
  template: NOTIFICATION_TEMPLATE.ADMIN_PAYMENT_RECEIVED,
  to: null,
};

const email = { send: vi.fn() };
const message = { send: vi.fn() };
const live = { email, message };
const dryRun = { email: null, message: null };

function claim(...jobs: ClaimedNotificationJob[]) {
  vi.mocked(claimDueNotificationJobs).mockResolvedValue(jobs);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("processNotificationJobs", () => {
  it("claims a small batch with a lease", async () => {
    claim();

    await expect(processNotificationJobs(live)).resolves.toEqual({
      claimed: 0, sent: 0, dryRun: 0, retried: 0, failed: 0, errors: 0,
    });
    expect(claimDueNotificationJobs).toHaveBeenCalledWith(10, 120_000);
  });

  it("sends each channel through its provider and marks the jobs sent", async () => {
    claim(emailJob, messageJob);
    email.send.mockResolvedValue({ success: true, providerMessageId: "e1" });
    message.send.mockResolvedValue({ success: true, providerMessageId: "m1" });

    await expect(processNotificationJobs(live)).resolves.toMatchObject({ claimed: 2, sent: 2 });

    expect(email.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "a@example.com",
        subject: "Đã nhận thanh toán cho đơn DH1",
        idempotencyKey: "payment_received_DH1",
      }),
    );
    expect(message.send).toHaveBeenCalledWith({ text: expect.stringContaining("Mã đơn: DH1") });
    expect(markNotificationJobSent).toHaveBeenCalledWith("payment_received_DH1");
    expect(markNotificationJobSent).toHaveBeenCalledWith("admin_payment_received_DH1");
  });

  it("renders but does not send in dry-run mode", async () => {
    claim(emailJob, messageJob);

    await expect(processNotificationJobs(dryRun)).resolves.toMatchObject({ dryRun: 2 });
    expect(markNotificationJobDryRun).toHaveBeenCalledTimes(2);
  });

  it("fails a job that cannot be rendered, even in dry-run mode", async () => {
    claim({ ...emailJob, data: { orderCode: "DH1" } });

    await expect(processNotificationJobs(dryRun)).resolves.toMatchObject({ failed: 1 });
    expect(markNotificationJobFailed).toHaveBeenCalledWith("payment_received_DH1", expect.any(String));
  });

  it("fails an email job without a recipient", async () => {
    claim({ ...emailJob, to: null });

    await processNotificationJobs(live);

    expect(email.send).not.toHaveBeenCalled();
    expect(markNotificationJobFailed).toHaveBeenCalledWith("payment_received_DH1", "Email job has no recipient");
  });

  it.each([
    [1, 60_000],
    [2, 5 * 60_000],
    [4, 60 * 60_000],
  ])("retries a retryable failure on attempt %i after %i ms", async (attemptCount, delay) => {
    vi.useFakeTimers({ now: 1_000_000 });
    claim({ ...emailJob, attemptCount });
    email.send.mockResolvedValue({ success: false, error: "rate_limit_exceeded: slow down", retryable: true });

    await expect(processNotificationJobs(live)).resolves.toMatchObject({ retried: 1 });
    expect(scheduleNotificationJobRetry).toHaveBeenCalledWith(
      "payment_received_DH1",
      "rate_limit_exceeded: slow down",
      Timestamp.fromMillis(1_000_000 + delay),
    );
    vi.useRealTimers();
  });

  it("fails a retryable failure on the last attempt", async () => {
    claim({ ...emailJob, attemptCount: 5 });
    email.send.mockResolvedValue({ success: false, error: "internal_server_error: oops", retryable: true });

    await expect(processNotificationJobs(live)).resolves.toMatchObject({ failed: 1 });
    expect(scheduleNotificationJobRetry).not.toHaveBeenCalled();
  });

  it("fails a non-retryable failure at once", async () => {
    claim(messageJob);
    message.send.mockResolvedValue({ success: false, error: "Bad Request: chat not found", retryable: false });

    await processNotificationJobs(live);

    expect(markNotificationJobFailed).toHaveBeenCalledWith("admin_payment_received_DH1", "Bad Request: chat not found");
  });

  it("gives up without sending when earlier runs kept crashing", async () => {
    claim({ ...emailJob, attemptCount: 6 });

    await expect(processNotificationJobs(live)).resolves.toMatchObject({ failed: 1 });
    expect(email.send).not.toHaveBeenCalled();
  });

  it("truncates long errors before storing them", async () => {
    claim(messageJob);
    message.send.mockResolvedValue({ success: false, error: "x".repeat(1000), retryable: false });

    await processNotificationJobs(live);

    expect(vi.mocked(markNotificationJobFailed).mock.calls[0][1]).toHaveLength(501);
  });

  it("keeps going when saving one job's result fails", async () => {
    claim(emailJob, messageJob);
    email.send.mockResolvedValue({ success: true, providerMessageId: "e1" });
    message.send.mockResolvedValue({ success: true, providerMessageId: "m1" });
    vi.mocked(markNotificationJobSent).mockRejectedValueOnce(new Error("unavailable"));

    await expect(processNotificationJobs(live)).resolves.toMatchObject({ claimed: 2, sent: 1, errors: 1 });
  });
});

describe("createNotificationProviders", () => {
  const base = { FIREBASE_PROJECT_ID: "p", EMAIL_DELIVERY_ENABLED: false, TELEGRAM_DELIVERY_ENABLED: false } as ServerEnv;

  it("uses dry-run mode for channels that are not enabled", () => {
    expect(createNotificationProviders({ ...base, RESEND_API_KEY: "re_x", EMAIL_FROM: "a@b.c" })).toEqual({
      email: null,
      message: null,
    });
  });

  it("creates a provider for each enabled channel", () => {
    const providers = createNotificationProviders({
      ...base,
      EMAIL_DELIVERY_ENABLED: true,
      RESEND_API_KEY: "re_x",
      EMAIL_FROM: "a@b.c",
      TELEGRAM_DELIVERY_ENABLED: true,
      TELEGRAM_BOT_TOKEN: "1:a",
      TELEGRAM_CHAT_ID: "-1",
    });

    expect(providers.email).not.toBeNull();
    expect(providers.message).not.toBeNull();
  });
});

describe("getDryRunChannels", () => {
  const base = { FIREBASE_PROJECT_ID: "p", EMAIL_DELIVERY_ENABLED: false, TELEGRAM_DELIVERY_ENABLED: false } as ServerEnv;

  it("puts channels whose delivery is off in dry-run mode", () => {
    expect(getDryRunChannels(base)).toEqual({ email: true, message: true });
  });

  it("sends for real on enabled channels with credentials", () => {
    expect(
      getDryRunChannels({
        ...base,
        EMAIL_DELIVERY_ENABLED: true,
        RESEND_API_KEY: "re_x",
        EMAIL_FROM: "a@b.c",
        TELEGRAM_DELIVERY_ENABLED: true,
        TELEGRAM_BOT_TOKEN: "1:a",
        TELEGRAM_CHAT_ID: "-1",
      }),
    ).toEqual({ email: false, message: false });
  });

  it("treats each channel on its own", () => {
    expect(
      getDryRunChannels({ ...base, TELEGRAM_DELIVERY_ENABLED: true, TELEGRAM_BOT_TOKEN: "1:a", TELEGRAM_CHAT_ID: "-1" }),
    ).toEqual({ email: true, message: false });
  });
});
