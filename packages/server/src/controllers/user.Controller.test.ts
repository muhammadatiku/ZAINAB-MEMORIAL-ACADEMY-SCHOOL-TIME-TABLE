import { describe, expect, it } from "bun:test";
import type { Request, Response } from "express";
import { createUserController, type TeacherRecord } from "./user.Controller";

function createHarness() {
  let teachers: TeacherRecord[] = [];
  const controller = createUserController({
    getTeachers: () => teachers,
    saveTeachers: async (nextTeachers) => {
      teachers = nextTeachers;
    },
  });

  function invoke(
    handler: (request: Request, response: Response) => unknown,
    { body, email }: { body?: unknown; email?: string } = {},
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
    const request = {
      body,
      params: { email },
    } as unknown as Request;
    return Promise.resolve(handler(request, response)).then(() => result);
  }

  return { controller, invoke, getTeachers: () => teachers };
}

describe("teacher admin operations", () => {
  it("creates a teacher through the backend controller", async () => {
    const { controller, invoke, getTeachers } = createHarness();
    const response = await invoke(controller.createUser, {
      body: {
        name: "Amina Musa",
        email: "amina@example.com",
        subjects: ["Maths"],
        classes: ["JS1A"],
        phone: "08000000000",
      },
    });

    expect(response.statusCode).toBe(201);
    expect(getTeachers()).toEqual([
      {
        name: "Amina Musa",
        email: "amina@example.com",
        subjects: ["Maths"],
        classes: ["JS1A"],
        phone: "08000000000",
      },
    ]);
  });

  it("updates a teacher using their existing email as the record key", async () => {
    const { controller, invoke, getTeachers } = createHarness();
    await invoke(controller.createUser, {
      body: { name: "Amina Musa", email: "amina@example.com" },
    });

    const response = await invoke(controller.updateUser, {
      email: "amina@example.com",
      body: {
        name: "Amina Yusuf",
        email: "AMINA@example.com",
        subjects: ["English"],
        classes: ["SS1"],
        phone: "08000000001",
      },
    });

    expect(response.statusCode).toBe(200);
    expect(getTeachers()[0]).toEqual({
      name: "Amina Yusuf",
      email: "amina@example.com",
      subjects: ["English"],
      classes: ["SS1"],
      phone: "08000000001",
    });
  });

  it("deletes a teacher through the backend controller", async () => {
    const { controller, invoke, getTeachers } = createHarness();
    await invoke(controller.createUser, {
      body: { name: "Amina Musa", email: "amina@example.com" },
    });

    const response = await invoke(controller.deleteUser, {
      email: "amina@example.com",
    });

    expect(response.statusCode).toBe(204);
    expect(response.ended).toBe(true);
    expect(getTeachers()).toEqual([]);
  });
});
