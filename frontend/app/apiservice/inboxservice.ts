
import api from "./apiservice";

function getCompanyId(): number {
    const companyId = Number(sessionStorage.getItem("companyId"));

    if (!companyId || !Number.isInteger(companyId) || companyId <= 0) {
        throw new Error("Company ID not found. Please select a company.");
    }

    return companyId;
}

function getUserId(): number {
    const userId = Number(sessionStorage.getItem("userId"));

    if (!userId || !Number.isInteger(userId) || userId <= 0) {
        throw new Error("User ID not found. Please login again.");
    }

    return userId;
}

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

const inboxService = {

    conversations: () =>
        api.get<Conversation[]>(
            "/inbox/conversations",
            {
                params: { companyId: getCompanyId() },
            }
        ),

    messages: (phone: string) =>
        api.get<InboxMessage[]>(
            `/inbox/conversations/${encodeURIComponent(phone)}/messages`,
            {
                params: { companyId: getCompanyId() },
            }
        ),

    markRead: (phone: string) =>
        api.post<void>(
            `/inbox/conversations/${encodeURIComponent(phone)}/read`,
            {},
            {
                params: { companyId: getCompanyId() },
            }
        ),

    deleteConversation: (phone: string) =>
        api.delete<void>(
            `/inbox/conversations/${encodeURIComponent(phone)}`,
            {
                params: {
                    companyId: getCompanyId(),
                },
            }
        ),

    reply: (phone: string, message: string) =>
        api.post<InboxMessage>(
            `/inbox/conversations/${encodeURIComponent(phone)}/reply`,
            {
                companyId: getCompanyId(),
                message,
            }
        ),

    replyMedia: (
        phone: string,
        file: Blob,
        filename: string,
        caption?: string
    ) => {
        const fd = new FormData();

        fd.append("file", file, filename);

        if (caption?.trim()) {
            fd.append("caption", caption.trim());
        }

        return api.post<InboxMessage>(
            `/inbox/conversations/${encodeURIComponent(phone)}/reply-media`,
            fd,
            {
                params: {
                    companyId: getCompanyId(),
                },
                transformRequest: [(data) => data],
                headers: {
                    "Content-Type": undefined,
                },
            }
        );
    },

    sendTemplate: (
        phone: string,
        request: Omit<InboxTemplateRequest, "companyId">
    ) =>
        api.post<InboxMessage>(
            `/inbox/conversations/${encodeURIComponent(phone)}/send-template`,
            {
                ...request,
                companyId: getCompanyId(),
            }
        ),

    staff: () =>
        api.get<StaffOption[]>(
            "/inbox/staff",
            {
                params: {
                    companyId: getCompanyId(),
                },
            }
        ),
    claim: (phone: string) =>
        api.post<void>(
            `/inbox/conversations/${encodeURIComponent(phone)}/claim`,
            {},
            {
                params: {
                    companyId: getCompanyId(),
                    userId: getUserId(),
                },
            }
        ),

    assign: (phone: string, staffId: number) =>
        api.post<void>(
            `/inbox/conversations/${encodeURIComponent(phone)}/assign`,
            {
                staffId,
            },
            {
                params: {
                    companyId: getCompanyId(),
                    userId: getUserId(),
                },
            }
        ),

    unassign: (phone: string) =>
        api.post<void>(
            `/inbox/conversations/${encodeURIComponent(phone)}/unassign`,
            {},
            {
                params: {
                    companyId: getCompanyId(),
                    userId: getUserId(),
                },
            }
        ),

    media: (mediaId: string) =>
        api.get<Blob>(
            `/inbox/media/${encodeURIComponent(mediaId)}`,
            {
                params: {
                    companyId: getCompanyId(),
                },
                responseType: "blob",
            }
        ),
};

export default inboxService;
