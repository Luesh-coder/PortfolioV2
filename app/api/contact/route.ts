import { Resend } from 'resend';
import { site } from '@/content/site';
import { composed, MAX, subjectFor, validate, type Message } from '@/lib/contact';

// Sends the contact form through Resend. It runs on the server so the API key never reaches the browser.
// Set RESEND_API_KEY in .env.local (see .env.example). `error` in a reply is written for the visitor;
// what Resend said goes to the server log.
const FROM = process.env.CONTACT_FROM || 'Portfolio <onboarding@resend.dev>';

const no = (status: number, error: string) => Response.json({ error }, { status });

// Slows down anyone flooding the inbox. It is kept in memory, so each server instance counts on its own.
const WINDOW = 10 * 60_000, MOST = 5;
const sends = new Map<string, number[]>();
function tooMany(who: string) {
  const now = Date.now();
  for (const [k, times] of sends) if (now - times[times.length - 1] > WINDOW) sends.delete(k);
  const recent = (sends.get(who) ?? []).filter(t => now - t < WINDOW);
  if (recent.length >= MOST) return true;
  sends.set(who, [...recent, now]);
  return false;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (key: string) => (typeof body?.[key] === 'string' ? body[key].trim() : '');
  const line = (key: string) => text(key).replace(/\s+/g, ' '); // these go in the email's headers, so no line breaks
  const m: Message = { name: line('name'), email: text('email'), subject: line('subject').slice(0, MAX.subject), message: text('message') };
  if (!body || body.botcheck || Object.keys(validate(m)).length) return no(400, "That message couldn't be read.");

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error('Contact form: RESEND_API_KEY is not set, so nothing was sent.');
    return no(503, "Messages can't be sent from this page yet.");
  }
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown')) {
    return no(429, "That's a lot of messages at once. Try again in ten minutes.");
  }

  const { error } = await new Resend(key).emails.send({
    from: FROM, to: site.email, replyTo: m.email, subject: subjectFor(m), text: composed(m),
  });
  if (error) {
    console.error(`Contact form: Resend did not take the message (${error.name}): ${error.message}`);
    return no(502, 'The mail service turned the message down.');
  }
  return Response.json({ ok: true });
}
