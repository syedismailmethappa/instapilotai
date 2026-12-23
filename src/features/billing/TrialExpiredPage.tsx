import { ArrowRight, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";
import PageShell, { Card } from "../../components/PageShell";

export default function TrialExpiredPage() {
  return (
    <PageShell title="Trial expired">
      <Card className="mx-auto max-w-xl text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <Clock3 size={28} />
        </span>
        <h2 className="mt-5 text-2xl font-bold">Your trial has ended</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">
          Contact your workspace administrator to manage access. Your existing data remains safely preserved.
        </p>
        <Link className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/20" to="/app/billing">
          Open billing
          <ArrowRight size={16} />
        </Link>
      </Card>
    </PageShell>
  );
}
