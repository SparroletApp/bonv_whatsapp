import { api } from "./api";

export interface DashboardResponseDto {
    totalCompanies: number;
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    totalContacts: number;
}

const toCounts = (response: any): DashboardResponseDto => {
    let result = response;
    while (result && result.data !== undefined) result = result.data;

    if (!result || result.totalUsers === undefined) {
        console.log("Unexpected dashboard response:", response);
        throw new Error("Invalid dashboard response");
    }
    return result;
};

const dashboardService = {
    getDashboardCounts: async (companyId: number): Promise<DashboardResponseDto> =>
        toCounts(await api.get(`/dashboard/counts/${companyId}`)),

    getAdminDashboardCounts: async (): Promise<DashboardResponseDto> =>
        toCounts(await api.get("/dashboard/admin/counts")),
};

export default dashboardService;