const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api").replace(/\/+$/, "");
const ACCESS_TOKEN_KEY = "southern-cross-learning-access-token";
const REFRESH_TOKEN_KEY = "southern-cross-learning-refresh-token";

function requestOptions(options, token) {
    return {
        ...options,
        headers: {
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers,
        },
    };
}

function responseErrorMessage(errorData) {
    if (!errorData || typeof errorData !== "object") return "The request failed.";
    if (typeof errorData.detail === "string") return errorData.detail;

    const messages = Object.values(errorData)
        .flatMap((value) => Array.isArray(value) ? value : [value])
        .filter((value) => typeof value === "string");
    return messages.join(" ") || "The request failed.";
}

async function throwResponseError(response) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(responseErrorMessage(errorData));
}

async function refreshAccessToken() {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) return null;

    const response = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: refreshToken }),
    });
    if (!response.ok) return null;

    const tokens = await response.json();
    if (typeof tokens.access !== "string") {
        throw new Error("The token refresh response did not include an access token.");
    }

    localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
    if (typeof tokens.refresh === "string") {
        localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
    }
    return tokens.access;
}

function expireSession() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem("northstar-access-token");
    window.dispatchEvent(new Event("auth:session-expired"));
}

// Centralized fetch details so UI components share JSON handling, JWT refresh, and API errors.
async function request(path, { token, ...options } = {}) {
    let activeToken = token
        ? localStorage.getItem(ACCESS_TOKEN_KEY) ?? token
        : null;
    let response = await fetch(
        `${API_BASE_URL}${path}`,
        requestOptions(options, activeToken),
    );

    if (response.status === 401 && token) {
        activeToken = await refreshAccessToken();
        if (!activeToken) {
            expireSession();
            throw new Error("Your session has expired. Please sign in again.");
        }

        response = await fetch(
            `${API_BASE_URL}${path}`,
            requestOptions(options, activeToken),
        );
        if (response.status === 401) {
            expireSession();
            throw new Error("Your session has expired. Please sign in again.");
        }
    }

    if (!response.ok) await throwResponseError(response);
    return response.status === 204 ? null : response.json();
}

// These operations match Django URL routes; authentication calls pass the access token here.
export const api = {
    listCourses: () => request("/courses/"),
    register: (details) => 
        request("/auth/register/", { method: "POST", body: JSON.stringify(details) }),
    login: (credentials) =>
        request("/auth/token/", { method: "POST", body: JSON.stringify(credentials) }),
    currentUser: (token) => request("/auth/me/", { token }),
    listEnrollments: (token) => request("/enrollments/", { token }),
    listUsers: (token) => request("/admin/users/", { token }),
    updateUserRole: (userId, role, token) =>
        request(`/admin/users/${userId}/role/`, {
            method: "PATCH",
            body: JSON.stringify({ role }),
            token,
        }),
    resetUserPassword: (userId, password, token) =>
        request(`/admin/users/${userId}/password/`, {
            method: "PATCH",
            body: JSON.stringify({ password }),
            token,
        }),
    deleteUser: (userId, token) =>
        request(`/admin/users/${userId}/`, { method: "DELETE", token }),
    enroll: (courseId, token) =>
        request(`/courses/${courseId}/enroll/`, { method: "POST", token }),
    unenroll: (courseId, token) =>
        request(`/courses/${courseId}/unenroll/`, { method: "DELETE", token }),
    createCourse: (details, token) =>
        request("/courses/", { method: "POST", body: JSON.stringify(details), token }),
    updateCourse: (courseId, details, token) =>
        request(`/courses/${courseId}/`, { method: "PATCH", body: JSON.stringify(details), token }),
    deleteCourse: (courseId, token) =>
        request(`/courses/${courseId}/`, { method: "DELETE", token }),
};