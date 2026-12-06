import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CourseList from "./CourseList.jsx";

// Keep each test focused on one rendered list, without leftover cards from another test.
afterEach(cleanup);

const courses = [
  {
    id: 11,
    title: "Foundations of Design",
    description: "Explore the basics of visual design.",
    teacher_name: "Morgan Lee",
  },
  {
    id: 22,
    title: "Practical Photography",
    description: "Learn to make better photographs.",
    teacher_name: "Riley Chen",
  },
];

function renderCourseList({
  courseList = courses,
  enrolledIds = new Set(),
  canEnroll = true,
  onEnroll = vi.fn(),
  onUnenroll = vi.fn(),
  isLoading = false,
} = {}) {
  render(
    <CourseList
      courses={courseList}
      enrolledIds={enrolledIds}
      canEnroll={canEnroll}
      onEnroll={onEnroll}
      onUnenroll={onUnenroll}
      isLoading={isLoading}
    />,
  );
  return { onEnroll, onUnenroll };
}

describe("CourseList", () => {
  // Loading takes precedence over available data and must not show stale course cards.
  it("shows a loading message without rendering course cards", () => {
    renderCourseList({ isLoading: true });

    expect(screen.getByText("Loading courses...")).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  // An empty catalog should explain that there are no courses rather than render an empty grid.
  it("shows an empty-state message when there are no courses", () => {
    renderCourseList({ courseList: [] });

    expect(screen.getByText(/No courses are here just yet/)).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  // Each course card should expose the course information users need to choose a course.
  it("renders each course title, description, and teacher", () => {
    renderCourseList({ canEnroll: false });

    expect(screen.getByRole("heading", { name: "Foundations of Design" })).toBeInTheDocument();
    expect(screen.getByText("Explore the basics of visual design.")).toBeInTheDocument();
    expect(screen.getByText("with Morgan Lee")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Practical Photography" })).toBeInTheDocument();
    expect(screen.getByText("Learn to make better photographs.")).toBeInTheDocument();
    expect(screen.getByText("with Riley Chen")).toBeInTheDocument();
  });

  // An eligible user can start an unjoined course, and the callback receives that course's ID.
  it("calls onEnroll when an unenrolled course is selected", () => {
    const onEnroll = vi.fn();
    renderCourseList({ courseList: [courses[0]], onEnroll });

    fireEvent.click(screen.getByRole("button", { name: "Explore course" }));

    expect(onEnroll).toHaveBeenCalledOnce();
    expect(onEnroll).toHaveBeenCalledWith(courses[0].id);
  });

  // An enrolled course is identified and offers the matching leave action.
  it("shows the enrolled state and calls onUnenroll when leaving a course", () => {
    const onUnenroll = vi.fn();
    renderCourseList({
      courseList: [courses[0]],
      enrolledIds: new Set([courses[0].id]),
      onUnenroll,
    });

    expect(screen.getByText("ENROLLED")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Leave course" }));

    expect(onUnenroll).toHaveBeenCalledOnce();
    expect(onUnenroll).toHaveBeenCalledWith(courses[0].id);
  });

  // When enrollment is disabled, neither course state should expose an action button.
  it("hides enrollment actions when enrollment is not allowed", () => {
    renderCourseList({
      enrolledIds: new Set([courses[0].id]),
      canEnroll: false,
    });

    expect(screen.queryByRole("button", { name: "Explore course" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leave course" })).not.toBeInTheDocument();
  });

  // Different cards keep their own enrolled state and dispatch callbacks with their own IDs.
  it("handles enrollment independently across multiple courses", () => {
    const onEnroll = vi.fn();
    const onUnenroll = vi.fn();
    renderCourseList({
      enrolledIds: new Set([courses[0].id]),
      onEnroll,
      onUnenroll,
    });

    const [enrolledCard, availableCard] = screen.getAllByRole("article");
    expect(within(enrolledCard).getByText("ENROLLED")).toBeInTheDocument();
    expect(within(availableCard).queryByText("ENROLLED")).not.toBeInTheDocument();
    fireEvent.click(within(enrolledCard).getByRole("button", { name: "Leave course" }));
    fireEvent.click(within(availableCard).getByRole("button", { name: "Explore course" }));

    expect(onUnenroll).toHaveBeenCalledWith(courses[0].id);
    expect(onEnroll).toHaveBeenCalledWith(courses[1].id);
  });
});