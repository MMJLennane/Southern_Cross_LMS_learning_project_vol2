import { useCallback, useEffect, useMemo, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import { api } from "./api.js";
import AuthForm from "./components/AuthForm.jsx";
import Button from "./components/button/button.jsx";
import CourseList from "./components/CourseList.jsx";
import AdminDashboard, { AdminUsersDashboard, permissions as adminPermissions } from "./roles/AdminDashboard.jsx";
import StudentDashboard, { permissions as studentPermissions } from "./roles/StudentDashboard.jsx";
import TeacherDashboard, { permissions as teacherPermissions } from "./roles/TeacherDashboard.jsx";

// Human-readable role labels are shared by the dashboard's profile and summary cards.
const roleNames = {
  student: "Student",
  teacher: "Teacher",
  admin: "Administrator",
};

const roleModules = {
  student: { component: StudentDashboard, permissions: studentPermissions },
  teacher: { component: TeacherDashboard, permissions: teacherPermissions },
  admin: { component: AdminDashboard, permissions: adminPermissions },
};

const routePaths = {
  overview: "/workspace",
  courses: "/courses",
  enrolled: "/learning",
  manage: "/courses",
  users: "/users",
};

const ACCESS_TOKEN_KEY = "southern-cross-learning-access-token";
const REFRESH_TOKEN_KEY = "southern-cross-learning-refresh-token";
const LEGACY_ACCESS_TOKEN_KEY = "northstar-access-token";

function getStoredAccessToken() {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY)
    ?? localStorage.getItem(LEGACY_ACCESS_TOKEN_KEY);
  if (token) {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
  }
  localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
  return token;
}

function viewFromPath(pathname, role) {
  return {
    "/workspace": "overview",
    "/courses": roleModules[role]?.permissions.canManageCourses ? "manage" : "courses",
    "/learning": roleModules[role]?.permissions.canEnroll ? "enrolled" : "overview",
    "/users": roleModules[role]?.permissions.canManageUsers ? "users" : "overview",
  }[pathname] ?? "overview";
}

