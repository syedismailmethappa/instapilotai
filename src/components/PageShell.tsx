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
        "surface-3d rounded-xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/22 dark:bg-[#110B24]/86",
        className,
      )}
    >
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9E8F1] px-5 py-3.5 dark:border-[#2C1F54]">
          <div>
            <h3 className="text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#8A7EB0] dark:text-[#A99EC9]">{subtitle}</p>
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
    <label className="block text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
      <span>{label}</span>
      <div className="mt-1.5 font-normal">{children}</div>
      {hint && <span className="mt-1 block text-[11px] font-normal text-[#8A7EB0] dark:text-[#A99EC9]">{hint}</span>}
    </label>
  );
}

export const inputClass = controlBaseClass;
export const buttonClass =
  "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#6246EA] px-4 py-2 text-sm font-medium text-white shadow-sm shadow-[#6246EA]/25 transition duration-150 hover:bg-[#4F35CC] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6246EA]/40 disabled:cursor-not-allowed disabled:opacity-50";
