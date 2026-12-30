import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";

import { api } from "./api";
import userService from "./userservice";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export interface Session {
    userId: number;
    companyId: number;
    role: string;
}

export async function getSession(): Promise<Session> {
    const stored = await userService.getStoredUser();

    if (!stored?.userId) {
        throw new Error("User ID not found. Please login again.");
    }

    const user = stored.user ?? (await userService.getUserById({ id: stored.userId }));
    const companyId = Number(user.companyId);

    if (!Number.isInteger(companyId) || companyId <= 0) {
        throw new Error("Company ID not found for this user.");
    }

    return { userId: stored.userId, companyId, role: (user.role || "").trim().toUpperCase() };
}

const companyParams = async () => ({ companyId: (await getSession()).companyId });

const assignParams = async () => {
    const { companyId, userId } = await getSession();
    return { companyId, userId };
};

const conversationUrl = (phone: string) =>
    `/inbox/conversations/${encodeURIComponent(phone)}`;

export interface StaffOption {
    id: number;
    name: string;
    role: string;
    me: boolean;
}

export interface Conversation {
    phone: string;
    name: string;
    lastMessage: string;
    lastMessageAt: string;
    lastDirection: "INBOUND" | "OUTBOUND";
    unreadCount: number;
    lastMessageStatus: string | null;
    lastInboundAt: string | null;
    windowExpiresAt: string | null;
    assignedToId: number | null;
    assignedToName: string | null;
    assignedToMe: boolean;
}

export interface InboxButton {
    type: string;
    title: string;
    id?: string | null;
}

export interface InboxMessage {
    id: number;
    direction: "INBOUND" | "OUTBOUND";
    text: string;
    status: string;
    templateName: string | null;
    messageType: string;
    errorMessage: string | null;
    createdAt: string;
    mediaId: string | null;
    mimeType: string | null;
    headerType: string | null;
    headerMediaUrl: string | null;
    headerText: string | null;
    footerText: string | null;
    buttons: InboxButton[] | null;
}

export interface InboxTemplateRequest {
    companyId: number;
    templateId: number;
    templateName: string;
    language: string;
    parameters: string[];
}

export interface UploadFile {
    uri: string;
    name: string;
    type: string;
}

const EXTENSIONS: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/3gpp": "3gp",
    "audio/ogg": "ogg",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/aac": "aac",
    "audio/amr": "amr",
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    "application/zip": "zip",
    "text/plain": "txt",
    "text/csv": "csv",
};

type UnreadListener = (count: number) => void;
const unreadListeners = new Set<UnreadListener>();

export function onUnreadChange(listener: UnreadListener) {
    unreadListeners.add(listener);
    return () => {
        unreadListeners.delete(listener);
    };
}

const inboxService = {
        conversations: async () => {
        const response = await api.get<Conversation[]>("/inbox/conversations", {
            params: await companyParams(),
        });

        let data: any = response;
        while (data && !Array.isArray(data) && data.data !== undefined) data = data.data;

        if (Array.isArray(data)) {
            const count = data.filter((c: Conversation) => c.unreadCount > 0).length;
            unreadListeners.forEach((listener) => listener(count));
        }

        return response;
    },

    messages: async (phone: string) =>
        api.get<InboxMessage[]>(`${conversationUrl(phone)}/messages`, {
            params: await companyParams(),
        }),

    markRead: async (phone: string) =>
        api.post<void>(`${conversationUrl(phone)}/read`, {}, { params: await companyParams() }),

    reply: async (phone: string, message: string) =>
        api.post<InboxMessage>(`${conversationUrl(phone)}/reply`, {
            ...(await companyParams()),
            message,
        }),

    replyMedia: async (phone: string, file: UploadFile, caption?: string) => {
        const fd = new FormData();
        fd.append("file", file as unknown as Blob);

        if (caption?.trim()) {
            fd.append("caption", caption.trim());
        }

        return api.post<InboxMessage>(`${conversationUrl(phone)}/reply-media`, fd, {
            params: await companyParams(),
        });
    },

    sendTemplate: async (phone: string, request: Omit<InboxTemplateRequest, "companyId">) =>
        api.post<InboxMessage>(`${conversationUrl(phone)}/send-template`, {
            ...request,
            ...(await companyParams()),
        }),

    staff: async () =>
        api.get<StaffOption[]>("/inbox/staff", { params: await companyParams() }),

    claim: async (phone: string) =>
        api.post<void>(`${conversationUrl(phone)}/claim`, {}, { params: await assignParams() }),

    assign: async (phone: string, staffId: number) =>
        api.post<void>(`${conversationUrl(phone)}/assign`, { staffId }, { params: await assignParams() }),

    unassign: async (phone: string) =>
        api.post<void>(`${conversationUrl(phone)}/unassign`, {}, { params: await assignParams() }),

    media: async (mediaId: string, mimeType?: string | null): Promise<string> => {
        const { companyId } = await getSession();
        const token = await AsyncStorage.getItem("access_token");

        const folder = new Directory(Paths.cache, `inbox-${companyId}`);
        folder.create({ idempotent: true, intermediates: true });

        const extension = EXTENSIONS[(mimeType || "").split(";")[0].trim()] ?? "bin";
        const safeId = mediaId.replace(/[^a-zA-Z0-9_-]/g, "_");
        const file = new File(folder, `${safeId}.${extension}`);

        if (file.exists) return file.uri;

        const saved = await File.downloadFileAsync(
            `${API_URL}/inbox/media/${encodeURIComponent(mediaId)}?companyId=${companyId}`,
            file,
            { headers: token ? { Authorization: `Bearer ${token}` } : {}, idempotent: true }
        );

        return saved.uri;
    },
};

export default inboxService;