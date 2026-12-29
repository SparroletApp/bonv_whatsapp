import AsyncStorage from "@react-native-async-storage/async-storage";

import { api } from "./api";
import { getPushToken } from "./pushtoken";
import { removeVoipToken, saveVoipToken } from "./voiptoken";

export interface UserCreateDto {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role: string;
    companyId?: number | null;
}

export interface LoginUserDto {
    email: string;
    password: string;
    pushToken?: string;
}

export interface UserIdDto {
    id: number;
}

export interface CompanyIdDto {
    companyId: number;
}

export interface UserUpdateDto {
    id: number;
    name: string;
    email: string;
    phone?: string;
    role: string;
    companyId?: number | null;
    password?: string;
}

export interface UserResponseDto {
    id: number;
    name: string;
    email: string;
    password?: string;
    phone?: string;
    role: string;
    status?: boolean;
    companyId?: number | null;
    companyName?: string | null;
    createdAt?: string;
    updatedAt?: string;
}

export interface AuthResponseDto {
    userId: number;
    accessToken: string;
    tokenType?: string;
    user?: UserResponseDto;
}

export interface ForgotPasswordDto {
    email: string;
}

export interface VerifyOtpDto {
    email: string;
    otp: string;
}

export interface ResetPasswordDto {
    email: string;
    newPassword: string;
}

export interface StoredUser {
    userId: number;
    user?: Omit<UserResponseDto, "password">;
}

const TOKEN_KEY = "access_token";
const USER_KEY = "user_details";

const saveSession = async (data: AuthResponseDto): Promise<void> => {
    if (!data?.accessToken) {
        throw new Error("Login response has no access token");
    }

    const details: StoredUser = { userId: data.userId };

    if (data.user) {
        // Never store the password on the phone
        const { password, ...safeUser } = data.user;
        details.user = safeUser;
    }

    await AsyncStorage.setItem(TOKEN_KEY, data.accessToken);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(details));
};

const userService = {
    register: (data: UserCreateDto): Promise<AuthResponseDto> =>
        api.post<AuthResponseDto>("/user/register", data, { auth: false }),

    login: async (data: LoginUserDto): Promise<AuthResponseDto> => {
        // undefined if permission is denied or not on a real phone
        const pushToken = await getPushToken();

        const response = await api.post<AuthResponseDto>(
            "/user/login",
            { ...data, pushToken },
            { auth: false },
        );
        await saveSession(response);
        saveVoipToken(response.userId).catch(console.warn);
        return response;
    },

    logout: async (): Promise<void> => {
        const stored = await userService.getStoredUser();
        if (stored) {
            await removeVoipToken(stored.userId).catch(console.warn);
        }

        await AsyncStorage.removeItem(TOKEN_KEY);
        await AsyncStorage.removeItem(USER_KEY);
    },

    isLoggedIn: async (): Promise<boolean> =>
        Boolean(await AsyncStorage.getItem(TOKEN_KEY)),

    getStoredUser: async (): Promise<StoredUser | null> => {
        const value = await AsyncStorage.getItem(USER_KEY);
        return value ? (JSON.parse(value) as StoredUser) : null;
    },

    getAllUsers: (): Promise<UserResponseDto[]> =>
        api.post<UserResponseDto[]>("/user/all", {}),

    getUserById: (data: UserIdDto): Promise<UserResponseDto> =>
        api.post<UserResponseDto>("/user/get-by-id", data),

    getUsersByCompanyId: (data: CompanyIdDto): Promise<UserResponseDto[]> =>
        api.post<UserResponseDto[]>("/user/get-by-company-id", data),

    updateUser: (data: UserUpdateDto): Promise<UserResponseDto> =>
        api.post<UserResponseDto>("/user/update", data),

    deleteUser: (data: UserIdDto): Promise<string> =>
        api.post<string>("/user/delete", data),

    forgotPassword: (data: ForgotPasswordDto): Promise<string> =>
        api.post<string>("/user/forgot-password", data, { auth: false }),

    verifyOtp: (data: VerifyOtpDto): Promise<string> =>
        api.post<string>("/user/verify-otp", data, { auth: false }),

    resetPassword: (data: ResetPasswordDto): Promise<string> =>
        api.post<string>("/user/reset-password", data, { auth: false }),
};

export default userService;