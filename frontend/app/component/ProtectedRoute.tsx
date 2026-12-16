
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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

        if (pathname === "/forget-password") {
            setIsChecking(false);
            return;
        }

        if (pathname === "/super-admin/login") {
            if (token && isValidRole) {
                if (isAdmin) {
                    router.replace("/super-admin/dashboard");
                } else if (isManager || isStaff) {
                    if (!companyId || !/^[1-9]\d*$/.test(companyId)) {
                        sessionStorage.clear();
                        setIsChecking(false);
                        return;
                    }

                    router.replace("/dashboard");
                }
                return;
            }

            setIsChecking(false);
            return;
        }

        if (pathname === "/") {
            if (token && isValidRole) {
                if (isAdmin) {
                    router.replace("/super-admin/dashboard");
                    return;
                }

                if (isManager || isStaff) {
                    if (!companyId || !/^[1-9]\d*$/.test(companyId)) {
                        sessionStorage.clear();
                        setIsChecking(false);
                        return;
                    }

                    router.replace("/dashboard");
                    return;
                }
            }

            if (token && !isValidRole) {
                sessionStorage.clear();
            }

            setIsChecking(false);
            return;
        }

        if (!token) {
            sessionStorage.clear();

            router.replace(
                isSuperAdminRoute
                    ? "/super-admin/login"
                    : "/"
            );
            return;
        }

        if (!isValidRole) {
            sessionStorage.clear();
            router.replace("/");
            return;
        }

        if (isAdmin) {
            if (!isSuperAdminRoute) {
                router.replace("/super-admin/dashboard");
                return;
            }

            setIsChecking(false);
            return;
        }

        if (isManager || isStaff) {
            if (!companyId || !/^[1-9]\d*$/.test(companyId)) {
                sessionStorage.clear();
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
