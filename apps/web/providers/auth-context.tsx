"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import type {
  IUser,
  ILoginInput,
  ICreateUserInput,
  IRegisterResult,
  IVerifyEmailInput,
} from "@condo-app/shared-types";
import {
  loginService,
  registerService,
  verifyEmailService,
  logoutService,
  getMeService,
} from "@/services/auth";
import { switchActiveCondominium } from "@/services/users";

interface AuthContextType {
  user: IUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (data: ILoginInput) => Promise<void>;
  register: (data: ICreateUserInput) => Promise<IRegisterResult>;
  verifyEmail: (data: IVerifyEmailInput) => Promise<void>;
  logout: () => void;
  updateUser: (data: Partial<IUser>) => void;
  /** Troca o condomínio ativo e devolve o usuário já com o novo escopo. */
  switchCondominium: (condominiumId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isProtectedRoute = pathname?.startsWith("/dashboard") ?? false;
  const [user, setUser] = useState<IUser | null>(null);
  const [isLoading, setIsLoading] = useState(isProtectedRoute);

  useEffect(() => {
    // Rotas públicas (landing, login, cadastro...) não devem disparar
    // GET /users/me: o 401 resultante acionaria o redirect global de sessão.
    if (!isProtectedRoute) return;

    let active = true;

    getMeService()
      .then((data) => {
        if (active) setUser(data);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isProtectedRoute]);

  const login = useCallback(async (data: ILoginInput) => {
    const response = await loginService(data);
    setUser(response.user);
  }, []);

  const register = useCallback(async (data: ICreateUserInput) => {
    // Confirmação de e-mail habilitada: o register não abre sessão.
    return registerService(data);
  }, []);

  const verifyEmail = useCallback(async (data: IVerifyEmailInput) => {
    const response = await verifyEmailService(data);
    setUser(response.user);
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    logoutService();
  }, []);

  const updateUser = useCallback((data: Partial<IUser>) => {
    setUser((prev) => (prev ? { ...prev, ...data } : prev));
  }, []);

  const switchCondominium = useCallback(async (condominiumId: string) => {
    // O usuário devolvido já vem com `role` e `membershipStatus` resolvidos
    // para o novo condomínio; recomputar localmente duplicaria a regra de
    // precedência que mora no backend.
    const updated = await switchActiveCondominium(condominiumId);
    setUser(updated);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        verifyEmail,
        logout,
        updateUser,
        switchCondominium,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}