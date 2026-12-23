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
    "bg-[#6246EA] text-white shadow-sm shadow-[#6246EA]/25 hover:bg-[#4F35CC] focus-visible:ring-[#6246EA]/40",
  secondary:
    "border border-[#E9E8F1] bg-white text-[#17152C] hover:bg-[#F7F7FB] hover:border-[#D4CCFB] dark:border-[#2C1F54] dark:bg-[#110B24] dark:text-[#F6F3FF] dark:hover:bg-[#191136] focus-visible:ring-[#6246EA]/30",
  subtle:
    "bg-[#F3F1FE] text-[#4F35CC] hover:bg-[#E8E4FD] dark:bg-[#6246EA]/15 dark:text-[#C4B8FD] dark:hover:bg-[#6246EA]/25 focus-visible:ring-[#6246EA]/30",
  ghost:
    "text-[#8A7EB0] hover:bg-[#F7F7FB] hover:text-[#17152C] dark:text-[#A99EC9] dark:hover:bg-[#191136] dark:hover:text-[#F6F3FF] focus-visible:ring-[#6246EA]/30",
  danger:
    "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500/40",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 py-1.5 text-xs gap-1.5 rounded-lg",
  md: "min-h-10 px-4 py-2 text-sm gap-2 rounded-lg",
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
  "w-full rounded-lg border border-[#E9E8F1] bg-white px-3.5 py-2.5 text-sm text-[#17152C] outline-none transition placeholder:text-[#9896AA] focus:border-[#6246EA] focus:ring-2 focus:ring-[#6246EA]/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#2C1F54] dark:bg-[#06040D] dark:text-[#F6F3FF] dark:placeholder:text-[#6E6B84] dark:focus:border-[#9B8AFB] dark:focus:ring-[#6246EA]/25";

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
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8A7EB0] dark:text-[#A99EC9]" />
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
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#8A7EB0] hover:text-[#17152C] dark:hover:text-[#F6F3FF]"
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
  neutral: "bg-[#F3F2F8] text-[#4E4C63] border-[#E9E8F1] dark:bg-[#191136] dark:text-[#C4C1D4] dark:border-[#2C1F54]",
  violet: "bg-[#F3F1FE] text-[#4F35CC] border-[#DDD6FE] dark:bg-[#6246EA]/20 dark:text-[#C4B8FD] dark:border-[#6246EA]/35",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  warning: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  error: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  info: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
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
  neutral: "bg-[#8A7EB0]",
  violet: "bg-[#6246EA]",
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
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-[#4E4C63] dark:text-[#C4C1D4]", className)}>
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
        "inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E9E8F1] bg-[#F3F2F8] p-1 dark:border-[#2C1F54] dark:bg-[#110B24]",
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
                ? "text-[#17152C] dark:text-[#F6F3FF]"
                : "text-[#8A7EB0] hover:text-[#17152C] dark:text-[#A99EC9] dark:hover:text-[#F6F3FF]",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-md bg-white shadow-sm dark:bg-[#191136]"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            {typeof tab.count === "number" && (
              <span className="relative z-10 font-mono text-[10px] tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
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
        className={cn("shrink-0 rounded-full object-cover ring-1 ring-[#E9E8F1] dark:ring-[#2C1F54]", sizeClass, className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#6246EA]/15 to-[#9B8AFB]/25 font-semibold text-[#4F35CC] ring-1 ring-[#6246EA]/15 dark:from-[#6246EA]/30 dark:to-[#9B8AFB]/20 dark:text-[#D4CCFB]",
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
        <h1 className="text-2xl font-semibold tracking-tight text-[#17152C] dark:text-[#F6F3FF]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[#8A7EB0] dark:text-[#A99EC9]">{description}</p>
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
}: {
  label: string;
  value: number | string | null | undefined;
  sublabel?: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  tone?: SemanticTone;
  loading?: boolean;
}) {
  const isNumeric = typeof value === "number";
  const animated = useCountUp(isNumeric ? value : null);
  const iconTone: Record<SemanticTone, string> = {
    neutral: "bg-[#F3F2F8] text-[#4E4C63] dark:bg-[#191136] dark:text-[#C4C1D4]",
    violet: "bg-[#F3F1FE] text-[#6246EA] dark:bg-[#6246EA]/20 dark:text-[#9B8AFB]",
    success: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    warning: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    error: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
    info: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
    >
      <TiltSurface
        maxTilt={5}
        className="surface-3d group rounded-xl border border-[#E9E8F1] bg-white p-5 transition duration-200 hover:border-[#D4CCFB] dark:border-[#7C5CFF]/25 dark:bg-[#110B24]/88 dark:hover:border-[#A78BFA]/50"
      >
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#8A7EB0] dark:text-[#A99EC9]">{label}</p>
            {loading ? (
              <div className="mt-3 h-8 w-20 animate-pulse rounded-md bg-[#E9E8F1] dark:bg-[#191136]" />
            ) : (
              <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[#17152C] dark:text-[#F6F3FF]">
                {isNumeric ? animated.toLocaleString() : value ?? "—"}
              </p>
            )}
            {sublabel && (
              <p className="mt-2 truncate text-xs text-[#8A7EB0] dark:text-[#A99EC9]">{sublabel}</p>
            )}
          </div>
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg shadow-sm", iconTone[tone])}>
            <Icon size={17} />
          </span>
        </div>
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
        "surface-3d rounded-xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/22 dark:bg-[#110B24]/86",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E8F1] px-5 py-4 dark:border-[#2C1F54]">
        <div>
          <h3 className="text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#8A7EB0] dark:text-[#A99EC9]">{subtitle}</p>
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D8D6E6] px-6 py-12 text-center dark:border-[#2C1F54]">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#F3F1FE] text-[#6246EA] dark:bg-[#6246EA]/15 dark:text-[#9B8AFB]">
        <Icon size={22} />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-[#8A7EB0] dark:text-[#A99EC9]">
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
          className="h-12 w-full animate-pulse rounded-lg bg-[#EFEFF5] dark:bg-[#191136]"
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
            className="absolute inset-0 bg-[#05030B]/75"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "surface-3d relative z-10 w-full rounded-2xl border border-[#E9E8F1] bg-white p-6 dark:border-[#8B5CF6]/30 dark:bg-[#120C27]",
              maxWidth,
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#17152C] dark:text-[#F6F3FF]">{title}</h2>
                {description && (
                  <p className="mt-1 text-sm leading-5 text-[#8A7EB0] dark:text-[#A99EC9]">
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
        className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#2C1F54] bg-[#17152C] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-elevated transition duration-150 group-hover/tip:opacity-100"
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
              "absolute top-full z-50 mt-2 min-w-[200px] overflow-hidden rounded-xl border border-[#E9E8F1] bg-white p-1.5 shadow-elevated dark:border-[#2C1F54] dark:bg-[#110B24]",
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
          <tr className="border-b border-[#E9E8F1] text-xs font-medium text-[#8A7EB0] dark:border-[#2C1F54] dark:text-[#A99EC9]">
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
        <tbody className="divide-y divide-[#E9E8F1] dark:divide-[#2C1F54]">
          {rows.map((row, idx) => (
            <tr
              key={row.id ?? idx}
              className="transition-colors hover:bg-[#F7F7FB] dark:hover:bg-[#191136]/60"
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
