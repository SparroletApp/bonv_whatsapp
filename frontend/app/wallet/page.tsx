"use client";

import "../dashboard/dashboard.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";

import billingService, { WalletInfo } from "@/app/apiservice/billingservice";
import paymentService, { PaymentOrder } from "@/app/apiservice/paymentservice";
import WalletUsage from "../component/billing/WalletUsage";


declare global {
    interface Window { Razorpay?: any; }
}

const PRESETS = [500, 1000, 5000, 10000];
const MIN = 100;
const MAX = 500000;
const GST_RATE = 0.18;

const money = (n: number, cur?: string | null) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: cur || "INR" }).format(n || 0);

function loadRazorpay(): Promise<boolean> {
    return new Promise((resolve) => {
        if (window.Razorpay) return resolve(true);
        const s = document.createElement("script");
        s.src = "https://checkout.razorpay.com/v1/checkout.js";
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.body.appendChild(s);
    });
}

export default function WalletPage() {
    const [wallet, setWallet] = useState<WalletInfo | null>(null);
    const [payments, setPayments] = useState<PaymentOrder[]>([]);
    const [amount, setAmount] = useState<number>(1000);
    const [paying, setPaying] = useState(false);
    const [days, setDays] = useState(30);
    const [usageKey, setUsageKey] = useState(0);

    const companyId = () => Number(sessionStorage.getItem("companyId"));

    const { gst, total } = useMemo(() => {
        const g = Math.round((amount || 0) * GST_RATE * 100) / 100;
        return { gst: g, total: Math.round(((amount || 0) + g) * 100) / 100 };
    }, [amount]);

    const load = useCallback(async () => {
        const id = companyId();
        if (!id) return;
        const [w, p] = await Promise.allSettled([
            billingService.wallet(id),
            paymentService.history(id),
        ]);
        if (w.status === "fulfilled") setWallet(w.value);
        if (p.status === "fulfilled") setPayments(p.value);
        setUsageKey((k) => k + 1);
    }, []);

    useEffect(() => { load(); }, [load]);

    const topUp = async () => {
        const id = companyId();
        if (!id) {
            Swal.fire("Login Required", "Please login again.", "error");
            return;
        }
        if (!amount || amount < MIN || amount > MAX) {
            Swal.fire("Invalid Amount", `Amount must be between ₹${MIN} and ₹${MAX.toLocaleString("en-IN")}.`, "warning");
            return;
        }
        if (Math.round(amount * 100) !== amount * 100) {
            Swal.fire("Invalid Amount", "Use at most 2 decimal places.", "warning");
            return;
        }

        setPaying(true);
        try {
            if (!(await loadRazorpay())) {
                throw new Error("Unable to load Razorpay. Check your connection.");
            }
            const order = await paymentService.createOrder(id, amount);
            const paidAmount = amount;

            const rzp = new window.Razorpay({
                key: order.keyId,
                amount: order.amountPaise,
                currency: order.currency,
                order_id: order.orderId,
                name: "WhatsAppPro",
                description: "Wallet top-up",
                handler: async (resp: any) => {
                    try {
                        await paymentService.verify({
                            companyId: id,
                            razorpayOrderId: resp.razorpay_order_id,
                            razorpayPaymentId: resp.razorpay_payment_id,
                            razorpaySignature: resp.razorpay_signature,
                        });
                        await Swal.fire("Payment Successful",
                            `${money(paidAmount)} added to your wallet.`, "success");
                    } catch {
                        // The webhook still credits the wallet if the payment was captured
                        await Swal.fire("Verification Pending",
                            "Payment received. Your balance will update shortly.", "info");
                    } finally {
                        setPaying(false);
                        load();
                    }
                },
                modal: { ondismiss: () => setPaying(false) },
                theme: { color: "#25d366" },
            });
            rzp.on("payment.failed", (r: any) => {
                setPaying(false);
                Swal.fire("Payment Failed", r?.error?.description || "Payment failed.", "error");
                load();
            });
            rzp.open();
        } catch (e: any) {
            setPaying(false);
            Swal.fire("Error",
                e?.response?.data?.message || e?.message || "Could not start payment.", "error");
        }
    };

    return (
        <section className="dashboard">
            <div className="dashboard-header">
                <div>
                    <span className="dashboard-subtitle">BILLING</span>
                    <h1>Wallet</h1>
                    <p>Messages are charged from this balance when they are delivered.</p>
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
                <div className="panel-header">
                    <div>
                        <h3>Add Money</h3>
                        <p>Current balance: <strong>{money(wallet?.balance ?? 0, wallet?.currency)}</strong></p>
                    </div>
                </div>

                <div className="quick-actions-list">
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {PRESETS.map((p) => (
                            <button key={p} type="button" className="view-all-btn"
                                    onClick={() => setAmount(p)}
                                    style={amount === p ? { outline: "2px solid #25d366" } : undefined}>
                                ₹{p.toLocaleString("en-IN")}
                            </button>
                        ))}
                    </div>

                    <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                        <input type="number" min={MIN} max={MAX} step="0.01" value={amount || ""}
                               onChange={(e) => setAmount(Number(e.target.value))}
                               className="dashboard-date-btn" style={{ width: 160 }} />
                        <button type="button" className="dashboard-connect-whatsapp"
                                onClick={topUp} disabled={paying || !amount}>
                            {paying ? "Processing..." : `Pay ${money(total)}`}
                        </button>
                    </div>

                    <p style={{ marginTop: 10, fontSize: 13, opacity: 0.8 }}>
                        Wallet credit {money(amount)} + GST (18%) {money(gst)} = <strong>{money(total)}</strong>
                    </p>
                </div>
            </div>

            <WalletUsage key={usageKey} days={days} />

            <div className="dashboard-panel">
                <div className="panel-header"><div><h3>Payment History</h3></div></div>
                <div className="activity-table-wrapper">
                    <table className="activity-table">
                        <thead>
                            <tr><th>DATE</th><th>ORDER</th><th>PAYMENT</th><th>WALLET</th><th>GST</th><th>TOTAL</th><th>STATUS</th></tr>
                        </thead>
                        <tbody>
                            {payments.length === 0 && (
                                <tr><td colSpan={7} className="activity-empty">No payments yet.</td></tr>
                            )}
                            {payments.map((p) => (
                                <tr key={p.id} title={p.failureReason ?? undefined}>
                                    <td>{new Date(p.createdAt).toLocaleString()}</td>
                                    <td>{p.razorpayOrderId}</td>
                                    <td>{p.razorpayPaymentId ?? "-"}</td>
                                    <td>{money(p.amount, p.currency)}</td>
                                    <td>{money(p.gstAmount, p.currency)}</td>
                                    <td>{money(p.totalAmount, p.currency)}</td>
                                    <td>
                                        <span className={`activity-status ${
                                            p.status === "PAID" ? "completed" : p.status === "FAILED" ? "failed" : "progress"}`}>
                                            {p.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </section>
    );
}