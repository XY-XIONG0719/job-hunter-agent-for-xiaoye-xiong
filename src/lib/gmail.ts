import nodemailer from 'nodemailer';

export interface GmailSendRequest {
  to: string;
  subject: string;
  body: string;
  candidateName: string;
  candidateEmail: string;
  confirmed: boolean;
}

export interface GmailSendResult {
  sent: boolean;
  messageId?: string;
  from: string;
  to: string;
  error?: string;
}

export function isGmailConfigured(): boolean {
  return process.env.NODE_ENV === 'development' && !process.env.VERCEL &&
    process.env.ENABLE_GMAIL_SEND === 'true' &&
    Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());
}

export async function sendApplicationViaGmail(
  req: GmailSendRequest
): Promise<GmailSendResult> {
  if (!req.confirmed) {
    throw new Error(
      'Explicit user confirmation is required before sending any job application via Gmail.'
    );
  }

  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;

  if (!isGmailConfigured() || !gmailUser || !gmailPass) {
    throw new Error(
      'Gmail credentials are not configured. Please add GMAIL_USER and GMAIL_APP_PASSWORD to your .env file (or Vercel Environment Variables) using a Google App Password.'
    );
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });

  const info = await transporter.sendMail({
    from: `"${req.candidateName}" <${gmailUser}>`,
    to: req.to,
    replyTo: req.candidateEmail || gmailUser,
    subject: req.subject,
    text: req.body,
  });

  return {
    sent: true,
    messageId: info.messageId,
    from: gmailUser,
    to: req.to,
  };
}
