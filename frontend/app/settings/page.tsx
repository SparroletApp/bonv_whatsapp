
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";

import "./settings.css";

import userService, {
    type UserResponseDto,
} from "@/app/apiservice/userservice";

import AddUser from "./add-user/page";
import EditUser from "./edit-user/page";

function Settings() {
    const [companyId, setCompanyId] = useState<number | null>(null);
    const [users, setUsers] = useState<UserResponseDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [showAdd, setShowAdd] = useState(false);
    const [selectedUser, setSelectedUser] =
        useState<UserResponseDto | null>(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const Toast = Swal.mixin({
        toast: true,
        position: "top-end",
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
    });

    const getErrorMessage = (error: unknown): string => {
        const err = error as {
            response?: {
                data?: {
                    message?: string;
                    error?: string;
                };
                status?: number;
            };
            message?: string;
        };

        return (
            err.response?.data?.message ||
            err.response?.data?.error ||
            err.message ||
            "Something went wrong"
        );
    };

    const fetchUsers = useCallback(async (id: number) => {
        try {
            setLoading(true);

            const response = await userService.getUsersByCompanyId({
                companyId: id,
            });

            setUsers(Array.isArray(response) ? response : []);
        } catch (error) {
            Toast.fire({
                icon: "error",
                title: getErrorMessage(error),
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const storedCompanyId = sessionStorage.getItem("companyId");
        const parsedCompanyId = Number(storedCompanyId);

        if (
            !storedCompanyId ||
            !Number.isInteger(parsedCompanyId) ||
            parsedCompanyId <= 0
        ) {
            setLoading(false);

            Toast.fire({
                icon: "error",
                title: "Company ID not found. Please login again.",
            });

            return;
        }

        setCompanyId(parsedCompanyId);
        fetchUsers(parsedCompanyId);
    }, [fetchUsers]);

    const filteredUsers = useMemo(() => {
        const value = search.toLowerCase().trim();

        if (!value) return users;

        return users.filter((user) =>
            [
                user.name || "",
                user.email || "",
                user.phone || "",
                user.role || "",
            ].some((field) => field.toLowerCase().includes(value))
        );
    }, [users, search]);

    // Pagination calculations
    const totalPages = Math.max(
        1,
        Math.ceil(filteredUsers.length / rowsPerPage)
    );

    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = Math.min(
        startIndex + rowsPerPage,
        filteredUsers.length
    );

    const paginatedUsers = useMemo(() => {
        return filteredUsers.slice(startIndex, startIndex + rowsPerPage);
    }, [filteredUsers, startIndex, rowsPerPage]);

    // Reset page when search or page size changes
    useEffect(() => {
        setCurrentPage(1);
    }, [search, rowsPerPage]);

    // Ensure current page remains valid after deleting users
    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const handleDelete = async (user: UserResponseDto) => {
        const result = await Swal.fire({
            title: "Delete user?",
            text: `Are you sure you want to delete ${user.name}?`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
        });

        if (!result.isConfirmed) return;

        try {
            await userService.deleteUser({ id: user.id });

            setUsers((previous) =>
                previous.filter((item) => item.id !== user.id)
            );

            Toast.fire({
                icon: "success",
                title: "User deleted successfully",
            });
        } catch (error) {
            Toast.fire({
                icon: "error",
                title: getErrorMessage(error),
            });
        }
    };

    const handleSuccess = async () => {
        setShowAdd(false);
        setSelectedUser(null);
        setCurrentPage(1);

        if (companyId) {
            await fetchUsers(companyId);
        }
    };

    return (
        <div className="settings-page">
            <div className="settings-header">
                <div>
                    <h2>User Management</h2>
                    <p>Manage users belonging to your company.</p>
                </div>

                <button
                    className="settings-add-btn"
                    onClick={() => setShowAdd(true)}
                >
                    <i className="bi bi-person-plus-fill"></i>
                    Add User
                </button>
            </div>

            <div className="settings-stats">
                <div className="settings-stat-card">
                    <div className="settings-stat-icon">
                        <i className="bi bi-people-fill"></i>
                    </div>
                    <div>
                        <span>Total Users</span>
                        <h3>{users.length}</h3>
                    </div>
                </div>

                <div className="settings-stat-card">
                    <div className="settings-stat-icon manager">
                        <i className="bi bi-person-badge-fill"></i>
                    </div>
                    <div>
                        <span>Managers</span>
                        <h3>
                            {users.filter(
                                (user) => user.role === "MANAGER"
                            ).length}
                        </h3>
                    </div>
                </div>

                <div className="settings-stat-card">
                    <div className="settings-stat-icon staff">
                        <i className="bi bi-person-fill"></i>
                    </div>
                    <div>
                        <span>Staff</span>
                        <h3>
                            {users.filter(
                                (user) => user.role === "STAFF"
                            ).length}
                        </h3>
                    </div>
                </div>
            </div>

            <div className="settings-content">
                <div className="settings-content-header">
                    <div>
                        <h3>Company Users</h3>
                        <p>View and manage your company users.</p>
                    </div>

                    <div className="settings-search">
                        <i className="bi bi-search"></i>
                        <input
                            type="text"
                            placeholder="Search users..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="settings-loading">
                        <div className="settings-spinner"></div>
                        <p>Loading users...</p>
                    </div>
                ) : (
                    <>
                        <div className="settings-table-wrapper">
                            <table className="settings-table">
                                <thead>
                                    <tr>
                                        <th>User</th>
                                        <th>Email</th>
                                        <th>Phone</th>
                                        <th>Role</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {paginatedUsers.length > 0 ? (
                                        paginatedUsers.map((user) => (
                                            <tr key={user.id}>
                                                <td>
                                                    <div className="settings-user-info">
                                                        <div className="settings-avatar">
                                                            {user.name
                                                                ?.charAt(0)
                                                                .toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <strong>{user.name}</strong>
                                                            <small>ID: {user.id}</small>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td>{user.email}</td>
                                                <td>{user.phone || "—"}</td>

                                                <td>
                                                    <span
                                                        className={`settings-role ${
                                                            user.role === "MANAGER"
                                                                ? "manager-role"
                                                                : "staff-role"
                                                        }`}
                                                    >
                                                        {user.role}
                                                    </span>
                                                </td>

                                                <td>
                                                    <span
                                                        className={`settings-status ${
                                                            user.status === false
                                                                ? "inactive"
                                                                : "active"
                                                        }`}
                                                    >
                                                        {user.status === undefined
                                                            ? "—"
                                                            : user.status
                                                            ? "Active"
                                                            : "Inactive"}
                                                    </span>
                                                </td>

                                                <td>
                                                    <div className="settings-actions">
                                                        <button
                                                            className="settings-edit-btn"
                                                            title="Edit user"
                                                            onClick={() =>
                                                                setSelectedUser(user)
                                                            }
                                                        >
                                                            <i className="bi bi-pencil-square"></i>
                                                        </button>

                                                        <button
                                                            className="settings-delete-btn"
                                                            title="Delete user"
                                                            onClick={() =>
                                                                handleDelete(user)
                                                            }
                                                        >
                                                            <i className="bi bi-trash3"></i>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={6}>
                                                <div className="settings-empty">
                                                    <i className="bi bi-people"></i>
                                                    <h4>No users found</h4>
                                                    <p>
                                                        {search
                                                            ? "Try another search."
                                                            : "Add your first company user to get started."}
                                                    </p>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="settings-pagination">
                            <div className="settings-pagination-left">
                                <span>Rows per page</span>

                                <select
                                    value={rowsPerPage}
                                    onChange={(e) =>
                                        setRowsPerPage(Number(e.target.value))
                                    }
                                >
                                    <option value={5}>5</option>
                                    <option value={10}>10</option>
                                    <option value={25}>25</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>

                                <span className="settings-pagination-info">
                                    {filteredUsers.length > 0
                                        ? `${startIndex + 1}-${endIndex} of ${filteredUsers.length}`
                                        : "0 of 0"}
                                </span>
                            </div>

                            <div className="settings-pagination-right">
                                <button
                                    className="settings-page-btn"
                                    disabled={currentPage === 1}
                                    onClick={() =>
                                        setCurrentPage((prev) => prev - 1)
                                    }
                                    title="Previous page"
                                >
                                    <i className="bi bi-chevron-left"></i>
                                </button>

                                {Array.from(
                                    { length: totalPages },
                                    (_, index) => index + 1
                                )
                                    .filter((page) => {
                                        return (
                                            page === 1 ||
                                            page === totalPages ||
                                            Math.abs(page - currentPage) <= 1
                                        );
                                    })
                                    .map((page, index, pages) => (
                                        <span key={page}>
                                            {index > 0 &&
                                                page - pages[index - 1] > 1 && (
                                                    <span className="settings-page-dots">
                                                        ...
                                                    </span>
                                                )}

                                            <button
                                                className={`settings-page-btn ${
                                                    currentPage === page
                                                        ? "active"
                                                        : ""
                                                }`}
                                                onClick={() =>
                                                    setCurrentPage(page)
                                                }
                                            >
                                                {page}
                                            </button>
                                        </span>
                                    ))}

                                <button
                                    className="settings-page-btn"
                                    disabled={currentPage === totalPages}
                                    onClick={() =>
                                        setCurrentPage((prev) => prev + 1)
                                    }
                                    title="Next page"
                                >
                                    <i className="bi bi-chevron-right"></i>
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {showAdd && companyId && (
                <AddUser
                    companyId={companyId}
                    onCancel={() => setShowAdd(false)}
                    onSuccess={handleSuccess}
                />
            )}

            {selectedUser && (
                <EditUser
                    user={selectedUser}
                    onCancel={() => setSelectedUser(null)}
                    onSuccess={handleSuccess}
                />
            )}
        </div>
    );
}

export default Settings;
