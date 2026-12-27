"use client";

import { useCallback, useRef, useState } from "react";
import { countClasses, record, redo, startHistory, undo, type WeekDraft } from "@/lib/client/import/editor";
import type { Week } from "@/lib/timetable/types";
import type { Change } from "./ClassPanel";

export type Slot = "new" | "edit-A" | "edit-B";

/** What's being worked on, before it's kept. */
export type Work = { userId: string; origin: "hand" | "copy" | "edit"; yearGroup: number; schoolYear: number; letter: Week; letterNote: string | null; notices: string[]; week: WeekDraft; boxes: null; asked: boolean };

/** The week being edited: changes with undo, all of it kept on this device as it goes. */
export const useWeekDraft = (slot: Slot, work: Work, restored: boolean) => {
  const [history, setHistory] = useState(() => startHistory(work.week));
  const [about, setAbout] = useState({ letter: work.letter, letterNote: work.letterNote, notices: work.notices, asked: work.asked });
  const finished = useRef(false);

  const change: Change = useCallback((next, tag) => setHistory((h) => record(h, next(h.now), tag ?? null)), []);
  // A saved week that hasn't been touched, or an empty one, is nothing to keep.
  const started = slot === "new" ? countClasses(history.now) > 0 : restored || history.past.length > 0;

  return {
    week: history.now,
    change,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: useCallback(() => setHistory(undo), []),
    redo: useCallback(() => setHistory(redo), []),
    /** Goes back to how it was, in a way that can itself be undone. */
    reset: useCallback((to: WeekDraft) => setHistory((h) => record(h, to)), []),
    ...about,
    setLetter: useCallback((letter: Week) => setAbout((a) => ({ ...a, letter, letterNote: null })), []),
    dismissNotices: useCallback(() => setAbout((a) => ({ ...a, notices: [] })), []),
    setAsked: useCallback(() => setAbout((a) => ({ ...a, asked: true })), []),
    started,
    wouldBeLost: useCallback(() => false, []),
    /** Saved, so there's nothing to keep any more. */
    finish: useCallback(() => { finished.current = true; }, []),
  };
};
