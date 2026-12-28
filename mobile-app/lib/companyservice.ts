import { api } from "./api";
import userService from "./userservice";

export interface CompanyRequestDto {
    companyName: string;
    mailUsername: string;
    mailPassword: string;
    whatsappAccessToken?: string;
    whatsappApiVersion?: string;
    whatsappAppId?: string;
    whatsappBusinessAccountId?: string;
    whatsappPhoneNumberId?: string;
    whatsappVerifyToken?: string;
    whatsappAppSecret?: string;
}

export interface CompanyIdDto {
    id: number;
}

export interface CompanyUpdateDto extends CompanyRequestDto {
    id: number;
}

export interface CompanyResponseDto {
    id: number;
    companyName: string;
    mailUsername: string;
    whatsappAccessToken?: string;
    whatsappApiVersion?: string;
    whatsappAppId?: string;
    whatsappBusinessAccountId?: string;
    whatsappPhoneNumberId?: string;
    whatsappVerifyToken?: string;
    whatsappAppSecret?: string;
    whatsappConnected?: boolean;
    mailPassword?: string;
    createdAt: string;
    updatedAt: string;
}

// The web app used sessionStorage; the app reads the saved login instead
const getCompanyId = async (): Promise<number> => {
    const stored = await userService.getStoredUser();

    if (!stored) {
        throw new Error("Company ID not found. Please login again.");
    }

    const user = stored.user ?? (await userService.getUserById({ id: stored.userId }));

    if (!user.companyId) {
        throw new Error("Company ID not found. Please login again.");
    }

    return user.companyId;
};

const companyService = {
    createCompany: (dto: CompanyRequestDto): Promise<CompanyResponseDto> =>
        api.post<CompanyResponseDto>("/companies/create", dto),

    getAllCompanies: (): Promise<CompanyResponseDto[]> =>
        api.post<CompanyResponseDto[]>("/companies/get-all", {}),

    getCompanyById: (dto: CompanyIdDto): Promise<CompanyResponseDto> =>
        api.post<CompanyResponseDto>("/companies/get-by-id", dto),

    updateCompany: (dto: CompanyUpdateDto): Promise<CompanyResponseDto> =>
        api.post<CompanyResponseDto>("/companies/update", dto),

    deleteCompany: (dto: CompanyIdDto): Promise<string> =>
        api.post<string>("/companies/delete", dto),

    disconnectWhatsApp: async (): Promise<{ message: string }> => {
        const companyId = await getCompanyId();

        return api.delete<{ message: string }>("/companies/disconnect", {
            headers: { "X-Company-Id": String(companyId) },
        });
    },
};

export default companyService;