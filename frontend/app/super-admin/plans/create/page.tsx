"use client";

import { useRouter } from "next/navigation";
import "./create-plans.css";
import "@/app/_billing/billing-common.css";
import plansService from "@/app/apiservice/planservice";
import PlanForm, { PlanFormValues } from "../planform/page";


function CreatePlans() {
    const router = useRouter();

    const handleSubmit = async (values: PlanFormValues) => {
        await plansService.create({
            planName: values.planName,
            price: values.price,
            durationInDays: values.durationInDays,
            features: values.features,
        });
        router.push("/plans");
    };

    return (
        <div className="bl-page create-plans-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Create plan</h1>
                    <p className="bl-subtitle">Set the price, duration and features of a new plan.</p>
                </div>
            </div>

            <PlanForm
                submitLabel="Create plan"
                onSubmit={handleSubmit}
                onCancel={() => router.push("/plans")}
            />
        </div>
    );
}

export default CreatePlans;