import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export const getPushToken = async (): Promise<string | undefined> => {
    try {
        if (Platform.OS === "web" || !Device.isDevice) return undefined;

        // Channel names must match channelId in PushService.java
        if (Platform.OS === "android") {
            await Notifications.setNotificationChannelAsync("calls", {
                name: "Calls",
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 700, 900, 700],
            });
            await Notifications.setNotificationChannelAsync("messages", {
                name: "Messages",
                importance: Notifications.AndroidImportance.HIGH,
            });
        }

        let { status } = await Notifications.getPermissionsAsync();
        if (status !== "granted") {
            ({ status } = await Notifications.requestPermissionsAsync());
        }
        if (status !== "granted") return undefined;

        const projectId =
            Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

        const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
        return data;
    } catch (error) {
        console.warn("Could not get push token", error);
        return undefined;
    }
};