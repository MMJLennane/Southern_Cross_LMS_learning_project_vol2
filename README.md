# Southern Cross Learning

Southern Cross Learning is a full-stack learning management system. Students can browse courses and manage enrollments, teachers can publish and maintain their courses, and administrators can manage course access and user roles.

## How it works

- `frontend/` is a React application built with Vite. It calls the Django API at `VITE_API_URL`.
- `backend/` is a Django REST Framework API using SQLite, JWT authentication, and a custom user model with student, teacher, and admin roles.
- Course ownership and enrollment permissions are enforced by the API, not by frontend controls.
- The database file is created at `backend/db.sqlite3` when migrations are applied.

The design references are [core/logic basic.JPG](core/logic%20basic.JPG) and [core/baseline layout concept.txt](core/baseline%20layout%20concept.txt).

## Basic layout

The Figma overview below shows the main sign-in, student, teacher, and administrator screens:

![Basic Figma layout of the Southern Cross Learning application](./core/figma_basic.JPG)

Delete controls use a red hover state. Deleting a user requires two confirmations: first “Are you sure?”, then “This is permanent!” The final warning notes that deleting an account may also delete its courses and enrollments.

## Interface screenshots

### Admin

![Admin interface](core/admin%20basic.JPG)

### Student

![Student interface](core/Student%20basic.JPG)

## Run locally

### Backend

From the project root in PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The superuser is assigned the admin role. The API is available at `http://127.0.0.1:8000/api/`. Local development defaults are in `backend/config/settings.py`; `backend/.env.example` lists supported environment variables for overrides. Django does not load that example file automatically.

### Frontend

In a second PowerShell window:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run start
```

The frontend opens at `http://localhost:5173`. The example `VITE_API_URL` points to the local backend. Restart Vite after changing the value.

## Frontend pages

The sidebar uses hash-based routes so each view can be opened directly and browser back/forward navigation works:

- `#/workspace` — role-specific overview
- `#/courses` — course management for teachers/admins, course catalog for students
- `#/users` — admin-only user management
- `#/learning` — student enrollments

## API overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register/` | Register a student account |
| `POST` | `/api/auth/token/` | Obtain JWT access and refresh tokens |
| `GET` | `/api/auth/me/` | Get the authenticated user's profile |
| `GET`, `POST` | `/api/courses/` | Browse courses; teachers/admins can create |
| `GET`, `PATCH`, `DELETE` | `/api/courses/{id}/` | Read or manage a course |
| `POST`, `DELETE` | `/api/courses/{id}/enroll/`, `/unenroll/` | Enroll in or leave a course |
| `GET` | `/api/enrollments/` | List the authenticated student's enrollments |
| `GET` | `/api/admin/users/` | Admin-only user list |
| `PATCH` | `/api/admin/users/{id}/role/` | Admin-only student/teacher role update |
| `DELETE` | `/api/admin/users/{id}/` | Admin-only deletion of a non-admin user |

Course catalog reads are public. Course writes are restricted to the course owner or an admin; enrollment actions are student-only. API authentication uses the JWT access token in the `Authorization: Bearer <token>` header.

## Tests and build

From `backend/`, run the Django API tests:

```powershell
python manage.py test
```

From `frontend/`, run the Vitest suites and production build:

```powershell
npm test
npm run build
```

`npm test` runs every `*.test.js` and `*.test.jsx` file under `frontend/` in Vitest's
DOM test environment. The frontend tests use mocked API calls where needed, so they
check client and component behavior without requiring a running Django server.

### Frontend test coverage

The tests focus on user-visible behavior and the contracts between components and
the API client. A failure means the expected interaction, request, state, or
feedback has changed or is broken; the failing assertion identifies the behavior
that needs investigation.

| Test file | What it verifies | Examples of regressions that fail the test |
| --- | --- | --- |
| `frontend/src/api.test.js` | Admin role updates, password resets and user deletion send the expected HTTP method, endpoint, payload and bearer token; expired access tokens are refreshed and the request retried; API errors show their useful detail message. | A request uses the wrong endpoint or method, omits or changes its body/auth header, fails to refresh and retry, stores the wrong refreshed token, or turns a nested token error into an unhelpful message. |
| `frontend/src/components/AuthForm.test.jsx` | Sign-in loads the current user before authenticating the app; registration proceeds through registration, sign-in and profile loading; failures stop the flow and show an alert; pending state, mode switching, required fields and registration password length work as expected. | Authentication is reported before profile loading, registration or login is skipped or called with incorrect fields, later steps run after an earlier failure, errors are missing/stale, the submit button stays enabled while pending, or required/minimum-length form constraints disappear. |
| `frontend/src/components/CourseList.test.jsx` | Loading and empty states, course details, enrollment and unenrollment actions, enrollment restrictions, and independent state for multiple course cards. | Loading or empty catalogs render stale cards, course information is missing, a button invokes the wrong callback or course ID, restricted users see actions, or a course's enrolled state affects another card. |
| `frontend/src/components/button/Button.test.jsx` | Button clicks reach the supplied callback and the outline and danger variants apply their expected CSS classes. | Clicking fails to invoke the callback, or either variant renders without its corresponding class. |
| `frontend/src/roles/AdminDashboard.test.jsx` | The user list shows its empty state and count; account deletion requires both warning confirmations; password reset submits the selected user's ID and password and reports success while clearing the input. | Empty users are represented incorrectly, deletion happens before both confirmations, the wrong user is deleted, password reset sends incorrect values, or success feedback/input cleanup is missing. |

These are focused frontend behavior tests, not full end-to-end coverage. The Django
tests separately exercise the backend API; use both test commands above when
checking a change that spans frontend and backend behavior.

## Deployment

The project has been successfully deployed on Render.com.

### First administrator (Render)

The application does not contain a built-in password. To create the initial
superuser without opening a shell, add `BOOTSTRAP_ADMIN_USERNAME` and
`BOOTSTRAP_ADMIN_PASSWORD` as environment variables in the Render dashboard.
Use a unique, strong password (not `Password!`); mark the password variable
secret if Render offers that option. The bootstrap command applies Django's
password validators, stores only Django's password hash, and never resets an
existing administrator's password.

In the Render service settings, set the start command to run migrations and the
bootstrap before the service's existing Gunicorn command:

```text
python manage.py migrate && python manage.py bootstrap_admin && gunicorn config.wsgi:application
```

Run this from the backend service root. After a successful deploy, sign in
through the app's normal sign-in screen with the configured username and
password; the account has the admin role. The command safely skips creation if
a superuser already exists. The environment variables can then be removed from
the service; keep `DJANGO_SECRET_KEY` configured with a separate random secret.

![Render deployment screenshot 1](./core/Deploy_1.JPG)

![Render deployment screenshot 2](./core/Deploy_2.JPG)

![Render deployment screenshot 3](./core/Deploy_3.JPG)
