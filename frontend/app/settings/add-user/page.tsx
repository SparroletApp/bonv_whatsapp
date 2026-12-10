
"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import "./add-user.css";

import userService from "@/app/apiservice/userservice";

interface AddUserProps {
    companyId: number;
    onCancel: () => void;
    onSuccess: () => void;
}

function AddUser({ companyId, onCancel, onSuccess }: AddUserProps) {
    const [form, setForm] = useState({
        name: "",
        email: "",
        phone: "",
        password: "",
        role: "STAFF",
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

        if (!form.name.trim() || !form.email.trim() || !form.password) {
            Toast.fire({
                icon: "warning",
                title: "Please fill all required fields",
            });
            return;
        }

        try {
            setLoading(true);

            await userService.register({
                name: form.name.trim(),
                email: form.email.trim(),
                phone: form.phone.trim() || undefined,
                password: form.password,
                role: form.role,
                companyId,
            });

            Toast.fire({
                icon: "success",
                title: "User added successfully",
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
                    "Failed to add user",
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
                        <h3>Add New User</h3>
                        <p>Create a new user for your company.</p>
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
                                placeholder="Enter full name"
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
                                placeholder="Enter email address"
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
                                placeholder="Enter phone number"
                                value={form.phone}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="user-form-group">
                            <label>Password *</label>
                            <input
                                type="password"
                                name="password"
                                placeholder="Enter password"
                                value={form.password}
                                onChange={handleChange}
                                required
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
                            {loading ? "Creating..." : "Create User"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AddUser;
