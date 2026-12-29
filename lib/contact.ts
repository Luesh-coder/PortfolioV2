// The contact form's message and its rules, shared by the form (to help the visitor) and app/api/contact (to enforce them).
export type Message = { name: string; email: string; subject: string; message: string };
export type Required = 'name' | 'email' | 'message';
export type Errors = Partial<Record<Required, string>>;

export const REQUIRED: Required[] = ['name', 'email', 'message'];
export const MAX = { name: 100, email: 254, subject: 200, message: 5000 };

export function validate(m: Message): Errors {
  const errs: Errors = {};
  if (!m.name) errs.name = 'Add your name';
  else if (m.name.length > MAX.name) errs.name = 'Use a shorter name';
  if (!m.email) errs.email = 'Add an email I can reply to';
  else if (m.email.length > MAX.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) errs.email = "That email doesn't look right";
  if (!m.message) errs.message = 'Write a message';
  else if (m.message.length > MAX.message) errs.message = `Keep it under ${MAX.message} characters`;
  return errs;
}
export const subjectFor = (m: Message) => m.subject || `Portfolio message from ${m.name}`;
export const composed = (m: Message) => `${m.message}\n\n— ${m.name} (${m.email})`;
