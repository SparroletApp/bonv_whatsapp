import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import {
    RecordingPresets,
    requestRecordingPermissionsAsync,
    setAudioModeAsync,
    useAudioPlayer,
    useAudioPlayerStatus,
    useAudioRecorder,
    useAudioRecorderState,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "expo-router";
import * as Sharing from "expo-sharing";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { ImageBackground } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useCall } from "../../../../lib/call";
import categoryService from "../../../../lib/categoryservice";
import companyService from "../../../../lib/companyservice";
import contactService from "../../../../lib/contactservice";
import inboxService, { Conversation, getSession, InboxMessage, StaffOption, UploadFile } from "../../../../lib/inboxservice";
import templateService from "../../../../lib/templateservice";
import { COLORS, styles } from "./inbox.styles";


type Template = {
    id: number;
    name: string;
    language: string;
    category?: string;
    status?: string;
    body: string;
    headerType?: string | null;
    headerText?: string | null;
    footerText?: string | null;
};
type Category = { id: number; categoryName: string };
type Contact = any;
type Filter = "ALL" | "UNASSIGNED" | "UNREAD" | "CLOSED";

const FILTERS: { label: string; value: Filter }[] = [
    { label: "All", value: "ALL" },
    { label: "Unassigned", value: "UNASSIGNED" },
    { label: "Unread", value: "UNREAD" },
    { label: "Closed", value: "CLOSED" },
];
const MAX_SIZE = 16 * 1024 * 1024;
const DOCUMENT_TYPES = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "audio/*",
];


function unwrap<T>(response: any): T {
    let result = response;
    while (result && !Array.isArray(result) && typeof result === "object" && result.data !== undefined) {
        result = result.data;
    }
    return result as T;
}

const errorText = (e: any): string =>
    e?.response?.data?.message || e?.message || "Something went wrong.";

const digits = (phone: unknown) => String(phone ?? "").replace(/\D/g, "");

const samePhone = (a: unknown, b: unknown) => {
    const x = digits(a);
    const y = digits(b);
    if (!x || !y) return false;
    return x === y || (x.length >= 10 && y.length >= 10 && x.slice(-10) === y.slice(-10));
};

const contactPhone = (c: Contact) => c.phone ?? c.contactPhone ?? c.mobile ?? c.phoneNumber;
const contactName = (c: Contact) => String(c.name || c.contactName || "").trim();

const contactCategoryIds = (c: Contact): number[] =>
    [
        ...(Array.isArray(c.categoryIds) ? c.categoryIds : []),
        c.categoryId,
        c.category?.id,
        ...(Array.isArray(c.categories)
            ? c.categories.map((item: any) => (typeof item === "object" ? item.id : item))
            : []),
    ].map(Number);

const initials = (name: string) =>
    name?.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

