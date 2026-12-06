import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { api } from "../api.js";
import AuthForm from "./AuthForm.jsx";

vi.mock("../api.js", () => ({
  api: {
    register: vi.fn(),
    login: vi.fn(),
    currentUser: vi.fn(),
  },
}));

// Clean up rendered forms and mock behavior so tests cannot affect each other.
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

// Fill fields through their accessible labels, as a user would.
function enterCredentials({ username = "learner", password = "strong-password-123", email } = {}) {
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: username } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  if (email !== undefined) {
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: email } });
  }
}

describe("AuthForm", () => {
  // Sign-in must fetch the account with the access token before notifying the app.
  it("signs in, loads the current user, then authenticates the app", async () => {
    const tokens = { access: "access-token", refresh: "refresh-token" };
    const user = { id: 8, username: "learner", role: "student" };
    const onAuthenticated = vi.fn();
    api.login.mockResolvedValue(tokens);
    api.currentUser.mockResolvedValue(user);
    render(<AuthForm onAuthenticated={onAuthenticated} />);

    enterCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(user, tokens));
    expect(api.login).toHaveBeenCalledWith({
      username: "learner",
      password: "strong-password-123",
    });
    expect(api.currentUser).toHaveBeenCalledWith(tokens.access);
    expect(api.register).not.toHaveBeenCalled();
    expect(api.login.mock.invocationCallOrder[0]).toBeLessThan(api.currentUser.mock.invocationCallOrder[0]);
    expect(api.currentUser.mock.invocationCallOrder[0]).toBeLessThan(onAuthenticated.mock.invocationCallOrder[0]);
  });

  // Registration completes before the same login-and-load sequence used at sign-in.
  it("registers first, then signs in and loads the new account", async () => {
    const tokens = { access: "new-access-token", refresh: "new-refresh-token" };
    const user = { id: 9, username: "new-learner", role: "student" };
    const onAuthenticated = vi.fn();
    api.register.mockResolvedValue({ id: 9 });
    api.login.mockResolvedValue(tokens);
    api.currentUser.mockResolvedValue(user);
    render(<AuthForm onAuthenticated={onAuthenticated} />);

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    enterCredentials({
      username: "new-learner",
      email: "learner@example.com",
      password: "strong-password-123",
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(user, tokens));
    expect(api.register).toHaveBeenCalledWith({
      username: "new-learner",
      email: "learner@example.com",
      password: "strong-password-123",
    });
    expect(api.login).toHaveBeenCalledWith({
      username: "new-learner",
      password: "strong-password-123",
    });
    expect(api.register.mock.invocationCallOrder[0]).toBeLessThan(api.login.mock.invocationCallOrder[0]);
    expect(api.login.mock.invocationCallOrder[0]).toBeLessThan(api.currentUser.mock.invocationCallOrder[0]);
  });

  // A rejected login should show a useful error and stop the remaining auth steps.
  it("shows a sign-in error and does not load a user when login fails", async () => {
    const onAuthenticated = vi.fn();
    api.login.mockRejectedValue(new Error("Incorrect username or password."));
    render(<AuthForm onAuthenticated={onAuthenticated} />);

    enterCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect username or password.");
    expect(api.currentUser).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  // A rejected registration should not attempt to sign in with an uncreated account.
  it("shows a registration error and does not continue to sign in", async () => {
    const onAuthenticated = vi.fn();
    api.register.mockRejectedValue(new Error("That username is already taken."));
    render(<AuthForm onAuthenticated={onAuthenticated} />);

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    enterCredentials({ email: "learner@example.com" });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That username is already taken.");
    expect(api.login).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  // Even valid credentials cannot authenticate the app if account details fail to load.
  it("shows an error and does not authenticate when loading the current user fails", async () => {
    const onAuthenticated = vi.fn();
    api.login.mockResolvedValue({ access: "access-token", refresh: "refresh-token" });
    api.currentUser.mockRejectedValue(new Error("Unable to load your account."));
    render(<AuthForm onAuthenticated={onAuthenticated} />);

    enterCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load your account.");
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  // Keep the form locked during a slow request, then restore it after completion.
  it("disables the submit button while sign-in is pending", async () => {
    let resolveLogin;
    const tokens = { access: "access-token", refresh: "refresh-token" };
    const user = { id: 8, username: "learner", role: "student" };
    const onAuthenticated = vi.fn();
    api.login.mockImplementation(() => new Promise((resolve) => {
      resolveLogin = resolve;
    }));
    api.currentUser.mockResolvedValue(user);
    render(<AuthForm onAuthenticated={onAuthenticated} />);

    enterCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    const pendingButton = screen.getByRole("button", { name: "Please wait…" });
    expect(pendingButton).toBeDisabled();
    expect(api.login).toHaveBeenCalledTimes(1);

    resolveLogin(tokens);
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(user, tokens));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  // Changing modes clears stale feedback from the previous form.
  it("clears an error when switching between sign-in and registration", async () => {
    api.login.mockRejectedValue(new Error("Sign-in failed."));
    render(<AuthForm onAuthenticated={vi.fn()} />);

    enterCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in failed.");

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
  });

  // Required fields and the registration-only minimum password length are exposed to the browser.
  it("requires a username and password and enforces the registration password length", () => {
    render(<AuthForm onAuthenticated={vi.fn()} />);

    const username = screen.getByLabelText("Username");
    const password = screen.getByLabelText("Password");
    expect(username).toBeRequired();
    expect(password).toBeRequired();

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    const registrationPassword = screen.getByLabelText("Password");
    const email = screen.getByLabelText(/Email/);
    expect(email).not.toBeRequired();
    expect(registrationPassword).toHaveAttribute("minLength", "8");
    fireEvent.change(registrationPassword, { target: { value: "short7" } });
    expect(registrationPassword).toHaveValue("short7");
    expect(screen.getByLabelText("Username")).toBeRequired();
    expect(registrationPassword).toBeRequired();
    expect(api.register).not.toHaveBeenCalled();
    expect(api.login).not.toHaveBeenCalled();
  });
});