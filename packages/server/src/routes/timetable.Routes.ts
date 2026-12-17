import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";
import { config } from "dotenv";
import pug from "pug";
import jwt from "jsonwebtoken";
import { Router, type Request, type Response } from "express";
import { connectDB } from "../db/connection";
import { TimetableState } from "../models/timetableState.model";

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REPOSITORY_ROOT = path.resolve(SERVER_ROOT, "../..");
const EMAIL_TEMPLATE = path.join(SERVER_ROOT, "src/templates/email.pug");
config({ path: path.join(SERVER_ROOT, ".env"), override: true });
const STATE_FILE = path.join(REPOSITORY_ROOT, "state.json");

const dataSource = fs.readFileSync(path.join(SERVER_ROOT, "src/data.js"), "utf8")
  + ";({SCHOOL,SLOTS,CLASSES})";
const data = vm.runInNewContext(dataSource, { location: { protocol: "", origin: "" } }) as any;

type TimetableState = any;
type AdminToken = { email: string; role: "admin" };

function getAuthConfiguration() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.JWT_SECRET;
  if (!email || !password || !secret) return null;
  return { email, password, secret };
}

function requireAdmin(request: Request, response: Response, next: () => void) {
  const configuration = getAuthConfiguration();
  if (!configuration) return response.status(503).json({ error: "Admin authentication is not configured on the server." });

  const authorization = request.headers.authorization;
  const [scheme, token] = authorization?.split(" ") || [];
  if (scheme !== "Bearer" || !token) return response.status(401).json({ error: "Authentication required." });

  try {
    const user = jwt.verify(token, configuration.secret) as AdminToken;
    if (user.role !== "admin" || user.email !== configuration.email) {
      return response.status(403).json({ error: "Admin access required." });
    }
    response.locals.user = user;
    return next();
  } catch {
    return response.status(401).json({ error: "Session expired. Sign in again." });
  }
}

let state: TimetableState;
let stateStore: "mongodb" | "file" = "file";
try {
  state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
} catch {
  state = createEmptyState();
}

function emptyTimetable(classes: string[]): Record<string, string[][]> {
  const tt: Record<string, string[][]> = {};
  classes.forEach((className: string) => {
    tt[className] = [0, 1, 2, 3, 4].map((day: number) =>
      Array(day < 4 ? 7 : 6).fill("")
    );
  });
  return tt;
}

function createEmptyState(): TimetableState {
  return {
    tt: emptyTimetable(data.CLASSES),
    classes: [...data.CLASSES],
    teachers: [],
    showPhone: true,
    showEmail: true,
    courses: [],
    log: [],
    alerts: { on: false, dg: true, st: true, en: true }
  };
}

function normalizeState(value: TimetableState): TimetableState {
  const defaults = createEmptyState();
  const normalized = { ...defaults, ...value };
  normalized.classes = Array.isArray(value?.classes) ? value.classes : defaults.classes;
  normalized.tt = { ...emptyTimetable(normalized.classes), ...(value?.tt || {}) };
  const demoTeacherPresent = Array.isArray(value?.teachers)
    && value.teachers.some((teacher: any) => teacher.name === "Demo Teacher" && teacher.email === "teacher@zma.local");
  if (demoTeacherPresent) normalized.tt = emptyTimetable(normalized.classes);
  normalized.teachers = (value?.teachers || [])
    .filter((teacher: any) => teacher.name !== "Demo Teacher" || teacher.email !== "teacher@zma.local")
    .map(({ user: _legacyUser, pass: _legacyPassword, ...teacher }: any) => teacher);
  delete normalized.adminEmail;
  delete normalized.adminPass;
  delete normalized.studentEmails;
  delete normalized.sp;
  return normalized;
}

async function loadState(): Promise<void> {
  const databaseConnected = await connectDB();
  if (!databaseConnected) {
    state = normalizeState(state || createEmptyState());
    return;
  }
  stateStore = "mongodb";

  const storedState = await TimetableState.findOne({ key: "primary" }).lean();
  if (storedState?.value) {
    state = normalizeState(storedState.value);
    await TimetableState.updateOne({ key: "primary" }, { $set: { value: state } });
    return;
  }

  state = normalizeState(state || createEmptyState());
  await TimetableState.updateOne(
    { key: "primary" },
    { $setOnInsert: { value: state } },
    { upsert: true }
  );
}

async function persistState(): Promise<void> {
  if (stateStore === "mongodb") {
    await TimetableState.updateOne(
      { key: "primary" },
      { $set: { value: state } },
      { upsert: true }
    );
    return;
  }

  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch (error) {
    console.error("Local state save failed:", error instanceof Error ? error.message : error);
    throw error;
  }
}

async function sendMail(to: string, subject: string, text: string): Promise<string> {
  const key = process.env.BREVO_API_KEY;
  const from = process.env.MAIL_FROM;
  const html = pug.renderFile(EMAIL_TEMPLATE, {
    schoolName: data.SCHOOL.name,
    motto: data.SCHOOL.motto,
    subject,
    message: text
  });
  if (!key || !from) {
    console.log("[DRY RUN, email not set up]", to, "|", subject, "|", text);
    return "dry-run";
  }
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { name: data.SCHOOL.name, email: from },
      to: [{ email: to }],
      subject: `${data.SCHOOL.name}: ${subject}`,
      textContent: text,
      htmlContent: html
    })
  });
  if (!response.ok) throw new Error(`Brevo ${response.status} ${(await response.text()).slice(0, 150)}`);
  return "sent";
}

