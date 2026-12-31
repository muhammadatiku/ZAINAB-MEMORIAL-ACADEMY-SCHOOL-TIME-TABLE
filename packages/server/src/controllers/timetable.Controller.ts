import type { Request, Response } from "express";
import type { AuthUser } from "./auth.Controller";

type TimetableState = any;

type TimetableControllerDependencies = {
  getState: () => TimetableState;
  commitState: (nextState: TimetableState) => Promise<void>;
  normalizeState: (value: TimetableState) => TimetableState;
  emptyTimetable: (classes: string[]) => Record<string, string[][]>;
  normalizeCatalogName: (value: unknown) => string | null;
  normalizeSubject: (value: string) => string;
  isValidTimetable: (value: unknown) => value is string[][];
  replaceCourseInTimetable: (
    timetable: Record<string, string[][]>,
    oldName: string,
    newName: string | null
  ) => Record<string, string[][]>;
  lessons: (teacher: any, day: number) => Array<{ s: string; e: string; c: string; p: string }>;
};

function getRouteParam(request: Request, name: string): string {
  const value = request.params[name];
  return typeof value === "string" ? value : "";
}

export function createTimetableController({
  getState,
  commitState,
  normalizeState,
  emptyTimetable,
  normalizeCatalogName,
  normalizeSubject,
  isValidTimetable,
  replaceCourseInTimetable,
  lessons
}: TimetableControllerDependencies) {
  function getStateSnapshot(_request: Request, response: Response) {
    return response.json(getState());
  }

  function getTeacherDashboard(_request: Request, response: Response) {
    const state = getState();
    const user = response.locals.user as AuthUser;
    const teacher = state.teachers.find((entry: any) => entry.email?.toLowerCase() === user.email);
    if (!teacher) return response.json({ assigned: false, teacher: { name: user.name }, lessons: [] });

    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const teacherLessons = days.flatMap((day, index) =>
      lessons(teacher, index).map(lesson => ({ ...lesson, day }))
    );
    return response.json({
      assigned: teacher.subjects.length > 0,
      teacher: { name: teacher.name, subjects: teacher.subjects, classes: teacher.classes || [] },
      lessons: teacherLessons
    });
  }

  function getClasses(_request: Request, response: Response) {
    return response.json(getState().classes);
  }

  async function createClass(request: Request, response: Response) {
    const state = getState();
    const name = normalizeCatalogName(request.body?.name);
    if (!name) return response.status(400).json({ error: "Provide a class name of at most 80 characters." });
    if (state.classes.some((item: string) => item.toUpperCase() === name)) {
      return response.status(409).json({ error: "This class already exists." });
    }
    try {
      const tt = { ...state.tt, ...emptyTimetable([name]) };
      await commitState({ ...state, classes: [...state.classes, name], tt });
      return response.status(201).json({ name });
    } catch (error) {
      console.error("Class creation failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not create class." });
    }
  }

  function getClass(request: Request, response: Response) {
    const name = normalizeCatalogName(getRouteParam(request, "name"));
    const current = getState().classes.find((item: string) => item.toUpperCase() === name);
    if (!current) return response.status(404).json({ error: "Class not found." });
    return response.json({ name: current });
  }

  async function updateClass(request: Request, response: Response) {
    const state = getState();
    const oldName = normalizeCatalogName(getRouteParam(request, "name"));
    const newName = normalizeCatalogName(request.body?.name);
    const current = state.classes.find((item: string) => item.toUpperCase() === oldName);
    if (!current) return response.status(404).json({ error: "Class not found." });
    if (!newName) return response.status(400).json({ error: "Provide a class name of at most 80 characters." });
    if (newName !== oldName && state.classes.some((item: string) => item.toUpperCase() === newName)) {
      return response.status(409).json({ error: "This class already exists." });
    }
    try {
      const classes = state.classes.map((item: string) => item === current ? newName : item);
      const tt = { ...state.tt };
      if (current !== newName) {
        if (Object.hasOwn(tt, current)) tt[newName] = tt[current];
        delete tt[current];
      }
      const teachers = state.teachers.map((teacher: any) => ({
        ...teacher,
        classes: (teacher.classes || []).map((className: string) =>
          className.toUpperCase() === oldName ? newName : className
        )
      }));
      await commitState({ ...state, classes, tt, teachers });
      return response.json({ name: newName });
    } catch (error) {
      console.error("Class update failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not update class." });
    }
  }

  async function deleteClass(request: Request, response: Response) {
    const state = getState();
    const name = normalizeCatalogName(getRouteParam(request, "name"));
    const current = state.classes.find((item: string) => item.toUpperCase() === name);
    if (!current) return response.status(404).json({ error: "Class not found." });
    try {
      const tt = { ...state.tt };
      delete tt[current];
      const teachers = state.teachers.map((teacher: any) => ({
        ...teacher,
        classes: (teacher.classes || []).filter(
          (className: string) => className.toUpperCase() !== name,
        ),
      }));
      await commitState({
        ...state,
        classes: state.classes.filter((item: string) => item !== current),
        teachers,
        tt,
      });
      return response.status(204).end();
    } catch (error) {
      console.error("Class deletion failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not delete class." });
    }
  }

  function getCourses(_request: Request, response: Response) {
    return response.json(getState().courses);
  }

  async function createCourse(request: Request, response: Response) {
    const state = getState();
    const name = normalizeCatalogName(request.body?.name);
    if (!name) return response.status(400).json({ error: "Provide a course name of at most 80 characters." });
    if (state.courses.some((item: string) => item.toUpperCase() === name)) {
      return response.status(409).json({ error: "This course already exists." });
    }
    try {
      await commitState({ ...state, courses: [...state.courses, name] });
      return response.status(201).json({ name });
    } catch (error) {
      console.error("Course creation failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not create course." });
    }
  }

  function getCourse(request: Request, response: Response) {
    const name = normalizeCatalogName(getRouteParam(request, "name"));
    const course = getState().courses.find((item: string) => item.toUpperCase() === name);
    if (!course) return response.status(404).json({ error: "Course not found." });
    return response.json({ name: course });
  }

  async function updateCourse(request: Request, response: Response) {
    const state = getState();
    const oldName = normalizeCatalogName(getRouteParam(request, "name"));
    const newName = normalizeCatalogName(request.body?.name);
    if (!oldName) return response.status(404).json({ error: "Course not found." });
    const current = state.courses.find((item: string) => item.toUpperCase() === oldName);
    if (!current) return response.status(404).json({ error: "Course not found." });
    if (!newName) return response.status(400).json({ error: "Provide a course name of at most 80 characters." });
    if (newName !== oldName && state.courses.some((item: string) => item.toUpperCase() === newName)) {
      return response.status(409).json({ error: "This course already exists." });
    }
    try {
      const courses = state.courses.map((item: string) => item === current ? newName : item);
      const teachers = state.teachers.map((teacher: any) => ({
        ...teacher,
        subjects: (teacher.subjects || []).map((subject: string) =>
          normalizeSubject(subject) === oldName ? newName : subject
        )
      }));
      const tt = replaceCourseInTimetable(state.tt, oldName, newName);
      await commitState({ ...state, courses, teachers, tt });
      return response.json({ name: newName });
    } catch (error) {
      console.error("Course update failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not update course." });
    }
  }

  async function deleteCourse(request: Request, response: Response) {
    const state = getState();
    const name = normalizeCatalogName(getRouteParam(request, "name"));
    if (!name) return response.status(404).json({ error: "Course not found." });
    const course = state.courses.find((item: string) => item.toUpperCase() === name);
    if (!course) return response.status(404).json({ error: "Course not found." });
    try {
      const courses = state.courses.filter((item: string) => item !== course);
      const teachers = state.teachers.map((teacher: any) => ({
        ...teacher,
        subjects: (teacher.subjects || []).filter((subject: string) => normalizeSubject(subject) !== name)
      }));
      const tt = replaceCourseInTimetable(state.tt, name, null);
      await commitState({ ...state, courses, teachers, tt });
      return response.status(204).end();
    } catch (error) {
      console.error("Course deletion failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not delete course." });
    }
  }

  function getTimetables(_request: Request, response: Response) {
    return response.json(getState().tt);
  }

  async function createTimetable(request: Request, response: Response) {
    const state = getState();
    const className = normalizeCatalogName(request.body?.className);
    if (!className || !state.classes.some((name: string) => name.toUpperCase() === className)) {
      return response.status(400).json({ error: "Provide the name of an existing class." });
    }
    if (Object.hasOwn(state.tt, className)) {
      return response.status(409).json({ error: "This class already has a timetable." });
    }
    const timetable = request.body?.timetable ?? emptyTimetable([className])[className];
    if (!isValidTimetable(timetable)) {
      return response.status(400).json({ error: "A timetable must contain five days with seven periods Monday to Thursday and six periods Friday." });
    }
    try {
      await commitState({ ...state, tt: { ...state.tt, [className]: timetable } });
      return response.status(201).json({ className, timetable });
    } catch (error) {
      console.error("Timetable creation failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not create timetable." });
    }
  }

  function getTimetable(request: Request, response: Response) {
    const className = normalizeCatalogName(getRouteParam(request, "className"));
    const timetable = getState().tt;
    if (!className || !Object.hasOwn(timetable, className)) {
      return response.status(404).json({ error: "Timetable not found." });
    }
    return response.json({ className, timetable: timetable[className] });
  }

  async function updateTimetable(request: Request, response: Response) {
    const state = getState();
    const className = normalizeCatalogName(getRouteParam(request, "className"));
    if (!className || !state.classes.some((name: string) => name.toUpperCase() === className)) {
      return response.status(404).json({ error: "Class not found." });
    }
    if (!isValidTimetable(request.body?.timetable)) {
      return response.status(400).json({ error: "A timetable must contain five days with seven periods Monday to Thursday and six periods Friday." });
    }
    try {
      await commitState({ ...state, tt: { ...state.tt, [className]: request.body.timetable } });
      return response.json({ className, timetable: request.body.timetable });
    } catch (error) {
      console.error("Timetable update failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not update timetable." });
    }
  }

  async function deleteTimetable(request: Request, response: Response) {
    const state = getState();
    const className = normalizeCatalogName(getRouteParam(request, "className"));
    if (!className || !Object.hasOwn(state.tt, className)) {
      return response.status(404).json({ error: "Timetable not found." });
    }
    try {
      const tt = { ...state.tt };
      delete tt[className];
      await commitState({ ...state, tt });
      return response.status(204).end();
    } catch (error) {
      console.error("Timetable deletion failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not delete timetable." });
    }
  }

  async function updateState(request: Request, response: Response) {
    if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
      return response.status(400).json({ error: "A timetable state object is required" });
    }
    try {
      await commitState(normalizeState(request.body));
      return response.json({ ok: 1 });
    } catch (error) {
      console.error("Timetable state save failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not save timetable state" });
    }
  }

  return {
    getStateSnapshot,
    getTeacherDashboard,
    getClasses,
    createClass,
    getClass,
    updateClass,
    deleteClass,
    getCourses,
    createCourse,
    getCourse,
    updateCourse,
    deleteCourse,
    getTimetables,
    createTimetable,
    getTimetable,
    updateTimetable,
    deleteTimetable,
    updateState
  };
}
