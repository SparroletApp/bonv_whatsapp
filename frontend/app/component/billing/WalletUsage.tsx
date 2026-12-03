"use client";

import { useEffect, useState } from "react";
import billingService, { UsageInfo, WalletTxn } from "@/app/apiservice/billingservice";

const money = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 4 }).format(n || 0);

export default function WalletUsage({ days }: { days: number }) {
    const [usage, setUsage] = useState<UsageInfo | null>(null);
    const [txns, setTxns] = useState<WalletTxn[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const id = Number(sessionStorage.getItem("companyId"));
        if (!id) { setLoading(false); return; }
        setLoading(true);
        Promise.allSettled([billingService.usage(id, days), billingService.transactions(id, 0, 20)])
            .then(([u, t]) => {
                if (u.status === "fulfilled") setUsage(u.value);
                if (t.status === "fulfilled") setTxns(t.value);
            })
            .finally(() => setLoading(false));
    }, [days]);

    return (
        <>
            <div className="dashboard-panel">
                <div className="panel-header">
                    <div>
                        <h3>Usage</h3>
                        <p>
                            {usage?.totalMessages ?? 0} billed messages ·{" "}
                            <strong>{money(usage?.totalSpend ?? 0)}</strong> spent
                        </p>
                    </div>
                </div>
                <div className="activity-table-wrapper">
                    <table className="activity-table">
                        <thead><tr><th>MARKET</th><th>CATEGORY</th><th>MESSAGES</th><th>AMOUNT</th></tr></thead>
                        <tbody>
                            {loading && <tr><td colSpan={4} className="activity-empty">Loading...</td></tr>}
                            {!loading && (usage?.rows.length ?? 0) === 0 && (
                                <tr><td colSpan={4} className="activity-empty">No usage in this period.</td></tr>
                            )}
                            {usage?.rows.map((r, i) => (
                                <tr key={i}>
                                    <td>{r.market}</td><td>{r.category}</td>
                                    <td>{r.messages}</td><td>{money(r.amount)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="dashboard-panel">
                <div className="panel-header"><div><h3>Wallet Transactions</h3></div></div>
                <div className="activity-table-wrapper">
                    <table className="activity-table">
                        <thead>
                            <tr><th>DATE</th><th>TYPE</th><th>DESCRIPTION</th><th>AMOUNT</th><th>BALANCE</th></tr>
                        </thead>
                        <tbody>
                            {!loading && txns.length === 0 && (
                                <tr><td colSpan={5} className="activity-empty">No transactions yet.</td></tr>
                            )}
                            {txns.map((t) => {
                                const credit = t.type.includes("TOPUP") || t.type.includes("CREDIT");
                                return (
                                    <tr key={t.id}>
                                        <td>{new Date(t.createdAt).toLocaleString()}</td>
                                        <td>{t.type}</td>
                                        <td>{t.description}</td>
                                        <td style={{ color: credit ? "#16a34a" : "#dc2626" }}>
                                            {credit ? "+" : "-"}{money(t.amount)}
                                        </td>
                                        <td>{money(t.balanceAfter)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}