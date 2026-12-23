import { createContext, useContext, useEffect, useMemo, useState } from "react";
import api, { setAccessToken } from "../services/api";

export type User = {
  id: string;
  email: string;
  display_name: string;
  avatar_url?: string | null;
  email_verified_at: string | null;
  active_organization: string | null;
  active_organization_name?: string | null;
  role?: string;
  is_staff: boolean;
};

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    organization_name: string;
    display_name?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const { data } = await api.get("/auth/me/");
    setUser(data);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const { data } = await api.post("/auth/token/refresh/", {});
        if (data?.access) {
          setAccessToken(data.access);
          if (data.user && active) {
            setUser(data.user);
            setLoading(false);
            return;
          }
          const me = await api.get("/auth/me/");
          if (active) {
            setUser(me.data);
            setLoading(false);
            return;
          }
        }
      } catch {
        setAccessToken(null);
      }

      if (active) {
        setUser(null);
        setLoading(false);
      }
    }

    bootstrap();

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      login: async (email, password) => {
        const { data } = await api.post("/auth/login/", { email, password });
        setAccessToken(data.access);
        setUser(data.user);
      },
      register: async (payload) => {
        const { data } = await api.post("/auth/register/", payload);
        setAccessToken(data.access);
        setUser(data.user);
      },
      logout: async () => {
        try {
          await api.post("/auth/logout/", {});
        } finally {
          setAccessToken(null);
          setUser(null);
        }
      },
      refreshUser,
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