function Dashboard({ user, token, onLogout }) { // Dashboard state is refreshed from the API, role flags control which actions and views are shown.
  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [users, setUsers] = useState([]);
  const location = useLocation();
  const navigate = useNavigate();
  const activeView = viewFromPath(location.pathname, user.role);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingCourse, setIsCreatingCourse] = useState(false);
  const [isUpdatingUserRole, setIsUpdatingUserRole] = useState(false);
  const [isResettingUserPassword, setIsResettingUserPassword] = useState(false);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const roleModule = roleModules[user.role];
  const RoleDashboard = roleModule?.component;
  const enrolledIds = useMemo(
    () => new Set(enrollments.map((enrollment) => enrollment.course.id)),
    [enrollments],
  );
  const canManageCourses = roleModule?.permissions.canManageCourses ?? false;
  const canManageUsers = roleModule?.permissions.canManageUsers ?? false;
  const canEnroll = roleModule?.permissions.canEnroll ?? false;

  const navigateTo = useCallback((view) => {
    const path = routePaths[view];
    if (path) navigate(path);
  }, [navigate]);

  const loadDashboard = useCallback(async () => { // Catalog data is public, while only students need their private enrollment list.
    setIsLoading(true);
    setError("");
    try {
      const courseList = await api.listCourses();
      setCourses(courseList);
      if (canEnroll) {
        setEnrollments(await api.listEnrollments(token));
      }
      if (canManageUsers) {
        setUsers(await api.listUsers(token));
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoading(false);
    }
  }, [canEnroll, canManageUsers, token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);
  
    async function changeEnrollment(courseId, action) { // After a write, reload both lists so counts and enrolled badges reflect server state.
    setError("");
    try {
      await action(courseId, token);
      setEnrollments(await api.listEnrollments(token));
      setCourses(await api.listCourses());
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function changeUserRole(userId, role) {
    setError("");
    setIsUpdatingUserRole(true);
    try {
      const updatedUser = await api.updateUserRole(userId, role, token);
      setUsers((currentUsers) =>
        currentUsers.map((account) => account.id === updatedUser.id ? updatedUser : account),
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsUpdatingUserRole(false);
    }
  }

  async function resetUserPassword(userId, password) {
    setError("");
    setIsResettingUserPassword(true);
    try {
      await api.resetUserPassword(userId, password, token);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setIsResettingUserPassword(false);
    }
  }

  async function deleteUser(userId) {
    setError("");
    setIsDeletingUser(true);
    try {
      await api.deleteUser(userId, token);
      setUsers((currentUsers) => currentUsers.filter((account) => account.id !== userId));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsDeletingUser(false);
    }
  }

  async function handleSaveCourse(event) { // The same form creates or edits depending on editingCourse, then refreshes the catalog.
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setIsCreatingCourse(true);
    const form = new FormData(formElement);
    try {
      const details = { title: form.get("title"), description: form.get("description") };
      if (editingCourse) {
        await api.updateCourse(editingCourse.id, details, token);
      } else {
        await api.createCourse(details, token);
      }
      formElement.reset();
      setEditingCourse(null);
      await loadDashboard();
      navigateTo("manage");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsCreatingCourse(false);
    }
  }
  
  async function handleDeleteCourse(course) { // Deleting a course also deletes its enrollments on the backend, so confirm the cascade.
    if (!window.confirm(`Delete "${course.title}" and its enrollments?`)) return;
    setError("");
    try {
      await api.deleteCourse(course.id, token);
      if (editingCourse?.id === course.id) setEditingCourse(null);
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const displayedCourses = activeView === "enrolled"
    ? courses.filter((course) => enrolledIds.has(course.id))
    : courses;
  const managedCourses = courses.filter(
    (course) => user.role === "admin" || course.teacher === user.id,
  );

  // Navigation switches local views; the corresponding sections below share the same loaded data.
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/workspace" aria-label="Southern Cross Learning home">
          <span className="brand-mark">S</span>
          <span>Southern Cross<span className="brand-dot">.</span></span>
        </Link>
        <div className="side-label">LEARNING</div>
        <nav className="side-nav" aria-label="Main navigation">
          <Button variant="reset" className={activeView === "overview" ? "nav-item active" : "nav-item"} onClick={() => navigateTo("overview")}>
            <span className="nav-icon" aria-hidden="true">⌂</span> Workspace
          </Button>
          <Button variant="reset" className={activeView === "manage" || activeView === "courses" ? "nav-item active" : "nav-item"} onClick={() => navigateTo(canManageCourses ? "manage" : "courses")}>
            <span className="nav-icon" aria-hidden="true">▤</span> Courses
          </Button>
          {canEnroll && (
            <Button variant="reset" className={activeView === "enrolled" ? "nav-item active" : "nav-item"} onClick={() => navigateTo("enrolled")}>
              <span className="nav-icon" aria-hidden="true">◷</span> My learning
            </Button>
          )}
          {canManageUsers && (
            <Button variant="reset" className={activeView === "users" ? "nav-item active" : "nav-item"} onClick={() => navigateTo("users")}>
              <span className="nav-icon" aria-hidden="true">♙</span> Users
            </Button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-sparkle" aria-hidden="true">✳</span>
            <strong>Keep your momentum</strong>
            <p>One lesson today is a win.</p>
          </div>
          <div className="profile-row">
            <div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div>
            <div className="profile-info">
              <strong>{user.username}</strong>
              <span>{roleNames[user.role] ?? user.role}</span>
            </div>
            <Button variant="reset" className="logout-button" onClick={onLogout}>Sign out</Button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span aria-hidden="true">/</span><strong>{activeView === "manage" ? "Manage courses" : activeView === "users" ? "Manage users" : activeView === "enrolled" ? "My learning" : activeView === "courses" ? "Explore courses" : "Overview"}</strong></div>
          <div className="topbar-right"><span className="today-label">A good day to learn something new.</span><div className="avatar avatar-small">{user.username.slice(0, 1).toUpperCase()}</div></div>
        </header>

        <section className="page-content">
          <Routes>
            <Route path="/" element={<Navigate to="/workspace" replace />} />
            <Route path="/workspace" element={null} />
            <Route path="/courses" element={null} />
            <Route path="/learning" element={canEnroll ? null : <Navigate to="/workspace" replace />} />
            <Route path="/users" element={canManageUsers ? null : <Navigate to="/workspace" replace />} />
            <Route path="*" element={<Navigate to="/workspace" replace />} />
          </Routes>
          {activeView === "overview" && RoleDashboard && (
            <RoleDashboard
              user={user}
              courses={courses}
              enrollments={enrollments}
              enrolledIds={enrolledIds}
              onViewCourses={() => navigateTo(canManageCourses ? "manage" : "courses")}
              onEnroll={(id) => changeEnrollment(id, api.enroll)}
              onUnenroll={(id) => changeEnrollment(id, api.unenroll)}
              isLoading={isLoading}
              users={users}
              onUpdateUserRole={changeUserRole}
              isUpdatingUserRole={isUpdatingUserRole}
            />
          )}

          {(activeView === "courses" || activeView === "enrolled") && (
            <>
              <div className="section-heading page-heading">
                <div><p className="eyebrow">{activeView === "enrolled" ? "YOUR LEARNING LIBRARY" : "FIND YOUR NEXT SPARK"}</p><h1>{activeView === "enrolled" ? "My learning" : "Explore courses"}</h1><p className="muted">{activeView === "enrolled" ? "Pick up where you left off." : "Fresh ideas and useful skills, ready when you are."}</p></div>
              </div>
              <CourseList
                courses={displayedCourses}
                enrolledIds={enrolledIds}
                canEnroll={canEnroll}
                onEnroll={(id) => changeEnrollment(id, api.enroll)}
                onUnenroll={(id) => changeEnrollment(id, api.unenroll)}
                isLoading={isLoading}
              />
            </>
          )}
          {activeView === "manage" && canManageCourses && (
            <div className="manage-layout">
              <div className="section-heading page-heading">
                <div><p className="eyebrow">SHARE WHAT YOU KNOW</p><h1>Manage courses</h1><p className="muted">Create a course for curious minds to discover.</p></div>
              </div>
              <form key={editingCourse?.id ?? "new-course"} className="manage-card stack" onSubmit={handleSaveCourse}>
                <div className="manage-form-heading">
                  <h2>{editingCourse ? "Edit course" : "Create a course"}</h2>
                  {editingCourse && <Button variant="text" type="button" onClick={() => setEditingCourse(null)}>Cancel edit</Button>}
                </div>
                <label>Course title<input name="title" maxLength="160" defaultValue={editingCourse?.title ?? ""} required /></label>
                <label>Course description<textarea name="description" rows="5" defaultValue={editingCourse?.description ?? ""} required /></label>
                <div><Button type="submit" disabled={isCreatingCourse}>{isCreatingCourse ? "Saving…" : editingCourse ? "Save changes" : "Publish course"}</Button></div>
              </form>
              <div className="managed-courses">
                <h2>Your courses</h2>
                {managedCourses.length === 0 && <p className="muted">Your published courses will appear here.</p>}
                {managedCourses.map((course) => (
                  <article className="managed-course" key={course.id}>
                    <div><strong>{course.title}</strong><p>{course.description}</p></div>
                    <div className="managed-course-actions">
                      <Button variant="outline" onClick={() => setEditingCourse(course)}>Edit</Button>
                      <Button variant="danger" onClick={() => handleDeleteCourse(course)}>Delete</Button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
          {activeView === "users" && canManageUsers && (
            <AdminUsersDashboard
              users={users}
              onUpdateUserRole={changeUserRole}
              onResetUserPassword={resetUserPassword}
              onDeleteUser={deleteUser}
              isUpdatingUserRole={isUpdatingUserRole}
              isResettingUserPassword={isResettingUserPassword}
              isDeletingUser={isDeletingUser}
              isLoading={isLoading}
            />
          )}
          {!RoleDashboard && <div className="error-banner" role="alert">This account has an unsupported role: {user.role}.</div>}
          {error && <div className="error-banner" role="alert">{error}</div>}
        </section>
      </main>
    </div>
  );
}
export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(getStoredAccessToken);
  const [isRestoringSession, setIsRestoringSession] = useState(Boolean(token));

  useEffect(() => {
    function expireSession() {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      setToken(null);
      setUser(null);
    }

    window.addEventListener("auth:session-expired", expireSession);
    return () => window.removeEventListener("auth:session-expired", expireSession);
  }, []);

  useEffect(() => {
    if (!token) return;// Invalid/expired tokens are cleared so the app returns to the sign-in form.
    api.currentUser(token)
      .then(setUser)
      .catch(() => {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        setToken(null);
      })
      .finally(() => setIsRestoringSession(false));
  }, [token]);

  function handleAuthenticated(authenticatedUser, tokens) {
    localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
    localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
    setToken(tokens.access);
    setUser(authenticatedUser);
  }

  function handleLogout() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    setToken(null);
    setUser(null);
  }

  if (isRestoringSession) {
    return <main className="loading-screen">Opening your learning space…</main>;
  }
  return (
    <BrowserRouter>
      {user
        ? <Dashboard user={user} token={token} onLogout={handleLogout} />
        : <AuthForm onAuthenticated={handleAuthenticated} />}
    </BrowserRouter>
  );
}
