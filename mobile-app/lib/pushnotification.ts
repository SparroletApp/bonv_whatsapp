import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

import api from "./apiservice";
import userService from "./userservice";

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
    }),
});


export async function registerForCalls() {
    await Notifications.setNotificationChannelAsync("calls", {
        name: "Incoming calls",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 700, 900, 700],
    });

    await Notifications.setNotificationChannelAsync("messages", {
        name: "Messages",
        importance: Notifications.AndroidImportance.HIGH,
        sound: "default",
    });

    const { granted } = await Notifications.requestPermissionsAsync();
    console.log("PUSH permission:", granted);
    if (!granted) return;

    const token = await Notifications.getExpoPushTokenAsync({
        projectId:
            Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId,
    });
    console.log("PUSH token:", token.data);

    const stored = await userService.getStoredUser();
    if (stored) {
        await api.post(`/users/${stored.userId}/push-token`, { token: token.data });
        console.log("PUSH token saved for user", stored.userId);
    }
}