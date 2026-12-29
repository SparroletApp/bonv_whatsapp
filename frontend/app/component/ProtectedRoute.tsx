"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function isTokenValid(token: string | null): boolean {
    if (!token) return false;

    try {
        const parts = token.split(".");

        if (parts.length !== 3) return false;

        const base64 = parts[1]
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const decoded = JSON.parse(
            atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))
        );

        if (!decoded.sub) return false;

        if (typeof decoded.exp === "number") {
            return decoded.exp * 1000 > Date.now();
        }

        return true;
    } catch {
        return false;
    }
}

function clearSession() {
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem("role");
    sessionStorage.removeItem("companyId");
    sessionStorage.removeItem("companyName");
    sessionStorage.removeItem("userId");
    sessionStorage.removeItem("userEmail");
    sessionStorage.removeItem("userName");
}

export default function ProtectedRoute({
    children,
}: {
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const router = useRouter();

    const [isChecking, setIsChecking] = useState(true);

    useEffect(() => {
        if (pathname === "/forget-password") {
            setIsChecking(false);
            return;
        }

        const token = sessionStorage.getItem("access_token");

        const role = (
            sessionStorage.getItem("role") || ""
        ).toUpperCase();

        const companyId = sessionStorage.getItem("companyId");

        const isAdmin = role === "ADMIN";
        const isCompanyUser = role === "MANAGER" || role === "STAFF";
        const hasCompanyId = /^[1-9]\d*$/.test(companyId || "");

        const isLoginPage =
            pathname === "/" || pathname === "/super-admin/login";

        const isSuperAdminRoute =
            pathname === "/super-admin" ||
            pathname.startsWith("/super-admin/");

        const loginPath = isSuperAdminRoute ? "/super-admin/login" : "/";

        const hasValidSession =
            isTokenValid(token) &&
            (isAdmin || (isCompanyUser && hasCompanyId));

        if (!hasValidSession) {
            clearSession();

            if (isLoginPage) {
                setIsChecking(false);
            } else {
                router.replace(loginPath);
            }

            return;
        }

        if (isLoginPage) {
            router.replace(
                isAdmin ? "/super-admin/dashboard" : "/dashboard"
            );
            return;
        }

        if (isAdmin && !isSuperAdminRoute) {
            router.replace("/super-admin/dashboard");
            return;
        }

        if (isCompanyUser && isSuperAdminRoute) {
            router.replace("/dashboard");
            return;
        }

        setIsChecking(false);
    }, [pathname, router]);

    if (isChecking) {
        return (
            <div className="route-loader">
                <div className="users-loader"></div>
                <p>Checking authentication...</p>
            </div>
        );
    }

    return <>{children}</>;
}