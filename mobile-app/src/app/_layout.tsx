import { Ionicons } from "@expo/vector-icons";
import { DarkTheme, DefaultTheme, Tabs, ThemeProvider, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, View, useColorScheme } from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import inboxService, { onUnreadChange } from "../../lib/inboxservice";
import IncomingCall from "../../lib/incomingcall";
import { countUnseenMissed, onLogChange } from "../../lib/incominglog";
import userService from "../../lib/userservice";
import { saveVoipToken } from "../../lib/voiptoken";
import UserLogin from "./pages/login/user-login";

SplashScreen.preventAutoHideAsync();

const TABS = [
  { name: "index", title: "Home", icon: "home-outline" },
  { name: "inbox", title: "Inbox", icon: "chatbubbles-outline" },
  { name: "calls", title: "Calls", icon: "call-outline" },
] as const;

const HIDDEN = [
  "explore",
  "pages/home/home.styles",
  "pages/home/home",
  "pages/inbox/inbox.styles",
  "pages/inbox/inbox",
  "pages/calls/calls.styles",
  "pages/calls/calls",
  "pages/login/user-login.styles",
  "pages/login/user-login",
];

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [missedCount, setMissedCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const bottomSpace = insets.bottom + 12;
  const onInbox = usePathname() === "/inbox";

  useEffect(() => {
    userService
      .isLoggedIn()
      .then(setLoggedIn)
      .catch(() => setLoggedIn(false));
  }, []);

  useEffect(() => {
    if (!loggedIn) {
      setUnreadCount(0);
      return;
    }

    const onInbox = usePathname() === "/inbox";

    const unsubscribe = onUnreadChange(setUnreadCount);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      // The Inbox tab already fetches every second, and the app needn't poll in the background
      if (!onInbox && AppState.currentState !== "background") {
        await inboxService.conversations().catch((e) => console.log("Unread check failed", e?.message));
      }
      if (!stopped) timer = setTimeout(poll, 1000);
    };
    poll();

    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [loggedIn, onInbox]);

  useEffect(() => {
    if (loggedIn !== null) {
      SplashScreen.hideAsync();
    }
  }, [loggedIn]);

  useEffect(() => {
    const refresh = () => {
      countUnseenMissed().then(setMissedCount);
    };
    refresh();
    return onLogChange(refresh);
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    userService
      .getStoredUser()
      .then(async (user) => {
        if (!user) return;
        await saveVoipToken(user.userId);
        console.log("VoIP token step finished for user", user.userId);
      })
      .catch((e) => console.warn("VoIP token save failed", e?.response?.status, e?.message));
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
        <>
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarActiveTintColor: "#064e45",
              tabBarInactiveTintColor: "#888888",
              tabBarStyle: {
                height: 60 + bottomSpace,
                paddingTop: 8,
                paddingBottom: bottomSpace,
              },
              tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
            }}
          >
            {TABS.map((tab) => (
              <Tabs.Screen
                key={tab.name}
                name={tab.name}
                options={{
                  title: tab.title,
                  tabBarBadge:
                    tab.name === "calls" && missedCount > 0
                      ? missedCount
                      : tab.name === "inbox" && unreadCount > 0
                        ? unreadCount
                        : undefined,
                  tabBarBadgeStyle: { backgroundColor: "#EA3B4A", color: "#FFFFFF" },
                  tabBarIcon: ({ focused, size }) => (
                    <Ionicons
                      name={tab.icon}
                      size={size}
                      color={focused ? "#064e45" : "#888888"}
                    />
                  ),
                }}
              />
            ))}

            {HIDDEN.map((name) => (
              <Tabs.Screen key={name} name={name} options={{ href: null }} />
            ))}
          </Tabs>

          <IncomingCall />
        </>
      ) : (
        <UserLogin onLoginSuccess={() => setLoggedIn(true)} />
      )}
    </ThemeProvider>
  );
}