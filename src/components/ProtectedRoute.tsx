import { Navigate, Outlet } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50">
        <div className="text-center">
          <LoaderCircle
            className="mx-auto animate-spin text-brand-600"
            size={32}
          />
          <p className="mt-3 text-sm font-medium text-slate-500">
            Loading your workspace…
          </p>
        </div>
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}