const toTime = (value: string | number) => {
    if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
    return new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`).getTime();
};

// Unread chats first, then newest message first
const byUnreadThenLatest = (a: Conversation, b: Conversation) =>
    Number(b.unreadCount > 0) - Number(a.unreadCount > 0) ||
    (toTime(b.lastMessageAt) || 0) - (toTime(a.lastMessageAt) || 0);

const clock = (value: string) => {
    const time = value ? toTime(value) : NaN;
    if (Number.isNaN(time)) return "";
    return new Date(time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const remaining = (c: Conversation | null | undefined, now: number) => {
    if (!c?.windowExpiresAt) return 0;
    const expiry = toTime(c.windowExpiresAt);
    return Number.isFinite(expiry) ? Math.max(0, expiry - now) : 0;
};

const duration = (ms: number) => {
    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
};

const mmss = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const variables = (body: string) =>
    [...new Set(Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g), (m) => Number(m[1])))].sort((a, b) => a - b);

const tick = (status: string | null) =>
    ({ SENT: "✓", DELIVERED: "✓✓", READ: "✓✓", FAILED: "⚠" } as Record<string, string>)[status || ""] ?? "…";

function FormattedText({ text }: { text: string }) {
    const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
    return (
        <Text style={styles.messageText} selectable>
            {parts.map((part, i) => {
                const mark = part[0];
                const wrapped = part.length > 2 && "*_~".includes(mark) && part.endsWith(mark);
                if (!wrapped) return part;
                const style = mark === "*" ? styles.bold : mark === "_" ? styles.italic : styles.strike;
                return <Text key={i} style={style}>{part.slice(1, -1)}</Text>;
            })}
        </Text>
    );
}

function AudioMessage({ uri }: { uri: string }) {
    const player = useAudioPlayer(uri);
    const status = useAudioPlayerStatus(player);

    const toggle = async () => {
        if (status.playing) return player.pause();
        if (status.duration && status.currentTime >= status.duration - 0.2) await player.seekTo(0);
        player.play();
    };

    return (
        <Pressable style={styles.fileRow} onPress={toggle}>
            <Ionicons name={status.playing ? "pause-circle" : "play-circle"} size={34} color={COLORS.primary} />
            <Text style={styles.fileText}>{mmss(status.currentTime)} / {mmss(status.duration || 0)}</Text>
        </Pressable>
    );
}

function VideoMessage({ uri }: { uri: string }) {
    const player = useVideoPlayer(uri);
    return <VideoView player={player} style={styles.media} nativeControls />;
}

function MediaMessage({ m, type }: { m: InboxMessage; type: string }) {
    const [uri, setUri] = useState("");
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setFailed(false);

        if (m.mediaId) {
            inboxService
                .media(m.mediaId, m.mimeType)
                .then((local) => !cancelled && setUri(local))
                .catch(() => !cancelled && setFailed(true));
        } else if (m.headerMediaUrl) {
            setUri(m.headerMediaUrl);
        } else {
            setFailed(true);
        }

        return () => {
            cancelled = true;
        };
    }, [m.mediaId, m.mimeType, m.headerMediaUrl]);

    const openDocument = async () => {
        try {
            let local = uri;
            if (uri.startsWith("http")) {
                const folder = new Directory(Paths.cache, "inbox-docs");
                folder.create({ idempotent: true, intermediates: true });
                const target = new File(folder, `document-${m.id}.pdf`);
                local = (await File.downloadFileAsync(uri, target, { idempotent: true })).uri;
            }
            await Sharing.shareAsync(local, m.mimeType ? { mimeType: m.mimeType } : undefined);
        } catch (e) {
            Alert.alert("Unable to open document", errorText(e));
        }
    };

    if (failed) return <Text style={styles.muted}>Media unavailable</Text>;
    if (!uri) return <ActivityIndicator color={COLORS.primary} style={styles.mediaLoading} />;
    if (type === "IMAGE") {
        return <Image source={{ uri }} style={styles.media} resizeMode="cover" onError={() => setFailed(true)} />;
    }
    if (type === "VIDEO") return <VideoMessage uri={uri} />;
    if (type === "AUDIO") return <AudioMessage uri={uri} />;

    return (
        <Pressable style={styles.fileRow} onPress={openDocument}>
            <Ionicons name="document-text-outline" size={28} color={COLORS.primary} />
            <Text style={styles.fileText}>Open document</Text>
        </Pressable>
    );
}

const isSpecial = (text?: string) =>
    /^\[(contact\]|location\]|poll|unsupported)/i.test(text || "");

function SpecialContent({ text }: { text: string }) {
    const [first, ...lines] = text.split("\n");

    if (first !== "[contact]" && first !== "[location]") {
        return <Text style={styles.muted}>{text.replace(/^\[|\]$/g, "")}</Text>;
    }

    return (
        <View style={styles.card}>
            <Text style={styles.cardTitle}>
                {first === "[contact]" ? "👤 Contact" : "📍 Location"}
            </Text>
            {lines.map((line, i) => {
                const url = line.startsWith("https://maps.google.com/")
                    ? line
                    : line.startsWith("Phone: ")
                        ? `tel:${line.slice(7).replace(/[^\d+]/g, "")}`
                        : null;

                return (
                    <Text
                        key={i}
                        style={[styles.messageText, url ? styles.link : null]}
                        onPress={url ? () => Linking.openURL(url) : undefined}
                    >
                        {line.startsWith("https://") ? "Open in Maps" : line}
                    </Text>
                );
            })}
        </View>
    );
}

function MessageBubble({ m }: { m: InboxMessage }) {
    const outgoing = m.direction === "OUTBOUND";
    const type = (m.messageType?.toUpperCase() === "TEMPLATE" ? m.headerType : m.messageType)?.toUpperCase() ?? "";
    const isMedia = ["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"].includes(type);
    const placeholder = /^\[(IMAGE|VIDEO|AUDIO|DOCUMENT)\]$/i.test((m.text || "").trim());
    const isDoc = m.messageType?.toUpperCase() === "DOCUMENT" && m.text?.startsWith("[document] ");
    const [docLine, ...captionLines] = (m.text || "").split("\n");
    const body = isDoc ? captionLines.join("\n") : m.text;
    return (
        <View style={[styles.bubble, outgoing ? styles.bubbleOut : styles.bubbleIn]}>
            {m.headerText ? <Text style={styles.headerText}>{m.headerText}</Text> : null}
            {isMedia ? <MediaMessage m={m} type={type} /> : null}
            {isDoc ? <Text style={styles.fileText}>{docLine.slice(11)}</Text> : null}
            {isSpecial(m.text)
                ? <SpecialContent text={m.text} />
                : body && !placeholder ? <FormattedText text={body} /> : null}
            {m.footerText ? <Text style={styles.muted}>{m.footerText}</Text> : null}
            {m.errorMessage ? <Text style={styles.errorText}>{m.errorMessage}</Text> : null}
            <Text style={[styles.meta, m.status === "READ" && outgoing && styles.metaRead]}>
                {clock(m.createdAt)} {outgoing ? tick(m.status) : ""}
            </Text>
            {m.buttons?.map((b, i) => (
                <Text key={b.id ?? i} style={styles.templateButton}>{b.title}</Text>
            ))}
        </View>
    );
}

function ConversationRow({ c, now, onPress }: { c: Conversation; now: number; onPress: () => void }) {
    const unread = c.unreadCount > 0;
    const left = remaining(c, now);
    return (
        <Pressable style={[styles.row, unread && styles.rowUnread]} onPress={onPress}>
            <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(c.name)}</Text>
            </View>
            <View style={styles.flex}>
                <View style={styles.between}>
                    <Text style={[styles.name, unread && styles.nameUnread]} numberOfLines={1}>
                        {c.name || c.phone}
                    </Text>
                    <Text style={[styles.muted, unread && styles.timeUnread]}>{clock(c.lastMessageAt)}</Text>
                </View>
                <View style={styles.between}>
                    <Text style={[styles.previewText, unread && styles.previewUnread]} numberOfLines={1}>
                        {c.lastDirection === "OUTBOUND" ? `${tick(c.lastMessageStatus)} ` : ""}
                        {c.lastMessage || "No messages yet"}
                    </Text>
                    {unread ? <Text style={styles.badge}>{c.unreadCount}</Text> : null}
                </View>
                <Text style={styles.tag}>
                    {left > 0 ? `${duration(left)} left` : "Window closed"}
                    {" · "}
                    {c.assignedToId == null ? "Unassigned" : c.assignedToMe ? "Assigned to you" : c.assignedToName}
                </Text>
            </View>
        </Pressable>
    );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
    return (
        <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
        </Pressable>
    );
}

function IconButton(props: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    color?: string;
}) {
    return (
        <Pressable
            style={[styles.iconButton, props.disabled && styles.disabled]}
            onPress={props.onPress}
            disabled={props.disabled}
            accessibilityLabel={props.label}
        >
            <Ionicons name={props.icon} size={22} color={props.color ?? COLORS.primary} />
        </Pressable>
    );
}

function Sheet({ visible, title, onClose, children }: {
    visible: boolean;
    title: string;
    onClose: () => void;
    children: React.ReactNode;
}) {
    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView style={styles.overlay} behavior="padding">
                <Pressable
                    style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
                    onPress={onClose}
                    accessibilityLabel="Close popup"
                />
                <View style={styles.sheet}>
                    <View style={styles.between}>
                        <Text style={styles.sheetTitle}>{title}</Text>
                        <IconButton icon="close" label="Close" onPress={onClose} />
                    </View>
                    <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const confirm = (title: string, message: string, onYes: () => void) =>
    Alert.alert(title, message, [
        { text: "Cancel", style: "cancel" },
        { text: "Yes", onPress: onYes },
    ]);

function Inbox() {
    const [status, setStatus] = useState<"checking" | "ready" | "disconnected">("checking");
    const [statusError, setStatusError] = useState("");
    const [isManager, setIsManager] = useState(false);
    const [convs, setConvs] = useState<Conversation[]>([]);
    const [active, setActive] = useState<Conversation | null>(null);
    const [msgs, setMsgs] = useState<InboxMessage[]>([]);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [staff, setStaff] = useState<StaffOption[]>([]);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<Filter>("ALL");
    const [categoryId, setCategoryId] = useState<number | null>(null);
    const [text, setText] = useState("");
    const [file, setFile] = useState<UploadFile | null>(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(Date.now());
    const [sheet, setSheet] = useState<"newChat" | "assign" | "template" | "contact" | null>(null);
    const [contactSearch, setContactSearch] = useState("");
    const [newName, setNewName] = useState("");
    const [newCategories, setNewCategories] = useState<number[]>([]);
    const [templates, setTemplates] = useState<Template[]>([]);
    const [template, setTemplate] = useState<Template | null>(null);
    const [parameters, setParameters] = useState<string[]>([]);
    const activePhone = useRef<string | null>(null);
    const { startCall, screen: callScreen } = useCall();

    const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
    const recorderState = useAudioRecorderState(recorder);

    const loadConvs = useCallback(async () => {
        try {
            const data = unwrap<Conversation[]>(await inboxService.conversations());
            if (Array.isArray(data)) setConvs(data);
        } catch (e) {
            console.log("Unable to load conversations", errorText(e));
        }
    }, []);

    const loadMsgs = useCallback(async (phone: string) => {
        try {
            const data = unwrap<InboxMessage[]>(await inboxService.messages(phone));
            if (Array.isArray(data) && activePhone.current === phone) setMsgs(data);
        } catch (e) {
            console.log("Unable to load messages", errorText(e));
        }
    }, []);

    const loadContacts = useCallback(async () => {
        const { companyId } = await getSession();
        const [categoryResponse, contactResponse] = await Promise.all([
            categoryService.getCategoriesByCompanyId({ companyId }),
            contactService.getContactsByCompanyId({ companyId }),
        ]);
        const categoryData = unwrap<Category[]>(categoryResponse);
        const contactData = unwrap<Contact[]>(contactResponse);
        const list: Contact[] = Array.isArray(contactData) ? contactData : [];
        setCategories(Array.isArray(categoryData) ? categoryData : []);
        setContacts(list);
        return list;
    }, []);

    const initialize = useCallback(async () => {
        try {
            setStatusError("");
            const session = await getSession();
            setIsManager(session.role === "MANAGER");

            const company = unwrap<any>(await companyService.getCompanyById({ id: session.companyId }));
            if (!company?.whatsappBusinessAccountId || !company?.whatsappPhoneNumberId) {
                setStatus("disconnected");
                return;
            }
            setStatus("ready");
            await Promise.allSettled([
                loadConvs(),
                loadContacts(),
                inboxService.staff().then((r) => setStaff(unwrap<StaffOption[]>(r) ?? [])),
            ]);
        } catch (e) {
            setStatusError(errorText(e));
            setStatus("disconnected");
        }
    }, [loadConvs, loadContacts]);

    useEffect(() => {
        initialize();
    }, [initialize]);

    useFocusEffect(
        useCallback(() => {
            if (status !== "ready") return;
            let stopped = false;
            let timer: ReturnType<typeof setTimeout>;

            // Fetch, wait for the response, then fetch again 1 second later
            const poll = async () => {
                setNow(Date.now());
                await Promise.all([
                    loadConvs(),
                    activePhone.current ? loadMsgs(activePhone.current) : Promise.resolve(),
                ]);
                if (!stopped) timer = setTimeout(poll, 1000);
            };
            poll();

            return () => {
                stopped = true;
                clearTimeout(timer);
            };
        }, [status, loadConvs, loadMsgs])
    );
    // Mark the open chat as read, including messages that arrive while it is open
    useEffect(() => {
        if (!active) return;
        const open = convs.find((c) => samePhone(c.phone, active.phone));
        if (open && open.unreadCount > 0) {
            inboxService
                .markRead(open.phone)
                .then(loadConvs)
                .catch((e) => console.log("Unable to mark as read", errorText(e)));
        }
    }, [active, convs, loadConvs]);

    const current = convs.find((c) => samePhone(c.phone, active?.phone)) ?? active;
    const remainingMs = remaining(current, now);
    const windowOpen = remainingMs > 0;
    const isAssigned = current?.assignedToId != null;
    const canWrite = isManager || !isAssigned || current?.assignedToMe === true;
    const canReply = windowOpen && canWrite;
    const activeContact = contacts.find((c) => samePhone(contactPhone(c), active?.phone));

    const query = search.trim().toLowerCase();
    const visibleConvs = convs
        .filter((c) => {
            if (!(c.name || "").toLowerCase().includes(query) && !(c.phone || "").includes(query)) return false;
            if (filter === "UNREAD" && c.unreadCount <= 0) return false;
            if (filter === "CLOSED" && remaining(c, now) > 0) return false;
            if (filter === "UNASSIGNED" && c.assignedToId != null) return false;
            if (categoryId !== null) {
                return contacts.some(
                    (contact) => samePhone(contactPhone(contact), c.phone) && contactCategoryIds(contact).includes(categoryId)
                );
            }
            return true;
        })
        .sort(byUnreadThenLatest);

    const visibleContacts = contacts
        .filter((c) => `${contactName(c)} ${contactPhone(c)}`.toLowerCase().includes(contactSearch.trim().toLowerCase()))
        .sort((a, b) => contactName(a).localeCompare(contactName(b)));

    const openChat = async (c: Conversation) => {
        activePhone.current = c.phone;
        setActive(c);
        setMsgs([]);
        setText("");
        setFile(null);
        setError("");
        setNow(Date.now());
        await loadMsgs(c.phone);
    };

    const closeChat = async () => {
        if (recorderState.isRecording) await finishRecording(true);
        activePhone.current = null;
        setActive(null);
        setSheet(null);
    };

    const openContactChat = (contact: Contact) => {
        const phone = digits(contactPhone(contact));
        if (!phone) return;
        setSheet(null);
        openChat(
            convs.find((c) => samePhone(c.phone, phone)) ??
            ({
                phone,
                name: contactName(contact) || phone,
                unreadCount: 0,
                windowExpiresAt: null,
                assignedToId: null,
                assignedToName: null,
                assignedToMe: false,
            } as unknown as Conversation)
        );
    };

    const run = async (action: () => Promise<unknown>) => {
        const phone = activePhone.current;
        try {
            setBusy(true);
            setError("");
            await action();
            await loadConvs();
            if (phone) await loadMsgs(phone);
            return true;
        } catch (e) {
            setError(errorText(e));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const claim = () => {
        if (!active) return;
        confirm("Assign to yourself?", "Take this conversation?", () => run(() => inboxService.claim(active.phone)));
    };

    const unassign = () => {
        if (!active) return;
        confirm("Unassign?", "Remove the current assignment?", () => run(() => inboxService.unassign(active.phone)));
    };

    const assign = (member: StaffOption) => {
        if (!active) return;
        setSheet(null);
        confirm("Assign conversation?", `Assign to ${member.name}?`, () =>
            run(() => inboxService.assign(active.phone, member.id))
        );
    };

    const send = async () => {
        if (!active || !canReply || busy) return;
        const message = text.trim();
        if (!file && !message) return;
        const done = await run(() =>
            file
                ? inboxService.replyMedia(active.phone, file, message || undefined)
                : inboxService.reply(active.phone, message)
        );
        if (done) {
            setText("");
            setFile(null);
        }
    };

    const attach = (uri: string, name: string, type: string, size?: number) => {
        if (size && size > MAX_SIZE) return setError("Attachment must be 16 MB or smaller.");
        setError("");
        setFile({ uri, name, type });
    };

    const pickMedia = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.8 });
        if (result.canceled) return;
        const asset = result.assets[0];
        const type = asset.mimeType ?? (asset.type === "video" ? "video/mp4" : "image/jpeg");
        if (!["image/jpeg", "image/png", "video/mp4", "video/3gpp"].includes(type)) {
            return setError("Use a JPG, PNG, MP4 or 3GP file.");
        }
        attach(asset.uri, asset.fileName ?? `media.${type.split("/")[1]}`, type, asset.fileSize);
    };

    const pickDocument = async () => {
        const result = await DocumentPicker.getDocumentAsync({ type: DOCUMENT_TYPES, copyToCacheDirectory: true });
        if (result.canceled) return;
        const asset = result.assets[0];
        attach(asset.uri, asset.name, asset.mimeType ?? "application/pdf", asset.size);
    };

    const chooseAttachment = () =>
        Alert.alert("Attach", "What do you want to send?", [
            { text: "Photo or video", onPress: pickMedia },
            { text: "Document or audio", onPress: pickDocument },
            { text: "Cancel", style: "cancel" },
        ]);

    const startRecording = async () => {
        try {
            const permission = await requestRecordingPermissionsAsync();
            if (!permission.granted) return setError("Allow microphone access to record.");
            await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
            await recorder.prepareToRecordAsync();
            recorder.record();
        } catch (e) {
            setError(errorText(e));
        }
    };

    async function finishRecording(cancel: boolean) {
        const phone = activePhone.current;
        try {
            await recorder.stop();
            await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        } catch (e) {
            return setError(errorText(e));
        }
        const uri = recorder.uri;
        if (cancel || !uri || !phone) return;
        await run(() => inboxService.replyMedia(phone, { uri, name: "voice.m4a", type: "audio/mp4" }));
    }

    const openTemplates = async () => {
        setSheet("template");
        setTemplate(null);
        setParameters([]);
        setTemplates([]);
        try {
            const data = unwrap<Template[]>(await templateService.list("APPROVED"));
            setTemplates((Array.isArray(data) ? data : []).filter((t) => t.status?.toUpperCase() === "APPROVED"));
        } catch (e) {
            setSheet(null);
            setError(errorText(e));
        }
    };

    const headerType = template?.headerType?.toUpperCase();
    const unsupported =
        headerType === "LOCATION" || (headerType === "TEXT" && /\{\{\s*\d+\s*\}\}/.test(template?.headerText || ""));
    const numbers = template ? variables(template.body) : [];
    const preview = numbers.reduce(
        (body, n, i) => body.replace(new RegExp(`\\{\\{\\s*${n}\\s*\\}\\}`, "g"), () => parameters[i] || `{{${n}}}`),
        template?.body ?? ""
    );

    const sendTemplate = async () => {
        if (!active || !template || busy) return;
        if (parameters.some((p) => !p.trim())) return Alert.alert("Please fill in all variables.");
        const done = await run(() =>
            inboxService.sendTemplate(active.phone, {
                templateId: template.id,
                templateName: template.name,
                language: template.language,
                parameters,
            })
        );
        setSheet(null);
        if (!done) Alert.alert("Template not sent", "See the message above the text box.");
    };

    const openAddContact = () => {
        if (categories.length === 0) return Alert.alert("No categories", "Create a category first.");
        setNewName(active?.name && digits(active.name) !== digits(active.phone) ? active.name : "");
        setNewCategories([]);
        setSheet("contact");
    };

    const saveContact = async () => {
        if (!active || busy) return;
        if (!newName.trim() || newCategories.length === 0) {
            return Alert.alert("Enter a name and choose at least one category.");
        }
        try {
            setBusy(true);
            const { companyId } = await getSession();
            const latest = await loadContacts();
            if (!latest.some((c) => samePhone(contactPhone(c), active.phone))) {
                await contactService.createContact({
                    name: newName.trim(),
                    phone: digits(active.phone),
                    email: "",
                    categoryIds: newCategories,
                    companyId,
                });
                await Promise.all([loadContacts(), loadConvs()]);
            }
            setSheet(null);
        } catch (e) {
            Alert.alert("Unable to add contact", errorText(e));
        } finally {
            setBusy(false);
        }
    };

    if (status === "checking") {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    if (status === "disconnected") {
        return (
            <View style={styles.center}>
                <Ionicons name="logo-whatsapp" size={56} color={COLORS.primary} />
                <Text style={styles.title}>{statusError ? "Inbox unavailable" : "Connect your WhatsApp"}</Text>
                <Text style={styles.centerText}>
                    {statusError || "Connect your WhatsApp Business account in the web app, then try again."}
                </Text>
                <Pressable
                    style={styles.button}
                    onPress={() => {
                        setStatus("checking");
                        initialize();
                    }}
                >
                    <Text style={styles.buttonText}>Try again</Text>
                </Pressable>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerTitle}>WhatsApp Inbox</Text>
                    <Text style={styles.headerSubtitle}>
                        {isManager ? "Manager · all conversations" : "Staff · unassigned + yours"}
                    </Text>
                </View>
            </View>

            <TextInput style={styles.search} placeholder="Search name or number" placeholderTextColor={COLORS.muted} value={search} onChangeText={setSearch} />

            <View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                    {FILTERS.map((f) => (
                        <Chip
                            key={f.value}
                            label={f.label}
                            active={filter === f.value && categoryId === null}
                            onPress={() => {
                                setFilter(f.value);
                                setCategoryId(null);
                            }}
                        />
                    ))}
                    {categories.map((c) => (
                        <Chip
                            key={`category-${c.id}`}
                            label={c.categoryName}
                            active={categoryId === Number(c.id)}
                            onPress={() => {
                                setFilter("ALL");
                                setCategoryId(categoryId === Number(c.id) ? null : Number(c.id));
                            }}
                        />
                    ))}
                </ScrollView>
            </View>

            <FlatList
                data={visibleConvs}
                keyExtractor={(c) => c.phone}
                contentContainerStyle={styles.list}
                ListEmptyComponent={<Text style={styles.empty}>No conversations found</Text>}
                renderItem={({ item }) => <ConversationRow c={item} now={now} onPress={() => openChat(item)} />}
            />

            <Pressable
                style={styles.fab}
                accessibilityLabel="New chat"
                onPress={() => {
                    setContactSearch("");
                    setSheet("newChat");
                    loadContacts().catch((e) => Alert.alert("Unable to load contacts", errorText(e)));
                }}
            >
                <MaterialCommunityIcons name="message-plus" size={26} color="#ffffff" />
            </Pressable>

            <Sheet visible={sheet === "newChat"} title="New chat" onClose={() => setSheet(null)}>
                <TextInput style={styles.field} placeholder="Search contacts" placeholderTextColor={COLORS.muted} value={contactSearch} onChangeText={setContactSearch} />
                {visibleContacts.map((c) => (
                    <Pressable key={c.id} style={styles.option} onPress={() => openContactChat(c)}>
                        <Text style={styles.name}>{contactName(c) || "Unknown contact"}</Text>
                        <Text style={styles.muted}>+{digits(contactPhone(c))}</Text>
                    </Pressable>
                ))}
                {visibleContacts.length === 0 ? <Text style={styles.empty}>No contacts found</Text> : null}
            </Sheet>

            <Modal visible={active !== null} animationType="slide" onRequestClose={closeChat} statusBarTranslucent>
                <SafeAreaProvider>
                    <StatusBar style="light" />
                    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
                        <SafeAreaView style={styles.chatTop} edges={["top"]} />
                        <KeyboardAvoidingView style={styles.flex} behavior="padding">
                            <View style={styles.chatHeader}>
                                <IconButton icon="arrow-back" label="Back" color={COLORS.white} onPress={closeChat} />
                                <View style={styles.flex}>
                                    <Text style={styles.chatName} numberOfLines={1}>{active?.name || active?.phone}</Text>
                                    <Text style={styles.chatPhone} numberOfLines={1}>+{active?.phone}</Text>
                                </View>
                                {canWrite && active ? (
                                    <IconButton icon="call-outline" label="Voice call" color={COLORS.white} onPress={() => startCall({ phone: active.phone, name: active.name }, windowOpen)} />
                                ) : null}
                                {!isAssigned ? (
                                    <IconButton icon="hand-left-outline" label="Claim chat" color={COLORS.white} onPress={claim} disabled={busy} />
                                ) : (
                                    <IconButton icon="person-remove-outline" label="Unassign" color={COLORS.white} onPress={unassign} disabled={busy} />
                                )}
                                <IconButton icon="swap-horizontal" label="Assign to" color={COLORS.white} onPress={() => setSheet("assign")} disabled={busy} />
                                {!activeContact ? (
                                    <IconButton icon="person-add-outline" label="Add to contacts" color={COLORS.white} onPress={openAddContact} />
                                ) : null}
                            </View>

                            <Text style={styles.banner}>
                                {windowOpen ? `${duration(remainingMs)} left to reply` : "24-hour window closed. Send a template."}
                                {" · "}
                                {!isAssigned ? "Unassigned" : current?.assignedToMe ? "Assigned to you" : `Assigned: ${current?.assignedToName}`}
                            </Text>

                            <ImageBackground
                                source={require("../../../../assets/images/whatsapp-bg.jpg")}
                                style={[styles.flex, styles.chat]}
                                resizeMode="cover"
                            >
                                <FlatList
                                    style={styles.flex}
                                    contentContainerStyle={styles.messages}
                                    inverted
                                    data={[...msgs].reverse()}
                                    keyExtractor={(m) => String(m.id)}
                                    renderItem={({ item }) => <MessageBubble m={item} />}
                                />
                            </ImageBackground>
                            {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
                            {!canWrite ? <Text style={styles.banner}>Claim this conversation to reply.</Text> : null}

                            {file ? (
                                <View style={styles.attachment}>
                                    {file.type.startsWith("image/") ? (
                                        <Image source={{ uri: file.uri }} style={styles.thumbnail} />
                                    ) : (
                                        <Ionicons name="document-attach-outline" size={28} color={COLORS.primary} />
                                    )}
                                    <Text style={[styles.flex, styles.fileText]} numberOfLines={1}>{file.name}</Text>
                                    <IconButton icon="close" label="Remove attachment" onPress={() => setFile(null)} />
                                </View>
                            ) : null}

                            {recorderState.isRecording ? (
                                <View style={styles.composer}>
                                    <IconButton icon="trash-outline" label="Cancel recording" color={COLORS.error} onPress={() => finishRecording(true)} />
                                    <Text style={styles.recording}>● Recording {mmss(recorderState.durationMillis / 1000)}</Text>
                                    <IconButton icon="send" label="Send voice message" onPress={() => finishRecording(false)} />
                                </View>
                            ) : (
                                <View style={styles.composer}>
                                    <IconButton icon="add" label="Attach" onPress={chooseAttachment} disabled={!canReply} />
                                    <IconButton icon="reader-outline" label="Send template" onPress={openTemplates} disabled={!canWrite} />
                                    <TextInput
                                        style={styles.input}
                                        placeholder={!canWrite ? "Claim to reply" : !windowOpen ? "Template only" : "Type a message"}
                                        placeholderTextColor={COLORS.muted}
                                        value={text}
                                        onChangeText={setText}
                                        editable={canReply}
                                        multiline
                                    />
                                    {busy ? (
                                        <ActivityIndicator color={COLORS.primary} style={styles.iconButton} />
                                    ) : text.trim() || file ? (
                                        <IconButton icon="send" label="Send" onPress={send} disabled={!canReply} />
                                    ) : (
                                        <IconButton icon="mic" label="Record voice message" onPress={startRecording} disabled={!canReply} />
                                    )}
                                </View>
                            )}
                        </KeyboardAvoidingView>

                        <Sheet visible={sheet === "assign"} title="Assign to" onClose={() => setSheet(null)}>
                            {staff
                                .filter((s) => s.id !== current?.assignedToId)
                                .map((s) => (
                                    <Pressable key={s.id} style={styles.option} onPress={() => assign(s)}>
                                        <Text style={styles.name}>{s.name}{s.me ? " (me)" : ""}</Text>
                                        <Text style={styles.muted}>{s.role}</Text>
                                    </Pressable>
                                ))}
                        </Sheet>

                        <Sheet visible={sheet === "template"} title="Send template" onClose={() => setSheet(null)}>
                            {!template ? (
                                <>
                                    {templates.map((t) => (
                                        <Pressable
                                            key={t.id}
                                            style={styles.option}
                                            onPress={() => {
                                                setTemplate(t);
                                                setParameters(variables(t.body).map(() => ""));
                                            }}
                                        >
                                            <Text style={styles.name}>{t.name}</Text>
                                            <Text style={styles.muted}>{t.language} · {t.category}</Text>
                                        </Pressable>
                                    ))}
                                    {templates.length === 0 ? <Text style={styles.empty}>No approved templates yet</Text> : null}
                                </>
                            ) : (
                                <>
                                    <View style={styles.previewBox}>
                                        {headerType === "TEXT" ? <Text style={styles.headerText}>{template.headerText}</Text> : null}
                                        {headerType && headerType !== "TEXT" && headerType !== "NONE" ? (
                                            <Text style={styles.muted}>[{headerType} header]</Text>
                                        ) : null}
                                        <FormattedText text={preview} />
                                        {template.footerText ? <Text style={styles.muted}>{template.footerText}</Text> : null}
                                    </View>
                                    {numbers.map((n, i) => (
                                        <TextInput
                                            key={n}
                                            style={styles.field}
                                            placeholder={`Value for {{${n}}}`}
                                            placeholderTextColor={COLORS.muted}
                                            value={parameters[i] ?? ""}
                                            onChangeText={(value) => setParameters((p) => p.map((old, x) => (x === i ? value : old)))}
                                        />
                                    ))}
                                    {unsupported ? <Text style={styles.errorText}>This template type is not supported yet.</Text> : null}
                                    <Pressable
                                        style={[styles.button, (busy || unsupported) && styles.disabled]}
                                        disabled={busy || unsupported}
                                        onPress={sendTemplate}
                                    >
                                        <Text style={styles.buttonText}>{busy ? "Sending..." : "Send template"}</Text>
                                    </Pressable>
                                </>
                            )}
                        </Sheet>

                        <Sheet visible={sheet === "contact"} title="Add contact" onClose={() => setSheet(null)}>
                            <TextInput style={styles.field} placeholder="Contact name" placeholderTextColor={COLORS.muted} value={newName} onChangeText={setNewName} />
                            <Text style={styles.muted}>+{digits(active?.phone)}</Text>
                            <View style={styles.wrap}>
                                {categories.map((c) => (
                                    <Chip
                                        key={c.id}
                                        label={c.categoryName}
                                        active={newCategories.includes(Number(c.id))}
                                        onPress={() =>
                                            setNewCategories((ids) =>
                                                ids.includes(Number(c.id)) ? ids.filter((id) => id !== Number(c.id)) : [...ids, Number(c.id)]
                                            )
                                        }
                                    />
                                ))}
                            </View>
                            <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={saveContact}>
                                <Text style={styles.buttonText}>Save contact</Text>
                            </Pressable>
                        </Sheet>
                    </SafeAreaView>
                </SafeAreaProvider>
            </Modal>

            {callScreen}
        </SafeAreaView>
    );
}

export default Inbox;