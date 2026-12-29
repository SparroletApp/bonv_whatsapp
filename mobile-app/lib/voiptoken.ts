import AsyncStorage from "@react-native-async-storage/async-storage";
import {
    addVoIPPushTokenUpdatedListener,
    getVoIPPushToken,
    registerVoIPPush,
} from "expo-callkit-telecom";
import { Platform } from "react-native";

import { api } from "./api";

const VOIP_KEY = "voip_token";

const readToken = (): Promise<string | null> =>
    new Promise((resolve) => {
        const sub = addVoIPPushTokenUpdatedListener((event) => {
            if (event.token) done(event.token);
        });
        const timer = setTimeout(() => done(null), 8000);

        function done(token: string | null) {
            clearTimeout(timer);
            sub.remove();
            resolve(token);
        }

        registerVoIPPush();
        const current = getVoIPPushToken();
        if (current?.token) done(current.token);
    });

export const saveVoipToken = async (userId: number): Promise<void> => {
    const token = await readToken();
    if (!token) {
        console.warn("No call token. Check google-services.json and rebuild.");
        return;
    }

    await api.post(`/users/${userId}/voip-token`, { token, type: Platform.OS });
    await AsyncStorage.setItem(VOIP_KEY, token);
};

export const removeVoipToken = async (userId: number): Promise<void> => {
    const token = await AsyncStorage.getItem(VOIP_KEY);
    if (!token) return;

    await api.post(`/users/${userId}/voip-token/delete`, { token, type: Platform.OS });
    await AsyncStorage.removeItem(VOIP_KEY);
};