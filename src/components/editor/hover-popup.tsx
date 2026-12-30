import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

const GAP = 24;
const MARGIN = 16;

export interface Point {
  x: number;
  y: number;
}

/** Floats beside the pointer, on the side with room and always inside the window. */
export function HoverPopup({
  origin,
  scale,
  onClose,
  children,
}: {
  origin: Point;
  /** Unlike zoom, it keeps the width that the card layout depends on. */
  scale: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const popup = ref.current;
    if (!popup) return;
    let point = origin;
    const place = () => {
      const { width, height } = popup.getBoundingClientRect();
      const right = point.x + GAP;
      const left =
        right + width + MARGIN <= innerWidth ? right : point.x - GAP - width;
      const top = Math.min(point.y - height / 2, innerHeight - height - MARGIN);
      popup.style.translate = `${Math.max(MARGIN, left)}px ${Math.max(MARGIN, top)}px`;
    };
    const follow = (event: PointerEvent) => {
      point = { x: event.clientX, y: event.clientY };
      place();
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(popup);
    addEventListener("pointermove", follow);
    return () => {
      resized.disconnect();
      removeEventListener("pointermove", follow);
    };
  }, [origin]);

  useEffect(() => {
    const closeOnEscape = ({ key }: KeyboardEvent) => {
      if (key === "Escape") onClose();
    };
    addEventListener("keydown", closeOnEscape);
    addEventListener("scroll", onClose, true);
    return () => {
      removeEventListener("keydown", closeOnEscape);
      removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      aria-hidden="true"
      inert
      data-hover-popup
      style={{ scale }}
      className="pointer-events-none fixed top-0 left-0 z-40 w-90 origin-top-left *:min-h-0! rounded-lg shadow-2xl shadow-black"
    >
      {children}
    </div>,
    document.body,
  );
}
