import { addVoIPPushTokenUpdatedListener, getVoIPPushToken, registerVoIPPush } from "expo-callkit-telecom";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { mediaDevices } from "react-native-webrtc";

import api from "./apiservice";
import userService from "./userservice";

let listening = false;

const send = async (token: string) => {
    try {
        const user = await userService.getStoredUser();
        if (user) await api.post(`/users/${user.userId}/voip-token`, { token, type: "FCM" });
    } catch (e) {
        console.log("Unable to save call token", e);
    }
};

export async function registerForCallPush() {
    if (Platform.OS !== "android") return;

    await Notifications.requestPermissionsAsync();

    try {
        const mic: any = await mediaDevices.getUserMedia({ audio: true });
        mic.getTracks().forEach((t: any) => t.stop());
    } catch (e) {
        console.log("Mic permission not given", e);
    }

    if (!listening) {
        listening = true;
        addVoIPPushTokenUpdatedListener((e) => {
            if (e.token) send(e.token);
        });
        registerVoIPPush();
    }

    const current = getVoIPPushToken();
    if (current) await send(current.token);
}