"use client";
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface Pos {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  room: number;
}

/**
 * The one dropdown surface used across the panel. It is drawn on the top
 * layer of the page (not inside the bar or card that opened it), so nothing
 * can ever sit in front of it, and it always stays inside the window: it
 * shifts sideways at the edges and opens upward when there is no room below.
 */
export function Popover({
  anchor,
  open,
  onClose,
  width,
  want = 360,
  align = "left",
  className = "",
  children,
}: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  /** Width in rem, or "anchor" to match the trigger. */
  width: number | "anchor";
  /** Height the panel would like, in px; decides whether it opens upward. */
  want?: number;
  align?: "left" | "right";
  className?: string;
  children: ReactNode | ((room: number) => ReactNode);
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    const place = () => {
      const a = anchor.current;
      if (!a) return;
      const r = a.getBoundingClientRect();
      const gap = 12;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const w = Math.min(width === "anchor" ? r.width : width * rem, window.innerWidth - gap * 2);
      const left = Math.max(gap, Math.min(align === "right" ? r.right - w : r.left, window.innerWidth - w - gap));
      const below = window.innerHeight - r.bottom - gap - 6;
      const above = r.top - gap - 6;
      const up = below < Math.min(want, 240) && above > below;
      setPos(up ? { left, bottom: window.innerHeight - r.top + 6, width: w, room: above } : { left, top: r.bottom + 6, width: w, room: below });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, width, want, align]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t) && !panel.current?.contains(t)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, anchor, onClose]);

  if (!open || !pos) return null;
  return createPortal(
    <div
      ref={panel}
      data-popover
      className={`fade fixed z-[90] overflow-hidden rounded-card border border-line-strong bg-surface shadow-[0_16px_40px_-10px_rgb(12_10_9/0.28),0_2px_6px_rgb(12_10_9/0.08)] ${className}`}
      style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width, maxHeight: Math.max(160, pos.room) }}
    >
      {typeof children === "function" ? children(pos.room) : children}
    </div>,
    document.body,
  );
}
