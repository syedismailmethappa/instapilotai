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
        "surface-3d rounded-xl border border-[#F0DCE8] bg-white dark:border-[#E1306C]/22 dark:bg-[#150B1C]/86",
        className,
      )}
    >
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0DCE8] px-5 py-3.5 dark:border-[#341B44]">
          <div>
            <h3 className="text-sm font-semibold text-[#22102B] dark:text-[#FFF7FB]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#825E80] dark:text-[#C9ADC4]">{subtitle}</p>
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
    <label className="block text-xs font-semibold text-[#22102B] dark:text-[#FFF7FB]">
      <span>{label}</span>
      <div className="mt-1.5 font-normal">{children}</div>
      {hint && <span className="mt-1 block text-[11px] font-normal text-[#825E80] dark:text-[#C9ADC4]">{hint}</span>}
    </label>
  );
}

export const inputClass = controlBaseClass;
export const buttonClass =
  "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#C13584] px-4 py-2 text-sm font-medium text-white shadow-sm shadow-[#C13584]/25 transition duration-150 hover:bg-[#833AB4] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C13584]/40 disabled:cursor-not-allowed disabled:opacity-50";
