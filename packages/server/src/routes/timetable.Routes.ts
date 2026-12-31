import fs from "fs";
import { timingSafeEqual } from "crypto";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";
import { config } from "dotenv";
import { Router, type Request, type Response } from "express";
import { connectDB } from "../db/connection";
import { TimetableState } from "../models/timetableState.model";
import {
  initializeAccountStore,
  removeLegacyDemoAccount,
  requireAdmin,
  requireTeacher,
} from "../controllers/auth.Controller";
import { createAuthRoutes } from "./auth.Routes";
import { createUserRoutes } from "./user.Routes";
import { createTimetableController } from "../controllers/timetable.Controller";
import { sendScheduledAlerts } from "../services/scheduledMailer";

const SERVER_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const REPOSITORY_ROOT = path.resolve(SERVER_ROOT, "../..");
config({ path: path.join(SERVER_ROOT, ".env") });
const STATE_FILE = path.join(REPOSITORY_ROOT, "state.json");
const ACCOUNTS_FILE = path.join(REPOSITORY_ROOT, "accounts.json");

const dataSource =
  fs.readFileSync(path.join(SERVER_ROOT, "src/data.js"), "utf8") +
  ";({SCHOOL,SLOTS,CLASSES})";
const data = vm.runInNewContext(dataSource, {
  location: { protocol: "", origin: "" },
}) as any;

type TimetableState = any;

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
      Array(day < 4 ? 7 : 6).fill(""),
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
    alerts: { on: false, dg: true, st: true, en: true },
  };
}

function normalizeState(value: TimetableState): TimetableState {
  const defaults = createEmptyState();
  const normalized = { ...defaults, ...value };
  normalized.classes = Array.isArray(value?.classes)
    ? value.classes
    : defaults.classes;
  normalized.tt =
    value?.tt && typeof value.tt === "object" && !Array.isArray(value.tt)
      ? { ...value.tt }
      : emptyTimetable(normalized.classes);
  const demoTeacherPresent =
    Array.isArray(value?.teachers) &&
    value.teachers.some(
      (teacher: any) =>
        teacher.name === "Demo Teacher" &&
        teacher.email === "teacher@zma.local",
    );
  if (demoTeacherPresent) normalized.tt = emptyTimetable(normalized.classes);
  normalized.teachers = (value?.teachers || [])
    .filter(
      (teacher: any) =>
        !(
          (teacher.name === "Demo Teacher" &&
            teacher.email === "teacher@zma.local") ||
          (teacher.name === "ADMIN ADMIN" &&
            teacher.email === "user@app.com")
        ),
    )
    .map(
      ({ user: _legacyUser, pass: _legacyPassword, ...teacher }: any) =>
        teacher,
    );
  delete normalized.adminEmail;
  delete normalized.adminPass;
  delete normalized.studentEmails;
  delete normalized.sp;
  return normalized;
}

async function loadState(): Promise<void> {
  const databaseConnected = await connectDB();
  initializeAccountStore(databaseConnected, ACCOUNTS_FILE);
  await removeLegacyDemoAccount("user@app.com", "ADMIN ADMIN");
  await removeLegacyDemoAccount("teacher@zma.local", "Demo Teacher");
  if (!databaseConnected) {
    state = normalizeState(state || createEmptyState());
    return;
  }
  stateStore = "mongodb";

  const storedState = await TimetableState.findOne({ key: "primary" }).lean();
  if (storedState?.value) {
    state = normalizeState(storedState.value);
    await TimetableState.updateOne(
      { key: "primary" },
      { $set: { value: state } },
    );
    return;
  }

  state = normalizeState(state || createEmptyState());
  await TimetableState.updateOne(
    { key: "primary" },
    { $setOnInsert: { value: state } },
    { upsert: true },
  );
}

async function persistState(): Promise<void> {
  if (stateStore === "mongodb") {
    await TimetableState.updateOne(
      { key: "primary" },
      { $set: { value: state } },
      { upsert: true },
    );
    return;
  }

  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch (error) {
    console.error(
      "Local state save failed:",
      error instanceof Error ? error.message : error,
    );
    throw error;
  }
}

async function commitState(nextState: TimetableState): Promise<void> {
  const previousState = state;
  state = nextState;
  try {
    await persistState();
  } catch (error) {
    state = previousState;
    throw error;
  }
}

function normalizeCatalogName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().toUpperCase();
  return name && name.length <= 80 ? name : null;
}

function isValidTimetable(value: unknown): value is string[][] {
  return (
    Array.isArray(value) &&
    value.length === 5 &&
    value.every(
      (day, index) =>
        Array.isArray(day) &&
        day.length === (index < 4 ? 7 : 6) &&
        day.every((period) => typeof period === "string"),
    )
  );
}

function replaceCourseInTimetable(
  timetable: Record<string, string[][]>,
  oldName: string,
  newName: string | null,
): Record<string, string[][]> {
  return Object.fromEntries(
    Object.entries(timetable).map(([className, days]) => [
      className,
      days.map((day) =>
        day.map((period) =>
          parts(period)
            .filter(
              (subject) => newName !== null || normalize(subject) !== oldName,
            )
            .map((subject) =>
              normalize(subject) === oldName ? newName : subject,
            )
            .filter((subject): subject is string => subject !== null)
            .join(" / "),
        ),
      ),
    ]),
  );
}

