import { api } from "./api";

export interface ContactCreateDto {
    name?: string | null;
    phone: string;
    email?: string | null;
    categoryIds: number[];
    companyId: number;
}

export interface ContactResponseDto {
    id: number;
    name: string | null;
    phone: string;
    email: string | null;
    categoryIds: number[];
    createdAt: string;
    updatedAt: string | null;
}

export interface ContactUpdateDto extends ContactCreateDto {
    id: number;
}

export interface CategoryIdDto {
    id: number;
}

export interface ContactIdDto {
    id: number;
}

export interface BroadcastAssignContactsDto {
    broadcastId: number;
    contactIds: number[];
}

export interface ApiErrorResponse {
    status: number;
    message: string;
}

export interface ContactCompanyIdDto {
    companyId: number;
}

export interface BroadcastIdDto {
    id: number;
}

const contactService = {
    createContact: (data: ContactCreateDto): Promise<ContactResponseDto> =>
        api.post<ContactResponseDto>("/contacts/create", data),

    getAllContacts: (): Promise<ContactResponseDto[]> =>
        api.post<ContactResponseDto[]>("/contacts/get-all", {}),

    getContactById: (data: ContactIdDto): Promise<ContactResponseDto> =>
        api.post<ContactResponseDto>("/contacts/get-by-id", data),

    updateContact: (data: ContactUpdateDto): Promise<ContactResponseDto> =>
        api.post<ContactResponseDto>("/contacts/update", data),

    deleteContact: (data: ContactIdDto): Promise<string> =>
        api.post<string>("/contacts/delete", data),

    assignContactsToBroadcast: (data: BroadcastAssignContactsDto): Promise<string> =>
        api.post<string>("/contacts/assign-broadcast", data),

    getContactsByCategoryId: (data: CategoryIdDto): Promise<ContactResponseDto[]> =>
        api.post<ContactResponseDto[]>("/contacts/get-by-category", data),

    getContactsByBroadcastId: (data: BroadcastIdDto): Promise<ContactResponseDto[]> =>
        api.post<ContactResponseDto[]>("/contacts/get-by-broadcast", data),

    getContactsByCompanyId: (data: ContactCompanyIdDto): Promise<ContactResponseDto[]> =>
        api.post<ContactResponseDto[]>("/contacts/get-by-company", data),
};

export default contactService;