import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

import api from "./apiservice";
import userService from "./userservice";

export async function registerForCalls() {
    await Notifications.setNotificationChannelAsync("calls", {
        name: "Incoming calls",
        importance: Notifications.AndroidImportance.MAX,
        sound: "default",
        vibrationPattern: [0, 700, 900, 700],
    });

    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return;

    const token = await Notifications.getExpoPushTokenAsync({
        projectId: Constants.expoConfig?.extra?.eas?.projectId,
    });

    const stored = await userService.getStoredUser();
    if (stored) await api.post(`/users/${stored.userId}/push-token`, { token: token.data });
}