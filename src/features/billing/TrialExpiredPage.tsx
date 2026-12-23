import { motion } from "framer-motion";
import { ArrowRight, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, PageHeader } from "../../components/ui";

export default function TrialExpiredPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[900px] space-y-6"
    >
      <PageHeader title="Trial expired" />
      <div className="mx-auto max-w-xl rounded-2xl border border-[#E9E8F1] bg-white px-6 py-12 text-center shadow-card dark:border-[#2C1F54] dark:bg-[#110B24]">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
          <Clock3 size={26} />
        </span>
        <h2 className="mt-5 text-xl font-semibold tracking-tight text-[#17152C] dark:text-[#F6F3FF]">
          Your trial has ended
        </h2>
        <p className="mx-auto mt-2.5 max-w-md text-sm leading-6 text-[#8A7EB0] dark:text-[#A99EC9]">
          Contact your workspace administrator to manage access. Your existing data remains safely preserved.
        </p>
        <Link to="/app/billing" className="mt-6 inline-block">
          <Button size="lg">
            Open billing
            <ArrowRight size={15} />
          </Button>
        </Link>
      </div>
    </motion.div>
  );
}