const minutes = (time: string) => {
  const [hours, mins] = time.split(":");
  return Number(hours) * 60 + Number(mins);
};
const parts = (value: string) =>
  (value || "")
    .split("/")
    .map((item) => item.trim())
    .filter(Boolean);
const normalize = (value: string) =>
  String(value).replace("?", "").trim().toUpperCase();
const teaches = (teacher: any, className: string, subject: string) =>
  teacher.subjects.map(normalize).includes(normalize(subject)) &&
  (!(teacher.classes || []).length ||
    teacher.classes.map(normalize).includes(normalize(className)));

function lessons(teacher: any, day: number) {
  const result: Array<{ s: string; e: string; c: string; p: string }> = [];
  const slots: Array<[string, string, string?]> =
    day < 4 ? data.SLOTS.mt : data.SLOTS.fri;
  slots
    .filter((slot) => !slot[2])
    .forEach((slot, index) => {
      state.classes.forEach((className: string) => {
        parts(((state.tt[className] || [])[day] || [])[index]).forEach(
          (subject) => {
            if (teaches(teacher, className, subject)) {
              result.push({ s: slot[0], e: slot[1], c: className, p: subject });
            }
          },
        );
      });
    });
  return result.sort((a, b) => minutes(a.s) - minutes(b.s));
}

await loadState();

const router = Router();

router.use(
  createAuthRoutes({
    ensureTeacherExists: async ({ name, email }) => {
      const alreadyListed = state.teachers.some(
        (teacher: any) => teacher.email?.toLowerCase() === email,
      );
      if (!alreadyListed) {
        await commitState({
          ...state,
          teachers: [
            ...state.teachers,
            { name, email, subjects: [], classes: [], phone: "" },
          ],
        });
      }
    },
  }),
);

router.use(
  "/teachers",
  createUserRoutes({
    getTeachers: () => state.teachers,
    saveTeachers: async (teachers) => commitState({ ...state, teachers }),
  }),
);

router.get("/ping", (_request: Request, response: Response) =>
  response.json({ ok: 1 }),
);

router.get("/openapi.yaml", (_request: Request, response: Response) => {
  const spec = path.join(process.cwd(), "src/swagger/openapi.yaml");
  if (!fs.existsSync(spec))
    return response
      .status(500)
      .json({ error: "API documentation unavailable" });
  response.type("application/yaml").send(fs.readFileSync(spec, "utf8"));
});

router.post("/internal/scheduled-mailer", async (request: Request, response: Response) => {
  const expectedSecret = process.env.MAILER_TRIGGER_SECRET;
  if (!expectedSecret) {
    return response.status(503).json({ error: "Scheduled mailer is not configured on the server." });
  }
  const authorization = request.headers.authorization || "";
  const receivedSecret = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expected = Buffer.from(expectedSecret);
  const received = Buffer.from(receivedSecret);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return response.status(401).json({ error: "Invalid mailer authorization." });
  }

  try {
    const sent = await sendScheduledAlerts(state, data.SLOTS, data.SCHOOL);
    return response.json({ ok: true, sent });
  } catch (error) {
    console.error("Scheduled mailer failed:", error instanceof Error ? error.message : error);
    return response.status(500).json({ error: "Could not send scheduled emails." });
  }
});

const controller = createTimetableController({
  getState: () => state,
  commitState,
  normalizeState,
  emptyTimetable,
  normalizeCatalogName,
  normalizeSubject: normalize,
  isValidTimetable,
  replaceCourseInTimetable,
  lessons,
});

router.get("/state", requireAdmin, controller.getStateSnapshot);
router.get(
  "/teacher/dashboard",
  requireTeacher,
  controller.getTeacherDashboard,
);

router.get("/classes", requireAdmin, controller.getClasses);
router.post("/classes", requireAdmin, controller.createClass);
router.get("/classes/:name", requireAdmin, controller.getClass);
router.put("/classes/:name", requireAdmin, controller.updateClass);
router.delete("/classes/:name", requireAdmin, controller.deleteClass);

router.get("/courses", requireAdmin, controller.getCourses);
router.post("/courses", requireAdmin, controller.createCourse);
router.get("/courses/:name", requireAdmin, controller.getCourse);
router.put("/courses/:name", requireAdmin, controller.updateCourse);
router.delete("/courses/:name", requireAdmin, controller.deleteCourse);

router.get("/timetables", requireAdmin, controller.getTimetables);
router.post("/timetables", requireAdmin, controller.createTimetable);
router.get("/timetables/:className", requireAdmin, controller.getTimetable);
router.put("/timetables/:className", requireAdmin, controller.updateTimetable);
router.delete(
  "/timetables/:className",
  requireAdmin,
  controller.deleteTimetable,
);

router.put("/state", requireAdmin, controller.updateState);

export default router;
