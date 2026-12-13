"use client";

import { useSyncExternalStore } from "react";
import { Course } from "@/lib/schemas";

/**
 * Saved courses in localStorage ("My courses"). Every access is wrapped in
 * try/catch: storage can be disabled, full, or hold old/corrupt data.
 */
const KEY = "coursecraft:courses:v1";
const MAX_COURSES = 30;
const CHANGE_EVENT = "coursecraft:courses-changed";

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): Course[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    // Drop anything that doesn't match the current shape.
    return data.flatMap((item) => {
      const parsed = Course.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}

function write(courses: Course[]): boolean {
  let list = courses.slice(0, MAX_COURSES);
  // If storage is full, drop the oldest courses until it fits.
  while (list.length > 0) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(list));
      window.dispatchEvent(new Event(CHANGE_EVENT));
      return true;
    } catch {
      list = list.slice(0, -1);
    }
  }
  return false;
}

export function listCourses(): Course[] {
  return parse(readRaw());
}

/** Adds or updates a course (newest first). Returns false if it can't save. */
export function saveCourse(course: Course): boolean {
  const others = listCourses().filter((c) => c.id !== course.id);
  return write([course, ...others]);
}

export function deleteCourse(id: string): void {
  write(listCourses().filter((c) => c.id !== id));
}

// --- React hook: re-renders when saved courses change (any tab) ---

let lastRaw: string | null | undefined;
let lastCourses: Course[] = [];
const EMPTY: Course[] = [];

function getSnapshot(): Course[] {
  const raw = readRaw();
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastCourses = parse(raw);
  }
  return lastCourses;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useSavedCourses(): Course[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
