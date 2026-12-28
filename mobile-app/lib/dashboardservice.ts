import { api } from "./api";

export interface DashboardResponseDto {
    totalCompanies: number;
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    totalContacts: number;
}

const dashboardService = {
    getDashboardCounts: (companyId: number): Promise<DashboardResponseDto> =>
        api.get<DashboardResponseDto>(`/dashboard/counts/${companyId}`),

    getAdminDashboardCounts: (): Promise<DashboardResponseDto> =>
        api.get<DashboardResponseDto>("/dashboard/admin/counts"),
};

export default dashboardService;