import React, { useCallback, useRef } from "react";

interface TiltSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  maxTilt?: number;
  sheen?: boolean;
  children: React.ReactNode;
}

export function TiltSurface({
  maxTilt = 4.2,
  sheen = true,
  className = "",
  children,
  onMouseMove,
  onMouseLeave,
  ...props
}: TiltSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseMove?.(e);
      const el = ref.current;
      if (!el) return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
      const rx = (0.5 - py) * maxTilt * 2;
      const ry = (px - 0.5) * maxTilt * 2;
      el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
      if (sheen) {
        el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        el.style.setProperty("--sheen-opacity", "1");
      }
    },
    [maxTilt, sheen, onMouseMove],
  );

  const handleLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseLeave?.(e);
      const el = ref.current;
      if (!el) return;
      el.style.transform = "perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)";
      if (sheen) {
        el.style.setProperty("--sheen-opacity", "0");
      }
    },
    [sheen, onMouseLeave],
  );

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`tilt-3d relative ${className}`}
      {...props}
    >
      {sheen && (
        <span
          aria-hidden="true"
          className="tilt-sheen pointer-events-none absolute inset-0 rounded-[inherit]"
        />
      )}
      {children}
    </div>
  );
}
