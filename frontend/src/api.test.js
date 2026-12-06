import { afterEach, describe, expect, it, vi } from "vitest";

import { api } from "./api.js";

describe("API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem("southern-cross-learning-access-token");
    localStorage.removeItem("southern-cross-learning-refresh-token");
  });

  it("sends an authenticated role update to the Django admin endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 8, role: "teacher" }),
    });

    await api.updateUserRole(8, "teacher", "access-token");

    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/admin/users/8/role/",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ role: "teacher" }),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer access-token",
        },
      }),
    );
  });

  it("sends an authenticated password reset to the Django admin endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 8, username: "learner" }),
    });

    await api.resetUserPassword(8, "brand-new-password-456", "access-token");

    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/admin/users/8/password/",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ password: "brand-new-password-456" }),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer access-token",
        },
      }),
    );
  });

  it("sends an authenticated delete request to the Django admin endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 204,
    });

    await api.deleteUser(8, "access-token");

    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/admin/users/8/",
      expect.objectContaining({
        method: "DELETE",
        headers: { Authorization: "Bearer access-token" },
      }),
    );
  });

  it("refreshes an expired access token and retries the authenticated request", async () => {
    localStorage.setItem("southern-cross-learning-access-token", "expired-access-token");
    localStorage.setItem("southern-cross-learning-refresh-token", "valid-refresh-token");
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({ status: 401, ok: false })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ access: "new-access-token" }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => [{ id: 8, username: "learner" }],
      });

    await expect(api.listUsers("expired-access-token")).resolves.toEqual([
      { id: 8, username: "learner" },
    ]);

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/api/auth/token/refresh/",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ refresh: "valid-refresh-token" }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:8000/api/admin/users/",
      expect.objectContaining({
        headers: { Authorization: "Bearer new-access-token" },
      }),
    );
    expect(localStorage.getItem("southern-cross-learning-access-token"))
      .toBe("new-access-token");
  });

  it("uses the API detail message without stringifying nested token errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      status: 401,
      ok: false,
      json: async () => ({
        detail: "Given token not valid for any token type",
        code: "token_not_valid",
        messages: [{ token_type: "access" }],
      }),
    });

    await expect(api.login({ username: "admin", password: "wrong" }))
      .rejects.toThrow("Given token not valid for any token type");
  });
});
