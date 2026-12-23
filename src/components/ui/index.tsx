import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Loader2, Search, X } from "lucide-react";
import { TiltSurface } from "../TiltSurface";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/* ---------- Button & IconButton ---------- */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "btn-violet-gradient text-white focus-visible:ring-[#22C55E]/50",
  secondary:
    "border border-[#DCE9E0] bg-white text-[#0F2417] hover:bg-[#F3F8F5] hover:border-[#BBF7D0] dark:border-white/[0.1] dark:bg-[#112218] dark:text-[#F2FAF4] dark:hover:bg-[#162E20] dark:hover:border-white/[0.18] focus-visible:ring-[#22C55E]/30",
  subtle:
    "bg-[#ECFDF3] text-[#15803D] hover:bg-[#DCFCE7] dark:bg-[#22C55E]/18 dark:text-[#D9F99D] dark:hover:bg-[#22C55E]/28 focus-visible:ring-[#22C55E]/30",
  ghost:
    "text-[#69907A] hover:bg-[#F3F8F5] hover:text-[#0F2417] dark:text-[#8CB39B] dark:hover:bg-white/[0.06] dark:hover:text-[#F2FAF4] focus-visible:ring-[#22C55E]/30",
  danger:
    "bg-[#F94318] text-white hover:bg-[#E13811] focus-visible:ring-[#F94318]/40",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 py-1.5 text-xs gap-1.5 rounded-xl",
  md: "min-h-10 px-4 py-2 text-sm gap-2 rounded-xl",
  lg: "min-h-11 px-5 py-2.5 text-sm gap-2 rounded-xl",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 size={size === "sm" ? 13 : 15} className="animate-spin" />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  label: string;
}

export function IconButton({
  className,
  variant = "ghost",
  size = "md",
  label,
  type = "button",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg transition duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        size === "sm" ? "h-8 w-8" : "h-9 w-9",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------- Inputs ---------- */
export const controlBaseClass =
  "w-full rounded-lg border border-[#DCE9E0] bg-white px-3.5 py-2.5 text-sm text-[#0F2417] outline-none transition placeholder:text-[#6E8E7B] focus:border-[#16A34A] focus:ring-2 focus:ring-[#16A34A]/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#1E3A2A] dark:bg-[#040B07] dark:text-[#F2FAF4] dark:placeholder:text-[#587765] dark:focus:border-[#4ADE80] dark:focus:ring-[#16A34A]/25";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn(controlBaseClass, className)} {...props} />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(controlBaseClass, "resize-y", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(controlBaseClass, "cursor-pointer", className)} {...props}>
      {children}
    </select>
  ),
);
Select.displayName = "Select";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#69907A] dark:text-[#8CB39B]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(controlBaseClass, "pl-9 pr-8 py-2")}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#69907A] hover:text-[#0F2417] dark:hover:text-[#F2FAF4]"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

/* ---------- Badge & StatusIndicator ---------- */
type SemanticTone = "neutral" | "violet" | "success" | "warning" | "error" | "info";

