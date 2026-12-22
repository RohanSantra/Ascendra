import { useCallback, useEffect, useRef, useState } from "react";

function targetAt(x, y, source) {
  let element = document.elementFromPoint(x, y);
  while (element) {
    const data = element.dataset;
    if (data.curriculumKind === source.kind) {
      if (data.curriculumId === source.id) return null;
      const rect = element.getBoundingClientRect();
      return {
        kind: source.kind,
        id: data.curriculumId,
        title: data.curriculumLabel,
        parentId: data.curriculumParent,
        sectionId: data.curriculumSection,
        position: y < rect.top + rect.height / 2 ? "before" : "after"
      };
    }
    if (data.curriculumZone === source.kind) {
      return {
        kind: source.kind,
        title: data.curriculumZoneLabel,
        parentId: data.curriculumZoneParent,
        sectionId: data.curriculumZoneSection,
        position: "inside"
      };
    }
    element = element.parentElement;
  }
  return null;
}

function sameTarget(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Pointer capture supports mouse, pen and touch without making text fields draggable. */
export function useCurriculumDrag({ disabled, onDrop, onStep }) {
  const session = useRef(null);
  const frame = useRef(null);
  const [drag, setDrag] = useState(null);

  const releasePointer = useCallback(() => {
    const current = session.current;
    session.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (current?.handle.hasPointerCapture(current.pointerId)) {
      current.handle.releasePointerCapture(current.pointerId);
    }
  }, []);
  const cancel = useCallback(() => {
    releasePointer();
    setDrag(null);
  }, [releasePointer]);

  useEffect(
    () => () => {
      session.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    []
  );

  useEffect(() => {
    if (disabled) releasePointer();
  }, [disabled, releasePointer]);
  if (disabled && drag) setDrag(null);

  function paint() {
    frame.current = null;
    const current = session.current;
    if (!current?.active) return;
    const target = targetAt(current.x, current.y, current.source);
    setDrag((previous) =>
      previous &&
      previous.x === current.x &&
      previous.y === current.y &&
      sameTarget(previous.target, target)
        ? previous
        : {
            source: current.source,
            target,
            x: current.x,
            y: current.y
          }
    );
    const pane = current.handle.closest("[data-curriculum-scroll]");
    const scrollPane =
      pane &&
      pane.scrollHeight > pane.clientHeight &&
      /auto|scroll/.test(window.getComputedStyle(pane).overflowY)
        ? pane
        : null;
    const bounds = scrollPane?.getBoundingClientRect();
    const top = bounds ? Math.max(0, bounds.top) : 0;
    const bottom = bounds
      ? Math.min(window.innerHeight, bounds.bottom)
      : window.innerHeight;
    const edge = Math.min(72, (bottom - top) / 4);
    const insidePane =
      !bounds || (current.x >= bounds.left && current.x <= bounds.right);
    const distance = !insidePane
      ? 0
      : current.y >= top && current.y < top + edge
        ? -12
        : current.y <= bottom && current.y > bottom - edge
          ? 12
          : 0;
    if (distance) {
      const before = scrollPane ? scrollPane.scrollTop : window.scrollY;
      if (scrollPane) scrollPane.scrollTop += distance;
      else window.scrollBy(0, distance);
      const after = scrollPane ? scrollPane.scrollTop : window.scrollY;
      if (after !== before) frame.current = requestAnimationFrame(paint);
    }
  }

  function handleProps(source) {
    return {
      onPointerDown(event) {
        if (disabled || event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        session.current = {
          source,
          handle: event.currentTarget,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          x: event.clientX,
          y: event.clientY,
          active: false
        };
      },
      onPointerMove(event) {
        if (disabled) return cancel();
        const current = session.current;
        if (!current || current.pointerId !== event.pointerId) return;
        current.x = event.clientX;
        current.y = event.clientY;
        if (
          !current.active &&
          Math.hypot(current.x - current.startX, current.y - current.startY) < 6
        )
          return;
        current.active = true;
        event.preventDefault();
        if (frame.current === null)
          frame.current = requestAnimationFrame(paint);
      },
      onPointerUp(event) {
        const current = session.current;
        if (!current || current.pointerId !== event.pointerId) return;
        const target = current.active
          ? targetAt(event.clientX, event.clientY, current.source)
          : null;
        cancel();
        if (!disabled && target) onDrop(current.source, target);
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onKeyDown(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          cancel();
        } else if (
          !disabled &&
          event.altKey &&
          ["ArrowUp", "ArrowDown"].includes(event.key)
        ) {
          event.preventDefault();
          onStep(source, event.key === "ArrowUp" ? -1 : 1);
        }
      }
    };
  }

  return {
    drag,
    handleProps,
    dropPosition: (kind, id) =>
      drag?.target?.kind === kind && drag.target.id === id
        ? drag.target.position
        : undefined,
    dropInside: (kind, parentId) =>
      (drag?.target?.kind === kind &&
        !drag.target.id &&
        drag.target.parentId === parentId) ||
      undefined
  };
}
