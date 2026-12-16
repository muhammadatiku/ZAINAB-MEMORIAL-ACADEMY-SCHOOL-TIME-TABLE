import crypto from "crypto";
import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";
import { config } from "dotenv";
import pug from "pug";
import { Router, type Request, type Response } from "express";
import { connectDB } from "../db/connection";
import { TimetableState } from "../models/timetableState.model";

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REPOSITORY_ROOT = path.resolve(SERVER_ROOT, "../..");
const EMAIL_TEMPLATE = path.join(SERVER_ROOT, "src/templates/email.pug");
config({ path: path.join(SERVER_ROOT, ".env"), override: true });
const STATE_FILE = path.join(REPOSITORY_ROOT, "state.json");

const dataSource = fs.readFileSync(path.join(SERVER_ROOT, "src/data.js"), "utf8")
  + ";({SCHOOL,SLOTS,CLASSES,SEED,TEACHERS_SEED})";
const data = vm.runInNewContext(dataSource, { location: { protocol: "", origin: "" } }) as any;

type TimetableState = any;
type Session = { role: "admin" | "student" | "teacher"; name: string; cls?: string; user?: string };

let state: TimetableState;
let stateStore: "mongodb" | "file" = "file";
try {
  state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
} catch {
  state = createSeedState();
}

function createSeedState(): TimetableState {
  const tt: Record<string, string[][]> = {};
  data.CLASSES.forEach((className: string) => {
    tt[className] = [0, 1, 2, 3, 4].map((day: number) =>
      data.SEED[className]
        ? [...data.SEED[className][day]]
        : Array(day < 4 ? 7 : 6).fill("")
    );
  });
  return {
    tt,
    classes: [...data.CLASSES],
    teachers: JSON.parse(JSON.stringify(data.TEACHERS_SEED)),
    sp: {},
    showPhone: true,
    showEmail: true,
    courses: [],
    log: [],
    alerts: { on: false, dg: true, st: true, en: true }
  };
}

async function loadState(): Promise<void> {
  const databaseConnected = await connectDB();
  if (!databaseConnected) {
    state = state || createSeedState();
    return;
  }
  stateStore = "mongodb";

  const storedState = await TimetableState.findOne({ key: "primary" }).lean();
  if (storedState?.value) {
    state = storedState.value;
    return;
  }

  state = state || createSeedState();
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
  const slots = day < 4 ? data.SLOTS.mt : data.SLOTS.fri;
  slots.filter((slot: any[]) => !slot[2]).forEach((slot: string[], index: number) => {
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
      if (!once(teacher.user + key)) return;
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

const sessions = new Map<string, Session>();
const attempts = new Map<string, number[]>();

function login(username: string, password: string): Session | null {
  const normalizedUser = String(username || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");
  const className = state.classes.find((item: string) => item.toLowerCase() === normalizedUser);

  if (normalizedUser === "admin" && normalizedPassword === (state.adminPass || "ZMAK123")) {
    return { role: "admin", name: "Administrator" };
  }
  if (className && normalizedPassword === (state.sp[className] || `ZMA-${className}`)) {
    return { role: "student", name: className, cls: className };
  }
  const teacher = state.teachers.find((item: any) =>
    item.user.toLowerCase() === normalizedUser && item.pass === normalizedPassword
  );
  return teacher ? { role: "teacher", name: teacher.name, user: teacher.user } : null;
}

function roleFilteredState(role: Session["role"]): TimetableState {
  if (role === "admin") return state;
  return {
    ...state,
    sp: undefined,
    adminPass: undefined,
    log: undefined,
    teachers: state.teachers.map(({ pass, ...teacher }: any) => role === "student"
      ? { ...teacher, phone: state.showPhone ? teacher.phone : "", email: state.showEmail ? teacher.email : "" }
      : teacher)
  };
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
  const ip = String(request.headers["x-forwarded-for"] || request.socket.remoteAddress || "unknown");
  const recent = (attempts.get(ip) || []).filter(timestamp => Date.now() - timestamp < 300000);
  if (recent.length >= 10) {
    return response.status(429).json({ error: "Too many attempts. Wait 5 minutes." });
  }
  const session = login(request.body?.u, request.body?.p);
  if (!session) {
    recent.push(Date.now());
    attempts.set(ip, recent);
    return response.status(401).json({ error: "wrong" });
  }
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, session);
  return response.json({ ...session, token });
});

router.get("/state", (request: Request, response: Response) => {
  const session = sessions.get(String(request.headers["x-token"] || ""));
  if (!session) return response.status(401).json({});
  return response.json(roleFilteredState(session.role));
});

router.put("/state", async (request: Request, response: Response) => {
  const session = sessions.get(String(request.headers["x-token"] || ""));
  if (!session || session.role !== "admin") return response.status(401).json({});
  const previousState = state;
  state = request.body;
  try {
    await persistState();
    return response.json({ ok: 1 });
  } catch (error) {
    state = previousState;
    console.error("Timetable state save failed:", error instanceof Error ? error.message : error);
    return response.status(500).json({ error: "Could not save timetable state" });
  }
});

router.post("/test-email", async (request: Request, response: Response) => {
  const session = sessions.get(String(request.headers["x-token"] || ""));
  if (!session || session.role !== "admin") return response.status(401).json({});
  const recipient = request.body?.to;
  if (typeof recipient !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())) {
    return response.status(400).json({ error: "A valid recipient email address is required" });
  }
  try {
    const result = await sendMail(
      recipient.trim(),
      "Your email setup is working",
      "This is a test message from Zainab Memorial Academy.\n\nEmail alerts are ready to reach you."
    );
    return response.json({ result });
  } catch (error) {
    console.error("Test email delivery failed:", error instanceof Error ? error.message : error);
    return response.status(502).json({ error: "Email delivery failed. Check the server email configuration and logs." });
  }
});

export default router;
