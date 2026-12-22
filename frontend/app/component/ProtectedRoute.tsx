
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function isTokenValid(token: string | null): boolean {
    if (!token) return false;

    try {
        const payload = token.split(".")[1];

        if (!payload) return false;

        const base64 = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const decoded = JSON.parse(
            atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))
        );

        if (!decoded.exp) return false;

        return decoded.exp * 1000 > Date.now();
    } catch {
        return false;
    }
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
        const token = sessionStorage.getItem("access_token");

        const role = (
            sessionStorage.getItem("role") || ""
        ).toUpperCase();

        const companyId = sessionStorage.getItem("companyId");

        const isAdmin = role === "ADMIN";
        const isManager = role === "MANAGER";
        const isStaff = role === "STAFF";

        const isValidRole = isAdmin || isManager || isStaff;

        const isSuperAdminRoute =
            pathname === "/super-admin" ||
            pathname.startsWith("/super-admin/");

        const clearSession = () => {
            sessionStorage.removeItem("access_token");
            sessionStorage.removeItem("role");
            sessionStorage.removeItem("companyId");
            sessionStorage.removeItem("companyName");
            sessionStorage.removeItem("userId");
            sessionStorage.removeItem("userEmail");
            sessionStorage.removeItem("userName");
        };

        // Public forgot-password page
        if (pathname === "/forget-password") {
            setIsChecking(false);
            return;
        }

        // Check token existence and expiry
        if (token && !isTokenValid(token)) {
            clearSession();

            router.replace(
                isSuperAdminRoute
                    ? "/super-admin/login"
                    : "/"
            );

            return;
        }

        // Super admin login
        if (pathname === "/super-admin/login") {
            if (token && isValidRole) {
                if (isAdmin) {
                    router.replace("/super-admin/dashboard");
                    return;
                }

                if (isManager || isStaff) {
                    if (!companyId || !/^[1-9]\d*$/.test(companyId)) {
                        clearSession();
                        setIsChecking(false);
                        return;
                    }

                    router.replace("/dashboard");
                    return;
                }
            }

            setIsChecking(false);
            return;
        }

        // Main login page
        if (pathname === "/") {
            if (token && isValidRole) {
                if (isAdmin) {
                    router.replace("/super-admin/dashboard");
                    return;
                }

                if (isManager || isStaff) {
                    if (!companyId || !/^[1-9]\d*$/.test(companyId)) {
                        clearSession();
                        setIsChecking(false);
                        return;
                    }

                    router.replace("/dashboard");
                    return;
                }
            }

            if (token && !isValidRole) {
                clearSession();
            }

            setIsChecking(false);
            return;
        }

        // No token
        if (!token) {
            clearSession();

            router.replace(
                isSuperAdminRoute
                    ? "/super-admin/login"
                    : "/"
            );

            return;
        }

        // Invalid role
        if (!isValidRole) {
            clearSession();
            router.replace("/");
            return;
        }

        // Admin restrictions
        if (isAdmin) {
            if (!isSuperAdminRoute) {
                router.replace("/super-admin/dashboard");
                return;
            }

            setIsChecking(false);
            return;
        }

        // Manager and staff restrictions
        if (isManager || isStaff) {
            if (!companyId || !/^[1-9]\d*$/.test(companyId)) {
                clearSession();
                router.replace("/");
                return;
            }

            if (isSuperAdminRoute) {
                router.replace("/dashboard");
                return;
            }

            setIsChecking(false);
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
