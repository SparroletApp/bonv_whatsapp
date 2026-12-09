
"use client";

import { useState } from "react";
import Swal from "sweetalert2";

import "./create-features.css";

import featuresService, {
    type FeaturesResponseDto,
} from "@/app/apiservice/featuresservice";

interface FeatureConfig {
    name: string;
    limit: number;
    count: number;
}

const FEATURE_FIELDS = [
    {
        name: "Users",
        limitKey: "userLimit",
        countKey: "userCount",
    },
    {
        name: "Contacts",
        limitKey: "contactLimit",
        countKey: "contactCount",
    },
    {
        name: "Tags",
        limitKey: "tagLimit",
        countKey: "tagCount",
    },
    {
        name: "Bot Flows",
        limitKey: "botFlowLimit",
        countKey: "botFlowCount",
    },
    {
        name: "Bot Replies",
        limitKey: "botReplyLimit",
        countKey: "botReplyCount",
    },
    {
        name: "Messages",
        limitKey: "messageLimit",
        countKey: "messageCount",
    },
    {
        name: "Campaigns",
        limitKey: "campaignLimit",
        countKey: "campaignCount",
    },
    {
        name: "Templates",
        limitKey: "templateLimit",
        countKey: "templateCount",
    },
] as const;

function getErrorMessage(error: any): string {
    return (
        error?.response?.data?.message ||
        error?.response?.data?.detail ||
        error?.response?.data?.error ||
        error?.message ||
        "Something went wrong. Please try again."
    );
}

function CreateFeatures() {

    const [loading, setLoading] = useState(false);

    const [deleting, setDeleting] = useState(false);

    const [created, setCreated] =
        useState<FeaturesResponseDto | null>(null);

    const getCompanyId = (): number => {

        const storedCompanyId = sessionStorage.getItem("companyId");

        if (!storedCompanyId) {
            return NaN;
        }

        return Number(storedCompanyId);
    };

    // CREATE FEATURES
    const handleCreate = async () => {

        const companyId = getCompanyId();

        if (!Number.isInteger(companyId) || companyId <= 0) {

            Swal.fire(
                "Error",
                "Company ID not found. Please log in again.",
                "error"
            );

            return;
        }

        const confirm = await Swal.fire({
            title: "Create Feature Configuration?",
            text: `Feature configuration will be created for company ${companyId}.`,
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Yes, Create",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
        });

        if (!confirm.isConfirmed) return;

        try {

            setLoading(true);

            const response =
                await featuresService.createFeatures(companyId);

            setCreated(response);

            await Swal.fire({
                icon: "success",
                title: "Created Successfully",
                text: "Company feature configuration has been created.",
                confirmButtonColor: "#064e45",
            });

        } catch (error: any) {

            Swal.fire({
                icon: "error",
                title: "Creation Failed",
                text: getErrorMessage(error),
                confirmButtonColor: "#064e45",
            });

        } finally {

            setLoading(false);
        }
    };

    // DELETE FEATURES
    const handleDelete = async () => {

        const companyId = getCompanyId();

        if (!Number.isInteger(companyId) || companyId <= 0) {

            Swal.fire(
                "Error",
                "Company ID not found. Please log in again.",
                "error"
            );

            return;
        }

        const confirm = await Swal.fire({
            title: "Delete Feature Configuration?",
            text: `This will permanently delete the feature configuration for company ${companyId}.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, Delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#dc3545",
            reverseButtons: true,
        });

        if (!confirm.isConfirmed) return;

        try {

            setDeleting(true);

            await featuresService.deleteFeatures(companyId);

            setCreated(null);

            await Swal.fire({
                icon: "success",
                title: "Deleted Successfully",
                text: "Company feature configuration has been deleted.",
                confirmButtonColor: "#064e45",
            });

        } catch (error: any) {

            Swal.fire({
                icon: "error",
                title: "Deletion Failed",
                text: getErrorMessage(error),
                confirmButtonColor: "#064e45",
            });

        } finally {

            setDeleting(false);
        }
    };

    // FEATURE LIST
    const featureList: FeatureConfig[] = created
        ? FEATURE_FIELDS.map((field) => ({
            name: field.name,
            limit: Number(created[field.limitKey] ?? 0),
            count: Number(created[field.countKey] ?? 0),
        }))
        : [];

    const formatNumber = (value: number) =>
        value.toLocaleString("en-IN");

    return (
        <div className="create-features-page">

            {/* HEADER */}
            <div className="create-features-header">

                <div>
                    <h2>Create Features</h2>

                    <p>
                        Initialize feature limits and usage
                        configuration for your company.
                    </p>
                </div>

            </div>

            {/* CREATE CARD */}
            <div className="create-features-card">

                <div className="create-features-icon">
                    <i className="bi bi-grid-1x2-fill"></i>
                </div>

                <h4>Feature Configuration</h4>

                <p>
                    Create a feature configuration for your company.
                    Initial limits and usage counts will be provided
                    by the backend.
                </p>

                <button
                    className="create-features-btn"
                    onClick={handleCreate}
                    disabled={loading || deleting || !!created}
                >

                    {loading ? (
                        <>
                            <span className="spinner-border spinner-border-sm"></span>
                            Creating...
                        </>
                    ) : created ? (
                        <>
                            <i className="bi bi-check-circle"></i>
                            Configuration Created
                        </>
                    ) : (
                        <>
                            <i className="bi bi-plus-circle"></i>
                            Create Features
                        </>
                    )}

                </button>

            </div>

            {/* CREATED RESULT */}
            {created && (

                <div className="created-features-result">

                    <div className="created-features-heading">

                        <div>
                            <h4>Created Feature Limits</h4>

                            <p>
                                Configuration returned from the database.
                            </p>
                        </div>

                        <span className="created-features-badge">
                            <i className="bi bi-check-circle-fill"></i>
                            Created
                        </span>

                    </div>

                    {/* FEATURE GRID */}
                    <div className="created-features-grid">

                        {featureList.map((feature) => (

                            <div
                                className="created-feature-item"
                                key={feature.name}
                            >

                                <span>{feature.name}</span>

                                <strong>
                                    {feature.limit === -1
                                        ? "Unlimited"
                                        : formatNumber(feature.limit)}
                                </strong>

                                <small>
                                    Usage: {formatNumber(feature.count)}
                                </small>

                            </div>

                        ))}

                    </div>

                    {/* COMPANY DETAILS */}
                    <div className="created-features-heading">

                        <div>
                            <h4>Configuration Details</h4>

                            <p>
                                Company ID: {created.companyId}
                            </p>
                        </div>

                    </div>

                    {/* DELETE BUTTON */}
                    <div className="created-features-actions">

                        <button
                            type="button"
                            className="create-features-delete-btn"
                            onClick={handleDelete}
                            disabled={loading || deleting}
                        >

                            {deleting ? (
                                <>
                                    <span className="spinner-border spinner-border-sm"></span>
                                    Deleting...
                                </>
                            ) : (
                                <>
                                    <i className="bi bi-trash3"></i>
                                    Delete Configuration
                                </>
                            )}

                        </button>

                    </div>

                </div>

            )}

        </div>
    );
}

export default CreateFeatures;
