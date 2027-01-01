"use client";

import {
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import type { ChangeEvent } from "react";

import { apiError } from "../utils/apiError";

import inboxService, {
    Conversation,
    InboxMessage,
    StaffOption,
} from "../apiservice/inboxservice";

import whatsappCallService, {
    ActiveCall,
    CallStatus,
} from "../apiservice/callservice";

import templateService, {
    TemplateResponse,
} from "../apiservice/templateservice";

import "./inbox.css";

import contactService from "../apiservice/contactservice";

import EditContact from "../contacts/edit/page";

import categoryService, {
    CategoryResponseDto,
} from "../apiservice/categoryservice";
import CreateCategory from "../tags/create/page";
import Swal from "sweetalert2";
import companyService from "../apiservice/companyservice";
import WhatsAppModal from "../WhatsappModal/page";


function unwrapResponse<T>(response: any): T {
    let result = response;

    while (
        result &&
        !Array.isArray(result) &&
        typeof result === "object" &&
        result.data !== undefined
    ) {
        result = result.data;
    }

    return result as T;
}

function normalizePhone(
    phone: string | number | null | undefined
): string {
    return String(phone ?? "").replace(/\D/g, "");
}

function getPhoneKeys(
    phone: string | number | null | undefined
): string[] {
    const normalized = normalizePhone(phone);

    if (!normalized) return [];

    const keys = [normalized];

    if (normalized.length >= 10) {
        keys.push(normalized.slice(-10));
    }

    return [...new Set(keys)];
}

function getInitials(name: string) {
    return (
        name
            ?.split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((word) => word[0])
            .join("")
            .toUpperCase() || "?"
    );
}

function formatMessageTime(value: string) {
    if (!value) return "";

    const date = new Date(
        /Z$|[+-]\d{2}:\d{2}$/.test(value)
            ? value
            : `${value}Z`
    );

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
}

function formatRemaining(ms: number) {
    if (ms <= 0) return "0m";

    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${hours}h ${minutes}m ${seconds}s`;
}

function remainingFor(
    conversation: Conversation | null | undefined,
    now: number
) {
    if (!conversation?.windowExpiresAt || !now) return 0;

    const raw = conversation.windowExpiresAt as unknown;

    let expiry: number;

    if (typeof raw === "number") {
        expiry =
            raw < 1000000000000
                ? raw * 1000
                : raw;
    } else {
        const value = String(raw);

        const utcValue =
            /Z$|[+-]\d{2}:\d{2}$/.test(value)
                ? value
                : `${value}Z`;

        expiry = new Date(utcValue).getTime();
    }

    if (!Number.isFinite(expiry)) return 0;

    return Math.max(0, expiry - now);
}

function replaceTemplateVariables(
    body: string,
    parameters: string[]
) {
    let result = body || "";

    parameters.forEach((value, index) => {
        const number = index + 1;

        result = result.replace(
            new RegExp(`\\{\\{\\s*${number}\\s*\\}\\}`, "g"),
            value
        );
    });

    return result;
}

function escapeHtml(s: string) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function formatWa(s: string) {
    return escapeHtml(s || "")
        .replace(/\*(\S(?:[^*\n]*\S)?)\*/g, "<b>$1</b>")
        .replace(/_(\S(?:[^_\n]*\S)?)_/g, "<i>$1</i>")
        .replace(/~(\S(?:[^~\n]*\S)?)~/g, "<s>$1</s>");
}

const isSpecial = (text?: string) =>
    /^\[(contact\]|location\]|poll|unsupported)/i.test(text || "");

function SpecialContent({ text }: { text: string }) {
    const [first, ...lines] = text.split("\n");

    if (first === "[contact]") {
        return (
            <div className="wa-message-text">
                <b><i className="bi bi-person-vcard me-2" />Contact</b>
                {lines.map((line, i) => (
                    <div key={i}>
                        {line.startsWith("Phone: ")
                            ? <a href={`tel:${line.slice(7)}`}>{line}</a>
                            : line}
                    </div>
                ))}
            </div>
        );
    }

    if (first === "[location]") {
        const url = lines.find((l) => l.startsWith("https://maps.google.com/"));

        return (
            <div className="wa-message-text">
                <b><i className="bi bi-geo-alt-fill me-2" />Location</b>
                {lines.filter((l) => l !== url).map((l, i) => <div key={i}>{l}</div>)}
                {url && <a href={url} target="_blank" rel="noreferrer">Open in Maps</a>}
            </div>
        );
    }

    return <div className="wa-message-text"><i>{text.replace(/^\[|\]$/g, "")}</i></div>;
}

function MediaBubble({ m, fileName }: { m: InboxMessage; fileName?: string }) {
    const [url, setUrl] = useState("");
    const [failed, setFailed] = useState(false);

    const mediaType = (
        m.messageType?.toUpperCase() === "TEMPLATE"
            ? m.headerType
            : m.messageType
    )?.toUpperCase();

    useEffect(() => {
        let cancelled = false;
        let objectUrl = "";

        setUrl("");
        setFailed(false);

        if (!m.mediaId && m.headerMediaUrl) {
            setUrl(m.headerMediaUrl);
            return;
        }

        if (m.mediaId) {
            inboxService.media(m.mediaId)
                .then((response: any) => {
                    if (cancelled) return;

                    const blob = unwrapResponse<Blob>(response);

                    if (!(blob instanceof Blob)) {
                        throw new Error("Invalid media response");
                    }

                    objectUrl = URL.createObjectURL(blob);
                    setUrl(objectUrl);
                })
                .catch((error) => {
                    console.error("Media loading failed:", error);

                    if (!cancelled) {
                        setFailed(true);
                    }
                });
        } else {
            setFailed(true);
        }

        return () => {
            cancelled = true;

            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [m.mediaId, m.headerMediaUrl]);

    if (failed) {
        return (
            <div className="wa-media-missing">
                <i className="bi bi-exclamation-circle me-2" />
                Media unavailable
            </div>
        );
    }

    if (!url) {
        return (
            <div className="wa-media-loading">
                Loading media...
            </div>
        );
    }

    switch (mediaType) {
        case "IMAGE":
            return (
                <img
                    src={url}
                    alt="Message attachment"
                    className="wa-media-image"
                    onError={() => setFailed(true)}
                />
            );

        case "VIDEO":
            return (
                <video
                    src={url}
                    controls
                    preload="metadata"
                    playsInline
                    className="wa-media-video"
                    onError={() => setFailed(true)}
                >
                    Your browser does not support video playback.
                </video>
            );

        case "AUDIO":
            return (
                <audio
                    src={url}
                    controls
                    preload="metadata"
                    className="wa-media-audio"
                    onError={() => setFailed(true)}
                />
            );

        case "DOCUMENT":
            return (
                <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="wa-document-link"
                    download
                >
                    <i className="bi bi-file-earmark-arrow-down" />
                    Download document
                </a>
            );

        default:
            return (
                <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                >
                    Open attachment
                </a>
            );
    }
}



function TemplateHeaderMedia({
    imageUrl,
}: {
    imageUrl: string;
}) {
    const [failed, setFailed] = useState(false);

    if (!imageUrl || failed) {
        return (
            <div className="wa-media-missing">
                <i className="bi bi-image" />
                Template image unavailable
            </div>
        );
    }

    return (
        <img
            src={imageUrl}
            alt="Template header"
            className="wa-media-image wa-template-header-image"
            onError={() => setFailed(true)}
        />
    );
}


export default function InboxPage() {
    const [convs, setConvs] = useState<Conversation[]>([]);
    const [active, setActive] = useState<Conversation | null>(null);
    const [msgs, setMsgs] = useState<InboxMessage[]>([]);
    const [showContactList, setShowContactList] = useState(false);
    const [allContacts, setAllContacts] = useState<any[]>([]);
    const [contactSearch, setContactSearch] = useState("");
    const [loadingContacts, setLoadingContacts] = useState(false);
    const [categories, setCategories] = useState<CategoryResponseDto[]>([]);
    const [contactCategoryMap, setContactCategoryMap] =
        useState<Record<string, number[]>>({});

    const [whatsappConnected, setWhatsappConnected] = useState(false);
    const [checkingWhatsApp, setCheckingWhatsApp] = useState(true);
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
    const [whatsappCheckError, setWhatsappCheckError] = useState("");
    const [activeFilter, setActiveFilter] = useState<
        "ALL" | "UNREAD" | "CLOSED" | "UNASSIGNED"
    >("ALL");
    const [selectedCategoryId, setSelectedCategoryId] =
        useState<number | null>(null);
    const categoryRowRef = useRef<HTMLDivElement>(null);
    const handleCategoryWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        if (!categoryRowRef.current) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            categoryRowRef.current.scrollLeft += e.deltaY;
        }
    };

    const deleteConversation = async (c: Conversation) => {
        const result = await Swal.fire({
            title: "Delete Conversation?",
            customClass: { popup: "wa-swal" },
            text: `Do you want to delete the conversation with ${c.name || c.phone}? This cannot be undone.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, Delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
        });

        if (!result.isConfirmed) return;

        try {
            await inboxService.deleteConversation(c.phone);
            if (activePhoneRef.current === c.phone) {
                activePhoneRef.current = null;
                setActive(null);
                setMsgs([]);
                setText("");
                clearImage();
                setShowTemplateModal(false);
            }

            setConvs((previous) =>
                previous.filter((item) => item.phone !== c.phone)
            );

            await Swal.fire({
                title: "Deleted!",
                text: "The conversation has been deleted.",
                icon: "success",
                timer: 1500,
                showConfirmButton: false,
            });
        } catch (e) {
            Swal.fire({
                icon: "error",
                title: "Unable to Delete",
                text: apiError(e),
                confirmButtonColor: "#064e45",
            });
        }
    };

    const handleWhatsAppConnected = async () => {
        const connected = await checkWhatsAppConnection();

        if (!connected) {
            setWhatsappCheckError(
                "WhatsApp connection could not be verified. Please try again."
            );
            return;
        }

        setShowWhatsAppModal(false);

        await Promise.all([
            loadConvs(),
            loadCategoriesAndContacts(),
            loadStaff(),
        ]);

        Swal.fire({
            icon: "success",
            title: "WhatsApp Connected!",
            text: "Your WhatsApp Inbox is ready to use.",
            confirmButtonColor: "#064e45",
        });
    };

    const checkWhatsAppConnection = async (): Promise<boolean> => {
        try {
            setCheckingWhatsApp(true);
            setWhatsappCheckError("");

            const companyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (!companyId || !Number.isFinite(companyId)) {
                setWhatsappConnected(false);
                setWhatsappCheckError(
                    "Company ID not found. Please login again."
                );
                return false;
            }

            const response = await companyService.getCompanyById({
                id: companyId,
            });

            const company = unwrapResponse<any>(response);

            const connected = Boolean(
                company?.whatsappBusinessAccountId &&
                company?.whatsappPhoneNumberId
            );

            setWhatsappConnected(connected);

            return connected;
        } catch (error) {
            console.error("WhatsApp connection check failed:", error);

            setWhatsappConnected(false);
            setWhatsappCheckError(apiError(error));

            return false;
        } finally {
            setCheckingWhatsApp(false);
        }
    };
    const displayName = (phone?: string, fallback?: string | null) => {
        const keys = getPhoneKeys(phone);

        const contact = allContacts.find((item) =>
            getPhoneKeys(item.phone).some((key) => keys.includes(key))
        );

        return contact?.name?.trim() || fallback?.trim() || `+${normalizePhone(phone)}`;
    };
    const findActiveContact = () => {
        if (!active?.phone) return null;
        const activePhoneKeys = getPhoneKeys(active.phone);
        return allContacts.find((contact) => {
            const contactPhoneKeys = getPhoneKeys(
                contact.phone ??
                contact.contactPhone ??
                contact.mobile ??
                contact.phoneNumber
            );

            return activePhoneKeys.some((key) =>
                contactPhoneKeys.includes(key)
            );
        }) || null;
    };
    const activeContact = findActiveContact();
    const [loadingFilters, setLoadingFilters] = useState(false);
    const [text, setText] = useState("");
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [now, setNow] = useState(0);
    const [pendingImage, setPendingImage] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [recording, setRecording] = useState(false);
    const [recSecs, setRecSecs] = useState(0);
    const [showEditContact, setShowEditContact] = useState(false);
    const [editingContactId, setEditingContactId] = useState<number | null>(null);
    const [showCreateCategory, setShowCreateCategory] = useState(false);
    const [showTemplateModal, setShowTemplateModal] = useState(false);
    const [approvedTemplates, setApprovedTemplates] =
        useState<TemplateResponse[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] =
        useState<number | "">("");
    const [templateParameters, setTemplateParameters] =
        useState<string[]>([]);
    const [loadingTemplates, setLoadingTemplates] = useState(false);
    const [sendingTemplate, setSendingTemplate] = useState(false);
    const [templateError, setTemplateError] = useState("");
    const [isManager, setIsManager] = useState(false);
    const [staffList, setStaffList] = useState<StaffOption[]>([]);
    const [assigning, setAssigning] = useState(false);
    const [menu, setMenu] = useState<{
        x: number;
        y: number;
        conv: Conversation;
    } | null>(null);

    useEffect(() => {
        if (!menu) return;

        const close = () => setMenu(null);
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") close();
        };

        window.addEventListener("click", close);
        window.addEventListener("contextmenu", close, true);
        window.addEventListener("scroll", close, true);
        window.addEventListener("resize", close);
        window.addEventListener("keydown", onKey);

        return () => {
            window.removeEventListener("click", close);
            window.removeEventListener("contextmenu", close, true);
            window.removeEventListener("scroll", close, true);
            window.removeEventListener("resize", close);
            window.removeEventListener("keydown", onKey);
        };
    }, [menu]);
    const fileInput = useRef<HTMLInputElement>(null);
    const recRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const cancelRef = useRef(false);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const bottom = useRef<HTMLDivElement>(null);
    const activePhoneRef = useRef<string | null>(null);
    const [call, setCall] = useState<{
        name: string;
        status: CallStatus | "CONNECTING";
    } | null>(null);
    const callRef = useRef<ActiveCall | null>(null);
    const callBusyRef = useRef(false);
    const leftPageRef = useRef(false);
    const loadCategoriesAndContacts = async () => {
        try {
            setLoadingFilters(true);

            const companyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (!companyId || !Number.isFinite(companyId)) {
                setCategories([]);
                setContactCategoryMap({});
                console.error("Company ID not found in sessionStorage");
                return;
            }

            const [categoryResponse, contactResponse] = await Promise.all([
                categoryService.getCategoriesByCompanyId({
                    companyId: companyId,
                }),

                contactService.getContactsByCompanyId({
                    companyId: companyId,
                }),
            ]);

            const categoryData =
                unwrapResponse<CategoryResponseDto[]>(categoryResponse);

            const contactData =
                unwrapResponse<any[]>(contactResponse);

            setCategories(
                Array.isArray(categoryData) ? categoryData : []
            );

            setAllContacts(
                Array.isArray(contactData) ? contactData : []
            );

            const categoryMap: Record<string, number[]> = {};

            if (Array.isArray(contactData)) {
                contactData.forEach((contact) => {
                    if (!contact.phone) return;

                    const rawCategoryIds = [
                        ...(Array.isArray(contact.categoryIds)
                            ? contact.categoryIds
                            : []),

                        contact.categoryId,
                        contact.category?.id,

                        ...(Array.isArray(contact.categories)
                            ? contact.categories.map((item: any) =>
                                typeof item === "object"
                                    ? item.id
                                    : item
                            )
                            : []),
                    ];

                    const categoryIds = [
                        ...new Set(
                            rawCategoryIds
                                .map(Number)
                                .filter(
                                    (id) =>
                                        Number.isFinite(id) && id > 0
                                )
                        ),
                    ];

                    if (categoryIds.length === 0) return;

                    getPhoneKeys(contact.phone).forEach((phoneKey) => {
                        if (!categoryMap[phoneKey]) {
                            categoryMap[phoneKey] = [];
                        }

                        categoryIds.forEach((categoryId) => {
                            if (
                                !categoryMap[phoneKey].includes(categoryId)
                            ) {
                                categoryMap[phoneKey].push(categoryId);
                            }
                        });
                    });
                });
            }
            setContactCategoryMap(categoryMap);
        } catch (error) {
            console.error(
                "Unable to load company categories and contacts:",
                error
            );
        } finally {
            setLoadingFilters(false);
        }
    };
    const openEditContact = async () => {
        if (!active) return;
        try {
            setError("");
            const response = await contactService.getAllContacts();
            const contacts = unwrapResponse<any[]>(response);
            const activePhone = normalizePhone(active.phone);
            const activeLast10 = activePhone.slice(-10);
            const contact = Array.isArray(contacts)
                ? contacts.find((item) => {
                    const contactPhone = normalizePhone(
                        item.phone ??
                        item.contactPhone ??
                        item.mobile ??
                        item.phoneNumber
                    );
                    return (
                        contactPhone === activePhone ||
                        (
                            contactPhone.length >= 10 &&
                            activeLast10.length === 10 &&
                            contactPhone.slice(-10) === activeLast10
                        )
                    );
                })
                : null;
            if (!contact) {
                setError("Contact details not found. Check the browser console for the contact API response.");
                return;
            }
            setEditingContactId(Number(contact.id));
            setShowEditContact(true);
        } catch (error) {
            console.error("Edit contact error:", error);
            setError(apiError(error));
        }
    };
    const addActiveContact = async () => {
        if (!active) return;
        const companyId = Number(
            sessionStorage.getItem("companyId")
        );
        if (!companyId || !Number.isInteger(companyId) || companyId <= 0) {
            Swal.fire({
                icon: "error",
                title: "Company ID Not Found",
                text: "Please login again.",
                confirmButtonColor: "#064e45",
            });
            return;
        }
        if (categories.length === 0) {
            Swal.fire({
                icon: "warning",
                title: "No Categories Found",
                text: "Please create a category before adding this contact.",
                confirmButtonColor: "#064e45",
            });
            return;
        }
        await loadCategoriesAndContacts();
        const existingContact = findActiveContact();
        if (existingContact) {
            Swal.fire({
                icon: "info",
                title: "Contact Already Exists",
                text: "This WhatsApp number is already saved in your contacts.",
                confirmButtonColor: "#064e45",
            });
            return;
        }

        const categoryOptions = categories.map((category) => `
        <label style="
            display:flex;
            align-items:center;
            gap:10px;
            padding:10px 12px;
            margin-bottom:7px;
            border:1px solid #e5e7eb;
            border-radius:8px;
            cursor:pointer;
            text-align:left;
        ">
            <input
                type="checkbox"
                class="wa-add-contact-category"
                value="${Number(category.id)}"
                style="width:16px;height:16px;accent-color:#064e45;"
            />
            <span>${escapeHtml(category.categoryName || "")}</span>
        </label>
    `).join("");

        const result = await Swal.fire({
            title: "Add WhatsApp Contact",
            html: `
            <div style="text-align:left;margin-bottom:15px;">
                <div style="margin-bottom:12px;">
                    <label style="display:block;font-weight:600;margin-bottom:5px;">
                        Contact Name
                    </label>
                    <input
                        id="wa-contact-name"
                        class="swal2-input"
                        value="${escapeHtml(active.name || "")}"
                        placeholder="Enter contact name"
                        style="width:100%;margin:0;"
                    />
                </div>

                <div style="margin-bottom:15px;">
                    <label style="display:block;font-weight:600;margin-bottom:5px;">
                        Phone Number
                    </label>
                    <input
                        class="swal2-input"
                        value="+${escapeHtml(normalizePhone(active.phone))}"
                        readonly
                        style="width:100%;margin:0;"
                    />
                </div>

                <label style="display:block;font-weight:600;margin-bottom:9px;">
                    Select Categories
                </label>

                <div style="
                    max-height:220px;
                    overflow-y:auto;
                    padding:4px;
                ">
                    ${categoryOptions}
                </div>
            </div>
        `,
            showCancelButton: true,
            confirmButtonText: "Save Contact",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
            focusConfirm: false,

            preConfirm: () => {
                const nameInput = document.getElementById(
                    "wa-contact-name"
                ) as HTMLInputElement | null;

                const name = nameInput?.value.trim() || "";

                const selectedCategories = Array.from(
                    document.querySelectorAll<HTMLInputElement>(
                        ".wa-add-contact-category:checked"
                    )
                ).map((input) => Number(input.value));

                if (!name) {
                    Swal.showValidationMessage(
                        "Please enter the contact name."
                    );
                    return false;
                }

                if (selectedCategories.length === 0) {
                    Swal.showValidationMessage(
                        "Please select at least one category."
                    );
                    return false;
                }

                return {
                    name,
                    categoryIds: selectedCategories,
                };
            },
        });

        if (!result.isConfirmed || !result.value) return;

        try {
            Swal.fire({
                title: "Saving Contact...",
                allowOutsideClick: false,
                allowEscapeKey: false,
                didOpen: () => Swal.showLoading(),
            });
            await contactService.createContact({
                name: result.value.name,
                phone: normalizePhone(active.phone),
                email: "",
                categoryIds: result.value.categoryIds,
                companyId,
            });

            await Promise.all([
                loadCategoriesAndContacts(),
                loadConvs(),
            ]);

            Swal.fire({
                icon: "success",
                title: "Contact Added!",
                text: `${result.value.name} has been added successfully.`,
                confirmButtonColor: "#064e45",
            });

        } catch (error) {
            console.error("Add WhatsApp contact error:", error);

            Swal.fire({
                icon: "error",
                title: "Unable to Add Contact",
                text: apiError(error),
                confirmButtonColor: "#064e45",
            });
        }
    };


    const loadConvs = async () => {
        try {
            const response = await inboxService.conversations();

            const data = unwrapResponse<Conversation[]>(response);

            if (Array.isArray(data)) {
                setConvs(data);
            }
        } catch {
        }
    };

    const loadMsgs = async (phone: string) => {
        try {
            const response = await inboxService.messages(phone);

            const data = unwrapResponse<InboxMessage[]>(response);

            if (
                Array.isArray(data) &&
                activePhoneRef.current === phone
            ) {
                setMsgs(data);
            }
        } catch {
        }
    };

    const loadStaff = async () => {
        try {
            const response = await inboxService.staff();
            const data = unwrapResponse<StaffOption[]>(response);
            setStaffList(Array.isArray(data) ? data : []);
        } catch (e) {
            console.error("Unable to load staff list:", e);
        }
    };

    useEffect(() => {
        let cancelled = false;

        const initializeInbox = async () => {
            const role = (sessionStorage.getItem("role") || "")
                .trim()
                .toUpperCase();

            setIsManager(role === "MANAGER");

            const connected = await checkWhatsAppConnection();

            if (cancelled || !connected) return;

            await Promise.all([
                loadConvs(),
                loadCategoriesAndContacts(),
                loadStaff(),
            ]);
        };

        initializeInbox();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!whatsappConnected) return;

        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;

        const poll = async () => {
            const phone = activePhoneRef.current;

            await Promise.all([
                loadConvs(),
                phone ? loadMsgs(phone) : Promise.resolve(),
            ]);

            if (!stopped) timer = setTimeout(poll, 1000);
        };

        poll();

        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, [whatsappConnected]);


    useEffect(() => {
        setNow(Date.now());

        const interval = setInterval(() => {
            setNow(Date.now());
        }, 1000);

        return () => clearInterval(interval);
    }, []);


    useEffect(() => {
        bottom.current?.scrollIntoView({
            behavior: "smooth",
        });
    }, [msgs.length]);


    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    useEffect(() => {
        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }

            const recorder = recRef.current;

            if (recorder?.state === "recording") {
                recorder.stop();
            }
        };
    }, []);


    const activeConv =
        convs.find((c) => c.phone === active?.phone) ?? active;

    const remainingMs = remainingFor(activeConv, now);
    const windowOpen = remainingMs > 0;

    const isAssigned = activeConv?.assignedToId != null;
    const assignedToMe = activeConv?.assignedToMe === true;

    const canWrite = isManager || assignedToMe;
    const canReply = windowOpen && canWrite;

    const canAssign = true;
    const canRelease = isAssigned;

    const runAssignment = async (
        action: () => Promise<unknown>,
        leaveChatAfter = false
    ): Promise<boolean> => {
        try {
            setError("");
            setAssigning(true);

            await action();
            await loadConvs();
            if (leaveChatAfter) {
                activePhoneRef.current = null;
                setActive(null);
                setMsgs([]);
            }

            return true;
        } catch (e) {
            setError(apiError(e));
            return false;
        } finally {
            setAssigning(false);
        }
    };

    const claimActive = async () => {
        if (!active || assigning) return;

        const result = await Swal.fire({
            title: "Assign to Yourself?",
            text: "Do you want to assign this conversation to yourself?",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Yes, Assign to Me",
            cancelButtonText: "No, Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
        });

        if (!result.isConfirmed) return;

        const success = await runAssignment(
            () => inboxService.claim(active.phone)
        );

        if (!success) return;

        await Swal.fire({
            title: "Assigned Successfully!",
            text: "This conversation has been assigned to you.",
            icon: "success",
            confirmButtonColor: "#064e45",
            timer: 1500,
            showConfirmButton: false,
        });
    };

    const releaseActive = async () => {
        if (!active || assigning || !isAssigned) return;

        const result = await Swal.fire({
            title: "Unassign Conversation?",
            text: "Are you sure you want to remove the current assignment?",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, Unassign",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
        });

        if (!result.isConfirmed) return;

        const success = await runAssignment(
            () => inboxService.unassign(active.phone)
        );

        if (!success) return;

        await Swal.fire({
            title: "Conversation Unassigned!",
            text: "The conversation is now available for assignment.",
            icon: "success",
            confirmButtonColor: "#064e45",
            timer: 1500,
            showConfirmButton: false,
        });
    };

    const assignActive = async (staffId: number) => {
        if (!active || assigning) return;

        const target = staffList.find(
            (staff) => staff.id === staffId
        );

        if (!target) return;

        const isAssigningToMe = target.me === true;

        const result = await Swal.fire({
            title: isAssigningToMe
                ? "Assign to Yourself?"
                : "Reassign Conversation?",
            text: isAssigningToMe
                ? "Do you want to assign this conversation to yourself?"
                : `Do you want to assign this conversation to ${target.name}?`,
            icon: "question",
            showCancelButton: true,
            confirmButtonText: isAssigningToMe
                ? "Yes, Assign to Me"
                : "Yes, Reassign",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
        });

        if (!result.isConfirmed) return;

        const success = await runAssignment(
            () => inboxService.assign(active.phone, staffId)
        );

        if (!success) return;

        await Swal.fire({
            title: "Assignment Updated!",
            text: isAssigningToMe
                ? "This conversation has been assigned to you."
                : `This conversation has been assigned to ${target.name}.`,
            icon: "success",
            confirmButtonColor: "#064e45",
            timer: 1500,
            showConfirmButton: false,
        });
    };


    const endCallState = () => {
        callRef.current = null;
        callBusyRef.current = false;
        setCall(null);
    };

    const startCall = async () => {
        if (!active || !canWrite || callBusyRef.current) return;

        const phone = active.phone;
        const name = active.name || phone;

        callBusyRef.current = true;
        setError("");

        try {
            const data = await whatsappCallService.permission(phone);

            const allowed = (action: string) =>
                data.actions.some(
                    (a) => a.action_name === action && a.can_perform_action
                );

            if (!allowed("start_call")) {
                callBusyRef.current = false;

                if (!allowed("send_call_permission_request")) {
                    setError("You cannot call this customer or send another permission request right now.");
                    return;
                }

                if (!windowOpen) {
                    setError("Reply window is closed. Send a call permission template instead.");
                    return;
                }

                const result = await Swal.fire({
                    title: "Ask permission to call?",
                    text: `${name} must allow calls before you can call.`,
                    icon: "question",
                    showCancelButton: true,
                    confirmButtonText: "Send Request",
                    confirmButtonColor: "#064e45",
                });

                if (result.isConfirmed) {
                    await whatsappCallService.requestPermission(phone);

                    Swal.fire({
                        icon: "success",
                        title: "Request Sent",
                        text: "Call again after the customer accepts.",
                        confirmButtonColor: "#064e45",
                    });
                }

                return;
            }

            setCall({ name, status: "CONNECTING" });

            const started = await whatsappCallService.startCall(
                phone,
                (status) => {
                    if (status === "ENDED" || status === "REJECTED") {
                        endCallState();

                        if (status === "REJECTED") {
                            setError(`${name} declined the call.`);
                        }

                        return;
                    }

                    setCall({ name, status });
                }
            );

            if (leftPageRef.current) {
                await started.hangUp();
                return;
            }

            callRef.current = started;
        } catch (e) {
            endCallState();
            setError(apiError(e));
        }
    };

    const hangUpCall = async () => {
        const current = callRef.current;

        if (!current) return;

        try {
            await current.hangUp();
        } catch (e) {
            setError(apiError(e));
        } finally {
            endCallState();
        }
    };

    useEffect(() => {
        leftPageRef.current = false;

        return () => {
            leftPageRef.current = true;
            callRef.current?.hangUp().catch(console.error);
        };
    }, []);

    const open = async (c: Conversation) => {
        activePhoneRef.current = c.phone;

        setActive(c);
        setError("");
        setMsgs([]);
        setText("");

        await loadMsgs(c.phone);

        if (c.unreadCount > 0) {
            try {
                await inboxService.markRead(c.phone);
                await loadConvs();
            } catch {
            }
        }
    };

    const selectedTemplate = useMemo(
        () =>
            approvedTemplates.find(
                (t) => t.id === Number(selectedTemplateId)
            ) ?? null,
        [approvedTemplates, selectedTemplateId]
    );

    const bodyVariableNumbers = useMemo(() => {
        if (!selectedTemplate?.body) return [];

        const matches = [
            ...selectedTemplate.body.matchAll(
                /\{\{\s*(\d+)\s*\}\}/g
            ),
        ];

        return Array.from(
            new Set(matches.map((match) => Number(match[1])))
        ).sort((a, b) => a - b);
    }, [selectedTemplate]);

    const unsupportedTemplateReason = useMemo(() => {
        if (!selectedTemplate) return "";

        const headerType =
            selectedTemplate.headerType?.toUpperCase() || "NONE";

        if (headerType === "LOCATION") {
            return "Location header templates are not supported by this send form yet.";
        }

        if (
            headerType === "TEXT" &&
            /\{\{\s*\d+\s*\}\}/.test(
                selectedTemplate.headerText || ""
            )
        ) {
            return "This template has header variables. Header parameter support must be added before sending it.";
        }

        return "";
    }, [selectedTemplate]);

    const openTemplateModal = async () => {
        if (!active) return;

        if (!canWrite) {
            setError("Claim this conversation before sending a template.");
            return;
        }

        setTemplateError("");
        setError("");
        setShowTemplateModal(true);
        setSelectedTemplateId("");
        setTemplateParameters([]);

        try {
            setLoadingTemplates(true);

            const response = await templateService.list("APPROVED");

            const data = unwrapResponse<TemplateResponse[]>(response);

            const templates = Array.isArray(data) ? data : [];

            setApprovedTemplates(
                templates.filter(
                    (template) =>
                        template.status?.toUpperCase() === "APPROVED"
                )
            );
        } catch (e) {
            setTemplateError(apiError(e));
        } finally {
            setLoadingTemplates(false);
        }
    };
    const selectTemplate = (value: string) => {
        const id = value ? Number(value) : "";

        setSelectedTemplateId(id);
        setTemplateError("");

        if (id === "") {
            setTemplateParameters([]);
            return;
        }

        const template = approvedTemplates.find(
            (t) => t.id === Number(id)
        );

        if (!template) {
            setTemplateParameters([]);
            return;
        }

        const matches = [
            ...template.body.matchAll(
                /\{\{\s*(\d+)\s*\}\}/g
            ),
        ];

        const numbers = Array.from(
            new Set(matches.map((match) => Number(match[1])))
        ).sort((a, b) => a - b);

        setTemplateParameters(numbers.map(() => ""));
    };
    const updateTemplateParameter = (
        index: number,
        value: string
    ) => {
        setTemplateParameters((previous) =>
            previous.map((item, i) =>
                i === index ? value : item
            )
        );
    };


    const templatePreview = useMemo(() => {
        if (!selectedTemplate) return "";

        let preview = selectedTemplate.body || "";

        bodyVariableNumbers.forEach((number, index) => {
            const value =
                templateParameters[index] || `{{${number}}}`;

            preview = preview.replace(
                new RegExp(
                    `\\{\\{\\s*${number}\\s*\\}\\}`,
                    "g"
                ),
                value
            );
        });

        return preview;
    }, [
        selectedTemplate,
        bodyVariableNumbers,
        templateParameters,
    ]);

    const contactGroups = useMemo(() => {
        const query = contactSearch.toLowerCase().trim();

        const nameOf = (c: any) =>
            String(c.name || c.contactName || "").trim();

        const sorted = allContacts
            .filter(
                (c) =>
                    nameOf(c).toLowerCase().includes(query) ||
                    String(c.phone || "").toLowerCase().includes(query)
            )
            .sort((a, b) =>
                (nameOf(a) || "~").localeCompare(nameOf(b) || "~")
            );

        const groups: Record<string, any[]> = {};

        sorted.forEach((c) => {
            const first = nameOf(c)[0]?.toUpperCase() || "#";
            const letter = /[A-Z]/.test(first) ? first : "#";

            if (!groups[letter]) groups[letter] = [];
            groups[letter].push(c);
        });

        return Object.entries(groups).sort(([a], [b]) => {
            if (a === "#") return 1;
            if (b === "#") return -1;
            return a.localeCompare(b);
        });
    }, [allContacts, contactSearch]);

    const sendTemplate = async () => {
        if (!active || !selectedTemplate) {
            setTemplateError("Please select a template.");
            return;
        }

        if (unsupportedTemplateReason) {
            setTemplateError(unsupportedTemplateReason);
            return;
        }

        if (
            templateParameters.some(
                (parameter) => !parameter.trim()
            )
        ) {
            setTemplateError(
                "Please fill in all template variables."
            );
            return;
        }

        setTemplateError("");
        setSendingTemplate(true);

        const phone = active.phone;

        try {
            await inboxService.sendTemplate(phone, {
                templateId: selectedTemplate.id,
                templateName: selectedTemplate.name,
                language: selectedTemplate.language,
                parameters: templateParameters,
            });

            setShowTemplateModal(false);
            setSelectedTemplateId("");
            setTemplateParameters([]);

            await loadMsgs(phone);
            await loadConvs();
        } catch (e) {
            setTemplateError(apiError(e));
        } finally {
            setSendingTemplate(false);
        }
    };

    const clearImage = () => {
        setPendingImage(null);
        setPreviewUrl("");

        if (fileInput.current) {
            fileInput.current.value = "";
        }
    };

    const send = async () => {
        if (!active || !canReply) return;

        setError("");

        try {
            if (pendingImage) {
                await inboxService.replyMedia(
                    active.phone,
                    pendingImage,
                    pendingImage.name,
                    text.trim() || undefined
                );

                clearImage();
            } else if (text.trim()) {
                await inboxService.reply(
                    active.phone,
                    text.trim()
                );
            } else {
                return;
            }

            setText("");

            await loadMsgs(active.phone);
            await loadConvs();
        } catch (e) {
            setError(apiError(e));
        }
    };

    const pickImage = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";

        if (!file) return;

        const allowed =
            ["image/jpeg", "image/png"].includes(file.type) ||
            ["video/mp4", "video/3gpp"].includes(file.type) ||
            file.type.startsWith("audio/") ||
            [
                "application/pdf",
                "application/msword",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/vnd.ms-excel",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "text/plain",
            ].includes(file.type);

        if (!allowed) {
            setError("Unsupported attachment format.");
            return;
        }

        const maxSize = 16 * 1024 * 1024;

        if (file.size > maxSize) {
            setError("Attachment must be 16 MB or smaller.");
            return;
        }

        setError("");
        setPendingImage(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const startRecording = async () => {
        if (!active || !canReply) return;
        setError("");
        const phone = active.phone;
        try {
            if (
                !navigator.mediaDevices?.getUserMedia ||
                !window.MediaRecorder
            ) {
                throw new Error(
                    "Audio recording is not supported by this browser."
                );
            }
            const stream =
                await navigator.mediaDevices.getUserMedia({
                    audio: {
                        channelCount: 1,
                        echoCancellation: true,
                        noiseSuppression: true,
                    },
                });
            const supportedTypes = [
                "audio/ogg;codecs=opus",
                "audio/mp4",
                "audio/webm;codecs=opus",
                "audio/webm",
            ];
            const selectedType = supportedTypes.find((type) =>
                MediaRecorder.isTypeSupported(type)
            );

            const recorder = new MediaRecorder(
                stream,
                selectedType ? { mimeType: selectedType } : undefined
            );

            chunksRef.current = [];
            cancelRef.current = false;

            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunksRef.current.push(event.data);
                }
            };

            recorder.onstop = async () => {
                stream.getTracks().forEach((track) => track.stop());

                if (timerRef.current) {
                    clearInterval(timerRef.current);
                    timerRef.current = null;
                }

                setRecording(false);
                setRecSecs(0);

                if (
                    cancelRef.current ||
                    chunksRef.current.length === 0
                ) {
                    return;
                }

                const mime = recorder.mimeType || "audio/webm";

                const blob = new Blob(chunksRef.current, {
                    type: mime,
                });

                if (blob.size > 16 * 1024 * 1024) {
                    setError("Audio must be 16 MB or smaller.");
                    return;
                }

                const extension = mime.includes("ogg")
                    ? "ogg"
                    : mime.includes("mp4")
                        ? "m4a"
                        : "webm";

                try {
                    await inboxService.replyMedia(
                        phone,
                        blob,
                        `voice.${extension}`
                    );

                    await loadMsgs(phone);
                    await loadConvs();
                } catch (e) {
                    setError(apiError(e));
                }
            };

            recorder.onerror = () => {
                stream.getTracks().forEach((track) => track.stop());

                setRecording(false);
                setError("Audio recording failed.");
            };

            recorder.start(500);
            recRef.current = recorder;

            setRecording(true);

            timerRef.current = setInterval(() => {
                setRecSecs((seconds) => seconds + 1);
            }, 1000);
        } catch (e) {
            setError(
                e instanceof Error
                    ? e.message
                    : "Microphone access failed."
            );
        }
    };

    const stopRecording = (cancel = false) => {
        cancelRef.current = cancel;

        if (recRef.current?.state === "recording") {
            recRef.current.stop();
        }
    };

    const fmtSecs = (seconds: number) =>
        `${Math.floor(seconds / 60)}:${String(
            seconds % 60
        ).padStart(2, "0")}`;


    const tick = (m: InboxMessage) => {
        if (m.direction !== "OUTBOUND") return "";
        const statusMap: Record<string, string> = {
            SENT: "✓",
            DELIVERED: "✓✓",
            READ: "✓✓",
            FAILED: "⚠",
        };
        return statusMap[m.status] || "…";
    };

    const filteredConvs = convs.filter((conversation) => {
        const searchValue = search.trim().toLowerCase();
        const matchesSearch =
            (conversation.name || "").toLowerCase().includes(searchValue) ||
            (conversation.phone || "").toLowerCase().includes(searchValue);
        if (!matchesSearch) return false;
        if (
            activeFilter === "UNREAD" &&
            conversation.unreadCount <= 0
        ) {
            return false;
        }
        if (
            activeFilter === "CLOSED" &&
            remainingFor(conversation, now) > 0
        ) {
            return false;
        }

        if (
            activeFilter === "UNASSIGNED" &&
            conversation.assignedToId != null
        ) {
            return false;
        }
        if (selectedCategoryId !== null) {
            const phoneKeys = getPhoneKeys(conversation.phone);
            const contactCategories = phoneKeys.flatMap(
                (key) => contactCategoryMap[key] || []
            );
            if (!contactCategories.includes(selectedCategoryId)) {
                return false;
            }
        }
        return true;
    });


    const openNewChat = async () => {
        setShowContactList(true);
        setContactSearch("");
        setLoadingContacts(true);
        setAllContacts([]);

        try {
            const companyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (!companyId || !Number.isFinite(companyId)) {
                setError("Company ID not found in session storage.");
                return;
            }

            const response =
                await contactService.getContactsByCompanyId({
                    companyId,
                });

            const data = unwrapResponse<any[]>(response);

            setAllContacts(
                Array.isArray(data) ? data : []
            );

        } catch (error) {
            console.error("Unable to load company contacts:", error);
            setError(apiError(error));
        } finally {
            setLoadingContacts(false);
        }
    };


    const openContactChat = async (contact: any) => {
        const phone = normalizePhone(contact.phone);

        if (!phone) return;
        const existingConversation = convs.find((conversation) =>
            getPhoneKeys(conversation.phone).some((key) =>
                getPhoneKeys(phone).includes(key)
            )
        );

        setShowContactList(false);

        if (existingConversation) {
            await open(existingConversation);
            return;
        }
        const newConversation = {
            phone,
            name: contact.name || contact.contactName || phone,
            unreadCount: 0,
            lastDirection: "",
            lastMessage: "",
            windowExpiresAt: null,
            assignedToId: null,
            assignedToName: null,
            assignedToMe: false,
        } as unknown as Conversation;

        activePhoneRef.current = phone;

        setActive(newConversation);
        setMsgs([]);
        setText("");
        setError("");

        await loadMsgs(phone);
    };


    const selectCategory = (categoryId: number) => {
        setActiveFilter("ALL");

        setSelectedCategoryId((previous) =>
            previous === Number(categoryId)
                ? null
                : Number(categoryId)
        );
    };


    const handleCategoryCreated = async () => {
        setShowCreateCategory(false);

        await loadCategoriesAndContacts();
    };

    const composerPlaceholder = !canWrite
        ? "Claim this chat to reply"
        : !windowOpen
            ? "Window closed - template only"
            : pendingImage
                ? "Add a caption"
                : "Type a message";

    return (
        <>
            {checkingWhatsApp ? (
                <div
                    style={{
                        minHeight: "80vh",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "15px",
                        background: "#f8faf9",
                    }}
                >
                    <div
                        className="wa-template-spinner"
                        style={{
                            width: "42px",
                            height: "42px",
                            border: "4px solid #dce8e5",
                            borderTopColor: "#064e45",
                            borderRadius: "50%",
                            animation: "waInboxSpin 0.8s linear infinite",
                        }}
                    />

                    <strong style={{ color: "#064e45" }}>
                        Checking WhatsApp connection...
                    </strong>
                </div>
            ) : !whatsappConnected ? (
                <div
                    style={{
                        minHeight: "80vh",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "25px",
                        background: "#f8faf9",
                    }}
                >
                    <div
                        style={{
                            width: "100%",
                            maxWidth: "480px",
                            padding: "40px 30px",
                            background: "#ffffff",
                            borderRadius: "18px",
                            textAlign: "center",
                            boxShadow: "0 8px 35px rgba(0,0,0,0.07)",
                            border: "1px solid #e8efec",
                        }}
                    >
                        <div
                            style={{
                                width: "75px",
                                height: "75px",
                                borderRadius: "50%",
                                background: "#e6f4ef",
                                color: "#064e45",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "38px",
                                margin: "0 auto 22px",
                            }}
                        >
                            <i className="bi bi-whatsapp"></i>
                        </div>

                        <h2
                            style={{
                                color: "#064e45",
                                fontSize: "24px",
                                fontWeight: 700,
                                marginBottom: "12px",
                            }}
                        >
                            Connect Your WhatsApp
                        </h2>

                        <p
                            style={{
                                color: "#64748b",
                                fontSize: "14px",
                                lineHeight: 1.7,
                                marginBottom: "25px",
                            }}
                        >
                            Connect your WhatsApp Business account to access
                            conversations, reply to customers, send templates,
                            and manage your Inbox.
                        </p>

                        {whatsappCheckError && (
                            <div
                                style={{
                                    padding: "10px 12px",
                                    background: "#fff1f0",
                                    border: "1px solid #ffd6d2",
                                    borderRadius: "8px",
                                    color: "#c0392b",
                                    fontSize: "13px",
                                    marginBottom: "18px",
                                    textAlign: "left",
                                }}
                            >
                                <i className="bi bi-exclamation-circle me-2"></i>
                                {whatsappCheckError}
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                setWhatsappCheckError("");
                                setShowWhatsAppModal(true);
                            }}
                            style={{
                                width: "100%",
                                padding: "13px 20px",
                                background: "#064e45",
                                color: "#ffffff",
                                border: "none",
                                borderRadius: "9px",
                                fontSize: "15px",
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                        >
                            <i className="bi bi-whatsapp me-2"></i>
                            Connect WhatsApp
                        </button>

                        {showWhatsAppModal && (
                            <WhatsAppModal
                                onClose={() => setShowWhatsAppModal(false)}
                                onConnected={handleWhatsAppConnected}
                            />
                        )}
                    </div>
                </div>
            ) : (
                <div className="wa-app">

                    <aside className="wa-sidebar">

                        {showContactList ? (
                            <div className="wa-newchat">

                                <div className="wa-newchat-header">
                                    <button
                                        type="button"
                                        title="Back"
                                        onClick={() => setShowContactList(false)}
                                    >
                                        <i className="bi bi-arrow-left"></i>
                                    </button>

                                    <h3>New chat</h3>
                                </div>

                                <div className="wa-search-area">
                                    <div className="wa-search-box">
                                        <i className="bi bi-search"></i>

                                        <input
                                            type="text"
                                            placeholder="Search name or number"
                                            value={contactSearch}
                                            onChange={(e) =>
                                                setContactSearch(e.target.value)
                                            }
                                            autoFocus
                                        />

                                        {contactSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setContactSearch("")}
                                            >
                                                <i className="bi bi-x-lg"></i>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="wa-newchat-list">

                                    {loadingContacts ? (
                                        <div className="wa-newchat-empty">
                                            <div className="wa-contact-spinner"></div>
                                            Loading contacts...
                                        </div>
                                    ) : contactGroups.length === 0 ? (
                                        <div className="wa-newchat-empty">
                                            <i className="bi bi-people"></i>

                                            <strong>
                                                {allContacts.length === 0
                                                    ? "No contacts found"
                                                    : "No matching contacts"}
                                            </strong>

                                            {allContacts.length === 0 && (
                                                <span>
                                                    Add contacts to your Contacts module first.
                                                </span>
                                            )}
                                        </div>
                                    ) : (
                                        contactGroups.map(([letter, contacts]) => (
                                            <div key={letter}>

                                                <div className="wa-newchat-letter">
                                                    {letter}
                                                </div>

                                                {contacts.map((contact) => (
                                                    <div
                                                        key={contact.id}
                                                        className="wa-newchat-item"
                                                        onClick={() =>
                                                            openContactChat(contact)
                                                        }
                                                    >
                                                        <div className="wa-contact-avatar">
                                                            {getInitials(
                                                                contact.name ||
                                                                contact.contactName ||
                                                                "?"
                                                            )}
                                                        </div>

                                                        <div className="wa-newchat-details">
                                                            <strong>
                                                                {contact.name ||
                                                                    contact.contactName ||
                                                                    "Unknown Contact"}
                                                            </strong>

                                                            <span>
                                                                +{normalizePhone(contact.phone)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}

                                            </div>
                                        ))
                                    )}

                                </div>

                            </div>

                        ) : (
                            <>

                                <div className="wa-sidebar-top">
                                    <div className="wa-profile">

                                        <div className="wa-profile-avatar">
                                            <i className="bi bi-person-fill"></i>
                                        </div>

                                        <div className="wa-profile-title">
                                            <strong>WhatsApp Inbox</strong>
                                            <span>
                                                {isManager
                                                    ? "Manager · all conversations"
                                                    : "Staff · unassigned + yours"}
                                            </span>
                                        </div>

                                        <div className="wa-top-actions">
                                            <button
                                                type="button"
                                                title="New chat"
                                                onClick={openNewChat}
                                            >
                                                <i className="bi bi-plus-lg"></i>
                                            </button>
                                        </div>

                                    </div>
                                </div>

                                <div className="wa-search-area">
                                    <div className="wa-search-box">
                                        <i className="bi bi-search"></i>

                                        <input
                                            type="text"
                                            placeholder="Search or start a new chat"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                        />

                                        {search && (
                                            <button
                                                type="button"
                                                onClick={() => setSearch("")}
                                            >
                                                <i className="bi bi-x-lg"></i>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="wa-filter-area">

                                    <div className="wa-status-filters">

                                        {[
                                            { label: "All", value: "ALL", color: "#064e45" },

                                            { label: "Unassigned", value: "UNASSIGNED", color: "#8e44ad" },
                                            { label: "Unread", value: "UNREAD", color: "#e5a000" },
                                            { label: "Closed", value: "CLOSED", color: "#89949a" },
                                        ].map((filter) => (
                                            <button
                                                key={filter.value}
                                                type="button"
                                                className={
                                                    activeFilter === filter.value &&
                                                        selectedCategoryId === null
                                                        ? "wa-filter-active"
                                                        : ""
                                                }
                                                onClick={() => {
                                                    setActiveFilter(filter.value as typeof activeFilter);
                                                    setSelectedCategoryId(null);
                                                }}
                                            >
                                                <span
                                                    className="wa-filter-dot"
                                                    style={{ backgroundColor: filter.color }}
                                                />
                                                {filter.label}
                                            </button>
                                        ))}

                                    </div>

                                    <div
                                        className="wa-category-filters"
                                        ref={categoryRowRef}
                                        onWheel={handleCategoryWheel}
                                    >

                                        {categories.map((category) => (
                                            <button
                                                type="button"
                                                key={category.id}
                                                className={
                                                    selectedCategoryId === Number(category.id)
                                                        ? "wa-filter-active"
                                                        : ""
                                                }
                                                onClick={() => selectCategory(Number(category.id))}
                                                title={category.categoryName}
                                            >
                                                <span className="wa-filter-dot" />
                                                {category.categoryName}
                                            </button>
                                        ))}

                                    </div>
                                    <div className="add-tags">
                                        <button
                                            type="button"
                                            className="wa-add-category-btn"
                                            title="Create category"
                                            onClick={() => setShowCreateCategory(true)}
                                        >
                                            <i className="bi bi-plus-lg"></i>
                                        </button>
                                    </div>

                                </div>

                                {loadingFilters && (
                                    <div className="wa-filter-loading">
                                        Loading categories...
                                    </div>
                                )}

                                <div className="wa-conversation-list">

                                    {filteredConvs.map((c) => {
                                        const rem = remainingFor(c, now);

                                        return (
                                            <div
                                                key={c.phone}
                                                className={`wa-conversation ${active?.phone === c.phone
                                                    ? "wa-conversation-active"
                                                    : ""
                                                    }`}
                                                onClick={() => open(c)}
                                                onContextMenu={(e) => {
                                                    if (!isManager) return;

                                                    e.preventDefault();
                                                    setMenu({
                                                        x: Math.min(e.clientX, window.innerWidth - 180),
                                                        y: Math.min(e.clientY, window.innerHeight - 60),
                                                        conv: c,
                                                    });
                                                }}
                                            >
                                                <div className="wa-contact-avatar">
                                                   {getInitials(displayName(c.phone, c.name))}
                                                </div>

                                                <div className="wa-conversation-content">

                                                    <div className="wa-conversation-heading">
                                                        <strong>
                                                         {displayName(c.phone, c.name)}
                                                        </strong>
                                                    </div>


                                                    <div className="wa-conversation-preview">
                                                        <span className="wa-preview-message">
                                                            {c.lastDirection?.toUpperCase() === "OUTBOUND" &&
                                                                c.lastMessageStatus && (
                                                                    <i
                                                                        className={`bi ${c.lastMessageStatus.toUpperCase() === "READ" ||
                                                                            c.lastMessageStatus.toUpperCase() === "DELIVERED"
                                                                            ? "bi-check2-all"
                                                                            : c.lastMessageStatus.toUpperCase() === "SENT"
                                                                                ? "bi-check2"
                                                                                : c.lastMessageStatus.toUpperCase() === "FAILED"
                                                                                    ? "bi-exclamation-circle"
                                                                                    : ""
                                                                            } ${c.lastMessageStatus.toUpperCase() === "READ"
                                                                                ? "wa-tick-read"
                                                                                : c.lastMessageStatus.toUpperCase() === "FAILED"
                                                                                    ? "wa-tick-failed"
                                                                                    : "wa-tick-sent"
                                                                            }`}
                                                                        title={`Message status: ${c.lastMessageStatus}`}
                                                                    />
                                                                )}

                                                            <span className="wa-preview-text">
                                                                {c.lastMessage || "No messages yet"}
                                                            </span>
                                                        </span>

                                                        {c.unreadCount > 0 && (
                                                            <span className="wa-unread-badge">
                                                                {c.unreadCount}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="wa-conversation-phone">
                                                        +{c.phone}

                                                        <span
                                                            className={`wa-window-tag ${rem > 0
                                                                ? "wa-window-tag-open"
                                                                : "wa-window-tag-closed"
                                                                }`}
                                                        >
                                                            <i className="bi bi-clock"></i>

                                                            {rem > 0
                                                                ? `${formatRemaining(rem)} left`
                                                                : "Window closed"}
                                                        </span>
                                                    </div>

                                                    <div className="wa-conversation-assignee">
                                                        <span
                                                            className={`wa-assignee-tag ${c.assignedToId == null
                                                                ? "wa-assignee-none"
                                                                : c.assignedToMe
                                                                    ? "wa-assignee-me"
                                                                    : "wa-assignee-other"
                                                                }`}
                                                        >
                                                            <i className="bi bi-person"></i>
                                                            {c.assignedToId == null
                                                                ? "Unassigned"
                                                                : c.assignedToMe
                                                                    ? "Assigned to you"
                                                                    : c.assignedToName}
                                                        </span>
                                                    </div>

                                                </div>
                                            </div>
                                        );
                                    })}

                                    {filteredConvs.length === 0 && (
                                        <div className="wa-no-conversations">
                                            <div className="wa-no-chat-icon">
                                                <i className="bi bi-chat-dots"></i>
                                            </div>

                                            <strong>No conversations found</strong>

                                            <span>
                                                {search
                                                    ? "Try searching with another name or number."
                                                    : selectedCategoryId !== null
                                                        ? "No conversations found in this category."
                                                        : "Your conversations will appear here."}
                                            </span>
                                        </div>
                                    )}

                                </div>

                                <div className="wa-sidebar-footer">

                                    <div className="wa-sidebar-footer-info">
                                        <i className="bi bi-lock-fill"></i>
                                        Your conversations are private
                                    </div>

                                    <button
                                        type="button"
                                        className="wa-new-chat-bottom"
                                        onClick={openNewChat}
                                        title="Start a new chat"
                                    >
                                        <i className="bi bi-chat-square-dots-fill"></i>

                                    </button>

                                </div>

                            </>
                        )}

                    </aside>


                    <section className="wa-chat-panel">

                        {active ? (
                            <>

                                <header className="wa-chat-header">

                                    <div className="wa-chat-contact">
                                        <div className="wa-contact-avatar wa-header-avatar">
                                            {getInitials(displayName(active.phone, active.name))}
                                        </div>

                                        <div className="wa-chat-contact-info">
                                            <strong>
                                                {displayName(active.phone, active.name)}
                                            </strong>

                                            <span>
                                                +{active.phone}
                                                {" · "}
                                                {windowOpen
                                                    ? `${formatRemaining(remainingMs)} left to reply`
                                                    : "reply window closed"}
                                                {" · "}
                                                {isAssigned
                                                    ? assignedToMe
                                                        ? "Assigned to you"
                                                        : `Assigned: ${activeConv?.assignedToName}`
                                                    : "Unassigned"}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="wa-chat-header-actions">

                                        <button
                                            type="button"
                                            className="wa-call-btn"
                                            title={canWrite ? "Voice call" : "Claim this chat to call"}
                                            disabled={!canWrite || call !== null}
                                            onClick={startCall}
                                        >
                                            <i className="bi bi-telephone"></i>
                                        </button>

                                        {!isAssigned && (
                                            <button
                                                type="button"
                                                title="Claim this chat"
                                                disabled={assigning}
                                                onClick={claimActive}
                                            >
                                                <i className="bi bi-person-plus"></i>
                                            </button>
                                        )}

                                        {canRelease && (
                                            <button
                                                type="button"
                                                title="Release (unassign) this chat"
                                                disabled={assigning}
                                                onClick={releaseActive}
                                            >
                                                <i className="bi bi-person-dash"></i>
                                            </button>
                                        )}

                                        {canAssign && (
                                            <select
                                                className="wa-assign-select"
                                                title="Assign to"
                                                disabled={assigning}
                                                value=""
                                                onChange={(e) => {
                                                    if (e.target.value) {
                                                        assignActive(Number(e.target.value));
                                                    }
                                                }}
                                            >
                                                <option value="">
                                                    {isAssigned ? "Reassign to…" : "Assign to…"}
                                                </option>

                                                {staffList
                                                    .filter((s) => s.id !== activeConv?.assignedToId)
                                                    .map((s) => (
                                                        <option key={s.id} value={s.id}>
                                                            {s.name}
                                                            {s.me ? " (me)" : ""}
                                                        </option>
                                                    ))}
                                            </select>
                                        )}

                                        {activeContact ? (
                                            <button
                                                type="button"
                                                title="Edit contact"
                                                onClick={openEditContact}
                                            >
                                                <i className="bi bi-pencil"></i>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                className="wa-add-contact-header-btn"
                                                title="Add this number to contacts"
                                                onClick={addActiveContact}
                                            >
                                                <i className="bi bi-person-plus-fill"></i>
                                                <span>Add to Contact</span>
                                            </button>
                                        )}

                                    </div>

                                </header>


                                <div className="wa-chat-messages">

                                    <div className="wa-encryption-notice">
                                        <i className="bi bi-lock-fill"></i>
                                        Messages are displayed in your WhatsApp Business inbox.
                                    </div>

                                    {msgs.map((m) => {
                                        const isTemplate = m.messageType?.toUpperCase() === "TEMPLATE";

                                        const mediaType = (
                                            isTemplate ? m.headerType : m.messageType
                                        )?.toUpperCase();

                                        const isMediaMessage = [
                                            "IMAGE",
                                            "VIDEO",
                                            "AUDIO",
                                            "DOCUMENT",
                                        ].includes(mediaType || "");

                                        const isMediaPlaceholder = /^\[(IMAGE|VIDEO|AUDIO|DOCUMENT)\]$/i.test(
                                            (m.text || "").trim()
                                        );

                                        const hasButtons = Boolean(m.buttons?.length);
                                        const isOutbound = m.direction === "OUTBOUND";
                                        const isDoc = m.messageType?.toUpperCase() === "DOCUMENT" && m.text?.startsWith("[document] ");
                                        const [docLine, ...captionLines] = (m.text || "").split("\n");
                                        const fileName = isDoc ? docLine.slice(11) : "";
                                        const body = isDoc ? captionLines.join("\n") : m.text;
                                        return (
                                            <div
                                                key={m.id}
                                                className={`wa-message-row ${isOutbound ? "wa-message-outgoing" : "wa-message-incoming"
                                                    }`}
                                            >
                                                <div
                                                    className={`wa-message-bubble ${isTemplate || hasButtons ? "wa-template-message-bubble" : ""
                                                        }`}
                                                >
                                                    {m.headerText && (
                                                        <div className="wa-message-header-text">
                                                            {m.headerText}
                                                        </div>
                                                    )}

                                                    {isMediaMessage && <MediaBubble m={m} fileName={fileName} />}

                                                    {isSpecial(m.text) ? (
                                                        <SpecialContent text={m.text} />
                                                    ) : body && !isMediaPlaceholder ? (
                                                        <div
                                                            className="wa-message-text"
                                                            dangerouslySetInnerHTML={{ __html: formatWa(body) }}
                                                        />
                                                    ) : null}

                                                    {m.footerText && (
                                                        <div className="wa-message-footer-text">
                                                            {m.footerText}
                                                        </div>
                                                    )}

                                                    {m.errorMessage && (
                                                        <div className="wa-message-error">
                                                            <i className="bi bi-exclamation-circle"></i>
                                                            {m.errorMessage}
                                                        </div>
                                                    )}

                                                    <div className="wa-message-meta">
                                                        <span>{formatMessageTime(m.createdAt)}</span>

                                                        {isOutbound && (
                                                            <span
                                                                className={`wa-message-tick ${m.status === "READ"
                                                                    ? "wa-tick-read"
                                                                    : m.status === "FAILED"
                                                                        ? "wa-tick-failed"
                                                                        : ""
                                                                    }`}
                                                            >
                                                                {tick(m)}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {hasButtons && (
                                                        <div className="wa-message-buttons">
                                                            {m.buttons!.map((b, i) => (
                                                                <div key={b.id ?? i} className="wa-message-button">
                                                                    {b.type === "URL" && (
                                                                        <i className="bi bi-box-arrow-up-right" />
                                                                    )}
                                                                    {b.type === "PHONE_NUMBER" && (
                                                                        <i className="bi bi-telephone" />
                                                                    )}
                                                                    {b.type === "LIST_ROW" && (
                                                                        <i className="bi bi-list-ul" />
                                                                    )}
                                                                    {b.title}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}

                                    <div ref={bottom} />
                                </div>

                                {error && (
                                    <div className="wa-chat-error">
                                        <i className="bi bi-exclamation-circle-fill"></i>
                                        {error}
                                    </div>
                                )}

                                {!canWrite && (
                                    <div className="wa-window-closed">
                                        <i className="bi bi-person-lock"></i>
                                        {isAssigned
                                            ? `This conversation is assigned to ${activeConv?.assignedToName}. Only they or a manager can reply.`
                                            : "Claim this conversation to reply to the customer."}
                                    </div>
                                )}

                                {canWrite && (
                                    windowOpen ? (
                                        <div className="wa-window-info">
                                            <i className="bi bi-clock"></i>
                                            Reply window open: {formatRemaining(remainingMs)} left
                                        </div>
                                    ) : (
                                        <div className="wa-window-closed">
                                            <i className="bi bi-clock-history"></i>
                                            24-hour window closed. You can reply only after
                                            the customer messages you again, or send an
                                            approved template.
                                        </div>
                                    )
                                )}


                                {pendingImage && (
                                    <div className="wa-image-preview">

                                        {pendingImage.type.startsWith("audio/") ? (
                                            <audio
                                                src={previewUrl}
                                                controls
                                                className="wa-media-audio"
                                            />
                                        ) : pendingImage.type.startsWith("video/") ? (
                                            <video
                                                src={previewUrl}
                                                controls
                                                className="wa-media-video"
                                            />
                                        ) : pendingImage.type.startsWith("image/") ? (
                                            <img
                                                src={previewUrl}
                                                alt="Selected attachment"
                                            />
                                        ) : (
                                            <div className="wa-document-link">
                                                <i className="bi bi-file-earmark-pdf" />
                                                {pendingImage.name}
                                            </div>
                                        )}

                                        <span>{pendingImage.name}</span>

                                        <button
                                            type="button"
                                            onClick={clearImage}
                                            title="Remove attachment"
                                        >
                                            <i className="bi bi-x-lg"></i>
                                        </button>

                                    </div>
                                )}


                                <footer className="wa-composer">

                                    <input
                                        ref={fileInput}
                                        type="file"
                                        accept="image/jpeg,image/png,video/mp4,video/3gpp,audio/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain"
                                        hidden
                                        onChange={pickImage}
                                    />

                                    {recording ? (
                                        <>
                                            <button
                                                type="button"
                                                className="wa-composer-icon"
                                                title="Cancel recording"
                                                onClick={() => stopRecording(true)}
                                            >
                                                <i className="bi bi-trash"></i>
                                            </button>

                                            <div className="wa-recording">
                                                <span className="wa-rec-dot" />
                                                Recording {fmtSecs(recSecs)}
                                            </div>

                                            <button
                                                className="wa-send-button"
                                                title="Send voice message"
                                                onClick={() => stopRecording(false)}
                                            >
                                                <i className="bi bi-send-fill"></i>
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <div className="wa-composer-actions">

                                                {canReply && (
                                                    <button
                                                        type="button"
                                                        title="Attach file"
                                                        className="wa-composer-icon"
                                                        onClick={() =>
                                                            fileInput.current?.click()
                                                        }
                                                    >
                                                        <i className="bi bi-plus-lg"></i>
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    className="wa-template-bottom-button"
                                                    title={
                                                        canWrite
                                                            ? "Send approved WhatsApp template"
                                                            : "Claim this chat to send a template"
                                                    }
                                                    disabled={!canWrite}
                                                    onClick={openTemplateModal}
                                                >
                                                    <i className="bi bi-file-earmark-text"></i>
                                                    <span>Template</span>
                                                    <i className="bi bi-chevron-down wa-template-bottom-arrow"></i>
                                                </button>

                                            </div>

                                            <div className="wa-input-wrapper">
                                                <input
                                                    value={text}
                                                    disabled={!canReply}
                                                    onChange={(e) =>
                                                        setText(e.target.value)
                                                    }
                                                    onKeyDown={(e) => {
                                                        if (
                                                            e.key === "Enter" &&
                                                            !e.shiftKey
                                                        ) {
                                                            e.preventDefault();
                                                            send();
                                                        }
                                                    }}
                                                    placeholder={composerPlaceholder}
                                                />
                                            </div>

                                            {text.trim() || pendingImage ? (
                                                <button
                                                    className="wa-send-button"
                                                    onClick={send}
                                                    disabled={!canReply}
                                                    title="Send message"
                                                >
                                                    <i className="bi bi-send-fill"></i>
                                                </button>
                                            ) : (
                                                <button
                                                    className="wa-send-button"
                                                    onClick={startRecording}
                                                    disabled={!canReply}
                                                    title="Record voice message"
                                                >
                                                    <i className="bi bi-mic-fill"></i>
                                                </button>
                                            )}
                                        </>
                                    )}

                                </footer>

                            </>
                        ) : (

                            <div className="wa-welcome-screen">
                                <div className="wa-welcome-content">

                                    <div className="wa-welcome-icon">
                                        <i className="bi bi-whatsapp"></i>
                                    </div>

                                    <h2>WhatsApp Business Inbox</h2>

                                    <p>
                                        Send and receive messages with your customers
                                        directly from your business inbox.
                                    </p>

                                    <div className="wa-welcome-divider"></div>

                                    <span>
                                        <i className="bi bi-lock-fill"></i>
                                        Your conversations are securely managed.
                                    </span>

                                </div>

                                <div className="wa-welcome-bottom">
                                    <i className="bi bi-laptop"></i>
                                    Stay connected with your customers
                                </div>
                            </div>

                        )}

                    </section>


                    {showTemplateModal && active && (
                        <div
                            className="wa-template-overlay"
                            onClick={() => {
                                if (!sendingTemplate) {
                                }
                            }}
                        >

                            <div
                                className="wa-template-modal"
                                onClick={(e) => e.stopPropagation()}
                            >

                                <div className="wa-template-modal-header">
                                    <div>
                                        <h3>
                                            <i className="bi bi-file-earmark-text"></i>
                                            Send WhatsApp Template
                                        </h3>

                                        <p>
                                            Send an approved template to this customer.
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={sendingTemplate}
                                        onClick={() => setShowTemplateModal(false)}
                                    >
                                        <i className="bi bi-x-lg"></i>
                                    </button>
                                </div>

                                <div className="wa-template-modal-body">

                                    <div className="wa-template-recipient">
                                        <i className="bi bi-person-circle"></i>

                                        <div>
                                            <strong>
                                               {displayName(active.phone, active.name)}
                                            </strong>

                                            <span>+{active.phone}</span>
                                        </div>
                                    </div>

                                    <div className="wa-template-field">
                                        <label>Select approved template</label>

                                        <select
                                            value={selectedTemplateId}
                                            onChange={(e) =>
                                                selectTemplate(e.target.value)
                                            }
                                            disabled={
                                                loadingTemplates ||
                                                sendingTemplate
                                            }
                                        >
                                            <option value="">
                                                {loadingTemplates
                                                    ? "Loading templates..."
                                                    : "Choose a template"}
                                            </option>

                                            {approvedTemplates.map((template) => (
                                                <option
                                                    key={template.id}
                                                    value={template.id}
                                                >
                                                    {template.name} ({template.language})
                                                </option>
                                            ))}
                                        </select>

                                        {!loadingTemplates &&
                                            approvedTemplates.length === 0 && (
                                                <small className="wa-template-help">
                                                    No approved templates found.
                                                    Create and approve a template first.
                                                </small>
                                            )}
                                    </div>

                                    {selectedTemplate && (
                                        <>
                                            <div className="wa-template-details">
                                                <div>
                                                    <span>Template</span>
                                                    <strong>{selectedTemplate.name}</strong>
                                                </div>

                                                <div>
                                                    <span>Language</span>
                                                    <strong>{selectedTemplate.language}</strong>
                                                </div>

                                                <div>
                                                    <span>Category</span>
                                                    <strong>{selectedTemplate.category}</strong>
                                                </div>
                                            </div>

                                            {selectedTemplate.headerType?.toUpperCase() === "TEXT" &&
                                                selectedTemplate.headerText && (
                                                    <div className="wa-template-preview">
                                                        <span>HEADER</span>
                                                        <strong>
                                                            {selectedTemplate.headerText}
                                                        </strong>
                                                    </div>
                                                )}

                                            {selectedTemplate.headerType?.toUpperCase() === "IMAGE" &&
                                                selectedTemplate.headerMediaUrl && (
                                                    <div className="wa-template-preview">
                                                        <span>IMAGE HEADER</span>

                                                        <img
                                                            src={selectedTemplate.headerMediaUrl}
                                                            alt="Template header preview"
                                                            className="wa-media-image"
                                                        />
                                                    </div>
                                                )}

                                            {selectedTemplate.headerType?.toUpperCase() === "VIDEO" &&
                                                selectedTemplate.headerMediaUrl && (
                                                    <div className="wa-template-preview">
                                                        <span>VIDEO HEADER</span>

                                                        <video
                                                            src={selectedTemplate.headerMediaUrl}
                                                            controls
                                                            className="wa-media-video"
                                                        />
                                                    </div>
                                                )}

                                            {selectedTemplate.headerType?.toUpperCase() === "DOCUMENT" && (
                                                <div className="wa-template-preview">
                                                    <span>DOCUMENT HEADER</span>

                                                    <div className="wa-document-link">
                                                        <i className="bi bi-file-earmark-pdf" />
                                                        {selectedTemplate.headerMediaUrl
                                                            ? "Document attached"
                                                            : "Document header"}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="wa-template-preview">
                                                <span>MESSAGE PREVIEW</span>

                                                <p>{templatePreview}</p>

                                                {selectedTemplate.footerText && (
                                                    <small>
                                                        {selectedTemplate.footerText}
                                                    </small>
                                                )}
                                            </div>
                                            {bodyVariableNumbers.length > 0 && (
                                                <div className="wa-template-variables">
                                                    <h4>
                                                        <i className="bi bi-braces"></i>
                                                        Template variables
                                                    </h4>

                                                    <p>
                                                        Enter the values to replace
                                                        each variable in the message.
                                                    </p>

                                                    {bodyVariableNumbers.map((number, index) => (
                                                        <div
                                                            className="wa-template-field"
                                                            key={number}
                                                        >
                                                            <label>
                                                                Variable {"{{"}{number}{"}}"}
                                                            </label>

                                                            <input
                                                                type="text"
                                                                value={
                                                                    templateParameters[index] || ""
                                                                }
                                                                onChange={(e) =>
                                                                    updateTemplateParameter(
                                                                        index,
                                                                        e.target.value
                                                                    )
                                                                }
                                                                placeholder={`Enter value for {{${number}}}`}
                                                                disabled={sendingTemplate}
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {unsupportedTemplateReason && (
                                                <div className="wa-template-warning">
                                                    <i className="bi bi-exclamation-triangle"></i>
                                                    {unsupportedTemplateReason}
                                                </div>
                                            )}
                                        </>
                                    )}
                                    {templateError && (
                                        <div className="wa-template-error">
                                            <i className="bi bi-exclamation-circle"></i>
                                            {templateError}
                                        </div>
                                    )}
                                </div>
                                <div className="wa-template-modal-footer">
                                    <button
                                        type="button"
                                        className="wa-template-cancel"
                                        disabled={sendingTemplate}
                                        onClick={() => setShowTemplateModal(false)}
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="button"
                                        className="wa-template-send"
                                        disabled={
                                            sendingTemplate ||
                                            loadingTemplates ||
                                            !selectedTemplate ||
                                            !!unsupportedTemplateReason ||
                                            templateParameters.some(
                                                (parameter) => !parameter.trim()
                                            )
                                        }
                                        onClick={sendTemplate}
                                    >
                                        {sendingTemplate ? (
                                            <>
                                                <span className="wa-template-spinner"></span>
                                                Sending...
                                            </>
                                        ) : (
                                            <>
                                                <i className="bi bi-send-fill"></i>
                                                Send Template
                                            </>
                                        )}
                                    </button>
                                </div>

                            </div>
                        </div>
                    )}
                </div>
            )}

            {call && (
                <div
                    role="status"
                    className={`wa-call-bar ${call.status === "ACCEPTED" ? "" : "wa-call-ringing"}`}
                >
                    <div className="wa-call-icon">
                        <i className="bi bi-telephone-fill"></i>
                    </div>

                    <div className="wa-call-info">
                        <strong>{call.name}</strong>
                        <span>
                            {call.status === "ACCEPTED"
                                ? "On call"
                                : call.status === "RINGING"
                                    ? "Ringing..."
                                    : "Calling..."}
                        </span>
                    </div>

                    <button
                        type="button"
                        className="wa-call-hangup"
                        disabled={call.status === "CONNECTING"}
                        onClick={hangUpCall}
                    >
                        <i className="bi bi-telephone-x-fill"></i>
                        Hang up
                    </button>
                </div>
            )}

            {menu && (
                <div
                    className="wa-context-menu"
                    style={{ top: menu.y, left: menu.x }}
                >
                    <button
                        type="button"
                        onClick={() => deleteConversation(menu.conv)}
                    >
                        <i className="bi bi-trash"></i>
                        Delete chat
                    </button>
                </div>
            )}

            {showEditContact && editingContactId !== null && (
                <EditContact
                    contactId={editingContactId}
                    onClose={() => {
                        setShowEditContact(false);
                        setEditingContactId(null);
                    }}
                    onUpdated={async () => {
                        await Promise.all([
                            loadConvs(),
                            loadCategoriesAndContacts(),
                        ]);
                    }}
                />
            )}

            {showCreateCategory && (
                <CreateCategory
                    isOpen={showCreateCategory}
                    onClose={() => setShowCreateCategory(false)}
                    onCategoryCreated={handleCategoryCreated}
                />
            )}
        </>
    );
}