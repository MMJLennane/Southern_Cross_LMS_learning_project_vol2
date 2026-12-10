import { useState } from "react";

import CourseList from "../components/CourseList.jsx";
import Button from "../components/button/button.jsx";

export const permissions = { canEnroll: false, canManageCourses: true, canManageUsers: true };
// This section sets up the admin dashboard component and definds its role-based permissions.
export default function AdminDashboard({
    user,
    courses,
    enrolledIds,
    onViewCourses,
    onEnroll,
    onUnenroll,
    isLoading,
}) {
    const learnerCount = courses.reduce((total, course) => total + course.enrollment_count, 0);
    // This block defines the dashboard's visible layout and content.
    return (
    <>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">LEARNING, AT A GLANCE</p>
          <h1>Good to see you, {user.username} <span aria-hidden="true">✳</span></h1>
          <p className="muted">Here is an overview of the learning space.</p>
        </div>
        <Button onClick={onViewCourses}>Explore the library <span aria-hidden="true">↗</span></Button>
      </div>
      <div className="stats-grid">
        <div className="stat-card"><span className="stat-icon mint" aria-hidden="true">▤</span><span className="stat-label">COURSES AVAILABLE</span><strong>{courses.length}</strong><span className="stat-foot">In the course library</span></div>
        <div className="stat-card"><span className="stat-icon peach" aria-hidden="true">✳</span><span className="stat-label">ENROLLMENTS</span><strong>{learnerCount}</strong><span className="stat-foot">Across the course library</span></div>
        <div className="stat-card stat-card-feature"><span className="stat-label">A NOTE TO SELF</span><strong>Curiosity looks<br />good on you.</strong><span className="stat-foot">Keep the community growing.</span><span className="feature-sun" aria-hidden="true">✳</span></div>
      </div>
      <div className="section-heading">
        <div><p className="eyebrow">THE COURSE LIBRARY</p><h2>Recently available courses</h2></div>
        <Button variant="text" onClick={onViewCourses}>View all courses <span aria-hidden="true">→</span></Button>
      </div>
      <CourseList
        courses={courses.slice(0, 3)}
        enrolledIds={enrolledIds}
        canEnroll={false}
        onEnroll={onEnroll}
        onUnenroll={onUnenroll}
        isLoading={isLoading}
      />
    </>
  );
}

export function AdminUsersDashboard({
  users = [],
  onUpdateUserRole,
  onResetUserPassword,
  onDeleteUser,
  isUpdatingUserRole = false,
  isResettingUserPassword = false,
  isDeletingUser = false,
  isLoading = false,
}) {
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const [passwordResetStatus, setPasswordResetStatus] = useState({});

  async function confirmUserDeletion(userId) {
    await onDeleteUser(userId);
    setDeleteConfirmation(null);
  }

  async function resetUserPassword(event, userId) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = new FormData(form).get("password");
    setPasswordResetStatus((current) => ({ ...current, [userId]: "" }));
    const wasReset = await onResetUserPassword(userId, password);
    if (wasReset) {
      form.reset();
      setPasswordResetStatus((current) => ({ ...current, [userId]: "Password updated." }));
    }
  }

  return (
    <div className="admin-tasks">
      <div className="section-heading page-heading">
        <div>
          <p className="eyebrow">ACCOUNT ACCESS</p>
          <h1>Manage users <span className="count-badge">{users.length}</span></h1>
          <p className="muted">Expand an account to manage its role, password, or access.</p>
        </div>
      </div>
      <div className="user-list">
        {users.length === 0 ? (
          <p className="empty-state">{isLoading ? "Loading users…" : "No users found."}</p>
        ) : users.map((account) => (
          <details className="user-card" key={account.id}>
            <summary className="user-card-summary">
              <span className="user-card-name">{account.username}</span>
              <span className="user-card-role">{account.role === "admin" ? "Administrator" : account.role === "teacher" ? "Teacher" : "Student"}</span>
            </summary>
            <div className="user-card-details">
              <p className="user-card-email"><strong>Email</strong><span>{account.email || "—"}</span></p>
              <div className="user-management-fields">
                <div className="user-management-field">
                  <strong>Role</strong>
                  {account.role === "admin" ? (
                    <span className="role-label">Administrator</span>
                  ) : (
                    <>
                      <label className="visually-hidden" htmlFor={`user-role-${account.id}`}>
                        Change role for {account.username}
                      </label>
                      <select
                        id={`user-role-${account.id}`}
                        value={account.role}
                        disabled={isUpdatingUserRole}
                        onChange={(event) => onUpdateUserRole?.(account.id, event.target.value)}
                      >
                        <option value="student">Student</option>
                        <option value="teacher">Teacher</option>
                      </select>
                    </>
                  )}
                </div>
                {account.role !== "admin" && (
                  <div className="user-password-section">
                    {onResetUserPassword && (
                      <form
                        id={`user-password-form-${account.id}`}
                        className="user-password-form"
                        onSubmit={(event) => resetUserPassword(event, account.id)}
                      >
                        <strong>Reset password</strong>
                        <p className="muted">Set a new password if the user has forgotten theirs.</p>
                        <label htmlFor={`user-password-${account.id}`}>New password</label>
                        <input
                          id={`user-password-${account.id}`}
                          name="password"
                          type="password"
                          autoComplete="new-password"
                          minLength={8}
                          required
                        />
                        {passwordResetStatus[account.id] && (
                          <span className="user-password-status" role="status">{passwordResetStatus[account.id]}</span>
                        )}
                      </form>
                    )}
                    <div className="user-account-actions">
                      {onResetUserPassword && (
                        <Button
                          type="submit"
                          form={`user-password-form-${account.id}`}
                          disabled={isResettingUserPassword}
                        >
                          {isResettingUserPassword ? "Updating…" : "Reset password"}
                        </Button>
                      )}
                      {deleteConfirmation?.userId !== account.id && (
                        <Button
                          type="button"
                          variant="danger"
                          disabled={isDeletingUser}
                          onClick={() => setDeleteConfirmation({ userId: account.id, stage: 1 })}
                        >
                          Delete user
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {account.role !== "admin" && (
                deleteConfirmation?.userId === account.id ? (
                  <div className="user-delete-confirmation" role="group" aria-label={`Delete ${account.username} confirmation`}>
                    <span>{deleteConfirmation.stage === 1
                      ? `Are you sure you want to delete ${account.username}?`
                      : `This is permanent! Deleting this account may also delete its courses and enrollments. Continue?`}</span>
                    {deleteConfirmation.stage === 1 ? (
                      <>
                        <Button variant="danger" onClick={() => setDeleteConfirmation({ userId: account.id, stage: 2 })}>Yes</Button>
                        <Button variant="outline" onClick={() => setDeleteConfirmation(null)}>Cancel</Button>
                      </>
                    ) : (
                      <>
                        <Button variant="danger" disabled={isDeletingUser} onClick={() => confirmUserDeletion(account.id)}>Yes</Button>
                        <Button variant="outline" disabled={isDeletingUser} onClick={() => setDeleteConfirmation(null)}>Cancel</Button>
                      </>
                    )}
                  </div>
                ) : null
              )}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}