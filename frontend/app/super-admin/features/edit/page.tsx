
"use client";

import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";



import "./edit-features.css";
import featuresService, { FeaturesResponseDto, FeaturesUpdateRequestDto } from "@/app/apiservice/featuresservice";

interface FeatureRow {
    key: string;
    name: string;
    limit: number;
    count: number;
}

function EditFeatures() {
    const [features, setFeatures] =
        useState<FeaturesResponseDto | null>(null);

    const [limits, setLimits] = useState<Record<string, number>>({});

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const companyId = () => Number(sessionStorage.getItem("companyId"));

    const loadFeatures = useCallback(async () => {
        const id = companyId();

        if (!id || Number.isNaN(id)) {
            setLoading(false);
            return;
        }

        try {
            setLoading(true);

            const response = await featuresService.getFeatures(id);

            setFeatures(response);

            const limitValues: Record<string, number> = {};

            Object.entries(response).forEach(([key, value]) => {
                if (key.endsWith("Limit")) {
                    limitValues[key] = Number(value);
                }
            });

            setLimits(limitValues);

        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "Unable to Load Features",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Something went wrong.",
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadFeatures();
    }, [loadFeatures]);

    const featureList: FeatureRow[] = features
        ? Object.entries(features)
            .filter(([key]) => key.endsWith("Limit"))
            .map(([key, value]) => {
                const prefix = key.slice(0, -"Limit".length);

                const countKey = `${prefix}Count`;

                return {
                    key,
                    name: prefix
                        .replace(/([A-Z])/g, " $1")
                        .replace(/^./, char => char.toUpperCase()),
                    limit: Number(value),
                    count: Number(
                        features[countKey as keyof FeaturesResponseDto] ?? 0
                    ),
                };
            })
        : [];

    const handleLimitChange = (key: string, value: string) => {
        if (value === "") {
            setLimits(previous => ({
                ...previous,
                [key]: 0,
            }));
            return;
        }

        const number = Number(value);

        if (!Number.isInteger(number) || number < -1) return;

        setLimits(previous => ({
            ...previous,
            [key]: number,
        }));
    };

    const handleUpdate = async () => {
        const id = companyId();

        if (!id || !features) {
            Swal.fire("Error", "Company or feature configuration not found.", "error");
            return;
        }

        const invalid = Object.entries(limits).some(
            ([, value]) =>
                !Number.isInteger(value) || value < -1
        );

        if (invalid) {
            Swal.fire(
                "Invalid Limits",
                "Limits must be whole numbers. Use -1 for unlimited.",
                "warning"
            );
            return;
        }

        const confirm = await Swal.fire({
            title: "Update Feature Limits?",
            text: "Are you sure you want to save these feature limits?",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Yes, Update",
            confirmButtonColor: "#064e45",
        });

        if (!confirm.isConfirmed) return;

        try {
            setSaving(true);

            const updateData: FeaturesUpdateRequestDto = {};

            Object.entries(limits).forEach(([key, value]) => {
                (updateData as Record<string, number>)[key] = value;
            });

            const response = await featuresService.updateLimits(
                id,
                updateData
            );

            setFeatures(response);

            const updatedLimits: Record<string, number> = {};

            Object.entries(response).forEach(([key, value]) => {
                if (key.endsWith("Limit")) {
                    updatedLimits[key] = Number(value);
                }
            });

            setLimits(updatedLimits);

            await Swal.fire({
                icon: "success",
                title: "Updated Successfully",
                text: "Feature limits have been updated.",
                confirmButtonColor: "#064e45",
            });

        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "Update Failed",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to update feature limits.",
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="edit-features-page">
                <div className="edit-features-loading">
                    <div className="spinner-border"></div>
                    <p>Loading feature configuration...</p>
                </div>
            </div>
        );
    }

    if (!features) {
        return (
            <div className="edit-features-page">
                <div className="edit-features-empty">
                    <i className="bi bi-exclamation-circle"></i>
                    <h4>Feature Configuration Not Found</h4>
                    <p>Create the feature configuration before editing it.</p>

                    <button onClick={loadFeatures}>
                        <i className="bi bi-arrow-clockwise"></i>
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="edit-features-page">

            <div className="edit-features-header">
                <div>
                    <h2>Edit Features</h2>
                    <p>Manage your company's feature limits.</p>
                </div>

                <button
                    className="edit-features-refresh"
                    onClick={loadFeatures}
                    disabled={saving}
                >
                    <i className="bi bi-arrow-clockwise"></i>
                    Refresh
                </button>
            </div>

            <div className="edit-features-info">
                <div>
                    <i className="bi bi-building"></i>
                    <span>Company ID</span>
                    <strong>{features.companyId}</strong>
                </div>

                <div>
                    <i className="bi bi-grid"></i>
                    <span>Total Features</span>
                    <strong>{featureList.length}</strong>
                </div>
            </div>

            <div className="edit-features-section">
                <div className="edit-features-section-heading">
                    <div>
                        <h4>Feature Limits</h4>
                        <p>Update the maximum allowed usage for each feature.</p>
                    </div>
                </div>

                <div className="edit-features-table-wrapper">
                    <table className="edit-features-table">
                        <thead>
                            <tr>
                                <th>Feature</th>
                                <th>Current Usage</th>
                                <th>Existing Limit</th>
                                <th>New Limit</th>
                            </tr>
                        </thead>

                        <tbody>
                            {featureList.map(feature => (
                                <tr key={feature.key}>
                                    <td>
                                        <strong>{feature.name}</strong>
                                    </td>

                                    <td>
                                        {feature.count.toLocaleString("en-IN")}
                                    </td>

                                    <td>
                                        {feature.limit === -1
                                            ? "Unlimited"
                                            : feature.limit.toLocaleString("en-IN")}
                                    </td>

                                    <td>
                                        <input
                                            type="number"
                                            min="-1"
                                            step="1"
                                            value={limits[feature.key] ?? 0}
                                            onChange={e =>
                                                handleLimitChange(
                                                    feature.key,
                                                    e.target.value
                                                )
                                            }
                                            disabled={saving}
                                        />

                                        <small>
                                            Enter -1 for unlimited
                                        </small>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="edit-features-actions">
                    <button
                        className="edit-features-cancel"
                        onClick={loadFeatures}
                        disabled={saving}
                    >
                        Reset
                    </button>

                    <button
                        className="edit-features-save"
                        onClick={handleUpdate}
                        disabled={saving}
                    >
                        {saving ? (
                            <>
                                <span className="spinner-border spinner-border-sm"></span>
                                Saving...
                            </>
                        ) : (
                            <>
                                <i className="bi bi-check-circle"></i>
                                Save Changes
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default EditFeatures;