const BADGE_TONES: Record<SemanticTone, string> = {
  neutral: "bg-[#EDF5F0] text-[#2F4A3B] border-[#DCE9E0] dark:bg-white/[0.06] dark:text-[#B8D6C3] dark:border-white/[0.1]",
  violet: "bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0] dark:bg-[#22C55E]/22 dark:text-[#DCFCE7] dark:border-[#4ADE80]/40",
  success: "bg-lime-100 text-lime-900 border-lime-300 dark:bg-[#A3E635]/20 dark:text-[#BEF264] dark:border-[#A3E635]/40",
  warning: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/18 dark:text-amber-300 dark:border-amber-400/35",
  error: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-[#F94318]/22 dark:text-[#FF957B] dark:border-[#F94318]/45",
  info: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/18 dark:text-sky-300 dark:border-sky-400/35",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: SemanticTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium",
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const DOT_COLORS: Record<SemanticTone, string> = {
  neutral: "bg-[#69907A]",
  violet: "bg-[#16A34A]",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  error: "bg-rose-500",
  info: "bg-sky-500",
};

export function StatusIndicator({
  label,
  tone = "neutral",
  className,
}: {
  label: string;
  tone?: SemanticTone;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-[#2F4A3B] dark:text-[#A5C4B0]", className)}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_COLORS[tone])} aria-hidden="true" />
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}

/* ---------- Tabs (Animated layoutId) ---------- */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  layoutId = "tabs-indicator",
  className,
}: {
  tabs: ReadonlyArray<{ id: T; label: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#DCE9E0] bg-[#EDF5F0] p-1 dark:border-[#1E3A2A] dark:bg-[#0B1710]",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              isActive
                ? "text-[#0F2417] dark:text-[#F2FAF4]"
                : "text-[#69907A] hover:text-[#0F2417] dark:text-[#8CB39B] dark:hover:text-[#F2FAF4]",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-md bg-white shadow-sm dark:bg-[#112218]"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            {typeof tab.count === "number" && (
              <span className="relative z-10 font-mono text-[10px] tabular-nums text-[#69907A] dark:text-[#8CB39B]">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Avatar ---------- */
export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name?: string | null;
  src?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const label = (name || "U").replace(/^@/, "").trim();
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  const sizeClass = size === "sm" ? "h-7 w-7 text-[11px]" : size === "lg" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name || "Avatar"}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn("shrink-0 rounded-full object-cover ring-1 ring-[#DCE9E0] dark:ring-[#1E3A2A]", sizeClass, className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#16A34A]/15 to-[#4ADE80]/25 font-semibold text-[#15803D] ring-1 ring-[#16A34A]/15 dark:from-[#16A34A]/30 dark:to-[#4ADE80]/20 dark:text-[#BBF7D0]",
        sizeClass,
        className,
      )}
    >
      {initials || "U"}
    </span>
  );
}

/* ---------- PageHeader ---------- */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F2417] dark:text-[#F2FAF4]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[#69907A] dark:text-[#8CB39B]">{description}</p>
        )}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/* ---------- StatCard with smooth count-up ---------- */
function useCountUp(target: number | null, duration = 600) {
  const [val, setVal] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    if (target === null || Number.isNaN(target)) return;
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setVal(target);
      prevRef.current = target;
      return;
    }
    const start = prevRef.current;
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(start + (target - start) * eased));
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        prevRef.current = target;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return val;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "violet",
  loading,
  trendBadge,
}: {
  label: string;
  value: number | string | null | undefined;
  sublabel?: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  tone?: SemanticTone;
  loading?: boolean;
  trendBadge?: { label: string; direction: "up" | "down" | "neutral" };
}) {
  const isNumeric = typeof value === "number";
  const animated = useCountUp(isNumeric ? value : null);
  const iconTone: Record<SemanticTone, string> = {
    neutral: "border-[#DCE9E0] bg-[#EDF5F0] text-[#2F4A3B] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#C9DDD0]",
    violet: "border-[#BBF7D0] bg-[#ECFDF3] text-[#16A34A] dark:border-[#4ADE80]/30 dark:bg-[#22C55E]/15 dark:text-[#A3E635]",
    success: "border-lime-300 bg-lime-100 text-lime-900 dark:border-[#A3E635]/30 dark:bg-[#A3E635]/12 dark:text-[#A3E635]",
    warning: "border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-300",
    error: "border-orange-200 bg-orange-50 text-[#F94318] dark:border-[#F94318]/35 dark:bg-[#F94318]/15 dark:text-[#FF7B5C]",
    info: "border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-400/30 dark:bg-sky-500/12 dark:text-sky-300",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
    >
      <TiltSurface
        maxTilt={4}
        className="obsidian-card group rounded-[20px] border p-5 transition duration-200 hover:border-[#22C55E]/45 dark:hover:border-[#84CC16]/45"
      >
        <div className="relative z-10 flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium text-[#3E5C4B] dark:text-[#B3D1BE]">{label}</p>
          <span
            className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-full border transition-transform duration-200 group-hover:scale-105",
              iconTone[tone],
            )}
          >
            <Icon size={16} />
          </span>
        </div>

        <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2.5">
          {loading ? (
            <div className="h-9 w-24 animate-pulse rounded-lg bg-[#DCE9E0] dark:bg-white/[0.08]" />
          ) : (
            <p className="text-[32px] font-semibold leading-none tracking-tight tabular-nums text-[#0F2417] dark:text-white">
              {isNumeric ? animated.toLocaleString() : value ?? "—"}
            </p>
          )}
          {!loading && trendBadge && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none tabular-nums",
                trendBadge.direction === "up"
                  ? "badge-lime"
                  : trendBadge.direction === "down"
                    ? "badge-coral"
                    : "bg-[#E8F2EC] text-[#2F4A3B] dark:bg-white/[0.1] dark:text-[#CBE0D2]",
              )}
            >
              {trendBadge.direction === "up" && <span aria-hidden="true">↗</span>}
              {trendBadge.direction === "down" && <span aria-hidden="true">↘</span>}
              <span>{trendBadge.label}</span>
            </span>
          )}
        </div>

        {sublabel && (
          <p className="relative z-10 mt-2.5 truncate text-xs text-[#5B7A67] dark:text-[#7FA68F]">
            {sublabel}
          </p>
        )}
      </TiltSurface>
    </motion.div>
  );
}

