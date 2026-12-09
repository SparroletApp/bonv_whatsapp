
"use client";

import { useState } from "react";
import Swal from "sweetalert2";



import "./create-features.css";
import featuresService, { FeaturesResponseDto } from "@/app/apiservice/featuresservice";

function CreateFeatures() {
    const [loading, setLoading] = useState(false);
    const [created, setCreated] = useState<FeaturesResponseDto | null>(null);

    const handleCreate = async () => {
        const companyId = Number(sessionStorage.getItem("companyId"));

        if (!companyId || Number.isNaN(companyId)) {
            Swal.fire("Error", "Company ID not found. Please log in again.", "error");
            return;
        }

        const confirm = await Swal.fire({
            title: "Create Feature Configuration?",
            text: `Feature configuration will be created for company ${companyId}.`,
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Yes, Create",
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
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to create feature configuration.",
            });
        } finally {
            setLoading(false);
        }
    };

    const featureList = created
        ? Object.entries(created)
            .filter(([key]) => key.endsWith("Limit"))
            .map(([key, value]) => {
                const prefix = key.slice(0, -"Limit".length);
                const countKey = `${prefix}Count`;

                return {
                    name: prefix.replace(/([A-Z])/g, " $1")
                        .replace(/^./, char => char.toUpperCase()),
                    limit: Number(value),
                    count: Number(
                        created[countKey as keyof FeaturesResponseDto] ?? 0
                    ),
                };
            })
        : [];

    return (
        <div className="create-features-page">

            <div className="create-features-header">
                <div>
                    <h2>Create Features</h2>
                    <p>
                        Initialize feature limits and usage configuration
                        for your company.
                    </p>
                </div>
            </div>

            <div className="create-features-card">
                <div className="create-features-icon">
                    <i className="bi bi-grid-1x2-fill"></i>
                </div>

                <h4>Feature Configuration</h4>

                <p>
                    Create a feature configuration for the company.
                    The initial limits and usage counts will be provided
                    by the backend.
                </p>

                <button
                    className="create-features-btn"
                    onClick={handleCreate}
                    disabled={loading || !!created}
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

            {created && (
                <div className="created-features-result">

                    <div className="created-features-heading">
                        <div>
                            <h4>Created Feature Limits</h4>
                            <p>Configuration returned from the database.</p>
                        </div>

                        <span className="created-features-badge">
                            <i className="bi bi-check-circle-fill"></i>
                            Created
                        </span>
                    </div>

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
                                        : feature.limit.toLocaleString("en-IN")}
                                </strong>
                                <small>
                                    Usage: {feature.count.toLocaleString("en-IN")}
                                </small>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default CreateFeatures;
