import { api } from "./api";

export interface CategoryResponseDto {
    id: number;
    categoryName: string;
    createdAt: string;
    updatedAt: string | null;
}

export interface CategoryCreateDto {
    categoryName: string;
    companyId: number;
}

export interface CategoryUpdateDto {
    id: number;
    categoryName: string;
    companyId: number;
}

export interface CategoryIdDto {
    id: number;
}

export interface CompanyIdDto {
    companyId: number;
}

const categoryService = {
    createCategory: (data: CategoryCreateDto): Promise<CategoryResponseDto> =>
        api.post<CategoryResponseDto>("/categories/create", data),

    getAllCategories: (): Promise<CategoryResponseDto[]> =>
        api.post<CategoryResponseDto[]>("/categories/get-all", {}),

    getCategoriesByCompanyId: (data: CompanyIdDto): Promise<CategoryResponseDto[]> =>
        api.post<CategoryResponseDto[]>("/categories/get-by-company-id", data),

    getCategoryById: (data: CategoryIdDto): Promise<CategoryResponseDto> =>
        api.post<CategoryResponseDto>("/categories/get-by-id", data),

    updateCategory: (data: CategoryUpdateDto): Promise<CategoryResponseDto> =>
        api.post<CategoryResponseDto>("/categories/update", data),

    deleteCategory: (data: CategoryIdDto): Promise<string> =>
        api.post<string>("/categories/delete", data),
};

export default categoryService;