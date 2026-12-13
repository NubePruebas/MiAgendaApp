import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AuthSession, AuthUser } from "@miagendaapp/shared";
import { api } from "./api";

export type RegisterInput = {
  businessName: string;
  ownerName: string;
  email: string;
  password: string;
  phone?: string;
};

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  demoLogin: () => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh(): Promise<void> {
    try {
      const data = await api.get<AuthSession>("/auth/session");
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function login(email: string, password: string): Promise<AuthUser> {
    const logged = await api.post<AuthUser>("/auth/login", { email, password });
    setUser(logged);
    return logged;
  }

  async function demoLogin(): Promise<AuthUser> {
    const logged = await api.post<AuthUser>("/auth/demo");
    setUser(logged);
    return logged;
  }

  async function register(input: RegisterInput): Promise<void> {
    const created = await api.post<AuthUser>("/auth/register", input);
    setUser(created);
  }

  async function logout(): Promise<void> {
    await api.post("/auth/logout");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, refresh, login, demoLogin, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider.");
  return context;
}
