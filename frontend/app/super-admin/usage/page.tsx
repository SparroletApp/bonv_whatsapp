"use client";

import "../../dashboard/dashboard.css";
import { useState } from "react";
import Swal from "sweetalert2";

import paymentService from "@/app/apiservice/paymentservice";
import AdminCompanyUsage from "@/app/component/billing/AdminCompanyUsage";

export default function AdminUsagePage() {
    const [days, setDays] = useState(30);
    const [companyId, setCompanyId] = useState("");
    const [amount, setAmount] = useState("");
    const [note, setNote] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    const adjust = async (kind: "credit" | "debit") => {
        const id = Number(companyId);
        const amt = Number(amount);
        if (!id || !amt || amt <= 0) {
            Swal.fire("Invalid Input", "Enter a company ID and a positive amount.", "warning");
            return;
        }
        const ok = await Swal.fire({
            title: `${kind === "credit" ? "Add" : "Deduct"} ₹${amt} ${kind === "credit" ? "to" : "from"} company ${id}?`,
            icon: "question", showCancelButton: true,
        });
        if (!ok.isConfirmed) return;
        try {
            if (kind === "credit") await paymentService.adminCredit(id, amt, note);
            else await paymentService.adminDebit(id, amt, note);
            await Swal.fire("Done", "Wallet updated.", "success");
            setAmount(""); setNote(""); setRefreshKey((k) => k + 1);
        } catch (e: any) {
            Swal.fire("Failed", e?.response?.data?.message || "Could not update wallet.", "error");
        }
    };

    return (
        <section className="dashboard">
            <div className="dashboard-header">
                <div>
                    <span className="dashboard-subtitle">ADMIN</span>
                    <h1>Company Usage</h1>
                    <p>Wallet balance, message counts by category and spend for every company.</p>
                </div>
                <div className="dashboard-header-actions">
                    <select className="dashboard-date-btn dashboard-range" value={days}
                            onChange={(e) => setDays(Number(e.target.value))}>
                        <option value={7}>Last 7 Days</option>
                        <option value={30}>Last 30 Days</option>
                        <option value={90}>Last 90 Days</option>
                        <option value={0}>All time</option>
                    </select>
                </div>
            </div>

            <div className="dashboard-panel">
                <div className="panel-header"><div><h3>Adjust Wallet</h3></div></div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input className="dashboard-date-btn" placeholder="Company ID" value={companyId}
                           onChange={(e) => setCompanyId(e.target.value)} style={{ width: 130 }} />
                    <input className="dashboard-date-btn" placeholder="Amount" type="number" value={amount}
                           onChange={(e) => setAmount(e.target.value)} style={{ width: 130 }} />
                    <input className="dashboard-date-btn" placeholder="Note" value={note}
                           onChange={(e) => setNote(e.target.value)} style={{ width: 240 }} />
                    <button className="dashboard-connect-whatsapp" onClick={() => adjust("credit")}>Add money</button>
                    <button className="view-all-btn" onClick={() => adjust("debit")}>Deduct</button>
                </div>
            </div>

            <AdminCompanyUsage key={refreshKey} days={days} />
        </section>
    );
}