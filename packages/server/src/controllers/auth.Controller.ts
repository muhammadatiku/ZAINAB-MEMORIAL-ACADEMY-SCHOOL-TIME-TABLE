import fs from "fs";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { Account, type AccountRecord } from "../models/account.model";

export type AuthUser = {
  email: string;
  name: string;
  role: "admin" | "teacher";
};

export type StoredAccount = Pick<AccountRecord, "email" | "name" | "passwordHash" | "role">;
export type TeacherAccount = StoredAccount & { role: "teacher" };

type AuthControllerDependencies = {
  ensureTeacherExists: (teacher: Pick<TeacherAccount, "email" | "name">) => Promise<void>;
};

let accountStore: "mongodb" | "file" = "file";
let localAccounts: StoredAccount[] = [];
let accountsFile = "";

export function initializeAccountStore(useMongo: boolean, filePath: string): void {
  accountStore = useMongo ? "mongodb" : "file";
  accountsFile = filePath;
  if (accountStore === "file") {
    try {
      const accounts: unknown = JSON.parse(fs.readFileSync(accountsFile, "utf8"));
      if (!Array.isArray(accounts)) throw new Error("Local accounts file must contain an array.");
      localAccounts = accounts as StoredAccount[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        localAccounts = [];
        return;
      }
      throw error;
    }
  }
}

export async function findAccount(email: string): Promise<StoredAccount | null> {
  if (accountStore === "mongodb") {
    const account = await Account.findOne({ email }).lean();
    if (!account || (account.role !== "admin" && account.role !== "teacher")) return null;
    return {
      email: account.email,
      name: account.name,
      passwordHash: account.passwordHash,
      role: account.role
    };
  }
  const account = localAccounts.find(entry => entry.email === email);
  if (!account || (account.role !== "admin" && account.role !== "teacher")) return null;
  return account;
}

export async function findTeacherAccount(email: string): Promise<TeacherAccount | null> {
  const account = await findAccount(email);
  if (account?.role !== "teacher") return null;
  return { ...account, role: "teacher" };
}

export async function saveTeacherAccount(account: TeacherAccount): Promise<void> {
  if (accountStore === "mongodb") {
    await Account.create(account);
    return;
  }
  const nextAccounts = [...localAccounts, account];
  fs.writeFileSync(accountsFile, JSON.stringify(nextAccounts, null, 2));
  localAccounts = nextAccounts;
}

export async function deleteTeacherAccount(email: string): Promise<void> {
  if (accountStore === "mongodb") {
    await Account.deleteOne({ email });
    return;
  }
  const nextAccounts = localAccounts.filter(account => account.email !== email);
  fs.writeFileSync(accountsFile, JSON.stringify(nextAccounts, null, 2));
  localAccounts = nextAccounts;
}

export async function updateTeacherAccountName(email: string, name: string): Promise<string | null> {
  if (accountStore === "mongodb") {
    const account = await Account.findOne({ email, role: "teacher" }).lean();
    if (!account) return null;
    await Account.updateOne({ email, role: "teacher" }, { $set: { name } });
    return account.name;
  }

  const index = localAccounts.findIndex(account => account.email === email && account.role === "teacher");
  const account = localAccounts[index];
  if (!account || account.role !== "teacher") return null;
  const previousName = account.name;
  const nextAccounts = [...localAccounts];
  nextAccounts[index] = { ...account, name };
  fs.writeFileSync(accountsFile, JSON.stringify(nextAccounts, null, 2));
  localAccounts = nextAccounts;
  return previousName;
}

export async function removeLegacyDemoAccount(email: string, name: string): Promise<void> {
  if (accountStore === "mongodb") {
    await Account.deleteOne({ email, name, role: "teacher" });
    return;
  }

  const nextAccounts = localAccounts.filter(account =>
    !(account.email === email && account.name === name && account.role === "teacher")
  );
  if (nextAccounts.length === localAccounts.length) return;
  fs.writeFileSync(accountsFile, JSON.stringify(nextAccounts, null, 2));
  localAccounts = nextAccounts;
}

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const user = value as Record<string, unknown>;
  return typeof user.email === "string"
    && typeof user.name === "string"
    && (user.role === "admin" || user.role === "teacher");
}

