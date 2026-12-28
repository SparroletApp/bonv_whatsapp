import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import { useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, styles } from "./user-login.styles";
import userService from "../../../../lib/userservice";

type UserLoginProps = {
    onLoginSuccess: () => void;
};

const getErrorMessage = (error: unknown): string => {
    if (axios.isAxiosError(error)) {
        if (!error.response) {
            return "Cannot reach the server. Check your internet and API URL.";
        }
        if (error.response.status === 401) {
            return "Wrong email or password.";
        }
        return error.response.data?.message ?? "Login failed. Please try again.";
    }
    return "Login failed. Please try again.";
};

function UserLogin({ onLoginSuccess }: UserLoginProps) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleLogin = async () => {
        if (loading) return;

        if (!email.trim() || !password) {
            setError("Please enter email and password.");
            return;
        }

        setError("");
        setLoading(true);

        try {
            await userService.login({ email: email.trim(), password });
            onLoginSuccess();
        } catch (err) {
            setError(getErrorMessage(err));
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                >
                    <Text style={styles.title}>Welcome back</Text>
                    <Text style={styles.subtitle}>Login to your account</Text>

                    <Text style={styles.label}>Email</Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="mail-outline" size={20} color={COLORS.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="Enter your email"
                            placeholderTextColor={COLORS.muted}
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                    </View>

                    <Text style={styles.label}>Password</Text>
                    <View style={styles.inputBox}>
                        <Ionicons name="lock-closed-outline" size={20} color={COLORS.muted} />
                        <TextInput
                            style={styles.input}
                            placeholder="Enter your password"
                            placeholderTextColor={COLORS.muted}
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            onSubmitEditing={handleLogin}
                        />
                        <Pressable
                            onPress={() => setShowPassword((value) => !value)}
                            hitSlop={10}
                            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                        >
                            <Ionicons
                                name={showPassword ? "eye-off-outline" : "eye-outline"}
                                size={20}
                                color={COLORS.muted}
                            />
                        </Pressable>
                    </View>

                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleLogin}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color={COLORS.white} />
                        ) : (
                            <Text style={styles.buttonText}>Login</Text>
                        )}
                    </Pressable>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

export default UserLogin;