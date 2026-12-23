import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { PageHeader, cn, controlBaseClass } from "./ui";

export default function PageShell({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader title={title} description={description} action={action} />
      {children}
    </motion.div>
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "surface-3d rounded-xl border border-[#DCE9E0] bg-white dark:border-[#22C55E]/22 dark:bg-[#0B1710]/86",
        className,
      )}
    >
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE9E0] px-5 py-3.5 dark:border-[#1E3A2A]">
          <div>
            <h3 className="text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#69907A] dark:text-[#8CB39B]">{subtitle}</p>
            )}
          </div>
          {action}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-xs font-semibold text-[#0F2417] dark:text-[#F2FAF4]">
      <span>{label}</span>
      <div className="mt-1.5 font-normal">{children}</div>
      {hint && <span className="mt-1 block text-[11px] font-normal text-[#69907A] dark:text-[#8CB39B]">{hint}</span>}
    </label>
  );
}

export const inputClass = controlBaseClass;
export const buttonClass =
  "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-medium text-white shadow-sm shadow-[#16A34A]/25 transition duration-150 hover:bg-[#15803D] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]/40 disabled:cursor-not-allowed disabled:opacity-50";
