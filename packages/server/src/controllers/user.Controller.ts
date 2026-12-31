import type { Request, Response } from "express";
import {
  deleteTeacherAccount,
  findAccount,
  findTeacherAccount,
  saveTeacherAccount,
  updateTeacherAccountName
} from "./auth.Controller";
import type { TeacherAccount } from "./auth.Controller";

export type TeacherRecord = {
  name: string;
  email: string;
  subjects: string[];
  classes: string[];
  phone: string;
};

export type UserControllerDependencies = {
  getTeachers: () => TeacherRecord[];
  saveTeachers: (teachers: TeacherRecord[]) => Promise<void>;
};

function normalizeTeacher(value: unknown): TeacherRecord | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const validList = (list: unknown) => list === undefined
    || (Array.isArray(list) && list.every(item => typeof item === "string"));
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length > 40
    || !validList(input.subjects) || !validList(input.classes)) return null;

  return {
    name,
    email,
    subjects: ((input.subjects || []) as string[]).map(item => item.trim()).filter(Boolean),
    classes: ((input.classes || []) as string[]).map(item => item.trim().toUpperCase()).filter(Boolean),
    phone
  };
}

export function createUserController({ getTeachers, saveTeachers }: UserControllerDependencies) {
  function getUsers(_request: Request, response: Response) {
    return response.json(getTeachers());
  }

  async function createUser(request: Request, response: Response) {
    const teacher = normalizeTeacher(request.body);
    if (!teacher) {
      return response.status(400).json({ error: "Provide a name, valid email, and valid subjects, classes, and phone fields." });
    }
    if ((await findAccount(teacher.email))?.role === "admin") {
      return response.status(409).json({ error: "This email belongs to an administrator." });
    }
    if (getTeachers().some(entry => entry.email.toLowerCase() === teacher.email)) {
      return response.status(409).json({ error: "A teacher with this email already exists." });
    }
    try {
      await saveTeachers([...getTeachers(), teacher]);
      return response.status(201).json(teacher);
    } catch (error) {
      console.error("Teacher creation failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not create teacher." });
    }
  }

  function getUser(request: Request, response: Response) {
    const emailParam = request.params.email;
    const email = typeof emailParam === "string" ? emailParam.trim().toLowerCase() : "";
    if (!email) return response.status(400).json({ error: "A teacher email is required." });
    const teacher = getTeachers().find(entry => entry.email.toLowerCase() === email);
    if (!teacher) return response.status(404).json({ error: "Teacher not found." });
    return response.json(teacher);
  }

  async function updateUser(request: Request, response: Response) {
    const emailParam = request.params.email;
    const email = typeof emailParam === "string" ? emailParam.trim().toLowerCase() : "";
    if (!email) return response.status(400).json({ error: "A teacher email is required." });
    const teacher = normalizeTeacher(request.body);
    if (!teacher) {
      return response.status(400).json({ error: "Provide a name, valid email, and valid subjects, classes, and phone fields." });
    }
    if (teacher.email !== email) {
      return response.status(400).json({ error: "The teacher email cannot be changed by this endpoint." });
    }
    const teachers = getTeachers();
    const index = teachers.findIndex(entry => entry.email.toLowerCase() === email);
    if (index < 0) return response.status(404).json({ error: "Teacher not found." });

    try {
      const nextTeachers = [...teachers];
      nextTeachers[index] = teacher;
      const previousAccountName = await updateTeacherAccountName(email, teacher.name);
      try {
        await saveTeachers(nextTeachers);
      } catch (error) {
        if (previousAccountName !== null) {
          try {
            await updateTeacherAccountName(email, previousAccountName);
          } catch (restoreError) {
            console.error("Could not restore teacher account after update failed:", restoreError instanceof Error ? restoreError.message : restoreError);
          }
        }
        throw error;
      }
      return response.json(teacher);
    } catch (error) {
      console.error("Teacher update failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not update teacher." });
    }
  }

  async function deleteUser(request: Request, response: Response) {
    const emailParam = request.params.email;
    const email = typeof emailParam === "string" ? emailParam.trim().toLowerCase() : "";
    if (!email) return response.status(400).json({ error: "A teacher email is required." });
    const teachers = getTeachers();
    if (!teachers.some(entry => entry.email.toLowerCase() === email)) {
      return response.status(404).json({ error: "Teacher not found." });
    }

    let account: TeacherAccount | null = null;
    try {
      account = await findTeacherAccount(email);
      if (account) await deleteTeacherAccount(email);
      await saveTeachers(teachers.filter(entry => entry.email.toLowerCase() !== email));
      return response.status(204).end();
    } catch (error) {
      if (account) {
        try {
          await saveTeacherAccount(account);
        } catch (restoreError) {
          console.error("Could not restore teacher account after deletion failed:", restoreError instanceof Error ? restoreError.message : restoreError);
        }
      }
      console.error("Teacher deletion failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not delete teacher." });
    }
  }

  return { getUsers, createUser, getUser, updateUser, deleteUser };
}
