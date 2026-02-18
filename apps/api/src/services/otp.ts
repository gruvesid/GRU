import { randomInt } from 'crypto';
import nodemailer from 'nodemailer';

interface OTPEntry {
  code: string;
  email: string;
  purpose: 'verify-email' | 'reset-password';
  expiresAt: number;
  attempts: number;
}

// In-memory OTP store (keyed by email+purpose)
const otpStore = new Map<string, OTPEntry>();

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

function storeKey(email: string, purpose: string) {
  return `${email.toLowerCase()}:${purpose}`;
}

export function generateOTP(): string {
  return String(randomInt(100000, 999999));
}

export function storeOTP(email: string, purpose: 'verify-email' | 'reset-password', code: string) {
  const key = storeKey(email, purpose);
  otpStore.set(key, {
    code,
    email: email.toLowerCase(),
    purpose,
    expiresAt: Date.now() + OTP_EXPIRY_MS,
    attempts: 0,
  });

  // Cleanup expired entries periodically
  for (const [k, entry] of otpStore.entries()) {
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(k);
    }
  }
}

export function verifyOTP(
  email: string,
  purpose: 'verify-email' | 'reset-password',
  code: string
): { valid: boolean; error?: string } {
  const key = storeKey(email, purpose);
  const entry = otpStore.get(key);

  if (!entry) {
    return { valid: false, error: 'No OTP found. Please request a new one.' };
  }

  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return { valid: false, error: 'OTP has expired. Please request a new one.' };
  }

  entry.attempts++;
  if (entry.attempts > MAX_ATTEMPTS) {
    otpStore.delete(key);
    return { valid: false, error: 'Too many attempts. Please request a new OTP.' };
  }

  if (entry.code !== code) {
    return { valid: false, error: 'Invalid OTP code.' };
  }

  // OTP is valid — remove it (one-time use)
  otpStore.delete(key);
  return { valid: true };
}

// ─── Email Sending ───

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    console.log(`[otp] SMTP configured: ${smtpHost}:${smtpPort}`);
  } else {
    console.log(
      '[otp] No SMTP configured — set SMTP_HOST, SMTP_USER, SMTP_PASS in .env (e.g. Gmail: smtp.gmail.com, port 587, App Password). OTPs and notifications will not be sent.'
    );
    transporter = null;
  }

  return transporter;
}

export async function sendOTPEmail(
  email: string,
  code: string,
  purpose: 'verify-email' | 'reset-password'
): Promise<{ sent: boolean; devCode?: string }> {
  const subject =
    purpose === 'verify-email'
      ? 'Verify your email — SF2D365 Migration'
      : 'Reset your password — SF2D365 Migration';

  const body =
    purpose === 'verify-email'
      ? `Your verification code is: <b>${code}</b><br><br>This code expires in 10 minutes.<br><br>If you didn't create an account, you can ignore this email.`
      : `Your password reset code is: <b>${code}</b><br><br>This code expires in 10 minutes.<br><br>If you didn't request a password reset, you can ignore this email.`;

  const transport = getTransporter();

  if (transport) {
    try {
      await transport.sendMail({
        from: process.env.SMTP_FROM || '"SF2D365 Migration" <noreply@sf2d365.com>',
        to: email,
        subject,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:20px;">
          <h2 style="color:#32373c;">${subject}</h2>
          <p>${body}</p>
          <div style="background:#f5f5f5;padding:16px;border-radius:8px;text-align:center;margin:16px 0;">
            <span style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#32373c;">${code}</span>
          </div>
          <p style="color:#888;font-size:12px;">SF2D365 Migration Assistant by Gruve AI</p>
        </div>`,
      });
      console.log(`[otp] Email sent to ${email} (${purpose})`);
      return { sent: true };
    } catch (err: any) {
      console.error(`[otp] Failed to send email to ${email}:`, err.message);
      // Fall through to dev mode
    }
  }

  // Dev mode — log OTP to console
  console.log(`\n${'='.repeat(50)}`);
  console.log(`  OTP for ${email} (${purpose}): ${code}`);
  console.log(`${'='.repeat(50)}\n`);

  // Return the code in dev mode so the frontend can show it
  return { sent: false, devCode: code };
}

/** Send a generic notification email (e.g. Index to Qdrant completed). Uses same SMTP as OTP. */
export async function sendNotificationEmail(
  to: string,
  subject: string,
  htmlBody: string
): Promise<{ sent: boolean }> {
  const transport = getTransporter();
  if (transport) {
    try {
      await transport.sendMail({
        from: process.env.SMTP_FROM || '"SF2D365 Migration" <noreply@sf2d365.com>',
        to,
        subject,
        html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;">
          <h2 style="color:#32373c;">${subject}</h2>
          <div style="color:#333;">${htmlBody}</div>
          <p style="color:#888;font-size:12px;margin-top:24px;">SF2D365 Migration Assistant by Gruve AI</p>
        </div>`,
      });
      console.log(`[notification] Email sent to ${to}: ${subject}`);
      return { sent: true };
    } catch (err: any) {
      console.error(`[notification] Failed to send to ${to}:`, err.message);
      return { sent: false };
    }
  }
  console.log(`[notification] No SMTP configured — would have sent to ${to}: ${subject}. Set SMTP_* in .env to send.`);
  return { sent: false };
}
