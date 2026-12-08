"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import "./edit-plans.css";
import "@/app/_billing/billing-common.css";
import plansService, { type PlanResponseDto } from "@/app/apiservice/planservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import PlanForm, { PlanFormValues } from "../planform/page";


function EditPlans() {
    const router = useRouter();
    const { id } = useParams<{ id: string }>();
    const planId = Number(id);

    const [plan, setPlan] = useState<PlanResponseDto | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!Number.isFinite(planId)) {
            setError("Invalid plan id");
            setLoading(false);
            return;
        }
        plansService
            .getById(planId)
            .then((res) => setPlan(res))
            .catch((err) => setError(getErrorMessage(err, "Failed to load the plan")))
            .finally(() => setLoading(false));
    }, [planId]);

    const handleSubmit = async (values: PlanFormValues) => {
        await plansService.update(planId, {
            planName: values.planName,
            price: values.price,
            durationInDays: values.durationInDays,
            features: values.features,
            active: values.active,
        });
        router.push("/plans");
    };

    return (
        <div className="bl-page edit-plans-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Edit plan</h1>
                    <p className="bl-subtitle">
                        Changes apply to new purchases only. Existing subscriptions keep the price they paid.
                    </p>
                </div>
            </div>

            {loading && <div className="bl-empty">Loading plan...</div>}
            {error && <div className="bl-alert bl-alert-error">{error}</div>}

            {plan && (
                <PlanForm
                    initial={{
                        planName: plan.planName,
                        price: plan.price,
                        durationInDays: plan.durationInDays,
                        features: plan.features,
                        active: plan.active,
                    }}
                    showActive
                    submitLabel="Save changes"
                    onSubmit={handleSubmit}
                    onCancel={() => router.push("/plans")}
                />
            )}
        </div>
    );
}

export default EditPlans;