/* ---------- ChartCard ---------- */
export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "obsidian-card rounded-[22px] border",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE9E0] px-5 py-4 dark:border-white/[0.06]">
        <div>
          <h3 className="text-[15px] font-semibold text-[#0F2417] dark:text-white">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#5B7A67] dark:text-[#7FA68F]">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#C5DACD] px-6 py-12 text-center dark:border-[#1E3A2A]">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#ECFDF3] text-[#16A34A] dark:bg-[#16A34A]/15 dark:text-[#4ADE80]">
        <Icon size={22} />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-[#69907A] dark:text-[#8CB39B]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------- LoadingSkeleton ---------- */
export function LoadingSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full animate-pulse rounded-lg bg-[#E8F2EC] dark:bg-[#112218]"
          style={{ opacity: 1 - i * 0.14 }}
        />
      ))}
    </div>
  );
}

/* ---------- Modal & ConfirmationDialog ---------- */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <motion.button
            type="button"
            aria-label="Close dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#030805]/75"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "surface-3d relative z-10 w-full rounded-2xl border border-[#DCE9E0] bg-white p-6 dark:border-[#22C55E]/30 dark:bg-[#0C1D13]",
              maxWidth,
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F2417] dark:text-[#F2FAF4]">{title}</h2>
                {description && (
                  <p className="mt-1 text-sm leading-5 text-[#69907A] dark:text-[#8CB39B]">
                    {description}
                  </p>
                )}
              </div>
              <IconButton label="Close" size="sm" onClick={onClose}>
                <X size={16} />
              </IconButton>
            </div>
            {children && <div className="mt-4">{children}</div>}
            {footer && <div className="mt-6 flex items-center justify-end gap-2">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  danger = true,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}

/* ---------- Tooltip ---------- */
export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#1E3A2A] bg-[#0F2417] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-elevated transition duration-150 group-hover/tip:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

/* ---------- Dropdown ---------- */
export function Dropdown({
  trigger,
  children,
  align = "right",
}: {
  trigger: (open: boolean) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <div onClick={() => setOpen((prev) => !prev)}>{trigger(open)}</div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "absolute top-full z-50 mt-2 min-w-[200px] overflow-hidden rounded-xl border border-[#DCE9E0] bg-white p-1.5 shadow-elevated dark:border-[#1E3A2A] dark:bg-[#0B1710]",
              align === "right" ? "right-0" : "left-0",
            )}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- DataTable ---------- */
export function DataTable<T extends { id?: string | number }>({
  columns,
  rows,
  empty,
}: {
  columns: { key: string; header: string; align?: "left" | "right"; render: (row: T) => React.ReactNode }[];
  rows: T[];
  empty?: React.ReactNode;
}) {
  if (!rows.length && empty) return <>{empty}</>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[540px] text-left text-sm">
        <thead>
          <tr className="border-b border-[#DCE9E0] text-xs font-medium text-[#69907A] dark:border-[#1E3A2A] dark:text-[#8CB39B]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn("pb-3 font-medium", col.align === "right" && "text-right")}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#DCE9E0] dark:divide-[#1E3A2A]">
          {rows.map((row, idx) => (
            <tr
              key={row.id ?? idx}
              className="transition-colors hover:bg-[#F3F8F5] dark:hover:bg-[#112218]/60"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn("py-3.5", col.align === "right" && "text-right")}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
