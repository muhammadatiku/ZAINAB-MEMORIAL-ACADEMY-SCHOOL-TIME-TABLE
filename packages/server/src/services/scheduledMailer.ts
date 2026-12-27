import path from "path";
import { fileURLToPath } from "url";
import pug from "pug";
import { EmailDelivery } from "../models/emailDelivery.model";

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const EMAIL_TEMPLATE = path.join(SERVER_ROOT, "src/templates/email.pug");

type Lesson = { s: string; e: string; c: string; p: string };
type Teacher = {
  name: string;
  email: string;
  subjects?: string[];
  classes?: string[];
};
type TimetableState = {
  alerts?: { on?: boolean; dg?: boolean; st?: boolean; en?: boolean };
  classes: string[];
  teachers: Teacher[];
  tt: Record<string, string[][]>;
};
type TimeSlots = { mt: Array<[string, string, string?]>; fri: Array<[string, string, string?]> };
type School = { name: string; motto: string };

function minutes(time: string): number {
  const [hours, mins] = time.split(":");
  return Number(hours) * 60 + Number(mins);
}

function normalize(value: string): string {
  return String(value).replace("?", "").trim().toUpperCase();
}

function parts(value: string): string[] {
  return (value || "").split("/").map(item => item.trim()).filter(Boolean);
}

function teacherLessons(state: TimetableState, slots: TimeSlots, teacher: Teacher, day: number): Lesson[] {
  const result: Lesson[] = [];
  const daySlots = day < 4 ? slots.mt : slots.fri;
  daySlots.filter(slot => !slot[2]).forEach((slot, index) => {
    state.classes.forEach(className => {
      parts(((state.tt[className] || [])[day] || [])[index] || "").forEach(subject => {
        const teachesSubject = (teacher.subjects || []).map(normalize).includes(normalize(subject));
        const teachesClass = !(teacher.classes || []).length
          || (teacher.classes || []).map(normalize).includes(normalize(className));
        if (teachesSubject && teachesClass) {
          result.push({ s: slot[0], e: slot[1], c: className, p: subject });
        }
      });
    });
  });
  return result.sort((left, right) => minutes(left.s) - minutes(right.s));
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function claimEmail(key: string, now: Date): Promise<boolean> {
  const expiry = new Date(now);
  expiry.setDate(expiry.getDate() + 30);
  try {
    await EmailDelivery.create({ key, status: "pending", expiresAt: expiry });
    return true;
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) {
      throw error;
    }
  }

  const staleBefore = new Date(now.getTime() - 10 * 60 * 1000);
  const claimed = await EmailDelivery.updateOne(
    { key, status: "pending", createdAt: { $lte: staleBefore } },
    { $set: { createdAt: now, expiresAt: expiry } }
  );
  return claimed.modifiedCount === 1;
}

async function sendMail(school: School, to: string, subject: string, text: string): Promise<void> {
  const key = process.env.BREVO_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error("BREVO_API_KEY and MAIL_FROM must be configured.");

  const html = pug.renderFile(EMAIL_TEMPLATE, {
    schoolName: school.name,
    motto: school.motto,
    subject,
    message: text
  });
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { name: school.name, email: from },
      to: [{ email: to }],
      subject: `${school.name}: ${subject}`,
      textContent: text,
      htmlContent: html
    })
  });
  if (!response.ok) {
    throw new Error(`Brevo ${response.status} ${(await response.text()).slice(0, 150)}`);
  }
}

async function notifyOnce(key: string, school: School, teacher: Teacher, subject: string, text: string, now: Date): Promise<boolean> {
  if (!await claimEmail(key, now)) return false;
  try {
    await sendMail(school, teacher.email, subject, text);
    const result = await EmailDelivery.updateOne(
      { key, status: "pending" },
      { $set: { status: "sent" } }
    );
    if (result.modifiedCount !== 1) {
      throw new Error(`Could not mark email delivery ${key} as sent.`);
    }
    console.log(`Email sent: ${key}`);
    return true;
  } catch (error) {
    await EmailDelivery.deleteOne({ key, status: "pending" });
    throw error;
  }
}

export async function sendScheduledAlerts(
  state: TimetableState,
  slots: TimeSlots,
  school: School,
  now = new Date()
): Promise<number> {
  if (!state?.alerts?.on) return 0;
  const day = (now.getDay() + 6) % 7;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  if (day > 4) return 0;

  const date = localDateKey(now);
  let sent = 0;
  const failures: string[] = [];
  for (const teacher of state.teachers) {
    if (!teacher.email) continue;
    const lessons = teacherLessons(state, slots, teacher, day);
    const notify = async (id: string, subject: string, text: string) => {
      const key = `${date}:${teacher.email.toLowerCase()}:${id}`;
      try {
        if (await notifyOnce(key, school, teacher, subject, text, now)) sent += 1;
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        failures.push(`${teacher.email} (${subject}): ${detail}`);
        console.error(`Email failed for ${teacher.email}:`, detail);
      }
    };

    if (state.alerts.dg && currentMinutes >= 420 && currentMinutes < 480) {
      const text = lessons.length
        ? "Your periods today:\n" + lessons.map(lesson => `${lesson.s}-${lesson.e}  ${lesson.p} (${lesson.c})`).join("\n")
        : "You have no periods today.";
      await notify("morning", "Good morning", `Hello ${teacher.name},\n\n${text}`);
    }

    for (const lesson of lessons) {
      const start = minutes(lesson.s);
      const end = minutes(lesson.e);
      const id = `${lesson.s}:${lesson.c}:${lesson.p}`;
      if (state.alerts.st && currentMinutes >= start - 5 && currentMinutes < start) {
        await notify(`${id}:start`, "Starts in 5 min", `${lesson.p} with ${lesson.c} starts at ${lesson.s}.`);
      }
      if (state.alerts.en && currentMinutes >= end - 5 && currentMinutes < end) {
        await notify(`${id}:end`, "Ends in 5 min", `${lesson.p} with ${lesson.c} ends at ${lesson.e}. Please wrap up.`);
      }
    }
  }

  if (failures.length) {
    throw new Error(`Failed to send ${failures.length} scheduled email(s): ${failures.join("; ")}`);
  }
  return sent;
}
