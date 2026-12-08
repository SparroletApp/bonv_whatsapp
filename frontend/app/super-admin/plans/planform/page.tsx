"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import "./planform.css";
import { getErrorMessage } from "@/app/component/errorMessage";

export interface PlanFormValues {
    planName: string;
    price: number;
    durationInDays: number;
    features: string[];
    active: boolean;
}

interface PlanFormProps {
    initial?: Partial<PlanFormValues>;
    showActive?: boolean;
    submitLabel: string;
    onSubmit: (values: PlanFormValues) => Promise<void>;
    onCancel: () => void;
}

const PRESETS = [
    { label: "Monthly", days: 30 },
    { label: "Quarterly", days: 90 },
    { label: "Yearly", days: 365 },
];

function PlanForm({ initial, showActive = false, submitLabel, onSubmit, onCancel }: PlanFormProps) {
    const [planName, setPlanName] = useState(initial?.planName ?? "");
    const [price, setPrice] = useState(initial?.price !== undefined ? String(initial.price) : "");
    const [duration, setDuration] = useState(
        initial?.durationInDays !== undefined ? String(initial.durationInDays) : "30"
    );
    const [features, setFeatures] = useState<string[]>(initial?.features ?? []);
    const [featureInput, setFeatureInput] = useState("");
    const [active, setActive] = useState(initial?.active ?? true);
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const hasFeature = (list: string[], value: string) =>
        list.some((f) => f.toLowerCase() === value.toLowerCase());

    const addFeature = () => {
        const value = featureInput.trim();
        if (!value) return;
        if (!hasFeature(features, value)) {
            setFeatures([...features, value]);
        }
        setFeatureInput("");
    };

    const removeFeature = (index: number) => {
        setFeatures(features.filter((_, i) => i !== index));
    };

    const handleFeatureKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            e.preventDefault();
            addFeature();
        }
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError("");

        // Include a feature that was typed but not added yet
        const pending = featureInput.trim();
        const allFeatures =
            pending && !hasFeature(features, pending) ? [...features, pending] : features;

        const priceNum = Number(price);
        const durationNum = Number(duration);

        if (!planName.trim()) {
            setError("Plan name is required");
            return;
        }
        if (price.trim() === "" || !Number.isFinite(priceNum) || priceNum < 0) {
            setError("Enter a valid price");
            return;
        }
        if (!Number.isInteger(durationNum) || durationNum < 1) {
            setError("Duration must be a whole number of days (1 or more)");
            return;
        }
        if (allFeatures.length === 0) {
            setError("Add at least one feature");
            return;
        }

        setSubmitting(true);
        try {
            await onSubmit({
                planName: planName.trim(),
                price: priceNum,
                durationInDays: durationNum,
                features: allFeatures,
                active,
            });
        } catch (err) {
            setError(getErrorMessage(err, "Could not save the plan"));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form className="bl-card bl-form" onSubmit={handleSubmit} noValidate>
            {error && <div className="bl-alert bl-alert-error">{error}</div>}

            <div className="bl-field">
                <label className="bl-label" htmlFor="planName">Plan name</label>
                <input
                    id="planName"
                    className="bl-input"
                    value={planName}
                    maxLength={100}
                    placeholder="e.g. Pro"
                    onChange={(e) => setPlanName(e.target.value)}
                />
            </div>

            <div className="bl-row">
                <div className="bl-field">
                    <label className="bl-label" htmlFor="price">Price (₹)</label>
                    <input
                        id="price"
                        className="bl-input"
                        type="number"
                        min={0}
                        step="0.01"
                        value={price}
                        placeholder="499.00"
                        onChange={(e) => setPrice(e.target.value)}
                    />
                </div>

                <div className="bl-field">
                    <label className="bl-label" htmlFor="duration">Duration (days)</label>
                    <input
                        id="duration"
                        className="bl-input"
                        type="number"
                        min={1}
                        step={1}
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                    />
                    <div className="bl-presets">
                        {PRESETS.map((p) => (
                            <button
                                key={p.days}
                                type="button"
                                className={`bl-preset ${Number(duration) === p.days ? "bl-preset-on" : ""}`}
                                onClick={() => setDuration(String(p.days))}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="bl-field">
                <label className="bl-label" htmlFor="feature">Features</label>
                <div className="bl-inline">
                    <input
                        id="feature"
                        className="bl-input"
                        value={featureInput}
                        maxLength={255}
                        placeholder="Type a feature and press Enter"
                        onChange={(e) => setFeatureInput(e.target.value)}
                        onKeyDown={handleFeatureKey}
                    />
                    <button type="button" className="bl-btn bl-btn-secondary" onClick={addFeature}>
                        Add
                    </button>
                </div>

                {features.length > 0 && (
                    <ul className="bl-chips">
                        {features.map((f, i) => (
                            <li key={`${f}-${i}`} className="bl-chip">
                                {f}
                                <button
                                    type="button"
                                    className="bl-chip-x"
                                    aria-label={`Remove ${f}`}
                                    onClick={() => removeFeature(i)}
                                >
                                    ×
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {showActive && (
                <label className="bl-check">
                    <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                    Plan is active (visible to companies)
                </label>
            )}

            <div className="bl-actions">
                <button type="button" className="bl-btn bl-btn-secondary" onClick={onCancel} disabled={submitting}>
                    Cancel
                </button>
                <button type="submit" className="bl-btn bl-btn-primary" disabled={submitting}>
                    {submitting ? "Saving..." : submitLabel}
                </button>
            </div>
        </form>
    );
}

export default PlanForm;