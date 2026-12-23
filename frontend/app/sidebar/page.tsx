
"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Swal from "sweetalert2";
import "./sidebar.css";

function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();

    const [collapsed, setCollapsed] = useState(false);
    const [sidebarLoaded, setSidebarLoaded] = useState(false);

    const [role, setRole] = useState("");
    const [companyId, setCompanyId] = useState("");
    const [companyName, setCompanyName] = useState("Company");
    const [profileOpen, setProfileOpen] = useState(false);

    const profileRef = useRef<HTMLDivElement>(null);

    // Load saved sidebar state
    useEffect(() => {
        const savedState = localStorage.getItem("bonv_sidebar_collapsed");

        if (savedState !== null) {
            setCollapsed(savedState === "true");
        }

        setSidebarLoaded(true);
    }, []);

    // Save sidebar state whenever it changes
    useEffect(() => {
        if (!sidebarLoaded) return;

        localStorage.setItem(
            "bonv_sidebar_collapsed",
            String(collapsed)
        );
    }, [collapsed, sidebarLoaded]);

    // Load user and company information
    useEffect(() => {
        const userRole = sessionStorage.getItem("role") || "";
        const storedCompanyId = sessionStorage.getItem("companyId") || "";
        const storedCompanyName = sessionStorage.getItem("companyName");

        let name = storedCompanyName || "Company";

        try {
            const user = JSON.parse(sessionStorage.getItem("user") || "{}");

            name =
                storedCompanyName ||
                user.companyName ||
                user.name ||
                "Company";
        } catch {
            name = storedCompanyName || "Company";
        }

        setRole(userRole.toUpperCase());
        setCompanyId(storedCompanyId);
        setCompanyName(name);
    }, []);

    // Update sidebar width
    useEffect(() => {
        document.documentElement.style.setProperty(
            "--sidebar-width",
            collapsed ? "78px" : "265px"
        );

        return () => {
            document.documentElement.style.removeProperty("--sidebar-width");
        };
    }, [collapsed]);

    // Close profile dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                profileRef.current &&
                !profileRef.current.contains(event.target as Node)
            ) {
                setProfileOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    const adminMenuItems = [
        {
            name: "Dashboard",
            icon: "bi-grid-1x2",
            path: "/super-admin/dashboard"
        },
        {
            name: "Companies",
            icon: "bi-buildings",
            path: "/super-admin/companies"
        },
        {
            name: "Plans",
            icon: "bi-file-earmark-binary",
            path: "/super-admin/plans"
        }
    ];

    const userMenuItems = [
        { name: "Overview", icon: "bi-grid-1x2", path: "/dashboard" },
        { name: "Tags", icon: "bi-tags", path: "/tags" },
        { name: "Contacts", icon: "bi-people", path: "/contacts" },
        { name: "Campaigns", icon: "bi-megaphone", path: "/campaign" },
        { name: "Templates", icon: "bi-file-earmark-text", path: "/templates" },
        { name: "Custom Message", icon: "bi-basket", path: "/custom-message" },
        { name: "Inbox", icon: "bi-inbox", path: "/inbox" }
    ];

    const menuItems =
        role === "ADMIN"
            ? adminMenuItems
            : role === "MANAGER" || role === "STAFF"
                ? userMenuItems
                : [];

    const isActive = (path: string) =>
        pathname === path || pathname.startsWith(path + "/");

    const showCompanyProfile = role === "MANAGER" && !!companyId;

    // Logout
    const handleLogout = async () => {
        const result = await Swal.fire({
            title: "Are you sure?",
            text: "Do you really want to logout from your account?",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, Logout",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#899a94",
            reverseButtons: true,
            allowOutsideClick: false
        });

        if (result.isConfirmed) {
            const currentRole = sessionStorage.getItem("role") || "";

            sessionStorage.clear();
            localStorage.removeItem("access_token");

            await Swal.fire({
                title: "Logged Out!",
                text: "You have been successfully logged out.",
                icon: "success",
                confirmButtonColor: "#064e45",
                timer: 1500,
                timerProgressBar: true,
                showConfirmButton: false
            });

            if (currentRole.toUpperCase() === "ADMIN") {
                router.replace("/super-admin/login");
            } else {
                router.replace("/");
            }
        }
    };

    // Prevent showing incorrect width before saved state loads
    if (!sidebarLoaded) {
        return null;
    }

    return (
        <aside className={`sidebar ${collapsed ? "collapsed" : "expanded"}`}>

            {/* Logo and Toggle */}
            <div className={`sidebar-logo ${collapsed ? "logo-collapsed" : "logo-expanded"}`}>

                <div className="bonv-brand">
                    {collapsed ? (
                        <img
                            src="/logo-bonv.png"
                            alt="Bonv Logo"
                            className="bonv-icon-image"
                        />
                    ) : (
                        <img
                            src="/logo-02.png"
                            alt="Bonv"
                            className="bonv-full-image"
                        />
                    )}
                </div>

                <button
                    type="button"
                    className="sidebar-toggle"
                    onClick={() => setCollapsed(prev => !prev)}
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                    <i className={`bi ${collapsed ? "bi-chevron-right" : "bi-chevron-left"}`} />
                </button>
            </div>

            {/* Sidebar Menu */}
            <div className="sidebar-menu">

                {!collapsed && (
                    <p className="sidebar-heading">
                        {role === "ADMIN"
                            ? "SUPER ADMIN"
                            : role === "MANAGER"
                                ? "MANAGER MENU"
                                : role === "STAFF"
                                    ? "STAFF MENU"
                                    : "MENU"}
                    </p>
                )}

                <nav className="sidebar-nav">

                    {menuItems.map(item => (
                        <Link
                            href={item.path}
                            key={item.path}
                            className={`sidebar-link ${isActive(item.path) ? "active" : ""}`}
                            title={collapsed ? item.name : undefined}
                        >
                            <i className={`bi ${item.icon}`} />

                            {!collapsed && (
                                <span className="sidebar-link-text">
                                    {item.name}
                                </span>
                            )}

                            {collapsed && (
                                <span className="sidebar-tooltip">
                                    {item.name}
                                </span>
                            )}
                        </Link>
                    ))}

                </nav>
            </div>

            {/* Sidebar Bottom */}
            <div className="sidebar-bottom">

                {showCompanyProfile ? (

                    <div className="company-profile" ref={profileRef}>

                        <button
                            type="button"
                            className="company-profile-button"
                            onClick={() => setProfileOpen(prev => !prev)}
                        >
                            <span className="company-avatar">
                                {companyName.charAt(0).toUpperCase()}
                            </span>

                            {!collapsed && (
                                <>
                                    <span className="company-profile-info">
                                        <span className="company-profile-name">
                                            {companyName}
                                        </span>

                                        <span className="company-profile-label">
                                            Company Account
                                        </span>
                                    </span>

                                    <i className={`bi ${profileOpen ? "bi-chevron-up" : "bi-chevron-down"}`} />
                                </>
                            )}

                            {collapsed && (
                                <span className="sidebar-tooltip">
                                    {companyName}
                                </span>
                            )}
                        </button>

                        {profileOpen && (
                            <div className={`company-profile-dropdown ${collapsed ? "dropdown-collapsed" : ""}`}>

                                <div className="profile-dropdown-header">

                                    <div className="company-avatar">
                                        {companyName.charAt(0).toUpperCase()}
                                    </div>

                                    <div>
                                        <strong>{companyName}</strong>
                                        <small>Company Account</small>
                                    </div>

                                </div>

                                <div className="profile-dropdown-divider" />

                                <Link
                                    href="/settings"
                                    className="profile-dropdown-item"
                                    onClick={() => setProfileOpen(false)}
                                >
                                    <i className="bi bi-gear" />
                                    Settings
                                </Link>

                                <Link
                                    href="/pricing"
                                    className="profile-dropdown-item"
                                    onClick={() => setProfileOpen(false)}
                                >
                                    <i className="bi bi-credit-card" />
                                    Pricing
                                </Link>

                                <div className="profile-dropdown-divider" />

                                <button
                                    type="button"
                                    className="profile-dropdown-item logout-item"
                                    onClick={() => {
                                        setProfileOpen(false);
                                        handleLogout();
                                    }}
                                >
                                    <i className="bi bi-box-arrow-right" />
                                    Log out
                                </button>

                            </div>
                        )}

                    </div>

                ) : (

                    <button
                        type="button"
                        className="sidebar-logout"
                        onClick={handleLogout}
                        title={collapsed ? "Logout" : undefined}
                    >
                        <i className="bi bi-box-arrow-right" />

                        {!collapsed && (
                            <span className="sidebar-link-text">
                                Logout
                            </span>
                        )}

                        {collapsed && (
                            <span className="sidebar-tooltip">
                                Logout
                            </span>
                        )}
                    </button>

                )}

            </div>

        </aside>
    );
}

export default Sidebar;