export function requireAuth(_request: Request, response: Response, next: NextFunction) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return response.status(503).json({ error: "Authentication is not configured on the server." });
  const authorization = _request.headers.authorization;
  const [scheme, token] = authorization?.split(" ") || [];
  if (scheme !== "Bearer" || !token) return response.status(401).json({ error: "Authentication required." });

  try {
    const payload = jwt.verify(token, secret);
    if (!isAuthUser(payload)) return response.status(401).json({ error: "Invalid session." });
    response.locals.user = payload;
    return next();
  } catch {
    return response.status(401).json({ error: "Session expired. Sign in again." });
  }
}

export function requireAdmin(request: Request, response: Response, next: NextFunction) {
  return requireAuth(request, response, () => {
    const user = response.locals.user as AuthUser;
    if (user.role !== "admin") {
      return response.status(403).json({ error: "Admin access required." });
    }
    return next();
  });
}

export function requireTeacher(request: Request, response: Response, next: NextFunction) {
  return requireAuth(request, response, () => {
    const user = response.locals.user as AuthUser;
    if (user.role !== "teacher") return response.status(403).json({ error: "Teacher access required." });
    return next();
  });
}

export function createAuthController({ ensureTeacherExists }: AuthControllerDependencies) {
  async function login(request: Request, response: Response) {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    const secret = process.env.JWT_SECRET;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      return response.status(400).json({ error: "Enter a valid email address and password." });
    }
    if (!secret) {
      return response.status(503).json({ error: "Authentication is not configured on the server." });
    }

    try {
      const account = await findAccount(email);
      if (!account || !(await bcrypt.compare(password, account.passwordHash))) {
        return response.status(401).json({ error: "Email or password is incorrect." });
      }
      const user: AuthUser = { email: account.email, name: account.name, role: account.role };
      const token = jwt.sign(user, secret, { expiresIn: "12h" });
      return response.json({ token, user });
    } catch (error) {
      console.error("Sign in failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not sign in." });
    }
  }

  async function register(request: Request, response: Response) {
    const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    const secret = process.env.JWT_SECRET;
    if (!secret) return response.status(503).json({ error: "Authentication is not configured on the server." });
    if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
      return response.status(400).json({ error: "Enter a name, a valid email, and a password between 8 and 128 characters." });
    }
    try {
      if (await findAccount(email)) {
        return response.status(409).json({ error: "An account with this email already exists." });
      }
      const account: TeacherAccount = {
        name,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: "teacher"
      };
      await saveTeacherAccount(account);
      try {
        await ensureTeacherExists({ name, email });
      } catch (error) {
        await deleteTeacherAccount(email);
        throw error;
      }

      const user: AuthUser = { email, name, role: "teacher" };
      const token = jwt.sign(user, secret, { expiresIn: "12h" });
      return response.status(201).json({ token, user });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        return response.status(409).json({ error: "An account with this email already exists." });
      }
      console.error("Teacher registration failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not create teacher account." });
    }
  }

  async function teacherLogin(request: Request, response: Response) {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      return response.status(400).json({ error: "Enter a valid email address and password." });
    }
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return response.status(503).json({ error: "Authentication is not configured on the server." });
    }
    try {
      const account = await findTeacherAccount(email);
      if (!account || !(await bcrypt.compare(password, account.passwordHash))) {
        return response.status(401).json({ error: "Email or password is incorrect." });
      }
      const user: AuthUser = { email: account.email, name: account.name, role: "teacher" };
      const token = jwt.sign(user, secret, { expiresIn: "12h" });
      return response.json({ token, user });
    } catch (error) {
      console.error("Teacher login failed:", error instanceof Error ? error.message : error);
      return response.status(500).json({ error: "Could not sign in." });
    }
  }

  function currentUser(_request: Request, response: Response) {
    return response.json(response.locals.user);
  }

  return { login, register, teacherLogin, currentUser };
}