const minutes = (time: string) => {
  const [hours, mins] = time.split(":");
  return Number(hours) * 60 + Number(mins);
};
const parts = (value: string) => (value || "").split("/").map(item => item.trim()).filter(Boolean);
const normalize = (value: string) => String(value).replace("?", "").trim().toUpperCase();
const teaches = (teacher: any, className: string, subject: string) =>
  teacher.subjects.map(normalize).includes(normalize(subject))
  && (!(teacher.classes || []).length || teacher.classes.map(normalize).includes(normalize(className)));

function lessons(teacher: any, day: number) {
  const result: Array<{ s: string; e: string; c: string; p: string }> = [];
  const slots: Array<[string, string, string?]> = day < 4 ? data.SLOTS.mt : data.SLOTS.fri;
  slots.filter(slot => !slot[2]).forEach((slot, index) => {
    state.classes.forEach((className: string) => {
      parts(((state.tt[className] || [])[day] || [])[index]).forEach(subject => {
        if (teaches(teacher, className, subject)) {
          result.push({ s: slot[0], e: slot[1], c: className, p: subject });
        }
      });
    });
  });
  return result.sort((a, b) => minutes(a.s) - minutes(b.s));
}

let fired = { day: "", keys: [] as string[] };
function once(key: string) {
  const day = new Date().toDateString();
  if (fired.day !== day) fired = { day, keys: [] };
  if (fired.keys.includes(key)) return false;
  fired.keys.push(key);
  return true;
}

async function alertLoop(): Promise<void> {
  if (!state?.alerts?.on) return;
  const now = new Date();
  const day = (now.getDay() + 6) % 7;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  if (day > 4) return;

  for (const teacher of state.teachers) {
    if (!teacher.email) continue;
    const teacherLessons = lessons(teacher, day);
    const notify = async (key: string, subject: string, text: string) => {
      if (!once(teacher.email + key)) return;
      try {
        console.log(now.toTimeString().slice(0, 5), await sendMail(teacher.email, subject, text), teacher.email, subject);
      } catch (error) {
        console.error("Email failed for", teacher.email, error instanceof Error ? error.message : error);
      }
    };

    if (state.alerts.dg && currentMinutes >= 420 && currentMinutes < 480) {
      const text = teacherLessons.length
        ? "Your periods today:\n" + teacherLessons.map(lesson => `${lesson.s}-${lesson.e}  ${lesson.p} (${lesson.c})`).join("\n")
        : "You have no periods today.";
      await notify("dg", "Good morning", `Hello ${teacher.name},\n\n${text}`);
    }

    for (const lesson of teacherLessons) {
      const start = minutes(lesson.s);
      const end = minutes(lesson.e);
      const id = lesson.s + lesson.c + lesson.p;
      if (state.alerts.st && currentMinutes >= start - 5 && currentMinutes < start) {
        await notify(`${id}s`, "Starts in 5 min", `${lesson.p} with ${lesson.c} starts at ${lesson.s}.`);
      }
      if (state.alerts.en && currentMinutes >= end - 5 && currentMinutes < end) {
        await notify(`${id}e`, "Ends in 5 min", `${lesson.p} with ${lesson.c} ends at ${lesson.e}. Please wrap up.`);
      }
    }
  }
}

await loadState();
setInterval(() => alertLoop().catch(error => console.log(error.message)), 30000);

const router = Router();

router.get("/ping", (_request: Request, response: Response) => response.json({ ok: 1 }));

router.get("/openapi.yaml", (_request: Request, response: Response) => {
  const spec = path.join(process.cwd(), "src/swagger/openapi.yaml");
  if (!fs.existsSync(spec)) return response.status(500).json({ error: "API documentation unavailable" });
  response.type("application/yaml").send(fs.readFileSync(spec, "utf8"));
});

router.post("/login", (request: Request, response: Response) => {
  const configuration = getAuthConfiguration();
  if (!configuration) return response.status(503).json({ error: "Admin authentication is not configured on the server." });

  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const password = typeof request.body?.password === "string" ? request.body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
    return response.status(400).json({ error: "Enter a valid email address and a password of at least 6 characters." });
  }
  if (email !== configuration.email || password !== configuration.password) {
    return response.status(401).json({ error: "Email or password is incorrect." });
  }

  const user: AdminToken = { email, role: "admin" };
  const token = jwt.sign(user, configuration.secret, { expiresIn: "12h" });
  return response.json({ token, user });
});

router.get("/me", requireAdmin, (_request: Request, response: Response) => response.json(response.locals.user));

router.get("/state", requireAdmin, (_request: Request, response: Response) => response.json(state));

router.put("/state", requireAdmin, async (request: Request, response: Response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "A timetable state object is required" });
  }
  const previousState = state;
  state = normalizeState(request.body);
  try {
    await persistState();
    return response.json({ ok: 1 });
  } catch (error) {
    state = previousState;
    console.error("Timetable state save failed:", error instanceof Error ? error.message : error);
    return response.status(500).json({ error: "Could not save timetable state" });
  }
});

export default router;
