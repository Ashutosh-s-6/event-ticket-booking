import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, api, errorMessage, sessionExpired } from "../../api/client";
import type { User } from "../../types";

type Credentials = { email: string; password: string };
type Session = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; user: User | null };
type SessionContext = {
  state: Session;
  retry: () => void;
  signIn: (input: Credentials) => Promise<void>;
  register: (input: Credentials) => Promise<User>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContext | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Session>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api<User>("/api/auth/me", { signal: controller.signal }).then(
      (user) => { if (!controller.signal.aborted) setState({ status: "ready", user }); },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) setState({ status: "ready", user: null });
        else setState({ status: "error", message: errorMessage(error) });
      },
    );
    const expire = () => setState({ status: "ready", user: null });
    window.addEventListener(sessionExpired, expire);
    return () => {
      controller.abort();
      window.removeEventListener(sessionExpired, expire);
    };
  }, [attempt]);

  return (
    <SessionContext.Provider value={{
      state,
      retry: () => { setState({ status: "loading" }); setAttempt((value) => value + 1); },
      async signIn(body) {
        const user = await api<User>("/api/auth/login", { method: "POST", body });
        setState({ status: "ready", user });
      },
      register: (body) => api<User>("/api/auth/register", { method: "POST", body }),
      async signOut() {
        try {
          await api<void>("/api/auth/logout", { method: "POST" });
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 401)) throw error;
        }
        setState({ status: "ready", user: null });
      },
    }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("A session provider is required.");
  return context;
}
