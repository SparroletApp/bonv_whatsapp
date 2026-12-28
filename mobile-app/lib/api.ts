import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

interface RequestOptions {
    headers?: Record<string, string>;
    auth?: boolean;
    params?: Record<string, unknown>;
    timeout?: number;
}
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const axiosInstance = axios.create({
    baseURL: API_URL,
    timeout: 15000,
    headers: {
        Accept: "application/json",
    },
});

const request = async <T>(
    endpoint: string,
    options: RequestOptions = {},
    method: Method = "GET",
    body?: unknown
): Promise<T> => {
    const { headers = {}, auth = true, params } = options;

    const requestHeaders: Record<string, string> = { ...headers };

    if (auth) {
        const token = await AsyncStorage.getItem("access_token");
        if (token) {
            requestHeaders.Authorization = `Bearer ${token}`;
        }
    }

    const isFormData =
        typeof FormData !== "undefined" && body instanceof FormData;

    // For file uploads, tell axios it is multipart
    requestHeaders["Content-Type"] = isFormData
        ? "multipart/form-data"
        : "application/json";

    // Bodies and responses are not logged: they hold passwords and tokens
    if (__DEV__) {
        console.log("API REQUEST:", method, `${API_URL}${endpoint}`);
    }

    try {
        const response = await axiosInstance.request<T>({
            url: endpoint,
            method,
            data: body,
            params,
            headers: requestHeaders,
            // Send files as they are, and give uploads more time
            ...(isFormData
                ? { transformRequest: [(data: unknown) => data], timeout: 60000 }
                : {}),
        });

        if (__DEV__) {
            console.log("API SUCCESS:", response.status, endpoint);
        }

        return response.data;
    } catch (error: unknown) {
        if (__DEV__) {
            if (axios.isAxiosError(error)) {
                console.log(
                    "API ERROR:",
                    endpoint,
                    error.response?.status,
                    error.message
                );
            } else {
                console.log("NON AXIOS ERROR:", error);
            }
        }

        throw error;
    }
};

export const api = {
    get: <T>(endpoint: string, options?: RequestOptions): Promise<T> =>
        request<T>(endpoint, options, "GET"),

    post: <T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> =>
        request<T>(endpoint, options, "POST", body),

    put: <T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> =>
        request<T>(endpoint, options, "PUT", body),

    patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> =>
        request<T>(endpoint, options, "PATCH", body),

    delete: <T>(endpoint: string, options?: RequestOptions): Promise<T> =>
        request<T>(endpoint, options, "DELETE"),
};