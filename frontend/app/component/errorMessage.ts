type ApiError = {
    response?: { data?: { message?: string; error?: string } };
    message?: string;
};

export function getErrorMessage(err: unknown, fallback = "Something went wrong"): string {
    const e = err as ApiError;
    return e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback;
}