import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { useCallback } from "react";
import { SafeAreaView } from "react-native-safe-area-context";

import Calls from "./pages/calls/calls";

export default function CallRoute() {
    useFocusEffect(
        useCallback(() => {
            setStatusBarStyle("light"); 
            return () => setStatusBarStyle("dark");
        }, [])
    );

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: "#064e45" }} edges={["top"]}>
            <Calls />
        </SafeAreaView>
    );
}