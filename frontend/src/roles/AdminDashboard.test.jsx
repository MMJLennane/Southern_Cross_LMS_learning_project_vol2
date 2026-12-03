import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByText("Are you sure you want to delete learner?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));

    expect(screen.getByText("This is permanent! Deleting this account may also delete its courses and enrollments. Continue?")).toBeInTheDocument();
    expect(onDeleteUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    await waitFor(() => expect(onDeleteUser).toHaveBeenCalledWith(8));
  });
});
