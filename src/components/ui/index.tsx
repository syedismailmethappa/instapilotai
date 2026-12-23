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
    "btn-violet-gradient text-white focus-visible:ring-[#E1306C]/50",
  secondary:
    "border border-[#F0DCE8] bg-white text-[#22102B] hover:bg-[#FBF2F7] hover:border-[#F5C6DE] dark:border-white/[0.1] dark:bg-[#1E1028] dark:text-[#FFF7FB] dark:hover:bg-[#261433] dark:hover:border-white/[0.18] focus-visible:ring-[#E1306C]/30",
  subtle:
    "bg-[#FCEAF4] text-[#833AB4] hover:bg-[#FAD9EC] dark:bg-[#E1306C]/18 dark:text-[#FFE0A3] dark:hover:bg-[#E1306C]/28 focus-visible:ring-[#E1306C]/30",
  ghost:
    "text-[#825E80] hover:bg-[#FBF2F7] hover:text-[#22102B] dark:text-[#C9ADC4] dark:hover:bg-white/[0.06] dark:hover:text-[#FFF7FB] focus-visible:ring-[#E1306C]/30",
  danger:
    "bg-[#E1306C] text-white hover:bg-[#C9245B] focus-visible:ring-[#E1306C]/40",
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
  "w-full rounded-lg border border-[#F0DCE8] bg-white px-3.5 py-2.5 text-sm text-[#22102B] outline-none transition placeholder:text-[#8C6A88] focus:border-[#C13584] focus:ring-2 focus:ring-[#C13584]/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#341B44] dark:bg-[#0B050F] dark:text-[#FFF7FB] dark:placeholder:text-[#7A5978] dark:focus:border-[#F77737] dark:focus:ring-[#C13584]/25";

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
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#825E80] dark:text-[#C9ADC4]" />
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
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#825E80] hover:text-[#22102B] dark:hover:text-[#FFF7FB]"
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
  neutral: "bg-[#F8ECF3] text-[#4C2C52] border-[#F0DCE8] dark:bg-white/[0.06] dark:text-[#E8D2E5] dark:border-white/[0.1]",
  violet: "bg-[#FCEAF4] text-[#833AB4] border-[#F5C6DE] dark:bg-[#E1306C]/22 dark:text-[#FAD9EC] dark:border-[#F77737]/40",
  success: "bg-[#FFF1D6] text-[#6E3B00] border-[#FCAF45]/55 dark:bg-[#FCAF45]/20 dark:text-[#FFD280] dark:border-[#FCAF45]/40",
  warning: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/18 dark:text-amber-300 dark:border-amber-400/35",
  error: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-[#E1306C]/22 dark:text-[#FFA0BE] dark:border-[#E1306C]/45",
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
  neutral: "bg-[#825E80]",
  violet: "bg-[#C13584]",
  success: "bg-[#FFF2F7]0",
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
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-[#4C2C52] dark:text-[#DFC4DB]", className)}>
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
        "inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#F0DCE8] bg-[#F8ECF3] p-1 dark:border-[#341B44] dark:bg-[#150B1C]",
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
                ? "text-[#22102B] dark:text-[#FFF7FB]"
                : "text-[#825E80] hover:text-[#22102B] dark:text-[#C9ADC4] dark:hover:text-[#FFF7FB]",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-md bg-white shadow-sm dark:bg-[#1E1028]"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            {typeof tab.count === "number" && (
              <span className="relative z-10 font-mono text-[10px] tabular-nums text-[#825E80] dark:text-[#C9ADC4]">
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
        className={cn("shrink-0 rounded-full object-cover ring-1 ring-[#F0DCE8] dark:ring-[#341B44]", sizeClass, className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#833AB4]/15 via-[#E1306C]/20 to-[#FCAF45]/30 font-semibold text-[#833AB4] ring-1 ring-[#E1306C]/20 dark:from-[#833AB4]/40 dark:via-[#E1306C]/30 dark:to-[#FCAF45]/30 dark:text-[#FFE0A3]",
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
        <h1 className="text-2xl font-semibold tracking-tight text-[#22102B] dark:text-[#FFF7FB]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[#825E80] dark:text-[#C9ADC4]">{description}</p>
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
    neutral: "border-[#F0DCE8] bg-[#F8ECF3] text-[#4C2C52] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#EBD4E2]",
    violet: "border-[#F5C6DE] bg-[#FCEAF4] text-[#C13584] dark:border-[#F77737]/30 dark:bg-[#E1306C]/15 dark:text-[#FCAF45]",
    success: "border-[#FCAF45]/55 bg-[#FFF1D6] text-[#6E3B00] dark:border-[#FCAF45]/30 dark:bg-[#FCAF45]/12 dark:text-[#FCAF45]",
    warning: "border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-300",
    error: "border-orange-200 bg-orange-50 text-[#E1306C] dark:border-[#E1306C]/35 dark:bg-[#E1306C]/15 dark:text-[#FF8AB0]",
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
        className="obsidian-card group rounded-[20px] border p-5 transition duration-200 hover:border-[#E1306C]/45 dark:hover:border-[#F77737]/45"
      >
        <div className="relative z-10 flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium text-[#593A5C] dark:text-[#E8D2E5]">{label}</p>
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
            <div className="h-9 w-24 animate-pulse rounded-lg bg-[#F0DCE8] dark:bg-white/[0.08]" />
          ) : (
            <p className="text-[32px] font-semibold leading-none tracking-tight tabular-nums text-[#22102B] dark:text-white">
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
                    : "bg-[#F7EBF2] text-[#4C2C52] dark:bg-white/[0.1] dark:text-[#EBD4E2]",
              )}
            >
              {trendBadge.direction === "up" && <span aria-hidden="true">↗</span>}
              {trendBadge.direction === "down" && <span aria-hidden="true">↘</span>}
              <span>{trendBadge.label}</span>
            </span>
          )}
        </div>

        {sublabel && (
          <p className="relative z-10 mt-2.5 truncate text-xs text-[#765474] dark:text-[#B492B0]">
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0DCE8] px-5 py-4 dark:border-white/[0.06]">
        <div>
          <h3 className="text-[15px] font-semibold text-[#22102B] dark:text-white">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#765474] dark:text-[#B492B0]">{subtitle}</p>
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E8CADA] px-6 py-12 text-center dark:border-[#341B44]">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#FCEAF4] text-[#C13584] dark:bg-[#C13584]/15 dark:text-[#F77737]">
        <Icon size={22} />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-[#22102B] dark:text-[#FFF7FB]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-[#825E80] dark:text-[#C9ADC4]">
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
          className="h-12 w-full animate-pulse rounded-lg bg-[#F7EBF2] dark:bg-[#1E1028]"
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
            className="absolute inset-0 bg-[#08030B]/75"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "surface-3d relative z-10 w-full rounded-2xl border border-[#F0DCE8] bg-white p-6 dark:border-[#E1306C]/30 dark:bg-[#190D22]",
              maxWidth,
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#22102B] dark:text-[#FFF7FB]">{title}</h2>
                {description && (
                  <p className="mt-1 text-sm leading-5 text-[#825E80] dark:text-[#C9ADC4]">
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
        className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#341B44] bg-[#22102B] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-elevated transition duration-150 group-hover/tip:opacity-100"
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
              "absolute top-full z-50 mt-2 min-w-[200px] overflow-hidden rounded-xl border border-[#F0DCE8] bg-white p-1.5 shadow-elevated dark:border-[#341B44] dark:bg-[#150B1C]",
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
          <tr className="border-b border-[#F0DCE8] text-xs font-medium text-[#825E80] dark:border-[#341B44] dark:text-[#C9ADC4]">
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
        <tbody className="divide-y divide-[#F0DCE8] dark:divide-[#341B44]">
          {rows.map((row, idx) => (
            <tr
              key={row.id ?? idx}
              className="transition-colors hover:bg-[#FBF2F7] dark:hover:bg-[#1E1028]/60"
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
