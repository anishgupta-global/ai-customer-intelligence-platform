import nodemailer from "nodemailer";
import { env, logger } from "@acip/shared";

/** Best-effort Slack notification via incoming webhook; no-op when unconfigured. */
export async function sendSlack(text: string): Promise<boolean> {
  if (!env.SLACK_WEBHOOK_URL) return false;
  try {
    const res = await fetch(env.SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    return res.ok;
  } catch (err) {
    logger.warn({ err: String(err) }, "slack notification failed");
    return false;
  }
}

/** Best-effort email via SMTP_URL (any nodemailer-compatible URL); no-op when unconfigured. */
export async function sendEmail(subject: string, markdown: string): Promise<boolean> {
  if (!env.SMTP_URL || !env.DIGEST_TO_EMAIL) return false;
  try {
    const transport = nodemailer.createTransport(env.SMTP_URL);
    await transport.sendMail({
      from: env.DIGEST_FROM_EMAIL,
      to: env.DIGEST_TO_EMAIL,
      subject,
      text: markdown,
    });
    return true;
  } catch (err) {
    logger.warn({ err: String(err) }, "email notification failed");
    return false;
  }
}
