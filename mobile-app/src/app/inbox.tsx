import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { useCallback } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Inbox from "./pages/inbox/inbox";

export default function InboxRoute() {
    const insets = useSafeAreaInsets();

    useFocusEffect(
        useCallback(() => {
            setStatusBarStyle("light"); // white time and battery
            return () => setStatusBarStyle("dark");
        }, [])
    );

    return (
        <View style={{ flex: 1 }}>
            {/* Green strip behind the time and battery */}
            <View style={{ height: insets.top, backgroundColor: "#0b806b" }} />

            <View style={{ flex: 1, marginTop: -insets.top }}>
                <Inbox />
            </View>

            <View
                pointerEvents="none"
                style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: "#0b806b" }}
            />
        </View>
    );
}