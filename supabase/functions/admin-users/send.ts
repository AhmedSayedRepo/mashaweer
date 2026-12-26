// Sends through the Gmail account the super admin saved in the settings. Port 465: hosted functions
// cannot reach 25 or 587. Nothing here may stop an account from being made, so it only ever answers.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@10.6.7';
import { directed, type Mail } from './template.ts';

/** `off`: no sender saved. `refused`: Gmail did not take the App Password. */
export type MailResult = 'sent' | 'off' | 'refused' | 'failed';

export async function send(db: SupabaseClient, to: string, mail: Mail): Promise<MailResult> {
  try {
    const { data, error } = await db.rpc('mail_sender');
    // PGRST202: the database has no mail settings yet.
    if (error) {
      console.error('mail_sender', error.code ?? error.message);
      return error.code === 'PGRST202' ? 'off' : 'failed';
    }
    const sender = data?.[0];
    if (!sender) return 'off';
    const gmail = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: sender.sender_email, pass: sender.password },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    try {
      await gmail.sendMail({ from: { name: sender.sender_name, address: sender.sender_email }, to: { name: '', address: to }, ...mail, subject: directed(mail.subject) });
      return 'sent';
    } finally {
      gmail.close();
    }
  } catch (e) {
    // The code only: the message can carry the address.
    const code = (e as { code?: string }).code;
    console.error('mail', code ?? 'unknown');
    return code === 'EAUTH' ? 'refused' : 'failed';
  }
}
