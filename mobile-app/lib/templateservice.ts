import { api } from "./api";
import userService from "./userservice";

export interface TemplateButton {
    type: "QUICK_REPLY" | "URL" | "PHONE_NUMBER";
    text: string;
    url?: string;
    phoneNumber?: string;
}

export type TemplateCreateHeaderType =
    | "NONE"
    | "TEXT"
    | "IMAGE"
    | "VIDEO"
    | "DOCUMENT";

export interface TemplateCreateRequest {
    name: string;
    language: string;
    category: "MARKETING" | "UTILITY";
    headerType?: TemplateCreateHeaderType;
    headerText?: string;
    headerMediaHandle?: string;
    body: string;
    bodyExamples: string[];
    footerText?: string;
    buttons: TemplateButton[];
}

export interface TemplateResponse {
    id: number;
    name: string;
    language: string;
    category: string;
    headerText: string | null;
    headerType?: TemplateCreateHeaderType;
    headerMediaHandle: string | null;
    headerMediaUrl: string | null;
    body: string;
    footerText: string | null;
    buttonsJson: string | null;
    variableCount: number;
    status: string;
    rejectionReason: string | null;
    createdAt: string;
}

export interface TemplateMediaUploadResponse {
    handle: string;
}

export interface ButtonRule {
    id: number;
    sourceTemplateId: number;
    sourceTemplateName: string;
    buttonIndex: number;
    buttonText: string;
    targetTemplateId: number;
    targetTemplateName: string;
    targetTemplateStatus: string;
}

export interface ButtonRuleRequest {
    buttonIndex: number;
    targetTemplateId: number;
}

// A file picked on the phone
export interface TemplateMediaFile {
    uri: string;
    name: string;
    type: string;
}

// The web app used sessionStorage; the app reads the saved login instead
const getCompanyHeaders = async (): Promise<Record<string, string>> => {
    const stored = await userService.getStoredUser();
    const user =
        stored && (stored.user ?? (await userService.getUserById({ id: stored.userId })));

    if (!user?.companyId) {
        throw new Error("Company ID not found. Please login again.");
    }

    return { "X-Company-Id": String(user.companyId) };
};

const templateService = {
    list: async (status?: string) =>
        api.get<TemplateResponse[]>(
            `/templates${status ? `?status=${encodeURIComponent(status)}` : ""}`,
            { headers: await getCompanyHeaders() }
        ),

    create: async (req: TemplateCreateRequest) =>
        api.post<TemplateResponse>("/templates", req, {
            headers: await getCompanyHeaders(),
        }),

    uploadMediaSample: async (type: "IMAGE" | "VIDEO", file: TemplateMediaFile) => {
        const formData = new FormData();

        formData.append("type", type);
        // React Native uploads a file from its uri
        formData.append("file", file as unknown as Blob);

        return api.post<TemplateMediaUploadResponse>("/templates/media-sample", formData, {
            headers: await getCompanyHeaders(),
            timeout: 300000,
        });
    },

    sync: async () =>
        api.post<TemplateResponse[]>("/templates/sync", {}, {
            headers: await getCompanyHeaders(),
        }),

    getButtonRules: async (templateId: number) =>
        api.get<ButtonRule[]>(`/templates/${templateId}/button-rules`, {
            headers: await getCompanyHeaders(),
        }),

    saveButtonRules: async (templateId: number, rules: ButtonRuleRequest[]) =>
        api.put<ButtonRule[]>(`/templates/${templateId}/button-rules`, { rules }, {
            headers: await getCompanyHeaders(),
        }),
};

export default templateService;