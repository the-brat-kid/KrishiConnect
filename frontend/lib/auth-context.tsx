"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import api from "./api";
import { User, BusinessProfile } from "@/types";
import { getPortalHomePath, UserRole } from "./roles";

interface OnboardingPayload {
  role: UserRole;
  full_name: string;
  phone: string;
  business_name?: string;
  state: string;
  district: string;
  address?: string;
  gst_number?: string;
  upi_id?: string;
  specialty?: string;
}

interface AuthContextType {
  user: User | null;
  businessProfile: BusinessProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (data: any) => Promise<void>;
  loginWithOtp: (target: string | { phone?: string; email?: string }, otp: string, name?: string, role?: string, switchRole?: boolean) => Promise<void>;
  loginWithFirebasePhone: (idToken: string, phone: string, name?: string, role?: string, switchRole?: boolean) => Promise<void>;
  loginWithGoogle: (credentialOrToken: string, isAccessToken?: boolean, roleHint?: string, switchRole?: boolean) => Promise<any>;
  demoLogin: (role: UserRole | "trader") => Promise<void>;
  register: (data: any) => Promise<void>;
  completeOnboarding: (data: OnboardingPayload) => Promise<void>;
  refreshUser: () => Promise<any>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const saveSession = (access_token: string, refresh_token: string, userData: any, profileData: any) => {
  if (typeof window === "undefined") return;
  if (access_token) localStorage.setItem("access_token", access_token);
  if (refresh_token) localStorage.setItem("refresh_token", refresh_token);
  if (userData) localStorage.setItem("kc_user", JSON.stringify(userData));
  if (profileData) localStorage.setItem("kc_profile", JSON.stringify(profileData));
};

const clearSession = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("kc_user");
  localStorage.removeItem("kc_profile");
};

const isPublicRoute = (pathname: string): boolean => {
  if (pathname === "/" || pathname === "") return true;
  if (pathname.startsWith("/login") || pathname.startsWith("/register")) return true;
  if (pathname.startsWith("/pay/")) return true;
  if (
    pathname.startsWith("/contact") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/copyright")
  ) {
    return true;
  }
  return false;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const refreshUser = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
    if (!token) return null;
    try {
      const res = await api.get("/auth/me");
      if (res.data?.user) {
        setUser(res.data.user);
        setBusinessProfile(res.data.business_profile);
        saveSession(
          token,
          localStorage.getItem("refresh_token") || "",
          res.data.user,
          res.data.business_profile
        );
      }
      return res.data;
    } catch (error: any) {
      console.warn("Auth refresh notice:", error?.message);
      return null;
    }
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const savedUser = localStorage.getItem("kc_user");
        const savedProfile = localStorage.getItem("kc_profile");
        if (savedUser) setUser(JSON.parse(savedUser));
        if (savedProfile) setBusinessProfile(JSON.parse(savedProfile));
      } catch {}

      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      if (token) {
        try {
          const res = await api.get("/auth/me");
          if (res.data?.user) {
            setUser(res.data.user);
            setBusinessProfile(res.data.business_profile);
            saveSession(
              token,
              localStorage.getItem("refresh_token") || "",
              res.data.user,
              res.data.business_profile
            );
          }
        } catch (error: any) {
          console.warn("Auth check notice:", error?.message);
          if (error?.response?.status === 401 && !localStorage.getItem("refresh_token")) {
            clearSession();
            setUser(null);
            setBusinessProfile(null);
          }
        }
      } else {
        clearSession();
        setUser(null);
        setBusinessProfile(null);
      }
      setIsLoading(false);
    };

    checkAuth();
  }, []);

  useEffect(() => {
    if (isLoading) return;
    const isPublic = isPublicRoute(pathname);

    if (!user && !isPublic) {
      router.push("/login");
      return;
    }

    if (user && user.onboarding_completed === false && !pathname.startsWith("/onboarding")) {
      router.push("/onboarding");
      return;
    }

    if (user && user.onboarding_completed !== false && (pathname.startsWith("/login") || pathname.startsWith("/register") || pathname.startsWith("/onboarding"))) {
      router.push(getPortalHomePath(user, businessProfile));
    }
  }, [user, businessProfile, isLoading, pathname, router]);

  const applySessionAndRedirect = (data: any) => {
    const { access_token, refresh_token, user: userData, business_profile } = data;
    saveSession(access_token, refresh_token, userData, business_profile);
    setUser(userData);
    setBusinessProfile(business_profile);
    router.push(getPortalHomePath(userData, business_profile));
  };

  const login = async (credentials: any) => {
    const res = await api.post("/auth/login", credentials);
    applySessionAndRedirect(res.data);
  };

  const loginWithOtp = async (
    target: string | { phone?: string; email?: string },
    otp: string,
    name?: string,
    role?: string,
    switchRole: boolean = false
  ) => {
    let payload: any = { otp, name, role, switch_role: switchRole };
    if (typeof target === "string") {
      if (target.includes("@")) {
        payload.email = target.trim().toLowerCase();
      } else {
        payload.phone = target.replace(/\D/g, "").slice(-10);
      }
    } else {
      payload = { ...payload, ...target };
    }
    const res = await api.post("/auth/otp/verify", payload);
    applySessionAndRedirect(res.data);
  };

  const loginWithFirebasePhone = async (
    idToken: string,
    phone: string,
    name?: string,
    role?: string,
    switchRole: boolean = false
  ) => {
    const res = await api.post("/auth/firebase/verify", {
      id_token: idToken,
      phone,
      name,
      role,
      switch_role: switchRole,
    });
    applySessionAndRedirect(res.data);
  };

  const loginWithGoogle = async (
    credentialOrToken: string,
    isAccessToken: boolean = false,
    roleHint?: string,
    switchRole: boolean = false
  ) => {
    const payload: any = isAccessToken
      ? { access_token: credentialOrToken }
      : { credential: credentialOrToken };
    if (roleHint) payload.role = roleHint;
    if (switchRole) payload.switch_role = true;
    const res = await api.post("/auth/google", payload);
    applySessionAndRedirect(res.data);
    return res.data;
  };

  const demoLogin = async (role: UserRole | "trader") => {
    const res = await api.post("/auth/demo-login", { role });
    applySessionAndRedirect(res.data);
  };

  const register = async (data: any) => {
    const res = await api.post("/auth/register", data);
    applySessionAndRedirect(res.data);
  };

  const completeOnboarding = async (data: OnboardingPayload) => {
    const res = await api.post("/auth/onboarding", data);
    applySessionAndRedirect(res.data);
  };

  const logout = () => {
    clearSession();
    setUser(null);
    setBusinessProfile(null);
    router.push("/login");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        businessProfile,
        isAuthenticated: !!user,
        isLoading,
        login,
        loginWithOtp,
        loginWithFirebasePhone,
        loginWithGoogle,
        demoLogin,
        register,
        completeOnboarding,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
