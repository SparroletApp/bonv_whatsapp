export function formatPrice(amount: number, currency: string | null = "INR"): string {
    const code = currency || "INR";
    try {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: code,
            maximumFractionDigits: 2,
        }).format(amount);
    } catch {
        return `${code} ${Number(amount).toFixed(2)}`;
    }
}

export function formatDate(iso?: string | null): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDuration(days: number): string {
    if (days === 30) return "Monthly (30 days)";
    if (days === 90) return "Quarterly (90 days)";
    if (days === 365) return "Yearly (365 days)";
    return `${days} days`;
}