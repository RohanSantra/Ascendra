import { useCallback, useMemo, useReducer } from "react";

const HISTORY_LIMIT = 50;

function createHistory(content) {
  const present = structuredClone(content);
  return {
    present,
    past: [],
    future: [],
    saved: JSON.stringify(present),
    group: null,
    changedAt: 0
  };
}

function draftReducer(state, action) {
  if (action.type === "reset") return createHistory(action.content);
  if (action.type === "saved") {
    return {
      ...state,
      saved: JSON.stringify(state.present),
      past: [],
      future: [],
      group: null
    };
  }
  if (action.type === "undo") {
    if (!state.past.length) return state;
    return {
      ...state,
      present: state.past.at(-1),
      past: state.past.slice(0, -1),
      future: [state.present, ...state.future].slice(0, HISTORY_LIMIT),
      group: null
    };
  }
  if (action.type === "redo") {
    if (!state.future.length) return state;
    return {
      ...state,
      present: state.future[0],
      past: [...state.past, state.present].slice(-HISTORY_LIMIT),
      future: state.future.slice(1),
      group: null
    };
  }
  const present = { ...state.present, [action.field]: action.value };
  if (JSON.stringify(present) === JSON.stringify(state.present)) return state;
  // Consecutive keystrokes in one field undo together; structural actions stay separate.
  const grouped =
    action.group &&
    action.group === state.group &&
    action.time - state.changedAt < 800;
  return {
    ...state,
    present,
    past: grouped
      ? state.past
      : [...state.past, state.present].slice(-HISTORY_LIMIT),
    future: [],
    group: action.group ?? null,
    changedAt: action.time
  };
}

/** Local authoring history. Saving and reloading establish a new history boundary. */
export function useCurriculumDraft(initial) {
  const [state, dispatch] = useReducer(
    draftReducer,
    {
      sections: initial?.sections ?? [],
      requiredAssessments: initial?.requiredAssessments ?? []
    },
    createHistory
  );
  const dirty = useMemo(
    () => JSON.stringify(state.present) !== state.saved,
    [state.present, state.saved]
  );
  const setSections = useCallback((value, group) => {
    dispatch({
      type: "edit",
      field: "sections",
      value,
      group,
      time: Date.now()
    });
  }, []);
  const setRequiredAssessments = useCallback((value) => {
    dispatch({
      type: "edit",
      field: "requiredAssessments",
      value,
      time: Date.now()
    });
  }, []);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);
  const markSaved = useCallback(() => dispatch({ type: "saved" }), []);
  const resetDraft = useCallback((content) => {
    dispatch({
      type: "reset",
      content: {
        sections: content?.sections ?? [],
        requiredAssessments: content?.requiredAssessments ?? []
      }
    });
  }, []);
  return {
    ...state.present,
    dirty,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    setSections,
    setRequiredAssessments,
    undo,
    redo,
    markSaved,
    resetDraft
  };
}
