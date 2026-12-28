import { Ionicons } from "@expo/vector-icons";
import { DarkTheme, DefaultTheme, Tabs, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { ActivityIndicator, View, useColorScheme } from "react-native";

import userService from "../../lib/userservice";
import UserLogin from "./pages/login/user-login";

SplashScreen.preventAutoHideAsync();

const TABS = [
  { name: "index", title: "Home", icon: "home-outline" },
  { name: "inbox", title: "Inbox", icon: "chatbubbles-outline" },
  { name: "calls", title: "Calls", icon: "call-outline" },
  { name: "contacts", title: "Contacts", icon: "people-outline" },
] as const;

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
          {TABS.map((tab) => (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              options={{
                title: tab.title,
                tabBarIcon: ({ size }) => <Ionicons name={tab.icon} size={size} color="#043c35" />,
              }}
            />
          ))}

          {/* These files are not tabs, so hide them from the bottom bar */}
          {[
            "explore",
            "pages/home/home.styles",
            "pages/home/home",
            "pages/inbox/inbox.styles",
            "pages/inbox/inbox",
            "pages/layout/footer.styles",
            "pages/layout/footer",
            "pages/login/user-login.styles",
            "pages/login/user-login",
          ].map((name) => (
            <Tabs.Screen key={name} name={name} options={{ href: null }} />
          ))}
        </Tabs>
      ) : (
        <UserLogin onLoginSuccess={() => setLoggedIn(true)} />
      )}
    </ThemeProvider>
  );
}