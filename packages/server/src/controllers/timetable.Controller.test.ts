import { describe, expect, it } from "bun:test";
import type { Request, Response } from "express";
import { createTimetableController } from "./timetable.Controller";

type TestState = {
  classes: string[];
  courses: string[];
  teachers: Array<{ name: string; email: string; subjects: string[]; classes: string[]; phone: string }>;
  tt: Record<string, string[][]>;
  showPhone: boolean;
  showEmail: boolean;
  alerts: { on: boolean; dg: boolean; st: boolean; en: boolean };
  log: string[];
};

function emptyTimetable(): string[][] {
  return [0, 1, 2, 3, 4].map((day) => Array(day < 4 ? 7 : 6).fill(""));
}

function createHarness() {
  let state: TestState = {
    classes: ["JS1A"],
    courses: ["MATHS"],
    teachers: [{ name: "Amina Musa", email: "amina@example.com", subjects: ["MATHS"], classes: ["JS1A"], phone: "" }],
    tt: { JS1A: emptyTimetable() },
    showPhone: true,
    showEmail: true,
    alerts: { on: false, dg: true, st: true, en: true },
    log: [],
  };
  const controller = createTimetableController({
    getState: () => state,
    commitState: async (next) => {
      state = next;
    },
    normalizeState: (value) => value,
    emptyTimetable: (classes) => Object.fromEntries(classes.map((name) => [name, emptyTimetable()])),
    normalizeCatalogName: (value) => typeof value === "string" && value.trim()
      ? value.trim().toUpperCase()
      : null,
    normalizeSubject: (value) => value.trim().toUpperCase(),
    isValidTimetable: (value): value is string[][] => Array.isArray(value)
      && value.length === 5
      && value.every((day: unknown, index) => Array.isArray(day) && day.length === (index < 4 ? 7 : 6)),
    replaceCourseInTimetable: (timetables, oldName, newName) => Object.fromEntries(
      Object.entries(timetables).map(([className, days]) => [
        className,
        days.map((day) => day.map((period) => period
          .split("/")
          .map((subject) => subject.trim())
          .filter((subject) => newName !== null || subject.toUpperCase() !== oldName)
          .map((subject) => subject.toUpperCase() === oldName ? newName : subject)
          .filter((subject) => subject !== null)
          .join(" / "))),
      ]),
    ),
    lessons: () => [],
  });

  function invoke(
    handler: (request: Request, response: Response) => unknown,
    { body, params = {} }: { body?: unknown; params?: Record<string, string> } = {},
  ) {
    const result: { statusCode: number; body?: unknown; ended: boolean } = {
      statusCode: 200,
      ended: false,
    };
    const response = {
      status(code: number) {
        result.statusCode = code;
        return this;
      },
      json(value: unknown) {
        result.body = value;
        return this;
      },
      end() {
        result.ended = true;
        return this;
      },
    } as unknown as Response;
    const request = { body, params } as unknown as Request;
    return Promise.resolve(handler(request, response)).then(() => result);
  }

  return { controller, invoke, getState: () => state };
}

describe("admin timetable operations", () => {
  it("creates, renames, and deletes a course and updates dependent data", async () => {
    const { controller, invoke, getState } = createHarness();
    const created = await invoke(controller.createCourse, { body: { name: "SCIENCE" } });
    expect(created.statusCode).toBe(201);

    const js1a = getState().tt.JS1A;
    const monday = js1a?.[0];
    if (!monday) throw new Error("Expected Monday timetable.");
    monday.splice(0, 1, "SCIENCE");
    const renamed = await invoke(controller.updateCourse, {
      params: { name: "SCIENCE" },
      body: { name: "BIOLOGY" },
    });
    expect(renamed.statusCode).toBe(200);
    expect(getState().tt.JS1A?.[0]?.[0]).toBe("BIOLOGY");

    const deleted = await invoke(controller.deleteCourse, { params: { name: "BIOLOGY" } });
    expect(deleted.statusCode).toBe(204);
    expect(getState().courses).not.toContain("BIOLOGY");
    expect(getState().tt.JS1A?.[0]?.[0]).toBe("");
  });

  it("creates, renames, and deletes a class while maintaining timetable and assignments", async () => {
    const { controller, invoke, getState } = createHarness();
    const created = await invoke(controller.createClass, { body: { name: "ss2" } });
    expect(created.statusCode).toBe(201);

    const renamed = await invoke(controller.updateClass, {
      params: { name: "SS2" },
      body: { name: "SS3" },
    });
    expect(renamed.statusCode).toBe(200);
    expect(getState().classes).toContain("SS3");
    expect(getState().tt.SS3).toHaveLength(5);

    const teacher = getState().teachers[0];
    if (!teacher) throw new Error("Expected test teacher.");
    teacher.classes.push("SS3");
    const deleted = await invoke(controller.deleteClass, { params: { name: "SS3" } });
    expect(deleted.statusCode).toBe(204);
    expect(getState().tt).not.toHaveProperty("SS3");
    expect(getState().teachers[0]?.classes).not.toContain("SS3");
  });

  it("saves timetable and alert/privacy settings through the backend state", async () => {
    const { controller, invoke, getState } = createHarness();
    const timetable = emptyTimetable();
    const monday = timetable[0];
    if (!monday) throw new Error("Expected Monday timetable.");
    monday[0] = "MATHS";
    const timetableResponse = await invoke(controller.updateTimetable, {
      params: { className: "JS1A" },
      body: { timetable },
    });
    expect(timetableResponse.statusCode).toBe(200);
    expect(getState().tt.JS1A?.[0]?.[0]).toBe("MATHS");

    await invoke(controller.updateState, {
      body: {
        ...getState(),
        showPhone: false,
        alerts: { on: true, dg: false, st: true, en: false },
        log: ["Updated settings"],
      },
    });
    expect(getState().showPhone).toBe(false);
    expect(getState().alerts.on).toBe(true);
    expect(getState().log).toEqual(["Updated settings"]);
  });
});
