"use client";

import { Fragment, useEffect, useState } from "react";
import billingService, { CompanyUsage } from "@/app/apiservice/billingservice";

const money = (n: number, cur = "INR") =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: cur || "INR", maximumFractionDigits: 4 }).format(n || 0);

export default function AdminCompanyUsage({ days }: { days: number }) {
    const [data, setData] = useState<CompanyUsage[]>([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState<number | null>(null);

    useEffect(() => {
        setLoading(true);
        billingService.adminUsage(days).then(setData).catch(() => setData([])).finally(() => setLoading(false));
    }, [days]);

    return (
        <div className="dashboard-panel">
            <div className="panel-header"><div><h3>Companies</h3></div></div>
            <div className="activity-table-wrapper">
                <table className="activity-table">
                    <thead>
                        <tr><th>COMPANY</th><th>BALANCE</th><th>MESSAGES</th><th>SPEND</th><th></th></tr>
                    </thead>
                    <tbody>
                        {loading && <tr><td colSpan={5} className="activity-empty">Loading...</td></tr>}
                        {!loading && data.length === 0 && (
                            <tr><td colSpan={5} className="activity-empty">No data.</td></tr>
                        )}
                        {data.map((c) => (
                            <Fragment key={c.companyId}>
                                <tr>
                                    <td>{c.companyName} <small>(#{c.companyId})</small></td>
                                    <td>{money(c.balance, c.currency)}</td>
                                    <td>{c.messages}</td>
                                    <td>{money(c.spend, c.currency)}</td>
                                    <td>
                                        {c.rows.length > 0 && (
                                            <button className="view-all-btn"
                                                    onClick={() => setOpen(open === c.companyId ? null : c.companyId)}>
                                                {open === c.companyId ? "Hide" : "Details"}
                                            </button>
                                        )}
                                    </td>
                                </tr>
                                {open === c.companyId && c.rows.map((r, i) => (
                                    <tr key={`${c.companyId}-${i}`} style={{ opacity: 0.85 }}>
                                        <td style={{ paddingLeft: 32 }}>{r.market} / {r.category}</td>
                                        <td></td><td>{r.messages}</td><td>{money(r.amount, c.currency)}</td><td></td>
                                    </tr>
                                ))}
                            </Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}