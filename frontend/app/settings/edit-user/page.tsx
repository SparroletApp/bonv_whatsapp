
"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import "./edit-user.css";

import userService, {
    type UserResponseDto,
} from "@/app/apiservice/userservice";

interface EditUserProps {
    user: UserResponseDto;
    onCancel: () => void;
    onSuccess: () => void;
}

function EditUser({ user, onCancel, onSuccess }: EditUserProps) {
    const [form, setForm] = useState({
        name: user.name || "",
        email: user.email || "",
        phone: user.phone || "",
        password: "",
        role: user.role || "STAFF",
    });

    const [loading, setLoading] = useState(false);

    const Toast = Swal.mixin({
        toast: true,
        position: "top-end",
        showConfirmButton: false,
        timer: 3000,
    });

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
    ) => {
        setForm({
            ...form,
            [e.target.name]: e.target.value,
        });
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (!form.name.trim() || !form.email.trim()) {
            Toast.fire({
                icon: "warning",
                title: "Name and email are required",
            });
            return;
        }

        try {
            setLoading(true);

            await userService.updateUser({
                id: user.id,
                name: form.name.trim(),
                email: form.email.trim(),
                phone: form.phone.trim() || undefined,
                role: form.role,
                companyId: user.companyId,
                ...(form.password.trim()
                    ? { password: form.password }
                    : {}),
            });

            Toast.fire({
                icon: "success",
                title: "User updated successfully",
            });

            onSuccess();
        } catch (error) {
            const err = error as {
                response?: {
                    data?: { message?: string; error?: string };
                };
                message?: string;
            };

            Toast.fire({
                icon: "error",
                title:
                    err.response?.data?.message ||
                    err.response?.data?.error ||
                    err.message ||
                    "Failed to update user",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="user-modal-overlay">
            <div className="user-modal">
                <div className="user-modal-header">
                    <div>
                        <h3>Edit User</h3>
                        <p>Update user information and permissions.</p>
                    </div>

                    <button
                        type="button"
                        className="user-modal-close"
                        onClick={onCancel}
                    >
                        <i className="bi bi-x-lg"></i>
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="user-form-body">
                        <div className="user-form-group">
                            <label>Full Name *</label>
                            <input
                                type="text"
                                name="name"
                                value={form.name}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="user-form-group">
                            <label>Email Address *</label>
                            <input
                                type="email"
                                name="email"
                                value={form.email}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="user-form-group">
                            <label>Phone Number</label>
                            <input
                                type="tel"
                                name="phone"
                                value={form.phone}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="user-form-group">
                            <label>New Password</label>
                            <input
                                type="password"
                                name="password"
                                placeholder="Leave blank to keep current password"
                                value={form.password}
                                onChange={handleChange}
                                minLength={6}
                            />
                        </div>

                        <div className="user-form-group">
                            <label>User Role *</label>
                            <select
                                name="role"
                                value={form.role}
                                onChange={handleChange}
                            >
                                <option value="STAFF">Staff</option>
                                <option value="MANAGER">Manager</option>
                            </select>
                        </div>
                    </div>

                    <div className="user-modal-footer">
                        <button
                            type="button"
                            className="user-cancel-btn"
                            onClick={onCancel}
                            disabled={loading}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="user-submit-btn"
                            disabled={loading}
                        >
                            {loading ? "Updating..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default EditUser;
