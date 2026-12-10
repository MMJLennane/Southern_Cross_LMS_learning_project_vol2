import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminUsersDashboard } from "./AdminDashboard.jsx";

describe("AdminUsersDashboard", () => {
  it("renders the user count while the user list is not yet provided", () => {
    render(
      <AdminUsersDashboard onUpdateUserRole={vi.fn()} />,
    );

    expect(screen.getByRole("heading", { name: /Manage users 0/ })).toBeInTheDocument();
    expect(screen.getByText("No users found.")).toBeInTheDocument();
  });

  it("requires both confirmation steps before deleting a non-admin account", async () => {
    const onDeleteUser = vi.fn().mockResolvedValue(undefined);
    render(
      <AdminUsersDashboard
        users={[{ id: 8, username: "learner", email: "", role: "student" }]}
        onUpdateUserRole={vi.fn()}
        onDeleteUser={onDeleteUser}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete user" }));
    expect(screen.getByText("Are you sure you want to delete learner?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));

    expect(screen.getByText("This is permanent! Deleting this account may also delete its courses and enrollments. Continue?")).toBeInTheDocument();
    expect(onDeleteUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    await waitFor(() => expect(onDeleteUser).toHaveBeenCalledWith(8));
  });

  it("expands a user account to reset the password", async () => {
    const onResetUserPassword = vi.fn().mockResolvedValue(true);
    render(
      <AdminUsersDashboard
        users={[{ id: 8, username: "learner", email: "learner@example.com", role: "student" }]}
        onUpdateUserRole={vi.fn()}
        onResetUserPassword={onResetUserPassword}
      />,
    );

    fireEvent.click(screen.getAllByText("learner").slice(-1)[0]);
    const passwordInput = screen.getByLabelText("New password");
    fireEvent.change(passwordInput, { target: { value: "brand-new-password-456" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

    await waitFor(() => expect(onResetUserPassword).toHaveBeenCalledWith(8, "brand-new-password-456"));
    expect(await screen.findByRole("status")).toHaveTextContent("Password updated.");
    expect(passwordInput).toHaveValue("");
  });

  it("places the delete and password reset buttons in the same action row", () => {
    const { container } = render(
      <AdminUsersDashboard
        users={[{ id: 8, username: "learner", email: "", role: "student" }]}
        onUpdateUserRole={vi.fn()}
        onResetUserPassword={vi.fn()}
        onDeleteUser={vi.fn()}
      />,
    );

    const localScreen = within(container);
    const resetButton = localScreen.getByRole("button", { name: "Reset password" });
    const deleteButton = localScreen.getByRole("button", { name: "Delete user" });

    expect(resetButton.parentElement).toBe(deleteButton.parentElement);
  });
});
