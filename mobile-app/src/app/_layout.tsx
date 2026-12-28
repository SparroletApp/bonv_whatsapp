import { Ionicons } from "@expo/vector-icons";
import { DarkTheme, DefaultTheme, Tabs, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { ActivityIndicator, View, useColorScheme } from "react-native";

import userService from "../../lib/userservice";
import UserLogin from "./pages/login/user-login";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    userService.isLoggedIn()
      .then(setLoggedIn)
      .catch(() => setLoggedIn(false));
  }, []);

  useEffect(() => {
    if (loggedIn !== null) {
      SplashScreen.hideAsync();
    }
  }, [loggedIn]);

  if (loggedIn === null) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#064e45" />
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      {loggedIn ? (
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: "#064e45",
            tabBarInactiveTintColor: "#888888",
            tabBarStyle: {
              height: 65,
              paddingTop: 8,
              paddingBottom: 8,
            },
            tabBarLabelStyle: {
              fontSize: 12,
              fontWeight: "600",
            },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: "Home",
              tabBarIcon: ({ color, size }) => (
                <Ionicons
                  name="home-outline"
                  size={size}
                  color="#043c35"
                />
              ),
            }}
          />

          <Tabs.Screen
            name="inbox"
            options={{
              title: "Inbox",
              tabBarIcon: ({ color, size }) => (
                <Ionicons
                  name="chatbubbles-outline"
                  size={size}
                  color="#043c35"
                />
              ),
            }}
          />

          <Tabs.Screen
            name="contacts"
            options={{
              title: "Contacts",
              tabBarIcon: ({ color, size }) => (
                <Ionicons
                  name="people-outline"
                  size={size}
                  color="#043c35"
                />
              ),
            }}
          />
        </Tabs>
      ) : (
        <UserLogin onLoginSuccess={() => setLoggedIn(true)} />
      )}
    </ThemeProvider>
  );
}